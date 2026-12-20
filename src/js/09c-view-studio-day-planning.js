/**
 * ============================================================================
 * THE ATELIER — Day Planning, Time Frames, Rollover & Task Editing (09c-view-studio-day-planning.js)
 * ============================================================================
 *
 * Responsibility:
 *   Owns Day Planning Mode (zero-shift floating Planning Drawer, ghost preview
 *   blocks, atomic schedule commit), adaptive workday Time Frames & drawer,
 *   Workday Hours Guided Setup strip, Smart Interactive Unfinished-Task Rollover
 *   nudge, plus the inline Task Accordion Inspector, Composer Card, native task
 *   storage/project lifecycle management, and task power actions.
 *
 * Section Map & Key Prototype Methods (mounted onto AtelierStudioView.prototype):
 *   1. Day Planning Mode, Adaptive Time Frames, Workday Setup & Smart Rollover
 *      - _renderCalendarWorkdaySetup, _renderSmartRolloverNudge,
 *        _getCalendarFrames, _renderMorgenFramesOnOverlay,
 *        _renderMorgenPlanBanner, _renderMorgenPreviewBlocks,
 *        confirmMorgenDayPlan, openCalendarFramesDrawer
 *   2. Inline Task Accordion Inspector & Task Composer Card
 *      - _loadTaskNoteFresh, saveInlineTaskEdits, renderInlineTaskAccordion,
 *        renderTaskFeedComposerCard
 *   3. Native Task Storage, Scheduling, Project Lifecycle & Filter/Migration Dialogs
 *      - _getNativeTasksDir, ensureNativeTaskListFile, createNativeTaskList,
 *        addNativeQuickTask, moveTaskToSection, setTaskSomeday, unscheduleTask,
 *        renderProjectContextPopover, _syncTaskFeedMetaListChange,
 *        renameTaskProjectList, archiveTaskProjectList, deleteTaskProjectList,
 *        openSaveTaskFilterDialog, openTaskFeedMigrationDialog
 *   4. Task Power Actions (Pin, Attachments, Copy, Duplicate & Atomic Move)
 *      - togglePinTask, _resolveTaskAttachment, attachPathToTask,
 *        attachMediaFilesToTask, removeTaskAttachment, copyTaskToClipboard,
 *        duplicateTask, moveTaskToDestination
 *
 * Dependencies & Sibling Modules:
 *   - Requires AtelierStudioView defined in 07-view-studio-shell.js
 *   - Concatenated after 09b-view-studio-tasks.js and before 10-view-studio-content.js
 *   - Uses CORE helpers from 02c-tasks-native-core.js and 02e-planner-core.js
 *   - Consumed by Day/Week/Calendar views (09) and Tasks Space (09b)
 * ============================================================================
 */

