/**
 * ============================================================================
 * THE ATELIER — Focus Timer, Reminders, Vault Mutations & Note Cover Engine
 * File: src/js/15e-plugin-focus-tasks-vault.js
 * ============================================================================
 *
 * Responsibility:
 *   Attaches Focus Timer, reminder notifications, vault note/book/quote mutation
 *   helpers, legacy vault note upgrading, and the Notion-style Cover Engine onto
 *   `AtelierHomePlugin.prototype` via `Object.assign`:
 *     - Focus Timer engine, floating minimized focus bar & session minute logging
 *     - Calendar / task reminder polling, overlay presentation, snooze & audio chimes
 *     - Starter vault scaffolding, daily note creation/hydration, pin toggles,
 *       book reading-state / quote / highlight / action-item mutations,
 *       book companion bar & legacy vault note upgrade banner
 *     - Note cover resolution, vault uploads, cover picker modal & cover banner
 *       rendering (`_renderNoteCoverBannerCore`)
 *
 * Section Map:
 *   1. Focus Timer Engine, Floating Focus Bar & Session Logging
 *   2. Calendar & Task Reminders Overlay & Audio Chimes
 *   3. Vault Scaffolding, Daily Notes, Book/Quote Mutations & Legacy Note Upgrader
 *   4. Notion-Style Note Cover Engine, Vault Uploads & Cover Picker Modal
 *
 * Public & Key Methods:
 *   formatFocusText, updateTimerDom, syncMinimizedFocusBar, openFocusOverlay,
 *   setFocusDuration, extendFocusMinutes, startFocusOnTask, toggleFocusTimer,
 *   resetFocusTimer, logCompletedFocus, presentCalendarReminder,
 *   snoozeCalendarReminder, checkTaskReminders, playSound, playFocusChime,
 *   scaffoldStarterVault, ensureDailyNote, openTodayNote, togglePinContent,
 *   togglePinBook, updateBookReadingState, addQuoteToBook, removeQuoteFromBook,
 *   createActionItemFromHighlight, toggleBookActionItem, createTaskFromQuote,
 *   createScriptIdeaFromQuote, renderLegacyUpgradeBanner,
 *   renderBookNoteCompanionBar, resolveCoverSource, uploadCoverFileToVault,
 *   setNoteCover, openCoverPickerModal, _renderNoteCoverBannerCore
 *
 * Dependencies:
 *   - `AtelierHomePlugin` base class (`15-plugin.js`) & `15b-living-notes.js`
 *     (`renderNoteCoverBanner` stub in `15-plugin.js` preserves `15b`'s Optical
 *     Cover Studio wrapper and delegates base rendering to `_renderNoteCoverBannerCore`)
 *   - `CORE`, `02c-tasks-native-core.js`, `02k-habits-core.js`, `02t-optical-covers-core.js`,
 *     `03i-timer-studio-modal.js`
 * ============================================================================
 */