(function registerStudioDayPlanningMethods() {
  class _StudioDayPlanningMethods {
  /* --------------------------------------------------------------------------
     SECTION 1 — DAY PLANNING MODE, ADAPTIVE TIME FRAMES, WORKDAY SETUP & SMART ROLLOVER
     -------------------------------------------------------------------------- */
  _renderCalendarWorkdaySetup(shell, tf = "12h") {
    const s = this.plugin.settings;
    const wd =
      typeof CORE.getCalendarWorkdayHours === "function"
        ? CORE.getCalendarWorkdayHours(s)
        : { startHour: 6, endHour: 22, preset: "standard", isFullDay: false, wrapsMidnight: false };

    const presets = [
      { id: "standard", label: "Standard", range: "6 AM–10 PM", start: 6, end: 22 },
      { id: "early", label: "Early Bird", range: "5 AM–9 PM", start: 5, end: 21 },
      { id: "night-owl", label: "Night Owl", range: "9 AM–1 AM", start: 9, end: 1 },
      { id: "full-day", label: "Full 24 Hours", range: "12 AM–12 AM", start: 0, end: 24 },
      { id: "custom", label: "Custom", range: "Pick hours", start: wd.startHour, end: wd.displayEndHour },
    ];
    const activePreset = this._workdayCustomExpanded ? "custom" : wd.preset || "standard";

    const card = shell.createDiv({
      cls: "at-workday-setup-card",
      attr: { role: "region", "aria-label": "Calendar workday hours setup", "data-workday-setup": "true" },
    });
    const head = card.createDiv({ cls: "at-wd-head" });
    const lead = head.createDiv({ cls: "at-wd-lead" });
    const titleRow = lead.createDiv({ cls: "at-wd-title-row" });
    mountAtIcon(titleRow, "clock", { size: 13.5, accent: true });
    titleRow.createSpan({ cls: "at-wd-title", text: "Your Workday Hours" });
    lead.createSpan({ cls: "at-wd-sub", text: "Match your calendar to your real day" });

    const closeBtn = head.createEl("button", {
      cls: "at-wd-dismiss",
      attr: { type: "button", title: "Dismiss workday setup", "aria-label": "Dismiss workday hours setup", "data-action": "dismiss-workday-setup" },
    });
    mountAtIcon(closeBtn, "close", { size: 13 });
    closeBtn.addEventListener("click", async () => {
      s.calendarHoursConfigured = true;
      this._workdaySetupOpen = false;
      this._workdayCustomExpanded = false;
      await this.plugin.saveSettings();
      this.render({ preserveScroll: true });
    });

    const applyWorkday = async (startH, endH, presetId, closeAfter = false) => {
      s.calendarStartHour = startH;
      s.calendarEndHour = endH;
      s.calendarHoursPreset = presetId;
      s.calendarHoursConfigured = true;
      if (closeAfter) {
        this._workdaySetupOpen = false;
        this._workdayCustomExpanded = false;
      }
      // Reset cached day scroll so timeline centers nicely inside the new hours
      this._dayGridDate = "";
      this._dayGridScrollTop = null;
      this.plugin.playSound?.("morph");
      await this.plugin.saveSettings();
      this.render({ preserveScroll: true });
    };

    const presetRow = card.createDiv({ cls: "at-wd-presets", attr: { role: "group", "aria-label": "Workday hour presets" } });
    for (const pr of presets) {
      const isAct = activePreset === pr.id;
      const btn = presetRow.createEl("button", {
        cls: `at-wd-preset-btn${isAct ? " is-active" : ""}`,
        attr: { type: "button", "data-workday-preset": pr.id, "aria-pressed": isAct ? "true" : "false" },
      });
      btn.createSpan({ cls: "at-wd-preset-lbl", text: pr.label });
      btn.createSpan({ cls: "at-wd-preset-rng", text: pr.range });
      btn.addEventListener("click", async () => {
        if (pr.id === "custom") {
          this._workdayCustomExpanded = true;
          this._workdaySetupOpen = true;
          this.render({ preserveScroll: true });
          return;
        }
        this._workdayCustomExpanded = false;
        this._workdaySetupOpen = true;
        await applyWorkday(pr.start, pr.end, pr.id, false);
      });
    }

    if (activePreset === "custom") {
      const customRow = card.createDiv({ cls: "at-wd-custom-row" });
      const fmtOpt = (h) => (h === 24 ? (tf === "24h" ? "24:00" : "12 AM (end)") : CORE.formatHourLabel(h % 24, tf));
      const sWrap = customRow.createDiv({ cls: "at-wd-select-wrap" });
      sWrap.createSpan({ cls: "at-wd-sel-lbl", text: "Start" });
      const startSel = sWrap.createEl("select", { cls: "at-wd-select", attr: { "aria-label": "Workday start hour", "data-field": "workday-start" } });
      for (let h = 0; h <= 23; h++) {
        const opt = startSel.createEl("option", { value: String(h), text: fmtOpt(h) });
        if (h === wd.startHour) opt.selected = true;
      }

      const eWrap = customRow.createDiv({ cls: "at-wd-select-wrap" });
      eWrap.createSpan({ cls: "at-wd-sel-lbl", text: "End" });
      const endSel = eWrap.createEl("select", { cls: "at-wd-select", attr: { "aria-label": "Workday end hour", "data-field": "workday-end" } });
      const endChoices = [
        ...Array.from({ length: 24 }, (_, idx) => idx + 1),
        25, // 1 AM next day
        26, // 2 AM next day
      ];
      for (const h of endChoices) {
        const lbl = h > 24 ? `${CORE.formatHourLabel(h - 24, tf)} (+1d)` : fmtOpt(h);
        const opt = endSel.createEl("option", { value: String(h), text: lbl });
        if (h === wd.endHour) opt.selected = true;
      }

      const onCustomChange = async () => {
        const sh = Number(startSel.value);
        let eh = Number(endSel.value);
        if (eh <= sh && !(sh >= 7 && eh >= 1 && eh <= 6)) {
          eh = Math.min(24, sh + 1);
        }
        await applyWorkday(sh, eh, "custom", false);
      };
      startSel.addEventListener("change", onCustomChange);
      endSel.addEventListener("change", onCustomChange);
    }

    const framesPreview =
      typeof CORE.buildAdaptiveTimeFrames === "function"
        ? CORE.buildAdaptiveTimeFrames(wd.startHour, wd.endHour)
        : [];
    const foot = card.createDiv({ cls: "at-wd-foot" });
    if (framesPreview.length > 0) {
      const fPreviewText = framesPreview
        .map((f) => `${f.name} ${CORE.formatTimeRangeDisplay(CORE.minutesToTime(f.startMin), CORE.minutesToTime(f.endMin), tf, { compact: true })}`)
        .join(" · ");
      foot.createSpan({ cls: "at-wd-frames-preview", text: `Adaptive Frames: ${fPreviewText}` });
    }
    const doneBtn = foot.createEl("button", {
      cls: "at-mini-btn active at-wd-done-btn",
      text: "Done",
      attr: { type: "button", "data-action": "confirm-workday-setup" },
    });
    doneBtn.addEventListener("click", async () => {
      s.calendarHoursConfigured = true;
      this._workdaySetupOpen = false;
      this._workdayCustomExpanded = false;
      await this.plugin.saveSettings();
      this.render({ preserveScroll: true });
    });
  }

  _renderSmartRolloverNudge(hostEl, data, todayStr, tf) {
    const s = this.plugin?.settings || {};
    if (s.enableSmartRollover === false) return null;
    if (typeof CORE?.detectMissedScheduledTasks !== "function") return null;
    if (!this._dismissedRolloverKeys) this._dismissedRolloverKeys = new Set();

    const nowM = window.moment ? window.moment() : null;
    const nowMin = nowM ? nowM.hour() * 60 + nowM.minute() : new Date().getHours() * 60 + new Date().getMinutes();
    const allOpen = (Array.isArray(data?.openTasks) ? data.openTasks : []).filter((t) => t && !t.isEmail);
    const missed = CORE.detectMissedScheduledTasks(allOpen, todayStr, nowMin, {
      dismissedKeys: this._dismissedRolloverKeys,
    });
    if (missed.length === 0) return null;

    // Step through missed blocks one at a time ("1 of 3 ›") instead of a dead "+2 more".
    const pos = Math.max(0, Math.min(missed.length - 1, Number(this._rolloverIdx) || 0));
    this._rolloverIdx = pos;
    const first = missed[pos];
    const todayEvents = (data?.eventsByDate && data.eventsByDate[todayStr]) || [];
    const rolloverWd =
      typeof CORE.getCalendarWorkdayHours === "function"
        ? CORE.getCalendarWorkdayHours(s)
        : { startMin: 360, clampedEndMin: 1320 };
    const nextSlot =
      typeof CORE.findNextOpenTimeSlot === "function"
        ? CORE.findNextOpenTimeSlot(todayEvents, allOpen, Math.max(nowMin, rolloverWd.startMin), first.durationMin || 30, {
            dateIso: todayStr,
            excludeTaskKey: first.taskKey,
            dayStartMin: rolloverWd.startMin,
            dayEndMin: rolloverWd.clampedEndMin || 1320,
          })
        : null;
    const tomorrowStr = window.moment(todayStr).add(1, "days").format("YYYY-MM-DD");
    const fmtT = (t) => (t && typeof CORE.formatTimeDisplay === "function" ? CORE.formatTimeDisplay(t, tf) : t || "");
    const planned = first.startTime ? `${fmtT(first.startTime)}${first.endTime ? `–${fmtT(first.endTime)}` : ""}` : "";

    const bar = hostEl.createDiv({
      cls: "at-smart-rollover-bar is-refined",
      attr: {
        role: "status",
        "aria-live": "polite",
        "data-rollover-task-key": first.taskKey,
      },
    });
    const ico = bar.createSpan({ cls: "at-sro-ico", attr: { "aria-hidden": "true" } });
    mountAtIcon(ico, "clock", { size: 14, accent: true });
    const body = bar.createDiv({ cls: "at-sro-body" });
    const kicker = body.createDiv({ cls: "at-sro-kicker" });
    kicker.createSpan({ text: planned ? `Missed · planned ${planned}` : "Missed today" });
    if (missed.length > 1) {
      const step = kicker.createEl("button", {
        cls: "at-sro-step",
        attr: { type: "button", "data-action": "rollover-next", title: "Next missed block", "aria-label": `Missed block ${pos + 1} of ${missed.length}. Show next` },
      });
      step.createSpan({ text: `${pos + 1} of ${missed.length}` });
      mountAtIcon(step, "chevron-right", { size: 11 });
      step.addEventListener("click", () => {
        this._rolloverIdx = (pos + 1) % missed.length;
        this.render({ preserveScroll: true });
      });
    }
    const titleEl = body.createDiv({ cls: "at-sro-title", text: first.title, attr: { title: first.title } });
    if (first.task) titleEl.addEventListener("click", () => this.openTaskInspector?.(first.task));

    const acts = body.createDiv({ cls: "at-sro-acts" });
    if (nextSlot) {
      const slotLbl = fmtT(nextSlot.startTime);
      const nextSlotBtn = acts.createEl("button", {
        cls: "at-sro-btn is-primary",
        attr: { type: "button", "data-action": "rollover-next-slot", title: `Next open slot today: ${slotLbl}` },
      });
      setAtButtonContent(nextSlotBtn, "arrow-right", `Move to ${slotLbl}`, { size: 12 });
      nextSlotBtn.addEventListener("click", async () => {
        await this.rescheduleTaskTimeBlock(first.task, todayStr, nextSlot.startTime, nextSlot.endTime);
      });
    }
    const tmrwBtn = acts.createEl("button", {
      cls: "at-sro-btn",
      text: "Tomorrow",
      attr: { type: "button", "data-action": "rollover-tomorrow", title: planned ? `Same time tomorrow (${planned})` : "Move to tomorrow" },
    });
    tmrwBtn.addEventListener("click", async () => {
      if (first.startTime) {
        await this.rescheduleTaskTimeBlock(first.task, tomorrowStr, first.startTime, first.endTime);
      } else {
        await this.rescheduleTaskToDate(first.task, tomorrowStr);
      }
    });
    const doneBtn = acts.createEl("button", {
      cls: "at-sro-btn",
      attr: { type: "button", "data-action": "rollover-done", title: "It's done" },
    });
    setAtButtonContent(doneBtn, "check", "Done", { size: 12 });
    doneBtn.addEventListener("click", async () => {
      await this.toggleTask(first.task);
    });
    const clearBtn = acts.createEl("button", {
      cls: "at-sro-link",
      text: "Unschedule",
      attr: { type: "button", "data-action": "rollover-clear-time", title: "Keep it for today, without a time" },
    });
    clearBtn.addEventListener("click", async () => {
      await this.updateTaskDetails(first.task, { due: todayStr, startTime: "", endTime: "" });
    });
    const dismissBtn = bar.createEl("button", {
      cls: "at-sro-dismiss",
      attr: { type: "button", "data-action": "rollover-dismiss", title: "Not now", "aria-label": "Dismiss" },
    });
    mountAtIcon(dismissBtn, "close", { size: 11.5 });
    dismissBtn.addEventListener("click", () => {
      this._dismissedRolloverKeys.add(first.taskKey);
      this._rolloverIdx = 0;
      this.render({ preserveScroll: true });
    });

    return bar;
  }

  _getCalendarFrames() {
    if (Array.isArray(this.plugin.settings.calendarFrames)) {
      return this.plugin.settings.calendarFrames;
    }
    if (typeof CORE.getCalendarWorkdayHours === "function" && typeof CORE.buildAdaptiveTimeFrames === "function") {
      const wd = CORE.getCalendarWorkdayHours(this.plugin.settings);
      return CORE.buildAdaptiveTimeFrames(wd.startHour, wd.endHour);
    }
    return typeof CORE.getDefaultCalendarFrames === "function" ? CORE.getDefaultCalendarFrames() : [];
  }

  _renderMorgenFramesOnOverlay(overlayEl, frames, range, pxPerMin, tf, isWeek = false) {
    for (const f of frames || []) {
      const clampedS = Math.max(range.startMin, f.startMin);
      const clampedE = Math.min(range.endMin, f.endMin);
      if (clampedE <= clampedS) continue;
      const el = overlayEl.createDiv({
        cls: `at-frame-overlay${isWeek ? " is-week" : ""}`,
        attr: { "data-frame-id": f.id, "aria-hidden": "true" },
      });
      el.style.setProperty("--frame-color", f.color || "#d9844e");
      el.style.top = `${(clampedS - range.startMin) * pxPerMin}px`;
      el.style.height = `${Math.max(18, (clampedE - clampedS) * pxPerMin)}px`;
      const lbl = el.createSpan({ cls: "at-frame-label" });
      if (isWeek) {
        lbl.setText(f.name);
      } else {
        const rng = CORE.formatTimeRangeDisplay(CORE.minutesToTime(f.startMin), CORE.minutesToTime(f.endMin), tf);
        lbl.setText(`${f.name} · ${rng}`);
      }
    }
  }

  _renderMorgenPlanBanner(parentEl, plan, data, tf) {
    const cap = plan.capacity || { freeFocusMin: 0, bookedEventMin: 0, bookedTaskMin: 0, overloadMin: 0 };
    const wd =
      typeof CORE.getCalendarWorkdayHours === "function"
        ? CORE.getCalendarWorkdayHours(this.plugin.settings)
        : { startMin: 360, clampedEndMin: 1380 };
    const minNudge = Math.max(0, wd.startMin);
    const maxNudge = Math.min(1410, Math.max(minNudge + 60, (wd.clampedEndMin || 1380) - 30));
    const isMin = Boolean(this._morgenPlanMinimized);
    const captureDayScroll = () => {
      const curGridScroll = this.contentEl?.querySelector(".at-day-grid-panel .at-timegrid-scroll");
      if (curGridScroll) {
        this._dayGridDate = this.selectedDate;
        this._dayGridScrollTop = curGridScroll.scrollTop;
      }
    };

    const banner = parentEl.createDiv({
      cls: `at-morgen-plan-banner at-morgen-plan-drawer${isMin ? " is-minimized" : ""}`,
      attr: { "data-morgen-plan": this.selectedDate, role: "region", "aria-label": "Day planning preview" },
    });

    const head = banner.createDiv({ cls: "at-mp-head" });
    const headLeft = head.createDiv({ cls: "at-mp-title-wrap" });
    mountAtIcon(headLeft, "schedule-plan", { size: 13, accent: true });
    headLeft.createSpan({
      cls: "at-mp-title",
      text: isMin ? `Planning · ${plan.proposals.length} block${plan.proposals.length === 1 ? "" : "s"}` : "Plan My Day · Preview",
    });

    const headActs = head.createDiv({ cls: "at-mp-head-actions" });
    if (isMin) {
      const quickConfirm = headActs.createEl("button", {
        cls: "mod-cta at-mp-confirm-btn",
        text: plan.proposals.length > 0 ? `Confirm (${plan.proposals.length})` : "Done",
        attr: { type: "button", "data-action": "confirm-day-plan" },
      });
      quickConfirm.disabled = plan.proposals.length === 0;
      quickConfirm.addEventListener("click", async () => {
        captureDayScroll();
        await this.confirmMorgenDayPlan(plan);
      });
    }
    const minBtn = headActs.createEl("button", {
      cls: "at-mp-min-btn",
      attr: {
        type: "button",
        "data-action": "toggle-plan-drawer-size",
        title: isMin ? "Expand planning preview" : "Minimize to inspect timeline",
        "aria-label": isMin ? "Expand planning drawer" : "Minimize planning drawer",
      },
    });
    mountAtIcon(minBtn, isMin ? "chevron-down" : "chevron-up", { size: 12 });
    minBtn.addEventListener("click", () => {
      captureDayScroll();
      this._morgenPlanMinimized = !isMin;
      this.render({ preserveScroll: true });
    });

    const closeBtn = headActs.createEl("button", {
      cls: "at-mp-min-btn",
      attr: { type: "button", "data-action": "cancel-day-plan", title: "Exit Planning", "aria-label": "Exit Planning" },
    });
    mountAtIcon(closeBtn, "close", { size: 12 });
    closeBtn.addEventListener("click", () => {
      captureDayScroll();
      this._morgenPlanState = null;
      this._morgenPlanMinimized = false;
      this.render({ preserveScroll: true });
    });

    if (isMin) return;

    const pills = banner.createDiv({ cls: "at-mp-pills" });
    pills.createSpan({
      cls: "at-mp-cap-pill",
      text: `Open ${CORE.formatDuration(cap.freeFocusMin || 0)} · Events ${CORE.formatDuration(cap.bookedEventMin || 0)}`,
    });
    if (cap.overloadMin > 0) {
      pills.createSpan({
        cls: "at-mp-pill is-warn",
        text: `Overloaded +${CORE.formatDuration(cap.overloadMin)}`,
      });
    }
    if (Array.isArray(plan.atRisk) && plan.atRisk.length > 0) {
      pills.createSpan({
        cls: "at-mp-pill at-plan-atrisk-pill is-danger",
        text: `${plan.atRisk.length} At-Risk Deadline${plan.atRisk.length > 1 ? "s" : ""}`,
        attr: { title: plan.atRisk.map((t) => t.text).join(" · ") },
      });
    }
    if (plan.rolloverCount > 0) {
      pills.createSpan({
        cls: "at-mp-pill at-plan-rollover-pill",
        text: `${plan.rolloverCount} Rollover`,
      });
    }

    if (plan.proposals.length === 0) {
      banner.createDiv({
        cls: "at-mp-empty",
        text: "No unscheduled tasks fit today's remaining frames.",
      });
    } else {
      const list = banner.createDiv({ cls: "at-plan-proposal-list" });
      for (const prop of plan.proposals) {
        const row = list.createDiv({ cls: "at-mp-prop-row", attr: { "data-proposal-key": prop.taskKey } });
        const timeStr = CORE.formatTimeRangeDisplay(CORE.minutesToTime(prop.startMin), CORE.minutesToTime(prop.endMin), tf);
        row.createSpan({ cls: "at-mp-prop-time", text: timeStr });
        row.createSpan({ cls: "at-mp-prop-title", text: prop.title });
        const frameTag = row.createSpan({ cls: "at-mp-prop-frame", text: prop.frameName });
        frameTag.style.setProperty("--frame-color", prop.frameColor || "#d9844e");

        const ctrls = row.createDiv({ cls: "at-mp-prop-ctrls" });
        const nudgeUp = ctrls.createEl("button", {
          cls: "at-mp-tiny-btn",
          text: "−15m",
          attr: { type: "button", "data-action": "plan-nudge-earlier", title: "Move 15 minutes earlier" },
        });
        nudgeUp.addEventListener("click", () => {
          captureDayScroll();
          this._morgenPlanState.overrides[prop.taskKey] = {
            startMin: Math.max(minNudge, prop.startMin - 15),
            durationMin: prop.durationMin,
          };
          this.render({ preserveScroll: true });
        });
        const nudgeDn = ctrls.createEl("button", {
          cls: "at-mp-tiny-btn",
          text: "+15m",
          attr: { type: "button", "data-action": "plan-nudge-later", title: "Move 15 minutes later" },
        });
        nudgeDn.addEventListener("click", () => {
          captureDayScroll();
          this._morgenPlanState.overrides[prop.taskKey] = {
            startMin: Math.min(maxNudge, prop.startMin + 15),
            durationMin: prop.durationMin,
          };
          this.render({ preserveScroll: true });
        });
        const durCycle = [30, 60, 90];
        const durBtn = ctrls.createEl("button", {
          cls: "at-mp-tiny-btn is-dur",
          text: `${prop.durationMin}m`,
          attr: { type: "button", "data-action": "plan-cycle-dur", title: "Cycle block duration (30m / 60m / 90m)" },
        });
        durBtn.addEventListener("click", () => {
          captureDayScroll();
          const idx = durCycle.indexOf(prop.durationMin);
          const nextDur = durCycle[(idx + 1) % durCycle.length];
          this._morgenPlanState.overrides[prop.taskKey] = {
            startMin: prop.startMin,
            durationMin: nextDur,
          };
          this.render({ preserveScroll: true });
        });
        const disBtn = ctrls.createEl("button", {
          cls: "at-mp-tiny-btn is-dismiss",
          text: "×",
          attr: { type: "button", "data-action": "plan-dismiss", title: "Dismiss proposal", "aria-label": "Dismiss proposal" },
        });
        disBtn.addEventListener("click", () => {
          captureDayScroll();
          this._morgenPlanState.excluded.add(prop.taskKey);
          this.render({ preserveScroll: true });
        });
      }
    }

    const foot = banner.createDiv({ cls: "at-mp-foot" });
    const cancelB = foot.createEl("button", {
      cls: "at-sec-link",
      text: "Cancel",
      attr: { type: "button", "data-action": "cancel-day-plan" },
    });
    cancelB.addEventListener("click", () => {
      captureDayScroll();
      this._morgenPlanState = null;
      this._morgenPlanMinimized = false;
      this.render({ preserveScroll: true });
    });
    const confirmB = foot.createEl("button", {
      cls: "mod-cta at-mp-confirm-btn",
      text: plan.proposals.length > 0 ? `Confirm Plan (${plan.proposals.length})` : "Done",
      attr: { type: "button", "data-action": "confirm-day-plan" },
    });
    confirmB.disabled = plan.proposals.length === 0;
    confirmB.addEventListener("click", async () => {
      captureDayScroll();
      await this.confirmMorgenDayPlan(plan);
    });
  }

  _renderMorgenPreviewBlocks(overlayEl, plan, range, pxPerMin, tf, laidOutBlocks = []) {
    const proposals = Array.isArray(plan?.proposals) ? plan.proposals : [];
    const occupiedStarts = [
      ...proposals.map((p) => Math.max(range.startMin, p.startMin)),
      ...(Array.isArray(laidOutBlocks) ? laidOutBlocks.map((b) => Math.max(range.startMin, b.startMin)) : []),
    ];

    for (const prop of proposals) {
      const topMin = Math.max(range.startMin, prop.startMin);
      const botMin = Math.min(range.endMin, prop.endMin);
      if (botMin <= topMin) continue;

      const topPx = Math.round((topMin - range.startMin) * pxPerMin * 100) / 100;
      const rawH = Math.round(((botMin - topMin) * pxPerMin - 2) * 100) / 100;
      let heightPx = Math.max(22, rawH);

      // Never extend past the next proposal or scheduled block when duration is very short
      if (rawH < 22) {
        let nextStartMin = Infinity;
        for (const s of occupiedStarts) {
          if (s > topMin && s < nextStartMin) nextStartMin = s;
        }
        if (Number.isFinite(nextStartMin)) {
          const maxNonOverlap = Math.round(((nextStartMin - topMin) * pxPerMin - 2) * 100) / 100;
          heightPx = Math.max(16, Math.min(heightPx, maxNonOverlap));
        }
      }

      const density = heightPx < 38 ? "micro" : heightPx < 64 ? "compact" : "normal";
      const timeRange = CORE.formatTimeRangeDisplay(CORE.minutesToTime(prop.startMin), CORE.minutesToTime(prop.endMin), tf);
      const blk = overlayEl.createDiv({
        cls: `at-plan-preview-block is-${density}`,
        attr: {
          "data-proposal-key": prop.taskKey,
          title: `${timeRange} · ${prop.frameName} — ${prop.title}`,
        },
      });
      blk.style.setProperty("--frame-color", prop.frameColor || "#d9844e");
      blk.style.top = `${topPx}px`;
      blk.style.height = `${heightPx}px`;

      const bindDismiss = (btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          this._morgenPlanState?.excluded?.add(prop.taskKey);
          this.render({ preserveScroll: true });
        });
      };

      if (density === "micro") {
        // Single-line horizontal layout for 15m slots so time, title, frame, and dismiss never clip or collide
        blk.createSpan({ cls: "at-plan-prev-time", text: timeRange });
        blk.createDiv({ cls: "at-plan-prev-title", text: prop.title });
        if (prop.frameName) {
          blk.createSpan({ cls: "at-plan-prev-frame", text: prop.frameName });
        }
        const xBtn = blk.createEl("button", {
          cls: "at-plan-prev-x",
          text: "×",
          attr: { type: "button", title: "Dismiss preview block", "aria-label": "Dismiss preview block" },
        });
        bindDismiss(xBtn);
      } else {
        const hd = blk.createDiv({ cls: "at-plan-prev-head" });
        hd.createSpan({
          cls: "at-plan-prev-time",
          text: `${timeRange} · ${prop.frameName}`,
        });
        const xBtn = hd.createEl("button", {
          cls: "at-plan-prev-x",
          text: "×",
          attr: { type: "button", title: "Dismiss preview block", "aria-label": "Dismiss preview block" },
        });
        bindDismiss(xBtn);
        blk.createDiv({ cls: "at-plan-prev-title", text: prop.title });
      }
    }
  }

  async confirmMorgenDayPlan(plan) {
    const proposals = Array.isArray(plan?.proposals) ? plan.proposals : [];
    if (proposals.length === 0) {
      this._morgenPlanState = null;
      this.render({ preserveScroll: true });
      return;
    }
    const targetDate = this._morgenPlanState?.date || this.selectedDate || window.moment().format("YYYY-MM-DD");
    const byFile = new Map();
    for (const prop of proposals) {
      const t = prop.task;
      if (!t) continue;
      const f = t.file || (t.path ? this.app.vault.getAbstractFileByPath(t.path) : null);
      if (!f) continue;
      if (!byFile.has(f.path)) byFile.set(f.path, { file: f, items: [] });
      byFile.get(f.path).items.push(prop);
    }

    const snapshots = new Map();
    const touchedPaths = [];
    for (const [fPath, bucket] of byFile.entries()) {
      const prevMd = await this.app.vault.read(bucket.file);
      snapshots.set(fPath, { file: bucket.file, content: prevMd });
      const lines = prevMd.replace(/\r\n/g, "\n").split("\n");
      let changed = false;
      for (const prop of bucket.items) {
        const sStr = CORE.minutesToTime(prop.startMin);
        const eStr = CORE.minutesToTime(prop.endMin);
        const idxs = this.findShadowMirrorLines(lines, prop.task);
        if (idxs.length === 0) {
          const single = this.resolveTaskLineIndex(lines, prop.task);
          if (single >= 0) idxs.push(single);
        }
        for (const idx of idxs) {
          if (idx >= 0 && idx < lines.length) {
            lines[idx] = CORE.updateTaskLine(lines[idx], {
              due: targetDate,
              startTime: sStr,
              endTime: eStr,
            });
            changed = true;
          }
        }
      }
      if (changed) {
        this.plugin.recordSelfWrite(fPath);
        this._dirtyPaths.add(fPath);
        await this.app.vault.modify(bucket.file, lines.join("\n"));
        touchedPaths.push(fPath);
      }
    }

    this._morgenPlanState = null;
    if (touchedPaths.length === 0) {
      this.render({ preserveScroll: true });
      return;
    }
    this.invalidateCache(true, "", true);
    this.plugin.playSound?.("create");
    this.showUndoToast(`Scheduled ${proposals.length} task${proposals.length > 1 ? "s" : ""} for ${targetDate}`, async () => {
      for (const [fPath, snap] of snapshots.entries()) {
        this.plugin.recordSelfWrite(fPath);
        this._dirtyPaths.add(fPath);
        await this.app.vault.modify(snap.file, snap.content);
      }
      this.invalidateCache(true, "", true);
      await this.plugin.dispatchMutation({ paths: touchedPaths, force: true, originView: this });
    });
    await this.plugin.dispatchMutation({ paths: touchedPaths, force: true, originView: this });
  }

  openCalendarFramesDrawer() {
    document.querySelectorAll("dialog.at-frames-drawer").forEach((el) => el.remove());
    const dlg = document.createElement("dialog");
    dlg.className = "at-native-task-dialog at-frames-drawer";
    document.body.appendChild(dlg);

    const draftFrames = this._getCalendarFrames().map((f, i) => ({
      id: f.id || `frame-${Date.now()}-${i}`,
      name: f.name || `Frame ${i + 1}`,
      days: Array.isArray(f.days) ? f.days.slice() : [1, 2, 3, 4, 5],
      startMin: Number.isFinite(f.startMin) ? f.startMin : 540,
      endMin: Number.isFinite(f.endMin) ? f.endMin : 720,
      color: f.color || "#d9844e",
      lists: Array.isArray(f.lists) ? f.lists.slice() : [],
      tags: Array.isArray(f.tags) ? f.tags.slice() : [],
      priorityBias: f.priorityBias || "any",
      enabled: f.enabled !== false,
    }));

    const head = dlg.createDiv({ cls: "at-dlg-head" });
    const hTxt = head.createDiv();
    hTxt.createDiv({ cls: "at-ob-kicker", text: "MORGEN · IDEAL WEEK TEMPLATES" });
    hTxt.createEl("h3", { cls: "at-dlg-title", text: "Calendar Frames" });
    const xBtn = head.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button", "aria-label": "Close" } });
    mountAtIcon(xBtn, "close", { size: 14 });
    xBtn.addEventListener("click", () => dlg.close());

    const body = dlg.createDiv({ cls: "at-dlg-body at-frames-drawer-body" });
    const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];
    const frameColors = ["#d9844e", "#d4a853", "#6c9bd2", "#a78bfa", "#52b788", "#e07a6a"];

    const renderFramesList = () => {
      body.empty();
      draftFrames.forEach((f, idx) => {
        const card = body.createDiv({ cls: `at-frame-ed-card${f.enabled ? "" : " is-disabled"}`, attr: { "data-frame-ed-id": f.id } });
        const topR = card.createDiv({ cls: "at-frame-ed-top" });
        const enChk = topR.createEl("input", { type: "checkbox", attr: { title: "Enable frame", "aria-label": `Enable ${f.name}` } });
        enChk.checked = f.enabled;
        enChk.addEventListener("change", () => {
          f.enabled = enChk.checked;
          card.toggleClass("is-disabled", !f.enabled);
        });
        const nameInp = topR.createEl("input", {
          cls: "at-frame-ed-name",
          type: "text",
          placeholder: "Frame name...",
          attr: { "data-field": "frame-name" },
        });
        nameInp.value = f.name;
        nameInp.addEventListener("input", () => {
          f.name = nameInp.value;
        });
        const rmBtn = topR.createEl("button", {
          cls: "at-inline-ed-icon-btn",
          attr: { type: "button", title: "Remove frame", "aria-label": "Remove frame" },
        });
        mountAtIcon(rmBtn, "trash", { size: 12.5 });
        rmBtn.addEventListener("click", () => {
          draftFrames.splice(idx, 1);
          renderFramesList();
        });

        const midR = card.createDiv({ cls: "at-frame-ed-mid" });
        const timeWrap = midR.createDiv({ cls: "at-frame-ed-times" });
        const sInp = timeWrap.createEl("input", { type: "time", attr: { "data-field": "frame-start" } });
        sInp.value = CORE.minutesToTime(f.startMin);
        timeWrap.createSpan({ text: "–" });
        const eInp = timeWrap.createEl("input", { type: "time", attr: { "data-field": "frame-end" } });
        eInp.value = CORE.minutesToTime(f.endMin);
        sInp.addEventListener("change", () => {
          const m = CORE.timeToMinutes(sInp.value);
          if (m >= 0) f.startMin = m;
        });
        eInp.addEventListener("change", () => {
          const m = CORE.timeToMinutes(eInp.value);
          if (m > f.startMin) f.endMin = m;
        });

        const swWrap = midR.createDiv({ cls: "at-proj-color-row" });
        for (const col of frameColors) {
          const sw = swWrap.createEl("button", {
            cls: `at-proj-color-swatch${f.color === col ? " is-active" : ""}`,
            attr: { type: "button", "aria-label": `Color ${col}` },
          });
          sw.style.background = col;
          sw.addEventListener("click", () => {
            f.color = col;
            renderFramesList();
          });
        }

        const daysRow = card.createDiv({ cls: "at-frame-ed-days" });
        for (let d = 0; d < 7; d++) {
          const active = f.days.includes(d);
          const db = daysRow.createEl("button", {
            cls: `at-frame-day-pill${active ? " active" : ""}`,
            text: dayLabels[d],
            attr: { type: "button", "data-day": String(d) },
          });
          db.addEventListener("click", () => {
            if (f.days.includes(d)) f.days = f.days.filter((x) => x !== d);
            else f.days.push(d);
            db.toggleClass("active", f.days.includes(d));
          });
        }

        const affInp = card.createEl("input", {
          cls: "at-frame-ed-aff",
          type: "text",
          placeholder: "Matching lists or #tags (e.g. Work, #deep, #focus)",
          attr: { "data-field": "frame-affinity" },
        });
        affInp.value = [...f.lists, ...f.tags.map((t) => `#${t}`)].join(", ");
        affInp.addEventListener("input", () => {
          const toks = affInp.value.split(",").map((x) => x.trim()).filter(Boolean);
          f.lists = toks.filter((x) => !x.startsWith("#"));
          f.tags = toks.filter((x) => x.startsWith("#")).map((x) => x.replace(/^#+/, "").toLowerCase()).filter(Boolean);
        });
      });

      const addRow = body.createDiv({ cls: "at-frame-ed-add-row" });
      const addFrameBtn = addRow.createEl("button", {
        cls: "at-mini-btn",
        text: "+ Add Frame",
        attr: { type: "button", "data-action": "add-calendar-frame" },
      });
      addFrameBtn.addEventListener("click", () => {
        draftFrames.push({
          id: `frame-${Date.now().toString(36)}`,
          name: "Focus Block",
          days: [1, 2, 3, 4, 5],
          startMin: 600,
          endMin: 690,
          color: "#52b788",
          lists: [],
          tags: [],
          priorityBias: "any",
          enabled: true,
        });
        renderFramesList();
      });
      const resetBtn = addRow.createEl("button", {
        cls: "at-sec-link",
        text: "Reset Defaults",
        attr: { type: "button", "data-action": "reset-calendar-frames" },
      });
      resetBtn.addEventListener("click", () => {
        const wd =
          typeof CORE.getCalendarWorkdayHours === "function"
            ? CORE.getCalendarWorkdayHours(this.plugin.settings)
            : { startHour: 6, endHour: 22 };
        const adaptive =
          typeof CORE.buildAdaptiveTimeFrames === "function"
            ? CORE.buildAdaptiveTimeFrames(wd.startHour, wd.endHour)
            : CORE.getDefaultCalendarFrames?.() || [];
        draftFrames.splice(0, draftFrames.length, ...adaptive);
        renderFramesList();
      });
    };
    renderFramesList();

    const foot = dlg.createDiv({ cls: "at-dlg-foot" });
    const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => dlg.close());
    const saveB = foot.createEl("button", {
      cls: "mod-cta",
      text: "Save Frames",
      attr: { type: "button", "data-action": "save-calendar-frames" },
    });
    saveB.addEventListener("click", async () => {
      const cleaned = draftFrames
        .filter((f) => f.name.trim() && f.endMin > f.startMin)
        .map((f) => ({
          ...f,
          name: f.name.trim(),
          timeRange: CORE.formatMinutesToTimeRange(f.startMin, f.endMin),
        }));
      this.plugin.settings.calendarFrames = cleaned;
      this.plugin.settings.showCalendarFrames = true;
      await this.plugin.saveSettings();
      dlg.close();
      new Notice(`Saved ${cleaned.length} Calendar Frame${cleaned.length === 1 ? "" : "s"}`);
      this.render({ preserveScroll: true });
    });

    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
    dlg.addEventListener("close", () => dlg.remove());
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  }

  /* --------------------------------------------------------------------------
     SECTION 2 — INLINE TASK ACCORDION INSPECTOR & COMPOSER CARD
     -------------------------------------------------------------------------- */
  async _loadTaskNoteFresh(task) {
    if (!task) return "";
    const file = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!file || typeof CORE.extractTaskNoteFromMarkdown !== "function") return "";
    try {
      const raw = await this.app.vault.read(file);
      const lines = raw.replace(/\r\n/g, "\n").split("\n");
      const idx = this.resolveTaskLineIndex(lines, task);
      if (idx < 0) return "";
      return CORE.extractTaskNoteFromMarkdown(raw, idx);
    } catch (_) {
      return "";
    }
  }

  async saveInlineTaskEdits(task, edits = {}) {
    if (!task) return false;
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile) return false;
    const newText = String(edits.text ?? task.text ?? "").trim();
    if (!newText) {
      new Notice("Task title cannot be empty.");
      return false;
    }

    const prevContent = await this.app.vault.read(srcFile);
    const rawTags = Array.isArray(edits.tags)
      ? edits.tags
      : String(edits.tags || "")
          .split(/[\s,]+/)
          .map((x) => x.replace(/^#+/, "").trim())
          .filter(Boolean);
    const cleanTags = typeof CORE.normalizeObsidianTags === "function" ? CORE.normalizeObsidianTags(rawTags) : rawTags;
    const cleanDue = String(edits.due ?? "").trim();
    const cleanDeadline = String(edits.deadline ?? "").trim();
    const cleanEstimate = String(edits.estimate ?? "").trim();
    const cleanSlot = String(edits.slot ?? "").trim().toLowerCase();
    const cleanWhen = String(edits.when ?? "").trim().toLowerCase();
    const cleanStart = String(edits.startTime ?? "").trim();
    const cleanEnd = cleanStart ? String(edits.endTime ?? "").trim() : "";
    const cleanPri = String(edits.priority ?? "").trim();
    const cleanRep = String(edits.repeat ?? "").trim();
    const cleanNote = String(edits.note ?? "").replace(/\r\n/g, "\n").trim();
    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);

    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);

    let updatedPrimaryIdx = -1;
    let nextContent = prevContent;
    {
      const lines = prevContent.replace(/\r\n/g, "\n").split("\n");
      const targetIdxs = this.findShadowMirrorLines(lines, task);
      if (targetIdxs.length === 0) {
        const single = this.resolveTaskLineIndex(lines, task);
        if (single >= 0) targetIdxs.push(single);
      }
      if (targetIdxs.length === 0) return false;
      updatedPrimaryIdx = targetIdxs[0];
      for (const idx of targetIdxs) {
        if (idx >= 0 && idx < lines.length) {
          lines[idx] = CORE.updateTaskLine(lines[idx], {
            text: newText,
            due: cleanWhen === "someday" ? "" : cleanDue,
            deadline: cleanDeadline,
            estimate: cleanEstimate,
            slot: cleanSlot,
            when: cleanWhen,
            startTime: cleanStart,
            endTime: cleanEnd,
            ...(Object.prototype.hasOwnProperty.call(edits, "remind") ? { remind: cleanStart ? edits.remind : "" } : {}),
            priority: cleanPri,
            repeat: cleanRep,
            ...(Object.prototype.hasOwnProperty.call(edits, "color") ? { color: String(edits.color || "").trim() } : {}),
            ...(Object.prototype.hasOwnProperty.call(edits, "pinned") ? { pinned: Boolean(edits.pinned) } : {}),
            updated: todayIso,
            tags: cleanTags,
          });
        }
      }
      nextContent = lines.join("\n");
      if (updatedPrimaryIdx >= 0 && typeof CORE.upsertTaskNoteInMarkdown === "function") {
        let finalNotePayload = cleanNote;
        if (typeof CORE.mergeTaskNoteAndAttachments === "function") {
          let attList =
            Array.isArray(edits.attachments) && (edits.noteLoaded !== false || edits.attachments.length > 0)
              ? edits.attachments
              : null;
          if (attList === null && typeof CORE.extractTaskNoteFromMarkdown === "function" && typeof CORE.extractTaskAttachmentsFromNote === "function") {
            const curRawNote = CORE.extractTaskNoteFromMarkdown(nextContent, updatedPrimaryIdx);
            attList = CORE.extractTaskAttachmentsFromNote(curRawNote).attachments;
          }
          finalNotePayload = CORE.mergeTaskNoteAndAttachments(cleanNote, attList || []);
        }
        nextContent = CORE.upsertTaskNoteInMarkdown(nextContent, updatedPrimaryIdx, finalNotePayload);
      }
    }

    const didChangeFile = nextContent !== prevContent;
    if (didChangeFile) {
      await this.app.vault.modify(srcFile, nextContent);
      this.invalidateCache(true, srcFile.path);
    }

    const updatedTaskRef = {
      ...task,
      text: newText,
      due: cleanDue,
      startTime: cleanStart,
      endTime: cleanEnd,
      priority: cleanPri,
      tags: cleanTags,
      line: updatedPrimaryIdx >= 0 ? updatedPrimaryIdx : task.line,
    };

    const targetList = String(edits.listName ?? task.listName ?? "").trim();
    const targetSec = String(edits.section ?? task.section ?? "").trim();
    const listChanged = Boolean(targetList && targetList !== (task.listName || ""));
    const secChanged = !listChanged && Boolean(task.isNativeTask) && targetSec !== String(task.section || "").trim();

    if (!edits.keepExpanded) this._expandedTaskKey = "";

    if (listChanged) {
      await this.moveTaskToList(updatedTaskRef, targetList);
    } else if (secChanged) {
      await this.moveTaskToSection(updatedTaskRef, targetSec);
    } else if (didChangeFile) {
      this.plugin.playSound?.("click");
      this.showUndoToast(`Saved · ${newText.slice(0, 26)}`, async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this._dirtyPaths.add(srcFile.path);
        await this.app.vault.modify(srcFile, prevContent);
        this.invalidateCache(true, srcFile.path);
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      });
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
    } else {
      this.render({ preserveScroll: true });
    }

    if (edits.pushPhoneCalendar && (cleanDue || task.due) && typeof this.pushCalendarEventToNextcloud === "function") {
      await this.pushCalendarEventToNextcloud({
        title: newText,
        date: cleanDue || task.due,
        startTime: cleanStart,
        endTime: cleanEnd,
        reminderMin: Number(edits.reminderMin ?? this.plugin.settings.calendarReminderMinutes ?? 15),
        notes: cleanNote,
      });
    }

    return true;
  }

  renderInlineTaskAccordion(li, task, ctx) {
    const { subKey, todayStr, tomorrowStr, nextWeekStr, planLists, vaultProjects = [], nativeListSections, s } = ctx;
    const subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    const initTagsStr = (Array.isArray(task.tags) ? task.tags : []).map((x) => `#${x}`).join(" ");
    const initColor =
      typeof CORE.normalizeTaskColor === "function"
        ? CORE.normalizeTaskColor(task.color || "")
        : String(task.color || "").trim();
    const initRemind = task.reminderDisabled
      ? "off"
      : task.reminderMin !== null && task.reminderMin !== undefined && Number.isFinite(Number(task.reminderMin))
      ? String(Math.round(Number(task.reminderMin)))
      : "";
    const tf = s?.timeFormat || "12h";
    const df = s?.dateFormat || "MMM D";

    if (!this._inlineTaskDrafts) this._inlineTaskDrafts = new Map();
    const existingDraft = this._inlineTaskDrafts.get(subKey);
    const state = existingDraft || {
      text: task.text || "",
      note: "",
      initialNote: "",
      attachments: [],
      noteLoaded: false,
      noteTouched: false,
      pinned: Boolean(task.pinned),
      due: task.due || "",
      deadline: task.deadline || "",
      estimate: task.estimate || "",
      slot: task.slot || "",
      when: task.when || "",
      startTime: task.startTime || "",
      endTime: task.endTime || "",
      repeat: task.recurrence?.token || "",
      priority: task.priority || "",
      listName: task.listName || "",
      section: task.section || "",
      tags: initTagsStr,
      color: initColor,
      pushPhoneCalendar: false,
      remind: task.reminderDisabled
        ? "off"
        : task.reminderMin !== null && task.reminderMin !== undefined && Number.isFinite(Number(task.reminderMin))
        ? String(Math.round(Number(task.reminderMin)))
        : "",
      reminderMin: Number(s?.calendarReminderMinutes ?? 15),
      openTray: "",
    };
    state.pinned = Boolean(task.pinned);
    if (!Array.isArray(state.attachments)) state.attachments = [];
    if (typeof state.openTray !== "string") state.openTray = "";
    this._inlineTaskDrafts.set(subKey, state);
    let closing = false;

    const card = li.createDiv({
      cls: "at-task-inline-editor",
      attr: { "data-inline-task-key": subKey },
    });

    // 1. Top Row: Check circle + Editable Title + Pin + Popout Inspector + Collapse
    const headRow = card.createDiv({ cls: "at-inline-ed-head" });
    const chk = headRow.createEl("button", {
      cls: `at-check-btn${task.isOverdueOrToday || state.priority === "high" ? " urgent" : ""}`,
      attr: { type: "button", "aria-label": "Complete task" },
    });
    chk.addEventListener("click", (e) => {
      e.stopPropagation();
      closing = true;
      this._expandedTaskKey = "";
      this._inlineTaskDrafts?.delete(subKey);
      this.toggleTask(task, li);
    });

    const titleInp = headRow.createEl("input", {
      cls: "at-inline-ed-title",
      type: "text",
      placeholder: "Task title...",
      attr: { "data-field": "title", "aria-label": "Task title" },
    });
    titleInp.value = state.text;
    titleInp.addEventListener("input", () => {
      state.text = titleInp.value;
    });

    const headActs = headRow.createDiv({ cls: "at-inline-ed-head-acts" });
    const pinBtn = headActs.createEl("button", {
      cls: `at-inline-ed-icon-btn at-inline-ed-pin${state.pinned ? " is-pinned active" : ""}`,
      attr: {
        type: "button",
        "data-action": "toggle-pin-task",
        "aria-pressed": state.pinned ? "true" : "false",
        title: state.pinned ? "Unpin task from top band" : "Pin task to top of view",
        "aria-label": state.pinned ? "Unpin task" : "Pin task",
      },
    });
    mountAtIcon(pinBtn, "pin", { size: 13, accent: state.pinned });
    pinBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      state.pinned = !state.pinned;
      await this.togglePinTask(task, state.pinned);
    });

    const popBtn = headActs.createEl("button", {
      cls: "at-inline-ed-icon-btn at-inline-ed-popout",
      attr: { type: "button", "data-action": "open-task-modal", title: "Open full Task Inspector modal", "aria-label": "Open Task Inspector" },
    });
    mountAtIcon(popBtn, "arrow-up-right", { size: 13 });
    popBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      closing = true;
      this._expandedTaskKey = "";
      this._inlineTaskDrafts?.delete(subKey);
      this.render({ preserveScroll: true });
      this.openTaskInspector(task);
    });

    const closeBtn = headActs.createEl("button", {
      cls: "at-inline-ed-icon-btn",
      attr: { type: "button", "data-action": "collapse-inline-task", title: "Collapse (Esc)", "aria-label": "Collapse task editor" },
    });
    mountAtIcon(closeBtn, "close", { size: 13 });

    // 2. Indented Stationery Body (aligned with title text: Notes, Attachments, Subtasks, Calm Chips)
    const body = card.createDiv({ cls: "at-inline-ed-body" });

    // Description / Notes Textarea (borderless auto-sizing stationery line)
    const noteTa = body.createEl("textarea", {
      cls: "at-inline-ed-note",
      placeholder: "Notes…",
      attr: { rows: "1", "data-field": "note", "aria-label": "Task notes" },
    });
    const resizeNote = () => {
      noteTa.style.height = "auto";
      noteTa.style.height = `${Math.min(180, Math.max(24, noteTa.scrollHeight))}px`;
    };
    noteTa.value = state.note || "";
    if (state.note) resizeNote();
    noteTa.addEventListener("input", () => {
      state.noteTouched = true;
      state.note = noteTa.value;
      resizeNote();
    });

    // 2b. Task Media Attachments Strip (only visible when attachments exist)
    const attStrip = body.createDiv({
      cls: "at-task-att-strip",
      attr: { "data-task-attachments": "true" },
    });
    attStrip.style.display = "none";

    const renderAttachmentsStrip = () => {
      if (!attStrip.isConnected) return;
      attStrip.empty();
      const list = Array.isArray(state.attachments) ? state.attachments : [];
      if (list.length === 0) {
        attStrip.style.display = "none";
        return;
      }
      attStrip.style.display = "flex";
      const resolvedList = list.map((a) => this._resolveTaskAttachment(a.target || a)).filter(Boolean);
      const lightboxPool = resolvedList.filter((r) => (r.kind === "image" || r.kind === "video") && r.file);

      for (const item of resolvedList) {
        const wrap = attStrip.createDiv({
          cls: `at-task-att-item is-${item.kind}`,
          attr: { "data-attachment-path": item.path },
        });
        if (item.kind === "image" && item.src) {
          const thumbBtn = wrap.createEl("button", {
            cls: "at-task-att-thumb",
            attr: { type: "button", title: `Preview ${item.name}`, "aria-label": `Preview ${item.name}` },
          });
          const img = thumbBtn.createEl("img", {
            cls: "at-task-att-img",
            attr: { src: item.src, alt: item.name, loading: "lazy", decoding: "async" },
          });
          img.addEventListener("error", () => {
            thumbBtn.empty();
            thumbBtn.addClass("is-fallback");
            mountAtIcon(thumbBtn, "image", { size: 13 });
            thumbBtn.createSpan({ text: item.name });
          });
          const openAttachment = (item) => {
            const existsInVault = Boolean(item.file || this.app.vault.getAbstractFileByPath(item.path));
            if (existsInVault) {
              this.openPath(item.path, true);
            } else if (typeof this.app.openWithDefaultApp === "function") {
              this.app.openWithDefaultApp(item.path);
            } else {
              this.openPath(item.path, true);
            }
          };
          thumbBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const lbIdx = lightboxPool.findIndex((x) => x.path === item.path);
            if (typeof this.openGalleryLightbox === "function" && lightboxPool.length > 0 && lbIdx >= 0) {
              this.openGalleryLightbox(lightboxPool, lbIdx);
            } else {
              openAttachment(item);
            }
          });
        } else {
          const chipBtn = wrap.createEl("button", {
            cls: "at-task-att-chip",
            attr: { type: "button", title: `Open ${item.path}` },
          });
          const icoName =
            item.kind === "video" ? "play" : item.kind === "audio" ? "audio" : item.kind === "image" ? "image" : "script";
          mountAtIcon(chipBtn, icoName, { size: 12, accent: true });
          chipBtn.createSpan({ cls: "at-task-att-name", text: item.name });
          chipBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const lbIdx = lightboxPool.findIndex((x) => x.path === item.path);
            if (item.kind === "video" && typeof this.openGalleryLightbox === "function" && lightboxPool.length > 0 && lbIdx >= 0) {
              this.openGalleryLightbox(lightboxPool, lbIdx);
            } else if (item.file || this.app.vault.getAbstractFileByPath(item.path)) {
              this.openPath(item.path, true);
            } else if (typeof this.app.openWithDefaultApp === "function") {
              this.app.openWithDefaultApp(item.path);
            } else {
              this.openPath(item.path, true);
            }
          });
        }
        const rmBtn = wrap.createEl("button", {
          cls: "at-task-att-rm",
          attr: {
            type: "button",
            "data-action": "remove-task-attachment",
            title: `Remove ${item.name}`,
            "aria-label": `Remove attachment ${item.name}`,
          },
        });
        mountAtIcon(rmBtn, "close", { size: 9.5 });
        rmBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          await this.removeTaskAttachment(task, item.path, state, renderAttachmentsStrip);
        });
      }
    };

    renderAttachmentsStrip();

    if (!state.noteLoaded) {
      this._loadTaskNoteFresh(task).then((loadedNote) => {
        state.noteLoaded = true;
        const parsedNote =
          typeof CORE.extractTaskAttachmentsFromNote === "function"
            ? CORE.extractTaskAttachmentsFromNote(loadedNote || "")
            : { cleanNote: loadedNote || "", attachments: [] };
        state.initialNote = parsedNote.cleanNote || "";
        const mergedAtts = [...(parsedNote.attachments || [])];
        for (const existing of Array.isArray(state.attachments) ? state.attachments : []) {
          const k = String(existing?.target || existing || "").toLowerCase();
          if (k && !mergedAtts.some((a) => String(a?.target || a || "").toLowerCase() === k)) {
            mergedAtts.push(existing);
          }
        }
        state.attachments = mergedAtts;
        if (attStrip.isConnected) renderAttachmentsStrip();
        if (!noteTa.isConnected || state.noteTouched) return;
        state.note = state.initialNote;
        noteTa.value = state.note;
        if (state.note) resizeNote();
      });
    }

    // 3. Inline Subtasks Checklist (borderless quiet capture line aligned under title)
    const subWrap = body.createDiv({ cls: `at-inline-ed-subtasks${subs.length > 0 ? " has-subs" : ""}` });
    if (subs.length > 0) {
      const subUl = subWrap.createEl("ul", { cls: "at-subtask-list at-inline-ed-sub-list" });
      for (const sub of subs) {
        const sLi = subUl.createEl("li", { cls: `at-subtask-item${sub.done ? " is-done" : ""}` });
        const sChk = sLi.createEl("button", {
          cls: `at-check-btn at-sub-chk${sub.done ? " checked" : ""}`,
          attr: { type: "button", "aria-label": sub.done ? "Mark subtask incomplete" : "Complete subtask" },
        });
        if (sub.done) mountAtIcon(sChk, "check", { size: 10, strokeWidth: 2 });
        sChk.addEventListener("click", (e) => {
          e.stopPropagation();
          this.toggleSubtask(sub);
        });
        sLi.createSpan({ cls: "at-subtask-txt", text: sub.text });
        const delSubB = sLi.createEl("button", {
          cls: "at-sub-prom-btn at-sub-del-btn",
          attr: { type: "button", title: "Remove subtask", "aria-label": "Remove subtask" },
        });
        mountAtIcon(delSubB, "close", { size: 11 });
        delSubB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.deleteSubtask(sub);
        });
      }
    }
    const subAddRow = subWrap.createDiv({ cls: "at-inline-ed-sub-add" });
    const subInp = subAddRow.createEl("input", {
      cls: "at-inline-ed-sub-inp",
      type: "text",
      placeholder: "+ Add subtask…",
      attr: { "data-field": "new-subtask", "aria-label": "Add subtask", enterkeyhint: "done" },
    });
    subInp.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        const v = subInp.value.trim();
        if (!v) return;
        subInp.value = "";
        this._expandedTaskKey = subKey;
        await this.addSubtaskToTask(task, v);
      }
    });

    // 4. Calm Single-Row Summary Chip Bar (Progressive Disclosure: 5 quiet triggers instead of 16 raw widgets)
    const chipBar = body.createDiv({ cls: "at-inline-ed-chips" });

    // 4a. Schedule summary chip (When / Today / Tomorrow / Dec 9 / Someday)
    const schedChip = chipBar.createEl("button", {
      cls: "at-inline-chip at-inline-chip-when",
      attr: {
        type: "button",
        "data-action": "toggle-inline-schedule",
        "aria-expanded": "false",
        title: "Schedule date, Evening, or Someday",
      },
    });

    // 4b. Time block summary chip (ONE clean clock icon + 8:00–8:30 PM)
    const timeChip = chipBar.createEl("button", {
      cls: "at-inline-chip at-inline-chip-time",
      attr: {
        type: "button",
        "data-action": "toggle-inline-time",
        "aria-expanded": "false",
        title: "Time block, Repeat, and Calendar Event",
      },
    });

    // 4c. List / Project chip with live project color dot (plus Section only when list has sections)
    const listChipWrap = chipBar.createDiv({ cls: "at-inline-chip at-inline-chip-list" });
    const listDot = listChipWrap.createSpan({ cls: "at-inline-chip-dot", attr: { "aria-hidden": "true" } });
    const listSel = listChipWrap.createEl("select", {
      cls: "at-inline-chip-sel",
      attr: { "data-field": "list", title: "Project / List", "aria-label": "Project or list" },
    });
    listSel.createEl("option", { value: "", text: "No list" });
    const listOpts = Array.from(new Set([...(planLists || []), ...(state.listName ? [state.listName] : []), "Inbox"]));
    for (const ln of listOpts) {
      listSel.createEl("option", { value: ln, text: ln });
    }
    listSel.value = state.listName;

    const secSlash = listChipWrap.createSpan({ cls: "at-inline-chip-sep", text: "/", attr: { "aria-hidden": "true" } });
    const secSel = listChipWrap.createEl("select", {
      cls: "at-inline-chip-sel at-inline-chip-sec",
      attr: { "data-field": "section", title: "Section", "aria-label": "Section" },
    });
    const syncSecOptions = () => {
      const secs = nativeListSections?.[state.listName] || [];
      secSel.empty();
      secSel.createEl("option", { value: "", text: "General" });
      for (const sc of secs) secSel.createEl("option", { value: sc, text: sc });
      if (state.section && !secs.includes(state.section)) {
        secSel.createEl("option", { value: state.section, text: state.section });
      }
      secSel.value = state.section;
      const showSec = secs.length > 0 || Boolean(state.section);
      secSel.style.display = showSec ? "inline-flex" : "none";
      secSlash.style.display = showSec ? "inline" : "none";
    };
    syncSecOptions();

    // 4d. Unified Priority cycle chip (quiet icon when unset; Urgent Coral-Red / High Amber-Gold / Normal Blue-Slate / Low Sage)
    const priCycle = [
      { v: "", tier: "none", lbl: "None", short: "" },
      { v: "low", tier: "low", lbl: "Low", short: "Low" },
      { v: "medium", tier: "normal", lbl: "Normal", short: "Normal" },
      { v: "high", tier: "high", lbl: "High", short: "High" },
      { v: "urgent", tier: "urgent", lbl: "Urgent", short: "Urgent" },
    ];
    const priBtn = chipBar.createEl("button", {
      cls: `at-inline-chip at-inline-ed-pri is-${state.priority || "none"}`,
      attr: {
        type: "button",
        "data-field": "priority",
        "data-priority": state.priority || "none",
        title: "Cycle priority (Low / Normal / High / Urgent)",
        "aria-label": "Priority",
      },
    });
    const syncPriBtn = () => {
      const resolved = this._resolveTaskPrio(state.priority);
      const found = priCycle.find((p) => p.v === state.priority || (resolved && p.tier === resolved.id)) || priCycle[0];
      priBtn.dataset.priority = found.v || "none";
      priBtn.dataset.prioTier = found.tier;
      priBtn.className = `at-inline-chip at-inline-ed-pri is-${found.tier}${found.v ? " has-val" : ""}`;
      priBtn.setAttribute("aria-label", `Priority: ${found.lbl}`);
      priBtn.empty();
      if (found.tier !== "none") {
        priBtn.createSpan({ cls: `at-prio-dot is-${found.tier}`, attr: { "aria-hidden": "true" } });
      } else {
        mountAtIcon(priBtn, "flag", { size: 11.5 });
      }
      if (found.short) priBtn.createSpan({ text: found.short });
    };
    syncPriBtn();
    priBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const resolved = this._resolveTaskPrio(state.priority);
      const idx = priCycle.findIndex((p) => p.v === state.priority || (resolved && p.tier === resolved.id));
      state.priority = priCycle[(idx + 1) % priCycle.length].v;
      syncPriBtn();
    });

    // 4e. Dynamic active summary chips (ONLY shown when Repeat / Deadline / Estimate / Labels / Phone Alert are set)
    const activeExtras = chipBar.createDiv({ cls: "at-inline-ed-active-extras" });

    // 4f. Details disclosure chip (reveals Deadline, Estimate, Labels, Color Swatches & History)
    const detailsChip = chipBar.createEl("button", {
      cls: "at-inline-chip at-inline-chip-details",
      attr: {
        type: "button",
        "data-action": "toggle-inline-details",
        "aria-expanded": "false",
        title: "Deadline, estimate, labels, color & history",
      },
    });

    // 4g. Progressive Inset Trays (mutually exclusive, all collapsed by default)
    const trayHost = body.createDiv({ cls: "at-inline-tray-host" });

    // --- Tray 1: Schedule (Today / Tomorrow / Next Week / Evening / Someday + Date picker + Clear) ---
    const schedTray = trayHost.createDiv({
      cls: "at-inline-tray at-inline-tray-sched",
      attr: { "data-tray-panel": "schedule" },
    });
    const schedQuickRow = schedTray.createDiv({ cls: "at-inline-tray-row" });
    const dateGrp = schedQuickRow.createDiv({ cls: "at-inline-ed-pill-grp" });
    for (const [lbl, dVal] of [
      ["Today", todayStr],
      ["Tomorrow", tomorrowStr],
      ["Next Week", nextWeekStr],
    ]) {
      const qb = dateGrp.createEl("button", {
        cls: `at-inline-ed-pill${state.due === dVal ? " active" : ""}`,
        text: lbl,
        attr: { type: "button", "data-quick-date": dVal },
      });
      qb.addEventListener("click", (e) => {
        e.stopPropagation();
        state.when = "";
        state.due = state.due === dVal ? "" : dVal;
        syncAllUi();
      });
    }

    const eveningBtn = dateGrp.createEl("button", {
      cls: `at-inline-ed-pill at-inline-ed-evening${state.slot === "evening" ? " active" : ""}`,
      attr: {
        type: "button",
        "data-field": "slot-evening",
        "aria-pressed": state.slot === "evening" ? "true" : "false",
        title: "Schedule for This Evening",
      },
    });
    setAtButtonContent(eveningBtn, "moon", "Evening", { size: 10.5 });
    eveningBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.slot = state.slot === "evening" ? "" : "evening";
      if (state.slot === "evening") {
        state.when = "";
        if (!state.due) state.due = todayStr;
      }
      syncAllUi();
    });

    const somedayBtn = dateGrp.createEl("button", {
      cls: `at-inline-ed-pill at-inline-ed-someday${state.when === "someday" ? " active" : ""}`,
      text: "Someday",
      attr: {
        type: "button",
        "data-field": "when-someday",
        "aria-pressed": state.when === "someday" ? "true" : "false",
        title: "Defer to Someday",
      },
    });
    somedayBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.when = state.when === "someday" ? "" : "someday";
      if (state.when === "someday") {
        state.due = "";
        state.slot = "";
      }
      syncAllUi();
    });

    const schedDateRow = schedTray.createDiv({ cls: "at-inline-tray-row at-inline-tray-date-row" });
    schedDateRow.createSpan({ cls: "at-inline-tray-lbl", text: "Date" });
    const dateInp = schedDateRow.createEl("input", {
      cls: "at-inline-ed-date",
      type: "date",
      attr: { "data-field": "due", title: "Due date", "aria-label": "Due date" },
    });
    dateInp.value = state.due;
    dateInp.addEventListener("change", () => {
      state.due = dateInp.value;
      if (state.due) state.when = "";
      syncAllUi();
    });
    const clearDateBtn = schedDateRow.createEl("button", {
      cls: "at-sec-link at-inline-tray-clear",
      text: "Clear",
      attr: { type: "button", "data-action": "clear-inline-date", title: "Clear schedule" },
    });
    clearDateBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.due = "";
      state.when = "";
      state.slot = "";
      syncAllUi();
    });

    // --- Tray 2: Time Block, Repeat & Phone Alert ---
    const timeTray = trayHost.createDiv({
      cls: "at-inline-tray at-inline-tray-time",
      attr: { "data-tray-panel": "time" },
    });
    const timeRow = timeTray.createDiv({ cls: "at-inline-tray-row" });
    timeRow.createSpan({ cls: "at-inline-tray-lbl", text: "Time" });
    const timeGrp = timeRow.createDiv({ cls: "at-inline-ed-time-pair" });
    const startInp = timeGrp.createEl("input", {
      cls: "at-inline-ed-time",
      type: "time",
      attr: { "data-field": "start-time", title: "Start time", "aria-label": "Start time" },
    });
    startInp.value = state.startTime;
    timeGrp.createSpan({ cls: "at-inline-time-dash", text: "–", attr: { "aria-hidden": "true" } });
    const endInp = timeGrp.createEl("input", {
      cls: "at-inline-ed-time",
      type: "time",
      attr: { "data-field": "end-time", title: "End time", "aria-label": "End time" },
    });
    endInp.value = state.endTime;
    const clearTimeBtn = timeRow.createEl("button", {
      cls: "at-sec-link at-inline-tray-clear",
      text: "Clear",
      attr: { type: "button", "data-action": "clear-inline-time", title: "Clear time block" },
    });
    startInp.addEventListener("change", () => {
      state.startTime = startInp.value;
      if (state.startTime && !state.endTime) {
        const sMin = CORE.timeToMinutes(state.startTime);
        if (sMin >= 0) {
          state.endTime = CORE.minutesToTime(Math.min(1439, sMin + 60));
          endInp.value = state.endTime;
        }
      }
      syncAllUi();
    });
    endInp.addEventListener("change", () => {
      state.endTime = endInp.value;
      syncAllUi();
    });
    clearTimeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.startTime = "";
      state.endTime = "";
      startInp.value = "";
      endInp.value = "";
      syncAllUi();
    });

    const repeatAlertRow = timeTray.createDiv({ cls: "at-inline-tray-row" });
    repeatAlertRow.createSpan({ cls: "at-inline-tray-lbl", text: "Repeat" });
    const repSel = repeatAlertRow.createEl("select", {
      cls: "at-inline-ed-sel",
      attr: { "data-field": "repeat", title: "Repeat schedule", "aria-label": "Repeat" },
    });
    const repLabels = {
      "": "No repeat",
      daily: "Daily",
      weekdays: "Weekdays",
      weekly: "Weekly",
      biweekly: "Biweekly",
      monthly: "Monthly",
      yearly: "Yearly",
    };
    for (const [v, lbl] of Object.entries(repLabels)) {
      repSel.createEl("option", { value: v, text: lbl });
    }
    if (state.repeat && !Array.from(repSel.options).some((o) => o.value === state.repeat)) {
      repSel.createEl("option", { value: state.repeat, text: state.repeat });
    }
    repSel.value = state.repeat;
    repSel.addEventListener("change", () => {
      state.repeat = repSel.value;
      syncAllUi();
    });

    const phoneBtn = repeatAlertRow.createEl("button", {
      cls: "at-inline-ed-pill at-inline-ed-phone",
      attr: { type: "button", "data-field": "phone-alert", "aria-pressed": "false", title: "Add as Calendar Event with reminder" },
    });
    setAtButtonContent(phoneBtn, "bell", "Calendar Event", { size: 11 });
    const phoneRemSel = repeatAlertRow.createEl("select", {
      cls: "at-inline-ed-sel at-inline-ed-rem-sel",
      attr: { "data-field": "reminder-min", "aria-label": "Reminder lead time" },
    });
    for (const [v, lbl] of [
      ["", "Default (5m)"],
      ["0", "At start"],
      ["5", "5m before"],
      ["10", "10m before"],
      ["15", "15m before"],
      ["30", "30m before"],
      ["60", "1h before"],
      ["off", "No alert"],
    ]) {
      phoneRemSel.createEl("option", { value: v, text: lbl });
    }
    const initRemChoice = String(state.remind ?? "");
    if (initRemChoice && !["", "0", "5", "10", "15", "30", "60", "off"].includes(initRemChoice)) {
      phoneRemSel.createEl("option", { value: initRemChoice, text: `${initRemChoice}m before` });
    }
    phoneRemSel.value = initRemChoice;
    phoneBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.pushPhoneCalendar = !state.pushPhoneCalendar;
      if (state.pushPhoneCalendar && !state.due) {
        state.due = todayStr;
        state.when = "";
      }
      syncAllUi();
    });
    phoneRemSel.addEventListener("change", () => {
      state.remind = phoneRemSel.value;
      state.reminderMin =
        phoneRemSel.value === "off"
          ? 0
          : phoneRemSel.value === ""
          ? Number(s?.calendarReminderMinutes ?? 15)
          : Number(phoneRemSel.value) || 0;
      syncAllUi();
    });

    // --- Tray 3: Details (Deadline, Estimate, Labels, Visual Color Swatches & History) ---
    const detailsTray = trayHost.createDiv({
      cls: "at-inline-tray at-inline-tray-details",
      attr: { "data-tray-panel": "details" },
    });
    const detGrid = detailsTray.createDiv({ cls: "at-inline-details-grid" });

    // Deadline field
    const dlCell = detGrid.createDiv({ cls: "at-inline-det-field" });
    dlCell.createSpan({ cls: "at-inline-tray-lbl", text: "Deadline" });
    const dlCtrl = dlCell.createDiv({ cls: "at-inline-det-ctrl" });
    const dlInp = dlCtrl.createEl("input", {
      cls: "at-inline-ed-date at-inline-ed-dl-inp",
      type: "date",
      attr: { "data-field": "deadline", title: "Hard deadline", "aria-label": "Deadline date" },
    });
    dlInp.value = state.deadline || "";
    const dlClr = dlCtrl.createEl("button", {
      cls: "at-inline-ed-icon-btn at-inline-det-clr",
      attr: { type: "button", title: "Clear deadline", "aria-label": "Clear deadline" },
    });
    mountAtIcon(dlClr, "close", { size: 10.5 });
    dlInp.addEventListener("change", () => {
      state.deadline = dlInp.value;
      syncAllUi();
    });
    dlClr.addEventListener("click", (e) => {
      e.stopPropagation();
      state.deadline = "";
      dlInp.value = "";
      syncAllUi();
    });

    // Estimate field
    const estCell = detGrid.createDiv({ cls: "at-inline-det-field" });
    estCell.createSpan({ cls: "at-inline-tray-lbl", text: "Estimate" });
    const estSel = estCell.createEl("select", {
      cls: "at-inline-ed-sel at-inline-ed-est-sel",
      attr: { "data-field": "estimate", title: "Duration estimate", "aria-label": "Duration estimate" },
    });
    for (const [ev, elbl] of [
      ["", "None"],
      ["15m", "15m"],
      ["30m", "30m"],
      ["45m", "45m"],
      ["1h", "1h"],
      ["2h", "2h"],
    ]) {
      estSel.createEl("option", { value: ev, text: elbl });
    }
    if (state.estimate && !Array.from(estSel.options).some((o) => o.value === state.estimate)) {
      estSel.createEl("option", { value: state.estimate, text: state.estimate });
    }
    estSel.value = state.estimate || "";
    estSel.addEventListener("change", () => {
      state.estimate = estSel.value;
      syncAllUi();
    });

    // Labels field
    const tagsCell = detGrid.createDiv({ cls: "at-inline-det-field" });
    tagsCell.createSpan({ cls: "at-inline-tray-lbl", text: "Labels" });
    const tagsInp = tagsCell.createEl("input", {
      cls: "at-inline-ed-tags",
      type: "text",
      placeholder: "#focus #work…",
      attr: { "data-field": "tags", "aria-label": "Labels" },
    });
    tagsInp.value = state.tags;
    tagsInp.addEventListener("input", () => {
      state.tags = tagsInp.value;
      syncSummaryChips();
    });

    // Tactile Calendar Color Swatches (Auto + 6 editorial swatches)
    const colorCell = detGrid.createDiv({ cls: "at-inline-det-field" });
    colorCell.createSpan({ cls: "at-inline-tray-lbl", text: "Color" });
    const swatchRow = colorCell.createDiv({
      cls: "at-inline-color-swatches",
      attr: { role: "group", "aria-label": "Calendar block color", "data-field": "color" },
    });
    const palette = CORE.CALENDAR_COLOR_PALETTE || [
      { hex: "#d9844e", name: "Copper" },
      { hex: "#52b788", name: "Sage" },
      { hex: "#6c9bd2", name: "Slate" },
      { hex: "#d4a853", name: "Amber" },
      { hex: "#a78bfa", name: "Violet" },
      { hex: "#e07a6a", name: "Terracotta" },
    ];
    const autoSwatch = swatchRow.createEl("button", {
      cls: "at-inline-color-auto",
      text: "Auto",
      attr: { type: "button", "data-color-val": "", title: "Use project color automatically" },
    });
    autoSwatch.addEventListener("click", (e) => {
      e.stopPropagation();
      state.color = "";
      syncAllUi();
    });
    for (const c of palette) {
      const dotB = swatchRow.createEl("button", {
        cls: "at-inline-color-dot",
        attr: {
          type: "button",
          "data-color-val": c.hex,
          title: c.name,
          "aria-label": `Color ${c.name}`,
        },
      });
      dotB.style.setProperty("--swatch-hex", c.hex);
      dotB.addEventListener("click", (e) => {
        e.stopPropagation();
        state.color = state.color.toLowerCase() === c.hex.toLowerCase() ? "" : c.hex;
        syncAllUi();
      });
    }

    // Subtle History Metadata Line tucked cleanly at the foot of Details
    const fmtFileStatDate = (ms) => {
      if (!ms || !Number.isFinite(ms)) return "";
      return window.moment ? window.moment(ms).format("YYYY-MM-DD") : new Date(ms).toISOString().slice(0, 10);
    };
    const taskFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    const createdDisplay = task.created || fmtFileStatDate(taskFile?.stat?.ctime) || todayStr;
    const updatedDisplay = task.updated || fmtFileStatDate(taskFile?.stat?.mtime) || createdDisplay;
    const histLine = detailsTray.createDiv({
      cls: "at-inline-ed-history",
      attr: {
        "data-task-history": "true",
        "data-created": createdDisplay,
        "data-updated": updatedDisplay,
      },
    });
    histLine.createSpan({ text: `Created ${createdDisplay}` });
    histLine.createSpan({ cls: "at-inline-ed-hist-dot", text: "·" });
    histLine.createSpan({ text: `Updated ${updatedDisplay}` });

    // Live UI sync helpers
    const syncListDot = () => {
      const col = state.color || (state.listName ? this._getProjectColor(state.listName) : "var(--at-faint)");
      listDot.style.background = col;
    };

    const syncTrayVisibility = () => {
      const cur = state.openTray || "";
      schedTray.classList.toggle("is-open", cur === "schedule");
      timeTray.classList.toggle("is-open", cur === "time");
      detailsTray.classList.toggle("is-open", cur === "details");
      trayHost.classList.toggle("is-open", Boolean(cur));
      schedChip.classList.toggle("is-open", cur === "schedule");
      schedChip.setAttribute("aria-expanded", cur === "schedule" ? "true" : "false");
      timeChip.classList.toggle("is-open", cur === "time");
      timeChip.setAttribute("aria-expanded", cur === "time" ? "true" : "false");
      detailsChip.classList.toggle("is-open", cur === "details");
      detailsChip.setAttribute("aria-expanded", cur === "details" ? "true" : "false");
    };

    const toggleTray = (name) => {
      state.openTray = state.openTray === name ? "" : name;
      syncTrayVisibility();
    };

    const syncSummaryChips = () => {
      // Schedule chip
      schedChip.empty();
      const hasSched = Boolean(state.due || state.when === "someday" || state.slot === "evening");
      schedChip.classList.toggle("has-val", hasSched);
      if (state.when === "someday") {
        mountAtIcon(schedChip, "calendar", { size: 11.5 });
        schedChip.createSpan({ text: "Someday" });
      } else if (state.due) {
        mountAtIcon(schedChip, state.slot === "evening" ? "moon" : "calendar", { size: 11.5 });
        const dLbl =
          typeof CORE.formatDateDisplay === "function"
            ? CORE.formatDateDisplay(state.due, df, todayStr)
            : state.due;
        schedChip.createSpan({ text: state.slot === "evening" ? `${dLbl} · Evening` : dLbl });
      } else if (state.slot === "evening") {
        mountAtIcon(schedChip, "moon", { size: 11.5 });
        schedChip.createSpan({ text: "Evening" });
      } else {
        mountAtIcon(schedChip, "calendar", { size: 11.5 });
        schedChip.createSpan({ text: "When" });
      }

      // Time chip (ONE single clock icon!)
      timeChip.empty();
      const timeRangeTxt = state.startTime
        ? typeof CORE.formatTimeRangeDisplay === "function"
          ? CORE.formatTimeRangeDisplay(state.startTime, state.endTime || "", tf)
          : state.endTime
          ? `${state.startTime}–${state.endTime}`
          : state.startTime
        : "";
      const hasTimeMeta = Boolean(timeRangeTxt);
      timeChip.classList.toggle("has-val", hasTimeMeta);
      mountAtIcon(timeChip, "clock", { size: 11.5 });
      timeChip.createSpan({ text: timeRangeTxt || "Time" });

      // Active extra summary chips (ONLY populated when user set advanced metadata)
      activeExtras.empty();
      let extraCount = 0;
      if (state.repeat) {
        const rChip = activeExtras.createEl("button", {
          cls: "at-inline-chip at-inline-chip-extra has-val",
          attr: { type: "button", title: "Edit repeat" },
        });
        mountAtIcon(rChip, "repeat", { size: 10.5 });
        rChip.createSpan({ text: repLabels[state.repeat] || state.repeat });
        rChip.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleTray("time");
        });
        extraCount++;
      }
      const explicitRem = String(state.remind ?? "").trim();
      if (state.pushPhoneCalendar || (state.startTime && explicitRem && explicitRem !== "off")) {
        const pChip = activeExtras.createEl("button", {
          cls: "at-inline-chip at-inline-chip-extra has-val",
          attr: { type: "button", title: "Edit Reminder" },
        });
        mountAtIcon(pChip, "bell", { size: 10.5 });
        const remTxt =
          explicitRem === "0"
            ? "At start"
            : explicitRem && explicitRem !== "off"
            ? `${explicitRem}m alert`
            : "Alert";
        pChip.createSpan({ text: remTxt });
        pChip.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleTray("time");
        });
        extraCount++;
      }
      if (state.deadline) {
        const dlChip = activeExtras.createEl("button", {
          cls: "at-inline-chip at-inline-chip-extra has-val",
          attr: { type: "button", title: `Deadline: ${state.deadline}` },
        });
        mountAtIcon(dlChip, "flag", { size: 10.5 });
        const dlLbl =
          typeof CORE.formatDateDisplay === "function"
            ? CORE.formatDateDisplay(state.deadline, df, todayStr)
            : state.deadline;
        dlChip.createSpan({ text: `Due ${dlLbl}` });
        dlChip.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleTray("details");
        });
        extraCount++;
      }
      if (state.estimate) {
        const eChip = activeExtras.createEl("button", {
          cls: "at-inline-chip at-inline-chip-extra has-val",
          text: state.estimate,
          attr: { type: "button", title: `Estimate: ${state.estimate}` },
        });
        eChip.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleTray("details");
        });
        extraCount++;
      }
      const parsedTags = String(state.tags || "")
        .split(/[\s,]+/)
        .map((x) => x.replace(/^#+/, "").trim())
        .filter(Boolean);
      for (const tg of parsedTags.slice(0, 2)) {
        const tChip = activeExtras.createEl("button", {
          cls: "at-inline-chip at-inline-chip-extra has-val",
          text: `#${tg}`,
          attr: { type: "button", title: "Edit labels" },
        });
        tChip.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleTray("details");
        });
        extraCount++;
      }
      activeExtras.style.display = extraCount > 0 ? "inline-flex" : "none";

      // Details chip
      detailsChip.empty();
      const hasDetails = Boolean(state.deadline || state.estimate || parsedTags.length > 0 || state.color);
      detailsChip.classList.toggle("has-val", hasDetails);
      detailsChip.createSpan({ text: "Details" });
      mountAtIcon(detailsChip, "chevron-down", { size: 10.5, cls: "at-inline-chip-chev" });

      syncListDot();
    };

    const syncAllUi = () => {
      dateInp.value = state.due;
      for (const b of dateGrp.querySelectorAll(".at-inline-ed-pill[data-quick-date]")) {
        b.classList.toggle("active", b.getAttribute("data-quick-date") === state.due && state.when !== "someday");
      }
      eveningBtn.classList.toggle("active", state.slot === "evening");
      eveningBtn.setAttribute("aria-pressed", state.slot === "evening" ? "true" : "false");
      somedayBtn.classList.toggle("active", state.when === "someday");
      somedayBtn.setAttribute("aria-pressed", state.when === "someday" ? "true" : "false");
      clearDateBtn.style.display = state.due || state.when === "someday" || state.slot === "evening" ? "inline-flex" : "none";
      clearTimeBtn.style.display = state.startTime || state.endTime ? "inline-flex" : "none";
      phoneBtn.classList.toggle("active", Boolean(state.pushPhoneCalendar));
      phoneBtn.setAttribute("aria-pressed", state.pushPhoneCalendar ? "true" : "false");
      phoneRemSel.style.display = state.pushPhoneCalendar || Boolean(state.startTime) ? "inline-flex" : "none";
      dlClr.style.display = state.deadline ? "inline-flex" : "none";
      autoSwatch.classList.toggle("is-active", !state.color);
      for (const sw of swatchRow.querySelectorAll(".at-inline-color-dot")) {
        const hv = (sw.getAttribute("data-color-val") || "").toLowerCase();
        sw.classList.toggle("is-active", Boolean(state.color) && state.color.toLowerCase() === hv);
      }
      syncSummaryChips();
      syncTrayVisibility();
    };

    listSel.addEventListener("change", () => {
      state.listName = listSel.value;
      state.section = "";
      syncSecOptions();
      syncListDot();
    });
    secSel.addEventListener("change", () => {
      state.section = secSel.value;
    });
    schedChip.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTray("schedule");
    });
    timeChip.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTray("time");
    });
    detailsChip.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTray("details");
    });

    syncAllUi();

    // 4h. Inline Move Strip (revealed on-demand from ⋯ Actions -> Move to…)
    let moveOpen = false;
    const moveBar = body.createDiv({ cls: "at-inline-move-bar" });
    moveBar.style.display = "none";
    const moveTargetSel = moveBar.createEl("select", {
      cls: "at-inline-ed-sel at-inline-move-sel",
      attr: { "data-field": "move-target", "aria-label": "Move destination" },
    });
    const listGroup = moveTargetSel.createEl("optgroup", { attr: { label: "Task Lists" } });
    const moveListOpts = Array.from(new Set(["Inbox", ...(planLists || []), ...(state.listName ? [state.listName] : [])]));
    for (const ln of moveListOpts) {
      listGroup.createEl("option", { value: `list:${ln}`, text: ln });
    }
    if (Array.isArray(vaultProjects) && vaultProjects.length > 0) {
      const vpGroup = moveTargetSel.createEl("optgroup", { attr: { label: "Vault Projects" } });
      for (const vp of vaultProjects) {
        if (!vp?.path) continue;
        vpGroup.createEl("option", { value: `proj:${vp.path}`, text: vp.name || vp.path });
      }
    }
    moveTargetSel.value = state.listName ? `list:${state.listName}` : "list:Inbox";

    const moveSecSel = moveBar.createEl("select", {
      cls: "at-inline-ed-sel at-inline-move-sec",
      attr: { "data-field": "move-section", "aria-label": "Target section" },
    });
    const syncMoveSections = () => {
      const val = moveTargetSel.value || "";
      moveSecSel.empty();
      if (!val.startsWith("list:")) {
        moveSecSel.style.display = "none";
        return;
      }
      const ln = val.slice(5);
      const secs = nativeListSections?.[ln] || [];
      moveSecSel.createEl("option", { value: "", text: "General" });
      for (const sc of secs) moveSecSel.createEl("option", { value: sc, text: sc });
      moveSecSel.value = ln === state.listName && secs.includes(state.section) ? state.section : "";
      moveSecSel.style.display = secs.length > 0 ? "inline-flex" : "none";
    };
    syncMoveSections();
    moveTargetSel.addEventListener("change", syncMoveSections);

    const moveConfirmBtn = moveBar.createEl("button", {
      cls: "at-mini-btn active at-inline-move-go",
      text: "Move",
      attr: { type: "button", "data-action": "confirm-move-task" },
    });
    moveConfirmBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const dst = moveTargetSel.value || "";
      const dstSec = moveSecSel.style.display !== "none" ? moveSecSel.value || "" : "";
      if (!dst) return;
      closing = true;
      this._expandedTaskKey = "";
      this._inlineTaskDrafts?.delete(subKey);
      await this.moveTaskToDestination(task, dst, dstSec);
    });
    const moveCancelBtn = moveBar.createEl("button", {
      cls: "at-sec-link",
      text: "Cancel",
      attr: { type: "button" },
    });
    moveCancelBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      moveOpen = false;
      moveBar.style.display = "none";
    });

    // 5. Calm Footer Bar: Subtle Attach + ⋯ Actions Popover Menu on left, Cancel + Save on right
    const foot = card.createDiv({ cls: "at-inline-ed-foot" });
    const footLeft = foot.createDiv({ cls: "at-inline-ed-foot-left" });

    let pickingFiles = false;
    let pickingTimer = null;
    const clearPickingSoon = () => {
      clearTimeout(pickingTimer);
      pickingTimer = setTimeout(() => {
        pickingFiles = false;
      }, 450);
    };

    const attInput = footLeft.createEl("input", {
      cls: "at-task-att-file-inp",
      type: "file",
      attr: {
        multiple: "multiple",
        "aria-label": "Attach files to task",
        tabindex: "-1",
      },
    });
    Object.assign(attInput.style, {
      position: "fixed",
      left: "-9999px",
      top: "-9999px",
      width: "1px",
      height: "1px",
      opacity: "0",
      pointerEvents: "none",
    });
    attInput.addEventListener("change", async () => {
      clearTimeout(pickingTimer);
      pickingFiles = true;
      const picked = Array.from(attInput.files || []);
      attInput.value = "";
      try {
        if (picked.length > 0) {
          await this.attachMediaFilesToTask(task, picked, state, renderAttachmentsStrip);
        }
      } finally {
        pickingFiles = false;
      }
    });

    const attachBtn = footLeft.createEl("button", {
      cls: "at-inline-ed-icon-btn at-inline-ed-foot-icon",
      attr: {
        type: "button",
        "data-action": "attach-task-media",
        title: "Attach file",
        "aria-label": "Attach file",
      },
    });
    mountAtIcon(attachBtn, "paperclip", { size: 13.5 });
    attachBtn.addEventListener("mousedown", (e) => e.stopPropagation());
    attachBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      pickingFiles = true;
      clearTimeout(pickingTimer);
      window.addEventListener("focus", clearPickingSoon, { once: true });
      attInput.value = "";
      attInput.click();
    });

    // Drag-and-drop & paste file attachments directly onto the expanded task card
    card.addEventListener("dragover", (e) => {
      const types = Array.from(e.dataTransfer?.types || []);
      if (!types.includes("Files")) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      card.addClass("is-file-drop");
    });
    card.addEventListener("dragleave", (e) => {
      if (!card.contains(e.relatedTarget)) card.removeClass("is-file-drop");
    });
    card.addEventListener("drop", async (e) => {
      const dropped = Array.from(e.dataTransfer?.files || []);
      card.removeClass("is-file-drop");
      if (dropped.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      await this.attachMediaFilesToTask(task, dropped, state, renderAttachmentsStrip);
    });
    card.addEventListener("paste", async (e) => {
      const pasted = Array.from(e.clipboardData?.files || []);
      if (pasted.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      await this.attachMediaFilesToTask(task, pasted, state, renderAttachmentsStrip);
    });

    // Overflow Actions Menu (Convert to Note, Duplicate, Copy, Move, Delete)
    let moreMenuOpen = false;
    const moreWrap = footLeft.createDiv({ cls: "at-inline-ed-menu-wrap" });
    const moreBtn = moreWrap.createEl("button", {
      cls: "at-inline-ed-icon-btn at-inline-ed-foot-icon",
      attr: {
        type: "button",
        "data-action": "inline-more-actions",
        "aria-haspopup": "menu",
        "aria-expanded": "false",
        title: "More actions",
        "aria-label": "More task actions",
      },
    });
    mountAtIcon(moreBtn, "more", { size: 14 });

    const moreMenuLblId = `at-inline-more-lbl-${(AtelierStudioView._moreMenuSeq = (AtelierStudioView._moreMenuSeq || 0) + 1)}`;
    const moreMenu = moreWrap.createDiv({
      cls: "at-inline-ed-menu",
      attr: { role: "menu", "aria-labelledby": moreMenuLblId },
    });
    moreMenu.createSpan({ cls: "at-sr-only", text: "Task actions", attr: { id: moreMenuLblId } });
    const setMoreMenu = (open) => {
      moreMenuOpen = Boolean(open);
      moreMenu.classList.toggle("is-open", moreMenuOpen);
      moreBtn.classList.toggle("active", moreMenuOpen);
      moreBtn.setAttribute("aria-expanded", moreMenuOpen ? "true" : "false");
    };
    moreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setMoreMenu(!moreMenuOpen);
    });

    const addMenuRow = (iconName, label, actionAttr, fn, extraCls = "") => {
      const row = moreMenu.createEl("button", {
        cls: `at-inline-menu-item${extraCls ? ` ${extraCls}` : ""}`,
        attr: { type: "button", role: "menuitem", "data-action": actionAttr },
      });
      mountAtIcon(row, iconName, { size: 13 });
      row.createSpan({ text: label });
      row.addEventListener("click", async (e) => {
        e.stopPropagation();
        setMoreMenu(false);
        await fn(e);
      });
      return row;
    };

    addMenuRow("arrow-up-right", "Convert to Note", "convert-task-to-note", async () => {
      await this.convertTaskToVaultNote(task, state);
    });
    if (typeof this._atSpaceOn !== "function" || this._atSpaceOn("jots")) {
      addMenuRow("jot", "Demote to Jot", "demote-task-to-jot", async () => {
        closing = true;
        this._expandedTaskKey = "";
        this._inlineTaskDrafts?.delete(subKey);
        await this.demoteTaskToJot(task, state, { graceMs: 5000 });
      });
    }
    if (task.due || task.startTime || state.due || state.startTime) {
      addMenuRow("calendar-off", "Unschedule", "unschedule-task", async () => {
        closing = true;
        this._expandedTaskKey = "";
        this._inlineTaskDrafts?.delete(subKey);
        await this.unscheduleTask(task);
      });
    }
    addMenuRow("layers", "Duplicate", "duplicate-task", async () => {
      await this.duplicateTask(task);
    });
    addMenuRow("copy", "Copy Markdown", "copy-task", async () => {
      await this.copyTaskToClipboard(task, state);
    });
    addMenuRow("folder", "Move to…", "toggle-move-task", () => {
      moveOpen = !moveOpen;
      moveBar.style.display = moveOpen ? "flex" : "none";
      if (moveOpen) moveTargetSel.focus();
    });
    moreMenu.createDiv({ cls: "at-vp-divider" });
    addMenuRow(
      "trash",
      "Delete",
      "delete-inline-task",
      async () => {
        closing = true;
        this._expandedTaskKey = "";
        this._inlineTaskDrafts?.delete(subKey);
        await this.deleteTask(task);
      },
      "is-danger"
    );

    const footRight = foot.createDiv({ cls: "at-inline-ed-foot-right" });
    const cancelBtn = footRight.createEl("button", {
      cls: "at-sec-link",
      text: "Cancel",
      attr: { type: "button", "data-action": "cancel-inline-task" },
    });
    const saveBtn = footRight.createEl("button", {
      cls: "mod-cta at-inline-ed-save",
      text: "Save",
      attr: { type: "button", "data-action": "save-inline-task" },
    });

    const isDirty = () =>
      state.text.trim() !== (task.text || "").trim() ||
      state.note.trim() !== (state.initialNote || "").trim() ||
      state.due !== (task.due || "") ||
      state.deadline !== (task.deadline || "") ||
      state.estimate !== (task.estimate || "") ||
      state.slot !== (task.slot || "") ||
      state.when !== (task.when || "") ||
      state.startTime !== (task.startTime || "") ||
      state.endTime !== (task.endTime || "") ||
      state.repeat !== (task.recurrence?.token || "") ||
      state.priority !== (task.priority || "") ||
      state.listName !== (task.listName || "") ||
      state.section !== (task.section || "") ||
      state.tags.trim() !== initTagsStr.trim() ||
      state.color !== initColor ||
      String(state.remind ?? "") !== initRemind ||
      state.pushPhoneCalendar;

    const commitAndCollapse = async (discard = false) => {
      if (closing) return;
      closing = true;
      setMoreMenu(false);
      this._inlineTaskDrafts?.delete(subKey);
      if (!discard && isDirty()) {
        await this.saveInlineTaskEdits(task, state);
      } else {
        this._expandedTaskKey = "";
        this.render({ preserveScroll: true });
      }
    };

    saveBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      commitAndCollapse(false);
    });
    cancelBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      commitAndCollapse(true);
    });
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      commitAndCollapse(false);
    });

    card.addEventListener("mousedown", (e) => {
      if (moreMenuOpen && !moreWrap.contains(e.target)) {
        setMoreMenu(false);
      }
    });

    card.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (moreMenuOpen) {
          setMoreMenu(false);
          moreBtn.focus();
          return;
        }
        commitAndCollapse(false);
      } else if (e.key === "Enter" && !e.isComposing && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        e.stopPropagation();
        commitAndCollapse(false);
      } else if (e.key === "Enter" && !e.isComposing && e.target === titleInp) {
        e.preventDefault();
        e.stopPropagation();
        commitAndCollapse(false);
      }
    });

    // Click-outside collapses & auto-saves cleanly (without eating 1-click switches to another task row)
    const onOutsideClick = (e) => {
      if (closing || pickingFiles || !li.isConnected) return;
      if (li.contains(e.target)) return;
      if (e.target && e.target.closest && e.target.closest(".modal, dialog, .at-undo-toast, .at-gallery-lightbox, .at-reminder-overlay, .at-reminder-pill-host")) return;
      const otherRow = e.target && e.target.closest && e.target.closest(".at-focus-item");
      if (otherRow && otherRow !== li) {
        if (isDirty()) {
          this._pendingInlineSave = { task, state: { ...state }, subKey };
        } else {
          this._inlineTaskDrafts?.delete(subKey);
        }
        return;
      }
      commitAndCollapse(false);
    };
    const attachTimer = setTimeout(() => {
      if (li.isConnected && !closing) document.addEventListener("mousedown", onOutsideClick);
    }, 30);
    this._registerCleanup?.(() => {
      clearTimeout(attachTimer);
      clearTimeout(pickingTimer);
      window.removeEventListener("focus", clearPickingSoon);
      document.removeEventListener("mousedown", onOutsideClick);
    });
  }

  renderTaskFeedComposerCard(parentEl, ctx) {
    const { todayStr, tomorrowStr, nextWeekStr, project, saveTask, planLists, nativeListSections } = ctx;
    const draft = ctx.draft;
    const st = draft.details;
    const card = parentEl.createDiv({ cls: "at-task-composer-card" });

    const titleInp = card.createEl("input", {
      cls: "at-composer-title",
      type: "text",
      placeholder: project
        ? `New task in ${project.name}…`
        : "New task…",
      attr: { "data-field": "composer-title", "aria-label": "New task title", enterkeyhint: "done" },
    });
    const noteTa = card.createEl("textarea", {
      cls: "at-composer-note",
      placeholder: "Notes…",
      attr: { rows: "1", "data-field": "composer-note", "aria-label": "New task notes" },
    });
    titleInp.value = st.title;
    noteTa.value = st.note;
    const sizeNote = () => {
      noteTa.style.height = "auto";
      noteTa.style.height = Math.min(160, Math.max(24, noteTa.scrollHeight)) + "px";
    };
    if (st.note) sizeNote();
    noteTa.addEventListener("input", () => {
      st.note = noteTa.value;
      sizeNote();
    });

    const nlpBar = card.createDiv({ cls: "at-qa-chips at-composer-nlp-chips" });
    nlpBar.style.display = "none";
    let syncList = null;
    const syncNlp = () => {
      const parsed = CORE.parseQuickAddTask(titleInp.value, todayStr, planLists);
      // Seed the controls from the title. A deliberate edit wins until its own token changes.
      const previous = st.inferred || {};
      for (const field of ["due", "priority", "repeat", "list", "section"]) {
        if ((previous[field] || "") === (parsed[field] || "")) continue;
        st[field] = parsed[field] || st.defaults[field] || "";
      }
      st.inferred = parsed;
      syncDuePills();
      syncCompPri();
      if (st.repeat && !Array.from(repSel.options).some(o => o.value === st.repeat)) {
        repSel.createEl("option", { value: st.repeat, text: st.repeat });
      }
      repSel.value = st.repeat;
      nlpBar.empty();
      for (const tok of parsed.tokens) {
        if (tok.kind !== "time" && tok.kind !== "tag") continue;
        nlpBar.createSpan({ cls: "at-qa-chip is-" + tok.kind, text: tok.label, attr: { "data-token-kind": tok.kind } });
      }
      nlpBar.style.display = nlpBar.childElementCount ? "flex" : "none";
    };
    titleInp.addEventListener("input", () => {
      st.title = titleInp.value;
      syncNlp();
    });

    // Inline Attribute Pills Row (preserved across submissions when Keep Adding is ON!)
    const pillRow = card.createDiv({ cls: "at-inline-ed-attrs at-composer-pills" });

    // Due quick pills + date picker
    const dGrp = pillRow.createDiv({ cls: "at-inline-ed-pill-grp" });
    const dueInp = dGrp.createEl("input", {
      cls: "at-inline-ed-date",
      type: "date",
      attr: { "data-field": "composer-due", "aria-label": "Due date" },
    });
    dueInp.value = st.due || "";
    const syncDuePills = () => {
      dueInp.value = st.due || "";
      for (const b of dGrp.querySelectorAll(".at-inline-ed-pill[data-quick-date]")) {
        b.classList.toggle("active", b.getAttribute("data-quick-date") === st.due);
      }
      clrDue.style.display = st.due ? "inline-flex" : "none";
      syncList?.();
    };
    for (const [lbl, val] of [
      ["Today", todayStr],
      ["Tomorrow", tomorrowStr],
      ["Next Week", nextWeekStr],
    ]) {
      const b = dGrp.createEl("button", {
        cls: `at-inline-ed-pill${st.due === val ? " active" : ""}`,
        text: lbl,
        attr: { type: "button", "data-quick-date": val },
      });
      b.addEventListener("click", () => {
        st.due = st.due === val ? "" : val;
        syncDuePills();
      });
    }
    dGrp.appendChild(dueInp);
    const clrDue = dGrp.createEl("button", {
      cls: "at-inline-ed-pill is-clear",
      text: "Clear",
      attr: { type: "button" },
    });
    clrDue.style.display = st.due ? "inline-flex" : "none";
    clrDue.addEventListener("click", () => {
      st.due = "";
      syncDuePills();
    });
    dueInp.addEventListener("change", () => {
      st.due = dueInp.value;
      syncDuePills();
    });

    // Unified Priority pill (Low Sage / Normal Blue-Slate / High Amber-Gold / Urgent Coral-Red)
    const priModes = [
      { v: "", tier: "none", lbl: "Priority" },
      { v: "low", tier: "low", lbl: "Low" },
      { v: "medium", tier: "normal", lbl: "Normal" },
      { v: "high", tier: "high", lbl: "High" },
      { v: "urgent", tier: "urgent", lbl: "Urgent" },
    ];
    const priB = pillRow.createEl("button", {
      cls: `at-inline-ed-pill at-inline-ed-pri is-${st.priority || "none"}`,
      attr: { type: "button", "data-field": "composer-priority", "data-priority": st.priority || "none" },
    });
    const syncCompPri = () => {
      const resolved = this._resolveTaskPrio(st.priority);
      const m = priModes.find((x) => x.v === st.priority || (resolved && x.tier === resolved.id)) || priModes[0];
      priB.dataset.priority = m.v || "none";
      priB.dataset.prioTier = m.tier;
      priB.className = `at-inline-ed-pill at-inline-ed-pri is-${m.tier}${m.v ? " active" : ""}`;
      priB.empty();
      if (m.tier !== "none") {
        priB.createSpan({ cls: `at-prio-dot is-${m.tier}`, attr: { "aria-hidden": "true" } });
      } else {
        mountAtIcon(priB, "flag", { size: 11 });
      }
      priB.createSpan({ text: m.lbl });
    };
    syncCompPri();
    priB.addEventListener("click", () => {
      const resolved = this._resolveTaskPrio(st.priority);
      const i = priModes.findIndex((x) => x.v === st.priority || (resolved && x.tier === resolved.id));
      st.priority = priModes[(i + 1) % priModes.length].v;
      syncCompPri();
    });

    // Repeat select
    const repSel = pillRow.createEl("select", {
      cls: "at-inline-ed-sel",
      attr: { "data-field": "composer-repeat", "aria-label": "Repeat" },
    });
    for (const [v, lbl] of [
      ["", "No repeat"],
      ["daily", "Daily"],
      ["weekdays", "Weekdays"],
      ["weekly", "Weekly"],
      ["biweekly", "Biweekly"],
      ["monthly", "Monthly"],
      ["yearly", "Yearly"],
    ]) {
      repSel.createEl("option", { value: v, text: lbl });
    }
    repSel.value = st.repeat || "";
    repSel.addEventListener("change", () => {
      st.repeat = repSel.value;
    });

    // No explicit list means the current project, a dated daily note, or the undated Inbox.
    {
      const listSel = pillRow.createEl("select", {
        cls: "at-inline-ed-sel",
        attr: { "data-field": "composer-list", "aria-label": "Target list" },
      });
      const autoDestination = !st.defaults.list ? listSel.createEl("option", { value: "" }) : null;
      const opts = new Set(["Inbox", ...(planLists || []), st.defaults.list].filter(Boolean));
      for (const ln of opts) listSel.createEl("option", { value: ln, text: "@" + ln });

      const secSel = pillRow.createEl("select", {
        cls: "at-inline-ed-sel",
        attr: { "data-field": "composer-section", "aria-label": "Target section" },
      });
      const syncCompSecs = () => {
        const secs = [...(nativeListSections?.[st.list] || [])];
        if (st.section && !secs.includes(st.section)) secs.push(st.section);
        secSel.empty();
        secSel.createEl("option", { value: "", text: "General" });
        for (const sc of secs) secSel.createEl("option", { value: sc, text: sc });
        secSel.value = secs.includes(st.section) ? st.section : "";
        st.section = secSel.value;
        secSel.style.display = secs.length > 0 ? "inline-flex" : "none";
      };
      let tokenOption = null;
      syncList = () => {
        if (autoDestination) autoDestination.textContent = project?.name || (st.due ? "Daily note" : "@Inbox (no date)");
        if (tokenOption && tokenOption.value !== st.list) {
          tokenOption.remove();
          tokenOption = null;
        }
        if (st.list && !opts.has(st.list) && !tokenOption) {
          tokenOption = listSel.createEl("option", { value: st.list, text: "@" + st.list });
        }
        listSel.value = st.list;
        syncCompSecs();
      };
      listSel.addEventListener("change", () => {
        st.list = listSel.value;
        st.section = "";
        syncList();
      });
      secSel.addEventListener("change", () => {
        st.section = secSel.value;
      });
    }

    // Labels input
    const tagInp = pillRow.createEl("input", {
      cls: "at-inline-ed-tags",
      type: "text",
      placeholder: "#labels…",
      attr: { "data-field": "composer-tags", "aria-label": "Labels" },
    });
    tagInp.value = st.tags || "";
    tagInp.addEventListener("input", () => {
      st.tags = tagInp.value;
    });

    syncNlp();

    // Footer: Keep Adding toggle + Cancel + Add Task
    const foot = card.createDiv({ cls: "at-composer-foot" });
    const keepLbl = foot.createEl("label", { cls: "at-composer-keep-wrap" });
    const keepChk = keepLbl.createEl("input", {
      type: "checkbox",
      attr: { "data-composer-keep-adding": "true" },
    });
    keepChk.checked = Boolean(st.keepAdding);
    keepLbl.createSpan({ text: "Keep adding" });
    keepChk.addEventListener("change", () => {
      this._keepAddingTasks = st.keepAdding = keepChk.checked;
    });

    const footActs = foot.createDiv({ cls: "at-inline-ed-foot-right" });
    const cancelB = footActs.createEl("button", {
      cls: "at-sec-link",
      text: "Cancel",
      attr: { type: "button", "data-action": "cancel-task-composer" },
    });
    const submitB = footActs.createEl("button", {
      cls: "mod-cta at-composer-submit",
      text: "Add Task",
      attr: { type: "button", "data-action": "submit-task-composer" },
    });

    let composerSubmitting = false;
    const submitComposer = async () => {
      if (composerSubmitting) return;
      const rawTitle = titleInp.value.trim();
      if (!rawTitle) {
        titleInp.focus({ preventScroll: true });
        return;
      }
      composerSubmitting = true;
      const rawNote = noteTa.value.trim();
      const extraTags = String(st.tags || "")
        .split(/[\s,]+/)
        .map((x) => x.replace(/^#+/, "").trim())
        .filter(Boolean);
      const parsed = {
        ...st.inferred, list: st.list, section: st.section, due: st.due, priority: st.priority, repeat: st.repeat,
      };
      const keepOpen = Boolean(st.keepAdding);
      const previousTitle = draft.title;
      draft.title = "";
      draft.details = keepOpen ? { ...st, title: "", note: "", inferred: null } : null;
      submitB.disabled = true;

      try {
        await saveTask(rawTitle, parsed, { note: rawNote, tags: extraTags });
      } catch (error) {
        draft.title = previousTitle;
        draft.details = st;
        new Notice("Could not save the task. Your draft is still here.");
        console.error("[atelier] Task details", error);
        return;
      } finally {
        submitB.disabled = false;
        composerSubmitting = false;
      }

      if (keepOpen) {
        requestAnimationFrame(() => this.contentEl.querySelector(".at-composer-title")?.focus({ preventScroll: true }));
      }
    };

    submitB.addEventListener("mousedown", (e) => e.preventDefault());
    submitB.addEventListener("click", submitComposer);
    const cancel = async () => {
      if (composerSubmitting) return;
      draft.details = null;
      await this.render({ preserveScroll: true });
      this.contentEl.querySelector(".at-quickadd-wrap .at-inline-input")?.focus({ preventScroll: true });
    };
    cancelB.addEventListener("click", cancel);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancel();
      } else if (e.key === "Enter" && !e.isComposing && (e.target === titleInp || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        e.stopPropagation();
        submitComposer();
      }
    });
  }

  /* --------------------------------------------------------------------------
     SECTION 3 — NATIVE TASK STORAGE, SCHEDULING, PROJECT LIFECYCLE & DIALOGS
     -------------------------------------------------------------------------- */
  _getNativeTasksDir() {
    return (
      String(this.plugin.settings.nativeTasksPath || "0-planning/Tasks")
        .trim()
        .replace(/^\/+|\/+$/g, "") || "0-planning/Tasks"
    );
  }

  async ensureNativeTaskListFile(listName) {
    const cleanList = String(listName || "Inbox").trim() || "Inbox";
    const nativeDir = this._getNativeTasksDir();
    const cachedPaths = this._cachedData?.nativeListPaths || {};
    const existingPath =
      cachedPaths[cleanList] ||
      Object.entries(cachedPaths).find(([k]) => k.toLowerCase() === cleanList.toLowerCase())?.[1] ||
      "";
    const safeName =
      typeof CORE.sanitizeTaskListFileName === "function"
        ? CORE.sanitizeTaskListFileName(cleanList)
        : cleanList.replace(/[\\/:*?"<>|]/g, " ").trim() || "Inbox";
    const filePath = existingPath || `${nativeDir}/${safeName}.md`;
    let file = this.app.vault.getAbstractFileByPath(filePath);
    if (!file) {
      await this.app.vault.adapter.mkdir(nativeDir).catch(() => {});
      this.plugin.recordSelfWrite(filePath);
      this._dirtyPaths.add(filePath);
      const initialMd = [
        "---",
        "cssclasses:",
        "  - atelier-note",
        "type: task-list",
        `list: ${JSON.stringify(cleanList)}`,
        "---",
        "",
        `# ${cleanList}`,
        "",
      ].join("\n");
      file = await this.app.vault.create(filePath, initialMd);
    }
    return { file, listName: cleanList, path: file.path };
  }

  async createNativeTaskList(rawName) {
    const clean = String(rawName || "").trim();
    if (!clean) return;
    const { path } = await this.ensureNativeTaskListFile(clean);
    this.taskListFilter = `list:${clean}`;
    this.taskListLimit = 50;
    this.invalidateCache(true, path);
    this.plugin.playSound?.("create");
    new Notice(`Created list "${clean}" in ${this._getNativeTasksDir()}`);
    await this.plugin.dispatchMutation({ paths: [path], originView: this });
  }

  async addNativeQuickTask(rawText, opts = {}) {
    const today = window.moment().format("YYYY-MM-DD");
    const knownLists = Array.isArray(this._cachedData?.taskfeedLists) ? this._cachedData.taskfeedLists : [];
    const parsed =
      opts.parsed ||
      (typeof CORE.parseQuickAddTask === "function"
        ? CORE.parseQuickAddTask(rawText, today, knownLists)
        : CORE.parseQuickTaskInput(rawText, today));
    const text = String(parsed.text || rawText || "").trim();
    if (!text) return;

    const targetList = parsed.list || opts.overrideList || opts.defaultList || "Inbox";
    const targetSection = parsed.section || opts.overrideSection || opts.defaultSection || "";
    const finalDue = parsed.due || opts.overrideDue || opts.defaultDue || "";
    const finalStart = opts.overrideStartTime || parsed.startTime || "";
    const finalEnd = opts.overrideStartTime ? opts.overrideEndTime || "" : parsed.endTime || "";
    const finalPriority = opts.overridePriority || parsed.priority || "";
    const finalRepeat = opts.overrideRepeat || parsed.repeat || "";
    const finalSlot = opts.overrideSlot || "";
    const finalWhen = opts.overrideWhen || "";
    const finalPinned = Boolean(opts.overridePinned);
    const extraTags = Array.isArray(opts.overrideTags) ? opts.overrideTags : [];
    const mergedTags = Array.from(new Set([...(Array.isArray(parsed.tags) ? parsed.tags : []), ...extraTags]));
    const cleanNote = String(opts.overrideNote || "").replace(/\r\n/g, "\n").trim();

    const { file, path } = await this.ensureNativeTaskListFile(targetList);
    const prevContent = await this.app.vault.read(file);
    const taskObj = {
      text,
      list: targetList,
      due: finalDue,
      startTime: finalStart,
      endTime: finalEnd,
      remind: opts.overrideRemind !== undefined ? opts.overrideRemind : "",
      repeat: finalRepeat,
      priority: finalPriority,
      slot: finalSlot,
      when: finalWhen,
      pinned: finalPinned,
      created: today,
      tags: mergedTags,
      note: cleanNote,
    };
    const taskBlock =
      cleanNote && typeof CORE.buildNativeTaskBlock === "function"
        ? CORE.buildNativeTaskBlock(taskObj)
        : typeof CORE.buildNativeTaskLine === "function"
        ? CORE.buildNativeTaskLine(taskObj)
        : `- [ ] ${text} [list::${targetList}]`;
    if (!taskBlock) return;

    const hasPositionalOpt =
      opts.beforeLine !== undefined && opts.beforeLine !== null ||
      opts.afterLine !== undefined && opts.afterLine !== null ||
      Boolean(opts.position);

    this.plugin.recordSelfWrite(path);
    this._dirtyPaths.add(path);
    if (!hasPositionalOpt) this._justAddedTexts.add(text.toLowerCase());
    await this.app.vault.process(file, (data) => {
      if (hasPositionalOpt && typeof CORE.insertTaskLineAtPosition === "function") {
        return CORE.insertTaskLineAtPosition(data, taskBlock, {
          section: targetSection,
          beforeLine: opts.beforeLine,
          afterLine: opts.afterLine,
          position: opts.position || "",
        });
      }
      return typeof CORE.insertTaskIntoNativeMarkdown === "function"
        ? CORE.insertTaskIntoNativeMarkdown(data, taskBlock, targetSection)
        : `${data.endsWith("\n") || !data ? "" : "\n"}${taskBlock}\n`;
    });
    this.invalidateCache(true, path);
    this.plugin.playSound?.("create");
    if (opts.fromSectionManager && targetSection) await this._revealNativeSection(targetList, targetSection);
    const destLabel = targetSection ? `${targetList} / ${targetSection}` : targetList;
    this.showUndoToast(`Added to ${destLabel} · ${text.slice(0, 26)}`, async () => {
      this.plugin.recordSelfWrite(path);
      this._dirtyPaths.add(path);
      await this.app.vault.modify(file, prevContent);
      this.invalidateCache(true, path);
      await this.plugin.dispatchMutation({ paths: [path], originView: this });
    });
    const pulseKey = `${path}|${text.toLowerCase()}|${finalDue}|${finalStart}`;
    await this.plugin.dispatchMutation({ paths: [path], originView: this, pulseKey });
  }

  async insertTaskAtDropSlot(rawText, slot = {}) {
    const cleanRaw = String(rawText || "").trim();
    if (!cleanRaw) return;
    const today = window.moment().format("YYYY-MM-DD");
    const knownLists = Array.isArray(this._cachedData?.taskfeedLists) ? this._cachedData.taskfeedLists : [];
    const parsed =
      typeof CORE.parseQuickAddTask === "function"
        ? CORE.parseQuickAddTask(cleanRaw, today, knownLists)
        : CORE.parseQuickTaskInput(cleanRaw, today);
    const text = String(parsed.text || cleanRaw).trim();
    if (!text) return;

    const slotList = String(slot.listName || "").trim();
    const explicitDifferentList =
      Boolean(parsed.list) && (!slotList || parsed.list.toLowerCase() !== slotList.toLowerCase());
    const finalDue = parsed.due || String(slot.due || "").trim();
    const finalSlot = String(slot.slot || "").trim();
    const finalWhen = String(slot.when || "").trim();
    const finalPinned = Boolean(slot.pinned);
    const targetSection = parsed.section || String(slot.section || "").trim();

    if (explicitDifferentList) {
      await this.addNativeQuickTask(cleanRaw, {
        parsed,
        defaultDue: finalDue,
        overrideSlot: finalSlot,
        overrideWhen: finalWhen,
        overridePinned: finalPinned,
      });
      return;
    }

    const directPath = String(slot.filePath || slot.projPath || "").trim();
    const directFile = directPath ? this.app.vault.getAbstractFileByPath(directPath) : null;
    if (directFile) {
      const nativeDir = this._getNativeTasksDir();
      const nativePaths = Object.values(this._cachedData?.nativeListPaths || {});
      const isNativeFile =
        directFile.path.startsWith(`${nativeDir}/`) || nativePaths.includes(directFile.path);
      const taskObj = {
        text,
        list: isNativeFile ? slotList || "" : "",
        due: finalDue,
        startTime: parsed.startTime || "",
        endTime: parsed.endTime || "",
        repeat: parsed.repeat || "",
        priority: parsed.priority || "",
        slot: finalSlot,
        when: finalWhen,
        pinned: finalPinned,
        created: today,
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      };
      const taskLine =
        typeof CORE.buildNativeTaskLine === "function"
          ? CORE.buildNativeTaskLine(taskObj)
          : `- [ ] ${text}`;
      if (!taskLine) return;

      const prevContent = await this.app.vault.read(directFile);
      this.plugin.recordSelfWrite(directFile.path);
      this._dirtyPaths.add(directFile.path);
      const hasExplicitPos =
        (slot.beforeLine !== undefined && slot.beforeLine !== null) ||
        (slot.afterLine !== undefined && slot.afterLine !== null) ||
        Boolean(slot.position);
      if (!hasExplicitPos) this._justAddedTexts.add(text.toLowerCase());
      await this.app.vault.process(directFile, (data) =>
        typeof CORE.insertTaskLineAtPosition === "function"
          ? CORE.insertTaskLineAtPosition(data, taskLine, {
              section: targetSection,
              beforeLine: slot.beforeLine,
              afterLine: slot.afterLine,
              position: slot.position || "",
            })
          : CORE.insertTaskIntoNativeMarkdown(data, taskLine, targetSection)
      );
      this.invalidateCache(true, directFile.path);
      this.plugin.playSound?.("create");
      const destLabel = slot.label || (targetSection ? `${slotList || directFile.basename} / ${targetSection}` : slotList || directFile.basename);
      this.showUndoToast(`Inserted in ${destLabel} · ${text.slice(0, 26)}`, async () => {
        this.plugin.recordSelfWrite(directFile.path);
        this._dirtyPaths.add(directFile.path);
        await this.app.vault.modify(directFile, prevContent);
        this.invalidateCache(true, directFile.path);
        await this.plugin.dispatchMutation({ paths: [directFile.path], originView: this });
      });
      const pulseKey = `${directFile.path}|${text.toLowerCase()}|${finalDue}|${parsed.startTime || ""}`;
      await this.plugin.dispatchMutation({ paths: [directFile.path], originView: this, pulseKey });
      return;
    }

    if (slotList) {
      await this.addNativeQuickTask(cleanRaw, {
        parsed,
        defaultList: slotList,
        fromSectionManager: slot.inManager,
        defaultSection: targetSection,
        defaultDue: finalDue,
        overrideSlot: finalSlot,
        overrideWhen: finalWhen,
        overridePinned: finalPinned,
        beforeLine: slot.beforeLine,
        afterLine: slot.afterLine,
        position: slot.position || "",
      });
      return;
    }

    if (finalDue && !finalWhen && !finalSlot && !finalPinned) {
      const dailyDir = this._getDailyDir();
      const { file, path: dailyPath } = await this.plugin.ensureDailyNote(finalDue, {
        dailyDir,
        skipPlaceholderTask: true,
      });
      const prevContent = await this.app.vault.read(file);
      const taskLine =
        typeof CORE.buildNativeTaskLine === "function"
          ? CORE.buildNativeTaskLine({
              text,
              due: finalDue,
              startTime: parsed.startTime || "",
              endTime: parsed.endTime || "",
              repeat: parsed.repeat || "",
              priority: parsed.priority || "",
              created: today,
              tags: Array.isArray(parsed.tags) ? parsed.tags : [],
            })
          : `- [ ] ${text} [due::${finalDue}]`;
      const hasPos =
        (slot.beforeLine !== undefined && slot.beforeLine !== null) ||
        (slot.afterLine !== undefined && slot.afterLine !== null) ||
        Boolean(slot.position);
      this.plugin.recordSelfWrite(dailyPath);
      this._dirtyPaths.add(dailyPath);
      if (!hasPos) this._justAddedTexts.add(text.toLowerCase());
      await this.app.vault.process(file, (data) => {
        if (hasPos && typeof CORE.insertTaskLineAtPosition === "function") {
          return CORE.insertTaskLineAtPosition(data, taskLine, {
            section: targetSection,
            beforeLine: slot.beforeLine,
            afterLine: slot.afterLine,
            position: slot.position || "",
          });
        }
        return typeof CORE.insertTaskIntoDailyMarkdown === "function"
          ? CORE.insertTaskIntoDailyMarkdown(data, taskLine)
          : `${data}${data.endsWith("\n") || !data ? "" : "\n"}${taskLine}\n`;
      });
      this.invalidateCache(true, dailyPath);
      this.plugin.playSound?.("create");
      const destLabel = slot.label || finalDue;
      this.showUndoToast(`Inserted in ${destLabel} · ${text.slice(0, 26)}`, async () => {
        this.plugin.recordSelfWrite(dailyPath);
        this._dirtyPaths.add(dailyPath);
        await this.app.vault.modify(file, prevContent);
        this.invalidateCache(true, dailyPath);
        await this.plugin.dispatchMutation({ paths: [dailyPath], originView: this });
      });
      const pulseKey = `${dailyPath}|${text.toLowerCase()}|${finalDue}|${parsed.startTime || ""}`;
      await this.plugin.dispatchMutation({ paths: [dailyPath], originView: this, pulseKey });
      return;
    }

    await this.addNativeQuickTask(cleanRaw, {
      parsed,
      defaultList: "Inbox",
      defaultSection: targetSection,
      defaultDue: finalDue,
      overrideSlot: finalSlot,
      overrideWhen: finalWhen,
      overridePinned: finalPinned,
      beforeLine: slot.beforeLine,
      afterLine: slot.afterLine,
      position: slot.position || "",
    });
  }

  renderDroppedInlineComposer(slot, ctx = {}) {
    if (!slot || !slot.mountAnchor || !slot.mountAnchor.isConnected) return null;
    if (typeof this._activeDropComposerCleanup === "function") {
      this._activeDropComposerCleanup();
    }

    if (slot.detailsEl && !slot.detailsEl.open) {
      slot.detailsEl.open = true;
      if (slot.detailsKey) this._collapsedTaskGroups?.delete(slot.detailsKey);
    }

    const anchor = slot.mountAnchor;
    const placement = slot.mountPlacement || "append";
    const isListTag =
      anchor.tagName === "UL" ||
      anchor.tagName === "LI" ||
      (anchor.parentElement && anchor.parentElement.tagName === "UL");
    const composerEl = document.createElement(isListTag && !slot.isBoard ? "li" : "div");
    composerEl.className = `at-drop-inline-composer${slot.isBoard ? " is-board" : ""}`;
    composerEl.setAttribute("data-drop-composer", "true");
    if (slot.section) composerEl.setAttribute("data-drop-section", slot.section);
    if (slot.listName) composerEl.setAttribute("data-drop-list", slot.listName);
    if (slot.beforeLine !== undefined && slot.beforeLine !== null) {
      composerEl.setAttribute("data-before-line", String(slot.beforeLine));
    }
    if (slot.afterLine !== undefined && slot.afterLine !== null) {
      composerEl.setAttribute("data-after-line", String(slot.afterLine));
    }

    let hiddenEmptyHint = null;
    if (placement === "before" && anchor.parentNode) {
      anchor.parentNode.insertBefore(composerEl, anchor);
    } else if (placement === "after" && anchor.parentNode) {
      anchor.parentNode.insertBefore(composerEl, anchor.nextSibling);
    } else if (placement === "prepend") {
      anchor.insertBefore(composerEl, anchor.firstChild);
    } else {
      anchor.appendChild(composerEl);
    }

    const hostUl = composerEl.parentElement;
    if (hostUl && hostUl.tagName === "UL") {
      const hint = hostUl.querySelector(":scope > .at-section-empty-hint");
      if (hint) {
        hiddenEmptyHint = hint;
        hint.style.display = "none";
      }
    }

    const row = composerEl.createDiv({ cls: "at-dic-row" });
    row.createSpan({ cls: "at-dic-circle", attr: { "aria-hidden": "true" } });
    const targetLbl = String(slot.label || slot.section || slot.listName || "").trim();
    const inp = row.createEl("input", {
      cls: "at-dic-input",
      type: "text",
      placeholder: targetLbl ? `New task in ${targetLbl}…` : "New task…",
      attr: {
        "aria-label": targetLbl ? `Insert new task in ${targetLbl}` : "Insert new task here",
        enterkeyhint: "done",
        "data-drop-composer-input": "true",
      },
    });
    if (targetLbl) {
      row.createSpan({ cls: "at-dic-ctx", text: targetLbl });
    }
    const acts = row.createDiv({ cls: "at-dic-acts" });
    const addBtn = acts.createEl("button", {
      cls: "at-dic-submit",
      text: "Add",
      attr: { type: "button", title: "Insert task here (Enter)", "data-action": "drop-composer-submit" },
    });
    addBtn.hidden = true;
    const cancelBtn = acts.createEl("button", {
      cls: "at-dic-cancel",
      attr: { type: "button", title: "Cancel (Esc)", "aria-label": "Cancel inserting task", "data-action": "drop-composer-cancel" },
    });
    mountAtIcon(cancelBtn, "close", { size: 12 });

    const chipsBar = composerEl.createDiv({ cls: "at-qa-chips at-dic-chips", attr: { "aria-live": "polite" } });
    chipsBar.style.display = "none";

    const todayStr = ctx.todayStr || window.moment().format("YYYY-MM-DD");
    const planLists = Array.isArray(ctx.planLists) ? ctx.planLists : Array.isArray(this._cachedData?.taskfeedLists) ? this._cachedData.taskfeedLists : [];

    const syncNlp = () => {
      const raw = inp.value;
      const hasVal = raw.trim().length > 0;
      addBtn.hidden = !hasVal;
      composerEl.classList.toggle("has-draft", hasVal);
      chipsBar.empty();
      if (!hasVal || typeof CORE.parseQuickAddTask !== "function") {
        chipsBar.style.display = "none";
        return;
      }
      const parsed = CORE.parseQuickAddTask(raw, todayStr, planLists);
      if (!parsed.tokens || parsed.tokens.length === 0) {
        chipsBar.style.display = "none";
        return;
      }
      chipsBar.style.display = "flex";
      for (const tok of parsed.tokens) {
        const ch = chipsBar.createSpan({ cls: `at-qa-chip is-${tok.kind}` });
        ch.createSpan({ text: tok.label });
      }
    };
    inp.addEventListener("input", syncNlp);

    let closed = false;
    const closeComposer = () => {
      if (closed) return;
      closed = true;
      if (hiddenEmptyHint && hiddenEmptyHint.isConnected) {
        hiddenEmptyHint.style.display = "";
      }
      if (composerEl.isConnected) composerEl.remove();
      if (this._activeDropComposerCleanup === closeComposer) {
        this._activeDropComposerCleanup = null;
      }
    };
    this._activeDropComposerCleanup = closeComposer;
    this._registerCleanup?.(closeComposer);

    const commitComposer = async () => {
      const val = inp.value.trim();
      if (!val) {
        closeComposer();
        return;
      }
      closeComposer();
      await this.insertTaskAtDropSlot(val, slot);
    };

    addBtn.addEventListener("pointerdown", (e) => e.preventDefault());
    addBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      commitComposer();
    });
    cancelBtn.addEventListener("pointerdown", (e) => e.preventDefault());
    cancelBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeComposer();
    });
    inp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        commitComposer();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeComposer();
      }
    });
    composerEl.addEventListener("focusout", () => {
      setTimeout(() => {
        if (closed || !composerEl.isConnected) return;
        const activeEl = document.activeElement;
        if (activeEl && composerEl.contains(activeEl)) return;
        if (!inp.value.trim()) closeComposer();
      }, 60);
    });

    setTimeout(() => {
      if (inp.isConnected) {
        inp.focus();
        composerEl.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
    }, 15);

    return composerEl;
  }

  async moveTaskToSection(task, targetSectionName = "") {
    if (!task) return;
    const cleanTargetSec = String(targetSectionName || "").trim();
    const curSec = String(task.section || "").trim();
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile) return;

    if (task.isNativeTask) {
      if (curSec.toLowerCase() === cleanTargetSec.toLowerCase()) return;
      const prevContent = await this.app.vault.read(srcFile);
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      let moved = false;
      await this.app.vault.process(srcFile, (data) => {
        const lines = data.split("\n");
        const idx = this.resolveTaskLineIndex(lines, task);
        if (idx < 0) return data;
        const nextMd = CORE.moveTaskToSectionInMarkdown(data, idx, cleanTargetSec);
        moved = nextMd !== data;
        return nextMd;
      });
      if (!moved) return;
      this.invalidateCache(true, srcFile.path);
      this.plugin.playSound?.("click");
      const secLbl = cleanTargetSec || "General";
      this.showUndoToast(`Moved to ${secLbl} · ${task.text.slice(0, 24)}`, async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this._dirtyPaths.add(srcFile.path);
        await this.app.vault.modify(srcFile, prevContent);
        this.invalidateCache(true, srcFile.path);
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      });
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      return;
    }

    // Legacy TaskFeed / non-native task moved to a section -> migrate that task cleanly into the native list file under targetSection
    const targetList = task.listName || "Inbox";
    const { file: dstFile, path: dstPath } = await this.ensureNativeTaskListFile(targetList);
    const srcPrev = await this.app.vault.read(srcFile);
    const dstPrev = await this.app.vault.read(dstFile);

    let extractedBlock = [];
    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    await this.app.vault.process(srcFile, (data) => {
      const lines = data.split("\n");
      const mirrorIdxs = this.findShadowMirrorLines(lines, task);
      if (mirrorIdxs.length === 0) return data;
      const primaryBlk = CORE.extractTaskBlock(lines, mirrorIdxs[0]);
      extractedBlock = primaryBlk.blockLines.map((l, idx) =>
        idx === 0 ? CORE.stripSubtaskSyncNoise(l).replace(/^\s*/, "") : CORE.stripSubtaskSyncNoise(l)
      );
      const ranges = mirrorIdxs
        .map((idx) => CORE.extractTaskBlock(lines, idx))
        .filter((b) => b.start >= 0)
        .sort((a, b) => b.start - a.start);
      for (const r of ranges) lines.splice(r.start, r.blockLines.length);
      return lines.join("\n");
    });
    if (extractedBlock.length === 0) return;

    extractedBlock[0] = CORE.rewriteTaskList(extractedBlock[0], targetList);
    this.plugin.recordSelfWrite(dstPath);
    this._dirtyPaths.add(dstPath);
    await this.app.vault.process(dstFile, (data) =>
      CORE.insertTaskIntoNativeMarkdown(data, extractedBlock.join("\n"), cleanTargetSec)
    );
    this.invalidateCache(true, srcFile.path);
    this.invalidateCache(true, dstPath);
    const secLbl = cleanTargetSec || "General";
    this.showUndoToast(`Moved to ${secLbl} · ${task.text.slice(0, 24)}`, async () => {
      this.plugin.recordSelfWrite(srcFile.path);
      this.plugin.recordSelfWrite(dstPath);
      this._dirtyPaths.add(srcFile.path);
      this._dirtyPaths.add(dstPath);
      await this.app.vault.modify(srcFile, srcPrev);
      await this.app.vault.modify(dstFile, dstPrev);
      this.invalidateCache(true, srcFile.path);
      this.invalidateCache(true, dstPath);
      await this.plugin.dispatchMutation({ paths: [srcFile.path, dstPath], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [srcFile.path, dstPath], originView: this });
  }

  async setTaskSomeday(task, isSomeday = true) {
    if (!task) return;
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile) return;
    const prevContent = await this.app.vault.read(srcFile);
    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    await this.app.vault.process(srcFile, (raw) => {
      const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
      const idxs = this.findShadowMirrorLines(lines, task);
      if (idxs.length === 0) {
        const single = this.resolveTaskLineIndex(lines, task);
        if (single >= 0) idxs.push(single);
      }
      if (idxs.length === 0) return raw;
      for (const idx of idxs) {
        lines[idx] = CORE.updateTaskLine(lines[idx], {
          when: isSomeday ? "someday" : "",
          ...(isSomeday ? { due: "", slot: "" } : {}),
        });
      }
      return lines.join("\n");
    });
    this.invalidateCache(true, srcFile.path);
    this.plugin.playSound?.("click");
    this.showUndoToast(isSomeday ? `Moved to Someday · ${task.text.slice(0, 24)}` : `Removed from Someday`, async () => {
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      await this.app.vault.modify(srcFile, prevContent);
      this.invalidateCache(true, srcFile.path);
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
  }

  async unscheduleTask(task) {
    if (!task) return false;
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile) return false;
    const prevContent = await this.app.vault.read(srcFile);
    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    let changed = false;
    await this.app.vault.process(srcFile, (data) => {
      const lines = data.replace(/\r\n/g, "\n").split("\n");
      const targets = this.findShadowMirrorLines(lines, task);
      if (targets.length === 0) {
        const single = this.resolveTaskLineIndex(lines, task);
        if (single >= 0) targets.push(single);
      }
      if (targets.length === 0) return data;
      for (const idx of targets) {
        if (idx >= 0 && idx < lines.length) {
          const updatedLine = CORE.updateTaskLine(lines[idx], {
            due: "",
            startTime: "",
            endTime: "",
            slot: "",
            updated: todayIso,
          }).replace(/\s*\[scheduled::\s*[^\]]*\]/gi, "").replace(/\s{2,}/g, " ").trimEnd();
          if (updatedLine !== lines[idx]) {
            lines[idx] = updatedLine;
            changed = true;
          }
        }
      }
      return lines.join("\n");
    });
    if (!changed) return false;
    this.plugin.playSound?.("click");
    const listLbl = task.listName || "Tasks";
    this.invalidateCache(true, srcFile.path);
    await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
    this.showUndoToast(
      `Unscheduled · back in ${listLbl}`,
      async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this._dirtyPaths.add(srcFile.path);
        await this.app.vault.modify(srcFile, prevContent);
        this.invalidateCache(true, srcFile.path);
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      },
      {
        icon: "calendar-off",
        durationMs: 5500,
        ...(this.calMode !== "tasks"
          ? {
              secondaryLabel: "View",
              onSecondary: () => {
                this.activeTab = "calendar";
                this.calMode = "tasks";
                this.taskListFilter = task.listName ? `list:${task.listName}` : "all";
                this.taskSearchQuery = "";
                this.taskPriorityFilter = "all";
                this.taskTagFilter = "";
                this._pulseKey = `${srcFile.path}|${String(task.text || "").toLowerCase()}||`;
                this.invalidateCache(true, srcFile.path);
                this.render({ preserveScroll: false });
              },
            }
          : {}),
      }
    );
    return true;
  }

  renderProjectContextPopover(anchorRow, listName, data, currentColor) {
    const projPopLblId = `at-proj-pop-lbl-${(AtelierStudioView._projPopSeq = (AtelierStudioView._projPopSeq || 0) + 1)}`;
    const pop = document.createElement("div");
    pop.className = "at-proj-ctx-popover is-floating";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("data-proj-popover", listName);
    pop.setAttribute("aria-labelledby", projPopLblId);
    const studioRoot = anchorRow?.closest?.(".atelier-studio-root");
    if (studioRoot) {
      const acc = getComputedStyle(studioRoot).getPropertyValue("--at-accent").trim();
      if (acc) pop.style.setProperty("--at-accent", acc);
    }
    document.body.appendChild(pop);
    pop.createSpan({ cls: "at-sr-only", text: `Manage ${listName}`, attr: { id: projPopLblId } });
    pop.addEventListener("click", (e) => e.stopPropagation());

    const positionProjPop = () => {
      if (!pop.isConnected || !anchorRow?.isConnected) return;
      const anchor = anchorRow.querySelector(".at-proj-more-btn") || anchorRow;
      const ar = anchor.getBoundingClientRect();
      const rowR = anchorRow.getBoundingClientRect();
      const pw = Math.min(256, Math.max(224, window.innerWidth - 20));
      pop.style.width = `${pw}px`;
      const ph = pop.offsetHeight || 280;
      const bottomSafe = 38;
      const fitsRight = rowR.right + 8 + pw <= window.innerWidth - 10;
      const left = fitsRight
        ? rowR.right + 8
        : Math.max(10, Math.min(window.innerWidth - pw - 10, rowR.left));
      const fitsBelow = ar.top + ph <= window.innerHeight - bottomSafe;
      const top = fitsBelow
        ? Math.max(10, ar.top - 4)
        : Math.max(10, Math.min(window.innerHeight - ph - bottomSafe, ar.bottom - ph + 4));
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    };
    requestAnimationFrame(positionProjPop);

    const closePop = () => {
      if (pop.isConnected) pop.remove();
      if (this._openProjMenu !== listName) return;
      this._openProjMenu = "";
      this.render({ preserveScroll: true });
    };
    const onOutside = (e) => {
      if (!pop.isConnected) return;
      if (pop.contains(e.target) || anchorRow.contains(e.target)) return;
      closePop();
    };
    const onEsc = (e) => {
      if (e.key === "Escape" && this._openProjMenu === listName) {
        e.preventDefault();
        e.stopPropagation();
        closePop();
      }
    };
    const onResize = () => positionProjPop();
    const tmr = setTimeout(() => {
      if (pop.isConnected) {
        document.addEventListener("mousedown", onOutside);
        document.addEventListener("keydown", onEsc);
        window.addEventListener("resize", onResize);
      }
    }, 20);
    this._registerCleanup?.(() => {
      clearTimeout(tmr);
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
      window.removeEventListener("resize", onResize);
      if (pop.isConnected) pop.remove();
    });

    // 1. Inline Rename
    pop.createDiv({ cls: "at-vp-section-lbl", text: "RENAME PROJECT" });
    const renRow = pop.createDiv({ cls: "at-proj-rename-row" });
    const renInp = renRow.createEl("input", {
      cls: "at-proj-rename-inp",
      type: "text",
      attr: { "data-field": "proj-rename", "aria-label": "Rename project" },
    });
    renInp.value = listName;
    const renBtn = renRow.createEl("button", {
      cls: "at-mini-btn active",
      text: "Save",
      attr: { type: "button", "data-action": "confirm-proj-rename" },
    });
    const commitRename = async () => {
      const nextName = renInp.value.trim();
      if (!nextName || nextName === listName) {
        closePop();
        return;
      }
      this._openProjMenu = "";
      await this.renameTaskProjectList(listName, nextName, data);
    };
    renBtn.addEventListener("click", commitRename);
    renInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitRename();
      }
    });

    // 2. Editorial Color Dots
    pop.createDiv({ cls: "at-vp-section-lbl", text: "COLOR" });
    const swRow = pop.createDiv({ cls: "at-proj-color-row" });
    const palette = [
      ["#d9844e", "Copper"],
      ["#52b788", "Sage"],
      ["#6c9bd2", "Slate"],
      ["#d4a853", "Amber"],
      ["#a78bfa", "Violet"],
      ["#e07a6a", "Terracotta"],
    ];
    for (const [hex, lbl] of palette) {
      const sw = swRow.createEl("button", {
        cls: `at-proj-color-swatch${String(currentColor || "").toLowerCase() === hex ? " is-active" : ""}`,
        attr: { type: "button", "data-proj-color": hex, title: lbl, "aria-label": `${lbl} color` },
      });
      sw.style.background = hex;
      sw.addEventListener("click", async () => {
        if (!this.plugin.settings.projectMeta || typeof this.plugin.settings.projectMeta !== "object") {
          this.plugin.settings.projectMeta = {};
        }
        this.plugin.settings.projectMeta[listName] = Object.assign({}, this.plugin.settings.projectMeta[listName], {
          color: hex,
        });
        await this.plugin.saveSettings();
        this._openProjMenu = "";
        this.render({ preserveScroll: true });
      });
    }

    // 2b. Project Deadline (settings.projectMeta[name].deadline + Clear)
    const curDeadline = this._getProjectDeadline(listName);
    pop.createDiv({ cls: "at-vp-section-lbl", text: "PROJECT DEADLINE" });
    const dlRow = pop.createDiv({ cls: "at-proj-deadline-row" });
    const dlInp = dlRow.createEl("input", {
      cls: "at-proj-deadline-inp",
      type: "date",
      attr: {
        "data-field": "proj-deadline",
        title: `Set target deadline for ${listName}`,
        "aria-label": `Project deadline for ${listName}`,
      },
    });
    dlInp.value = curDeadline;
    const dlClr = dlRow.createEl("button", {
      cls: "at-mini-btn ghost at-proj-deadline-clear",
      text: "Clear",
      attr: { type: "button", "data-action": "clear-proj-deadline", title: "Clear project deadline" },
    });
    dlClr.style.display = curDeadline ? "inline-flex" : "none";
    const saveProjDeadline = async (nextVal) => {
      if (!this.plugin.settings.projectMeta || typeof this.plugin.settings.projectMeta !== "object") {
        this.plugin.settings.projectMeta = {};
      }
      const nextEntry = Object.assign({}, this.plugin.settings.projectMeta[listName]);
      if (nextVal) nextEntry.deadline = nextVal;
      else delete nextEntry.deadline;
      this.plugin.settings.projectMeta[listName] = nextEntry;
      await this.plugin.saveSettings();
      this.plugin.playSound?.("click");
      this.render({ preserveScroll: true });
    };
    dlInp.addEventListener("change", () => saveProjDeadline(dlInp.value.trim()));
    dlClr.addEventListener("click", () => saveProjDeadline(""));

    pop.createDiv({ cls: "at-vp-divider" });

    // 3. Archive Project
    const archBtn = pop.createEl("button", {
      cls: "at-vp-row",
      attr: { type: "button", role: "menuitem", "data-action": "archive-project" },
    });
    const archL = archBtn.createSpan({ cls: "at-vp-row-left" });
    mountAtIcon(archL, "archive", { size: 12.5 });
    archL.createSpan({ text: "Archive Project" });
    archBtn.addEventListener("click", async () => {
      this._openProjMenu = "";
      await this.archiveTaskProjectList(listName, data);
    });

    // 4. Delete Project (2-step inline confirm — zero modal bounce!)
    let armedDelete = false;
    const delBtn = pop.createEl("button", {
      cls: "at-vp-row at-vp-row-danger",
      attr: { type: "button", role: "menuitem", "data-action": "delete-project" },
    });
    const delL = delBtn.createSpan({ cls: "at-vp-row-left" });
    mountAtIcon(delL, "trash", { size: 12.5 });
    const delTxt = delL.createSpan({ text: "Delete Project" });
    delBtn.addEventListener("click", async () => {
      if (!armedDelete) {
        armedDelete = true;
        delBtn.addClass("is-confirming");
        delTxt.setText("Confirm Delete");
        return;
      }
      this._openProjMenu = "";
      await this.deleteTaskProjectList(listName, data);
    });
  }

  async _syncTaskFeedMetaListChange(action, oldName, newName = "") {
    const syncStatePath = typeof SYNC_STATE_PATH === "string" ? SYNC_STATE_PATH : "3-resources/Integrations/Synced/sync-state.json";
    const cleanOld = String(oldName || "").trim();
    const cleanNew = String(newName || "").trim();
    if (!cleanOld) return null;
    try {
      if (!(await this.app.vault.adapter.exists(syncStatePath))) return null;
      const prevRaw = await this.app.vault.adapter.read(syncStatePath);
      const parsed = JSON.parse(prevRaw);
      const lists = parsed?.providers?.taskfeed?.meta?.lists;
      if (!Array.isArray(lists)) return null;
      const oldLow = cleanOld.toLowerCase();
      let changed = false;
      let nextLists = [];
      const seen = new Set();
      for (const item of lists) {
        const sItem = String(item || "").trim();
        if (!sItem) continue;
        if (sItem.toLowerCase() === oldLow) {
          changed = true;
          if (action === "rename" && cleanNew && !seen.has(cleanNew.toLowerCase())) {
            seen.add(cleanNew.toLowerCase());
            nextLists.push(cleanNew);
          }
          continue;
        }
        if (!seen.has(sItem.toLowerCase())) {
          seen.add(sItem.toLowerCase());
          nextLists.push(sItem);
        }
      }
      if (!changed) return null;
      parsed.providers.taskfeed.meta.lists = nextLists;
      this.plugin.recordSelfWrite(syncStatePath);
      this._dirtyPaths.add(syncStatePath);
      await this.app.vault.adapter.write(syncStatePath, JSON.stringify(parsed, null, 2) + "\n");
      this._storeCache?.delete?.(syncStatePath);
      return {
        path: syncStatePath,
        undo: async () => {
          this.plugin.recordSelfWrite(syncStatePath);
          this._dirtyPaths.add(syncStatePath);
          await this.app.vault.adapter.write(syncStatePath, prevRaw);
          this._storeCache?.delete?.(syncStatePath);
        },
      };
    } catch (_) {
      return null;
    }
  }

  async renameTaskProjectList(oldName, newName, data) {
    const cleanOld = String(oldName || "").trim();
    const cleanNew = String(newName || "").replace(/[\[\]]/g, "").trim();
    if (!cleanOld || !cleanNew || cleanOld === cleanNew) return;
    const nativePath = data?.nativeListPaths?.[cleanOld] || "";
    const planPath = "3-resources/Integrations/Synced/Imported-Tasks.md";
    const touched = [];
    const undoOps = [];

    // 1. Rename native Markdown list file if present
    if (nativePath) {
      const f = this.app.vault.getAbstractFileByPath(nativePath);
      if (f) {
        const prevMd = await this.app.vault.read(f);
        const dir = nativePath.includes("/") ? nativePath.slice(0, nativePath.lastIndexOf("/")) : this._getNativeTasksDir();
        const safeNew =
          typeof CORE.sanitizeTaskListFileName === "function"
            ? CORE.sanitizeTaskListFileName(cleanNew)
            : cleanNew.replace(/[\\/:*?"<>|]/g, " ").trim() || "List";
        const nextPath = `${dir}/${safeNew}.md`;
        const escOld = cleanOld.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        let nextMd = prevMd
          .replace(new RegExp(`^(list:\\s*).*$`, "m"), `$1${JSON.stringify(cleanNew)}`)
          .replace(new RegExp(`^#\\s+${escOld}\\s*$`, "m"), `# ${cleanNew}`)
          .replace(new RegExp(`\\[list::\\s*${escOld}\\s*\\]`, "gi"), `[list::${cleanNew}]`);
        this.plugin.recordSelfWrite(nativePath);
        this.plugin.recordSelfWrite(nextPath);
        this._dirtyPaths.add(nativePath);
        this._dirtyPaths.add(nextPath);
        await this.app.vault.modify(f, nextMd);
        if (nextPath !== nativePath && !this.app.vault.getAbstractFileByPath(nextPath)) {
          if (this.app.fileManager && typeof this.app.fileManager.renameFile === "function") {
            await this.app.fileManager.renameFile(f, nextPath);
          } else {
            await this.app.vault.create(nextPath, nextMd);
            await this.app.vault.delete(f);
          }
        }
        touched.push(nativePath, nextPath);
        undoOps.push(async () => {
          const curF = this.app.vault.getAbstractFileByPath(nextPath) || this.app.vault.getAbstractFileByPath(nativePath);
          if (!curF) return;
          this.plugin.recordSelfWrite(nativePath);
          this.plugin.recordSelfWrite(nextPath);
          this._dirtyPaths.add(nativePath);
          this._dirtyPaths.add(nextPath);
          await this.app.vault.modify(curF, prevMd);
          if (curF.path !== nativePath && this.app.fileManager?.renameFile) {
            await this.app.fileManager.renameFile(curF, nativePath);
          }
        });
      }
    }

    // 2. Rename legacy Imported-Tasks.md section if present
    const planFile = this.app.vault.getAbstractFileByPath(planPath);
    if (planFile && typeof CORE.renameTaskFeedListSection === "function") {
      const prevPlanMd = await this.app.vault.read(planFile);
      const res = CORE.renameTaskFeedListSection(prevPlanMd, cleanOld, cleanNew);
      if (res.renamedSection || res.renamedCount > 0) {
        this.plugin.recordSelfWrite(planPath);
        this._dirtyPaths.add(planPath);
        await this.app.vault.modify(planFile, res.markdown);
        touched.push(planPath);
        undoOps.push(async () => {
          const pf = this.app.vault.getAbstractFileByPath(planPath);
          if (!pf) return;
          this.plugin.recordSelfWrite(planPath);
          this._dirtyPaths.add(planPath);
          await this.app.vault.modify(pf, prevPlanMd);
        });
      }
    }

    // 3. Update sync-state.json providers.taskfeed.meta.lists so old name never resurrects as 0-task ghost
    const syncRen = await this._syncTaskFeedMetaListChange("rename", cleanOld, cleanNew);
    if (syncRen) {
      touched.push(syncRen.path);
      undoOps.push(syncRen.undo);
    }

    // Migrate saved projectMeta color
    if (this.plugin.settings.projectMeta?.[cleanOld]) {
      this.plugin.settings.projectMeta[cleanNew] = this.plugin.settings.projectMeta[cleanOld];
      delete this.plugin.settings.projectMeta[cleanOld];
      await this.plugin.saveSettings();
    }
    if (this.taskListFilter === `list:${cleanOld}`) {
      this.taskListFilter = `list:${cleanNew}`;
    }

    if (touched.length === 0) return;
    this.invalidateCache(true, "", true);
    this.plugin.playSound?.("click");
    this.showUndoToast(`Renamed "${cleanOld}" → "${cleanNew}"`, async () => {
      for (const fn of undoOps) await fn();
      if (this.taskListFilter === `list:${cleanNew}`) this.taskListFilter = `list:${cleanOld}`;
      this.invalidateCache(true, "", true);
      await this.plugin.dispatchMutation({ paths: touched, force: true, originView: this });
    });
    await this.plugin.dispatchMutation({ paths: touched, force: true, originView: this });
  }

  async archiveTaskProjectList(listName, data) {
    const clean = String(listName || "").trim();
    if (!clean) return;
    const todayStr = window.moment().format("YYYY-MM-DD");
    const safeName =
      typeof CORE.sanitizeTaskListFileName === "function"
        ? CORE.sanitizeTaskListFileName(clean)
        : clean.replace(/[\\/:*?"<>|]/g, " ").trim() || "List";
    const archiveDir = "4-archives/Tasks";
    await this.app.vault.adapter.mkdir("4-archives").catch(() => {});
    await this.app.vault.adapter.mkdir(archiveDir).catch(() => {});

    const nativePath = data?.nativeListPaths?.[clean] || "";
    const planPath = "3-resources/Integrations/Synced/Imported-Tasks.md";
    const touched = [];
    const undoOps = [];

    if (nativePath) {
      const f = this.app.vault.getAbstractFileByPath(nativePath);
      if (f) {
        const prevMd = await this.app.vault.read(f);
        let archPath = `${archiveDir}/${safeName}.md`;
        if (this.app.vault.getAbstractFileByPath(archPath)) {
          archPath = `${archiveDir}/${safeName}-${todayStr}-${String(Date.now()).slice(-4)}.md`;
        }
        this.plugin.recordSelfWrite(nativePath);
        this.plugin.recordSelfWrite(archPath);
        this._dirtyPaths.add(nativePath);
        if (this.app.fileManager && typeof this.app.fileManager.renameFile === "function") {
          await this.app.fileManager.renameFile(f, archPath);
        } else {
          await this.app.vault.create(archPath, prevMd);
          await this.app.vault.delete(f);
        }
        touched.push(nativePath, archPath);
        undoOps.push(async () => {
          const af = this.app.vault.getAbstractFileByPath(archPath);
          this.plugin.recordSelfWrite(nativePath);
          this._dirtyPaths.add(nativePath);
          if (af && this.app.fileManager?.renameFile) {
            await this.app.fileManager.renameFile(af, nativePath);
          } else {
            await this.app.vault.create(nativePath, prevMd).catch(() => {});
            if (af) await this.app.vault.delete(af).catch(() => {});
          }
        });
      }
    }

    const planFile = this.app.vault.getAbstractFileByPath(planPath);
    if (planFile && typeof CORE.deleteTaskFeedListSection === "function") {
      const prevPlanMd = await this.app.vault.read(planFile);
      const delRes = CORE.deleteTaskFeedListSection(prevPlanMd, clean);
      if (delRes.removedSection || delRes.removedCount > 0) {
        // Save archived snapshot of the legacy TaskFeed list tasks
        const archPath = `${archiveDir}/${safeName}-taskfeed-${todayStr}.md`;
        const secTasks = (data?.openTasks || []).filter((t) => t.isTaskFeed && String(t.listName || "").toLowerCase() === clean.toLowerCase());
        const archBody = [
          "---",
          "cssclasses:",
          "  - atelier-note",
          `archived_at: "${todayStr}"`,
          `list: ${JSON.stringify(clean)}`,
          "---",
          "",
          `# ${clean} (Archived)`,
          "",
          ...secTasks.map((t) => CORE.buildNativeTaskLine(t)),
          "",
        ].join("\n");
        this.plugin.recordSelfWrite(archPath);
        if (!this.app.vault.getAbstractFileByPath(archPath)) {
          await this.app.vault.create(archPath, archBody);
        }
        this.plugin.recordSelfWrite(planPath);
        this._dirtyPaths.add(planPath);
        await this.app.vault.modify(planFile, delRes.markdown);
        touched.push(planPath, archPath);
        undoOps.push(async () => {
          const pf = this.app.vault.getAbstractFileByPath(planPath);
          if (pf) {
            this.plugin.recordSelfWrite(planPath);
            this._dirtyPaths.add(planPath);
            await this.app.vault.modify(pf, prevPlanMd);
          }
          const af = this.app.vault.getAbstractFileByPath(archPath);
          if (af) await this.app.vault.delete(af).catch(() => {});
        });
      }
    }

    const syncArch = await this._syncTaskFeedMetaListChange("delete", clean);
    if (syncArch) {
      touched.push(syncArch.path);
      undoOps.push(syncArch.undo);
    }

    if (this.taskListFilter === `list:${clean}`) this.taskListFilter = "today";
    if (touched.length === 0) return;
    this.invalidateCache(true, "", true);
    this.plugin.playSound?.("click");
    this.showUndoToast(`Archived "${clean}" → 4-archives/Tasks/`, async () => {
      for (const fn of undoOps) await fn();
      this.invalidateCache(true, "", true);
      await this.plugin.dispatchMutation({ paths: touched, force: true, originView: this });
    });
    await this.plugin.dispatchMutation({ paths: touched, force: true, originView: this });
  }

  async deleteTaskProjectList(listName, data) {
    const clean = String(listName || "").trim();
    if (!clean) return;
    const nativePath = data?.nativeListPaths?.[clean] || "";
    const planPath = "3-resources/Integrations/Synced/Imported-Tasks.md";
    const touched = [];
    const undoOps = [];

    // 1. Delete native Markdown file (moves to system Trash with Undo recreate!)
    if (nativePath) {
      const f = this.app.vault.getAbstractFileByPath(nativePath);
      if (f) {
        const prevMd = await this.app.vault.read(f);
        this.plugin.recordSelfWrite(nativePath);
        this._dirtyPaths.add(nativePath);
        if (typeof this.app.vault.trash === "function") {
          await this.app.vault.trash(f, true);
        } else {
          await this.app.vault.delete(f);
        }
        touched.push(nativePath);
        undoOps.push(async () => {
          const dir = nativePath.includes("/") ? nativePath.slice(0, nativePath.lastIndexOf("/")) : this._getNativeTasksDir();
          await this.app.vault.adapter.mkdir(dir).catch(() => {});
          this.plugin.recordSelfWrite(nativePath);
          this._dirtyPaths.add(nativePath);
          if (!this.app.vault.getAbstractFileByPath(nativePath)) {
            await this.app.vault.create(nativePath, prevMd);
          }
        });
      }
    }

    // 2. Delete legacy Imported-Tasks.md section via CORE.deleteTaskFeedListSection (with Undo restore!)
    const planFile = this.app.vault.getAbstractFileByPath(planPath);
    if (planFile && typeof CORE.deleteTaskFeedListSection === "function") {
      const prevPlanMd = await this.app.vault.read(planFile);
      const res = CORE.deleteTaskFeedListSection(prevPlanMd, clean);
      if (res.removedSection || res.removedCount > 0) {
        this.plugin.recordSelfWrite(planPath);
        this._dirtyPaths.add(planPath);
        await this.app.vault.modify(planFile, res.markdown);
        touched.push(planPath);
        undoOps.push(async () => {
          const pf = this.app.vault.getAbstractFileByPath(planPath);
          if (!pf) return;
          this.plugin.recordSelfWrite(planPath);
          this._dirtyPaths.add(planPath);
          await this.app.vault.modify(pf, prevPlanMd);
        });
      }
    }

    const syncDel = await this._syncTaskFeedMetaListChange("delete", clean);
    if (syncDel) {
      touched.push(syncDel.path);
      undoOps.push(syncDel.undo);
    }

    if (this.taskListFilter === `list:${clean}`) this.taskListFilter = "today";
    if (touched.length === 0) return;
    this.invalidateCache(true, "", true);
    this.plugin.playSound?.("click");
    this.showUndoToast(`Deleted project · ${clean}`, async () => {
      for (const fn of undoOps) await fn();
      this.invalidateCache(true, "", true);
      await this.plugin.dispatchMutation({ paths: touched, force: true, originView: this });
    });
    await this.plugin.dispatchMutation({ paths: touched, force: true, originView: this });
  }

  openSaveTaskFilterDialog(data, preset = {}) {
    const existing = document.querySelector("dialog.at-save-filter-dialog");
    if (existing) existing.remove();
    const dlg = document.body.createEl("dialog", { cls: "at-native-task-dialog at-save-filter-dialog" });
    const presetAccent = ACCENT_PRESETS[this.plugin.settings.accentPreset] || ACCENT_PRESETS.copper;
    dlg.style.setProperty("--at-accent", presetAccent.accent);
    dlg.style.setProperty("--at-accent-soft", presetAccent.soft);

    const todayStr = window.moment().format("YYYY-MM-DD");
    const allTasks = (data?.openTasks || []).filter((t) => !t.isEmail);
    const lists = Array.isArray(data?.taskfeedLists) ? data.taskfeedLists : [];

    const head = dlg.createDiv({ cls: "at-dlg-head" });
    const titles = head.createDiv({ cls: "at-dlg-titles" });
    titles.createDiv({ cls: "at-modal-eyebrow", text: "SAVED FILTER" });
    titles.createEl("h3", { cls: "at-dlg-title", text: "Create Smart Task Filter" });
    const closeX = head.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button", "aria-label": "Close" } });
    mountAtIcon(closeX, "close", { size: 13 });
    closeX.addEventListener("click", () => dlg.close());

    const form = dlg.createDiv({ cls: "at-dlg-body" });
    form.createEl("label", { text: "Filter Name" });
    const nameInp = form.createEl("input", {
      type: "text",
      placeholder: "e.g., High-Priority Focus, Weekly Habits...",
      attr: { "data-field": "filter-name" },
    });

    const row1 = form.createDiv({ cls: "at-dlg-grid-2" });
    const c1 = row1.createDiv({ cls: "at-dlg-field" });
    c1.createEl("label", { text: "Priority" });
    const priSel = c1.createEl("select", { attr: { "data-field": "filter-priority" } });
    for (const [v, l] of [["", "Any priority"], ["high", "P1 High"], ["medium", "P2 Medium"], ["low", "P3 Low"]]) {
      priSel.createEl("option", { value: v, text: l });
    }
    if (preset.priorities?.[0]) priSel.value = preset.priorities[0];

    const c2 = row1.createDiv({ cls: "at-dlg-field" });
    c2.createEl("label", { text: "Due Date" });
    const dueSel = c2.createEl("select", { attr: { "data-field": "filter-due" } });
    for (const [v, l] of [["any", "Any date"], ["today", "Today"], ["overdue", "Overdue"], ["upcoming", "Upcoming"], ["nodue", "No due date"]]) {
      dueSel.createEl("option", { value: v, text: l });
    }
    if (preset.dueMode) dueSel.value = preset.dueMode;

    const row2 = form.createDiv({ cls: "at-dlg-grid-2" });
    const c3 = row2.createDiv({ cls: "at-dlg-field" });
    c3.createEl("label", { text: "List" });
    const listSel = c3.createEl("select", { attr: { "data-field": "filter-list" } });
    listSel.createEl("option", { value: "", text: "All lists" });
    for (const ln of lists) listSel.createEl("option", { value: ln, text: ln });
    if (preset.lists?.[0]) listSel.value = preset.lists[0];

    const c4 = row2.createDiv({ cls: "at-dlg-field" });
    c4.createEl("label", { text: "Labels (#tags)" });
    const tagInp = c4.createEl("input", {
      type: "text",
      placeholder: "e.g., editing, focus",
      attr: { "data-field": "filter-tags" },
    });
    if (Array.isArray(preset.tags) && preset.tags.length > 0) tagInp.value = preset.tags.join(", ");

    form.createEl("label", { text: "Keyword Query (Optional)" });
    const queryInp = form.createEl("input", {
      type: "text",
      placeholder: "Match text...",
      attr: { "data-field": "filter-query" },
    });
    if (preset.query) queryInp.value = preset.query;

    const chkRow = form.createDiv({ cls: "at-dlg-chk-row" });
    const timeLbl = chkRow.createEl("label", { cls: "at-phone-push-toggle" });
    const hasTimeChk = timeLbl.createEl("input", { type: "checkbox" });
    timeLbl.createSpan({ text: "Time-blocked only" });
    const repLbl = chkRow.createEl("label", { cls: "at-phone-push-toggle" });
    const hasRepChk = repLbl.createEl("input", { type: "checkbox" });
    repLbl.createSpan({ text: "Recurring only" });

    const previewBadge = form.createDiv({ cls: "at-dlg-match-preview" });
    const buildSpec = () => ({
      priorities: priSel.value ? [priSel.value] : [],
      dueMode: dueSel.value || "any",
      lists: listSel.value ? [listSel.value] : [],
      tags: CORE.normalizeObsidianTags(tagInp.value || ""),
      query: queryInp.value.trim(),
      ...(hasTimeChk.checked ? { hasTime: true } : {}),
      ...(hasRepChk.checked ? { hasRepeat: true } : {}),
    });
    const syncPreview = () => {
      const spec = buildSpec();
      const cnt =
        typeof CORE.evaluateSavedTaskFilter === "function"
          ? allTasks.filter((t) => CORE.evaluateSavedTaskFilter(t, spec, todayStr)).length
          : 0;
      previewBadge.setText(`${cnt} open task${cnt === 1 ? "" : "s"} match`);
    };
    for (const el of [priSel, dueSel, listSel, tagInp, queryInp, hasTimeChk, hasRepChk]) {
      el.addEventListener("input", syncPreview);
      el.addEventListener("change", syncPreview);
    }
    syncPreview();

    const foot = dlg.createDiv({ cls: "at-dlg-foot" });
    const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => dlg.close());
    const saveB = foot.createEl("button", { cls: "mod-cta", text: "Save Filter", attr: { type: "button" } });
    const commitFilter = async () => {
      const nm = nameInp.value.trim();
      if (!nm) {
        new Notice("Enter a filter name first.");
        nameInp.focus();
        return;
      }
      const id = `sf-${Date.now().toString(36)}`;
      const entry = { id, name: nm, ...buildSpec() };
      if (!Array.isArray(this.plugin.settings.savedTaskFilters)) this.plugin.settings.savedTaskFilters = [];
      this.plugin.settings.savedTaskFilters.push(entry);
      await this.plugin.saveSettings();
      this.taskListFilter = `filter:${id}`;
      this.taskActiveSavedFilterId = id;
      dlg.close();
      new Notice(`Saved filter "${nm}"`);
      this.render({ preserveScroll: true });
    };
    saveB.addEventListener("click", commitFilter);
    nameInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitFilter();
      }
    });
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
    dlg.addEventListener("close", () => dlg.remove());
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
    setTimeout(() => nameInp.focus(), 30);
  }

  async openTaskFeedMigrationDialog(data) {
    const planPath = "3-resources/Integrations/Synced/Imported-Tasks.md";
    const planFile = this.app.vault.getAbstractFileByPath(planPath);
    if (!planFile) {
      new Notice("Imported-Tasks.md not found in vault.");
      return;
    }
    const rawMd = await this.app.vault.read(planFile);
    const preview = CORE.parseTaskFeedMigrationPreview(rawMd, data?.openTasks || []);
    const listEntries = Object.entries(preview.lists || {});
    const nativeDir = this._getNativeTasksDir();
    const todayStr = window.moment().format("YYYY-MM-DD");

    const existing = document.querySelector("dialog.at-migrate-dialog");
    if (existing) existing.remove();
    const dlg = document.body.createEl("dialog", { cls: "at-native-task-dialog at-migrate-dialog" });
    const presetAccent = ACCENT_PRESETS[this.plugin.settings.accentPreset] || ACCENT_PRESETS.copper;
    dlg.style.setProperty("--at-accent", presetAccent.accent);
    dlg.style.setProperty("--at-accent-soft", presetAccent.soft);

    const head = dlg.createDiv({ cls: "at-dlg-head" });
    const titles = head.createDiv({ cls: "at-dlg-titles" });
    titles.createDiv({ cls: "at-modal-eyebrow", text: "SAFE DRY-RUN PREVIEW" });
    titles.createEl("h3", { cls: "at-dlg-title", text: "Migrate imported tasks to Markdown" });
    const closeX = head.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button", "aria-label": "Close" } });
    mountAtIcon(closeX, "close", { size: 13 });
    closeX.addEventListener("click", () => dlg.close());

    const body = dlg.createDiv({ cls: "at-dlg-body" });
    const statsRow = body.createDiv({ cls: "at-mig-stats" });
    const addStat = (val, lbl, accent = false) => {
      const box = statsRow.createDiv({ cls: `at-mig-stat${accent ? " is-accent" : ""}` });
      box.createSpan({ cls: "at-mig-stat-val", text: String(val) });
      box.createSpan({ cls: "at-mig-stat-lbl", text: lbl });
    };
    addStat(preview.uniqueMigrated, "Unique tasks", true);
    addStat(listEntries.length, "Native lists");
    addStat(preview.duplicatesDropped, "Duplicates removed");
    if (preview.alreadyPresentSkipped > 0) {
      addStat(preview.alreadyPresentSkipped, "Already migrated");
    }

    const listBox = body.createDiv({ cls: "at-mig-list-preview" });
    for (const [listName, info] of listEntries) {
      const row = listBox.createDiv({ cls: "at-mig-list-item" });
      const rHead = row.createDiv({ cls: "at-mig-list-head" });
      const leftH = rHead.createDiv({ cls: "at-proj-left" });
      const dot = leftH.createSpan({ cls: "at-proj-dot" });
      dot.style.background = CORE.projectColor(listName);
      leftH.createSpan({ cls: "at-mig-list-name", text: listName });
      leftH.createSpan({ cls: "at-mig-list-path", text: `${nativeDir}/${info.fileName}` });
      rHead.createSpan({ cls: "at-taskfeed-count", text: String(info.tasks.length) });
      const sample = info.tasks.slice(0, 3).map((t) => t.text).join(" · ");
      if (sample) row.createDiv({ cls: "at-mig-list-sample", text: sample });
    }

    const safetyNote = body.createDiv({ cls: "at-mig-safety-note" });
    mountAtIcon(safetyNote, "shield", { size: 13.5, accent: true });
    safetyNote.createSpan({
      text: `Backup saved to 4-archives/Imported-Tasks-migrated-${todayStr}.md · Zero files deleted · Nextcloud Calendar stays active for events & phone alerts.`,
    });

    const foot = dlg.createDiv({ cls: "at-dlg-foot" });
    const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => dlg.close());
    const applyB = foot.createEl("button", {
      cls: "mod-cta",
      text: "Migrate to Native Markdown",
      attr: { type: "button", "data-action": "confirm-migrate-taskfeed" },
    });
    if (preview.uniqueMigrated === 0 && listEntries.length === 0) {
      applyB.disabled = true;
    }

    let running = false;
    applyB.addEventListener("click", async () => {
      if (running) return;
      running = true;
      applyB.disabled = true;
      try {
        await this.app.vault.adapter.mkdir(nativeDir).catch(() => {});
        await this.app.vault.adapter.mkdir("4-archives").catch(() => {});
        const touched = [];

        for (const [listName, info] of listEntries) {
          const targetPath = `${nativeDir}/${info.fileName}`;
          this.plugin.recordSelfWrite(targetPath);
          this._dirtyPaths.add(targetPath);
          const existingFile = this.app.vault.getAbstractFileByPath(targetPath);
          if (!existingFile) {
            await this.app.vault.create(targetPath, info.markdown);
          } else {
            await this.app.vault.process(existingFile, (curData) => {
              let out = String(curData || "").trimEnd();
              const lowerCur = out.toLowerCase();
              for (const t of info.tasks) {
                if (lowerCur.includes(t.text.toLowerCase())) continue;
                const line = CORE.buildNativeTaskLine(t);
                if (!line) continue;
                const block = [line, ...(t.subtasks || []).map((st) => `  - [${st.done ? "x" : " "}] ${st.text}`)].join("\n");
                out = `${out}\n${block}`;
              }
              return out + "\n";
            });
          }
          touched.push(targetPath);
        }

        // Archive original Imported-Tasks.md safely (non-clobbering)
        let backupPath = `4-archives/Imported-Tasks-migrated-${todayStr}.md`;
        if (this.app.vault.getAbstractFileByPath(backupPath)) {
          const ts = window.moment ? window.moment().format("HHmmss") : String(Date.now()).slice(-6);
          backupPath = `4-archives/Imported-Tasks-migrated-${todayStr}-${ts}.md`;
        }
        this.plugin.recordSelfWrite(backupPath);
        await this.app.vault.create(backupPath, rawMd);

        // Replace Imported-Tasks.md with archived stub so migrated tasks don't double-render
        this.plugin.recordSelfWrite(planPath);
        this._dirtyPaths.add(planPath);
        const archivedStub = [
          "---",
          "cssclasses:",
          "  - atelier-note",
          `migrated_at: "${todayStr}"`,
          'status: "Migrated to Native Markdown"',
          `backup: "${backupPath}"`,
          "---",
          "",
          `*Migrated ${preview.uniqueMigrated} unique tasks across ${listEntries.length} native Markdown lists under \`${nativeDir}/\` on ${todayStr}.*`,
          `*Full pre-migration snapshot archived at [[${backupPath}]].*`,
          "",
        ].join("\n");
        await this.app.vault.modify(planFile, archivedStub);
        touched.push(planPath);

        delete this.plugin.settings.enableTaskFeed;
        this.plugin.settings.enableNextcloudCalendar = true;
        await this.plugin.saveSettings();
        this.invalidateCache(true, "", true);
        dlg.close();
        new Notice(
          `Migrated ${preview.uniqueMigrated} tasks across ${listEntries.length} native Markdown lists (${preview.duplicatesDropped} duplicates cleaned).`
        );
        await this.plugin.dispatchMutation({ paths: touched, force: true, originView: this });
      } catch (err) {
        new Notice(`Migration failed: ${err?.message || err}`);
        running = false;
        applyB.disabled = false;
      }
    });

    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
    dlg.addEventListener("close", () => dlg.remove());
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  }

  /* --------------------------------------------------------------------------
     SECTION 4 — TASK POWER ACTIONS (PIN, ATTACHMENTS, COPY, DUPLICATE & MOVE)
     -------------------------------------------------------------------------- */
  async togglePinTask(task, forcePin) {
    if (!task) return;
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile) return;
    const nextPinned = typeof forcePin === "boolean" ? forcePin : !task.pinned;
    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const prevContent = await this.app.vault.read(srcFile);

    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    let changed = false;
    await this.app.vault.process(srcFile, (raw) => {
      const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
      const idxs = this.findShadowMirrorLines(lines, task);
      if (idxs.length === 0) {
        const single = this.resolveTaskLineIndex(lines, task);
        if (single >= 0) idxs.push(single);
      }
      if (idxs.length === 0) return raw;
      for (const idx of idxs) {
        if (idx >= 0 && idx < lines.length) {
          const nextLine = CORE.updateTaskLine(lines[idx], { pinned: nextPinned, updated: todayIso });
          if (nextLine !== lines[idx]) {
            lines[idx] = nextLine;
            changed = true;
          }
        }
      }
      return lines.join("\n");
    });
    if (!changed) {
      this.render({ preserveScroll: true });
      return;
    }
    this.invalidateCache(true, srcFile.path);
    this.plugin.playSound?.("click");
    this.showUndoToast(
      nextPinned ? `Pinned · ${task.text.slice(0, 26)}` : `Unpinned · ${task.text.slice(0, 26)}`,
      async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this._dirtyPaths.add(srcFile.path);
        await this.app.vault.modify(srcFile, prevContent);
        this.invalidateCache(true, srcFile.path);
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      }
    );
    await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
  }

  _resolveTaskAttachment(rawTarget = "") {
    const clean = String(rawTarget || "")
      .split("|")[0]
      .split("#")[0]
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .trim();
    if (!clean) return null;
    const candidates = [
      clean,
      `3-resources/Media/Tasks/${clean}`,
      `3-resources/Media/${clean}`,
      `Media/Tasks/${clean}`,
      `Media/${clean}`,
      `assets/images/${clean}`,
    ];
    let file = null;
    for (const c of candidates) {
      const f = this.app.vault.getAbstractFileByPath(c);
      if (f && typeof f.extension === "string") {
        file = f;
        break;
      }
    }
    if (!file && typeof this.app.metadataCache?.getFirstLinkpathDest === "function") {
      const dest = this.app.metadataCache.getFirstLinkpathDest(clean, "");
      if (dest && typeof dest.extension === "string") file = dest;
    }
    if (!file && typeof this.app.vault.getFiles === "function") {
      const lowBase = clean.split("/").pop().toLowerCase();
      file = this.app.vault.getFiles().find((f) => String(f.name || "").toLowerCase() === lowBase) || null;
    }
    const resolvedPath = file ? file.path : clean;
    const name = file ? file.name : clean.split("/").pop() || clean;
    const ext = file ? String(file.extension || "").toLowerCase() : (name.includes(".") ? name.split(".").pop().toLowerCase() : "");
    const kind =
      typeof CORE.classifyTaskAttachmentKind === "function"
        ? CORE.classifyTaskAttachmentKind(resolvedPath)
        : /^(png|jpe?g|webp|gif|avif|svg|bmp)$/i.test(ext)
        ? "image"
        : /^(mp4|mov|webm|m4v)$/i.test(ext)
        ? "video"
        : /^(mp3|wav|m4a|ogg|flac)$/i.test(ext)
        ? "audio"
        : ext === "pdf"
        ? "pdf"
        : "file";
    let src = "";
    if (file && typeof this.app.vault.getResourcePath === "function") {
      try {
        src = this.app.vault.getResourcePath(file);
      } catch (_) {}
    } else if (typeof this.app.vault.adapter?.getResourcePath === "function") {
      try {
        src = this.app.vault.adapter.getResourcePath(resolvedPath);
      } catch (_) {}
    }
    return {
      rawTarget: clean,
      path: resolvedPath,
      name,
      ext,
      kind,
      src,
      file,
    };
  }

  async _ensureVaultFolder(folderPath = "") {
    const parts = String(folderPath || "").replace(/\\/g, "/").split("/").filter(Boolean);
    let cur = "";
    for (const part of parts) {
      cur = cur ? `${cur}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(cur) && typeof this.app.vault.createFolder === "function") {
        await this.app.vault.createFolder(cur).catch(() => {});
      }
      if (typeof this.app.vault.adapter?.mkdir === "function") {
        await this.app.vault.adapter.mkdir(cur).catch(() => {});
      }
    }
  }

  async attachPathToTask(task, vaultPath = "", state = null, onAfterAttach = null, opts = {}) {
    if (!task || !vaultPath) return false;
    const normTaskPath = task.path ? String(task.path).replace(/\\/g, "/") : "";
    const srcFile = task.file || (normTaskPath ? this.app.vault.getAbstractFileByPath(normTaskPath) : null);
    if (!srcFile || typeof CORE.appendTaskAttachmentInMarkdown !== "function") return false;
    const cleanPath = String(vaultPath || "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
    if (!cleanPath) return false;

    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const prevContent = await this.app.vault.read(srcFile);
    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);

    let updated = false;
    await this.app.vault.process(srcFile, (raw) => {
      const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
      const idx = this.resolveTaskLineIndex(lines, task);
      if (idx < 0) return raw;
      lines[idx] = CORE.updateTaskLine(lines[idx], { updated: todayIso });
      const withStamp = lines.join("\n");
      const nextMd = CORE.appendTaskAttachmentInMarkdown(withStamp, idx, cleanPath);
      updated = nextMd !== raw;
      return nextMd;
    });

    if (state && Array.isArray(state.attachments)) {
      if (!state.attachments.some((a) => String(a.target || a).toLowerCase() === cleanPath.toLowerCase())) {
        const name = cleanPath.split("/").pop() || cleanPath;
        const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
        state.attachments.push({
          raw: `![[${cleanPath}]]`,
          target: cleanPath,
          name,
          ext,
          kind: typeof CORE.classifyTaskAttachmentKind === "function" ? CORE.classifyTaskAttachmentKind(cleanPath) : "file",
        });
      }
      if (typeof onAfterAttach === "function") onAfterAttach();
    }

    if (updated) {
      this.invalidateCache(true, srcFile.path);
      if (!opts?.skipDispatch) {
        this.plugin.playSound?.("create");
        const base = cleanPath.split("/").pop() || cleanPath;
        this.showUndoToast(`Attached · ${base}`, async () => {
          this.plugin.recordSelfWrite(srcFile.path);
          this._dirtyPaths.add(srcFile.path);
          await this.app.vault.modify(srcFile, prevContent);
          if (state && Array.isArray(state.attachments)) {
            state.attachments = state.attachments.filter((a) => String(a.target || a).toLowerCase() !== cleanPath.toLowerCase());
          }
          this.invalidateCache(true, srcFile.path);
          await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
        });
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      }
    }
    return updated;
  }

  async attachMediaFilesToTask(task, files = [], state = null, onAfterAttach = null) {
    if (!task || !Array.isArray(files) || files.length === 0) return [];
    const targetDir = "3-resources/Media/Tasks";
    await this._ensureVaultFolder(targetDir);

    const mimeExts = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/svg+xml": "svg",
      "application/pdf": "pdf",
      "text/plain": "txt",
      "text/markdown": "md",
      "text/csv": "csv",
      "application/json": "json",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "audio/mpeg": "mp3",
      "audio/wav": "wav",
    };

    const savedPaths = [];
    let failed = 0;
    for (const fObj of files) {
      if (!fObj) continue;
      const origName = String(fObj.name || "attachment").trim();
      const dotIdx = origName.lastIndexOf(".");
      let ext = dotIdx > 0 ? origName.slice(dotIdx + 1).replace(/[^a-z0-9]+/gi, "").toLowerCase() : "";
      if (!ext && fObj.type) {
        ext = mimeExts[String(fObj.type).toLowerCase()] || "";
      }
      const rawBase =
        (dotIdx > 0 ? origName.slice(0, dotIdx) : origName)
          .replace(/[\\/:*?"<>|]+/g, "-")
          .replace(/\s+/g, " ")
          .replace(/[. ]+$/g, "")
          .trim() || "task-attachment";
      const suffixExt = ext ? `.${ext}` : "";
      let destPath = `${targetDir}/${rawBase}${suffixExt}`;
      let suffix = 2;
      while (
        this.app.vault.getAbstractFileByPath(destPath) ||
        (await this.app.vault.adapter.exists(destPath).catch(() => false))
      ) {
        destPath = `${targetDir}/${rawBase}-${suffix}${suffixExt}`;
        suffix += 1;
      }
      try {
        const buf =
          typeof fObj.arrayBuffer === "function"
            ? await fObj.arrayBuffer()
            : await new Response(fObj).arrayBuffer();
        this.plugin.recordSelfWrite(destPath);
        let wrote = false;
        if (typeof this.app.vault.createBinary === "function") {
          try {
            await this.app.vault.createBinary(destPath, buf);
            wrote = true;
          } catch (_) {}
        }
        if (!wrote && typeof this.app.vault.adapter?.writeBinary === "function") {
          await this.app.vault.adapter.writeBinary(destPath, buf);
          wrote = true;
        }
        if (wrote) savedPaths.push(destPath);
        else failed += 1;
      } catch (_) {
        failed += 1;
      }
    }

    for (let i = 0; i < savedPaths.length; i++) {
      await this.attachPathToTask(task, savedPaths[i], state, onAfterAttach, {
        skipDispatch: i < savedPaths.length - 1,
      });
    }
    if (savedPaths.length === 0 && failed > 0) {
      new Notice("Could not attach file to task.");
    }
    return savedPaths;
  }

  async removeTaskAttachment(task, attachmentPath, state = null, onAfterRemove = null) {
    if (!task || !attachmentPath) return false;
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile || typeof CORE.removeTaskAttachmentInMarkdown !== "function") return false;
    const cleanPath = String(attachmentPath || "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const prevContent = await this.app.vault.read(srcFile);

    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    let changed = false;
    await this.app.vault.process(srcFile, (raw) => {
      const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
      const idx = this.resolveTaskLineIndex(lines, task);
      if (idx < 0) return raw;
      lines[idx] = CORE.updateTaskLine(lines[idx], { updated: todayIso });
      const nextMd = CORE.removeTaskAttachmentInMarkdown(lines.join("\n"), idx, cleanPath);
      changed = nextMd !== raw;
      return nextMd;
    });

    if (state && Array.isArray(state.attachments)) {
      state.attachments = state.attachments.filter((a) => String(a.target || a).toLowerCase() !== cleanPath.toLowerCase());
      if (typeof onAfterRemove === "function") onAfterRemove();
    }
    if (changed) {
      this.invalidateCache(true, srcFile.path);
      this.plugin.playSound?.("click");
      const base = cleanPath.split("/").pop() || cleanPath;
      this.showUndoToast(`Removed attachment · ${base}`, async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this._dirtyPaths.add(srcFile.path);
        await this.app.vault.modify(srcFile, prevContent);
        this.invalidateCache(true, srcFile.path);
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      });
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
    }
    return changed;
  }

  async copyTaskToClipboard(task, state = null) {
    if (!task) return "";
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    let formatted = "";
    if (srcFile) {
      try {
        const raw = await this.app.vault.read(srcFile);
        const lines = raw.replace(/\r\n/g, "\n").split("\n");
        const idx = this.resolveTaskLineIndex(lines, task);
        if (idx >= 0) {
          const blk = CORE.extractTaskBlock(lines, idx);
          if (blk.blockLines.length > 0) {
            formatted =
              typeof CORE.formatTaskBlockForClipboard === "function"
                ? CORE.formatTaskBlockForClipboard(blk.blockLines)
                : blk.blockLines.join("\n");
          }
        }
      } catch (_) {}
    }
    if (!formatted) {
      const fallbackLine =
        typeof CORE.buildNativeTaskLine === "function"
          ? CORE.buildNativeTaskLine({
              text: state?.text || task.text,
              list: state?.listName || task.listName,
              due: state?.due || task.due,
              deadline: state?.deadline || task.deadline,
              priority: state?.priority || task.priority,
              repeat: state?.repeat || task.recurrence?.token || "",
              tags: task.tags || [],
            })
          : `- [ ] ${task.text}`;
      const extraLines = [fallbackLine];
      const nTxt = String(state?.note || "").trim();
      if (nTxt) {
        for (const l of nTxt.split("\n")) extraLines.push(`  > ${l}`);
      }
      for (const sub of task.subtasks || []) {
        extraLines.push(`  - [${sub.done ? "x" : " "}] ${sub.text}`);
      }
      formatted = extraLines.join("\n");
    }

    let copied = false;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(formatted);
        copied = true;
      }
    } catch (_) {}
    if (!copied) {
      try {
        const ta = document.createElement("textarea");
        ta.value = formatted;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        copied = true;
      } catch (_) {}
    }
    this._lastCopiedTaskMarkdown = formatted;
    this.plugin.playSound?.("click");
    new Notice(copied ? `Copied task · ${task.text.slice(0, 28)}` : "Prepared task text");
    return formatted;
  }

  async duplicateTask(task) {
    if (!task) return false;
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile || typeof CORE.duplicateTaskBlockInMarkdown !== "function") return false;
    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const prevContent = await this.app.vault.read(srcFile);

    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    let inserted = false;
    await this.app.vault.process(srcFile, (raw) => {
      const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
      const idx = this.resolveTaskLineIndex(lines, task);
      if (idx < 0) return raw;
      const res = CORE.duplicateTaskBlockInMarkdown(raw, idx, todayIso);
      inserted = res.insertedLineIdx >= 0 && res.markdown !== raw;
      return res.markdown;
    });
    if (!inserted) return false;

    this.invalidateCache(true, srcFile.path);
    this.plugin.playSound?.("create");
    this.showUndoToast(`Duplicated · ${task.text.slice(0, 26)}`, async () => {
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      await this.app.vault.modify(srcFile, prevContent);
      this.invalidateCache(true, srcFile.path);
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
    return true;
  }

  async moveTaskToDestination(task, targetSpec = "", targetSection = "") {
    if (!task || !targetSpec) return false;
    const spec = String(targetSpec || "").trim();
    const cleanSec = String(targetSection || "").trim();
    if (spec.startsWith("proj:")) {
      const projPath = spec.slice(5).trim();
      if (!projPath || projPath === task.path) return false;
      const label = projPath.split("/").pop().replace(/\.md$/i, "");
      await this.moveTaskToVaultFile(task, projPath, label);
      return true;
    }
    if (spec.startsWith("list:")) {
      const targetList = spec.slice(5).trim();
      if (!targetList) return false;
      const sameList =
        (task.isNativeTask || task.isTaskFeed) &&
        String(task.listName || "").toLowerCase() === targetList.toLowerCase();
      if (sameList) {
        if (cleanSec.toLowerCase() !== String(task.section || "").trim().toLowerCase()) {
          await this.moveTaskToSection(task, cleanSec);
          return true;
        }
        return false;
      }
      if (!cleanSec) {
        await this.moveTaskToList(task, targetList);
        return true;
      }
      // Atomic move across lists directly into the chosen ### Section (preserving notes, attachments & subtasks)
      const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
      if (!srcFile) return false;
      const { file: dstFile, path: dstPath } = await this.ensureNativeTaskListFile(targetList);
      if (dstPath === srcFile.path) {
        await this.moveTaskToSection(task, cleanSec);
        return true;
      }
      const srcPrev = await this.app.vault.read(srcFile);
      const dstPrev = await this.app.vault.read(dstFile);
      let extractedBlock = [];
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      await this.app.vault.process(srcFile, (raw) => {
        const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
        const mirrorIdxs = this.findShadowMirrorLines(lines, task);
        if (mirrorIdxs.length === 0) {
          const single = this.resolveTaskLineIndex(lines, task);
          if (single >= 0) mirrorIdxs.push(single);
        }
        if (mirrorIdxs.length === 0) return raw;
        const primaryBlk = CORE.extractTaskBlock(lines, mirrorIdxs[0]);
        extractedBlock = primaryBlk.blockLines.map((l, idx) =>
          idx === 0 ? CORE.stripSubtaskSyncNoise(l).replace(/^\s*/, "") : CORE.stripSubtaskSyncNoise(l)
        );
        const ranges = mirrorIdxs
          .map((idx) => CORE.extractTaskBlock(lines, idx))
          .filter((b) => b.start >= 0)
          .sort((a, b) => b.start - a.start);
        for (const r of ranges) lines.splice(r.start, r.blockLines.length);
        return lines.join("\n");
      });
      if (extractedBlock.length === 0) return false;
      extractedBlock[0] = CORE.rewriteTaskList(extractedBlock[0], targetList);
      this.plugin.recordSelfWrite(dstPath);
      this._dirtyPaths.add(dstPath);
      await this.app.vault.process(dstFile, (raw) =>
        CORE.insertTaskIntoNativeMarkdown(raw, extractedBlock.join("\n"), cleanSec)
      );
      this.invalidateCache(true, srcFile.path);
      this.invalidateCache(true, dstPath);
      this.plugin.playSound?.("click");
      this.showUndoToast(`Moved to ${targetList} / ${cleanSec}`, async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this.plugin.recordSelfWrite(dstPath);
        this._dirtyPaths.add(srcFile.path);
        this._dirtyPaths.add(dstPath);
        await this.app.vault.modify(srcFile, srcPrev);
        await this.app.vault.modify(dstFile, dstPrev);
        this.invalidateCache(true, srcFile.path);
        this.invalidateCache(true, dstPath);
        await this.plugin.dispatchMutation({ paths: [srcFile.path, dstPath], originView: this });
      });
      await this.plugin.dispatchMutation({ paths: [srcFile.path, dstPath], originView: this });
      return true;
    }
    return false;
  }
  }
  for (const k of Object.getOwnPropertyNames(_StudioDayPlanningMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioDayPlanningMethods.prototype[k];
  }
})();