if (typeof AtelierHomePlugin !== "undefined" && AtelierHomePlugin.prototype)
Object.assign(AtelierHomePlugin.prototype, {
  // ==========================================================================
  // 1. FOCUS TIMER ENGINE, FLOATING FOCUS BAR & SESSION LOGGING
  // ==========================================================================

  formatFocusText() {
    const m = String(Math.floor(this.focusSecondsLeft / 60)).padStart(2, "0");
    const s = String(this.focusSecondsLeft % 60).padStart(2, "0");
    const suffix = this.focusLabel ? ` · ${this.focusLabel.slice(0, 18)}` : " Focus";
    return `${m}:${s}${suffix}`;
  },

  updateTimerDom() {
    const txt = this.formatFocusText();
    const tip = this.focusLabel ? `Focus: ${this.focusLabel} (Right-click to reset)` : "Focus Timer (f) · Right-click to reset";
    if (typeof document !== "undefined") {
      const overlayOpen = Boolean(this._focusOverlay && this._focusOverlay.overlayEl && this._focusOverlay.overlayEl.isConnected);
      const ambientActive = Boolean(this.focusRunning && !overlayOpen);
      const totalSecs = this.focusTotalSeconds || (this.focusTotalMinutes || this.settings.focusMinutes || 25) * 60;
      const minimizedSession = Boolean(
        (this.focusRunning || this.focusSecondsLeft < totalSecs || Boolean(this.focusLabel)) && !overlayOpen
      );
      document.body?.classList.toggle("at-focus-running", ambientActive);
      document.body?.classList.toggle("at-focus-minimized", minimizedSession);
      const icoName = "timer";
      for (const el of Array.from(document.querySelectorAll(".at-live-timer"))) {
        const innerTxt = el.querySelector(".at-live-timer-text");
        if (innerTxt) {
          let icoWrap = el.querySelector(".at-live-timer-ico");
          if (!icoWrap && typeof mountAtIcon === "function") {
            icoWrap = document.createElement("span");
            icoWrap.className = "at-live-timer-ico";
            icoWrap.style.display = "inline-flex";
            icoWrap.style.alignItems = "center";
            el.insertBefore(icoWrap, innerTxt);
          }
          if (icoWrap && icoWrap.dataset.ico !== icoName && typeof mountAtIcon === "function") {
            icoWrap.textContent = "";
            mountAtIcon(icoWrap, icoName, { size: 13.5, accent: true });
            icoWrap.dataset.ico = icoName;
          }
          innerTxt.textContent = txt;
        } else if (typeof setAtButtonContent === "function") {
          setAtButtonContent(el, icoName, txt, { size: 13.5, accent: true });
        } else {
          el.textContent = txt;
        }
        el.classList.toggle("running", this.focusRunning);
        el.setAttribute("title", tip);
      }
      for (const btn of Array.from(document.querySelectorAll(".at-micro-focus-toggle"))) {
        btn.classList.toggle("is-running", this.focusRunning);
        btn.setAttribute("aria-pressed", this.focusRunning ? "true" : "false");
        const lbl = btn.querySelector(".at-mft-lbl");
        if (lbl) lbl.textContent = this.focusRunning ? "Pause" : "Start";
        else btn.textContent = this.focusRunning ? "Pause" : "Start";
      }
      for (const row of Array.from(document.querySelectorAll(".at-focus-item[data-task-title]"))) {
        const match = Boolean(this.focusRunning && this.focusLabel && row.getAttribute("data-task-title") === this.focusLabel);
        row.classList.toggle("is-focusing", match);
      }
      this.syncMinimizedFocusBar(minimizedSession);
    }
    if (this._focusOverlay) this._focusOverlay.sync();
  },

  syncMinimizedFocusBar(shouldShow) {
    if (typeof document === "undefined" || !document.body) return;
    let bar = document.body.querySelector(".at-focus-mini-bar");
    if (!shouldShow) {
      if (this._focusMiniBarAbortCtrl) {
        try { this._focusMiniBarAbortCtrl.abort(); } catch (_) {}
        this._focusMiniBarAbortCtrl = null;
      }
      if (bar) bar.remove();
      return;
    }
    const preset = this.getActivePaletteTokens();
    const m = String(Math.floor(this.focusSecondsLeft / 60)).padStart(2, "0");
    const s = String(this.focusSecondsLeft % 60).padStart(2, "0");
    if (!bar) {
      if (this._focusMiniBarAbortCtrl) {
        try { this._focusMiniBarAbortCtrl.abort(); } catch (_) {}
      }
      this._focusMiniBarAbortCtrl = typeof AbortController === "function" ? new AbortController() : null;
      const barEvtOpts = this._focusMiniBarAbortCtrl ? { signal: this._focusMiniBarAbortCtrl.signal } : undefined;
      bar = document.body.createDiv({ cls: "at-focus-mini-bar", attr: { role: "status", "aria-live": "polite" } });
      bar.style.setProperty("--at-accent", preset.accent);
      bar.style.setProperty("--at-accent-soft", preset.soft);

      const lead = bar.createDiv({ cls: "at-fm-lead" });
      lead.createSpan({ cls: "at-fm-dot" });
      lead.createSpan({ cls: "at-fm-kicker" });
      lead.createSpan({ cls: "at-fm-time" });
      lead.createSpan({ cls: "at-fm-sep", text: "·" });
      lead.createSpan({ cls: "at-fm-task" });
      lead.addEventListener("click", () => this.openFocusOverlay(), barEvtOpts);

      const acts = bar.createDiv({ cls: "at-fm-actions" });
      const pauseB = acts.createEl("button", { cls: "at-fm-btn at-fm-toggle", attr: { type: "button", title: "Pause / Resume Focus" } });
      pauseB.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleFocusTimer();
      }, barEvtOpts);

      const doneB = acts.createEl("button", {
        cls: "at-fm-btn at-fm-done",
        attr: { type: "button", title: "Complete focused task & end session" },
      });
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(doneB, "check", "Done", { size: 12, accent: true });
      } else {
        doneB.setText("Done");
      }
      doneB.addEventListener("click", async (e) => {
        e.stopPropagation();
        const t = this.focusTask;
        const v = this.focusView;
        this.resetFocusTimer(true);
        if (t && v && typeof v.toggleTask === "function") {
          await v.toggleTask(t);
        } else if (t && t.file && Number.isInteger(t.line) && t.line >= 0) {
          const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
          this.recordSelfWrite(t.file.path);
          await this.app.vault.process(t.file, (content) => {
            const ls = content.split("\n");
            if (t.line < ls.length && /^\s*[-*]\s*\[ \]\s+/.test(ls[t.line])) {
              ls[t.line] = CORE.toggleTaskLine(ls[t.line], today);
            }
            return ls.join("\n");
          });
          await this.dispatchMutation({ paths: [t.file.path] });
          new Notice(`Completed: ${(t.text || "Task").slice(0, 36)}`);
        }
      }, barEvtOpts);

      const expB = acts.createEl("button", {
        cls: "at-fm-btn accent",
        attr: { type: "button", title: "Return to full Zen Focus stage" },
      });
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(expB, "expand", "Expand", { iconPos: "right", size: 12 });
      } else {
        expB.setText("Expand");
      }
      expB.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openFocusOverlay();
      }, barEvtOpts);

      const endB = acts.createEl("button", {
        cls: "at-fm-btn ghost",
        attr: { type: "button", title: "End focus session", "aria-label": "End focus session" },
      });
      if (typeof mountAtIcon === "function") {
        mountAtIcon(endB, "close", { size: 12 });
      } else {
        endB.setText("End");
      }
      endB.addEventListener("click", (e) => {
        e.stopPropagation();
        this.resetFocusTimer();
      }, barEvtOpts);
    }

    bar.classList.toggle("is-paused", !this.focusRunning);
    bar.style.setProperty("--at-accent", preset.accent);
    bar.style.setProperty("--at-accent-soft", preset.soft);
    const kickerEl = bar.querySelector(".at-fm-kicker");
    const timeEl = bar.querySelector(".at-fm-time");
    const taskEl = bar.querySelector(".at-fm-task");
    const toggleEl = bar.querySelector(".at-fm-toggle");
    const doneEl = bar.querySelector(".at-fm-done");
    if (kickerEl) kickerEl.textContent = this.focusRunning ? "IN FOCUS" : "PAUSED";
    if (timeEl) timeEl.textContent = `${m}:${s}`;
    if (taskEl) taskEl.textContent = this.focusLabel || "Single-Task Focus";
    if (toggleEl) {
      const nextState = this.focusRunning ? "running" : "paused";
      if (toggleEl.dataset.state !== nextState) {
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(toggleEl, this.focusRunning ? "pause" : "timer", this.focusRunning ? "Pause" : "Resume", {
            size: this.focusRunning ? 11.5 : 13,
            accent: !this.focusRunning,
          });
        } else {
          toggleEl.textContent = this.focusRunning ? "Pause" : "Resume";
        }
        toggleEl.dataset.state = nextState;
      }
    }
    const canCompleteTask = Boolean(
      this.focusTask &&
        (typeof this.focusView?.toggleTask === "function" ||
          (this.focusTask.file && Number.isInteger(this.focusTask.line) && this.focusTask.line >= 0))
    );
    if (doneEl) doneEl.style.display = canCompleteTask ? "" : "none";
  },

  openFocusOverlay() {
    if (!this._focusOverlay) this._focusOverlay = new AtelierFocusOverlay(this);
    this._focusOverlay.open();
  },

  setFocusDuration(mins) {
    const clean = Math.max(1, Math.min(180, Math.round(Number(mins) || 25)));
    this.focusTotalMinutes = clean;
    this.focusTotalSeconds = clean * 60;
    this.settings.focusMinutes = clean;
    this.focusSecondsLeft = clean * 60;
    if (this.focusRunning) this.focusEndsAt = Date.now() + this.focusSecondsLeft * 1000;
    this.saveSettings();
    this.updateTimerDom();
  },

  extendFocusMinutes(delta = 5) {
    const addSec = Math.max(60, Math.round(Number(delta) || 5) * 60);
    this.focusTotalMinutes = (this.focusTotalMinutes || this.settings.focusMinutes || 25) + Math.round(delta);
    this.focusTotalSeconds = (this.focusTotalSeconds || (this.settings.focusMinutes || 25) * 60) + addSec;
    this.focusSecondsLeft += addSec;
    if (this.focusRunning) this.focusEndsAt = Date.now() + this.focusSecondsLeft * 1000;
    this.updateTimerDom();
  },

  emitFocusBridgeEvent(action, extra = {}) {
    try {
      if (typeof window === "undefined" || typeof window.dispatchEvent !== "function" || typeof CustomEvent === "undefined") {
        return;
      }
      window.dispatchEvent(
        new CustomEvent("atelier:focus-state", {
          detail: {
            action,
            minutes: extra.minutes ?? this.focusTotalMinutes ?? this.settings?.focusMinutes ?? 25,
            secondsLeft: extra.secondsLeft ?? this.focusSecondsLeft ?? 0,
            label: extra.label ?? this.focusLabel ?? "",
          },
        })
      );
    } catch (_) {}
  },

  async startFocusOnTask(title, taskObj = null, originView = null, opts = {}) {
    const reqMins = Number(opts?.durationMinutes);
    const mins =
      Number.isFinite(reqMins) && reqMins >= 1 && reqMins <= 180
        ? Math.round(reqMins)
        : this.settings.focusMinutes || 25;
    this.focusLabel = title;
    this.focusTask = taskObj || null;
    this.focusView = originView || null;
    this.focusTotalMinutes = mins;
    this.focusTotalSeconds = mins * 60;
    this.focusSecondsLeft = mins * 60;
    this.focusEndsAt = Date.now() + this.focusSecondsLeft * 1000;

    // Auto-slot untimed active focus task onto Today's Calendar cleanly
    if (taskObj && taskObj.file && originView && typeof originView.rescheduleTaskTimeBlock === "function") {
      const todayStr = window.moment().format("YYYY-MM-DD");
      if (!taskObj.startTime || taskObj.due !== todayStr) {
        const nowM = window.moment();
        const startMin = CORE.snapMinutes(nowM.hour() * 60 + nowM.minute(), 15, 0, 23 * 60 + 30);
        const endMin = Math.min(23 * 60 + 59, startMin + Math.max(15, mins));
        const st = CORE.minutesToTime(startMin);
        const en = CORE.minutesToTime(endMin);
        taskObj.due = todayStr;
        taskObj.startTime = st;
        taskObj.endTime = en;
        taskObj.timeLabel = CORE.formatTimeRangeDisplay(st, en, this.settings.timeFormat || "12h");
        originView.rescheduleTaskTimeBlock(taskObj, todayStr, st, en).catch(() => {});
      }
    }

    if (!this.focusRunning) this.toggleFocusTimer();
    else {
      this.updateTimerDom();
      this.emitFocusBridgeEvent("start", { minutes: mins, secondsLeft: this.focusSecondsLeft, label: title });
    }
    this.openFocusOverlay();
    new Notice(`Deep Focus locked: ${title.slice(0, 36)}`);
  },

  toggleFocusTimer() {
    if (this.focusRunning) {
      if (this.focusEndsAt) {
        this.focusSecondsLeft = Math.max(0, Math.ceil((this.focusEndsAt - Date.now()) / 1000));
      }
      this.focusRunning = false;
      this.focusEndsAt = 0;
      if (this.focusInterval) clearInterval(this.focusInterval);
      this.focusInterval = null;
      this.playSound("click");
      this.updateTimerDom();
      this.emitFocusBridgeEvent("pause", { secondsLeft: this.focusSecondsLeft });
      return;
    }
    this.focusRunning = true;
    this.focusEndsAt = Date.now() + this.focusSecondsLeft * 1000;
    this.playSound("timerStart");
    this.updateTimerDom();
    this.emitFocusBridgeEvent("start", {
      minutes: this.focusTotalMinutes || this.settings.focusMinutes || 25,
      secondsLeft: this.focusSecondsLeft,
      label: this.focusLabel || "Focus Session",
    });
    if (this.focusInterval) clearInterval(this.focusInterval);
    this.focusInterval = setInterval(async () => {
      if (this._unloaded) {
        clearInterval(this.focusInterval);
        this.focusInterval = null;
        return;
      }
      const rem = Math.max(0, Math.ceil((this.focusEndsAt - Date.now()) / 1000));
      if (rem === this.focusSecondsLeft && rem > 0) return;
      this.focusSecondsLeft = rem;
      if (this.focusSecondsLeft <= 0) {
        clearInterval(this.focusInterval);
        this.focusInterval = null;
        this.focusRunning = false;
        this.focusEndsAt = 0;
        const mins = this.settings.focusMinutes || 25;
        const completedLabel = this.focusLabel || "Focus Session";
        this.focusTotalMinutes = mins;
        this.focusTotalSeconds = mins * 60;
        this.focusSecondsLeft = mins * 60;
        this.focusLabel = "";
        this.focusTask = null;
        this.focusView = null;
        this.updateTimerDom();
        this.emitFocusBridgeEvent("complete", { minutes: mins, secondsLeft: 0, label: completedLabel });
        this.playFocusChime();
        this.fireDesktopNotification("Focus Complete", `${mins}m · ${completedLabel}`);
        await this.logCompletedFocus(completedLabel, mins);
        return;
      }
      this.updateTimerDom();
    }, 500);
  },

  resetFocusTimer(silent = false) {
    if (this.focusInterval) clearInterval(this.focusInterval);
    this.focusInterval = null;
    this.focusRunning = false;
    this.focusEndsAt = 0;
    this.focusTotalMinutes = this.settings.focusMinutes || 25;
    this.focusTotalSeconds = this.focusTotalMinutes * 60;
    this.focusSecondsLeft = this.focusTotalSeconds;
    this.focusLabel = "";
    this.focusTask = null;
    this.focusView = null;
    this.updateTimerDom();
    this.emitFocusBridgeEvent("reset", { minutes: this.focusTotalMinutes, secondsLeft: this.focusSecondsLeft, label: "" });
    if (!silent) new Notice(`Focus timer reset to ${this.focusTotalMinutes}:00`);
  },

  _recordFocusLogMinutes(dateStr, mins = 25) {
    const cleanDate = String(dateStr || "").slice(0, 10);
    const addMins = Math.max(1, Math.round(Number(mins) || 25));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return;
    if (!this.settings.focusLog || typeof this.settings.focusLog !== "object" || Array.isArray(this.settings.focusLog)) {
      this.settings.focusLog = {};
    }
    this.settings.focusLog[cleanDate] = Math.max(0, Number(this.settings.focusLog[cleanDate]) || 0) + addMins;
    // Prune entries older than 400 days so data.json stays compact
    const cutoffMs = Date.now() - 400 * 86400000;
    for (const key of Object.keys(this.settings.focusLog)) {
      const ts = Date.parse(`${key}T00:00:00Z`);
      if (!Number.isFinite(ts) || ts < cutoffMs) {
        delete this.settings.focusLog[key];
      }
    }
  },

  async logCompletedFocus(label, mins = 25) {
    const today = typeof window !== "undefined" && window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    this._recordFocusLogMinutes(today, mins);
    await this.saveSettings().catch(() => {});
    const vp = CORE.getVaultPaths(this.app, this.settings);
    const { file, path: dailyPath } = await this.ensureDailyNote(today, { vp, skipPlaceholderTask: true });
    this.recordSelfWrite(dailyPath);
    const line = `- [x] ${mins}m Focus: ${label} [completion::${today}]`;
    await this.app.vault.process(file, (data) =>
      typeof CORE.insertTaskIntoDailyMarkdown === "function"
        ? CORE.insertTaskIntoDailyMarkdown(data, line)
        : `${data}${data.endsWith("\n") || data.length === 0 ? "" : "\n"}${line}\n`
    );
    await this.dispatchMutation({ paths: [dailyPath] });
    new Notice(`${mins}m focus logged to ${today}`);
  },

  // ==========================================================================
  // 2. CALENDAR & TASK REMINDERS OVERLAY & AUDIO CHIMES
  // ==========================================================================

  fireDesktopNotification(title, body = "", opts = {}) {
    if (this.settings.enableTaskNotifications === false) return;
    if (!opts.skipNotice) {
      new Notice(body ? `${title} · ${body}` : title, 6000);
    }
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification(title, { body, silent: Boolean(opts.silent) });
      }
    } catch (_) {}
  },

  emitReminderBridgeEvent(action, alert = null) {
    try {
      if (typeof window === "undefined" || typeof window.dispatchEvent !== "function" || typeof CustomEvent === "undefined") {
        return;
      }
      window.dispatchEvent(
        new CustomEvent("atelier:reminder-state", {
          detail: {
            action: String(action || ""),
            active: Boolean(this._reminderOverlay?.isOpen?.()),
            mode: this._reminderOverlay?.mode || "closed",
            item: alert
              ? {
                  kind: alert.kind || "task",
                  phase: alert.phase || "upcoming",
                  title: alert.title || "",
                  startTime: alert.startTime || "",
                  date: alert.date || "",
                }
              : null,
          },
        })
      );
    } catch (_) {}
  },

  getReminderOverlay() {
    if (!this._reminderOverlay && typeof AtelierReminderOverlay === "function") {
      this._reminderOverlay = new AtelierReminderOverlay(this);
    }
    return this._reminderOverlay;
  },

  _resolveReminderColor(alert) {
    if (!alert) return "";
    if (alert.color && typeof CORE.normalizeTaskColor === "function") {
      const n = CORE.normalizeTaskColor(alert.color);
      if (n) return n;
    }
    if (alert.kind === "task" && alert.listName) {
      const metaColor = this.settings?.projectMeta?.[alert.listName]?.color;
      if (metaColor && typeof CORE.normalizeTaskColor === "function") {
        const n = CORE.normalizeTaskColor(metaColor);
        if (n) return n;
      }
      if (typeof CORE.projectColor === "function") {
        return CORE.projectColor(alert.listName) || "";
      }
    }
    return "";
  },

  presentCalendarReminder(alert, opts = {}) {
    if (!alert) return;
    if (!opts.force && this.settings.enableTaskNotifications === false) return;

    const enriched = Object.assign({}, alert);
    if (!enriched.color) {
      enriched.color = this._resolveReminderColor(enriched);
    }

    const pref = String(this.settings?.reminderPresentation || "zen").toLowerCase();
    if (!opts.forceMode && pref === "notice") {
      this.fireDesktopNotification("The Atelier", enriched.message || enriched.title);
      if (this.settings?.reminderChime !== false) {
        this.playSound(enriched.phase === "start" ? "reminderStart" : "reminder");
      }
      return;
    }

    const overlay = this.getReminderOverlay();
    if (overlay) {
      overlay.enqueue(enriched, { forceMode: opts.forceMode || "" });
      // Lazily hydrate task blockquote note snippet if present so context shows with zero scan overhead
      if (!enriched.note && enriched.taskRef && typeof CORE.extractTaskNoteFromMarkdown === "function") {
        const tf = enriched.taskRef.file || (enriched.taskRef.path ? this.app.vault.getAbstractFileByPath(enriched.taskRef.path) : null);
        if (tf && Number.isInteger(enriched.taskRef.line) && enriched.taskRef.line >= 0) {
          this.app.vault.cachedRead(tf).then((raw) => {
            const rawNote = CORE.extractTaskNoteFromMarkdown(raw, enriched.taskRef.line);
            const cleanNote =
              typeof CORE.extractTaskAttachmentsFromNote === "function"
                ? CORE.extractTaskAttachmentsFromNote(rawNote).note
                : String(rawNote || "").trim();
            if (cleanNote) {
              enriched.note = cleanNote;
              if (overlay.mode === "zen" && overlay.getActiveAlert() === enriched) {
                overlay._renderZenContent();
              }
            }
          }).catch(() => {});
        }
      }
    }
    if (!opts.silentChime && this.settings?.reminderChime !== false) {
      this.playSound(enriched.phase === "start" ? "reminderStart" : "reminder");
    }
    // Still deliver native OS Notification when desktop permission is granted (skip redundant Obsidian Notice)
    if (!enriched.isPreview) {
      this.fireDesktopNotification("The Atelier", enriched.message || enriched.title, {
        skipNotice: true,
        silent: this.settings?.reminderChime !== false,
      });
    }
  },

  snoozeCalendarReminder(alert, minutes = 5) {
    if (!alert) return;
    const mins = Math.max(1, Math.min(180, Math.round(Number(minutes) || 5)));
    const snoozeKey = alert.itemKey || alert.key || alert.title || String(Date.now());
    const prevTimer = this._snoozeTimers?.get(snoozeKey);
    if (prevTimer) clearTimeout(prevTimer);

    const dueAt = Date.now() + mins * 60 * 1000;
    const snoozedCopy = Object.assign({}, alert, {
      phase: "snoozed",
      snoozedMinutes: mins,
      snoozedUntil: dueAt,
      key: `${snoozeKey}:snooze:${dueAt}`,
    });
    this._snoozedReminders?.set(snoozeKey, snoozedCopy);

    const handle = setTimeout(() => {
      this._snoozeTimers?.delete(snoozeKey);
      this._snoozedReminders?.delete(snoozeKey);
      if (this._unloaded) return;
      this.presentCalendarReminder(snoozedCopy, { force: true });
    }, mins * 60 * 1000);
    this._snoozeTimers?.set(snoozeKey, handle);
    this.playSound("click");
    new Notice(`Snoozed · back in ${mins}m`, 2200);
  },

  async startFocusFromReminder(alert) {
    if (!alert) return;
    const title = String(alert.title || "Single-Task Focus").trim();
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view || null;
    const taskObj = alert.taskRef || null;
    const dur = Number(alert.durationMin || 0);
    const preferredMins = dur >= 10 && dur <= 90 ? dur : this.settings.focusMinutes || 25;
    await this.startFocusOnTask(title, taskObj, view, { durationMinutes: preferredMins });
  },

  async completeReminderTask(alert) {
    const t = alert?.taskRef;
    if (!t) return;
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view || null;
    if (view && typeof view.toggleTask === "function") {
      await view.toggleTask(t);
      return;
    }
    const file = t.file || (t.path ? this.app.vault.getAbstractFileByPath(t.path) : null);
    if (!file) return;
    const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    this.recordSelfWrite(file.path);
    await this.app.vault.process(file, (content) => {
      const ls = String(content || "").split("\n");
      const idx =
        Number.isInteger(t.line) && t.line >= 0 && t.line < ls.length && /^\s*[-*]\s*\[ \]\s+/.test(ls[t.line])
          ? t.line
          : ls.findIndex((ln) => /^\s*[-*]\s*\[ \]\s+/.test(ln) && ln.includes(t.text));
      if (idx >= 0) {
        ls[idx] = CORE.toggleTaskLine(ls[idx], today);
      }
      return ls.join("\n");
    });
    await this.dispatchMutation({ paths: [file.path] });
    this.playSound("complete");
    new Notice(`Completed · ${(t.text || "Task").slice(0, 36)}`, 2800);
  },

  async openReminderInCalendar(alert) {
    const view = await this.activateStudioView("calendar", true);
    if (!view) return;
    if (alert?.date && /^\d{4}-\d{2}-\d{2}$/.test(alert.date)) {
      view.selectedDate = alert.date;
      if (typeof window.moment === "function") {
        view.calMonth = window.moment(alert.date).startOf("month");
      }
    }
    view.calMode = "day";
    await view.render({ preserveScroll: false });
    if (alert?.startTime && typeof CORE.timeToMinutes === "function") {
      const sMin = CORE.timeToMinutes(alert.startTime);
      const targetHour = Math.max(0, Math.floor(sMin / 60));
      setTimeout(() => {
        const block =
          view.contentEl?.querySelector?.(`.at-time-block[data-start-min="${sMin}"]`) ||
          view.contentEl?.querySelector?.(`.at-time-block[data-start-hour="${targetHour}"]`);
        if (block && typeof block.scrollIntoView === "function") {
          block.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 90);
    }
  },

  async previewCalendarReminder(opts = {}) {
    const now = typeof window.moment === "function" ? window.moment() : null;
    const todayStr = now ? now.format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const nowMin = now ? now.hour() * 60 + now.minute() : new Date().getHours() * 60 + new Date().getMinutes();
    const tf = this.settings?.timeFormat || "12h";

    // Prefer a real upcoming timed task or event today so Preview reflects the user's own calendar
    const bucket = await this._getTodayReminderSources(todayStr);
    const candidates = [];
    for (const t of bucket.tasks || []) {
      if (!t || !t.startTime || t.done) continue;
      const sMin = CORE.timeToMinutes(t.startTime);
      const eMin = t.endTime ? CORE.timeToMinutes(t.endTime) : -1;
      if (sMin < 0) continue;
      candidates.push({
        delta: sMin - nowMin,
        alert: {
          key: `preview:task:${t.text}:${t.startTime}`,
          itemKey: `preview:task:${t.text}:${t.startTime}`,
          kind: "task",
          phase: sMin - nowMin <= 0 ? "start" : "upcoming",
          title: t.text,
          startTime: t.startTime,
          endTime: t.endTime || "",
          startMin: sMin,
          endMin: eMin,
          durationMin: eMin > sMin ? eMin - sMin : t.estimateMin || 0,
          timeRangeDisplay: CORE.formatTimeRangeDisplay(t.startTime, t.endTime || "", tf),
          minutesUntil: Math.max(0, sMin - nowMin),
          leadMin: Number.isFinite(t.reminderMin) && t.reminderMin > 0 ? t.reminderMin : Number(this.settings?.calendarReminderMinutes ?? 15) || 15,
          date: t.due || todayStr,
          listName: t.listName || "Tasks",
          priority: t.priority || "",
          color: t.color || "",
          note: t.note || "",
          taskRef: t,
          eventRef: null,
          isPreview: true,
        },
      });
    }
    for (const ev of bucket.events || []) {
      if (!ev) continue;
      const st = ev.startTime || (String(ev.time || "").match(/^(\d{1,2}:\d{2})/)?.[1] || "");
      if (!st) continue;
      const en = ev.endTime || (String(ev.time || "").match(/^\d{1,2}:\d{2}\s*[-–]\s*(\d{1,2}:\d{2})/)?.[1] || "");
      const sMin = CORE.timeToMinutes(st);
      const eMin = en ? CORE.timeToMinutes(en) : -1;
      if (sMin < 0) continue;
      candidates.push({
        delta: sMin - nowMin,
        alert: {
          key: `preview:ev:${ev.cleanTitle || ev.title}:${st}`,
          itemKey: `preview:ev:${ev.cleanTitle || ev.title}:${st}`,
          kind: "event",
          phase: sMin - nowMin <= 0 ? "start" : "upcoming",
          title: ev.cleanTitle || ev.title,
          startTime: st,
          endTime: en,
          startMin: sMin,
          endMin: eMin,
          durationMin: eMin > sMin ? eMin - sMin : 0,
          timeRangeDisplay: CORE.formatTimeRangeDisplay(st, en, tf),
          minutesUntil: Math.max(0, sMin - nowMin),
          leadMin: Number.isFinite(ev.reminderMin) && ev.reminderMin > 0 ? ev.reminderMin : Number(this.settings?.calendarReminderMinutes ?? 15) || 15,
          date: ev.date || todayStr,
          listName: ev.calendar || "Calendar",
          priority: "",
          color: ev.color || "",
          note: ev.note || "",
          taskRef: null,
          eventRef: ev,
          isPreview: true,
        },
      });
    }

    const upcoming = candidates.filter((c) => c.delta >= -15).sort((a, b) => a.delta - b.delta);
    const chosen = upcoming[0]?.alert || candidates[0]?.alert || (() => {
      const startMin = Math.min(23 * 60 + 45, nowMin + 15);
      const endMin = Math.min(23 * 60 + 59, startMin + 45);
      const st = CORE.minutesToTime(startMin);
      const en = CORE.minutesToTime(endMin);
      return {
        key: `preview:sample:${Date.now()}`,
        itemKey: "preview:sample",
        kind: "task",
        phase: "upcoming",
        title: "Deep Work · Film Cut & Sound Polish",
        startTime: st,
        endTime: en,
        startMin,
        endMin,
        durationMin: 45,
        timeRangeDisplay: CORE.formatTimeRangeDisplay(st, en, tf),
        minutesUntil: 15,
        leadMin: 15,
        date: todayStr,
        listName: "Cinematography",
        priority: "",
        color: "",
        note: "Preview of your calm Zen calendar reminder",
        taskRef: null,
        eventRef: null,
        isPreview: true,
      };
    })();

    this.presentCalendarReminder(chosen, {
      force: true,
      forceMode: opts.forceMode || "zen",
    });
    return chosen;
  },

  async _getTodayReminderSources(todayStr) {
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
    if (view?._cachedData) {
      return {
        tasks: view._cachedData.tasksByDate?.[todayStr] || [],
        events: view._cachedData.eventsByDate?.[todayStr] || [],
      };
    }

    // Lightweight direct vault scan so reminders still fire even when Studio tab isn't open
    const tasks = [];
    const events = [];
    try {
      const eventPaths = [
        "3-resources/Integrations/Synced/Calendar-Events.md",
        "3-resources/Integrations/Synced/Nextcloud-Events.md",
      ];
      const seenEvKeys = new Set();
      const pushUniqueTodayEvents = (list) => {
        for (const ev of list || []) {
          const k = `${ev.time || ""}|${ev.cleanTitle || ev.title || ""}`.toLowerCase();
          if (seenEvKeys.has(k)) continue;
          seenEvKeys.add(k);
          events.push(ev);
        }
      };
      for (const p of eventPaths) {
        const f = this.app.vault.getAbstractFileByPath(p);
        if (!f) continue;
        const raw = await this.app.vault.cachedRead(f);
        const byDate = CORE.parseEventsMarkdown(raw, p);
        pushUniqueTodayEvents(byDate[todayStr]);
      }
      const feedByDate = {};
      if (typeof CORE.mergeCalendarFeedEvents === "function") {
        const merged = CORE.mergeCalendarFeedEvents(
          feedByDate,
          this.settings?.calendarFeedCache,
          this.settings?.calendarFeeds
        );
        pushUniqueTodayEvents((merged || feedByDate)[todayStr]);
      } else if (typeof this.mergeCachedCalendarFeedEventsIntoMap === "function") {
        this.mergeCachedCalendarFeedEventsIntoMap(feedByDate);
        pushUniqueTodayEvents(feedByDate[todayStr]);
      }

      const nativeDir = String(this.settings?.nativeTasksPath || "0-planning/Tasks").replace(/^\/+|\/+$/g, "");
      const vp = CORE.getVaultPaths(this.app, this.settings);
      const dailyPath = `${vp.dailyDir}/${todayStr}.md`;
      const mdFiles = (this.app.vault.getMarkdownFiles?.() || []).filter(
        (f) => f.path === dailyPath || f.path.startsWith(`${nativeDir}/`)
      );
      for (const f of mdFiles) {
        const raw = await this.app.vault.cachedRead(f);
        const lines = String(raw || "").split("\n");
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (!/^\s*[-*]\s*\[ \]\s+/.test(line)) continue;
          if (!/\[time::/i.test(line)) continue;
          const parsed = CORE.parseTaskLine(line, { path: f.path, file: f, line: i, basename: f.basename || "" }, todayStr);
          if (!parsed || !parsed.startTime) continue;
          if (parsed.due && parsed.due !== todayStr) continue;
          if (!parsed.due && f.path !== dailyPath) continue;
          if (!parsed.listName && f.path.startsWith(`${nativeDir}/`)) {
            parsed.listName = f.basename || "";
          }
          tasks.push(parsed);
        }
      }
    } catch (_) {}
    return { tasks, events };
  },

  async checkTaskReminders() {
    if (this.settings.enableTaskNotifications === false) return;
    if (this._reminderCheckBusy) return;
    this._reminderCheckBusy = true;
    try {
      const now = typeof window.moment === "function" ? window.moment() : null;
      const todayStr = now ? now.format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      const nowMin = now ? now.hour() * 60 + now.minute() : new Date().getHours() * 60 + new Date().getMinutes();
      const { tasks, events } = await this._getTodayReminderSources(todayStr);
      const alerts = CORE.evaluateDueReminders(
        tasks,
        events,
        nowMin,
        todayStr,
        this._notifiedReminders,
        this.settings.timeFormat || "12h"
      );
      for (const a of alerts) {
        this._notifiedReminders.add(a.key);
        if (this._notifiedReminders.size > 200) this._notifiedReminders.clear();
        this.presentCalendarReminder(a);
      }
    } finally {
      this._reminderCheckBusy = false;
    }
  },

  playSound(kind = "click", opts = {}) {
    if (!opts.force && this.settings?.enableSounds === false) return false;
    try {
      const AC = typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null;
      if (!AC) return false;
      if (!this._audioCtx || this._audioCtx.state === "closed") {
        this._audioCtx = new AC();
      }
      const ctx = this._audioCtx;
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime + 0.004;
      const profile = opts.profile || this.settings?.soundProfile || "atelier";
      const rawVol = opts.volume !== undefined ? Number(opts.volume) : Number(this.settings?.soundVolume ?? 0.35);
      const vol = Math.max(0.02, Math.min(1, Number.isFinite(rawVol) ? rawVol : 0.35));

      const tone = (freq, startOff, dur, gainPeak, type = "sine", slideTo = 0) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + startOff);
        if (slideTo > 0) {
          osc.frequency.exponentialRampToValueAtTime(slideTo, now + startOff + dur);
        }
        const pk = Math.max(0.0005, gainPeak * vol);
        g.gain.setValueAtTime(0.0001, now + startOff);
        g.gain.exponentialRampToValueAtTime(pk, now + startOff + Math.min(0.015, dur * 0.25));
        g.gain.exponentialRampToValueAtTime(0.0001, now + startOff + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + startOff);
        osc.stop(now + startOff + dur + 0.03);
      };

      const oscType = profile === "crisp" ? "triangle" : "sine";
      const pitchShift = profile === "zen" ? 0.78 : profile === "crisp" ? 1.18 : 1.0;

      if (kind === "tab") {
        tone(340 * pitchShift, 0, 0.042, 0.12, oscType, 270 * pitchShift);
      } else if (kind === "click") {
        tone(480 * pitchShift, 0, 0.032, 0.1, oscType, 410 * pitchShift);
      } else if (kind === "morph") {
        tone(390 * pitchShift, 0, 0.055, 0.12, "sine", 540 * pitchShift);
      } else if (kind === "complete") {
        // Warm ascending major-third marimba double chime
        tone(523.25 * pitchShift, 0, 0.16, 0.19, "sine");
        tone(659.25 * pitchShift, 0.075, 0.26, 0.22, "sine");
        if (profile !== "crisp") tone(1046.5 * pitchShift, 0.08, 0.2, 0.06, "triangle");
      } else if (kind === "create") {
        tone(440 * pitchShift, 0, 0.1, 0.14, "sine");
        tone(587.33 * pitchShift, 0.06, 0.16, 0.16, "sine");
      } else if (kind === "undo") {
        tone(420 * pitchShift, 0, 0.09, 0.12, "sine", 310 * pitchShift);
      } else if (kind === "timerStart") {
        tone(392.0 * pitchShift, 0, 0.34, 0.22, "sine");
        tone(783.99 * pitchShift, 0.04, 0.28, 0.09, "triangle");
      } else if (kind === "timerEnd") {
        const chord = [523.25, 659.25, 783.99, 1046.5];
        chord.forEach((f, idx) => {
          tone(f * pitchShift, idx * 0.11, 0.65, idx === 3 ? 0.16 : 0.22, "sine");
        });
      } else if (kind === "reminder") {
        // Whisper-calm harmonic fifth bell (distinct, understated, never jarring)
        tone(523.25 * pitchShift, 0, 0.34, 0.11, "sine");
        tone(783.99 * pitchShift, 0.12, 0.48, 0.13, "sine");
        if (profile !== "crisp") tone(1046.5 * pitchShift, 0.13, 0.32, 0.035, "triangle");
      } else if (kind === "reminderStart") {
        // Soft warm triad arrival chime for "Starting now"
        tone(440.0 * pitchShift, 0, 0.32, 0.11, "sine");
        tone(554.37 * pitchShift, 0.11, 0.38, 0.12, "sine");
        tone(659.25 * pitchShift, 0.22, 0.52, 0.14, "sine");
      }
      return true;
    } catch (_) {
      return false;
    }
  },

  playFocusChime() {
    this.playSound("timerEnd", { force: this.settings?.enableSounds !== false });
  },

  // ==========================================================================
  // 3. VAULT SCAFFOLDING, DAILY NOTES, BOOK/QUOTE MUTATIONS & LEGACY NOTE UPGRADER
  // ==========================================================================

  async scaffoldStarterVault() {
    const files = this.app.vault.getMarkdownFiles().map((f) => f.path);
    const vp = CORE.detectVaultPaths(files, this.settings.vaultPaths);
    const goalsDir = vp.mode === "para" ? "0-planning/0-goals" : "Goals";
    const dirs = [vp.dailyDir, vp.projectsDir, vp.areasDir, goalsDir, vp.booksDir, vp.contentDir, vp.templatesDir];
    for (const d of dirs) {
      if (d) await this.app.vault.adapter.mkdir(d).catch(() => {});
    }
    const today = window.moment().format("YYYY-MM-DD");
    const starterFiles = [
      [`${vp.templatesDir}/Daily Note.md`, CORE.buildDailyNoteMarkdown("{{date}}", { vp, heading: "{{date}}" })],
      [`${vp.templatesDir}/Weekly Review.md`, CORE.buildPeriodicNoteMarkdown("weekly", "{{week}}", { today, title: "Weekly Review" })],
      [`${vp.templatesDir}/Project.md`, CORE.buildProjectNoteMarkdown({ title: "{{title}}", goal: "Clear deliverable", status: "ongoing", today })],
      [`${vp.templatesDir}/Goal.md`, CORE.buildGoalNoteMarkdown({ title: "{{title}}", today })],
      [`${vp.templatesDir}/Area.md`, CORE.buildAreaNoteMarkdown({ title: "{{title}}", today })],
      [`${vp.templatesDir}/Book Note.md`, EPUB_CORE.buildSmartBookNoteTemplate({ title: "{{title}}", author: "{{author}}" })],
      [
        `${vp.templatesDir}/Script.md`,
        CORE.buildScriptNoteMarkdown({ title: "{{title}}", channel: "main", format: "longform", status: "idea", today }),
      ],
    ];
    let created = 0;
    for (const [p, body] of starterFiles) {
      if (!this.app.vault.getAbstractFileByPath(p)) {
        this.recordSelfWrite(p);
        await this.app.vault.create(p, body).catch(() => {});
        created++;
      }
    }
    const hasAnyProject = files.some((p) => p.startsWith(`${vp.projectsDir}/`) && !p.startsWith(`${vp.contentDir}/`));
    if (!hasAnyProject) {
      const samplePath = `${vp.projectsDir}/Welcome to The Atelier.md`;
      if (!this.app.vault.getAbstractFileByPath(samplePath)) {
        this.recordSelfWrite(samplePath);
        await this.app.vault
          .create(
            samplePath,
            CORE.buildProjectNoteMarkdown({
              title: "Welcome to The Atelier",
              goal: "Set up your daily workflow in plain Markdown",
              status: "ongoing",
              today,
              tasks: [
                `Press ${AT_MOD_PLUS}K to try Spotlight search & commands`,
                "Drag across hours on Day View to time-block your day",
                "Try Hide Tasks ([) for a full-width calendar",
              ],
            })
          )
          .catch(() => {});
        created++;
      }
    }
    await this.dispatchMutation({ paths: [], force: true });
    new Notice(created > 0 ? `Created ${created} starter template(s) & folders.` : "Starter folders are ready.");
    return created;
  },

  async ensureDailyNote(dateStr, opts = {}) {
    const cleanDate = String(
      dateStr || (window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10))
    ).trim();
    const vp = opts.vp || CORE.getVaultPaths(this.app, this.settings);
    const dailyDir = String(opts.dailyDir || vp.dailyDir || "0-planning/1-daily").replace(/^\/+|\/+$/g, "");
    const dailyPath = `${dailyDir}/${cleanDate}.md`;
    const meta = typeof CORE.computeDailyDateMeta === "function" ? CORE.computeDailyDateMeta(cleanDate) : null;
    const intention =
      opts.intention !== undefined
        ? opts.intention
        : this.settings.dailyIntentionDate === cleanDate
        ? this.settings.dailyIntention
        : "";
    const buildOpts = {
      vp,
      heading: opts.heading || (meta?.valid ? meta.heading : cleanDate),
      prevDate: meta?.valid ? meta.prevDate : "",
      nextDate: meta?.valid ? meta.nextDate : "",
      weekKey: meta?.valid ? meta.weekKey : "",
      monthKey: meta?.valid ? meta.monthKey : "",
      monthLabel: meta?.valid ? meta.monthLabel : "",
      intention,
      skipPlaceholderTask: Boolean(opts.skipPlaceholderTask),
    };

    let file = this.app.vault.getAbstractFileByPath(dailyPath);
    if (!file) {
      this.recordSelfWrite(dailyPath);
      await this.app.vault.adapter.mkdir(dailyDir).catch(() => {});
      const md = CORE.buildDailyNoteMarkdown(cleanDate, buildOpts);
      file = await this.app.vault.create(dailyPath, md);
      return { file, path: dailyPath, created: true, hydrated: false };
    }

    if (opts.hydrateIfStub && typeof CORE.hydrateBareDailyNote === "function") {
      try {
        const raw = await this.app.vault.read(file);
        const res = CORE.hydrateBareDailyNote(raw, cleanDate, buildOpts);
        if (res.changed) {
          this.recordSelfWrite(dailyPath);
          await this.app.vault.modify(file, res.markdown);
          return { file, path: dailyPath, created: false, hydrated: true };
        }
      } catch (_) {}
    }

    return { file, path: dailyPath, created: false, hydrated: false };
  },

  async openTodayNote() {
    const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const { file } = await this.ensureDailyNote(today, { hydrateIfStub: true });
    if (file) await this.app.workspace.getLeaf("tab").openFile(file);
  },

  async togglePinContent(contentPath) {
    if (!Array.isArray(this.settings.pinnedContentPaths)) this.settings.pinnedContentPaths = [];
    const idx = this.settings.pinnedContentPaths.indexOf(contentPath);
    if (idx >= 0) this.settings.pinnedContentPaths.splice(idx, 1);
    else this.settings.pinnedContentPaths.unshift(contentPath);
    await this.saveSettings();
    return idx < 0;
  },

  async togglePinBook(slug) {
    if (!slug) return false;
    if (!Array.isArray(this.settings.pinnedBookSlugs)) this.settings.pinnedBookSlugs = [];
    const idx = this.settings.pinnedBookSlugs.indexOf(slug);
    if (idx >= 0) this.settings.pinnedBookSlugs.splice(idx, 1);
    else this.settings.pinnedBookSlugs.unshift(slug);
    await this.saveSettings();
    return idx < 0;
  },

  async updateHighlightReviewState(hlKey, patch = {}, originView = null) {
    if (!hlKey) return;
    await this.serializeReadingStateWrite(async () => {
      try {
        let state = { books: {} };
        if (await this.app.vault.adapter.exists(READING_STATE_PATH)) {
          const parsed = JSON.parse(await this.app.vault.adapter.read(READING_STATE_PATH));
          if (parsed && typeof parsed === "object") state = parsed;
        }
        if (!state.books || typeof state.books !== "object") state.books = {};
        if (!state.reviewState || typeof state.reviewState !== "object") state.reviewState = {};
        state.reviewState[hlKey] = Object.assign({}, state.reviewState[hlKey] || {}, patch);
        this.recordSelfWrite(READING_STATE_PATH);
        await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
        await this.app.vault.adapter.write(READING_STATE_PATH, JSON.stringify(state, null, 2));
      } catch (_) {}
    });
    await this.dispatchMutation({ paths: [READING_STATE_PATH], originView });
  },

  async createConceptNoteFromQuote(term, quoteText, bookMeta = {}, chapterLabel = "") {
    const rawTerm = String(term || "")
      .replace(/[“”"'`\\/:*?<>|#^[\]]+/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const fallbackSlug = String(quoteText || "")
      .replace(/[^a-zA-Z0-9 ]+/g, " ")
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join(" ");
    const cleanName = (rawTerm.length >= 2 && rawTerm.length <= 64 ? rawTerm : rawTerm.split(" ").slice(0, 5).join(" ") || fallbackSlug || "Concept").trim();
    const today = window.moment().format("YYYY-MM-DD");

    let sourceLink = bookMeta?.title ? `[[${String(bookMeta.title).replace(/[\\/:*?"<>|]+/g, "").trim()}]]` : "";
    if (bookMeta?.vault_note_path) {
      const bf = this.app.vault.getAbstractFileByPath(bookMeta.vault_note_path);
      if (bf) sourceLink = `[[${bf.basename}]]`;
    } else if (bookMeta && (bookMeta.slug || bookMeta.title)) {
      try {
        const bf = await this.ensureSmartBookNote(bookMeta);
        if (bf) sourceLink = `[[${bf.basename}]]`;
      } catch (_) {}
    }

    const folder = "2-areas/Concepts";
    await this.app.vault.adapter.mkdir(folder).catch(() => {});
    const notePath = `${folder}/${cleanName}.md`;
    const cleanQuote = EPUB_CORE.cleanQuoteDisplayText(quoteText || "");
    const chapBit = chapterLabel ? ` · ${String(chapterLabel).replace(/[,\s]+$/, "")}` : "";
    const quoteBlock = `> [!quote] ${sourceLink || "Reading"}${chapBit}\n> ${cleanQuote}\n`;

    let file = this.app.vault.getAbstractFileByPath(notePath);
    if (!file) {
      this.recordSelfWrite(notePath);
      const fmLines = [
        "---",
        "type: concept",
        `created: '[[${today}]]'`,
        ...(sourceLink ? [`source: "${sourceLink}"`] : []),
        "---",
        "",
        `# ${cleanName}`,
        "",
        quoteBlock,
      ];
      file = await this.app.vault.create(notePath, fmLines.join("\n"));
      new Notice(`Created concept note: ${cleanName}`);
    } else {
      this.recordSelfWrite(notePath);
      await this.app.vault.process(file, (md) => {
        if (cleanQuote && md.includes(cleanQuote.slice(0, 40))) return md;
        return `${md.trimEnd()}\n\n${quoteBlock}`;
      });
      new Notice(`Added quote to ${cleanName}`);
    }
    await this.app.workspace.getLeaf("tab").openFile(file);
    return file;
  },

  async updateBookReadingState(slug, bookMeta, mutator) {
    const cleanSlug = String(slug || bookMeta?.slug || CORE.slugifyBookKey(bookMeta?.title || "book")).trim();
    if (!cleanSlug) return null;
    let state = { version: 1, books: {}, readingLog: {} };
    try {
      if (await this.app.vault.adapter.exists(READING_STATE_PATH)) {
        const parsed = JSON.parse(await this.app.vault.adapter.read(READING_STATE_PATH));
        if (parsed && typeof parsed === "object") state = parsed;
      }
    } catch (_) {}
    if (!state.books || typeof state.books !== "object") state.books = {};
    const prev = state.books[cleanSlug] && typeof state.books[cleanSlug] === "object" ? state.books[cleanSlug] : {};
    const entry = Object.assign(
      {
        title: bookMeta?.title || prev.title || cleanSlug,
        author: bookMeta?.author || prev.author || "",
        category: bookMeta?.category || prev.category || "",
        epub_path: bookMeta?.local_epub_path || bookMeta?.epub_path || prev.epub_path || "",
        vault_note_path: bookMeta?.vault_note_path || prev.vault_note_path || "",
        highlights: Array.isArray(prev.highlights) ? prev.highlights.slice() : [],
        actionItems: Array.isArray(prev.actionItems) ? prev.actionItems.slice() : [],
      },
      prev
    );
    if (!Array.isArray(entry.highlights)) entry.highlights = [];
    if (!Array.isArray(entry.actionItems)) entry.actionItems = [];
    if (bookMeta?.title && !entry.title) entry.title = bookMeta.title;
    if (bookMeta?.author && !entry.author) entry.author = bookMeta.author;
    if (bookMeta?.vault_note_path) entry.vault_note_path = bookMeta.vault_note_path;
    if (bookMeta?.local_epub_path || bookMeta?.epub_path) {
      entry.epub_path = bookMeta.local_epub_path || bookMeta.epub_path;
    }

    await mutator(state, entry, cleanSlug);
    state.books[cleanSlug] = entry;

    await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
    this.recordSelfWrite(READING_STATE_PATH);
    await this.app.vault.adapter.write(READING_STATE_PATH, JSON.stringify(state, null, 2));

    // Optimistic cache patch across open Studio & Reader views
    try {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)) {
        const v = leaf?.view;
        if (!v) continue;
        v._storeCache?.delete?.(READING_STATE_PATH);
        if (v._cachedData && typeof v._cachedData === "object") {
          if (!v._cachedData.readingState || typeof v._cachedData.readingState !== "object") {
            v._cachedData.readingState = { version: 1, books: {}, readingLog: {} };
          }
          if (!v._cachedData.readingState.books || typeof v._cachedData.readingState.books !== "object") {
            v._cachedData.readingState.books = {};
          }
          v._cachedData.readingState.books[cleanSlug] = Object.assign({}, entry);
        }
      }
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_READER)) {
        const rv = leaf?.view;
        if (rv && rv.bookSlug === cleanSlug) {
          rv.highlights = Array.isArray(entry.highlights) ? entry.highlights.slice() : rv.highlights;
          rv.actionItems = Array.isArray(entry.actionItems) ? entry.actionItems.slice() : [];
          rv.updateTopBarCounts?.();
          if (rv.drawerEl && rv.drawerOpen) rv.buildDrawer?.(rv.drawerEl);
        }
      }
    } catch (_) {}

    return entry;
  },

  async addQuoteToBook(bookMeta = {}, quote = {}) {
    const cleanText = String(quote?.text || "").replace(/\s+/g, " ").trim();
    if (!cleanText) return null;
    const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const meta = Object.assign({}, bookMeta || {});
    if (!meta.slug) meta.slug = CORE.slugifyBookKey(meta.title || meta.vault_note_path || "book");
    const chapterTitle = String(quote?.chapterTitle || quote?.chapterLabel || "").trim();
    const cleanNote = String(quote?.note || "").trim();
    const color = String(quote?.color || "amber").trim() || "amber";

    const hlObj = {
      id: quote?.id || `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: cleanText,
      note: cleanNote,
      clearNote: Boolean(quote?.clearNote),
      chapterTitle,
      chapterIndex: Number.isInteger(quote?.chapterIndex) ? quote.chapterIndex : 0,
      color,
      created: today,
      source: quote?.source || "manual",
    };

    const noteFile = await this.ensureSmartBookNote(meta);
    if (noteFile) {
      meta.vault_note_path = noteFile.path;
      this.recordSelfWrite(noteFile.path);
      await this.app.vault.process(noteFile, (md) => EPUB_CORE.appendQuoteToBookNote(md, hlObj, chapterTitle));
    }

    await this.updateBookReadingState(meta.slug, meta, (_state, entry) => {
      const normNew = EPUB_CORE.cleanQuoteDisplayText(cleanText).toLowerCase();
      const idx = entry.highlights.findIndex(
        (h) => h && EPUB_CORE.cleanQuoteDisplayText(h.text || "").toLowerCase() === normNew
      );
      if (idx >= 0) {
        if (cleanNote) entry.highlights[idx].note = cleanNote;
        else if (quote?.clearNote === true) entry.highlights[idx].note = "";
        if (chapterTitle && !entry.highlights[idx].chapterTitle) entry.highlights[idx].chapterTitle = chapterTitle;
      } else {
        const storedHl = Object.assign({}, hlObj);
        delete storedHl.clearNote;
        entry.highlights.unshift(storedHl);
      }
    });

    const changedPaths = [READING_STATE_PATH];
    if (noteFile?.path) changedPaths.push(noteFile.path);
    await this.dispatchMutation({ paths: changedPaths });
    if (noteFile?.path) this.syncAllMarkdownLeaves(noteFile.path);
    return { highlight: hlObj, notePath: noteFile?.path || "" };
  },

  async removeQuoteFromBook(bookMeta = {}, quoteTextOrObj = "") {
    const qText = typeof quoteTextOrObj === "string" ? quoteTextOrObj : String(quoteTextOrObj?.text || "");
    const qId = typeof quoteTextOrObj === "object" ? String(quoteTextOrObj?.id || "") : "";
    const normTarget = EPUB_CORE.cleanQuoteDisplayText(qText).toLowerCase();
    if (!normTarget && !qId) return false;

    const meta = Object.assign({}, bookMeta || {});
    if (!meta.slug) meta.slug = CORE.slugifyBookKey(meta.title || meta.vault_note_path || "book");
    const changedPaths = [READING_STATE_PATH];

    await this.updateBookReadingState(meta.slug, meta, (_state, entry) => {
      entry.highlights = entry.highlights.filter((h) => {
        if (!h) return false;
        if (qId && h.id === qId) return false;
        if (normTarget && EPUB_CORE.cleanQuoteDisplayText(h.text || "").toLowerCase() === normTarget) return false;
        return true;
      });
    });

    const notePath = meta.vault_note_path || "";
    const noteFile = notePath ? this.app.vault.getAbstractFileByPath(notePath) : null;
    if (noteFile && qText) {
      this.recordSelfWrite(noteFile.path);
      await this.app.vault.process(noteFile, (md) => EPUB_CORE.removeQuoteFromBookNote(md, qText));
      changedPaths.push(noteFile.path);
    }

    await this.dispatchMutation({ paths: changedPaths });
    if (noteFile?.path) this.syncAllMarkdownLeaves(noteFile.path);
    return true;
  },

  async createActionItemFromHighlight(bookMeta = {}, opts = {}) {
    const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const meta = Object.assign({}, bookMeta || {});
    const bookTitle = String(meta.title || opts?.bookTitle || "Book").trim() || "Book";
    if (!meta.slug) meta.slug = CORE.slugifyBookKey(bookTitle);

    const quoteText = String(opts?.quoteText || "").replace(/\s+/g, " ").trim();
    const rawAction = String(opts?.actionText || "").replace(/\s+/g, " ").trim();
    const fallbackDraft = quoteText
      ? quoteText.length > 96
        ? `${quoteText.slice(0, 93).trim()}…`
        : quoteText
      : "";
    const actionText = rawAction || fallbackDraft;
    if (!actionText) return null;

    const scheduleToday = opts?.scheduleToday !== false;
    const dueDate = scheduleToday ? today : "";
    const chapterLabel = String(opts?.chapterLabel || "").trim();
    const highlightId = String(opts?.highlightId || "").trim();
    const changedPaths = [READING_STATE_PATH];

    // 1. Write to Book Note ### ⚡ Action Items (auto-scanned into Atelier Tasks & Calendar!)
    const noteFile = await this.ensureSmartBookNote(meta);
    if (noteFile) {
      meta.vault_note_path = noteFile.path;
      this.recordSelfWrite(noteFile.path);
      await this.app.vault.process(noteFile, (md) =>
        EPUB_CORE.appendActionItemToBookNote(md, actionText, {
          quoteText,
          chapterLabel,
          dueDate,
          todayStr: today,
        })
      );
      changedPaths.push(noteFile.path);
    }

    // 2. Mark source highlight & store action item in reading-state.json
    const actionId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await this.updateBookReadingState(meta.slug, meta, (_state, entry) => {
      const normQ = quoteText ? EPUB_CORE.cleanQuoteDisplayText(quoteText).toLowerCase() : "";
      if (highlightId || normQ) {
        const hl = entry.highlights.find(
          (h) =>
            h &&
            ((highlightId && h.id === highlightId) ||
              (normQ && EPUB_CORE.cleanQuoteDisplayText(h.text || "").toLowerCase() === normQ))
        );
        if (hl) {
          hl.isActionItem = true;
          hl.actionText = actionText;
          hl.actionDone = false;
        }
      }
      const normAct = actionText.toLowerCase();
      const dup = entry.actionItems.find((a) => a && !a.done && String(a.text || "").trim().toLowerCase() === normAct);
      if (!dup) {
        entry.actionItems.unshift({
          id: actionId,
          text: actionText,
          quoteText,
          chapterLabel,
          highlightId,
          done: false,
          dueDate,
          created: today,
        });
      }
    });

    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)) {
      leaf.view?._justAddedTexts?.add(actionText.toLowerCase());
    }

    await this.dispatchMutation({ paths: changedPaths });
    if (noteFile?.path) this.syncAllMarkdownLeaves(noteFile.path);
    if (!opts?.silent) {
      new Notice(scheduleToday ? `Action item added to ${bookTitle} & Today's Tasks` : `Action item added to ${bookTitle}`);
    }
    return { id: actionId, text: actionText, dueDate, notePath: noteFile?.path || "" };
  },

  async toggleBookActionItem(bookMeta = {}, item = {}) {
    const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const meta = Object.assign({}, bookMeta || {});
    if (!meta.slug) meta.slug = CORE.slugifyBookKey(meta.title || meta.vault_note_path || "book");
    const targetClean = String(item?.cleanText || item?.text || "").trim().toLowerCase();
    const nextDone = !Boolean(item?.done);
    const changedPaths = [READING_STATE_PATH];

    const notePath = meta.vault_note_path || "";
    const noteFile = notePath ? this.app.vault.getAbstractFileByPath(notePath) : null;
    if (noteFile) {
      this.recordSelfWrite(noteFile.path);
      await this.app.vault.process(noteFile, (md) => EPUB_CORE.toggleBookActionItemInNote(md, item, today));
      changedPaths.push(noteFile.path);
    }

    await this.updateBookReadingState(meta.slug, meta, (_state, entry) => {
      for (const a of entry.actionItems) {
        if (!a) continue;
        if ((item?.id && a.id === item.id) || (targetClean && String(a.text || "").trim().toLowerCase() === targetClean)) {
          a.done = nextDone;
          a.completedAt = nextDone ? today : "";
        }
      }
      for (const h of entry.highlights) {
        if (!h || !h.isActionItem) continue;
        if (
          (item?.highlightId && h.id === item.highlightId) ||
          (targetClean && String(h.actionText || "").trim().toLowerCase() === targetClean)
        ) {
          h.actionDone = nextDone;
        }
      }
    });

    await this.dispatchMutation({ paths: changedPaths });
    if (noteFile?.path) this.syncAllMarkdownLeaves(noteFile.path);
    return nextDone;
  },

  async createTaskFromQuote(quoteText, bookTitle = "Book", opts = null) {
    const today = window.moment().format("YYYY-MM-DD");
    const vp = CORE.getVaultPaths(this.app, this.settings);
    const { file, path: dailyPath } = await this.ensureDailyNote(today, { vp, skipPlaceholderTask: true });
    this.recordSelfWrite(dailyPath);
    const snippet = quoteText.length > 90 ? `${quoteText.slice(0, 87)}...` : quoteText;
    const taskTitle = `Apply from ${bookTitle}: ${snippet}`;
    const line = `- [ ] ${taskTitle} [due::${today}] [created::${today}]`;
    await this.app.vault.process(file, (d) =>
      typeof CORE.insertTaskIntoDailyMarkdown === "function"
        ? CORE.insertTaskIntoDailyMarkdown(d, line)
        : `${d}${d.endsWith("\n") || !d ? "" : "\n"}${line}\n`
    );
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)) {
      leaf.view?._justAddedTexts?.add(taskTitle.toLowerCase());
    }
    if (opts && opts.bookMeta) {
      await this.createActionItemFromHighlight(opts.bookMeta, {
        actionText: opts.actionText || snippet,
        quoteText,
        chapterLabel: opts.chapterLabel || "",
        highlightId: opts.highlightId || "",
        scheduleToday: true,
        silent: true,
      }).catch(() => {});
    }
    await this.dispatchMutation({ paths: [dailyPath] });
    new Notice(`Added to Today's Tasks from ${bookTitle}`);
  },

  async createScriptIdeaFromQuote(quoteText, bookTitle = "Book", chapterLabel = "") {
    const bookName = String(bookTitle || "Book").replace(/[\\/:*?"<>|]+/g, "").trim();
    const today = window.moment().format("YYYY-MM-DD");
    const vp = CORE.getVaultPaths(this.app, this.settings);
    const defaultChannel = CORE.getDefaultChannelId(this.settings);
    const slug =
      quoteText
        .replace(/[^a-zA-Z0-9 ]+/g, "")
        .trim()
        .split(/\s+/)
        .slice(0, 6)
        .join(" ") || `Idea from ${bookName}`;
    const folder = CORE.resolveCanonicalScriptFolder(defaultChannel, "longform", {
      channels: this.settings.channels,
      vp,
    });
    await this.app.vault.adapter.mkdir(folder).catch(() => {});
    const scriptPath = `${folder}/${slug}.md`;
    let file = this.app.vault.getAbstractFileByPath(scriptPath);
    if (!file) {
      this.recordSelfWrite(scriptPath);
      const content = [
        "---",
        `channel: ${defaultChannel}`,
        "status: idea",
        "format: longform",
        'due: ""',
        'storyboard: ""',
        "pinned: false",
        `created: "${today}"`,
        `source_book: "${bookName}"`,
        "---",
        "",
        `# ${slug}`,
        "",
        "## Spark Quote",
        `> [!quote] ${bookName}${chapterLabel ? ` — ${chapterLabel}` : ""}`,
        `> ${quoteText}`,
        "",
        "## Visual Hook / Angle",
        "- ",
        "",
      ].join("\n");
      file = await this.app.vault.create(scriptPath, content);
    }
    await this.dispatchMutation({
      paths: [scriptPath],
      pulseKey: `script:${scriptPath}`,
      fmPatches: {
        [scriptPath]: {
          channel: defaultChannel,
          status: "idea",
          format: "longform",
          due: "",
          storyboard: "",
          pinned: false,
          created: today,
        },
      },
    });
    new Notice(`Script seed created: ${slug}`);
  },

  renderLegacyUpgradeBanner(containerEl, file, legacyInfo) {
    if (!containerEl) return;
    const existing = containerEl.querySelector?.(":scope > .at-legacy-banner");
    const shouldShow = Boolean(
      legacyInfo &&
        legacyInfo.hasLegacy &&
        file &&
        file.path &&
        !this._dismissedLegacyPaths.has(file.path)
    );
    if (!shouldShow) {
      if (existing) existing.remove();
      return;
    }
    const countStr = String(legacyInfo.count || 1);
    if (existing && existing.dataset.legacyPath === file.path && existing.dataset.legacyCount === countStr) {
      return;
    }
    if (existing) existing.remove();

    const preset = this.getActivePaletteTokens();
    const banner = document.createElement("div");
    banner.className = "at-legacy-banner";
    banner.dataset.legacyPath = file.path;
    banner.dataset.legacyCount = countStr;
    banner.style.setProperty("--at-accent", preset.accent);
    banner.style.setProperty("--at-accent-soft", preset.soft);

    const lead = document.createElement("div");
    lead.className = "at-lb-lead";
    const icoWrap = document.createElement("span");
    icoWrap.className = "at-lb-ico";
    if (typeof mountAtIcon === "function") {
      mountAtIcon(icoWrap, "upgrade", { size: 13.5, accent: true });
    }
    lead.appendChild(icoWrap);

    const kicker = document.createElement("span");
    kicker.className = "at-lb-kicker";
    kicker.textContent = "LEGACY VAULT BLOCKS";
    lead.appendChild(kicker);

    const copy = document.createElement("span");
    copy.className = "at-lb-copy";
    const blkWord = legacyInfo.count === 1 ? "block" : "blocks";
    copy.textContent = `${legacyInfo.count} legacy dataview/button ${blkWord} — preview a safe, backed-up upgrade.`;
    lead.appendChild(copy);
    banner.appendChild(lead);

    const acts = document.createElement("div");
    acts.className = "at-lb-actions";

    const cta = document.createElement("button");
    cta.type = "button";
    cta.className = "at-lb-cta";
    cta.title = "Open dry-run ObsiBrain → Native Atelier Migrator (automatic backup in 4-archives/obsibrain-backup/)";
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(cta, "arrow-right", "Upgrade to Native Atelier", { iconPos: "right", size: 13 });
    } else {
      cta.textContent = "Upgrade to Native Atelier →";
    }
    cta.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const studioView = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view || { app: this.app, plugin: this };
      new AtelierObsiBrainMigratorModal(this.app, studioView).open();
    });
    acts.appendChild(cta);

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "at-lb-dismiss";
    dismissBtn.setAttribute("aria-label", "Dismiss upgrade banner for this session");
    dismissBtn.title = "Dismiss for this session";
    if (typeof mountAtIcon === "function") {
      mountAtIcon(dismissBtn, "close", { size: 12.5 });
    } else {
      dismissBtn.textContent = "×";
    }
    dismissBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._dismissedLegacyPaths.add(file.path);
      banner.remove();
    });
    acts.appendChild(dismissBtn);
    banner.appendChild(acts);

    const viewContent = containerEl.querySelector?.(":scope > .view-content");
    if (viewContent) containerEl.insertBefore(banner, viewContent);
    else containerEl.prepend(banner);
  },

  renderBookNoteCompanionBar(containerEl, file, rawMd, fm = {}) {
    if (!containerEl) return;
    const existing = containerEl.querySelector?.(":scope > .at-book-note-bar");
    const p = String(file?.path || "");
    const pLower = p.toLowerCase();
    const isExcluded =
      !p ||
      pLower.endsWith("/my bookshelf.md") ||
      pLower === "my bookshelf.md" ||
      pLower.startsWith("3-resources/integrations/synced/") ||
      pLower.startsWith("4-archives/");
    if (!file || isExcluded) {
      if (existing) existing.remove();
      return;
    }

    const md = String(rawMd || "").replace(/\r\n/g, "\n");
    const descMatch = md.match(/^##\s+Description[ \t]*(?:\n|$)([\s\S]*?)(?=^#{1,6}\s+|$(?![\s\S]))/m);
    const hasDesc = Boolean(descMatch && descMatch[1].replace(/\s+/g, " ").trim().length > 0);
    const quotesCount = typeof EPUB_CORE.parseBookNoteQuotes === "function" ? EPUB_CORE.parseBookNoteQuotes(md).length : 0;
    const actionItems = typeof EPUB_CORE.parseBookActionItems === "function" ? EPUB_CORE.parseBookActionItems(md) : [];
    const openActionsCount = actionItems.filter((a) => !a.done).length;
    const sig = `${file.path}|${hasDesc ? 1 : 0}|${quotesCount}|${openActionsCount}/${actionItems.length}`;

    // Preserve active inline composer while user is typing in this note!
    if (existing && existing.dataset.bookBarPath === file.path) {
      if (existing.querySelector(".at-bnb-drawer.is-open")) {
        const metaEl = existing.querySelector(".at-bnb-meta");
        if (metaEl) {
          const bits = [];
          if (quotesCount > 0) bits.push(`${quotesCount} ${quotesCount === 1 ? "quote" : "quotes"}`);
          if (actionItems.length > 0) bits.push(`${openActionsCount} open ${openActionsCount === 1 ? "action" : "actions"}`);
          metaEl.textContent = bits.length ? bits.join(" · ") : hasDesc ? "Summary ready" : "No summary";
        }
        return;
      }
      if (existing.dataset.bookBarSig === sig) return;
    }
    if (existing) existing.remove();

    const rawTitle = String(fm.title || "").trim() || file.basename.split(/\s+[—–-]\s+/)[0] || file.basename;
    const rawAuthor = Array.isArray(fm.author)
      ? fm.author
          .map((a) => String(a || "").replace(/^["']+|["']+$/g, "").trim())
          .filter(Boolean)
          .join(", ")
      : String(fm.author || "")
          .replace(/^["']+|["']+$/g, "")
          .trim();
    const rawIsbn = String(fm.isbn || "").trim();
    const slug = String(fm.book_slug || "").trim() || CORE.slugifyBookKey(rawTitle || file.basename);

    // Resolve linked local EPUB/PDF if present
    let localBookPath = String(fm.epub_path || "").trim();
    if (localBookPath && !this.app.vault.getAbstractFileByPath(localBookPath)) {
      localBookPath = "";
    }
    if (!localBookPath && typeof CORE.suggestMatchingBookFiles === "function") {
      const allFiles = (this.app.vault.getFiles?.() || [])
        .filter((f) => /\.(epub|pdf)$/i.test(f.path))
        .map((f) => ({ path: f.path, basename: f.basename }));
      const matches = CORE.suggestMatchingBookFiles({ title: rawTitle, author: rawAuthor, slug }, allFiles, 1);
      if (matches.length > 0 && matches[0].score >= 85) {
        localBookPath = matches[0].path;
      }
    }

    const bookMeta = {
      slug,
      title: rawTitle,
      author: rawAuthor,
      isbn: rawIsbn,
      vault_note_path: file.path,
      local_epub_path: localBookPath,
      local_path: localBookPath,
    };

    const preset = this.getActivePaletteTokens();
    const bar = document.createElement("div");
    bar.className = "at-book-note-bar";
    bar.dataset.bookBarPath = file.path;
    bar.dataset.bookBarSig = sig;
    bar.style.setProperty("--at-accent", preset.accent);
    bar.style.setProperty("--at-accent-soft", preset.soft);

    const row = document.createElement("div");
    row.className = "at-bnb-row";
    bar.appendChild(row);

    const lead = document.createElement("div");
    lead.className = "at-bnb-lead";
    const ico = document.createElement("span");
    ico.className = "at-bnb-ico";
    if (typeof mountAtIcon === "function") mountAtIcon(ico, "book", { size: 12, accent: true });
    lead.appendChild(ico);

    if (rawAuthor) {
      const kicker = document.createElement("span");
      kicker.className = "at-bnb-kicker";
      kicker.textContent = rawAuthor;
      lead.appendChild(kicker);
    }

    const metaEl = document.createElement("span");
    metaEl.className = "at-bnb-meta";
    const metaBits = [];
    if (quotesCount > 0) metaBits.push(`${quotesCount} ${quotesCount === 1 ? "quote" : "quotes"}`);
    if (actionItems.length > 0) metaBits.push(`${openActionsCount} open ${openActionsCount === 1 ? "action" : "actions"}`);
    metaEl.textContent = metaBits.length ? metaBits.join(" · ") : hasDesc ? "Summary ready" : "No summary";
    lead.appendChild(metaEl);
    row.appendChild(lead);

    const acts = document.createElement("div");
    acts.className = "at-bnb-actions";
    row.appendChild(acts);

    const drawerHost = document.createElement("div");
    drawerHost.className = "at-bnb-drawer";
    bar.appendChild(drawerHost);

    let activeDrawer = "";
    const closeDrawer = () => {
      activeDrawer = "";
      drawerHost.classList.remove("is-open");
      drawerHost.replaceChildren();
    };

    // 1. Fetch / Refresh Summary
    const sumBtn = document.createElement("button");
    sumBtn.type = "button";
    sumBtn.className = `at-bnb-btn${hasDesc ? "" : " is-accent"}`;
    sumBtn.dataset.action = "note-fetch-summary";
    sumBtn.title = "Fetch book summary from Apple Books, Open Library & Wikipedia";
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(sumBtn, hasDesc ? "sync" : "download", hasDesc ? "Refresh Summary" : "Fetch Summary", { size: 12, accent: !hasDesc });
    } else {
      sumBtn.textContent = hasDesc ? "Refresh Summary" : "Fetch Summary";
    }
    let hasSummaryNow = hasDesc;
    sumBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      sumBtn.disabled = true;
      if (typeof setAtButtonContent === "function") setAtButtonContent(sumBtn, "sync", "Fetching…", { size: 12 });
      else sumBtn.textContent = "Fetching…";
      try {
        const res = await this.fetchBookMetadataFromApis({
          title: rawTitle,
          author: rawAuthor,
          isbn: rawIsbn,
        });
        const desc = res?.metadata?.description || "";
        if (!desc) {
          new Notice(res?.error || `No summary found for "${rawTitle}".`);
        } else {
          this.recordSelfWrite(file.path);
          await this.app.vault.process(file, (cur) => EPUB_CORE.upsertBookDescriptionInNote(cur, desc));
          await this.updateBookMetadata(slug, {
            description: desc,
            vault_note_path: file.path,
            ...(res.metadata.publisher ? { publisher: res.metadata.publisher } : {}),
            ...(res.metadata.isbn ? { isbn: res.metadata.isbn } : {}),
          });
          hasSummaryNow = true;
          sumBtn.classList.remove("is-accent");
          const nextBits = [];
          if (quotesCount > 0) nextBits.push(`${quotesCount} ${quotesCount === 1 ? "quote" : "quotes"}`);
          if (actionItems.length > 0) {
            nextBits.push(`${openActionsCount} open ${openActionsCount === 1 ? "action" : "actions"}`);
          }
          metaEl.textContent = nextBits.length ? nextBits.join(" · ") : "Summary ready";
          bar.dataset.bookBarSig = `${file.path}|1|${quotesCount}|${openActionsCount}/${actionItems.length}`;
          await this.dispatchMutation({ paths: [file.path] });
          new Notice(`Summary saved to "${rawTitle}"`);
          this.syncAllMarkdownLeaves(file.path);
        }
      } catch (err) {
        new Notice(`Could not fetch summary: ${err?.message || err}`);
      } finally {
        sumBtn.disabled = false;
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(sumBtn, hasSummaryNow ? "sync" : "download", hasSummaryNow ? "Refresh Summary" : "Fetch Summary", {
            size: 12,
            accent: !hasSummaryNow,
          });
        } else {
          sumBtn.textContent = hasSummaryNow ? "Refresh Summary" : "Fetch Summary";
        }
      }
    });
    acts.appendChild(sumBtn);

    // 2. + Add Quote (inline infinite quote composer)
    const addQBtn = document.createElement("button");
    addQBtn.type = "button";
    addQBtn.className = "at-bnb-btn";
    addQBtn.dataset.action = "note-add-quote";
      if (typeof setAtButtonContent === "function") setAtButtonContent(addQBtn, "plus", "Quote", { size: 11.5 });
      else addQBtn.textContent = "+ Quote";
    addQBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activeDrawer === "quote") {
        closeDrawer();
        return;
      }
      activeDrawer = "quote";
      drawerHost.replaceChildren();
      drawerHost.classList.add("is-open");

      const form = document.createElement("div");
      form.className = "at-bnb-form";
      const qTa = document.createElement("textarea");
      qTa.className = "at-bnb-ta";
      qTa.rows = 2;
      qTa.placeholder = "Paste or type a memorable quote… (Cmd/Ctrl+Enter to add)";
      form.appendChild(qTa);

      const subRow = document.createElement("div");
      subRow.className = "at-bnb-subrow";
      const chInp = document.createElement("input");
      chInp.className = "at-bnb-inp";
      chInp.type = "text";
      chInp.placeholder = "Chapter / Page (optional)";
      const noteInp = document.createElement("input");
      noteInp.className = "at-bnb-inp";
      noteInp.type = "text";
      noteInp.placeholder = "Your note or reflection (optional)";
      subRow.appendChild(chInp);
      subRow.appendChild(noteInp);

      const submitBtn = document.createElement("button");
      submitBtn.type = "button";
      submitBtn.className = "at-bnb-btn is-accent";
      submitBtn.textContent = "Add Quote";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "at-bnb-btn is-ghost";
      cancelBtn.textContent = "Done";
      cancelBtn.addEventListener("click", closeDrawer);

      subRow.appendChild(submitBtn);
      subRow.appendChild(cancelBtn);
      form.appendChild(subRow);
      drawerHost.appendChild(form);

      const commitQuote = async () => {
        const text = qTa.value.trim();
        if (!text) {
          qTa.focus();
          return;
        }
        submitBtn.disabled = true;
        try {
          await this.addQuoteToBook(bookMeta, {
            text,
            chapterTitle: chInp.value.trim(),
            note: noteInp.value.trim(),
          });
          qTa.value = "";
          noteInp.value = "";
          new Notice("Quote block added.");
          qTa.focus();
        } finally {
          submitBtn.disabled = false;
        }
      };
      submitBtn.addEventListener("click", commitQuote);
      qTa.addEventListener("keydown", (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
          ev.preventDefault();
          commitQuote();
        } else if (ev.key === "Escape") {
          closeDrawer();
        }
      });
      setTimeout(() => qTa.focus(), 20);
    });
    acts.appendChild(addQBtn);

    // 3. + Action Item (inline action item composer)
    const addActBtn = document.createElement("button");
    addActBtn.type = "button";
    addActBtn.className = "at-bnb-btn";
    addActBtn.dataset.action = "note-add-action";
      if (typeof setAtButtonContent === "function") setAtButtonContent(addActBtn, "task", "Action", { size: 11.5 });
      else addActBtn.textContent = "+ Action";
    addActBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activeDrawer === "action") {
        closeDrawer();
        return;
      }
      activeDrawer = "action";
      drawerHost.replaceChildren();
      drawerHost.classList.add("is-open");

      const form = document.createElement("div");
      form.className = "at-bnb-form";
      const subRow = document.createElement("div");
      subRow.className = "at-bnb-subrow";
      const actInp = document.createElement("input");
      actInp.className = "at-bnb-inp is-wide";
      actInp.type = "text";
      actInp.placeholder = "Action item to apply from this book…";

      let dueToday = true;
      const dueBtn = document.createElement("button");
      dueBtn.type = "button";
      dueBtn.className = "at-due-today-pill is-on";
      dueBtn.setAttribute("aria-pressed", "true");
      dueBtn.textContent = "Due Today";
      dueBtn.addEventListener("click", () => {
        dueToday = !dueToday;
        dueBtn.classList.toggle("is-on", dueToday);
        dueBtn.setAttribute("aria-pressed", dueToday ? "true" : "false");
      });

      const addB = document.createElement("button");
      addB.type = "button";
      addB.className = "at-bnb-btn is-accent";
      addB.textContent = "Add";

      const cancelB = document.createElement("button");
      cancelB.type = "button";
      cancelB.className = "at-bnb-btn is-ghost";
      cancelB.textContent = "Done";
      cancelB.addEventListener("click", closeDrawer);

      subRow.appendChild(actInp);
      subRow.appendChild(dueBtn);
      subRow.appendChild(addB);
      subRow.appendChild(cancelB);
      form.appendChild(subRow);
      drawerHost.appendChild(form);

      const commitAction = async () => {
        const val = actInp.value.trim();
        if (!val) {
          actInp.focus();
          return;
        }
        addB.disabled = true;
        try {
          await this.createActionItemFromHighlight(bookMeta, {
            actionText: val,
            scheduleToday: dueToday,
          });
          actInp.value = "";
          actInp.focus();
        } finally {
          addB.disabled = false;
        }
      };
      addB.addEventListener("click", commitAction);
      actInp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          commitAction();
        } else if (ev.key === "Escape") {
          closeDrawer();
        }
      });
      setTimeout(() => actInp.focus(), 20);
    });
    acts.appendChild(addActBtn);

    // 4. Open EPUB / PDF (when matched local book exists)
    if (localBookPath) {
      const isPdf = /\.pdf$/i.test(localBookPath);
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "at-bnb-btn";
      openBtn.dataset.action = "note-open-book";
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(openBtn, "arrow-up-right", isPdf ? "Open PDF" : "Open EPUB", { iconPos: "right", size: 11.5 });
      } else {
        openBtn.textContent = isPdf ? "Open PDF" : "Open EPUB";
      }
      openBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isPdf) {
          const pdfFile = this.app.vault.getAbstractFileByPath(localBookPath);
          if (pdfFile) await this.app.workspace.getLeaf("tab").openFile(pdfFile);
        } else {
          await this.openEpubBook(bookMeta);
        }
      });
      acts.appendChild(openBtn);
    }

    const viewContent = containerEl.querySelector?.(":scope > .view-content");
    if (viewContent) containerEl.insertBefore(bar, viewContent);
    else containerEl.prepend(bar);
  },

  // ==========================================================================
  // 4. NOTION-STYLE NOTE COVER ENGINE, VAULT UPLOADS & COVER PICKER MODAL
  // ==========================================================================

  resolveCoverSource(rawCover, coverPosition = 50) {
    const clean = typeof CORE.cleanCoverValue === "function"
      ? CORE.cleanCoverValue(rawCover)
      : String(rawCover || "").replace(/^["'\[\]!]+/, "").replace(/["'\]]+$/, "").trim();
    const position = typeof CORE.parseCoverPosition === "function"
      ? CORE.parseCoverPosition(coverPosition)
      : 50;
    if (!clean) return { kind: "none", cssBackground: "", imgUrl: "", position, raw: "", vaultPath: "" };

    const gradCss = typeof CORE.getCoverGradientCss === "function" ? CORE.getCoverGradientCss(clean) : "";
    if (gradCss) {
      return { kind: "gradient", cssBackground: gradCss, imgUrl: "", position, raw: clean, vaultPath: "" };
    }

    if (/^https?:\/\//i.test(clean) || /^data:image\//i.test(clean)) {
      return { kind: "image", cssBackground: `url("${clean}")`, imgUrl: clean, position, raw: clean, vaultPath: "" };
    }

    const candidates = [clean, `assets/covers/${clean}`, `assets/images/${clean}`, `3-resources/Media/${clean}`];
    for (const cand of candidates) {
      const f = this.app?.vault?.getAbstractFileByPath?.(cand);
      if (f && typeof f.extension === "string") {
        const resUrl = this.app.vault.getResourcePath(f);
        if (resUrl) {
          return { kind: "image", cssBackground: `url("${resUrl}")`, imgUrl: resUrl, position, raw: clean, vaultPath: f.path };
        }
      }
    }

    // Fallback: resolve wikilink or bare filename anywhere in vault
    const linkDest = this.app?.metadataCache?.getFirstLinkpathDest?.(clean, "");
    if (linkDest && typeof linkDest.extension === "string") {
      const resUrl = this.app.vault.getResourcePath(linkDest);
      if (resUrl) {
        return { kind: "image", cssBackground: `url("${resUrl}")`, imgUrl: resUrl, position, raw: clean, vaultPath: linkDest.path };
      }
    }

    const lowerBase = clean.split("/").pop().toLowerCase();
    if (lowerBase && typeof this.app?.vault?.getFiles === "function") {
      const hit = this.app.vault.getFiles().find((f) => f && f.name && f.name.toLowerCase() === lowerBase);
      if (hit) {
        const resUrl = this.app.vault.getResourcePath(hit);
        if (resUrl) {
          return { kind: "image", cssBackground: `url("${resUrl}")`, imgUrl: resUrl, position, raw: clean, vaultPath: hit.path };
        }
      }
    }

    return { kind: "none", cssBackground: "", imgUrl: "", position, raw: clean, vaultPath: "" };
  },

  async uploadCoverFileToVault(fileObj, slugHint = "cover") {
    if (!fileObj) return "";
    const origName = String(fileObj.name || "cover.jpg");
    const extM = origName.match(/\.(jpg|jpeg|png|webp|avif|gif)$/i);
    const ext = extM ? extM[0].toLowerCase() : ".jpg";
    const safeSlug = String(slugHint || "cover")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "cover";
    const relPath = `assets/covers/${safeSlug}-${Date.now().toString(36)}${ext}`;
    await this.app.vault.adapter.mkdir("assets").catch(() => {});
    await this.app.vault.adapter.mkdir("assets/covers").catch(() => {});
    const buf = await fileObj.arrayBuffer();
    if (typeof this.app.vault.createBinary === "function") {
      await this.app.vault.createBinary(relPath, buf);
    } else {
      await this.app.vault.adapter.writeBinary(relPath, buf);
    }
    return relPath;
  },

  async setNoteCover(fileOrPath, coverValue, coverPosition = 50, opts = {}) {
    const file =
      typeof fileOrPath === "string"
        ? this.app?.vault?.getAbstractFileByPath?.(fileOrPath)
        : fileOrPath;
    if (!file || !file.path) return false;
    const cleanVal = typeof CORE.cleanCoverValue === "function"
      ? CORE.cleanCoverValue(coverValue)
      : String(coverValue || "").trim();
    const pos = typeof CORE.parseCoverPosition === "function"
      ? CORE.parseCoverPosition(coverPosition)
      : 50;
    const defaults = CORE.COVER_FRAMING_DEFAULTS || { gap: 268, fade: 58, ambient: 28, dim: 18 };
    const hasFraming = opts && opts.framing && typeof opts.framing === "object";
    const framing = hasFraming && typeof CORE.parseCoverFraming === "function"
      ? CORE.parseCoverFraming({
          cover_gap: opts.framing.gap,
          cover_fade: opts.framing.fade,
          cover_ambient: opts.framing.ambient,
          cover_dim: opts.framing.dim,
        })
      : null;

    this.recordSelfWrite(file.path);
    if (this.app.fileManager?.processFrontMatter) {
      await this.app.fileManager.processFrontMatter(file, (fm) => {
        if (cleanVal) {
          fm.cover = cleanVal;
          if (pos !== 50) fm.cover_position = pos;
          else delete fm.cover_position;
          if (framing) {
            if (framing.gap !== defaults.gap) fm.cover_gap = framing.gap;
            else delete fm.cover_gap;
            if (framing.fade !== defaults.fade) fm.cover_fade = framing.fade;
            else delete fm.cover_fade;
            if (framing.ambient !== defaults.ambient) fm.cover_ambient = framing.ambient;
            else delete fm.cover_ambient;
            if (framing.dim !== defaults.dim) fm.cover_dim = framing.dim;
            else delete fm.cover_dim;
          }
          if (fm.banner && fm.banner !== cleanVal) delete fm.banner;
        } else {
          delete fm.cover;
          delete fm.cover_position;
          delete fm.cover_gap;
          delete fm.cover_fade;
          delete fm.cover_ambient;
          delete fm.cover_dim;
          delete fm.banner;
          delete fm.banner_y;
        }
      });
    }

    const patch = {
      cover: cleanVal || "",
      cover_position: cleanVal ? pos : 50,
      banner: "",
    };
    if (!cleanVal) {
      patch.cover_gap = "";
      patch.cover_fade = "";
      patch.cover_ambient = "";
      patch.cover_dim = "";
    } else if (framing) {
      patch.cover_gap = framing.gap !== defaults.gap ? framing.gap : "";
      patch.cover_fade = framing.fade !== defaults.fade ? framing.fade : "";
      patch.cover_ambient = framing.ambient !== defaults.ambient ? framing.ambient : "";
      patch.cover_dim = framing.dim !== defaults.dim ? framing.dim : "";
    }
    await this.dispatchMutation({
      paths: [file.path],
      originView: opts.originView || null,
      pulseKey: opts.pulseKey || "",
      fmPatches: { [file.path]: patch },
    });
    this.syncAllMarkdownLeaves(file.path);
    this.syncCoverActionButtons(file.path, Boolean(cleanVal));
    if (typeof opts.onSaved === "function") {
      try {
        await opts.onSaved({ cover: cleanVal, coverPosition: pos, framing });
      } catch (_) {}
    }
    return true;
  },

  listVaultCoverCandidates() {
    const files = typeof this.app?.vault?.getFiles === "function" ? this.app.vault.getFiles() : [];
    const imgRe = /\.(jpg|jpeg|png|webp|avif|gif)$/i;
    let bookCoverIndex = null;
    if (typeof CORE.buildGalleryBookCoverIndex === "function") {
      const nativeBooksDir =
        String(this.settings?.nativeBooksPath || "3-resources/Books")
          .trim()
          .replace(/^\/+|\/+$/g, "") || "3-resources/Books";
      const mdFiles = typeof this.app?.vault?.getMarkdownFiles === "function" ? this.app.vault.getMarkdownFiles() : [];
      const bookNotes = [];
      for (const mf of mdFiles) {
        const mp = String(mf?.path || "").replace(/\\/g, "/");
        const fm = this.app?.metadataCache?.getFileCache?.(mf)?.frontmatter || {};
        if (
          mp.startsWith("3-resources/Books/") ||
          mp.startsWith(`${nativeBooksDir}/`) ||
          String(fm.type || "").toLowerCase() === "book"
        ) {
          bookNotes.push({
            title: fm.title ? String(fm.title) : mf.basename,
            basename: mf.basename,
            cover: fm.cover ? String(fm.cover) : "",
            localCoverImage: fm.localCoverImage ? String(fm.localCoverImage) : "",
            banner: fm.banner ? String(fm.banner) : "",
            path: mp,
          });
        }
      }
      bookCoverIndex = CORE.buildGalleryBookCoverIndex({
        books: bookNotes,
        extraBookDirs: ["3-resources/Books", nativeBooksDir],
      });
    }
    const items = [];
    for (const f of files) {
      if (!f || !f.path || !imgRe.test(f.path)) continue;
      if (typeof CORE.isExcludedSystemMediaPath === "function") {
        if (CORE.isExcludedSystemMediaPath(f.path)) continue;
      } else {
        const lpFallback = f.path.toLowerCase();
        if (lpFallback.startsWith("4-archives/") || lpFallback.includes(".obsidian/") || lpFallback.startsWith("3-resources/integrations/")) continue;
      }
      const lp = f.path.toLowerCase();
      const isBookOrBmThumb =
        typeof CORE.isExcludedCoverMediaPath === "function"
          ? CORE.isExcludedCoverMediaPath(f.path, bookCoverIndex, { includeGenericCoversDir: false })
          : lp.includes("book-covers/") || lp.includes("bookmark-covers/");
      const priority = lp.startsWith("assets/covers/")
        ? 0
        : isBookOrBmThumb
        ? 3
        : lp.startsWith("assets/images/") || lp.startsWith("3-resources/media/")
        ? 1
        : 2;
      items.push({
        path: f.path,
        name: f.basename || f.name,
        mtime: f.stat?.mtime || 0,
        priority,
        isBookOrBmThumb,
        url: this.app.vault.getResourcePath(f),
      });
    }
    items.sort((a, b) => a.priority - b.priority || b.mtime - a.mtime);
    return items;
  },

  openCoverPickerModal(fileOrPath, opts = {}) {
    const file =
      typeof fileOrPath === "string"
        ? this.app?.vault?.getAbstractFileByPath?.(fileOrPath)
        : fileOrPath;
    if (!file || !file.path) return;

    document.querySelectorAll("dialog.at-cover-picker-dialog").forEach((d) => {
      try { d.close?.(); } catch (_) {}
      d.remove();
    });

    const cachedFm = this.app?.metadataCache?.getFileCache?.(file)?.frontmatter || {};
    const hasCachedFm = Object.keys(cachedFm).filter((k) => k.toLowerCase() !== "position").length > 0;
    const fallbackFm = opts.fm && typeof opts.fm === "object" ? opts.fm : {};
    const ovFm = this.getFmOverride?.(file.path) || {};
    const effFm = Object.assign({}, hasCachedFm ? cachedFm : fallbackFm, ovFm);
    const noteTitle = opts.title || file.basename;
    const defaults = CORE.COVER_FRAMING_DEFAULTS || { gap: 268, fade: 58, ambient: 28, dim: 18 };
    let draftCover = String(
      opts.currentCover !== undefined
        ? opts.currentCover
        : effFm.cover || effFm.banner || effFm.localCoverImage || ""
    ).trim();
    let draftPos = typeof CORE.parseCoverPosition === "function"
      ? CORE.parseCoverPosition(opts.currentPosition !== undefined ? opts.currentPosition : effFm.cover_position ?? effFm["banner-y"] ?? effFm.banner_y)
      : 50;
    let draftFraming = typeof CORE.parseCoverFraming === "function"
      ? CORE.parseCoverFraming(effFm)
      : { ...defaults };
    let fineTuneOpen = Boolean(opts.focusFraming);
    let mobilePane = opts.focusFraming ? "framing" : "covers";
    const allVaultImgs = this.listVaultCoverCandidates();
    let activeTab =
      opts.initialTab ||
      (draftCover.startsWith("gradient:")
        ? "gradients"
        : /^https?:\/\//i.test(draftCover)
        ? "link"
        : allVaultImgs.length > 0
        ? "vault"
        : "gradients");
    let vaultQuery = "";

    const setSliderProgress = (inp, val, min, max) => {
      const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
      inp.style.setProperty("--at-slider-pct", `${pct.toFixed(1)}%`);
    };

    const dialog = document.createElement("dialog");
    dialog.className = "at-cover-picker-dialog";
    const headingId = `at-cp-heading-${Date.now().toString(36)}`;
    dialog.setAttribute("aria-labelledby", headingId);
    const preset = this.getActivePaletteTokens();
    dialog.style.setProperty("--at-accent", preset.accent);
    dialog.style.setProperty("--at-accent-soft", preset.soft);

    const closeDlg = () => {
      try { dialog.close?.(); } catch (_) {}
      dialog.remove();
    };
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      closeDlg();
    });
    // Light-dismiss only when both press AND release occur outside the dialog box
    // (prevents accidental close when finishing a slider or preview drag outside)
    let pressedOutside = false;
    const isOutsideDlg = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = isOutsideDlg(e);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutsideDlg(e)) closeDlg();
      pressedOutside = false;
    });

    const frame = document.createElement("div");
    frame.className = "at-cp-frame";
    dialog.appendChild(frame);

    // Compact Single-Row Header
    const head = document.createElement("div");
    head.className = "at-cp-head";
    const headLeft = document.createElement("div");
    headLeft.className = "at-cp-head-left";
    const dot = document.createElement("span");
    dot.className = "at-cp-head-dot";
    const h1 = document.createElement("h1");
    h1.id = headingId;
    h1.className = "at-cp-heading";
    h1.textContent = "Cover Studio";
    const sep = document.createElement("span");
    sep.className = "at-cp-head-sep";
    sep.setAttribute("aria-hidden", "true");
    sep.textContent = "/";
    const noteSub = document.createElement("span");
    noteSub.className = "at-cp-head-note";
    noteSub.textContent = noteTitle;
    noteSub.title = noteTitle;
    headLeft.appendChild(dot);
    headLeft.appendChild(h1);
    headLeft.appendChild(sep);
    headLeft.appendChild(noteSub);
    head.appendChild(headLeft);

    const closeB = document.createElement("button");
    closeB.type = "button";
    closeB.className = "at-cp-close-btn";
    closeB.setAttribute("aria-label", "Close cover studio");
    if (typeof mountAtIcon === "function") mountAtIcon(closeB, "close", { size: 14 });
    else closeB.textContent = "×";
    closeB.addEventListener("click", closeDlg);
    head.appendChild(closeB);
    frame.appendChild(head);

    // Mobile-only Pane Switcher (Covers | Framing) — hidden on desktop split layout
    const mobileSwitch = document.createElement("div");
    mobileSwitch.className = "at-cp-mobile-switch";
    const mCoversBtn = document.createElement("button");
    mCoversBtn.type = "button";
    mCoversBtn.className = "at-cp-ms-btn";
    mCoversBtn.textContent = "Browse Covers";
    const mFrameBtn = document.createElement("button");
    mFrameBtn.type = "button";
    mFrameBtn.className = "at-cp-ms-btn";
    mFrameBtn.textContent = "Framing & Style";
    mobileSwitch.appendChild(mCoversBtn);
    mobileSwitch.appendChild(mFrameBtn);
    frame.appendChild(mobileSwitch);

    // Adaptive Split Workspace: Left Live Stage + Right Full-Height Artwork Browser
    const workspace = document.createElement("div");
    workspace.className = "at-cp-workspace";
    frame.appendChild(workspace);

    const syncMobilePane = () => {
      workspace.dataset.mobilePane = mobilePane;
      mCoversBtn.classList.toggle("active", mobilePane === "covers");
      mFrameBtn.classList.toggle("active", mobilePane === "framing");
    };
    mCoversBtn.addEventListener("click", () => {
      mobilePane = "covers";
      syncMobilePane();
    });
    mFrameBtn.addEventListener("click", () => {
      mobilePane = "framing";
      fineTuneOpen = true;
      syncFineTuneState();
      syncMobilePane();
    });

    // -------- LEFT PANE: LIVE NOTE PREVIEW STAGE & FRAMING --------
    const stage = document.createElement("div");
    stage.className = "at-cp-stage";
    workspace.appendChild(stage);

    const previewBox = document.createElement("div");
    previewBox.className = "at-cp-preview";
    stage.appendChild(previewBox);

    // Direct vertical drag-to-reposition right on the preview canvas!
    let previewDragging = false;
    let dragStartY = 0;
    let dragStartPos = draftPos;
    previewBox.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const resolved = this.resolveCoverSource(draftCover, draftPos);
      if (resolved.kind !== "image") return;
      e.preventDefault();
      previewDragging = true;
      dragStartY = e.clientY;
      dragStartPos = draftPos;
      previewBox.classList.add("is-dragging");
      previewBox.setPointerCapture?.(e.pointerId);
      const onMove = (me) => {
        const dy = me.clientY - dragStartY;
        draftPos = Math.max(0, Math.min(100, Math.round(dragStartPos - dy * 0.55)));
        const coverEl = previewBox.querySelector(".at-cp-prev-cover");
        if (coverEl) coverEl.style.backgroundPosition = `center ${draftPos}%`;
        const hintEl = previewBox.querySelector(".at-cp-prev-drag-chip");
        if (hintEl) hintEl.textContent = `Focal · ${draftPos}%`;
        posValEl.textContent = `${draftPos}%`;
        posRange.value = String(draftPos);
        setSliderProgress(posRange, draftPos, 0, 100);
      };
      const onUp = () => {
        previewDragging = false;
        previewBox.classList.remove("is-dragging");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
    previewBox.addEventListener("dblclick", (e) => {
      if (e.target.closest("button")) return;
      const resolved = this.resolveCoverSource(draftCover, draftPos);
      if (resolved.kind !== "image" || draftPos === 50) return;
      draftPos = 50;
      renderPreview();
    });

    // Sleek single-line Focal Point bar (direct keyboard/slider complement to drag)
    const posRow = document.createElement("div");
    posRow.className = "at-cp-pos-row";
    const posLbl = document.createElement("span");
    posLbl.className = "at-cp-pos-lbl";
    posLbl.textContent = "Focal point";
    const posRange = document.createElement("input");
    posRange.type = "range";
    posRange.min = "0";
    posRange.max = "100";
    posRange.value = String(draftPos);
    posRange.className = "at-cp-slider at-cp-pos-slider";
    posRange.setAttribute("aria-label", "Cover vertical focal point");
    setSliderProgress(posRange, draftPos, 0, 100);
    const posValEl = document.createElement("span");
    posValEl.className = "at-cp-pos-val";
    posValEl.textContent = `${draftPos}%`;
    posRow.appendChild(posLbl);
    posRow.appendChild(posRange);
    posRow.appendChild(posValEl);
    stage.appendChild(posRow);

    // Visual Look Presets Strip
    const presetSection = document.createElement("div");
    presetSection.className = "at-cp-presets";
    const presetHead = document.createElement("div");
    presetHead.className = "at-cp-sec-head";
    const presetSecLbl = document.createElement("span");
    presetSecLbl.className = "at-cp-sec-lbl";
    presetSecLbl.textContent = "LOOK PRESET";
    const resetFramingBtn = document.createElement("button");
    resetFramingBtn.type = "button";
    resetFramingBtn.className = "at-cp-reset-btn";
    resetFramingBtn.textContent = "Reset";
    resetFramingBtn.addEventListener("click", () => {
      draftFraming = { ...defaults };
      draftPos = 50;
      syncFramingInputs();
      renderPreview();
    });
    presetHead.appendChild(presetSecLbl);
    presetHead.appendChild(resetFramingBtn);
    presetSection.appendChild(presetHead);

    const presetGrid = document.createElement("div");
    presetGrid.className = "at-cp-preset-grid";
    const presetBtns = new Map();
    for (const pr of CORE.COVER_FRAMING_PRESETS || []) {
      const pb = document.createElement("button");
      pb.type = "button";
      pb.className = "at-cp-preset-pill";
      pb.dataset.presetId = pr.id;
      const swatch = document.createElement("span");
      swatch.className = `at-cp-preset-swatch is-${pr.id}`;
      swatch.setAttribute("aria-hidden", "true");
      const nameSpan = document.createElement("span");
      nameSpan.textContent = pr.label;
      pb.appendChild(swatch);
      pb.appendChild(nameSpan);
      pb.addEventListener("click", () => {
        draftFraming = { gap: pr.gap, fade: pr.fade, ambient: pr.ambient, dim: pr.dim };
        syncFramingInputs();
        renderPreview();
      });
      presetBtns.set(pr.id, { btn: pb, preset: pr });
      presetGrid.appendChild(pb);
    }
    presetSection.appendChild(presetGrid);
    stage.appendChild(presetSection);

    // Animated Progressive Disclosure: Fine-Tune Framing Accordion
    const fineTuneWrap = document.createElement("div");
    fineTuneWrap.className = `at-cp-finetune${fineTuneOpen ? " is-open" : ""}`;

    const fineTuneBtn = document.createElement("button");
    fineTuneBtn.type = "button";
    fineTuneBtn.className = "at-cp-finetune-toggle";
    fineTuneBtn.dataset.action = "cp-toggle-finetune";
    fineTuneBtn.setAttribute("aria-expanded", fineTuneOpen ? "true" : "false");

    const ftLeft = document.createElement("span");
    ftLeft.className = "at-cp-ft-left";
    if (typeof mountAtIcon === "function") mountAtIcon(ftLeft, "sliders", { size: 12.5 });
    ftLeft.appendChild(document.createTextNode("Fine-tune"));

    const ftRight = document.createElement("span");
    ftRight.className = "at-cp-ft-right";
    const ftSummary = document.createElement("span");
    ftSummary.className = "at-cp-ft-summary";
    const ftChev = document.createElement("span");
    ftChev.className = "at-cp-ft-chev";
    if (typeof mountAtIcon === "function") mountAtIcon(ftChev, "chevron-down", { size: 12 });
    else ftChev.textContent = "▾";
    ftRight.appendChild(ftSummary);
    ftRight.appendChild(ftChev);
    fineTuneBtn.appendChild(ftLeft);
    fineTuneBtn.appendChild(ftRight);
    fineTuneWrap.appendChild(fineTuneBtn);

    const fineTuneReveal = document.createElement("div");
    fineTuneReveal.className = "at-cp-finetune-reveal";
    const fineTuneInner = document.createElement("div");
    fineTuneInner.className = "at-cp-finetune-inner";
    const slidersCol = document.createElement("div");
    slidersCol.className = "at-cp-sliders-col";

    const sliderControls = {};
    const addFramingSlider = (key, label, min, max, unit) => {
      const item = document.createElement("label");
      item.className = "at-cp-slider-row";
      const top = document.createElement("div");
      top.className = "at-cp-slider-top";
      const lblSpan = document.createElement("span");
      lblSpan.textContent = label;
      const valEl = document.createElement("span");
      valEl.className = "at-cp-slider-val";
      valEl.textContent = `${draftFraming[key]}${unit}`;
      top.appendChild(lblSpan);
      top.appendChild(valEl);

      const inp = document.createElement("input");
      inp.type = "range";
      inp.min = String(min);
      inp.max = String(max);
      inp.value = String(draftFraming[key]);
      inp.className = "at-cp-slider";
      inp.setAttribute("aria-label", label);
      setSliderProgress(inp, draftFraming[key], min, max);
      inp.addEventListener("input", () => {
        draftFraming[key] = Math.max(min, Math.min(max, Number(inp.value) || 0));
        valEl.textContent = `${draftFraming[key]}${unit}`;
        setSliderProgress(inp, draftFraming[key], min, max);
        syncPresetPills();
        renderPreview();
      });
      item.appendChild(top);
      item.appendChild(inp);
      slidersCol.appendChild(item);
      sliderControls[key] = { inp, valEl, min, max, unit };
    };
    addFramingSlider("gap", "Title separation", 180, 340, "px");
    addFramingSlider("fade", "Bottom fade", 0, 100, "%");
    addFramingSlider("ambient", "Background wash", 0, 100, "%");
    addFramingSlider("dim", "Cover dim", 0, 80, "%");

    fineTuneInner.appendChild(slidersCol);
    fineTuneReveal.appendChild(fineTuneInner);
    fineTuneWrap.appendChild(fineTuneReveal);
    stage.appendChild(fineTuneWrap);

    const syncFineTuneState = () => {
      fineTuneWrap.classList.toggle("is-open", fineTuneOpen);
      fineTuneBtn.setAttribute("aria-expanded", fineTuneOpen ? "true" : "false");
    };
    fineTuneBtn.addEventListener("click", () => {
      fineTuneOpen = !fineTuneOpen;
      syncFineTuneState();
      if (fineTuneOpen) {
        setTimeout(() => {
          try { fineTuneWrap.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (_) {}
        }, 120);
      }
    });

    const syncPresetPills = () => {
      let matchedLabel = "";
      for (const { btn, preset: pr } of presetBtns.values()) {
        const match =
          draftFraming.gap === pr.gap &&
          draftFraming.fade === pr.fade &&
          draftFraming.ambient === pr.ambient &&
          draftFraming.dim === pr.dim;
        btn.classList.toggle("active", match);
        if (match) matchedLabel = pr.label;
      }
      const isDefault =
        draftFraming.gap === defaults.gap &&
        draftFraming.fade === defaults.fade &&
        draftFraming.ambient === defaults.ambient &&
        draftFraming.dim === defaults.dim &&
        draftPos === 50;
      resetFramingBtn.style.visibility = isDefault ? "hidden" : "visible";
      ftSummary.textContent = matchedLabel || `${draftFraming.gap}px · ${draftFraming.fade}%`;
    };
    const syncFramingInputs = () => {
      for (const [k, ctrl] of Object.entries(sliderControls)) {
        ctrl.inp.value = String(draftFraming[k]);
        ctrl.valEl.textContent = `${draftFraming[k]}${ctrl.unit}`;
        setSliderProgress(ctrl.inp, draftFraming[k], ctrl.min, ctrl.max);
      }
      syncPresetPills();
    };
    syncPresetPills();

    // -------- RIGHT PANE: FULL-HEIGHT ARTWORK BROWSER --------
    const browser = document.createElement("div");
    browser.className = "at-cp-browser";
    workspace.appendChild(browser);

    const tabRow = document.createElement("div");
    tabRow.className = "at-cp-tabs";
    tabRow.setAttribute("role", "tablist");
    const tabDefs = [
      ["vault", "Vault", "image"],
      ["upload", "Upload", "arrow-up"],
      ["link", "URL", "globe"],
      ["gradients", "Gradients", "palette"],
    ];
    const tabBtns = new Map();
    for (const [tid, tlbl, tico] of tabDefs) {
      const tb = document.createElement("button");
      tb.type = "button";
      tb.className = `at-cp-tab${activeTab === tid ? " active" : ""}`;
      tb.dataset.cpTab = tid;
      tb.setAttribute("role", "tab");
      tb.setAttribute("aria-selected", activeTab === tid ? "true" : "false");
      if (typeof mountAtIcon === "function") mountAtIcon(tb, tico, { size: 12.5 });
      const sp = document.createElement("span");
      sp.textContent = tlbl;
      tb.appendChild(sp);
      tb.addEventListener("click", () => {
        activeTab = tid;
        for (const [k, btn] of tabBtns.entries()) {
          const isAct = k === tid;
          btn.classList.toggle("active", isAct);
          btn.setAttribute("aria-selected", isAct ? "true" : "false");
        }
        renderTabBody();
      });
      tabBtns.set(tid, tb);
      tabRow.appendChild(tb);
    }
    browser.appendChild(tabRow);

    const body = document.createElement("div");
    body.className = "at-cp-body";
    browser.appendChild(body);

    // Footer (declared before renderPreview so status text stays synced)
    const foot = document.createElement("div");
    foot.className = "at-cp-foot";
    const footStatus = document.createElement("span");
    footStatus.className = "at-cp-foot-status";
    const footActs = document.createElement("div");
    footActs.className = "at-cp-foot-acts";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "at-cp-cancel-btn";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", closeDlg);

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "at-cp-save-btn";
    saveBtn.dataset.action = "cp-save-cover";
    saveBtn.textContent = "Save Cover";
    const commitSave = async () => {
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;
      try {
        await this.setNoteCover(file, draftCover, draftPos, { ...opts, framing: draftFraming });
        this.playSound?.("click");
        new Notice(draftCover ? "Cover updated." : "Cover removed.");
        closeDlg();
      } finally {
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    };
    saveBtn.addEventListener("click", commitSave);

    footActs.appendChild(cancelBtn);
    footActs.appendChild(saveBtn);
    foot.appendChild(footStatus);
    foot.appendChild(footActs);
    frame.appendChild(foot);

    const renderPreview = () => {
      previewBox.replaceChildren();
      const resolved = this.resolveCoverSource(draftCover, draftPos);
      posValEl.textContent = `${draftPos}%`;
      posRange.value = String(draftPos);
      setSliderProgress(posRange, draftPos, 0, 100);
      const isImg = resolved.kind === "image";
      posRange.disabled = !isImg;
      posRow.classList.toggle("is-disabled", !isImg);
      presetSection.classList.toggle("is-disabled", resolved.kind === "none");
      fineTuneWrap.classList.toggle("is-disabled", resolved.kind === "none");
      previewBox.classList.toggle("is-draggable", isImg);
      syncPresetPills();

      if (resolved.kind === "none") {
        previewBox.classList.remove("has-cover");
        footStatus.textContent = "No cover selected";
        const empty = document.createElement("div");
        empty.className = "at-cp-preview-empty";
        if (typeof mountAtIcon === "function") mountAtIcon(empty, "image", { size: 22 });
        const emptyTxt = document.createElement("span");
        emptyTxt.textContent = "Pick an image or gradient to preview";
        empty.appendChild(emptyTxt);
        previewBox.appendChild(empty);
        return;
      }

      previewBox.classList.add("has-cover");
      if (resolved.kind === "gradient") {
        const gObj = (CORE.COVER_GRADIENTS || []).find((g) => `gradient:${g.id}` === resolved.raw);
        footStatus.textContent = gObj ? `Gradient · ${gObj.label}` : "Custom gradient";
      } else {
        footStatus.textContent = resolved.vaultPath || resolved.raw;
      }

      // Layer 1: Atmospheric ambient wash
      if (draftFraming.ambient > 0) {
        const amb = document.createElement("div");
        amb.className = "at-cp-prev-ambient";
        amb.style.backgroundImage = resolved.cssBackground;
        amb.style.opacity = ((draftFraming.ambient / 100) * 0.65).toFixed(3);
        previewBox.appendChild(amb);
      }

      // Layer 2: Masked cover hero
      const coverLayer = document.createElement("div");
      coverLayer.className = "at-cp-prev-cover";
      coverLayer.style.backgroundImage = resolved.cssBackground;
      coverLayer.style.backgroundPosition = isImg ? `center ${draftPos}%` : "center";
      const maskCss = typeof CORE.buildCoverMaskCss === "function" ? CORE.buildCoverMaskCss(draftFraming.fade) : "none";
      coverLayer.style.maskImage = maskCss;
      coverLayer.style.webkitMaskImage = maskCss;
      const ratioPct = Math.max(46, Math.min(88, Math.round((270 / Math.max(180, draftFraming.gap)) * 74)));
      coverLayer.style.height = `${ratioPct}%`;

      if (draftFraming.dim > 0) {
        const scrim = document.createElement("div");
        scrim.className = "at-cp-prev-scrim";
        scrim.style.opacity = (draftFraming.dim / 100).toFixed(3);
        coverLayer.appendChild(scrim);
      }
      previewBox.appendChild(coverLayer);

      // Floating preview micro-overlays (direct-drag hint + quiet remove icon)
      const overlays = document.createElement("div");
      overlays.className = "at-cp-prev-overlays";
      if (isImg) {
        const dragChip = document.createElement("span");
        dragChip.className = "at-cp-prev-drag-chip";
        dragChip.textContent = `Drag to frame · ${draftPos}%`;
        overlays.appendChild(dragChip);
      } else {
        overlays.appendChild(document.createElement("span"));
      }
      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "at-cp-prev-rm-btn";
      rmBtn.dataset.action = "cp-remove-cover";
      rmBtn.title = "Remove cover";
      rmBtn.setAttribute("aria-label", "Remove cover");
      if (typeof mountAtIcon === "function") mountAtIcon(rmBtn, "trash", { size: 12 });
      else rmBtn.textContent = "Remove";
      rmBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        draftCover = "";
        draftPos = 50;
        renderPreview();
        renderTabBody();
      });
      overlays.appendChild(rmBtn);
      previewBox.appendChild(overlays);

      // Simulated note canvas: serif title + quiet skeleton content bars so separation is visceral
      const simNote = document.createElement("div");
      simNote.className = "at-cp-prev-note";
      const topPct = Math.max(44, Math.min(72, Math.round(((draftFraming.gap - 180) / 160) * 28 + 44)));
      simNote.style.top = `${topPct}%`;
      const simTitle = document.createElement("div");
      simTitle.className = "at-cp-prev-title";
      simTitle.textContent = noteTitle;
      const simLine1 = document.createElement("div");
      simLine1.className = "at-cp-prev-skel is-wide";
      const simLine2 = document.createElement("div");
      simLine2.className = "at-cp-prev-skel is-short";
      simNote.appendChild(simTitle);
      simNote.appendChild(simLine1);
      simNote.appendChild(simLine2);
      previewBox.appendChild(simNote);
    };

    posRange.addEventListener("input", () => {
      draftPos = Math.max(0, Math.min(100, Number(posRange.value) || 50));
      setSliderProgress(posRange, draftPos, 0, 100);
      renderPreview();
    });

    const renderTabBody = () => {
      body.replaceChildren();
      if (activeTab === "vault") {
        const searchWrap = document.createElement("div");
        searchWrap.className = "at-cp-search-wrap";
        const sIco = document.createElement("span");
        sIco.className = "at-cp-search-ico";
        if (typeof mountAtIcon === "function") mountAtIcon(sIco, "search", { size: 13 });
        const searchInp = document.createElement("input");
        searchInp.type = "search";
        searchInp.className = "at-cp-inp at-cp-search-inp";
        searchInp.placeholder = "Search vault images…";
        searchInp.value = vaultQuery;
        searchInp.setAttribute("aria-label", "Search vault images");
        const countBadge = document.createElement("span");
        countBadge.className = "at-cp-search-count";
        searchWrap.appendChild(sIco);
        searchWrap.appendChild(searchInp);
        searchWrap.appendChild(countBadge);
        body.appendChild(searchWrap);

        const gridScroll = document.createElement("div");
        gridScroll.className = "at-cp-grid-scroll";
        const grid = document.createElement("div");
        grid.className = "at-cp-grid";
        gridScroll.appendChild(grid);
        body.appendChild(gridScroll);

        const paintGrid = () => {
          grid.replaceChildren();
          const q = vaultQuery.trim().toLowerCase();
          const pool = q
            ? allVaultImgs.filter((x) => x.path.toLowerCase().includes(q) || x.name.toLowerCase().includes(q))
            : allVaultImgs.filter((x) => !x.isBookOrBmThumb);
          const list = (pool.length > 0 ? pool : allVaultImgs).slice(0, 60);
          countBadge.textContent = `${list.length}`;
          if (list.length === 0) {
            const emp = document.createElement("div");
            emp.className = "at-cp-empty";
            emp.textContent = "No matching images in vault. Try Upload or Gradients.";
            grid.appendChild(emp);
            return;
          }
          for (const img of list) {
            const tile = document.createElement("button");
            tile.type = "button";
            const isSel = draftCover === img.path;
            tile.className = `at-cp-tile${isSel ? " is-selected" : ""}`;
            tile.dataset.coverPath = img.path;
            tile.title = img.path;
            tile.style.backgroundImage = `url("${img.url}")`;
            const chk = document.createElement("span");
            chk.className = "at-cp-tile-check";
            if (typeof mountAtIcon === "function") mountAtIcon(chk, "check", { size: 10, strokeWidth: 2.4 });
            else chk.textContent = "✓";
            const lbl = document.createElement("span");
            lbl.className = "at-cp-tile-lbl";
            lbl.textContent = img.name;
            tile.appendChild(chk);
            tile.appendChild(lbl);
            tile.addEventListener("click", () => {
              draftCover = img.path;
              renderPreview();
              grid.querySelectorAll(".at-cp-tile").forEach((el) => el.classList.toggle("is-selected", el === tile));
            });
            tile.addEventListener("dblclick", () => {
              draftCover = img.path;
              commitSave();
            });
            grid.appendChild(tile);
          }
        };
        searchInp.addEventListener("input", () => {
          vaultQuery = searchInp.value;
          paintGrid();
        });
        paintGrid();
        return;
      }

      if (activeTab === "upload") {
        const dz = document.createElement("div");
        dz.className = "at-cp-dropzone";
        const fileInp = document.createElement("input");
        fileInp.type = "file";
        fileInp.accept = "image/jpeg,image/png,image/webp,image/avif,image/gif";
        fileInp.style.display = "none";

        const dzIco = document.createElement("div");
        dzIco.className = "at-cp-dz-ico";
        if (typeof mountAtIcon === "function") mountAtIcon(dzIco, "image", { size: 22 });
        const dzTitle = document.createElement("div");
        dzTitle.className = "at-cp-dz-title";
        dzTitle.textContent = "Drop an image here or click to browse";
        const dzSub = document.createElement("div");
        dzSub.className = "at-cp-dz-sub";
        dzSub.textContent = "JPG, PNG, WebP, AVIF · Saved into assets/covers/";
        dz.appendChild(dzIco);
        dz.appendChild(dzTitle);
        dz.appendChild(dzSub);
        dz.appendChild(fileInp);

        const handleFile = async (fObj) => {
          if (!fObj) return;
          dzTitle.textContent = "Saving cover to vault…";
          try {
            const savedPath = await this.uploadCoverFileToVault(fObj, noteTitle);
            if (savedPath) {
              draftCover = savedPath;
              draftPos = 50;
              renderPreview();
              dzTitle.textContent = `Uploaded: ${savedPath.split("/").pop()}`;
              new Notice("Cover uploaded to assets/covers/");
            }
          } catch (err) {
            dzTitle.textContent = "Drop an image here or click to browse";
            new Notice(`Upload failed: ${err?.message || err}`);
          }
        };

        dz.addEventListener("click", () => fileInp.click());
        fileInp.addEventListener("change", () => {
          const f = fileInp.files?.[0];
          if (f) handleFile(f);
        });
        dz.addEventListener("dragover", (e) => {
          e.preventDefault();
          dz.classList.add("is-dragover");
        });
        dz.addEventListener("dragleave", () => dz.classList.remove("is-dragover"));
        dz.addEventListener("drop", (e) => {
          e.preventDefault();
          dz.classList.remove("is-dragover");
          const f = e.dataTransfer?.files?.[0];
          if (f) handleFile(f);
        });
        body.appendChild(dz);
        return;
      }

      if (activeTab === "link") {
        const panel = document.createElement("div");
        panel.className = "at-cp-link-panel";
        const wrap = document.createElement("div");
        wrap.className = "at-cp-link-wrap";
        const urlInp = document.createElement("input");
        urlInp.type = "url";
        urlInp.className = "at-cp-inp";
        urlInp.placeholder = "https://images.unsplash.com/photo-… or vault path";
        urlInp.value = /^https?:\/\//i.test(draftCover) ? draftCover : "";
        urlInp.setAttribute("aria-label", "Cover image URL");

        const applyUrlB = document.createElement("button");
        applyUrlB.type = "button";
        applyUrlB.className = "at-cp-apply-url-btn";
        applyUrlB.textContent = "Preview";
        const applyUrl = () => {
          const v = urlInp.value.trim();
          if (!v) return;
          draftCover = v;
          draftPos = 50;
          renderPreview();
        };
        applyUrlB.addEventListener("click", applyUrl);
        urlInp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            applyUrl();
          }
        });
        urlInp.addEventListener("paste", () => {
          setTimeout(applyUrl, 20);
        });
        wrap.appendChild(urlInp);
        wrap.appendChild(applyUrlB);
        const hint = document.createElement("div");
        hint.className = "at-cp-link-hint";
        hint.textContent = "Paste any direct image URL or vault-relative path. Previews immediately on paste or Enter.";
        panel.appendChild(wrap);
        panel.appendChild(hint);
        body.appendChild(panel);
        setTimeout(() => urlInp.focus(), 20);
        return;
      }

      // Gradients tab
      const gScroll = document.createElement("div");
      gScroll.className = "at-cp-grid-scroll";
      const gGrid = document.createElement("div");
      gGrid.className = "at-cp-grid at-cp-grad-grid";
      for (const g of CORE.COVER_GRADIENTS || []) {
        const val = `gradient:${g.id}`;
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = `at-cp-tile at-cp-grad-tile${draftCover === val ? " is-selected" : ""}`;
        tile.dataset.gradientId = g.id;
        tile.style.backgroundImage = g.css;
        const chk = document.createElement("span");
        chk.className = "at-cp-tile-check";
        if (typeof mountAtIcon === "function") mountAtIcon(chk, "check", { size: 10, strokeWidth: 2.4 });
        else chk.textContent = "✓";
        const lbl = document.createElement("span");
        lbl.className = "at-cp-tile-lbl";
        lbl.textContent = g.label;
        tile.appendChild(chk);
        tile.appendChild(lbl);
        tile.addEventListener("click", () => {
          draftCover = val;
          draftPos = 50;
          renderPreview();
          gGrid.querySelectorAll(".at-cp-tile").forEach((el) => el.classList.toggle("is-selected", el === tile));
        });
        tile.addEventListener("dblclick", () => {
          draftCover = val;
          draftPos = 50;
          commitSave();
        });
        gGrid.appendChild(tile);
      }
      gScroll.appendChild(gGrid);
      body.appendChild(gScroll);
    };

    syncMobilePane();
    syncFineTuneState();
    renderPreview();
    renderTabBody();

    document.body.appendChild(dialog);
    try {
      dialog.showModal();
    } catch (_) {
      dialog.setAttribute("open", "open");
    }
  },

  _renderNoteCoverBannerCore(containerEl, file, fm = {}, mode = "", retryDepth = 0) {
    if (!containerEl) return;
    const viewContent = containerEl.classList?.contains("view-content")
      ? containerEl
      : containerEl.querySelector?.(".view-content") || containerEl;
    const clearAll = () => {
      viewContent?.classList?.remove("at-note-has-cover");
      for (const el of Array.from(containerEl.querySelectorAll(".at-note-cover-wrap, .at-note-cover-backdrop"))) {
        try { el._atCleanup?.(); } catch (_) {}
        el.remove();
      }
      for (const sz of Array.from(containerEl.querySelectorAll(".cm-sizer.at-has-cover-pad, .markdown-preview-sizer.at-has-cover-pad"))) {
        sz.classList.remove("at-has-cover-pad");
      }
    };
    if (!file || !file.path) {
      clearAll();
      return;
    }
    if (typeof this.shouldYieldNoteBanners === "function" && this.shouldYieldNoteBanners()) {
      clearAll();
      this.syncCoverActionButtons(file.path, false);
      return;
    }

    const ovFm = this.getFmOverride?.(file.path) || {};
    const effFm = Object.assign({}, fm || {}, ovFm);
    const rawCover = String(effFm.cover || effFm.banner || effFm.localCoverImage || "").trim();
    const coverPos = typeof CORE.parseCoverPosition === "function"
      ? CORE.parseCoverPosition(effFm.cover_position ?? effFm["banner-y"] ?? effFm.banner_y)
      : 50;
    const resolved = this.resolveCoverSource(rawCover, coverPos);
    const framing = typeof CORE.parseCoverFraming === "function"
      ? CORE.parseCoverFraming(effFm)
      : { gap: 268, fade: 58, ambient: 28, dim: 18 };
    const isBookNote =
      mode === "book" ||
      String(effFm.type || "").toLowerCase() === "book" ||
      String(file.path || "").toLowerCase().startsWith("3-resources/books/");
    if (isBookNote && resolved.kind === "none") {
      clearAll();
      this.syncCoverActionButtons(file.path, false);
      return;
    }
    const isBookCover = isBookNote && resolved.kind === "image";
    const hasCover = resolved.kind !== "none";
    const sig = `${file.path}|${isBookCover ? "book" : ""}|${resolved.kind}|${resolved.raw}|${resolved.position}|${framing.gap}:${framing.fade}:${framing.ambient}:${framing.dim}`;

    viewContent?.classList?.toggle("at-note-has-cover", hasCover);
    this.syncCoverActionButtons(file.path, hasCover);

    const panes = [];
    let hasRealSizer = false;
    const srcView = containerEl.querySelector?.(".markdown-source-view");
    if (srcView) {
      const scroller = srcView.querySelector?.(".cm-scroller") || srcView;
      const cmSizer = srcView.querySelector?.(".cm-sizer");
      if (cmSizer) hasRealSizer = true;
      const sizer = cmSizer || scroller;
      panes.push({ scroller, sizer, isPreview: false });
    }
    const prevView = containerEl.querySelector?.(".markdown-preview-view");
    if (prevView) {
      const scroller = prevView;
      const prevSizer = prevView.querySelector?.(".markdown-preview-sizer");
      if (prevSizer) hasRealSizer = true;
      const sizer = prevSizer || prevView;
      panes.push({ scroller, sizer, isPreview: true });
    }
    if (panes.length === 0) {
      if (retryDepth < 2 && !this._unloaded) {
        setTimeout(() => {
          if (this._unloaded || !containerEl.isConnected) return;
          this.renderNoteCoverBanner(containerEl, file, fm, mode, retryDepth + 1);
        }, 90);
      }
      return;
    }

    const preset = this.getActivePaletteTokens();

    for (const { scroller, sizer, isPreview } of panes) {
      // Remove any orphaned empty-cover bar that mounted outside sizer before CodeMirror attached .cm-sizer
      if (scroller !== sizer) {
        for (const stray of Array.from(scroller.querySelectorAll(":scope > .at-note-cover-wrap"))) {
          stray.remove();
        }
      }
      const existingBackdrop = scroller.querySelector?.(":scope > .at-note-cover-backdrop");
      const existingAdd = sizer.querySelector?.(":scope > .at-note-cover-wrap");

      if (hasCover) {
        if (existingAdd) existingAdd.remove();
        sizer.classList.add("at-has-cover-pad");
        if (!isBookCover) {
          sizer.style.setProperty("--at-cover-gap", `${framing.gap}px`);
        } else {
          sizer.style.removeProperty("--at-cover-gap");
        }
        if (existingBackdrop && existingBackdrop.dataset.coverSig === sig) continue;
        if (existingBackdrop) {
          try { existingBackdrop._atCleanup?.(); } catch (_) {}
          existingBackdrop.remove();
        }

        const backdrop = document.createElement("div");
        backdrop.className = `at-note-cover-backdrop is-${resolved.kind}${isBookCover ? " is-book-cover" : ""}`;
        backdrop.dataset.coverPath = file.path;
        backdrop.dataset.coverSig = sig;
        backdrop.dataset.hasCover = "1";
        backdrop.style.setProperty("--at-accent", preset.accent);
        backdrop.style.setProperty("--at-accent-soft", preset.soft);

        // Layer 1: Atmospheric full-bleed blurred wash (mounted at 0 opacity if 0 so live framing glides cleanly)
        const ambientEl = document.createElement("div");
        ambientEl.className = "at-note-cover-ambient";
        ambientEl.style.backgroundImage = resolved.cssBackground;
        if (!isBookCover) {
          ambientEl.style.opacity = framing.ambient > 0 ? ((framing.ambient / 100) * 0.65).toFixed(3) : "0";
        }
        backdrop.appendChild(ambientEl);

        // Layer 2: Edge-to-edge full-bleed cover with tunable alpha-mask dissolve & scrim
        const banner = document.createElement("div");
        banner.className = `at-note-cover-banner is-${resolved.kind}${isBookCover ? " is-book-cover" : ""}`;
        banner.dataset.hasCover = "1";
        if (!isBookCover && typeof CORE.buildCoverMaskCss === "function") {
          const maskCss = CORE.buildCoverMaskCss(framing.fade);
          banner.style.maskImage = maskCss;
          banner.style.webkitMaskImage = maskCss;
        }

        let imgEl = null;
        if (resolved.kind === "image") {
          imgEl = document.createElement("img");
          imgEl.className = "at-note-cover-img";
          imgEl.src = resolved.imgUrl;
          imgEl.alt = `${file.basename} cover`;
          imgEl.draggable = false;
          if (!isBookCover) imgEl.style.objectPosition = `50% ${resolved.position}%`;
          imgEl.addEventListener("error", () => {
            try { backdrop._atCleanup?.(); } catch (_) {}
            backdrop.remove();
            sizer.classList.remove("at-has-cover-pad");
            viewContent?.classList?.remove("at-note-has-cover");
          });
          banner.appendChild(imgEl);
        } else {
          const gradEl = document.createElement("div");
          gradEl.className = "at-note-cover-grad";
          gradEl.style.backgroundImage = resolved.cssBackground;
          banner.appendChild(gradEl);
        }

        let scrimEl = null;
        if (!isBookCover) {
          scrimEl = document.createElement("div");
          scrimEl.className = "at-note-cover-scrim";
          scrimEl.style.opacity = framing.dim > 0 ? (framing.dim / 100).toFixed(3) : "0";
          banner.appendChild(scrimEl);
        }

        // Animated Progressive Disclosure Capsule (top-right):
        // Collapsed -> quiet [ ‹  🖼 Cover ] pill; hover/focus/click widens smoothly leftward revealing secondary actions
        const ctrls = document.createElement("div");
        ctrls.className = "at-note-cover-controls";

        const disclosureBtn = document.createElement("button");
        disclosureBtn.type = "button";
        disclosureBtn.className = "at-note-cover-btn at-nc-disclosure-btn";
        disclosureBtn.dataset.action = "note-cover-more";
        disclosureBtn.setAttribute("aria-label", "More cover actions");
        disclosureBtn.setAttribute("aria-expanded", "false");
        if (typeof mountAtIcon === "function") mountAtIcon(disclosureBtn, "chevron-left", { size: 12 });
        else disclosureBtn.textContent = "‹";

        const tray = document.createElement("div");
        tray.className = "at-nc-tray";
        const trayInner = document.createElement("div");
        trayInner.className = "at-nc-tray-inner";
        tray.appendChild(trayInner);

        let isExpanded = false;
        let framingPopOpen = false;
        let liveFraming = { ...framing };
        let framingDirty = false;
        const defaults = CORE.COVER_FRAMING_DEFAULTS || { gap: 268, fade: 58, ambient: 28, dim: 18 };
        let docOutsideHandler = null;
        let docKeyHandler = null;

        const detachDocHandlers = () => {
          if (docOutsideHandler) {
            document.removeEventListener("pointerdown", docOutsideHandler, true);
            docOutsideHandler = null;
          }
          if (docKeyHandler) {
            document.removeEventListener("keydown", docKeyHandler, true);
            docKeyHandler = null;
          }
        };
        backdrop._atCleanup = detachDocHandlers;

        const setExpanded = (next) => {
          isExpanded = Boolean(next);
          ctrls.classList.toggle("is-expanded", isExpanded);
          disclosureBtn.setAttribute("aria-expanded", isExpanded ? "true" : "false");
        };

        const applyLiveFraming = (fObj) => {
          if (isBookCover) return;
          sizer.style.setProperty("--at-cover-gap", `${fObj.gap}px`);
          if (typeof CORE.buildCoverMaskCss === "function") {
            const mCss = CORE.buildCoverMaskCss(fObj.fade);
            banner.style.maskImage = mCss;
            banner.style.webkitMaskImage = mCss;
          }
          ambientEl.style.opacity = fObj.ambient > 0 ? ((fObj.ambient / 100) * 0.65).toFixed(3) : "0";
          if (scrimEl) scrimEl.style.opacity = fObj.dim > 0 ? (fObj.dim / 100).toFixed(3) : "0";
        };

        // Inline Live Framing Popover (anchored directly below the top-right capsule)
        let framingPop = null;
        let framingBtn = null;
        const closeFramingPopover = async (modeAction = "revert") => {
          if (!framingPopOpen) return;
          framingPopOpen = false;
          backdrop.classList.remove("has-popover-open");
          ctrls.classList.remove("has-popover-open");
          if (framingBtn) {
            framingBtn.classList.remove("is-active");
            framingBtn.setAttribute("aria-expanded", "false");
          }
          if (framingPop) {
            framingPop.classList.remove("is-open");
            framingPop.setAttribute("aria-hidden", "true");
          }
          if (!isExpanded) detachDocHandlers();
          if (modeAction === "save" && framingDirty) {
            framingDirty = false;
            await this.setNoteCover(file, resolved.raw, curPos, { framing: liveFraming });
          } else if (modeAction === "revert") {
            liveFraming = { ...framing };
            framingDirty = false;
            applyLiveFraming(framing);
          }
        };

        const ensureDocHandlers = () => {
          if (!docOutsideHandler) {
            docOutsideHandler = (ev) => {
              if (!backdrop.isConnected) {
                detachDocHandlers();
                return;
              }
              if (ctrls.contains(ev.target) || (framingPop && framingPop.contains(ev.target))) return;
              if (framingPopOpen) {
                closeFramingPopover(framingDirty ? "save" : "revert");
              }
              if (isExpanded) setExpanded(false);
              detachDocHandlers();
            };
            document.addEventListener("pointerdown", docOutsideHandler, true);
          }
          if (!docKeyHandler) {
            docKeyHandler = (ev) => {
              if (!backdrop.isConnected) {
                detachDocHandlers();
                return;
              }
              if (ev.key === "Escape") {
                if (isRepositioning) {
                  ev.preventDefault();
                  exitReposition(true);
                } else if (framingPopOpen) {
                  ev.preventDefault();
                  closeFramingPopover("revert");
                } else if (isExpanded) {
                  setExpanded(false);
                  detachDocHandlers();
                }
              }
            };
            document.addEventListener("keydown", docKeyHandler, true);
          }
        };

        disclosureBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          setExpanded(!isExpanded);
          if (isExpanded) ensureDocHandlers();
          else if (!framingPopOpen) detachDocHandlers();
        });

        if (!isBookCover) {
          framingBtn = document.createElement("button");
          framingBtn.type = "button";
          framingBtn.className = "at-note-cover-btn";
          framingBtn.dataset.action = "note-cover-framing";
          framingBtn.setAttribute("aria-expanded", "false");
          if (typeof setAtButtonContent === "function") {
            setAtButtonContent(framingBtn, "sliders", "Framing", { size: 12 });
          } else {
            framingBtn.textContent = "Framing";
          }

          framingPop = document.createElement("div");
          framingPop.className = "at-nc-framing-popover";
          framingPop.setAttribute("aria-hidden", "true");
          framingPop.setAttribute("role", "region");
          framingPop.setAttribute("aria-label", "Live cover framing");

          const fpHead = document.createElement("div");
          fpHead.className = "at-nc-fp-head";
          const fpTitle = document.createElement("span");
          fpTitle.className = "at-nc-fp-title";
          fpTitle.textContent = "Framing";
          const fpHeadActs = document.createElement("div");
          fpHeadActs.className = "at-nc-fp-head-acts";
          const fpReset = document.createElement("button");
          fpReset.type = "button";
          fpReset.className = "at-nc-fp-link";
          fpReset.textContent = "Reset";
          const fpStudio = document.createElement("button");
          fpStudio.type = "button";
          fpStudio.className = "at-nc-fp-link is-accent";
          fpStudio.dataset.action = "note-framing-open-studio";
          if (typeof setAtButtonContent === "function") {
            setAtButtonContent(fpStudio, "arrow-up-right", "Studio", { iconPos: "right", size: 11.5 });
          } else {
            fpStudio.textContent = "Studio";
          }
          fpStudio.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeFramingPopover(framingDirty ? "save" : "revert");
            this.openCoverPickerModal(file, {
              currentCover: resolved.raw,
              currentPosition: curPos,
              focusFraming: true,
            });
          });
          fpHeadActs.appendChild(fpReset);
          fpHeadActs.appendChild(fpStudio);
          fpHead.appendChild(fpTitle);
          fpHead.appendChild(fpHeadActs);
          framingPop.appendChild(fpHead);

          const fpPresets = document.createElement("div");
          fpPresets.className = "at-nc-fp-presets";
          const fpPresetMap = new Map();
          const fpSliders = {};
          const setRangePct = (inp, val, min, max) => {
            const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
            inp.style.setProperty("--at-slider-pct", `${pct.toFixed(1)}%`);
          };
          const syncPopUi = () => {
            for (const { btn, pr } of fpPresetMap.values()) {
              const m =
                liveFraming.gap === pr.gap &&
                liveFraming.fade === pr.fade &&
                liveFraming.ambient === pr.ambient &&
                liveFraming.dim === pr.dim;
              btn.classList.toggle("active", m);
            }
            for (const [k, ctrl] of Object.entries(fpSliders)) {
              ctrl.inp.value = String(liveFraming[k]);
              ctrl.valEl.textContent = `${liveFraming[k]}${ctrl.unit}`;
              setRangePct(ctrl.inp, liveFraming[k], ctrl.min, ctrl.max);
            }
            const isDef =
              liveFraming.gap === defaults.gap &&
              liveFraming.fade === defaults.fade &&
              liveFraming.ambient === defaults.ambient &&
              liveFraming.dim === defaults.dim;
            fpReset.style.visibility = isDef ? "hidden" : "visible";
          };

          for (const pr of CORE.COVER_FRAMING_PRESETS || []) {
            const pb = document.createElement("button");
            pb.type = "button";
            pb.className = "at-nc-fp-preset";
            pb.dataset.presetId = pr.id;
            pb.textContent = pr.label;
            pb.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              liveFraming = { gap: pr.gap, fade: pr.fade, ambient: pr.ambient, dim: pr.dim };
              framingDirty = true;
              applyLiveFraming(liveFraming);
              syncPopUi();
            });
            fpPresetMap.set(pr.id, { btn: pb, pr });
            fpPresets.appendChild(pb);
          }
          framingPop.appendChild(fpPresets);

          const fpSlidersWrap = document.createElement("div");
          fpSlidersWrap.className = "at-nc-fp-sliders";
          const addPopSlider = (key, label, min, max, unit) => {
            const row = document.createElement("label");
            row.className = "at-cp-slider-row";
            const top = document.createElement("div");
            top.className = "at-cp-slider-top";
            const lblS = document.createElement("span");
            lblS.textContent = label;
            const valS = document.createElement("span");
            valS.className = "at-cp-slider-val";
            valS.textContent = `${liveFraming[key]}${unit}`;
            top.appendChild(lblS);
            top.appendChild(valS);
            const inp = document.createElement("input");
            inp.type = "range";
            inp.min = String(min);
            inp.max = String(max);
            inp.value = String(liveFraming[key]);
            inp.className = "at-cp-slider";
            inp.setAttribute("aria-label", label);
            setRangePct(inp, liveFraming[key], min, max);
            inp.addEventListener("input", () => {
              liveFraming[key] = Math.max(min, Math.min(max, Number(inp.value) || 0));
              framingDirty = true;
              valS.textContent = `${liveFraming[key]}${unit}`;
              setRangePct(inp, liveFraming[key], min, max);
              applyLiveFraming(liveFraming);
              for (const { btn, pr } of fpPresetMap.values()) {
                btn.classList.toggle(
                  "active",
                  liveFraming.gap === pr.gap &&
                    liveFraming.fade === pr.fade &&
                    liveFraming.ambient === pr.ambient &&
                    liveFraming.dim === pr.dim
                );
              }
              fpReset.style.visibility = "visible";
            });
            row.appendChild(top);
            row.appendChild(inp);
            fpSlidersWrap.appendChild(row);
            fpSliders[key] = { inp, valEl: valS, min, max, unit };
          };
          addPopSlider("gap", "Title separation", 180, 340, "px");
          addPopSlider("fade", "Bottom fade", 0, 100, "%");
          addPopSlider("ambient", "Background wash", 0, 100, "%");
          addPopSlider("dim", "Cover dim", 0, 80, "%");
          framingPop.appendChild(fpSlidersWrap);

          const fpFoot = document.createElement("div");
          fpFoot.className = "at-nc-fp-foot";
          const fpCancel = document.createElement("button");
          fpCancel.type = "button";
          fpCancel.className = "at-note-cover-btn";
          fpCancel.textContent = "Cancel";
          fpCancel.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeFramingPopover("revert");
          });
          const fpDone = document.createElement("button");
          fpDone.type = "button";
          fpDone.className = "at-note-cover-btn is-accent";
          fpDone.dataset.action = "note-save-framing";
          fpDone.textContent = "Done";
          fpDone.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeFramingPopover("save");
          });
          fpFoot.appendChild(fpCancel);
          fpFoot.appendChild(fpDone);
          framingPop.appendChild(fpFoot);

          fpReset.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            liveFraming = { ...defaults };
            framingDirty = true;
            applyLiveFraming(liveFraming);
            syncPopUi();
          });

          framingBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (framingPopOpen) {
              closeFramingPopover(framingDirty ? "save" : "revert");
            } else {
              liveFraming = { ...framing };
              framingDirty = false;
              syncPopUi();
              framingPopOpen = true;
              setExpanded(true);
              backdrop.classList.add("has-popover-open");
              ctrls.classList.add("has-popover-open");
              framingBtn.classList.add("is-active");
              framingBtn.setAttribute("aria-expanded", "true");
              framingPop.classList.add("is-open");
              framingPop.setAttribute("aria-hidden", "false");
              ensureDocHandlers();
            }
          });
          trayInner.appendChild(framingBtn);
        }

        let curPos = resolved.position;
        let isRepositioning = false;
        let dragStartY = 0;
        let dragStartPos = curPos;

        const repoBar = document.createElement("div");
        repoBar.className = "at-note-cover-repo-bar";
        repoBar.style.display = "none";
        const repoHint = document.createElement("span");
        repoHint.className = "at-note-cover-repo-hint";
        repoHint.textContent = `Drag vertically · ${curPos}%`;
        const repoSave = document.createElement("button");
        repoSave.type = "button";
        repoSave.className = "at-note-cover-btn is-accent";
        repoSave.dataset.action = "note-save-position";
        repoSave.textContent = "Save";
        const repoCancel = document.createElement("button");
        repoCancel.type = "button";
        repoCancel.className = "at-note-cover-btn";
        repoCancel.textContent = "Cancel";
        repoBar.appendChild(repoHint);
        repoBar.appendChild(repoSave);
        repoBar.appendChild(repoCancel);

        backdrop.appendChild(banner);
        backdrop.appendChild(repoBar);

        const exitReposition = (restore = false) => {
          isRepositioning = false;
          backdrop.classList.remove("is-repositioning");
          banner.classList.remove("is-repositioning");
          ctrls.style.display = "";
          repoBar.style.display = "none";
          if (restore && imgEl) {
            curPos = resolved.position;
            imgEl.style.objectPosition = `50% ${curPos}%`;
            repoHint.textContent = `Drag vertically · ${curPos}%`;
          }
          if (!isExpanded && !framingPopOpen) detachDocHandlers();
        };

        if (resolved.kind === "image" && imgEl && !isBookCover) {
          const repoBtn = document.createElement("button");
          repoBtn.type = "button";
          repoBtn.className = "at-note-cover-btn";
          repoBtn.dataset.action = "note-reposition-cover";
          if (typeof setAtButtonContent === "function") {
            setAtButtonContent(repoBtn, "arrow-up", "Reposition", { size: 12 });
          } else {
            repoBtn.textContent = "Reposition";
          }
          repoBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (framingPopOpen) closeFramingPopover(framingDirty ? "save" : "revert");
            isRepositioning = true;
            repoHint.textContent = `Drag vertically · ${curPos}%`;
            backdrop.classList.add("is-repositioning");
            banner.classList.add("is-repositioning");
            ctrls.style.display = "none";
            repoBar.style.display = "flex";
            ensureDocHandlers();
          });
          trayInner.appendChild(repoBtn);

          backdrop.addEventListener("pointerdown", (e) => {
            if (!isRepositioning || e.target.closest("button")) return;
            e.preventDefault();
            dragStartY = e.clientY;
            dragStartPos = curPos;
            backdrop.setPointerCapture?.(e.pointerId);
            const onMove = (me) => {
              const dy = me.clientY - dragStartY;
              curPos = Math.max(0, Math.min(100, Math.round(dragStartPos - dy * 0.4)));
              imgEl.style.objectPosition = `50% ${curPos}%`;
              repoHint.textContent = `Drag vertically · ${curPos}%`;
            };
            const onUp = () => {
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp);
            };
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
          });

          repoSave.addEventListener("click", async (e) => {
            e.preventDefault();
            e.stopPropagation();
            exitReposition(false);
            await this.setNoteCover(file, resolved.raw, curPos);
            new Notice("Cover position saved.");
          });
          repoCancel.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            exitReposition(true);
          });
        }

        const rmCoverBtn = document.createElement("button");
        rmCoverBtn.type = "button";
        rmCoverBtn.className = "at-note-cover-btn is-icon-only is-danger";
        rmCoverBtn.dataset.action = "note-remove-cover";
        rmCoverBtn.title = "Remove cover";
        rmCoverBtn.setAttribute("aria-label", "Remove cover");
        if (typeof mountAtIcon === "function") mountAtIcon(rmCoverBtn, "trash", { size: 12.5 });
        else rmCoverBtn.textContent = "Remove";
        rmCoverBtn.addEventListener("click", async (e) => {
          e.preventDefault();
          e.stopPropagation();
          detachDocHandlers();
          await this.setNoteCover(file, "", 50);
          new Notice("Cover removed.");
        });
        trayInner.appendChild(rmCoverBtn);

        const sepEl = document.createElement("span");
        sepEl.className = "at-nc-sep";
        sepEl.setAttribute("aria-hidden", "true");
        trayInner.appendChild(sepEl);

        const changeBtn = document.createElement("button");
        changeBtn.type = "button";
        changeBtn.className = "at-note-cover-btn is-primary";
        changeBtn.dataset.action = "note-change-cover";
        changeBtn.title = "Change cover";
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(changeBtn, "image", "Cover", { size: 12.5 });
        } else {
          changeBtn.textContent = "Cover";
        }
        changeBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (framingPopOpen) closeFramingPopover(framingDirty ? "save" : "revert");
          this.openCoverPickerModal(file, {
            currentCover: resolved.raw,
            currentPosition: curPos,
          });
        });

        ctrls.appendChild(disclosureBtn);
        ctrls.appendChild(tray);
        ctrls.appendChild(changeBtn);

        backdrop.appendChild(ctrls);
        if (framingPop) backdrop.appendChild(framingPop);
        if (scroller.firstChild) scroller.insertBefore(backdrop, scroller.firstChild);
        else scroller.appendChild(backdrop);
      } else {
        if (existingBackdrop) {
          try { existingBackdrop._atCleanup?.(); } catch (_) {}
          existingBackdrop.remove();
        }
        sizer.classList.remove("at-has-cover-pad");
        if (existingAdd && existingAdd.dataset.coverSig === sig) continue;
        const preservedCraftBar = existingAdd?.querySelector?.(":scope > .at-note-cover-add-bar > .at-note-craft-bar") || null;
        if (preservedCraftBar) preservedCraftBar.remove();
        if (existingAdd) existingAdd.remove();

        const wrap = document.createElement("div");
        wrap.className = "at-note-cover-wrap is-empty";
        wrap.dataset.coverPath = file.path;
        wrap.dataset.coverSig = sig;
        wrap.style.setProperty("--at-accent", preset.accent);
        wrap.style.setProperty("--at-accent-soft", preset.soft);

        const addBar = document.createElement("div");
        addBar.className = "at-note-cover-add-bar";
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "at-note-add-cover-btn";
        addBtn.dataset.action = "note-add-cover";
        addBtn.title = "Add a note cover or gradient banner";
        addBtn.setAttribute("aria-label", "Add cover");
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(addBtn, "image", "Add cover", { size: 12 });
        } else {
          addBtn.textContent = "+ Add cover";
        }
        addBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openCoverPickerModal(file);
        });
        addBar.appendChild(addBtn);
        if (preservedCraftBar) addBar.appendChild(preservedCraftBar);
        wrap.appendChild(addBar);

        const pusher = isPreview ? sizer.querySelector?.(":scope > .markdown-preview-pusher") : null;
        if (pusher) {
          if (pusher.nextSibling) sizer.insertBefore(wrap, pusher.nextSibling);
          else sizer.appendChild(wrap);
        } else if (sizer.firstChild) {
          sizer.insertBefore(wrap, sizer.firstChild);
        } else {
          sizer.appendChild(wrap);
        }
      }
    }

    if (!hasRealSizer && retryDepth < 2 && !this._unloaded) {
      setTimeout(() => {
        if (this._unloaded || !containerEl.isConnected) return;
        this.renderNoteCoverBanner(containerEl, file, fm, mode, retryDepth + 1);
      }, 90);
    }
  },

  _hasNoteCover(file, fm = {}) {
    if (!file || !file.path) return false;
    const cachedFm = this.app?.metadataCache?.getFileCache?.(file)?.frontmatter || {};
    const ovFm = this.getFmOverride?.(file.path) || {};
    const effFm = Object.assign({}, cachedFm, fm || {}, ovFm);
    const rawCover = String(effFm.cover || effFm.banner || effFm.localCoverImage || "").trim();
    if (!rawCover) return false;
    const resolved = this.resolveCoverSource(rawCover, 50);
    return resolved.kind !== "none";
  },

  _applyCoverActionButtonState(btn, hasCover, opts = {}) {
    if (!btn) return;
    const active = Boolean(hasCover);
    const label = active ? opts.editLabel || "Edit cover" : opts.addLabel || "Cover";
    const size = Number(opts.iconSize) > 0 ? Number(opts.iconSize) : 12;
    btn.classList.toggle("has-cover", active);
    btn.dataset.hasCover = active ? "1" : "0";
    btn.title = active ? "Edit, frame, or remove note cover" : "Add a note cover or gradient banner";
    btn.setAttribute("aria-label", active ? "Edit note cover" : "Add note cover");
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(btn, "image", label, { size, accent: active });
    } else {
      btn.textContent = label;
    }
  },

  syncCoverActionButtons(filePath, hasCover) {
    if (!filePath || typeof document === "undefined") return;
    for (const btn of Array.from(document.querySelectorAll(".at-cover-action-btn[data-cover-path]"))) {
      if (btn.dataset.coverPath !== filePath) continue;
      this._applyCoverActionButtonState(btn, hasCover, {
        addLabel: btn.dataset.addLabel || "Cover",
        editLabel: btn.dataset.editLabel || "Edit cover",
        iconSize: Number(btn.dataset.iconSize) || 12,
      });
    }
  },

  createCoverActionButton(containerEl, file, fm = {}, opts = {}) {
    if (!containerEl || !file || !file.path) return null;
    const hasCover = this._hasNoteCover(file, fm);
    const baseCls = opts.cls ? String(opts.cls) : "at-db-ghost-btn";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `${baseCls} at-cover-action-btn${hasCover ? " has-cover" : ""}`;
    btn.dataset.action = "note-open-cover";
    btn.dataset.coverPath = file.path;
    if (opts.addLabel) btn.dataset.addLabel = String(opts.addLabel);
    if (opts.editLabel) btn.dataset.editLabel = String(opts.editLabel);
    if (opts.iconSize) btn.dataset.iconSize = String(opts.iconSize);
    this._applyCoverActionButtonState(btn, hasCover, opts);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.openCoverPickerModal(file, {
        fm: fm || {},
        onSaved: opts.onSaved,
      });
    });
    containerEl.appendChild(btn);
    return btn;
  },
});
