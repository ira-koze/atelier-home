/**
 * ============================================================================
 * THE ATELIER — Agenda Shell, Calendar Views & Events (09-view-studio-calendar.js)
 * ============================================================================
 *
 * Responsibility:
 *   Owns the Agenda space topbar/routing shell, all four calendar surface
 *   renderers (Day, Week, Month, Year), proportional timegrid drag/resize/
 *   overlap layout, CalDAV / Nextcloud event CRUD & sync, shared task/project
 *   visual metadata helpers, and Calendar <-> Native Memos / Vault transitions.
 *
 * Section Map & Key Prototype Methods (mounted onto AtelierStudioView.prototype):
 *   1. Agenda Shell & Routing
 *      - renderCalendar
 *   2. Calendar Views & Timegrid Layout
 *      - _attachOffscreenEventPills, renderDayView, renderWeekView,
 *        renderMonthView, renderYearView
 *   3. Shared Task & Project Visual Metadata Helpers
 *      - _resolveTaskPrio, _getProjectColor, _getTaskBlockColor,
 *        _getProjectDeadline
 *   4. Calendar Event CRUD, CalDAV / Nextcloud Sync & Modals
 *      - _formatCalendarEventTitle, _runCalendarSyncCli, _matchEventLine,
 *        updateCalendarEvent, deleteCalendarEvent, openCalendarConnectDialog,
 *        openCalendarEventModal, pushCalendarEventToNextcloud
 *   5. Calendar <-> Native Memos & Cross-Space Vault Transitions
 *      - _getNativeMemosDir, quickJotToNativeMemos, toggleCalendarMemoCheckbox,
 *        renderDateMemosSection, promoteCalendarEventToTask,
 *        demoteCalendarEventToMemo, convertTaskToVaultNote, demoteTaskToMemo
 *
 * Dependencies & Sibling Modules:
 *   - Requires AtelierStudioView defined in 07-view-studio-shell.js
 *   - Uses CORE helpers from 02-core.js, 02c-tasks-native-core.js,
 *     02d-memos-core.js, and 02e-planner-core.js
 *   - Cooperates with 09b-view-studio-tasks.js (Native Tasks Space) and
 *     09c-view-studio-day-planning.js (Day Planning, Time Frames & Rollover)
 * ============================================================================
 */

(function registerStudioCalendarMethods() {
  class _StudioCalendarMethods {
  /* --------------------------------------------------------------------------
     SECTION 1 — AGENDA SHELL & ROUTING
     -------------------------------------------------------------------------- */
  toggleMiniCalendar(trigger, fromNote = false) {
    if (this._closeMiniCalendar) return this._closeMiniCalendar();
    const doc = this.contentEl.ownerDocument;
    const win = doc.defaultView;
    const panel = doc.body.createDiv({ cls: "at-floating-month", attr: { role: "dialog", "aria-label": "Mini Calendar" } });
    const head = panel.createDiv();
    const summary = head.createDiv({ cls: "at-month-summary" });
    const heading = summary.createEl("strong");
    const subtitle = summary.createEl("small");
    const icon = (el, name) => {
      if (obsidianMod.setIcon) obsidianMod.setIcon(el, name);
    };
    const button = (parent, text, label, action) => {
      const b = parent.createEl("button", { text, attr: { type: "button", title: label, "aria-label": label } });
      b.onclick = action;
      return b;
    };
    let pinned = fromNote;
    let selected = fromNote ? window.moment() : window.moment(this.selectedDate);
    const saved = this.plugin._miniCalendarBounds;
    if (saved) Object.assign(panel.style, saved);
    const close = this._closeMiniCalendar = () => {
      panel._stopCheck?.();
      observer.disconnect();
      win.clearInterval(clock);
      this._refreshMiniCalendar = null;
      this._showCalendarCommands = null;
      panel.remove();
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("keydown", escape, true);
      win.removeEventListener("resize", clamp);
      this._closeMiniCalendar = null;
    };
    const outside = e => {
      if (!pinned && !panel.contains(e.target) && !trigger?.contains(e.target) && !e.target.closest?.(".modal-container,.menu,.at-calendar-status")) close();
    };
    const escape = e => {
      if (e.key !== "Escape" || panel._stopCheck || doc.querySelector(".modal-container")) return;
      if (!commands.box.hidden) { e.stopPropagation(); commands.hide(); searchButton.focus(); return; }
      if (!editor.hidden) { e.stopPropagation(); editor.hidden = true; return; }
      if (!pinned || panel.contains(e.target)) {
        e.stopPropagation();
        close();
        trigger?.focus();
      }
    };
    const pin = button(head, "Pin", "Keep open", () => {
      pinned = !pinned;
      icon(pin, pinned ? "pin-off" : "pin");
      pin.title = pinned ? "Unpin" : "Keep open";
      pin.setAttribute("aria-label", pin.title);
      pin.setAttribute("aria-pressed", String(pinned));
    });
    icon(pin, pinned ? "pin-off" : "pin");
    pin.title = pinned ? "Unpin" : "Keep open";
    pin.setAttribute("aria-label", pin.title);
    pin.setAttribute("aria-pressed", String(pinned));
    const collapse = button(head, "−", "Collapse calendar", () => {
      panel.classList.toggle("is-folded", !body.hidden);
      body.hidden = !body.hidden;
      icon(collapse, body.hidden ? "chevron-down" : "chevron-up");
      collapse.title = body.hidden ? "Expand calendar" : "Collapse calendar";
      collapse.setAttribute("aria-label", collapse.title);
      clamp();
    });
    icon(collapse, "chevron-up");
    icon(button(head, "×", "Close calendar", close), "x");
    const body = panel.createDiv();
    const monthCard = body.createDiv({ cls: "at-month-card" });
    const progress = monthCard.createDiv({ cls: "at-month-progress" });
    const meters = ["year", "day"].map(unit => {
      const box = progress.createDiv();
      const bar = box.createEl("progress", { attr: { max: "1", "aria-label": unit + " elapsed" } });
      return { unit, bar, label: box.createSpan(), left: box.createSpan() };
    });
    const updateClock = () => {
      const now = window.moment();
      for (const { unit, bar, label, left } of meters) {
        const start = now.clone().startOf(unit);
        const end = start.clone().add(1, unit);
        const ratio = (now - start) / (end - start);
        bar.value = ratio;
        label.setText((ratio * 100).toFixed(1) + "% of " + (unit === "year" ? now.year() : "today"));
        const mins = Math.ceil((end - now) / 60000);
        left.setText(unit === "year" ? end.diff(now, "days") + " days left"
          : Math.floor(mins / 60) + "h " + mins % 60 + "m left");
      }
      for (const row of agenda.querySelectorAll("[data-start]")) {
        const remaining = Math.ceil((Number(row.dataset.end) - now) / 60000);
        const active = now >= Number(row.dataset.start) && remaining > 0;
        row.classList.toggle("is-live", active);
        row.querySelector(".at-month-live").setText(active ? remaining + "m left" : "");
      }
    };
    const nav = monthCard.createDiv({ cls: "at-month-nav" });
    const step = (delta, unit) => { selected.add(delta, unit); draw(); };
    const back = button(nav, "‹", "Previous month", () => step(-1, week ? "week" : "month"));
    const title = nav.createEl("strong");
    button(nav, "Today", "Show today", () => { selected = window.moment(); draw(); });
    const forward = button(nav, "›", "Next month", () => step(1, week ? "week" : "month"));
    nav.prepend(title);
    const grid = monthCard.createDiv({ cls: "at-floating-days" });
    let week = false;
    const fold = button(nav, "Week", "Show selected week", () => {
      week = !week;
      back.title = week ? "Previous week" : "Previous month";
      forward.title = week ? "Next week" : "Next month";
      for (const b of [back, forward]) b.setAttribute("aria-label", b.title);
      fold.setText(week ? "Month" : "Week");
      fold.title = week ? "Show full month" : "Show selected week";
      fold.setAttribute("aria-label", fold.title);
      draw();
    });
    const dayBar = body.createDiv({ cls: "at-floating-date" });
    button(dayBar, "‹", "Previous day", () => step(-1, "day"));
    const dayTitle = dayBar.createEl("strong", { attr: { "aria-live": "polite" } });
    button(dayBar, "›", "Next day", () => step(1, "day"));
    const openDay = button(dayBar, "Open day", "Open day in Atelier", async () => {
      this.selectedDate = selected.format("YYYY-MM-DD");
      this.calMonth = selected.clone().startOf("month");
      this.calMode = "day";
      if (!pinned) close();
      await this.app.workspace.revealLeaf(this.leaf);
      if (this.activeTab === "calendar") this.render();
      else this.navigateToTab("calendar");
    });
    icon(openDay, "arrow-up-right");
    const mark = button(dayBar, "Mark", "Mark this day with a color and note", () => editDay(selected.format("YYYY-MM-DD")));
    icon(mark, "palette");
    const agenda = body.createDiv({ cls: "at-floating-agenda" });
    const editor = panel.createDiv({ cls: "at-month-editor" });
    editor.hidden = true;
    const colors = ["#e45358", "#f58c37", "#ebbc24", "#42b873", "#4989ea", "#9567d6", "#dd6299"];
    const marks = () => this.plugin.settings.miniCalendarMarks || {};
    const editDay = iso => {
      editor.empty();
      editor.hidden = false;
      editor.createEl("strong", { text: window.moment(iso).format("dddd, MMM D") });
      const palette = editor.createDiv();
      let color = marks()[iso]?.color || colors[4];
      colors.forEach((value, i) => {
        const swatch = button(palette, "", ["Red","Orange","Yellow","Green","Blue","Purple","Pink"][i], () => {
          color = value;
          for (const b of palette.children) b.setAttribute("aria-pressed", String(b === swatch));
        });
        swatch.style.backgroundColor = value;
        swatch.setAttribute("aria-pressed", String(value === color));
      });
      const note = editor.createEl("input", { attr: { type: "text", maxlength: "60", placeholder: "What makes this day special?", "aria-label": "Day note" } });
      note.value = marks()[iso]?.note || "";
      const actions = editor.createDiv();
      const save = async clear => {
        const next = { ...marks() };
        if (clear) delete next[iso];
        else next[iso] = { color, note: note.value.trim() };
        this.plugin.settings.miniCalendarMarks = next;
        editor.hidden = true;
        draw();
        try { await this.plugin.saveSettings(); }
        catch { new Notice("Day marker could not be saved"); }
      };
      if (marks()[iso]) button(actions, "Clear", "Remove day marker", () => save(true));
      button(actions, "Cancel", "Cancel", () => { editor.hidden = true; });
      button(actions, "Save", "Save day marker", () => save(false)).addClass("mod-cta");
      note.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") save(false); };
      note.focus();
    };
    const compact = button(head, "List", "Show only the daily agenda", () => {
      const listOnly = !body.classList.contains("is-list") && monthCard.offsetHeight > 0;
      body.classList.toggle("is-list", listOnly);
      body.classList.toggle("show-month", !listOnly && panel.clientHeight < 434);
      icon(compact, listOnly ? "calendar-days" : "list");
      compact.title = listOnly ? "Show month grid" : "Show only the daily agenda";
      compact.setAttribute("aria-label", compact.title);
      clamp();
    });
    icon(compact, "list");
    head.insertBefore(compact, pin);
    const renderAgenda = () => {
      const iso = selected.format("YYYY-MM-DD");
      heading.setText(selected.format("ddd, MMM D"));
      dayTitle.setText(selected.isSame(window.moment(), "day") ? "Today" : selected.format("ddd, MMM D"));
      const scroll = agenda.dataset.date === iso ? agenda.scrollTop : 0;
      agenda.dataset.date = iso;
      agenda.empty();
      const rows = [
        ...(this.data?.tasksByDate?.[iso] || []).map(task => ({
          task, title: task.text, time: task.startTime, end: task.endTime
        })),
        ...(this.data?.eventsByDate?.[iso] || []).map(event => ({
          event, title: this._formatCalendarEventTitle(event.title).title, time: event.time
        })),
      ];
      const minutes = item => /^\d{1,2}:\d{2}/.test(item.time || "")
        ? CORE.timeToMinutes(item.time.split(/[^0-9:]/)[0]) : item.task ? 1441 : -1;
      rows.sort((a, b) => minutes(a) - minutes(b));
      subtitle.setText(rows.length ? rows.length + (rows.length === 1 ? " scheduled item" : " scheduled items") : "No plans");
      const marker = marks()[iso];
      if (marker?.note) {
        const memo = button(agenda, marker.note, "Edit day note", () => editDay(iso));
        memo.addClass("at-month-note");
        memo.style.borderLeftColor = marker.color;
      }
      if (!rows.length) agenda.createSpan({ text: this.data ? "No tasks or events scheduled" : "Loading schedule…" });
      for (const item of rows) {
        const row = agenda.createDiv();
        const task = item.task;
        if (task?.file && !task.isEmail) {
          const check = row.createEl("input", { attr: { type: "checkbox", "aria-label": "Complete " + item.title } });
          check.onchange = async () => {
            check.disabled = true;
            try {
              await this.toggleTask(task);
              if (row.isConnected) await this.collectVaultData(true);
            } catch {
              check.checked = false;
              check.disabled = false;
              new Notice("Could not refresh this task. Check the original note.");
            }
          };
        }
        const detail = button(row, "", item.title, () => {
          if (task) this.openTaskInspector(task);
          else this.openCalendarEventModal(item.event);
        });
        if (task && (!task.file || task.isEmail)) detail.disabled = true;
        if (task?.file && !task.isEmail) {
          const menu = e => {
            e.preventDefault();
            const menu = new obsidianMod.Menu();
            const add = (name, fn) => menu.addItem(i => i.setTitle(name).onClick(fn));
            add("Edit task", () => this.openTaskInspector(task));
            add("Move to tomorrow", () => this.rescheduleTaskToDate(task, window.moment().add(1, "day").format("YYYY-MM-DD")));
            add("Move one week later", () => this.rescheduleTaskToDate(task, window.moment(iso).add(7, "days").format("YYYY-MM-DD")));
            add("Move to one hour from now", () => {
              const next = window.moment().add(1, "hour");
              const range = CORE.parseTimeRange(task.startTime, task.endTime);
              const end = next.clone().add(range?.durationMin || 30, "minutes");
              return this.rescheduleTaskTimeBlock(task, next.format("YYYY-MM-DD"), next.format("HH:mm"),
                end.isSame(next, "day") ? end.format("HH:mm") : "");
            });
            menu.showAtMouseEvent(e);
          };
          detail.oncontextmenu = menu;
          button(row, "…", "Task actions", menu).addClass("at-month-more");
        }
        if (item.event?.color && win.CSS?.supports("color", item.event.color)) row.style.setProperty("--item-color", item.event.color);
        const timing = detail.createEl("small", { text: minutes(item) === -1 ? "All day" : item.time
          ? CORE.formatTimeRangeDisplay(item.time, item.end || "", this.plugin.settings.timeFormat || "12h") : "Anytime" });
        timing.createSpan({ cls: "at-month-live" });
        detail.createSpan({ text: item.title });
        if (item.event) {
          const links = atelierInviteLinks(item.event);
          const meeting = links.find(l => l.provider);
          if (meeting) button(row, "Join", "Join " + meeting.provider, () => atelierOpenInvite(meeting)).addClass("at-month-join");
          const menu = e => {
            e.preventDefault();
            const menu = new obsidianMod.Menu();
            const add = (name, fn) => menu.addItem(i => i.setTitle(name).onClick(fn));
            if (meeting) {
              add("Join " + meeting.provider, () => atelierOpenInvite(meeting));
              add("Camera and mic check", () => atelierCallPreview(panel, meeting));
            }
            if (meeting?.id) add("Copy meeting ID", () => atelierCalendarCopy(meeting.id));
            add("Copy event details", () => atelierCalendarCopy([iso, item.time, item.title, item.event.location, item.event.description || item.event.note].filter(Boolean).join("\n")));
            for (const link of links.slice(0, 10)) add("Open " + link.host + " · " + new URL(link.url).pathname.slice(0, 35), () => atelierOpenInvite(link));
            add(item.event.readOnly ? "Event details" : "Edit or delete", () => this.openCalendarEventModal(item.event));
            menu.showAtMouseEvent(e);
          };
          detail.oncontextmenu = menu;
          const more = button(row, "…", "Event actions and invite links", menu);
          more.addClass("at-month-more");
        }
        const range = CORE.parseTimeRange(item.time, item.end);
        if (range && (item.end || /[-–]/.test(item.time))) {
          const at = n => new Date(selected.year(), selected.month(), selected.date(), 0, n).getTime();
          row.dataset.start = String(at(range.startMin));
          row.dataset.end = String(at(range.endMin));
        }
      }
      agenda.scrollTop = scroll;
    };
    const move = (x, y) => {
      panel.style.left = Math.max(8, Math.min(x, win.innerWidth - panel.offsetWidth - 8)) + "px";
      panel.style.top = Math.max(8, Math.min(y, win.innerHeight - panel.offsetHeight - 8)) + "px";
    };
    const clamp = () => move(panel.offsetLeft, panel.offsetTop);
    const remember = () => {
      const { left, top, width, height } = panel.style;
      this.plugin._miniCalendarBounds = { left, top, width, height };
    };
    const grip = button(panel, "◢", "Resize calendar · Arrow keys to resize · Double-click to reset", () => {});
    grip.className = "at-month-grip";
    grip.setAttribute("aria-label", "Resize calendar");
    const resize = (width, height, right) => {
      panel.style.width = Math.min(right - 8, Math.max(288, width)) + "px";
      panel.style.height = Math.min(win.innerHeight - panel.offsetTop - 8, Math.max(220, height)) + "px";
      move(right - panel.offsetWidth, panel.offsetTop);
      remember();
    };
    grip.onpointerdown = e => {
      e.preventDefault();
      const { width, height, right } = panel.getBoundingClientRect();
      grip.setPointerCapture(e.pointerId);
      grip.onpointermove = ev => resize(width + e.clientX - ev.clientX, height + ev.clientY - e.clientY, right);
      grip.onlostpointercapture = () => { grip.onpointermove = null; };
    };
    grip.onkeydown = e => {
      if (!e.key.startsWith("Arrow")) return;
      e.stopPropagation();
      e.preventDefault();
      const { width, height, right } = panel.getBoundingClientRect();
      resize(width + (e.key === "ArrowLeft" ? 16 : e.key === "ArrowRight" ? -16 : 0),
        height + (e.key === "ArrowDown" ? 16 : e.key === "ArrowUp" ? -16 : 0), right);
    };
    grip.ondblclick = () => {
      panel.style.width = panel.style.height = "";
      clamp();
      remember();
    };
    head.onpointerdown = e => {
      if (e.button || e.target.closest("button")) return;
      const dx = e.clientX - panel.offsetLeft, dy = e.clientY - panel.offsetTop;
      head.setPointerCapture(e.pointerId);
      head.onpointermove = ev => move(ev.clientX - dx, ev.clientY - dy);
      head.onlostpointercapture = () => { head.onpointermove = null; remember(); };
    };
    const draw = () => {
      const month = selected.clone().startOf("month");
      title.setText(month.format("MMMM YYYY"));
      renderAgenda();
      updateClock();
      grid.empty();
      const monday = this.plugin.settings.weekStartsOn === "monday";
      const date = month.clone().subtract((month.day() + (monday ? 6 : 0)) % 7, "days");
      for (let i = 0; i < 7; i++) grid.createSpan({ text: date.clone().add(i, "days").format("dd") });
      if (week) date.add(Math.floor(selected.clone().startOf("day").diff(date, "days") / 7) * 7, "days");
      for (let i = 0; i < (week ? 7 : 42); i++, date.add(1, "day")) {
        const iso = date.format("YYYY-MM-DD");
        const count = (this.data?.eventsByDate?.[iso]?.length || 0) + (this.data?.tasksByDate?.[iso]?.length || 0);
        const day = button(grid, date.format("D"), date.format("LL") + " · " + count + " scheduled", () => {
          selected = window.moment(iso);
          draw();
          grid.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
        });
        if (count) {
          const dots = day.createSpan({ cls: "at-month-dots" });
          for (let j = 0; j < Math.min(count, 3); j++) dots.createSpan();
        }
        const marker = marks()[iso];
        if (marker && colors.includes(marker.color)) {
          day.style.setProperty("--marker", marker.color);
          day.addClass("is-marked");
          if (marker.note) day.title += " · " + marker.note;
        }
        day.oncontextmenu = e => { e.preventDefault(); editDay(iso); };
        if (date.month() !== month.month()) day.addClass("is-adjacent");
        if (date.isSame(window.moment(), "day")) day.setAttribute("aria-current", "date");
        day.setAttribute("aria-pressed", String(iso === selected.format("YYYY-MM-DD")));
      }
      clamp();
    };
    const observer = new win.ResizeObserver(() => {
      if (body.hidden) return;
      if (panel.clientHeight >= 434) body.classList.remove("show-month");
      const listOnly = monthCard.offsetHeight === 0;
      icon(compact, listOnly ? "calendar-days" : "list");
      compact.title = listOnly ? "Show month grid" : "Show only the daily agenda";
      compact.setAttribute("aria-label", compact.title);
    });
    observer.observe(panel);
    const commands = atelierCalendarCommands(panel, this, () => selected, date => {
      selected = date;
      draw();
    }, draw);
    this._showCalendarCommands = (value = "") => {
      if (body.hidden) collapse.click();
      editor.hidden = true;
      commands.show(value);
    };
    const searchButton = button(head, "Find", "Search, create or jump to a date", () => commands.box.hidden ? this._showCalendarCommands() : commands.hide());
    icon(searchButton, "search");
    head.insertBefore(searchButton, compact);
    panel.addEventListener("keydown", e => {
      if (e.target.closest("input,textarea") || e.altKey) return;
      if (e.key.toLowerCase() === "f" || e.key === "/") {
        e.preventDefault(); e.stopPropagation(); this._showCalendarCommands();
      }
    });
    this._refreshMiniCalendar = draw;
    const clock = win.setInterval(updateClock, 30000);
    this._refreshMiniCalendar();
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("keydown", escape, true);
    win.addEventListener("resize", clamp);
    pin.focus();
  }

  renderCalendar(shell, data) {
    const todayStr = window.moment().format("YYYY-MM-DD");
    const sel = window.moment(this.selectedDate);
    if (this.calendarFullScreen && (this.calMode === "tasks" || this.calMode === "habits")) {
      this.calMode = "month";
    }
    // Planning Mode is strictly scoped to Day View: auto-exit cleanly whenever switching away
    if (this.calMode !== "day" && this._morgenPlanState) {
      this._morgenPlanState = null;
    }
    shell.addClass("at-cal-wrap");
    this._syncTaskColorAttrs(shell);

    const sec = shell.createDiv({ cls: "at-sec-head at-cal-head" });
    const titleWrap = sec.createDiv({ cls: "at-cal-head-lead" });
    titleWrap.createEl("h2", { cls: "at-sec-title", text: this.calendarFullScreen ? "Full Calendar" : "Agenda" });

    // Inline Mode Switch right beside "Tasks & Calendar" title (saves an entire row across Tasks/Day/Week/Month/Year!)
    const seg = titleWrap.createDiv({ cls: "at-seg-group" });
    const segModes = [
      ...(!this.calendarFullScreen ? [["tasks", "Tasks"]] : []),
      ["day", "Day"],
      ["week", "Week"],
      ["month", "Month"],
      ["year", "Year"],
      ...(!this.calendarFullScreen && this.plugin.settings.showHabits !== false ? [["habits", "Habits"]] : []),
    ];
    for (const [m, label] of segModes) {
      const b = seg.createEl("button", {
        cls: `at-seg-btn${this.calMode === m ? " active" : ""}`,
        text: label,
      });
      b.addEventListener("click", () => {
        if (this.calMode !== m) this.plugin.playSound?.("click");
        if (m !== "day") this._morgenPlanState = null;
        this.calMode = m;
        this.calMonth = window.moment(this.selectedDate).startOf("month");
        this.render({ preserveScroll: false });
      });
    }

    const mini = sec.createEl("button", { cls: "at-action-btn at-quiet-btn is-icon at-cal-mini-btn",
      attr: { type: "button", title: "Toggle Mini Calendar", "aria-label": "Toggle Mini Calendar" } });
    mountAtIcon(mini, "calendar", { size: 14 });
    mini.onclick = () => this.toggleMiniCalendar(mini);
    const fullCalBtn = sec.createEl("button", {
      cls: `at-action-btn at-cal-full-btn${this.calendarFullScreen ? " accent" : " at-quiet-btn is-icon"}`,
      attr: {
        type: "button",
        title: this.calendarFullScreen ? "Exit Full Calendar (Esc)" : "Full Calendar",
        "aria-label": this.calendarFullScreen ? "Exit Full Calendar" : "Full Calendar",
      },
    });
    if (this.calendarFullScreen) {
      setAtButtonContent(fullCalBtn, "collapse", "Exit Full", { size: 12.5 });
    } else {
      mountAtIcon(fullCalBtn, "expand", { size: 13 });
    }
    fullCalBtn.addEventListener("click", () => {
      this.calendarFullScreen = !this.calendarFullScreen;
      if (this.calendarFullScreen && this.calMode === "tasks") {
        this.calMode = "month";
      }
      this.render({ preserveScroll: false });
    });

    // Calendar toolbar — four calm controls: ‹ Today ›  ·  Plan Day  ·  View ⋯  ·  + Event
    // (omitted on Tasks & Habits, which carry their own headers)
    if (this.calMode !== "tasks" && this.calMode !== "habits") {
      const toolbar = shell.createDiv({ cls: "at-cal-toolbar" });
      const nav = toolbar.createDiv({ cls: "at-top-actions" });
      const s = this.plugin.settings;

      // Side-pane toggle only exists where a side pane exists (Day & Month, wide panes or already hidden)
      let paneToggle = null;
      if (this.calMode === "day" || this.calMode === "month") {
        const isHidden = Boolean(s.hideCalendarTasksPane);
        const studioWidth = this.contentEl?.clientWidth || window.innerWidth || 1440;
        const isStackedNarrow = studioWidth <= 1050;
        if (!isStackedNarrow || isHidden) {
          const noun = this.calMode === "month" ? "Agenda" : "Tasks";
          paneToggle = { isHidden, label: isHidden ? `Show ${noun}` : `Hide ${noun}` };
        }
        let prevNarrow = isStackedNarrow;
        let resizeTimer = null;
        const onCalResize = () => {
          if (resizeTimer) clearTimeout(resizeTimer);
          resizeTimer = setTimeout(() => {
            if (this.activeTab !== "calendar" || (this.calMode !== "day" && this.calMode !== "month")) return;
            const nowNarrow = (this.contentEl?.clientWidth || window.innerWidth || 1440) <= 1050;
            if (nowNarrow !== prevNarrow) {
              prevNarrow = nowNarrow;
              this.render({ preserveScroll: true });
            }
          }, 180);
        };
        window.addEventListener("resize", onCalResize);
        this._registerCleanup?.(() => {
          if (resizeTimer) clearTimeout(resizeTimer);
          window.removeEventListener("resize", onCalResize);
        });
      }

      const shiftPeriod = (dir) => {
        if (this.calMode === "day") {
          this.selectedDate = sel.clone().add(dir, "days").format("YYYY-MM-DD");
          this.calMonth = window.moment(this.selectedDate).startOf("month");
        } else if (this.calMode === "week") {
          this.selectedDate = sel.clone().add(dir, "weeks").format("YYYY-MM-DD");
          this.calMonth = window.moment(this.selectedDate).startOf("month");
        } else if (this.calMode === "month") {
          this.calMonth = this.calMonth.clone().add(dir, "months");
          this.selectedDate = this.calMonth.format("YYYY-MM-DD");
        } else {
          this.calMonth = this.calMonth.clone().add(dir, "years");
          this.selectedDate = this.calMonth.format("YYYY-MM-DD");
        }
        this.render({ preserveScroll: true });
      };

      // 1. ‹ Today ›
      const navCluster = nav.createDiv({ cls: "at-cal-nav-cluster", attr: { role: "group", "aria-label": "Move through dates" } });
      const prevB = navCluster.createEl("button", {
        cls: "at-action-btn at-cal-nav-ico-btn",
        attr: { type: "button", title: "Previous (←)", "aria-label": "Previous" },
      });
      mountAtIcon(prevB, "chevron-left", { size: 14 });
      prevB.addEventListener("click", () => shiftPeriod(-1));
      const todayB = navCluster.createEl("button", { cls: "at-action-btn at-cal-today-btn", text: "Today", attr: { type: "button", title: "Jump to today (t)" } });
      todayB.addEventListener("click", () => {
        this.selectedDate = todayStr;
        this.calMonth = window.moment().startOf("month");
        this.render({ preserveScroll: true });
      });
      const nextB = navCluster.createEl("button", {
        cls: "at-action-btn at-cal-nav-ico-btn",
        attr: { type: "button", title: "Next (→)", "aria-label": "Next" },
      });
      mountAtIcon(nextB, "chevron-right", { size: 14 });
      nextB.addEventListener("click", () => shiftPeriod(1));

      // 2. Plan Day (Morgen.so Smart Daily Planner — strictly Day View, zero layout shift!)
      const hasFrames = this.calMode === "day" || this.calMode === "week";
      const isDayView = this.calMode === "day";
      if (isDayView) {
        const planActive = Boolean(this._morgenPlanState && this._morgenPlanState.date === this.selectedDate);
        const planBtn = nav.createEl("button", {
          cls: `at-action-btn at-plan-day-btn${planActive ? " active" : ""}`,
          attr: {
            type: "button",
            "data-action": "plan-day",
            "aria-label": planActive ? "Stop planning" : "Plan day",
            "aria-pressed": planActive ? "true" : "false",
            title: "Plan your day into adaptive Time Frames",
          },
        });
        setAtButtonContent(planBtn, "schedule-plan", planActive ? "Planning" : "Plan Day", { size: 12, accent: true });
        planBtn.addEventListener("click", () => {
          // Capture exact timeline scrollTop synchronously before toggle so toggling causes ZERO scroll/layout shift
          const curGridScroll = this.contentEl?.querySelector(".at-day-grid-panel .at-timegrid-scroll");
          if (curGridScroll) {
            this._dayGridDate = this.selectedDate;
            this._dayGridScrollTop = curGridScroll.scrollTop;
          }
          if (planActive) {
            this._morgenPlanState = null;
            this._morgenPlanMinimized = false;
            this.render({ preserveScroll: true });
            return;
          }
          this._morgenPlanMinimized = false;
          this._morgenPlanState = {
            date: this.selectedDate || todayStr,
            excluded: new Set(),
            overrides: {},
          };
          this.plugin.playSound?.("morph");
          this.render({ preserveScroll: true });
        });
      }

      // 3. Display — Frames overlay, Edit Frames, Workday Hours, side-pane toggle, Connect Calendar
      {
        const menuOpen = Boolean(this._calViewMenuOpen && this._calViewMenuMode === this.calMode);
        const framesOn = s.showCalendarFrames !== false;
        const connectedFeeds = Array.isArray(s.calendarFeeds) ? s.calendarFeeds : [];
        const activeFeedCount = connectedFeeds.filter((f) => f && f.enabled !== false).length;
        const wdHours =
          typeof CORE.getCalendarWorkdayHours === "function"
            ? CORE.getCalendarWorkdayHours(s)
            : { startHour: 6, endHour: 22, isFullDay: false, wrapsMidnight: false };
        const wdTf = s.timeFormat || "12h";
        const wdRangeMeta = wdHours.isFullDay
          ? "24h"
          : `${CORE.formatHourLabel(wdHours.startHour, wdTf)}–${CORE.formatHourLabel(wdHours.endHour % 24, wdTf)}`;
        const viewWrap = nav.createDiv({ cls: `at-display-wrap at-cal-view-wrap${menuOpen ? " is-open" : ""}` });
        const viewBtn = viewWrap.createEl("button", {
          cls: `at-action-btn at-display-btn at-cal-view-btn${menuOpen ? " is-active" : ""}`,
          attr: {
            type: "button",
            "data-action": "toggle-cal-view-menu",
            "aria-haspopup": "dialog",
            "aria-expanded": menuOpen ? "true" : "false",
            "aria-label": "Calendar display options",
            title: "Display options",
          },
        });
        setAtButtonContent(viewBtn, "layout-grid", "Display", { size: 12.5, accent: menuOpen || (paneToggle && paneToggle.isHidden) || (hasFrames && !framesOn) });
        const viewMenu = viewWrap.createDiv({
          cls: "at-display-menu at-cal-view-menu",
          attr: { role: "dialog", "aria-label": "Calendar display options" },
        });

        let unbindDoc = null;
        const closeViewMenu = (restoreFocus = false) => {
          this._calViewMenuOpen = false;
          viewWrap.removeClass("is-open");
          viewBtn.removeClass("is-active");
          viewBtn.setAttribute("aria-expanded", "false");
          if (unbindDoc) {
            unbindDoc();
            unbindDoc = null;
          }
          if (restoreFocus) viewBtn.focus({ preventScroll: true });
        };
        const bindDoc = () => {
          if (unbindDoc) return;
          const onDown = (ev) => {
            if (!viewWrap.isConnected || !viewWrap.contains(ev.target)) closeViewMenu();
          };
          const onKey = (ev) => {
            if (ev.key !== "Escape") return;
            ev.preventDefault();
            ev.stopPropagation();
            closeViewMenu(true);
          };
          const t = setTimeout(() => {
            document.addEventListener("pointerdown", onDown, true);
            document.addEventListener("keydown", onKey, true);
          }, 0);
          const off = () => {
            clearTimeout(t);
            document.removeEventListener("pointerdown", onDown, true);
            document.removeEventListener("keydown", onKey, true);
          };
          const unreg = this._registerCleanup ? this._registerCleanup(off) : () => {};
          unbindDoc = () => {
            off();
            unreg();
          };
        };
        viewBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (viewWrap.hasClass("is-open")) {
            closeViewMenu();
            return;
          }
          this._calViewMenuOpen = true;
          this._calViewMenuMode = this.calMode;
          viewWrap.addClass("is-open");
          viewBtn.addClass("is-active");
          viewBtn.setAttribute("aria-expanded", "true");
          bindDoc();
          viewMenu.querySelector("button")?.focus({ preventScroll: true });
        });
        if (menuOpen) bindDoc();

        const addRow = (cls, icon, label, meta, onClick, attrs = {}) => {
          const row = viewMenu.createEl("button", {
            cls: `at-display-row ${cls}`,
            attr: Object.assign({ type: "button" }, attrs),
          });
          const left = row.createSpan({ cls: "at-display-row-left" });
          mountAtIcon(left, icon, { size: 12.5 });
          left.createSpan({ cls: "at-display-row-lbl", text: label });
          if (meta) row.createSpan({ cls: `at-display-row-meta${meta.on ? " is-on" : ""}`, text: meta.text });
          row.addEventListener("click", (e) => {
            e.stopPropagation();
            onClick();
          });
          return row;
        };

        if (paneToggle) {
          addRow(
            `at-cal-pane-toggle${paneToggle.isHidden ? " active" : ""}`,
            paneToggle.isHidden ? "expand" : "collapse",
            paneToggle.label,
            { text: "[", on: false },
            async () => {
              s.hideCalendarTasksPane = !s.hideCalendarTasksPane;
              closeViewMenu();
              this.plugin.playSound?.("morph");
              await this.plugin.saveSettings();
              this.render({ preserveScroll: true });
            },
            { "aria-pressed": String(!paneToggle.isHidden), title: `${paneToggle.label} ([)` }
          );
        }
        if (hasFrames) {
          addRow(
            `at-frames-toggle-btn${framesOn ? " active" : ""}`,
            "layers",
            "Ideal Week Frames",
            { text: framesOn ? "On" : "Off", on: framesOn },
            async () => {
              s.showCalendarFrames = !framesOn;
              this._calViewMenuOpen = true;
              this._calViewMenuMode = this.calMode;
              this.plugin.playSound?.("morph");
              await this.plugin.saveSettings();
              this.render({ preserveScroll: true });
            },
            { "data-action": "toggle-frames", "aria-pressed": framesOn ? "true" : "false" }
          );
          addRow(
            "at-frames-edit-btn",
            "edit",
            "Edit Frames…",
            null,
            () => {
              closeViewMenu();
              this.openCalendarFramesDrawer();
            },
            { "data-action": "edit-frames" }
          );
        }
        addRow(
          `at-cal-workday-btn${this._workdaySetupOpen ? " active" : ""}`,
          "clock",
          "Workday Hours…",
          { text: wdRangeMeta, on: Boolean(s.calendarHoursConfigured) },
          () => {
            closeViewMenu();
            this._workdaySetupOpen = !this._workdaySetupOpen;
            this.render({ preserveScroll: true });
          },
          { "data-action": "configure-workday-hours" }
        );
        addRow(
          "at-cal-connect-btn",
          "link-2",
          "Connect Calendar…",
          activeFeedCount > 0 ? { text: `${activeFeedCount} linked`, on: true } : { text: "Add", on: false },
          () => {
            closeViewMenu();
            this.openCalendarConnectDialog();
          },
          { "data-action": "connect-calendar" }
        );
        if (activeFeedCount > 0) {
          addRow(
            "at-cal-refresh-feeds-btn",
            "sync",
            "Refresh Calendars",
            null,
            async () => {
              closeViewMenu();
              new Notice("Refreshing connected calendars…");
              await this.plugin.refreshCalendarFeeds?.(true);
            },
            { "data-action": "refresh-calendars" }
          );
        }
      }

      // 4. + Event (Calendar Event creation — works offline in vault and syncs with connected calendars)
      const phoneEvBtn = nav.createEl("button", {
        cls: "at-action-btn accent at-phone-event-btn",
        attr: {
          type: "button",
          "data-action": "new-phone-event",
          "aria-label": "New calendar event",
          "data-at-primary-capture": "calendar",
          title: "New calendar event",
        },
      });
      setAtButtonContent(phoneEvBtn, "calendar-plus", "Event", { size: 12.5 });
      phoneEvBtn.addEventListener("click", () => {
        const wd =
          typeof CORE.getCalendarWorkdayHours === "function"
            ? CORE.getCalendarWorkdayHours(this.plugin.settings)
            : { startHour: 6, gridEndHour: 22 };
        const nowM = window.moment();
        const minH = Math.max(0, wd.startHour);
        const maxH = Math.min(22, Math.max(minH + 1, (wd.gridEndHour || 22) - 1));
        const nextH = Math.min(maxH, Math.max(minH, nowM.hour() + 1));
        const st = `${String(nextH).padStart(2, "0")}:00`;
        const en = `${String(Math.min(23, nextH + 1)).padStart(2, "0")}:00`;
        this.openScheduleModal({
          date: this.selectedDate || todayStr,
          startTime: st,
          endTime: en,
          defaultTarget: "event",
        });
      });
    }

    // Display already shows the current range. Open its editor only on request.
    if (this._workdaySetupOpen && this.calMode !== "tasks" && this.calMode !== "habits") {
      this._renderCalendarWorkdaySetup(shell, this.plugin.settings.timeFormat || "12h");
    }

    if (this.calMode === "tasks") this.renderPlanifyTasksView(shell, data, todayStr);
    else if (this.calMode === "habits") this.renderHabitsStudio?.(shell, data, todayStr);
    else if (this.calMode === "day") this.renderDayView(shell, data, todayStr);
    else if (this.calMode === "week") this.renderWeekView(shell, data, todayStr);
    else if (this.calMode === "month") this.renderMonthView(shell, data, todayStr);
    else this.renderYearView(shell, data, todayStr);

    if (this.calMode === "day" || this.calMode === "month") {
      const dismissed = Array.isArray(this.plugin.settings.dismissedTips) ? this.plugin.settings.dismissedTips : [];
      if (!dismissed.includes("cal-fullwidth")) {
        const tip = shell.createDiv({ cls: "at-tip-whisper" });
        tip.createSpan({ text: "Tip · Press [ to expand calendar full-width · Drag a block's bottom edge to resize" });
        const disB = tip.createEl("button", { cls: "at-tip-dismiss", attr: { type: "button", "aria-label": "Dismiss tip" } });
        mountAtIcon(disB, "close", { size: 11.5 });
        disB.addEventListener("click", async () => {
          if (!Array.isArray(this.plugin.settings.dismissedTips)) this.plugin.settings.dismissedTips = [];
          if (!this.plugin.settings.dismissedTips.includes("cal-fullwidth")) {
            this.plugin.settings.dismissedTips.push("cal-fullwidth");
            await this.plugin.saveSettings();
          }
          tip.remove();
        });
      }
    }
  }

  /* --------------------------------------------------------------------------
     SECTION 2 — CALENDAR VIEWS (DAY / WEEK / MONTH / YEAR) & TIMEGRID HELPERS
     -------------------------------------------------------------------------- */
  _openCalendarOverflowPopover(anchorBtn, opts = {}) {
    if (!anchorBtn) return;
    const dateStr = String(opts.dateStr || "");
    const wasSame = Boolean(this._calMorePopoverClose && this._calMorePopoverKey === `${dateStr}:${anchorBtn.dataset.action || ""}`);
    if (typeof this._calMorePopoverClose === "function") {
      this._calMorePopoverClose(false);
    }
    if (wasSame) return;

    const allDayEvs = Array.isArray(opts.allDayEvs) ? opts.allDayEvs : [];
    const untimedTasks = Array.isArray(opts.untimedTasks) ? opts.untimedTasks : [];
    const contentDue = Array.isArray(opts.contentDue) ? opts.contentDue : [];
    const total = allDayEvs.length + untimedTasks.length + contentDue.length;
    if (total === 0) return;

    const pop = document.createElement("div");
    pop.className = "at-cal-more-popover";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", `${opts.label || dateStr} items`);
    pop.dataset.calMoreDate = dateStr;

    const studioRoot = anchorBtn.closest?.(".atelier-studio-root");
    if (studioRoot) {
      const acc = getComputedStyle(studioRoot).getPropertyValue("--at-accent").trim();
      if (acc) pop.style.setProperty("--at-accent", acc);
    }

    const head = pop.createDiv({ cls: "at-cal-more-head" });
    head.createSpan({ cls: "at-cal-more-title", text: opts.label || dateStr });
    const headR = head.createDiv({ cls: "at-cal-more-acts" });
    if (!opts.hideDayLink && dateStr) {
      const dayB = headR.createEl("button", {
        cls: "at-cal-more-day-btn",
        text: "Day →",
        attr: { type: "button", title: `Open ${opts.label || dateStr} in Day view` },
      });
      dayB.addEventListener("click", (e) => {
        e.stopPropagation();
        close(false);
        this.selectedDate = dateStr;
        this.calMode = "day";
        this.render({ preserveScroll: false });
      });
    }
    const closeB = headR.createEl("button", {
      cls: "at-cal-more-close",
      attr: { type: "button", "aria-label": "Close" },
    });
    mountAtIcon(closeB, "close", { size: 12 });

    const list = pop.createDiv({ cls: "at-cal-more-list" });
    for (const ev of allDayEvs) {
      const evFmt = this._formatCalendarEventTitle(ev.title);
      const row = list.createEl("button", {
        cls: `at-cal-more-row is-event${ev.readOnly ? " is-subscribed" : ""}`,
        attr: { type: "button" },
      });
      if (ev.color) row.style.setProperty("--block-color", ev.color);
      row.createSpan({ cls: "at-cal-more-dot" });
      row.createSpan({ cls: "at-cal-more-txt", text: evFmt.title });
      if (ev.time) row.createSpan({ cls: "at-cal-more-meta", text: ev.time });
      row.addEventListener("click", (e) => {
        e.stopPropagation();
        close(false);
        this.openCalendarEventModal(ev);
      });
    }
    for (const t of untimedTasks) {
      const tCol = this._getTaskBlockColor(t);
      const row = list.createDiv({ cls: "at-cal-more-row is-task" });
      row.style.setProperty("--block-color", tCol);
      const chk = row.createEl("button", {
        cls: "at-check-btn",
        attr: { type: "button", "aria-label": `Complete ${t.text}` },
      });
      chk.addEventListener("click", async (e) => {
        e.stopPropagation();
        row.addClass("is-done");
        await this.toggleTask(t, row);
        close(false);
      });
      const txtBtn = row.createEl("button", {
        cls: "at-cal-more-txt-btn",
        text: t.text,
        attr: { type: "button", title: t.text },
      });
      txtBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        close(false);
        this.openTaskInspector(t);
      });
      if (t.listName && t.listName.toLowerCase() !== "inbox") {
        row.createSpan({ cls: "at-cal-more-meta", text: t.listName });
      }
      this.bindTaskDrag(row, t);
      row.addEventListener("dragstart", () => {
        setTimeout(() => close(false), 30);
      });
    }
    for (const c of contentDue) {
      const row = list.createEl("button", { cls: "at-cal-more-row is-content", attr: { type: "button" } });
      mountAtIcon(row, "script", { size: 11, accent: true });
      row.createSpan({ cls: "at-cal-more-txt", text: normalizeTitle(c.name) });
      row.addEventListener("click", (e) => {
        e.stopPropagation();
        close(false);
        this.openPath(c.path, true);
      });
    }

    document.body.appendChild(pop);
    anchorBtn.setAttribute("aria-expanded", "true");
    anchorBtn.addClass("is-open");

    const position = () => {
      if (!pop.isConnected || !anchorBtn.isConnected) return;
      const ar = anchorBtn.getBoundingClientRect();
      const pw = Math.min(286, Math.max(220, window.innerWidth - 20));
      pop.style.width = `${pw}px`;
      const ph = pop.offsetHeight || 220;
      const left = Math.max(10, Math.min(window.innerWidth - pw - 10, ar.left));
      const fitsBelow = ar.bottom + 6 + ph <= window.innerHeight - 34;
      const fitsAbove = ar.top - ph - 6 >= 10;
      const top = !fitsBelow && fitsAbove
        ? Math.max(10, ar.top - ph - 6)
        : Math.max(10, Math.min(window.innerHeight - ph - 14, ar.bottom + 6));
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    };
    position();
    requestAnimationFrame(position);

    let closed = false;
    const onOutside = (e) => {
      if (closed) return;
      if (pop.contains(e.target) || anchorBtn.contains(e.target)) return;
      close(false);
    };
    const onKey = (e) => {
      if (closed || e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    const onResize = () => position();

    const close = (restoreFocus = false) => {
      if (closed) return;
      closed = true;
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      if (pop.isConnected) pop.remove();
      if (anchorBtn.isConnected) {
        anchorBtn.setAttribute("aria-expanded", "false");
        anchorBtn.removeClass("is-open");
        if (restoreFocus) anchorBtn.focus({ preventScroll: true });
      }
      if (this._calMorePopoverClose === close) {
        this._calMorePopoverClose = null;
        this._calMorePopoverKey = "";
      }
    };

    closeB.addEventListener("click", (e) => {
      e.stopPropagation();
      close(true);
    });
    this._calMorePopoverClose = close;
    this._calMorePopoverKey = `${dateStr}:${anchorBtn.dataset.action || ""}`;
    const tmr = setTimeout(() => {
      if (!closed) {
        document.addEventListener("pointerdown", onOutside, true);
        document.addEventListener("keydown", onKey, true);
        window.addEventListener("resize", onResize);
      }
    }, 0);
    this._registerCleanup?.(() => {
      clearTimeout(tmr);
      close(false);
    });
    closeB.focus({ preventScroll: true });
  }

  _attachOffscreenEventPills(wrapEl, scrollEl, blocks, tf) {
    if (!wrapEl || !scrollEl || !Array.isArray(blocks) || blocks.length === 0) return () => {};
    const baseStyle =
      "position:absolute;left:50%;transform:translateX(-50%);z-index:12;display:none;align-items:center;gap:5px;" +
      "padding:4px 11px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer;" +
      "background:var(--at-surface);color:var(--at-ink);" +
      "border:1px solid color-mix(in srgb, var(--at-accent) 48%, var(--at-border));" +
      "box-shadow:0 4px 14px rgba(0,0,0,0.28);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);" +
      "white-space:nowrap;line-height:1.2;";

    const earlierBtn = wrapEl.createEl("button", {
      cls: "at-cal-offscreen-pill is-earlier",
      attr: { type: "button", style: `${baseStyle}top:8px;` },
    });
    const laterBtn = wrapEl.createEl("button", {
      cls: "at-cal-offscreen-pill is-later",
      attr: { type: "button", style: `${baseStyle}bottom:8px;` },
    });

    let topTarget = null;
    let botTarget = null;

    earlierBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (topTarget) scrollEl.scrollTo({ top: Math.max(0, topTarget.topPx - 24), behavior: "smooth" });
    });
    laterBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (botTarget) scrollEl.scrollTo({ top: Math.max(0, botTarget.topPx - 24), behavior: "smooth" });
    });

    const sync = () => {
      if (!scrollEl.isConnected) return;
      const viewH = scrollEl.clientHeight;
      if (viewH <= 0) return;
      const viewTop = scrollEl.scrollTop;
      const viewBottom = viewTop + viewH;
      const earlier = blocks
        .filter((b) => b.topPx + Math.max(20, b.heightPx || 24) <= viewTop + 8)
        .sort((a, b) => a.startMin - b.startMin);
      const later = blocks
        .filter((b) => b.topPx >= viewBottom - 8)
        .sort((a, b) => a.startMin - b.startMin);

      if (earlier.length > 0) {
        topTarget = earlier[0];
        const tStr = CORE.formatTimeDisplay(CORE.minutesToTime(topTarget.startMin), tf, { compact: true });
        const prefix = topTarget.dayPrefix ? `${topTarget.dayPrefix} ` : "";
        setAtButtonContent(earlierBtn, "arrow-up", `${earlier.length} earlier · ${prefix}${tStr}`, { size: 11, accent: true });
        earlierBtn.style.display = "inline-flex";
      } else {
        topTarget = null;
        earlierBtn.style.display = "none";
      }

      if (later.length > 0) {
        botTarget = later[0];
        const tStr = CORE.formatTimeDisplay(CORE.minutesToTime(botTarget.startMin), tf, { compact: true });
        const prefix = botTarget.dayPrefix ? `${botTarget.dayPrefix} ` : "";
        setAtButtonContent(laterBtn, "chevron-down", `${later.length} later · ${prefix}${tStr}`, { size: 11, accent: true });
        laterBtn.style.display = "inline-flex";
      } else {
        botTarget = null;
        laterBtn.style.display = "none";
      }
    };
    return sync;
  }

  _restoreSchedulePreview(date, ghost, showGhost) {
    const draft = this._schedulePreview;
    if (!draft || draft.date !== date) return;
    showGhost(CORE.timeToMinutes(draft.startTime), CORE.timeToMinutes(draft.endTime));
    // Keep the modal preview independent of the reusable drag indicator.
    const held = ghost.cloneNode(true);
    ghost.after(held);
    ghost.style.display = "none";
    draft.element?.remove();
    draft.element = held;
  }

  _openSchedulePreview(opts, ghost, showGhost) {
    const draft = this._schedulePreview = { ...opts };
    const onPreviewClose = (saved) => {
      if (this._schedulePreview !== draft) return;
      this._schedulePreview = null;
      const el = draft.element;
      if (!el) return;
      if (!el.isConnected || !el.animate || el.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.remove();
        return;
      }
      const fade = el.animate([
        { opacity: 1, transform: "scale(1)" },
        { opacity: 0, transform: saved ? "scale(1)" : "scale(.96)" },
      ], { duration: saved ? 180 : 140, easing: "ease-out", fill: "forwards" });
      fade.finished.then(() => el.remove(), () => el.remove());
    };
    try {
      this._restoreSchedulePreview(opts.date, ghost, showGhost);
      this.openScheduleModal({ ...opts, onPreviewClose });
    } catch (err) {
      onPreviewClose(false);
      throw err;
    }
  }

  renderDayView(shell, data, todayStr) {
    const tf = this.plugin.settings.timeFormat || "12h";
    const df = this.plugin.settings.dateFormat || "MMM D";
    const sel = window.moment(this.selectedDate);
    const now = window.moment();
    const isToday = this.selectedDate === todayStr;
    const dayEvents = data.eventsByDate[this.selectedDate] || [];
    const dayTasks = (data.tasksByDate[this.selectedDate] || [])
      .slice()
      .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
    const dueContent = data.contentItems.filter((c) => c.due === this.selectedDate);

    const timedEvents = dayEvents.filter((e) => /^\d{1,2}:\d{2}/.test(e.time || ""));
    const allDayEvents = dayEvents.filter((e) => !/^\d{1,2}:\d{2}/.test(e.time || ""));
    const timedTasks = dayTasks.filter((t) => Boolean(t.startTime));

    const PX_PER_HOUR = 96;
    const PX_PER_MIN = PX_PER_HOUR / 60;
    const rawBlocks = [
      ...timedEvents.map((ev, i) => ({
        id: `caldav-${i}`,
        kind: "caldav",
        title: this._formatCalendarEventTitle(ev.title).title,
        time: ev.time,
        ev,
      })),
      ...timedTasks.map((t, i) => ({
        id: `task-${i}`,
        kind: "task",
        title: t.text,
        startTime: t.startTime,
        endTime: t.endTime,
        task: t,
      })),
    ];

    // Morgen.so Frames + Smart "Plan My Day" (strictly Day View, zero layout shift!)
    const workday =
      typeof CORE.getCalendarWorkdayHours === "function"
        ? CORE.getCalendarWorkdayHours(this.plugin.settings)
        : { startHour: 6, endHour: 22, gridEndHour: 22, startMin: 360, endMin: 1320, clampedEndMin: 1320, wrapsMidnight: false };
    const configuredFrames = this._getCalendarFrames();
    const showFrames = this.plugin.settings.showCalendarFrames !== false;
    const dayFrames =
      showFrames && typeof CORE.getFramesForDate === "function"
        ? CORE.getFramesForDate(configuredFrames, this.selectedDate)
        : [];
    let morgenPlan = null;
    if (
      this._morgenPlanState &&
      this._morgenPlanState.date === this.selectedDate &&
      typeof CORE.planDayWithFrames === "function"
    ) {
      morgenPlan = CORE.planDayWithFrames(data.openTasks, dayEvents, configuredFrames, this.selectedDate, {
        excludedTaskKeys: this._morgenPlanState.excluded,
        overrides: this._morgenPlanState.overrides,
        workdayStartMin: workday.startMin,
        workdayEndMin: workday.clampedEndMin || 1320,
      });
    }

    // Anchor timeline range to user's chosen Workday Hours + real events (never shift range when toggling Planning!)
    const baseRange = CORE.computeTimelineRange(rawBlocks, workday.startHour, Math.min(24, workday.endHour));
    const finalStartHour = Math.min(baseRange.startHour, workday.startHour);
    const finalEndHour = Math.max(baseRange.endHour, workday.endHour);
    const range = {
      startHour: finalStartHour,
      endHour: finalEndHour,
      startMin: finalStartHour * 60,
      endMin: finalEndHour * 60,
    };
    const laidOutBlocks = CORE.layoutTimeGridEvents(rawBlocks, {
      gridStartMin: range.startMin,
      gridEndMin: range.endMin,
      pxPerHour: PX_PER_HOUR,
      minHeightPx: 24,
      gapPx: 2,
    });

    const totalBlockedMin = laidOutBlocks.reduce((acc, b) => acc + b.durationMin, 0);

    const hideTasks = Boolean(this.plugin.settings.hideCalendarTasksPane);
    const layout = shell.createDiv({ cls: `at-day-layout${hideTasks ? " tasks-hidden" : ""}${morgenPlan ? " is-planning-day" : ""}` });
    this._syncTaskColorAttrs(layout);

    // LEFT: Proportional Minute-Accurate Time-Grid + Overlap Layout + Drag/Resize + Live "Now" Playhead
    const timePanel = layout.createDiv({ cls: "at-panel at-day-grid-panel" });
    const tTop = timePanel.createDiv({ cls: "at-panel-top" });
    const th = tTop.createDiv({ cls: "at-panel-head" });
    th.createEl("h3", { cls: "at-panel-title", text: sel.format("dddd · MMMM D, YYYY") });
    const schedCount = dayEvents.length + timedTasks.length + dueContent.length;
    const schedMeta = totalBlockedMin > 0 ? `${schedCount} scheduled · ${CORE.formatDuration(totalBlockedMin)}` : `${schedCount} scheduled`;
    th.createSpan({ cls: "at-panel-meta", text: schedMeta });
    const dayCap = CORE.computeDailyCapacity(dayTasks, dayEvents, 480);
    if (dayCap.blockedMin > 0) {
      this.renderCapacityHairline(tTop, dayCap);
    }

    if (isToday) {
      this._renderSmartRolloverNudge(tTop, data, todayStr, tf);
    }

    // Reclaim-style Smart Calendar Conflict Adaptation (surfaces ONLY when blocks overlap)
    const dayConflicts = CORE.detectCalendarConflicts(laidOutBlocks);
    if (dayConflicts.length > 0) {
      const firstConf = dayConflicts[0];
      const dur = Math.max(15, firstConf.movable.endMin - firstConf.movable.startMin);
      const slotSuggestion = CORE.suggestSmartSlot(
        dur,
        laidOutBlocks,
        workday.startMin,
        workday.clampedEndMin || 22 * 60,
        firstConf.movable.id
      );
      if (slotSuggestion && firstConf.movable.task) {
        const confBar = tTop.createDiv({ cls: "at-smart-conflict-bar" });
        confBar.createSpan({
          cls: "at-smart-conflict-txt",
          text: `Overlap · Move “${firstConf.movable.title.slice(0, 28)}” → ${CORE.formatTimeDisplay(slotSuggestion.startTime, tf)}`,
        });
        const fitBtn = confBar.createEl("button", {
          cls: "at-mini-btn",
          text: "Auto-Fit",
          attr: { type: "button" },
        });
        fitBtn.addEventListener("click", () => {
          this.rescheduleTaskTimeBlock(
            firstConf.movable.task,
            this.selectedDate,
            slotSuggestion.startTime,
            slotSuggestion.endTime
          );
        });
      }
    }

    const untimedDayTasks = dayTasks.filter((t) => !t.startTime);
    const dayAllDayPool = [
      ...allDayEvents.map((ev) => ({ kind: "ev", ev })),
      ...(hideTasks ? untimedDayTasks.map((t) => ({ kind: "task", task: t })) : []),
      ...dueContent.map((c) => ({ kind: "content", content: c })),
    ];
    if (dayAllDayPool.length > 0) {
      const allDayStrip = tTop.createDiv({ cls: "at-allday-strip" });
      const maxAllDay = 4;
      for (const item of dayAllDayPool.slice(0, maxAllDay)) {
        if (item.kind === "ev") {
          const ev = item.ev;
          const evFmt = this._formatCalendarEventTitle(ev.title);
          const evChip = allDayStrip.createDiv({
            cls: `at-event-chip caldav clickable at-allday-chip${ev.readOnly ? " is-subscribed" : ""}`,
            attr: {
              title: `${evFmt.fullLabel}${ev.readOnly ? ` · ${ev.calendar || "Subscribed"} · Click to inspect` : " · Click to edit or delete"}`,
              "data-cal-event": evFmt.title,
            },
          });
          if (ev.color) evChip.style.setProperty("--block-color", ev.color);
          evChip.createSpan({ text: `${ev.time} · ${evFmt.title}` });
          if (evFmt.reminder) evChip.createSpan({ cls: "at-ev-meta-pill", text: evFmt.reminder });
          evChip.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openCalendarEventModal(ev);
          });
        } else if (item.kind === "task") {
          const t = item.task;
          const tCol = this._getTaskBlockColor(t);
          const ch = allDayStrip.createDiv({ cls: "at-event-chip clickable at-allday-chip", attr: { title: t.text } });
          ch.style.setProperty("--block-color", tCol);
          ch.style.borderLeftColor = tCol;
          ch.createSpan({ text: t.text });
          this.bindTaskDrag(ch, t);
          ch.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openTaskInspector(t);
          });
        } else {
          const c = item.content;
          const chip = allDayStrip.createDiv({ cls: "at-event-chip clickable at-allday-chip at-content-chip" });
          mountAtIcon(chip, "script", { size: 10, accent: true });
          chip.createSpan({ text: `Shoot · ${normalizeTitle(c.name)}` });
          chip.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openPath(c.path, true);
          });
        }
      }
      if (dayAllDayPool.length > maxAllDay) {
        const moreBtn = allDayStrip.createEl("button", {
          cls: "at-week-allday-more at-day-allday-more",
          text: `+${dayAllDayPool.length - maxAllDay} more`,
          attr: { type: "button", "data-action": "day-allday-more", "aria-expanded": "false" },
        });
        moreBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this._openCalendarOverflowPopover(moreBtn, {
            dateStr: this.selectedDate,
            label: sel.format("ddd, MMM D"),
            allDayEvs: allDayEvents,
            untimedTasks: hideTasks ? untimedDayTasks : [],
            contentDue: dueContent,
            hideDayLink: true,
          });
        });
      }
    }

    const occupiedHours = new Set();
    for (const b of laidOutBlocks) {
      const sH = Math.floor(b.startMin / 60);
      const eH = Math.ceil(b.endMin / 60);
      for (let hr = sH; hr < Math.min(24, Math.max(sH + 1, eH)); hr++) occupiedHours.add(hr);
    }
    const nextFreeHour = () => {
      const minH = Math.max(0, workday.startHour);
      const maxH = Math.min(23, Math.max(minH, (workday.gridEndHour || 22) - 1));
      const startH = isToday ? Math.max(minH, Math.min(maxH, now.hour() + 1)) : Math.min(maxH, Math.max(minH, 9));
      for (let h = startH; h <= maxH; h++) {
        if (!occupiedHours.has(h)) return h;
      }
      return Math.min(maxH, Math.max(minH, 10));
    };

    const gridWrap = tTop.createDiv({ cls: "at-timegrid-wrap", attr: { style: "position:relative;" } });
    // Zero-layout-shift Day Planning overlay drawer anchored inside .at-timegrid-wrap (0px timeline shift!)
    if (morgenPlan) {
      this._renderMorgenPlanBanner(gridWrap, morgenPlan, data, tf);
    }
    const { track: gridScroll } = createAtelierRail(gridWrap, {
      axis: "y",
      size: "drawer",
      shellCls: "at-timegrid-rail-shell",
      trackCls: "at-timegrid-scroll",
    });
    const timeline = gridScroll.createDiv({ cls: "at-timeline at-timegrid" });
    const totalHours = range.endHour - range.startHour;
    timeline.style.height = `${totalHours * PX_PER_HOUR}px`;

    const bgLayer = timeline.createDiv({ cls: "at-timegrid-bg" });
    const overlayLayer = timeline.createDiv({ cls: "at-timegrid-overlay" });

    // Subtle Morgen.so Ideal Week Frame Overlays behind scheduled blocks
    if (dayFrames.length > 0) {
      this._renderMorgenFramesOnOverlay(overlayLayer, dayFrames, range, PX_PER_MIN, tf, false);
    }
    if (morgenPlan && Array.isArray(morgenPlan.proposals) && morgenPlan.proposals.length > 0) {
      this._renderMorgenPreviewBlocks(overlayLayer, morgenPlan, range, PX_PER_MIN, tf, laidOutBlocks);
    }

    // Floating ghost preview for drag-to-create & HTML5 drag-to-move
    const ghostEl = overlayLayer.createDiv({ cls: "at-time-ghost" });
    ghostEl.style.display = "none";
    const showGhost = (startMin, endMin, label = "") => {
      const clampedS = Math.max(range.startMin, Math.min(range.endMin - 15, startMin));
      const clampedE = Math.max(clampedS + 15, Math.min(range.endMin, endMin));
      ghostEl.style.display = "flex";
      ghostEl.style.top = `${(clampedS - range.startMin) * PX_PER_MIN}px`;
      ghostEl.style.height = `${Math.max(24, (clampedE - clampedS) * PX_PER_MIN - 2)}px`;
      const rangeLbl = `${CORE.formatTimeRangeDisplay(CORE.minutesToTime(clampedS), CORE.minutesToTime(clampedE), tf, { compact: true })} · ${CORE.formatDuration(clampedE - clampedS)}`;
      ghostEl.setText(label ? `${rangeLbl} · ${label}` : rangeLbl);
    };
    const hideGhost = () => {
      ghostEl.style.display = "none";
    };

    this._restoreSchedulePreview(this.selectedDate, ghostEl, showGhost);

    // Live current-time playhead (auto-refreshes every 60s)
    if (isToday) {
      const nowLine = overlayLayer.createDiv({ cls: "at-now-line" });
      nowLine.createSpan({ cls: "at-now-dot" });
      const nowBadge = nowLine.createSpan({ cls: "at-now-badge" });
      const syncNowLine = () => {
        if (!nowLine.isConnected) return;
        const cur = window.moment();
        const curMin = cur.hour() * 60 + cur.minute();
        if (curMin < range.startMin || curMin > range.endMin) {
          nowLine.style.display = "none";
          return;
        }
        nowLine.style.display = "block";
        nowLine.style.top = `${(curMin - range.startMin) * PX_PER_MIN}px`;
        nowBadge.setText(tf === "24h" ? cur.format("HH:mm") : cur.format("h:mm A"));
      };
      syncNowLine();
      if (this._nowLineTimer) clearInterval(this._nowLineTimer);
      this._nowLineTimer = setInterval(syncNowLine, 60000);
    }

    const hourRowEls = new Map();
    let isDragging = false;
    let dragStart = null;
    let dragEnd = null;
    let dragFineMode = false;
    let dragStartMin = 0;
    let dragEndMin = 0;
    let unregisterDragCleanup = null;

    const yToMinutes = (clientY, step = 15) => {
      const rect = timeline.getBoundingClientRect();
      const relY = clientY - rect.top;
      const rawMin = range.startMin + relY / PX_PER_MIN;
      return Math.max(range.startMin, Math.min(range.endMin, CORE.snapMinutes(rawMin, step)));
    };

    const refreshDragHighlight = () => {
      if (!isDragging) {
        for (const el of hourRowEls.values()) {
          el.removeClass("selecting");
          el.removeClass("sel-start");
          el.removeClass("sel-end");
        }
        hideGhost();
        return;
      }
      if (dragFineMode) {
        const loM = Math.min(dragStartMin, dragEndMin);
        const hiM = Math.max(loM + 15, Math.max(dragStartMin, dragEndMin));
        showGhost(loM, hiM);
        return;
      }
      const lo = dragStart !== null && dragEnd !== null ? Math.min(dragStart, dragEnd) : -1;
      const hi = dragStart !== null && dragEnd !== null ? Math.max(dragStart, dragEnd) : -1;
      for (const [hr, el] of hourRowEls.entries()) {
        const inRange = hr >= lo && hr <= hi;
        el.toggleClass("selecting", inRange);
        el.toggleClass("sel-start", inRange && hr === lo);
        el.toggleClass("sel-end", inRange && hr === hi);
      }
      if (lo >= 0 && hi >= lo) {
        showGhost(lo * 60, Math.min(range.endMin, (hi + 1) * 60));
      }
    };

    const onDragMove = (ev) => {
      if (!isDragging) return;
      if (dragFineMode) {
        const m = yToMinutes(ev.clientY, 15);
        if (m !== dragEndMin) {
          dragEndMin = m;
          refreshDragHighlight();
        }
        return;
      }
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".at-hour-row[data-hour]");
      if (el) {
        const hr = Number(el.dataset.hour);
        if (!Number.isNaN(hr) && hr !== dragEnd) {
          dragEnd = hr;
          refreshDragHighlight();
        }
      }
    };

    const abortDrag = () => {
      isDragging = false;
      document.body?.classList?.remove("at-task-dragging");
      window.removeEventListener("mousemove", onDragMove);
      window.removeEventListener("mouseup", finishDrag);
      if (unregisterDragCleanup) {
        unregisterDragCleanup();
        unregisterDragCleanup = null;
      }
      dragStart = null;
      dragEnd = null;
      dragFineMode = false;
      refreshDragHighlight();
    };

    const finishDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      document.body?.classList?.remove("at-task-dragging");
      window.removeEventListener("mousemove", onDragMove);
      window.removeEventListener("mouseup", finishDrag);
      if (unregisterDragCleanup) {
        unregisterDragCleanup();
        unregisterDragCleanup = null;
      }
      let startStr = "";
      let endStr = "";
      if (dragFineMode) {
        const loM = Math.min(dragStartMin, dragEndMin);
        const hiM = Math.min(1439, Math.max(loM + 30, Math.max(dragStartMin, dragEndMin)));
        startStr = CORE.minutesToTime(loM);
        endStr = CORE.minutesToTime(hiM);
      } else {
        const lo = Math.min(dragStart, dragEnd);
        const hi = Math.min(23, Math.max(dragStart, dragEnd) + 1);
        startStr = `${String(lo).padStart(2, "0")}:00`;
        endStr = `${String(hi).padStart(2, "0")}:00`;
      }
      dragStart = null;
      dragEnd = null;
      dragFineMode = false;
      refreshDragHighlight();
      this._openSchedulePreview({ date: this.selectedDate, startTime: startStr, endTime: endStr }, ghostEl, showGhost);
    };

    for (let h = range.startHour; h < range.endHour; h++) {
      const displayH = h % 24;
      const nextDisplayH = (h + 1) % 24;
      const hStr = String(displayH).padStart(2, "0");
      const nextHStr = String(nextDisplayH).padStart(2, "0");
      const row = bgLayer.createDiv({ cls: "at-hour-row interactive" });
      row.dataset.hour = String(h);
      row.style.height = `${PX_PER_HOUR}px`;
      hourRowEls.set(h, row);

      row.createSpan({
        cls: "at-hour-label",
        text: CORE.formatHourLabel(displayH, tf),
      });
      const slot = row.createDiv({ cls: "at-hour-slot" });
      if (!occupiedHours.has(h)) {
        slot.createSpan({
          cls: "at-hour-ghost",
          text: `+ ${CORE.formatTimeRangeDisplay(`${hStr}:00`, `${nextHStr}:00`, tf, { compact: true })}`,
        });
      }

      row.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        if (e.target.closest(".at-event-chip") || e.target.closest(".at-block-resize-handle")) return;
        e.preventDefault();
        isDragging = true;
        document.body?.classList?.add("at-task-dragging");
        dragFineMode = Boolean(e.altKey);
        dragStart = h;
        dragEnd = h;
        if (dragFineMode) {
          dragStartMin = yToMinutes(e.clientY, 15);
          dragEndMin = Math.min(range.endMin, dragStartMin + 30);
        }
        refreshDragHighlight();
        window.addEventListener("mousemove", onDragMove);
        window.addEventListener("mouseup", finishDrag);
        unregisterDragCleanup = this._registerCleanup?.(abortDrag) || null;
      });
      row.addEventListener("mouseenter", () => {
        if (!isDragging || dragFineMode) return;
        dragEnd = h;
        refreshDragHighlight();
      });

      const getDropRange = (e, task) => {
        const s0 = CORE.timeToMinutes(task.startTime);
        const e0 = CORE.timeToMinutes(task.endTime);
        const durMin = s0 >= 0 && e0 > s0 ? e0 - s0 : 60;
        const maxStart = Math.max(range.startMin, Math.min(range.endMin - 15, 1439 - durMin));
        const snapped = e && typeof e.clientY === "number" ? yToMinutes(e.clientY, e.altKey ? 5 : 15) : h * 60;
        const startMin = Math.max(range.startMin, Math.min(maxStart, snapped));
        const endMin = Math.min(1439, startMin + durMin);
        return { startMin, endMin, durMin };
      };

      row.addEventListener("dragover", (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        row.addClass("selecting");
        const { startMin, endMin } = getDropRange(e, this._draggedTask);
        showGhost(startMin, endMin, this._draggedTask.text);
      });
      row.addEventListener("dragleave", () => {
        if (!isDragging) row.removeClass("selecting");
      });
      row.addEventListener("drop", async (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        row.removeClass("selecting");
        hideGhost();
        document.body?.classList?.remove("at-task-dragging");
        const droppedTask = this._draggedTask;
        this._draggedTask = null;
        const { startMin, endMin } = getDropRange(e, droppedTask);
        const newStart = CORE.minutesToTime(startMin);
        const newEnd = CORE.minutesToTime(endMin);
        if (droppedTask.due === this.selectedDate && droppedTask.startTime === newStart && droppedTask.endTime === newEnd) return;
        await this.rescheduleTaskTimeBlock(droppedTask, this.selectedDate, newStart, newEnd);
      });
    }

    timeline.addEventListener("dragleave", (e) => {
      if (!timeline.contains(e.relatedTarget)) hideGhost();
    });

    // Render proportional, side-by-side overlap-packed blocks inside overlayLayer
    for (const b of laidOutBlocks) {
      if (b.kind === "caldav") {
        const evEl = overlayLayer.createDiv({
          cls: `at-event-chip caldav clickable at-time-block is-${b.density}${b.ev.readOnly ? " is-subscribed" : ""}`,
        });
        evEl.dataset.startHour = String(Math.floor(b.startMin / 60));
        evEl.dataset.startMin = String(b.startMin);
        evEl.dataset.endMin = String(b.endMin);
        if (b.ev.color) evEl.style.setProperty("--block-color", b.ev.color);
        evEl.style.top = `${b.topPx}px`;
        evEl.style.height = `${b.heightPx}px`;
        evEl.style.left = `calc(${b.leftPct}% + 2px)`;
        evEl.style.width = `calc(${b.widthPct}% - 4px)`;
        const evFmt = this._formatCalendarEventTitle(b.ev.title);
        evEl.dataset.calEvent = evFmt.title;
        evEl.setAttribute(
          "title",
          `${evFmt.fullLabel}${b.ev.readOnly ? ` · ${b.ev.calendar || "Subscribed"} · Click to inspect` : " · Click to edit or delete"}`
        );
        const headRow = evEl.createDiv({ cls: "at-block-head" });
        headRow.createSpan({ cls: "at-block-time", text: CORE.formatTimeRangeDisplay(b.ev.time, "", tf) });
        headRow.createSpan({
          cls: "at-block-dur",
          text: evFmt.reminder
            ? `${CORE.formatDuration(b.durationMin)} · ${evFmt.reminder}`
            : CORE.formatDuration(b.durationMin),
        });
        evEl.createDiv({ cls: "at-block-title", text: evFmt.title });
        evEl.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openCalendarEventModal(b.ev);
        });
        continue;
      }

      const t = b.task;
      const blockColor = this._getTaskBlockColor(t);
      const isPulsed = Boolean(this._pulseKey && this._pulseKey === this.makeTaskPulseKey(t));
      const chip = overlayLayer.createDiv({
        cls: `at-event-chip clickable at-time-block is-${b.density}${isPulsed ? " at-pulse-copper" : ""}`,
      });
      chip.dataset.startHour = String(Math.floor(b.startMin / 60));
      chip.dataset.startMin = String(b.startMin);
      chip.dataset.endMin = String(b.endMin);
      chip.style.setProperty("--block-color", blockColor);
      chip.style.top = `${b.topPx}px`;
      chip.style.height = `${b.heightPx}px`;
      chip.style.left = `calc(${b.leftPct}% + 2px)`;
      chip.style.width = `calc(${b.widthPct}% - 4px)`;

      const useCompactDayTime = b.density === "micro" || b.widthPct < 65;
      const timeDisplay = CORE.formatTimeRangeDisplay(
        CORE.minutesToTime(b.startMin),
        CORE.minutesToTime(b.endMin),
        tf,
        useCompactDayTime ? { compact: true } : {}
      );
      chip.setAttribute("title", `${CORE.formatTimeRangeDisplay(CORE.minutesToTime(b.startMin), CORE.minutesToTime(b.endMin), tf)} · ${t.text}`);
      const headRow = chip.createDiv({ cls: "at-block-head" });
      const timeEl = headRow.createSpan({ cls: "at-block-time", text: timeDisplay });
      const durText =
        Number.isFinite(t.reminderMin) && t.reminderMin > 0 && !t.reminderDisabled
          ? `${CORE.formatDuration(b.durationMin)} · ${t.reminderMin}m alert`
          : CORE.formatDuration(b.durationMin);
      const durEl = headRow.createSpan({ cls: "at-block-dur", text: durText });
      chip.createDiv({ cls: "at-block-title", text: t.text });

      if (b.density === "tall") {
        const metaBits = [t.listName || (t.isPlanify ? "Planify" : ""), t.priority === "high" ? "High" : ""].filter(Boolean);
        if (metaBits.length > 0) {
          chip.createDiv({ cls: "at-block-meta", text: metaBits.join(" · ") });
        }
      }

      let suppressClickUntil = 0;
      this.bindTaskDrag(chip, t);
      chip.addEventListener("dragend", () => hideGhost());
      chip.addEventListener("click", (e) => {
        if (Date.now() < suppressClickUntil) return;
        e.stopPropagation();
        this.openTaskInspector(t);
      });

      // Mobile-safe Pointer Events bottom-edge drag-to-resize (15m snap, Alt = 5m, live floating readout)
      const resizeHandle = chip.createDiv({
        cls: "at-block-resize-handle",
        attr: { title: "Drag to resize end time (15m snap · Alt for 5m)", draggable: "false" },
      });
      resizeHandle.addEventListener("dragstart", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      resizeHandle.addEventListener("click", (e) => {
        if (Date.now() < suppressClickUntil) e.stopPropagation();
      });
      resizeHandle.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        const pointerId = e.pointerId;
        try {
          resizeHandle.setPointerCapture(pointerId);
        } catch (_) {}

        const startY = e.clientY;
        const startScrollTop = gridScroll.scrollTop;
        const origStartMin = b.startMin;
        const origEndMin = b.endMin;
        const origHeightPx = b.heightPx;
        let curEndMin = origEndMin;
        let rafId = 0;
        let active = true;
        let autoScrollVel = 0;

        chip.setAttribute("draggable", "false");
        chip.addClass("is-resizing");
        const readout = chip.createDiv({
          cls: "at-resize-readout",
          text: `${CORE.formatTimeRangeDisplay(CORE.minutesToTime(origStartMin), CORE.minutesToTime(origEndMin), tf)} · ${CORE.formatDuration(origEndMin - origStartMin)}`,
        });

        const applyVisual = () => {
          rafId = 0;
          if (!active) return;
          if (autoScrollVel !== 0) {
            gridScroll.scrollTop += autoScrollVel;
          }
          const dur = Math.max(15, curEndMin - origStartMin);
          const nextH = Math.max(24, Math.round(dur * PX_PER_MIN * 100) / 100 - 2);
          chip.style.height = `${nextH}px`;
          const nextDensity = nextH < 36 ? "micro" : nextH < 58 ? "compact" : nextH >= 84 ? "tall" : "normal";
          chip.removeClass("is-micro", "is-compact", "is-normal", "is-tall");
          chip.addClass(`is-${nextDensity}`);
          const fmtRange = CORE.formatTimeRangeDisplay(
            CORE.minutesToTime(origStartMin),
            CORE.minutesToTime(curEndMin),
            tf,
            nextDensity === "micro" || b.widthPct < 65 ? { compact: true } : {}
          );
          timeEl.setText(fmtRange);
          durEl.setText(CORE.formatDuration(dur));
          readout.setText(`${fmtRange} · ${CORE.formatDuration(dur)}`);
        };

        const onMove = (ev) => {
          if (!active) return;
          const sRect = gridScroll.getBoundingClientRect();
          if (ev.clientY < sRect.top + 40) autoScrollVel = -6;
          else if (ev.clientY > sRect.bottom - 40) autoScrollVel = 6;
          else autoScrollVel = 0;

          const effectiveDeltaY = (ev.clientY - startY) + (gridScroll.scrollTop - startScrollTop);
          if (Math.abs(effectiveDeltaY) >= 4) suppressClickUntil = Date.now() + 300;
          const step = ev.altKey ? 5 : 15;
          const deltaMin = CORE.snapMinutes(effectiveDeltaY / PX_PER_MIN, step);
          const maxEnd = Math.min(1439, range.endMin);
          curEndMin = Math.max(origStartMin + 15, Math.min(maxEnd, origEndMin + deltaMin));
          if (!rafId) rafId = requestAnimationFrame(applyVisual);
        };

        let unregisterResizeCleanup = null;
        const cleanup = (didResize = false) => {
          active = false;
          if (rafId) cancelAnimationFrame(rafId);
          resizeHandle.removeEventListener("pointermove", onMove);
          resizeHandle.removeEventListener("pointerup", onUp);
          resizeHandle.removeEventListener("pointercancel", onCancel);
          resizeHandle.removeEventListener("lostpointercapture", onCancel);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          if (unregisterResizeCleanup) {
            unregisterResizeCleanup();
            unregisterResizeCleanup = null;
          }
          try {
            if (resizeHandle.hasPointerCapture?.(pointerId)) resizeHandle.releasePointerCapture(pointerId);
          } catch (_) {}
          chip.removeClass("is-resizing");
          chip.setAttribute("draggable", "true");
          readout.remove();
          if (didResize) suppressClickUntil = Date.now() + 260;
        };

        const onCancel = () => {
          if (!active) return;
          cleanup(false);
          chip.style.height = `${origHeightPx}px`;
          timeEl.setText(timeDisplay);
          durEl.setText(CORE.formatDuration(b.durationMin));
        };

        const onUp = async () => {
          if (!active) return;
          const finalEnd = curEndMin;
          cleanup();
          if (finalEnd !== origEndMin) {
            await this.rescheduleTaskTimeBlock(
              t,
              t.due || this.selectedDate,
              CORE.minutesToTime(origStartMin),
              CORE.minutesToTime(finalEnd)
            );
          }
        };

        resizeHandle.addEventListener("pointermove", onMove);
        resizeHandle.addEventListener("pointerup", onUp);
        resizeHandle.addEventListener("pointercancel", onCancel);
        resizeHandle.addEventListener("lostpointercapture", onCancel);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        unregisterResizeCleanup = this._registerCleanup?.(cleanup) || null;
      });
    }

    const offscreenBlocks = [
      ...laidOutBlocks,
      ...(morgenPlan?.proposals || []).map((p) => {
        const topMin = Math.max(range.startMin, p.startMin);
        const botMin = Math.min(range.endMin, p.endMin);
        return {
          startMin: p.startMin,
          topPx: Math.round((topMin - range.startMin) * PX_PER_MIN * 100) / 100,
          heightPx: Math.max(20, Math.round(((botMin - topMin) * PX_PER_MIN - 2) * 100) / 100),
        };
      }),
    ];
    const syncDayOffscreen = this._attachOffscreenEventPills(gridWrap, gridScroll, offscreenBlocks, tf);

    // Preserve exact Day timeline scroll synchronously & on rAF (zero scroll flash / layout shift on Planning toggle!)
    const applyDayScroll = () => {
      if (!gridScroll.isConnected) return;
      if (this._dayGridDate === this.selectedDate && this._dayGridScrollTop !== null) {
        gridScroll.scrollTop = this._dayGridScrollTop;
      } else {
        const firstHour = laidOutBlocks.length > 0 ? Math.floor(laidOutBlocks[0].startMin / 60) : null;
        const defaultAnchor = Math.max(range.startHour, Math.min(range.endHour - 1, workday.startHour + 1));
        const anchorHour = firstHour !== null ? Math.min(defaultAnchor, firstHour) : defaultAnchor;
        gridScroll.scrollTop = Math.max(0, (anchorHour - range.startHour) * PX_PER_HOUR - 12);
        this._dayGridDate = this.selectedDate;
        this._dayGridScrollTop = gridScroll.scrollTop;
      }
      syncDayOffscreen();
    };
    applyDayScroll();
    requestAnimationFrame(applyDayScroll);
    gridScroll.addEventListener("scroll", () => {
      this._dayGridDate = this.selectedDate;
      this._dayGridScrollTop = gridScroll.scrollTop;
      syncDayOffscreen();
    });

    // RIGHT: Tasks + 1-Click Timeline Slot + Inline Add + Overdue (hidden when calendar is expanded full-width)
    if (hideTasks) return;
    const actPanel = layout.createDiv({ cls: "at-panel at-day-side-panel" });
    const aTop = actPanel.createDiv({ cls: "at-panel-top" });
    const ah = aTop.createDiv({ cls: "at-panel-head" });
    ah.createEl("h3", { cls: "at-panel-title", text: "Tasks" });
    const noteBtn = ah.createEl("button", {
      cls: "at-action-btn accent",
      text: data.dailyNotes.has(this.selectedDate) ? "Open Daily Note" : "+ Daily Note",
    });
    noteBtn.addEventListener("click", () => this.openPath(`${this._getDailyDir()}/${this.selectedDate}.md`, true));

    if (dayTasks.length === 0 && dueContent.length === 0) {
      const emp = aTop.createDiv({ cls: "at-home-empty-card", attr: { style: "padding:14px 2px;" } });
      const empTxt = emp.createDiv({ attr: { style: "display:flex;flex-direction:column;gap:2px;" } });
      empTxt.createEl("strong", { text: "Clear day", attr: { style: "font-size:13px;color:var(--at-ink);" } });
      empTxt.createSpan({ cls: "at-panel-meta", text: "No tasks or shoots scheduled yet." });
      const schedB = emp.createEl("button", { cls: "at-mini-btn", text: "+ Schedule Block", attr: { type: "button" } });
      schedB.addEventListener("click", () => this.openScheduleModal({ date: this.selectedDate }));
    } else {
      const timedDayTasks = dayTasks.filter((t) => Boolean(t.startTime));
      const unscheduledDayTasks = dayTasks.filter((t) => !t.startTime);

      const renderDaySideItem = (ul, t, isSched) => {
        const isPulsed = Boolean(this._pulseKey && this._pulseKey === this.makeTaskPulseKey(t));
        const prioInfo = this._resolveTaskPrio(t.priority);
        const railCol = t.color || (t.listName && t.listName.toLowerCase() !== "inbox" ? this._getProjectColor(t.listName) : "") || (isSched ? "var(--at-accent, #d9844e)" : "");
        const li = ul.createEl("li", {
          cls: `at-focus-item${isSched ? " is-scheduled-task" : " is-unscheduled-task"}${railCol ? " has-hover-accent" : ""}${isPulsed ? " at-pulse-copper" : ""}`,
          attr: {
            "data-task-scheduled": isSched ? "true" : "false",
            ...(railCol ? { "data-has-hover-accent": "true" } : {}),
            ...(prioInfo ? { "data-task-prio": prioInfo.id } : {}),
          },
        });
        if (railCol) {
          li.style.setProperty("--task-hover-accent", railCol);
          li.style.setProperty("--task-rail-color", railCol);
        }
        this.bindTaskDrag(li, t);
        const left = li.createDiv({ cls: "at-focus-left" });
        const chk = left.createEl("button", {
          cls: `at-check-btn${prioInfo ? ` prio-${prioInfo.id}` : t.isOverdueOrToday ? " urgent" : ""}`,
        });
        chk.addEventListener("click", () => this.toggleTask(t, li));
        const txt = left.createSpan({ cls: "at-focus-text", text: t.text });
        txt.addEventListener("click", () => this.openTaskInspector(t));
        if (t.recurrence) {
          const recB = left.createSpan({ cls: "at-rec-badge", attr: { title: `Repeats ${t.recurrence.label}` } });
          mountAtIcon(recB, "repeat", { size: 11 });
        }
        if (!isSched) {
          const slotBtn = li.createEl("button", { cls: "at-focus-play", attr: { type: "button", title: "Place into next open hour" } });
          setAtButtonContent(slotBtn, "arrow-right", "Slot", { iconPos: "right", size: 11 });
          slotBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const fh = nextFreeHour();
            const st = `${String(fh).padStart(2, "0")}:00`;
            const en = `${String(Math.min(23, fh + 1)).padStart(2, "0")}:00`;
            this.rescheduleTaskTimeBlock(t, this.selectedDate, st, en);
          });
        }
        if (isSched) {
          const timeLbl = CORE.formatTimeRangeDisplay(t.startTime, t.endTime || "", tf);
          const timeBadge = li.createSpan({ cls: "at-focus-tag at-sched-time-badge" });
          mountAtIcon(timeBadge, "clock", { size: 10 });
          timeBadge.createSpan({ text: timeLbl });
        } else {
          const srcLbl = t.listName || t.source || "";
          if (srcLbl) li.createSpan({ cls: "at-focus-tag at-unsched-proj-tag", text: srcLbl });
        }
      };

      if (timedDayTasks.length > 0) {
        const schedGrp = aTop.createDiv({ cls: "at-agenda-plan-group is-scheduled", attr: { "data-plan-group": "scheduled" } });
        const sh = schedGrp.createDiv({ cls: "at-agenda-plan-head" });
        const shL = sh.createSpan({ cls: "at-agenda-plan-title" });
        mountAtIcon(shL, "clock", { size: 11.5, accent: true });
        shL.createSpan({ text: "Scheduled" });
        sh.createSpan({ cls: "at-task-group-cnt", text: String(timedDayTasks.length) });
        const ul = schedGrp.createEl("ul", { cls: "at-focus-list" });
        for (const t of timedDayTasks) renderDaySideItem(ul, t, true);
      }
      if (unscheduledDayTasks.length > 0) {
        const unGrp = aTop.createDiv({ cls: "at-agenda-plan-group is-unscheduled", attr: { "data-plan-group": "unscheduled" } });
        const uh = unGrp.createDiv({ cls: "at-agenda-plan-head" });
        const uhL = uh.createSpan({ cls: "at-agenda-plan-title" });
        mountAtIcon(uhL, "layout-list", { size: 11.5 });
        uhL.createSpan({ text: "Unscheduled / Backlog" });
        uh.createSpan({ cls: "at-task-group-cnt", text: String(unscheduledDayTasks.length) });
        const ul = unGrp.createEl("ul", { cls: "at-focus-list" });
        for (const t of unscheduledDayTasks) renderDaySideItem(ul, t, false);
      }
    }

    const addRow = actPanel.createDiv({ cls: "at-inline-add" });
    const inp = addRow.createEl("input", {
      cls: "at-inline-input",
      type: "text",
      placeholder: `Add task for ${CORE.formatDateDisplay(this.selectedDate, df, todayStr)}...`,
    });
    const addB = addRow.createEl("button", { cls: "at-action-btn accent", text: "+ Add", attr: { type: "button" } });
    addB.addEventListener("mousedown", (e) => e.preventDefault());
    let dayAddBusy = false;
    const doAdd = async () => {
      if (dayAddBusy) return;
      const val = inp.value.trim();
      if (!val) return;
      dayAddBusy = true;
      inp.value = "";
      this._refocusQuickAdd = "cal-day";
      try {
        await this.addQuickTaskForDate(this.selectedDate, val);
      } finally {
        dayAddBusy = false;
      }
    };
    addB.addEventListener("click", doAdd);
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        doAdd();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (inp.value) inp.value = "";
        else inp.blur();
      }
    });
    if (this._refocusQuickAdd === "cal-day") {
      this._refocusQuickAdd = "";
      requestAnimationFrame(() => {
        if (inp.isConnected) inp.focus({ preventScroll: true });
      });
    }

    // Draggable Unscheduled Backlog ("Ready to Timeblock") for effortless drag-to-timegrid
    const backlogUnblocked = data.openTasks
      .filter((t) => !t.isEmail && !(t.isSomeday || t.when === "someday") && !t.startTime && t.due !== this.selectedDate && (!t.due || t.due >= todayStr))
      .slice(0, 6);
    if (backlogUnblocked.length > 0) {
      const blDet = actPanel.createEl("details", { cls: "at-day-backlog-details" });
      const blSum = blDet.createEl("summary", { cls: "at-day-backlog-summary" });
      blSum.createSpan({ text: `Ready to Timeblock (${backlogUnblocked.length})` });
      const blUl = blDet.createEl("ul", { cls: "at-focus-list at-day-backlog-list" });
      for (const t of backlogUnblocked) {
        const prioInfo = this._resolveTaskPrio(t.priority);
        const li = blUl.createEl("li", {
          cls: "at-focus-item is-unscheduled-task at-backlog-drag-row",
          attr: { title: "Drag onto any 15-min slot on the timeline", "data-task-scheduled": "false" },
        });
        this.bindTaskDrag(li, t);
        const left = li.createDiv({ cls: "at-focus-left" });
        const chk = left.createEl("button", { cls: `at-check-btn${prioInfo ? ` prio-${prioInfo.id}` : ""}${t.priority === "high" || t.priority === "urgent" ? " urgent" : ""}` });
        chk.addEventListener("click", () => this.toggleTask(t, li));
        const txt = left.createSpan({ cls: "at-focus-text", text: t.text });
        txt.addEventListener("click", () => this.openTaskInspector(t));
        const slotB = li.createEl("button", { cls: "at-focus-play", attr: { type: "button", title: "Place into next open hour" } });
        setAtButtonContent(slotB, "arrow-right", "Slot", { iconPos: "right", size: 10.5 });
        slotB.addEventListener("click", (e) => {
          e.stopPropagation();
          const fh = nextFreeHour();
          const st = `${String(fh).padStart(2, "0")}:00`;
          const en = `${String(Math.min(23, fh + 1)).padStart(2, "0")}:00`;
          this.rescheduleTaskTimeBlock(t, this.selectedDate, st, en);
        });
        if (t.estimate) li.createSpan({ cls: "at-est-badge", text: t.estimate });
        if (t.listName || t.source) li.createSpan({ cls: "at-focus-tag at-unsched-proj-tag", text: t.listName || t.source });
      }
    }

    // Two-Way Calendar <-> Native Memos section + Quick Jot bar for selectedDate
    this.renderDateMemosSection(actPanel, data, this.selectedDate, todayStr, df);

    const allOverdue = data.openTasks.filter((t) => !t.isEmail && t.due && t.due < todayStr);
    const overdueExpanded = Boolean(this._dayOverdueExpanded);
    const overdue = overdueExpanded ? allOverdue : allOverdue.slice(0, 4);
    if (overdue.length > 0) {
      const ov = actPanel.createDiv({ cls: "at-goals-block" });
      const ovHead = ov.createDiv({ cls: "at-panel-head" });
      ovHead.createSpan({ cls: "at-panel-meta", text: `OVERDUE (${allOverdue.length})` });
      if (allOverdue.length > 1) {
        const rollB = ovHead.createEl("button", {
          cls: "at-rollover-btn",
          text: `Roll Over → Today`,
          attr: { title: `Move all ${allOverdue.length} overdue tasks to ${todayStr}` },
        });
        rollB.addEventListener("click", () => this.rolloverOverdueTasks(allOverdue, todayStr));
      }
      for (const t of overdue) {
        const row = ov.createDiv({ cls: "at-focus-item" });
        this.bindTaskDrag(row, t);
        const left = row.createDiv({ cls: "at-focus-left" });
        const chk = left.createEl("button", { cls: "at-check-btn urgent" });
        chk.addEventListener("click", () => this.toggleTask(t, row));
        const txt = left.createSpan({ cls: "at-focus-text", text: t.text });
        txt.addEventListener("click", () => this.openTaskInspector(t));
        const moveB = row.createEl("button", {
          cls: "at-mini-btn at-overdue-btn",
          attr: { type: "button" },
        });
        setAtButtonContent(moveB, "arrow-right", "Today", { size: 11 });
        moveB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.rescheduleTaskToDate(t, todayStr);
        });
        row.createSpan({ cls: "at-focus-tag overdue", text: CORE.formatDateDisplay(t.due, df, todayStr) });
      }
      if (allOverdue.length > 4) {
        const moreOv = ov.createEl("button", {
          cls: "at-week-allday-more at-cal-inline-more",
          text: overdueExpanded ? "Show less" : `+${allOverdue.length - 4} more`,
          attr: { type: "button", "data-action": "day-overdue-more" },
        });
        moreOv.addEventListener("click", () => {
          this._dayOverdueExpanded = !overdueExpanded;
          this.render({ preserveScroll: true });
        });
      }
    }
  }

  renderWeekView(shell, data, todayStr) {
    const tf = this.plugin.settings.timeFormat || "12h";
    const startUnit = this.plugin.settings.weekStartsOn === "monday" ? "isoWeek" : "week";
    const startOfWeek = window.moment(this.selectedDate).startOf(startUnit);
    const endOfWeek = startOfWeek.clone().endOf(startUnit);
    const weekNum = endOfWeek.format("WW");

    const head = shell.createDiv({ cls: "at-cal-header at-week-header" });
    head.createEl("h3", {
      cls: "at-panel-title",
      text: `${startOfWeek.format("MMM D")} – ${endOfWeek.format("MMM D, YYYY")}  (Week ${weekNum})`,
    });
    const isAgenda = this.weekSubMode === "agenda";
    const weekModeBtn = head.createEl("button", {
      cls: `at-morph-btn at-week-mode-morph${isAgenda ? " is-active" : ""}`,
      attr: {
        type: "button",
        "data-week-mode": this.weekSubMode || "timeline",
        title: isAgenda ? "Agenda cards · Click to switch to Timeline grid" : "Timeline grid · Click to switch to Agenda cards",
      },
    });
    weekModeBtn.createSpan({ cls: "at-morph-lbl", text: isAgenda ? "Agenda" : "Timeline" });
    weekModeBtn.addEventListener("click", () => {
      this.weekSubMode = isAgenda ? "timeline" : "agenda";
      this.plugin.playSound?.("morph");
      this.render({ preserveScroll: true });
    });

    // Collect 7 days of structured events/tasks/content once for both Timeline & Agenda modes
    const days = [];
    const allWeekTimedRaw = [];
    let weekBlockedMin = 0;

    for (let i = 0; i < 7; i++) {
      const d = startOfWeek.clone().add(i, "days");
      const ds = d.format("YYYY-MM-DD");
      const evs = data.eventsByDate[ds] || [];
      const timedEvs = evs.filter((e) => /^\d{1,2}:\d{2}/.test(e.time || ""));
      const allDayEvs = evs.filter((e) => !/^\d{1,2}:\d{2}/.test(e.time || ""));
      const dayTasks = (data.tasksByDate[ds] || [])
        .slice()
        .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
      const timedTasks = dayTasks.filter((t) => Boolean(t.startTime));
      const untimedTasks = dayTasks.filter((t) => !t.startTime);
      const contentDue = data.contentItems.filter((c) => c.due === ds);

      const rawBlocks = [
        ...timedEvs.map((ev, idx) => ({
          id: `ev-${ds}-${idx}`,
          kind: "caldav",
          title: this._formatCalendarEventTitle(ev.title).title,
          time: ev.time,
          ev,
        })),
        ...timedTasks.map((t, idx) => ({ id: `tk-${ds}-${idx}`, kind: "task", title: t.text, startTime: t.startTime, endTime: t.endTime, task: t })),
      ];
      let dayBlockedMin = 0;
      for (const b of rawBlocks) {
        const r = b.kind === "caldav" ? CORE.parseTimeRange(b.time, "", 60) : CORE.parseTimeRange(b.startTime, b.endTime, 60);
        if (r) dayBlockedMin += r.durationMin;
        allWeekTimedRaw.push(b);
      }
      weekBlockedMin += dayBlockedMin;
      days.push({ d, ds, isToday: ds === todayStr, evs, timedEvs, allDayEvs, dayTasks, timedTasks, untimedTasks, contentDue, rawBlocks, dayBlockedMin });
    }

    // AGENDA SUB-MODE (compact 7-column stacked cards)
    if (this.weekSubMode === "agenda") {
      const grid = shell.createDiv({ cls: "at-week-grid" });
      for (const day of days) {
        const { d, ds, isToday, evs, timedTasks, untimedTasks, contentDue, dayBlockedMin } = day;
        const col = grid.createDiv({ cls: `at-week-col${isToday ? " today" : ""}` });
        col.dataset.dateDrop = ds;
        col.addEventListener("dragover", (e) => {
          if (!this._draggedTask) return;
          e.preventDefault();
          col.addClass("drag-over");
        });
        col.addEventListener("dragleave", () => col.removeClass("drag-over"));
        col.addEventListener("drop", async (e) => {
          e.preventDefault();
          col.removeClass("drag-over");
          const task = this._draggedTask;
          this._draggedTask = null;
          if (task && task.due !== ds) await this.rescheduleTaskToDate(task, ds);
        });

        const cHead = col.createDiv({ cls: "at-week-col-head" });
        const headLeft = cHead.createDiv({ attr: { style: "display:flex; align-items:baseline; gap:6px; cursor:pointer;" } });
        headLeft.createSpan({ cls: "at-week-dow", text: d.format("ddd") });
        headLeft.createSpan({ cls: "at-week-daynum", text: d.format("D") });
        headLeft.addEventListener("click", () => {
          this.selectedDate = ds;
          this.calMode = "day";
          this.render({ preserveScroll: false });
        });
        const headRight = cHead.createDiv({ cls: "at-week-head-right" });
        if (dayBlockedMin > 0) {
          headRight.createSpan({ cls: "at-week-dur-sum", text: CORE.formatDuration(dayBlockedMin) });
        }
        const wAdd = headRight.createEl("button", { cls: "at-cell-add", text: "+", attr: { title: `Schedule on ${ds}` } });
        wAdd.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openScheduleModal({ date: ds });
        });

        for (const ev of evs) {
          const r = CORE.parseTimeRange(ev.time, "", 60);
          const evFmt = this._formatCalendarEventTitle(ev.title);
          const evEl = col.createDiv({
            cls: `at-event-chip caldav clickable at-week-timed${ev.readOnly ? " is-subscribed" : ""}`,
            attr: {
              title: `${evFmt.fullLabel}${ev.readOnly ? ` · ${ev.calendar || "Subscribed"} · Click to inspect` : " · Click to edit or delete"}`,
              "data-cal-event": evFmt.title,
            },
          });
          if (ev.color) evEl.style.setProperty("--block-color", ev.color);
          const topR = evEl.createDiv({ cls: "at-week-item-top" });
          topR.createSpan({ cls: "at-week-time", text: CORE.formatTimeRangeDisplay(ev.time, "", tf) });
          if (r) topR.createSpan({ cls: "at-week-dur", text: CORE.formatDuration(r.durationMin) });
          evEl.createDiv({ cls: "at-week-title", text: evFmt.title });
          if (evFmt.reminder) evEl.createSpan({ cls: "at-ev-meta-pill", text: evFmt.reminder });
          evEl.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openCalendarEventModal(ev);
          });
        }

        for (const t of timedTasks) {
          const r = CORE.parseTimeRange(t.startTime, t.endTime, 60);
          const durMin = r ? r.durationMin : 60;
          const blockColor = this._getTaskBlockColor(t);
          const isPulsed = Boolean(this._pulseKey && this._pulseKey === this.makeTaskPulseKey(t));
          const card = col.createDiv({ cls: `at-week-item is-timed${isPulsed ? " at-pulse-copper" : ""}` });
          card.style.setProperty("--block-color", blockColor);
          const weightH = Math.min(132, Math.max(46, Math.round((durMin / 60) * 34)));
          card.style.minHeight = `${weightH}px`;
          card.dataset.durationMin = String(durMin);
          const topR = card.createDiv({ cls: "at-week-item-top" });
          topR.createSpan({
            cls: "at-week-time",
            text: r ? CORE.formatTimeRangeDisplay(r.startTime, r.endTime, tf) : CORE.formatTimeRangeDisplay(t.startTime, t.endTime || "", tf),
          });
          topR.createSpan({ cls: "at-week-dur", text: CORE.formatDuration(durMin) });
          card.createDiv({ cls: "at-week-title", text: t.text });
          const meter = card.createDiv({ cls: "at-week-dur-bar" });
          const fill = meter.createDiv({ cls: "at-week-dur-fill" });
          fill.style.width = `${Math.min(100, Math.round((durMin / 240) * 100))}%`;
          this.bindTaskDrag(card, t);
          card.addEventListener("click", () => this.openTaskInspector(t));
        }

        for (const t of untimedTasks) {
          const isPulsed = Boolean(this._pulseKey && this._pulseKey === this.makeTaskPulseKey(t));
          const card = col.createDiv({ cls: `at-week-item at-week-item-inline${isPulsed ? " at-pulse-copper" : ""}` });
          card.createSpan({ cls: "at-week-untimed-dot" });
          card.createSpan({ cls: "at-week-inline-txt", text: t.text });
          this.bindTaskDrag(card, t);
          card.addEventListener("click", () => this.openTaskInspector(t));
        }

        for (const c of contentDue) {
          const card = col.createDiv({ cls: "at-week-item at-week-item-inline" });
          mountAtIcon(card, "script", { size: 10, accent: true });
          card.createSpan({ cls: "at-week-inline-txt", text: normalizeTitle(c.name) });
          card.addEventListener("click", () => this.openPath(c.path, true));
        }

        if (evs.length === 0 && day.dayTasks.length === 0 && contentDue.length === 0) {
          col.createSpan({ cls: "at-panel-meta", text: data.dailyNotes.has(ds) ? "Daily note" : "Open" });
        }
      }
      return;
    }

    // TIMELINE SUB-MODE (Default — True 7-Day Proportional Hourly Time-Grid)
    const PX_PER_HOUR = 48;
    const PX_PER_MIN = PX_PER_HOUR / 60;
    const weekWorkday =
      typeof CORE.getCalendarWorkdayHours === "function"
        ? CORE.getCalendarWorkdayHours(this.plugin.settings)
        : { startHour: 6, endHour: 22 };
    const weekBaseRange = CORE.computeTimelineRange(allWeekTimedRaw, weekWorkday.startHour, Math.min(24, weekWorkday.endHour));
    const weekStartH = Math.min(weekBaseRange.startHour, weekWorkday.startHour);
    const weekEndH = Math.max(weekBaseRange.endHour, weekWorkday.endHour);
    const range = {
      startHour: weekStartH,
      endHour: weekEndH,
      startMin: weekStartH * 60,
      endMin: weekEndH * 60,
    };
    const totalHours = range.endHour - range.startHour;
    const bodyHeightPx = totalHours * PX_PER_HOUR;

    const tgPanel = shell.createDiv({ cls: "at-panel at-week-tg" });

    // 1. Sticky Week Day Headers + Compact All-Day / Untimed Strip
    const headRow = tgPanel.createDiv({ cls: "at-week-tg-head" });
    const corner = headRow.createDiv({ cls: "at-week-tg-corner" });
    if (weekBlockedMin > 0) {
      corner.createSpan({ cls: "at-week-dur-sum", text: CORE.formatDuration(weekBlockedMin) });
    }

    for (const day of days) {
      const { d, ds, isToday, allDayEvs, untimedTasks, contentDue, dayBlockedMin } = day;
      const colH = headRow.createDiv({ cls: `at-week-col at-week-tg-colhead${isToday ? " today" : ""}` });
      colH.dataset.dateDrop = ds;
      colH.addEventListener("dragover", (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        colH.addClass("drag-over");
      });
      colH.addEventListener("dragleave", () => colH.removeClass("drag-over"));
      colH.addEventListener("drop", async (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        colH.removeClass("drag-over");
        const task = this._draggedTask;
        this._draggedTask = null;
        if (task.due !== ds) await this.rescheduleTaskToDate(task, ds);
      });

      const cHead = colH.createDiv({ cls: "at-week-col-head" });
      const headLeft = cHead.createDiv({ cls: "at-week-head-left" });
      headLeft.createSpan({ cls: "at-week-dow", text: d.format("ddd") });
      headLeft.createSpan({ cls: "at-week-daynum", text: d.format("D") });
      headLeft.addEventListener("click", () => {
        this.selectedDate = ds;
        this.calMode = "day";
        this.render({ preserveScroll: false });
      });
      const headRight = cHead.createDiv({ cls: "at-week-head-right" });
      if (dayBlockedMin > 0) {
        headRight.createSpan({ cls: "at-week-dur-sum", text: CORE.formatDuration(dayBlockedMin) });
      }
      const wAdd = headRight.createEl("button", { cls: "at-cell-add", text: "+", attr: { title: `Schedule on ${ds}` } });
      wAdd.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openScheduleModal({ date: ds });
      });

      const hasAllDay = allDayEvs.length > 0 || untimedTasks.length > 0 || contentDue.length > 0;
      if (hasAllDay) {
        const strip = colH.createDiv({ cls: "at-week-allday" });
        const shownEvs = allDayEvs.length > 2 && untimedTasks.length + contentDue.length > 0 ? allDayEvs.slice(0, 2) : allDayEvs;
        const shownTasks = untimedTasks.slice(0, 3);
        const shownContent = contentDue.slice(0, 2);
        const hiddenCount =
          (allDayEvs.length - shownEvs.length) +
          (untimedTasks.length - shownTasks.length) +
          (contentDue.length - shownContent.length);

        for (const ev of shownEvs) {
          const evFmt = this._formatCalendarEventTitle(ev.title);
          const evCh = strip.createDiv({
            cls: `at-week-allday-chip caldav clickable${ev.readOnly ? " is-subscribed" : ""}`,
            text: evFmt.title,
            attr: {
              title: `${evFmt.fullLabel}${ev.readOnly ? ` · ${ev.calendar || "Subscribed"} · Click to inspect` : " · Click to edit or delete"}`,
              "data-cal-event": evFmt.title,
            },
          });
          if (ev.color) {
            evCh.style.setProperty("--block-color", ev.color);
            evCh.style.borderLeftColor = ev.color;
          }
          evCh.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openCalendarEventModal(ev);
          });
        }
        for (const t of shownTasks) {
          const tCol = this._getTaskBlockColor(t);
          const ch = strip.createDiv({ cls: "at-week-allday-chip at-week-item-inline", attr: { title: t.text } });
          ch.style.setProperty("--block-color", tCol);
          ch.style.borderLeftColor = tCol;
          const dot = ch.createSpan({ cls: "at-week-untimed-dot" });
          dot.style.borderColor = tCol;
          ch.createSpan({ cls: "at-week-inline-txt", text: t.text });
          this.bindTaskDrag(ch, t);
          ch.addEventListener("click", () => this.openTaskInspector(t));
        }
        for (const c of shownContent) {
          const ch = strip.createDiv({ cls: "at-week-allday-chip content", attr: { title: c.name } });
          mountAtIcon(ch, "script", { size: 9.5, accent: true });
          ch.createSpan({ cls: "at-week-inline-txt", text: normalizeTitle(c.name) });
          ch.addEventListener("click", () => this.openPath(c.path, true));
        }
        if (hiddenCount > 0) {
          const moreBtn = strip.createEl("button", {
            cls: "at-week-allday-more",
            text: `+${hiddenCount} more`,
            attr: {
              type: "button",
              "data-action": "week-allday-more",
              "aria-expanded": "false",
              title: `Show all ${allDayEvs.length + untimedTasks.length + contentDue.length} items for ${d.format("ddd, MMM D")}`,
            },
          });
          moreBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this._openCalendarOverflowPopover(moreBtn, {
              dateStr: ds,
              label: d.format("ddd, MMM D"),
              allDayEvs,
              untimedTasks,
              contentDue,
            });
          });
        }
      }
    }

    // 2. Scrollable 7-Day Hourly Body
    const weekGridWrap = tgPanel.createDiv({ cls: "at-week-tg-wrap", attr: { style: "position:relative;" } });
    const { track: scrollEl } = createAtelierRail(weekGridWrap, {
      axis: "y",
      size: "drawer",
      shellCls: "at-week-tg-rail-shell",
      trackCls: "at-week-tg-scroll",
    });
    const bodyEl = scrollEl.createDiv({ cls: "at-week-tg-body" });
    bodyEl.style.height = `${bodyHeightPx}px`;
    const allWeekLaidBlocks = [];

    // Shared left hour gutter (44px)
    const gutter = bodyEl.createDiv({ cls: "at-week-tg-gutter" });
    for (let h = range.startHour; h < range.endHour; h++) {
      const lbl = gutter.createDiv({
        cls: "at-week-tg-hour",
        text: CORE.formatHourLabel(h % 24, tf),
      });
      lbl.style.height = `${PX_PER_HOUR}px`;
    }

    // 7 Equal Proportional Day Columns
    for (const day of days) {
      const { d, ds, isToday, rawBlocks } = day;
      const colEl = bodyEl.createDiv({ cls: `at-week-tg-col${isToday ? " today" : ""}` });
      colEl.dataset.dateDrop = ds;
      colEl.style.height = `${bodyHeightPx}px`;

      const bgEl = colEl.createDiv({ cls: "at-week-tg-col-bg" });
      const ovEl = colEl.createDiv({ cls: "at-week-tg-col-overlay" });

      if (this.plugin.settings.showCalendarFrames !== false && typeof CORE.getFramesForDate === "function") {
        const colFrames = CORE.getFramesForDate(this._getCalendarFrames(), ds);
        if (colFrames.length > 0) {
          this._renderMorgenFramesOnOverlay(ovEl, colFrames, range, PX_PER_MIN, tf, true);
        }
      }

      const ghostEl = ovEl.createDiv({ cls: "at-time-ghost" });
      ghostEl.style.display = "none";
      const showGhost = (startMin, endMin, label = "") => {
        const sM = Math.max(range.startMin, Math.min(range.endMin - 15, startMin));
        const eM = Math.max(sM + 15, Math.min(range.endMin, endMin));
        ghostEl.style.display = "flex";
        ghostEl.style.top = `${(sM - range.startMin) * PX_PER_MIN}px`;
        ghostEl.style.height = `${Math.max(24, (eM - sM) * PX_PER_MIN - 2)}px`;
        const rng = CORE.formatTimeRangeDisplay(CORE.minutesToTime(sM), CORE.minutesToTime(eM), tf, { compact: true });
        ghostEl.setText(rng);
      };
      const hideGhost = () => {
        ghostEl.style.display = "none";
      };

      const yToMinutes = (clientY, step = 15) => {
        const rect = colEl.getBoundingClientRect();
        const rawMin = range.startMin + (clientY - rect.top) / PX_PER_MIN;
        return Math.max(range.startMin, Math.min(range.endMin, CORE.snapMinutes(rawMin, step)));
      };

      this._restoreSchedulePreview(ds, ghostEl, showGhost);

      // Live copper "Now" line inside Today's column only
      if (isToday) {
        const nowLine = ovEl.createDiv({ cls: "at-now-line at-week-now-line" });
        nowLine.createSpan({ cls: "at-now-dot" });
        const syncWeekNow = () => {
          if (!nowLine.isConnected) return;
          const cur = window.moment();
          const curMin = cur.hour() * 60 + cur.minute();
          if (curMin < range.startMin || curMin > range.endMin) {
            nowLine.style.display = "none";
            return;
          }
          nowLine.style.display = "block";
          nowLine.style.top = `${(curMin - range.startMin) * PX_PER_MIN}px`;
        };
        syncWeekNow();
        if (this._nowLineTimer) clearInterval(this._nowLineTimer);
        this._nowLineTimer = setInterval(syncWeekNow, 60000);
      }

      // Keep the selection in its original day, even when crossing event chips.
      const beginSelection = (e, hour) => {
        if (e.button !== 0 || e.target.closest(".at-event-chip, .at-block-resize-handle")) return;
        e.preventDefault();
        const fine = e.altKey;
        const limit = Math.min(1439, range.endMin);
        const anchor = fine ? Math.min(limit - 30, yToMinutes(e.clientY)) : hour * 60;
        const win = colEl.ownerDocument.defaultView;
        const controller = new win.AbortController();
        const options = { signal: controller.signal };
        let unregister;
        let start = anchor;
        let end = Math.min(limit, anchor + (fine ? 30 : 60));
        const update = (ev) => {
          const raw = range.startMin + (ev.clientY - colEl.getBoundingClientRect().top) / PX_PER_MIN;
          const cursor = fine ? yToMinutes(ev.clientY)
            : Math.max(range.startMin, Math.min(range.endMin - 60, Math.floor(raw / 60) * 60));
          start = Math.min(anchor, cursor);
          end = Math.min(limit, fine ? Math.max(start + 30, anchor, cursor) : Math.max(anchor, cursor) + 60);
          showGhost(start, end);
        };
        const cancel = () => {
          controller.abort();
          unregister?.();
          hideGhost();
          colEl.ownerDocument.body.classList.remove("at-task-dragging");
        };
        colEl.ownerDocument.body.classList.add("at-task-dragging");
        showGhost(start, end);
        win.addEventListener("mousemove", update, options);
        win.addEventListener("mouseup", (ev) => {
          if (ev.button !== 0) return;
          update(ev);
          cancel();
          this._openSchedulePreview({ date: ds, startTime: CORE.minutesToTime(start), endTime: CORE.minutesToTime(end) }, ghostEl, showGhost);
        }, options);
        win.addEventListener("blur", cancel, options);
        win.addEventListener("keydown", (ev) => {
          if (ev.key === "Escape") cancel();
        }, options);
        unregister = this._registerCleanup?.(cancel);
      };

      for (let h = range.startHour; h < range.endHour; h++) {
        const slot = bgEl.createDiv({ cls: "at-week-tg-slot" });
        slot.dataset.hour = String(h);
        slot.style.height = `${PX_PER_HOUR}px`;
        slot.addEventListener("mousedown", (e) => beginSelection(e, h));
      }

      colEl.addEventListener("dragover", (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        colEl.addClass("drag-over");
        const s0 = CORE.timeToMinutes(this._draggedTask.startTime);
        const e0 = CORE.timeToMinutes(this._draggedTask.endTime);
        const dur = s0 >= 0 && e0 > s0 ? e0 - s0 : 60;
        const maxS = Math.max(range.startMin, Math.min(range.endMin - 15, 1439 - dur));
        const startMin = Math.max(range.startMin, Math.min(maxS, yToMinutes(e.clientY, e.altKey ? 5 : 15)));
        showGhost(startMin, Math.min(1439, startMin + dur), this._draggedTask.text);
      });
      colEl.addEventListener("dragleave", (e) => {
        if (!colEl.contains(e.relatedTarget)) {
          colEl.removeClass("drag-over");
          hideGhost();
        }
      });
      colEl.addEventListener("drop", async (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        colEl.removeClass("drag-over");
        hideGhost();
        document.body?.classList?.remove("at-task-dragging");
        const droppedTask = this._draggedTask;
        this._draggedTask = null;
        const s0 = CORE.timeToMinutes(droppedTask.startTime);
        const e0 = CORE.timeToMinutes(droppedTask.endTime);
        const dur = s0 >= 0 && e0 > s0 ? e0 - s0 : 60;
        const maxS = Math.max(range.startMin, Math.min(range.endMin - 15, 1439 - dur));
        const startMin = Math.max(range.startMin, Math.min(maxS, yToMinutes(e.clientY, e.altKey ? 5 : 15)));
        const endMin = Math.min(1439, startMin + dur);
        const newStart = CORE.minutesToTime(startMin);
        const newEnd = CORE.minutesToTime(endMin);
        if (droppedTask.due === ds && droppedTask.startTime === newStart && droppedTask.endTime === newEnd) return;
        await this.rescheduleTaskTimeBlock(droppedTask, ds, newStart, newEnd);
      });

      // Layout overlapping timed blocks using pure CORE.layoutTimeGridEvents
      const laid = CORE.layoutTimeGridEvents(rawBlocks, {
        gridStartMin: range.startMin,
        gridEndMin: range.endMin,
        pxPerHour: PX_PER_HOUR,
        minHeightPx: 24,
        gapPx: 2,
      });
      const dayShort = d.format("ddd");
      for (const lb of laid) {
        allWeekLaidBlocks.push({
          topPx: lb.topPx,
          heightPx: lb.heightPx,
          startMin: lb.startMin,
          endMin: lb.endMin,
          dayPrefix: dayShort,
        });
      }

      for (const b of laid) {
        if (b.kind === "caldav") {
          const evEl = ovEl.createDiv({ cls: `at-event-chip caldav clickable at-time-block at-week-block is-${b.density}${b.ev.readOnly ? " is-subscribed" : ""}` });
          if (b.ev.color) evEl.style.setProperty("--block-color", b.ev.color);
          evEl.style.top = `${b.topPx}px`;
          evEl.style.height = `${b.heightPx}px`;
          evEl.style.left = `calc(${b.leftPct}% + 2px)`;
          evEl.style.width = `calc(${b.widthPct}% - 4px)`;
          const evFmt = this._formatCalendarEventTitle(b.ev.title);
          evEl.dataset.calEvent = evFmt.title;
          evEl.setAttribute(
            "title",
            `${evFmt.fullLabel}${b.ev.readOnly ? ` · ${b.ev.calendar || "Subscribed"} · Click to inspect` : " · Click to edit or delete"}`
          );
          const hr = evEl.createDiv({ cls: "at-block-head" });
          hr.createSpan({ cls: "at-block-time", text: CORE.formatTimeRangeDisplay(b.ev.time, "", tf) });
          evEl.createDiv({ cls: "at-block-title", text: evFmt.title });
          evEl.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openCalendarEventModal(b.ev);
          });
          continue;
        }

        const t = b.task;
        const blockColor = this._getTaskBlockColor(t);
        const isPulsed = Boolean(this._pulseKey && this._pulseKey === this.makeTaskPulseKey(t));
        const chip = ovEl.createDiv({
          cls: `at-event-chip clickable at-time-block at-week-block is-${b.density}${isPulsed ? " at-pulse-copper" : ""}`,
        });
        chip.dataset.date = ds;
        chip.dataset.startMin = String(b.startMin);
        chip.dataset.endMin = String(b.endMin);
        chip.style.setProperty("--block-color", blockColor);
        chip.style.top = `${b.topPx}px`;
        chip.style.height = `${b.heightPx}px`;
        chip.style.left = `calc(${b.leftPct}% + 2px)`;
        chip.style.width = `calc(${b.widthPct}% - 4px)`;

        const timeDisplay = CORE.formatTimeRangeDisplay(CORE.minutesToTime(b.startMin), CORE.minutesToTime(b.endMin), tf, { compact: true });
        chip.setAttribute("title", `${CORE.formatTimeRangeDisplay(CORE.minutesToTime(b.startMin), CORE.minutesToTime(b.endMin), tf)} · ${t.text}`);
        const headR = chip.createDiv({ cls: "at-block-head" });
        const timeEl = headR.createSpan({ cls: "at-block-time", text: timeDisplay });
        const durEl = headR.createSpan({ cls: "at-block-dur", text: CORE.formatDuration(b.durationMin) });
        chip.createDiv({ cls: "at-block-title", text: t.text });

        let suppressClickUntil = 0;
        this.bindTaskDrag(chip, t);
        chip.addEventListener("dragend", () => hideGhost());
        chip.addEventListener("click", (e) => {
          if (Date.now() < suppressClickUntil) return;
          e.stopPropagation();
          this.openTaskInspector(t);
        });

        // Bottom-edge drag-to-resize (15-min snap, Alt = 5-min)
        const resizeHandle = chip.createDiv({
          cls: "at-block-resize-handle",
          attr: { title: "Drag to resize end time (15m snap)", draggable: "false" },
        });
        resizeHandle.addEventListener("dragstart", (e) => {
          e.preventDefault();
          e.stopPropagation();
        });
        resizeHandle.addEventListener("click", (e) => {
          if (Date.now() < suppressClickUntil) e.stopPropagation();
        });
        resizeHandle.addEventListener("pointerdown", (e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.stopPropagation();
          e.preventDefault();
          const pointerId = e.pointerId;
          try { resizeHandle.setPointerCapture(pointerId); } catch (_) {}

          const startY = e.clientY;
          const startScrollTop = scrollEl.scrollTop;
          const origStartMin = b.startMin;
          const origEndMin = b.endMin;
          const origHeightPx = b.heightPx;
          let curEndMin = origEndMin;
          let active = true;
          let rafId = 0;

          chip.setAttribute("draggable", "false");
          chip.addClass("is-resizing");
          const readout = chip.createDiv({
            cls: "at-resize-readout",
            text: CORE.formatTimeRangeDisplay(CORE.minutesToTime(origStartMin), CORE.minutesToTime(origEndMin), tf),
          });

          const applyVis = () => {
            rafId = 0;
            if (!active) return;
            const dur = Math.max(15, curEndMin - origStartMin);
            const nextH = Math.max(24, Math.round(dur * PX_PER_MIN * 100) / 100 - 2);
            chip.style.height = `${nextH}px`;
            const nextDensity = nextH < 34 ? "micro" : nextH < 54 ? "compact" : nextH >= 80 ? "tall" : "normal";
            chip.removeClass("is-micro", "is-compact", "is-normal", "is-tall");
            chip.addClass(`is-${nextDensity}`);
            const fmtRng = CORE.formatTimeRangeDisplay(CORE.minutesToTime(origStartMin), CORE.minutesToTime(curEndMin), tf, { compact: true });
            timeEl.setText(fmtRng);
            durEl.setText(CORE.formatDuration(dur));
            readout.setText(`${fmtRng} · ${CORE.formatDuration(dur)}`);
          };

          const onMove = (ev) => {
            if (!active) return;
            const dy = (ev.clientY - startY) + (scrollEl.scrollTop - startScrollTop);
            if (Math.abs(dy) >= 4) suppressClickUntil = Date.now() + 300;
            const step = ev.altKey ? 5 : 15;
            const deltaMin = CORE.snapMinutes(dy / PX_PER_MIN, step);
            curEndMin = Math.max(origStartMin + 15, Math.min(Math.min(1439, range.endMin), origEndMin + deltaMin));
            if (!rafId) rafId = requestAnimationFrame(applyVis);
          };

          let unregisterWeekResize = null;
          const cleanup = (didResize = false) => {
            active = false;
            if (rafId) cancelAnimationFrame(rafId);
            resizeHandle.removeEventListener("pointermove", onMove);
            resizeHandle.removeEventListener("pointerup", onUp);
            resizeHandle.removeEventListener("pointercancel", onCancel);
            resizeHandle.removeEventListener("lostpointercapture", onCancel);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            if (unregisterWeekResize) {
              unregisterWeekResize();
              unregisterWeekResize = null;
            }
            try { if (resizeHandle.hasPointerCapture?.(pointerId)) resizeHandle.releasePointerCapture(pointerId); } catch (_) {}
            chip.removeClass("is-resizing");
            chip.setAttribute("draggable", "true");
            readout.remove();
            if (didResize) suppressClickUntil = Date.now() + 240;
          };

          const onCancel = () => {
            if (!active) return;
            cleanup(false);
            chip.style.height = `${origHeightPx}px`;
            timeEl.setText(timeDisplay);
            durEl.setText(CORE.formatDuration(b.durationMin));
          };

          const onUp = async () => {
            if (!active) return;
            const finalEnd = curEndMin;
            cleanup(finalEnd !== origEndMin);
            if (finalEnd !== origEndMin) {
              await this.rescheduleTaskTimeBlock(t, ds, CORE.minutesToTime(origStartMin), CORE.minutesToTime(finalEnd));
            }
          };

          resizeHandle.addEventListener("pointermove", onMove);
          resizeHandle.addEventListener("pointerup", onUp);
          resizeHandle.addEventListener("pointercancel", onCancel);
          resizeHandle.addEventListener("lostpointercapture", onCancel);
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          unregisterWeekResize = this._registerCleanup?.(cleanup) || null;
        });
      }
    }

    const syncWeekOffscreen = this._attachOffscreenEventPills(weekGridWrap, scrollEl, allWeekLaidBlocks, tf);

    // Preserve scroll on in-week edits, or start calmly at 8 AM
    requestAnimationFrame(() => {
      if (!scrollEl.isConnected) return;
      if (this._weekGridScrollTop !== null) {
        scrollEl.scrollTop = this._weekGridScrollTop;
      } else {
        scrollEl.scrollTop = Math.max(0, (8 - range.startHour) * PX_PER_HOUR - 12);
        this._weekGridScrollTop = scrollEl.scrollTop;
      }
      syncWeekOffscreen();
    });
    scrollEl.addEventListener("scroll", () => {
      this._weekGridScrollTop = scrollEl.scrollTop;
      syncWeekOffscreen();
    });
  }

  renderMonthView(shell, data, todayStr) {
    const s = this.plugin.settings;
    const tf = s.timeFormat || "12h";
    const df = s.dateFormat || "MMM D";
    const startUnit = s.weekStartsOn === "monday" ? "isoWeek" : "week";
    const hideTasks = Boolean(s.hideCalendarTasksPane);
    const layout = shell.createDiv({ cls: `at-cal-layout${hideTasks ? " tasks-hidden" : ""}` });

    const calPanel = layout.createDiv({ cls: "at-panel" });
    const calTop = calPanel.createDiv({ cls: "at-panel-top" });
    const calHead = calTop.createDiv({ cls: "at-cal-header" });
    calHead.createEl("h3", { cls: "at-panel-title", text: this.calMonth.format("MMMM YYYY") });

    const grid = calTop.createDiv({ cls: "at-cal-grid" });
    const dowHeaders =
      s.weekStartsOn === "monday"
        ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (const d of dowHeaders) {
      grid.createDiv({ cls: "at-cal-dow", text: d });
    }

    const contentByDate = new Map();
    for (const c of data.contentItems || []) {
      if (!c.due) continue;
      if (!contentByDate.has(c.due)) contentByDate.set(c.due, []);
      contentByDate.get(c.due).push(c);
    }

    const start = this.calMonth.clone().startOf(startUnit);
    const end = this.calMonth.clone().endOf("month").endOf(startUnit);
    const cursor = start.clone();
    while (cursor.isSameOrBefore(end, "day")) {
      const ds = cursor.format("YYYY-MM-DD");
      const inMonth = cursor.month() === this.calMonth.month();
      const cell = grid.createDiv({
        cls: `at-cal-cell${inMonth ? "" : " outside"}${ds === todayStr ? " today" : ""}${ds === this.selectedDate ? " selected" : ""}`,
      });
      cell.dataset.dateDrop = ds;
      cell.addEventListener("dragover", (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        cell.addClass("drag-over");
      });
      cell.addEventListener("dragleave", () => cell.removeClass("drag-over"));
      cell.addEventListener("drop", async (e) => {
        e.preventDefault();
        cell.removeClass("drag-over");
        const task = this._draggedTask;
        this._draggedTask = null;
        if (task && task.due !== ds) await this.rescheduleTaskToDate(task, ds);
      });
      const cellTop = cell.createDiv({ cls: "at-cal-cell-top" });
      cellTop.createSpan({ cls: "at-cal-num", text: cursor.format("D") });
      const plusBtn = cellTop.createEl("button", {
        cls: "at-cell-add",
        text: "+",
        attr: { title: `Schedule on ${ds}` },
      });
      plusBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openScheduleModal({ date: ds });
      });

      const dayTasks = (data.tasksByDate[ds] || [])
        .slice()
        .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
      const dayEvs = data.eventsByDate[ds] || [];
      const dayContent = contentByDate.get(ds) || [];

      const previewPool = hideTasks ? dayTasks : dayTasks.filter((t) => Boolean(t.startTime));
      const timedPreview = previewPool.slice(0, hideTasks ? 3 : 2);
      if (timedPreview.length > 0) {
        const previewWrap = cell.createDiv({ cls: "at-cal-previews" });
        for (const pt of timedPreview) {
          const pEl = previewWrap.createDiv({
            cls: "at-cal-mini-ev",
            text: pt.startTime ? `${CORE.formatTimeDisplay(pt.startTime, tf, { ultraCompact: true })} ${pt.text}` : pt.text,
          });
          const pCol = this._getTaskBlockColor(pt);
          if (pCol) {
            pEl.style.borderLeftColor = pCol;
          }
        }
      }

      const dots = cell.createDiv({ cls: "at-cal-dots" });
      if (dayTasks.length > 0) dots.createSpan({ cls: "at-cal-pill", text: `${dayTasks.length} due` });
      if (dayEvs.length > 0) dots.createSpan({ cls: "at-cal-pill event", text: `${dayEvs.length} ev` });
      if (dayContent.length > 0) {
        const cPill = dots.createSpan({ cls: "at-cal-pill content" });
        mountAtIcon(cPill, "script", { size: 9.5, accent: true });
        cPill.createSpan({ text: String(dayContent.length) });
      }
      if (data.dailyNotes.has(ds)) dots.createSpan({ cls: "at-cal-pill note", text: "Note" });

      cell.addEventListener("click", () => {
        if (this.selectedDate === ds) {
          this.calMode = "day";
          this.render({ preserveScroll: false });
        } else {
          this.selectedDate = ds;
          this.calMonth = window.moment(ds).startOf("month");
          this.render({ preserveScroll: true });
        }
      });
      cursor.add(1, "day");
    }

    // RIGHT: Selected Day Agenda (hidden when calendar is expanded full-width)
    if (hideTasks) return;
    const agendaPanel = layout.createDiv({ cls: "at-panel" });
    const agTop = agendaPanel.createDiv({ cls: "at-panel-top" });
    const agHead = agTop.createDiv({ cls: "at-panel-head" });
    agHead.createEl("h3", {
      cls: "at-panel-title",
      text: window.moment(this.selectedDate).format("dddd, MMM D"),
    });
    const agActions = agHead.createDiv({ cls: "at-top-actions" });
    const noteBtn = agActions.createEl("button", {
      cls: "at-action-btn accent",
      text: data.dailyNotes.has(this.selectedDate) ? "Open Daily Note" : "+ Daily Note",
    });
    noteBtn.addEventListener("click", () => this.openPath(`${this._getDailyDir()}/${this.selectedDate}.md`, true));

    const dayEvs = data.eventsByDate[this.selectedDate] || [];
    for (const ev of dayEvs) {
      const evFmt = this._formatCalendarEventTitle(ev.title);
      const evChip = agTop.createDiv({
        cls: `at-event-chip caldav clickable${ev.readOnly ? " is-subscribed" : ""}`,
        attr: {
          title: `${evFmt.fullLabel}${ev.readOnly ? ` · ${ev.calendar || "Subscribed"} · Click to inspect` : " · Click to edit or delete"}`,
          "data-cal-event": evFmt.title,
        },
      });
      if (ev.color) evChip.style.setProperty("--block-color", ev.color);
      evChip.createSpan({ text: `${CORE.formatTimeRangeDisplay(ev.time, "", tf)} · ${evFmt.title}` });
      if (evFmt.reminder) evChip.createSpan({ cls: "at-ev-meta-pill", text: evFmt.reminder });
      evChip.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openCalendarEventModal(ev);
      });
    }

    const dayTasks = (data.tasksByDate[this.selectedDate] || [])
      .slice()
      .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
    const dueContent = contentByDate.get(this.selectedDate) || [];

    if (dayEvs.length === 0 && dayTasks.length === 0 && dueContent.length === 0) {
      const emp = agTop.createDiv({ cls: "at-home-empty-card", attr: { style: "padding:14px 2px;" } });
      const empTxt = emp.createDiv({ attr: { style: "display:flex;flex-direction:column;gap:2px;" } });
      empTxt.createEl("strong", { text: "Open day", attr: { style: "font-size:13px;color:var(--at-ink);" } });
      empTxt.createSpan({
        cls: "at-panel-meta",
        text: `Nothing scheduled for ${CORE.formatDateDisplay(this.selectedDate, df, todayStr)}.`,
      });
      const schedB = emp.createEl("button", { cls: "at-mini-btn", text: "+ Schedule Block", attr: { type: "button" } });
      schedB.addEventListener("click", () => this.openScheduleModal({ date: this.selectedDate }));
    } else if (dayTasks.length > 0 || dueContent.length > 0) {
      const mTimed = dayTasks.filter((t) => Boolean(t.startTime)).sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
      const mUnsched = dayTasks.filter((t) => !t.startTime);
      const renderMonthSideTask = (ul, t, isSched) => {
        const isPulsed = Boolean(this._pulseKey && this._pulseKey === this.makeTaskPulseKey(t));
        const prioInfo = this._resolveTaskPrio(t.priority);
        const railCol = t.color || (t.listName ? this._getProjectColor(t.listName) : "") || "var(--at-accent, #d9844e)";
        const li = ul.createEl("li", {
          cls: `at-focus-item${isSched ? " is-scheduled-task" : " is-unscheduled-task"}${isPulsed ? " at-pulse-copper" : ""}`,
          attr: { "data-task-scheduled": isSched ? "true" : "false" },
        });
        if (isSched) li.style.setProperty("--task-rail-color", railCol);
        this.bindTaskDrag(li, t);
        const left = li.createDiv({ cls: "at-focus-left" });
        const chk = left.createEl("button", {
          cls: `at-check-btn${prioInfo ? ` prio-${prioInfo.id}` : ""}${t.isOverdueOrToday || t.priority === "high" || t.priority === "urgent" ? " urgent" : ""}`,
        });
        chk.addEventListener("click", () => this.toggleTask(t, li));
        const txt = left.createSpan({ cls: "at-focus-text", text: t.text });
        txt.addEventListener("click", () => this.openTaskInspector(t));
        if (t.recurrence) {
          const recB = left.createSpan({ cls: "at-rec-badge", attr: { title: `Repeats ${t.recurrence.label}` } });
          mountAtIcon(recB, "repeat", { size: 11 });
        }
        const playB = li.createEl("button", {
          cls: "at-focus-play",
          attr: { type: "button" },
        });
        setAtButtonContent(playB, "timer", `${s.focusMinutes || 25}m`, { size: 12.5, accent: true });
        playB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.plugin.startFocusOnTask(t.text, t, this);
        });
        if (isSched) {
          const tb = li.createSpan({ cls: "at-focus-tag at-sched-time-badge" });
          mountAtIcon(tb, "clock", { size: 10 });
          tb.createSpan({ text: CORE.formatTimeRangeDisplay(t.startTime, t.endTime || "", tf) });
        } else {
          const srcLbl = t.listName || t.source || "";
          if (srcLbl) li.createSpan({ cls: "at-focus-tag at-unsched-proj-tag", text: srcLbl });
        }
      };

      if (mTimed.length > 0) {
        const sg = agTop.createDiv({ cls: "at-agenda-plan-group is-scheduled", attr: { "data-plan-group": "scheduled" } });
        const sh = sg.createDiv({ cls: "at-agenda-plan-head" });
        const shL = sh.createSpan({ cls: "at-agenda-plan-title" });
        mountAtIcon(shL, "clock", { size: 11.5, accent: true });
        shL.createSpan({ text: "Scheduled" });
        sh.createSpan({ cls: "at-task-group-cnt", text: String(mTimed.length) });
        const ul = sg.createEl("ul", { cls: "at-focus-list" });
        for (const t of mTimed) renderMonthSideTask(ul, t, true);
      }
      if (mUnsched.length > 0 || dueContent.length > 0) {
        const ug = agTop.createDiv({ cls: "at-agenda-plan-group is-unscheduled", attr: { "data-plan-group": "unscheduled" } });
        if (mTimed.length > 0) {
          const uh = ug.createDiv({ cls: "at-agenda-plan-head" });
          const uhL = uh.createSpan({ cls: "at-agenda-plan-title" });
          mountAtIcon(uhL, "layout-list", { size: 11.5 });
          uhL.createSpan({ text: "Unscheduled / Backlog" });
          uh.createSpan({ cls: "at-task-group-cnt", text: String(mUnsched.length + dueContent.length) });
        }
        const ul = ug.createEl("ul", { cls: "at-focus-list" });
        for (const t of mUnsched) renderMonthSideTask(ul, t, false);
        for (const c of dueContent) {
          const li = ul.createEl("li", { cls: "at-focus-item is-unscheduled-task" });
          const left = li.createDiv({ cls: "at-focus-left" });
          mountAtIcon(left, "script", { size: 11, accent: true });
          const txt = left.createSpan({ cls: "at-focus-text", text: normalizeTitle(c.name) });
          txt.addEventListener("click", () => this.openPath(c.path, true));
          li.createSpan({ cls: "at-focus-tag", text: c.status });
        }
      }
    }

    const mAddRow = agendaPanel.createDiv({ cls: "at-inline-add" });
    const mInp = mAddRow.createEl("input", {
      cls: "at-inline-input",
      type: "text",
      placeholder: `Add task for ${CORE.formatDateDisplay(this.selectedDate, df, todayStr)}...`,
    });
    const mAddB = mAddRow.createEl("button", { cls: "at-action-btn accent", text: "+ Add", attr: { type: "button" } });
    mAddB.addEventListener("mousedown", (e) => e.preventDefault());
    let monthAddBusy = false;
    const doMonthAdd = async () => {
      if (monthAddBusy) return;
      const val = mInp.value.trim();
      if (!val) return;
      monthAddBusy = true;
      mInp.value = "";
      this._refocusQuickAdd = "cal-month";
      try {
        await this.addQuickTaskForDate(this.selectedDate, val);
      } finally {
        monthAddBusy = false;
      }
    };
    mAddB.addEventListener("click", doMonthAdd);
    mInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        doMonthAdd();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (mInp.value) mInp.value = "";
        else mInp.blur();
      }
    });
    if (this._refocusQuickAdd === "cal-month") {
      this._refocusQuickAdd = "";
      requestAnimationFrame(() => {
        if (mInp.isConnected) mInp.focus({ preventScroll: true });
      });
    }

    // Two-Way Calendar <-> Native Memos section + Quick Jot bar for selectedDate
    this.renderDateMemosSection(agendaPanel, data, this.selectedDate, todayStr, df);

    const allMonthOverdue = data.openTasks.filter((t) => !t.isEmail && t.due && t.due < todayStr);
    const overdue = allMonthOverdue.slice(0, 5);
    if (overdue.length > 0) {
      const ovBlock = agendaPanel.createDiv({ cls: "at-goals-block" });
      const ovHead = ovBlock.createDiv({ cls: "at-panel-head" });
      ovHead.createSpan({ cls: "at-panel-meta", text: `OVERDUE (${allMonthOverdue.length})` });
      if (allMonthOverdue.length > 1) {
        const rollB = ovHead.createEl("button", {
          cls: "at-rollover-btn",
          text: "Roll Over → Today",
          attr: { title: `Move all ${allMonthOverdue.length} overdue tasks to ${todayStr}` },
        });
        rollB.addEventListener("click", () => this.rolloverOverdueTasks(allMonthOverdue, todayStr));
      }
      for (const t of overdue) {
        const row = ovBlock.createDiv({ cls: "at-focus-item" });
        this.bindTaskDrag(row, t);
        const left = row.createDiv({ cls: "at-focus-left" });
        const chk = left.createEl("button", { cls: "at-check-btn urgent" });
        chk.addEventListener("click", () => this.toggleTask(t, row));
        const txt = left.createSpan({ cls: "at-focus-text", text: t.text });
        txt.addEventListener("click", () => this.openTaskInspector(t));
        const moveB = row.createEl("button", {
          cls: "at-mini-btn at-overdue-btn",
          attr: { type: "button", title: `Reschedule from ${t.due} to ${todayStr}` },
        });
        setAtButtonContent(moveB, "arrow-right", "Today", { size: 11 });
        moveB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.rescheduleTaskToDate(t, todayStr);
        });
        row.createSpan({ cls: "at-focus-tag overdue", text: CORE.formatDateDisplay(t.due, df, todayStr) });
      }
    }
  }

  renderYearView(shell, data, todayStr) {
    const year = this.calMonth.year();
    const todayM = window.moment(todayStr);
    const pad2 = (n) => String(n).padStart(2, "0");
    const contentCounts = new Map();
    for (const c of data.contentItems || []) {
      if (c.due) contentCounts.set(c.due, (contentCounts.get(c.due) || 0) + 1);
    }

    const head = shell.createDiv({ cls: "at-cal-header" });
    head.createEl("h3", { cls: "at-panel-title", text: `${year}` });
    const legend = head.createDiv({ cls: "at-year-legend" });
    const legSched = legend.createSpan({ cls: "at-year-leg-item" });
    legSched.createSpan({ cls: "at-legend-swatch sched" });
    legSched.createSpan({ text: "Scheduled" });
    const legNote = legend.createSpan({ cls: "at-year-leg-item" });
    legNote.createSpan({ cls: "at-legend-swatch note" });
    legNote.createSpan({ text: "Note" });

    const grid = shell.createDiv({ cls: "at-year-grid" });
    for (let m = 0; m < 12; m++) {
      const mStart = window.moment({ year, month: m, day: 1 });
      const daysInM = mStart.daysInMonth();
      const ymPrefix = `${year}-${pad2(m + 1)}-`;
      let monthItems = 0;
      for (let day = 1; day <= daysInM; day++) {
        const ds = `${ymPrefix}${pad2(day)}`;
        monthItems += (data.tasksByDate[ds]?.length || 0) + (data.eventsByDate[ds]?.length || 0) + (contentCounts.get(ds) || 0);
      }
      const isCurMonth = year === todayM.year() && m === todayM.month();
      const box = grid.createDiv({ cls: `at-mini-month${isCurMonth ? " current" : ""}` });
      const title = box.createEl("h4", { cls: "at-mini-month-title" });
      title.createSpan({ text: mStart.format("MMMM") });
      if (monthItems > 0) {
        title.createSpan({ cls: "at-panel-meta", text: `${monthItems}` });
      }
      title.addEventListener("click", () => {
        this.calMonth = mStart.clone();
        this.selectedDate = isCurMonth ? todayStr : mStart.format("YYYY-MM-DD");
        this.calMode = "month";
        this.render({ preserveScroll: false });
      });

      const cal = box.createDiv({ cls: "at-mini-cal" });
      for (const d of ["S", "M", "T", "W", "T", "F", "S"]) {
        cal.createDiv({ cls: "at-mini-dow", text: d });
      }
      for (let pad = 0; pad < mStart.day(); pad++) {
        cal.createDiv();
      }
      for (let day = 1; day <= daysInM; day++) {
        const ds = `${ymPrefix}${pad2(day)}`;
        const hasT = (data.tasksByDate[ds]?.length || 0) + (data.eventsByDate[ds]?.length || 0) + (contentCounts.get(ds) || 0) > 0;
        const hasN = data.dailyNotes.has(ds);
        const cls = `at-mini-day${ds === todayStr ? " today" : ""}${hasT ? " has-task" : ""}${hasN ? " has-note" : ""}`;
        const dEl = cal.createDiv({
          cls,
          text: String(day),
          attr: { title: `${ds}${hasT ? " · Scheduled" : ""}${hasN ? " · Daily Note" : ""}` },
        });
        dEl.addEventListener("click", () => {
          this.selectedDate = ds;
          this.calMonth = mStart.clone();
          this.calMode = "day";
          this.render({ preserveScroll: false });
        });
      }
    }
  }

  /* --------------------------------------------------------------------------
     SECTION 3 — SHARED TASK & PROJECT VISUAL METADATA HELPERS
     -------------------------------------------------------------------------- */
  _resolveTaskPrio(rawPri) {
    if (!rawPri) return null;
    if (typeof resolveAtPriority === "function") return resolveAtPriority(rawPri);
    const k = String(rawPri).trim().toLowerCase();
    if (k === "urgent" || k === "p1") return { id: "urgent", code: "p1", label: "Urgent", cssVar: "var(--at-prio-urgent, #e05a5a)", bgCssVar: "var(--at-prio-urgent-bg)" };
    if (k === "high" || k === "p2") return { id: "high", code: "p2", label: "High", cssVar: "var(--at-prio-high, #e0a444)", bgCssVar: "var(--at-prio-high-bg)" };
    if (k === "normal" || k === "medium" || k === "p3") return { id: "normal", code: "p3", label: "Normal", cssVar: "var(--at-prio-normal, #5b9bd5)", bgCssVar: "var(--at-prio-normal-bg)" };
    if (k === "low" || k === "p4") return { id: "low", code: "p4", label: "Low", cssVar: "var(--at-prio-low, #6da88d)", bgCssVar: "var(--at-prio-low-bg)" };
    return null;
  }

  _getProjectColor(listName = "") {
    const clean = String(listName || "").trim();
    const meta = this.plugin.settings.projectMeta;
    if (clean && meta && typeof meta === "object") {
      if (meta[clean]?.color) return meta[clean].color;
      const hit = Object.entries(meta).find(([k]) => k.toLowerCase() === clean.toLowerCase());
      if (hit && hit[1]?.color) return hit[1].color;
    }
    return CORE.projectColor(clean);
  }

  _getTaskBlockColor(task) {
    const explicit =
      typeof CORE.normalizeTaskColor === "function"
        ? CORE.normalizeTaskColor(task?.color || "")
        : String(task?.color || "").trim();
    if (explicit) return explicit;
    if (task?.listName) return this._getProjectColor(task.listName);
    return "var(--at-accent)";
  }

  _getProjectDeadline(listName = "") {
    const clean = String(listName || "").trim();
    const meta = this.plugin.settings.projectMeta;
    if (!clean || !meta || typeof meta !== "object") return "";
    if (meta[clean]?.deadline) return String(meta[clean].deadline).trim();
    const hit = Object.entries(meta).find(([k]) => k.toLowerCase() === clean.toLowerCase());
    return hit && hit[1]?.deadline ? String(hit[1].deadline).trim() : "";
  }

  /* --------------------------------------------------------------------------
     SECTION 4 — CALENDAR EVENT CRUD, CALDAV / NEXTCLOUD SYNC & MODALS
     -------------------------------------------------------------------------- */
  _formatCalendarEventTitle(rawTitle = "") {
    let s = String(rawTitle || "").trim();
    let meta = "";
    let reminder = "";
    // Strip trailing or embedded markdown italic parenthetical metadata like `_(Studio · 15m alert)_` or `*(Personal)*`
    const trailM = s.match(/\s*(?:_\(([^)]+)\)_|\*\(([^)]+)\)\*|_([^_]+)_)\s*$/);
    if (trailM) {
      meta = String(trailM[1] || trailM[2] || trailM[3] || "").trim();
      s = s.slice(0, trailM.index).trim();
    }
    // Strip any remaining inline markdown emphasis/italics/backticks (including `_(...)_`, `_text_`, `**text**`, `*text*`)
    s = s
      .replace(/_\(([^)]+)\)_/g, (_, inner) => {
        if (!meta) meta = String(inner || "").trim();
        return "";
      })
      .replace(/\*\(([^)]+)\)\*/g, (_, inner) => {
        if (!meta) meta = String(inner || "").trim();
        return "";
      })
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,;:!?)])/g, "$1$2")
      .replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,;:!?)])/g, "$1$2")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (meta) {
      meta = meta.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/_([^_]+)_/g, "$1").trim();
      const remM = meta.match(/(\d+\s*m\s*alert|\d+\s*min\s*alert|at\s+start)/i);
      if (remM) reminder = remM[1].trim();
    }
    const cleanTitle = s || String(rawTitle || "").replace(/_|\*/g, "").trim();
    const fullLabel = meta ? `${cleanTitle} (${meta})` : cleanTitle;
    return { title: cleanTitle, meta, reminder, fullLabel };
  }

  async _runCalendarSyncCli(cliArgs = [], timeout = 20000) {
    if (IS_PUBLIC_RELEASE) return null;
    

    return null;
  }

  _matchEventLine(rawLine = "", ev = {}) {
    const ln = String(rawLine || "").trim();
    if (!ln.startsWith("- `")) return false;
    if (ev.rawLine && ln === String(ev.rawLine).trim()) return true;
    const m = ln.match(/^- `(\d{4}-\d{2}-\d{2})`\s*\|\s*\*\*([^*]+)\*\*\s*\|\s*(.+)$/);
    if (!m) return false;
    const [, dStr, tRange, rawT] = m;
    if (ev.caldavHref && ln.includes(`%%caldav:${ev.caldavHref}%%`)) return true;
    if (dStr !== String(ev.date || "").trim()) return false;
    if (tRange.trim().toLowerCase() !== String(ev.time || "").trim().toLowerCase()) return false;
    const cleanA = this._formatCalendarEventTitle(rawT.replace(/\s*%%caldav:[^%]+%%/gi, "").replace(/\s*\[color::[^\]]*\]/gi, "")).title.toLowerCase();
    const cleanB = this._formatCalendarEventTitle(ev.title || "").title.toLowerCase();
    return Boolean(cleanA && cleanA === cleanB);
  }

  async updateCalendarEvent(origEv, nextOpts = {}) {
    if (!origEv) return { ok: false };
    const cleanTitle = String(nextOpts.title || "").trim();
    const cleanDate = String(nextOpts.date || origEv.date || "").trim();
    if (!cleanTitle || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      new Notice("Enter an event title and valid date.");
      return { ok: false };
    }
    const cleanStart = String(nextOpts.startTime || "").trim();
    let cleanEnd = String(nextOpts.endTime || "").trim();
    if (cleanStart && !cleanEnd) {
      const sMin = CORE.timeToMinutes(cleanStart);
      if (sMin >= 0) cleanEnd = CORE.minutesToTime(Math.min(1439, sMin + 60));
    }
    const rawRem = nextOpts.reminderMin !== undefined ? Number(nextOpts.reminderMin) : 15;
    const remMin = Number.isFinite(rawRem) && rawRem >= 0 ? Math.round(rawRem) : 0;
    const cleanCal = String(nextOpts.calendar || "Personal").trim();
    const cleanColor = typeof CORE.normalizeTaskColor === "function" ? CORE.normalizeTaskColor(nextOpts.color || "") : "";
    const mdLine =
      typeof CORE.buildCalendarEventMarkdownLine === "function"
        ? CORE.buildCalendarEventMarkdownLine({
            date: cleanDate,
            startTime: cleanStart,
            endTime: cleanEnd,
            title: cleanTitle,
            reminderMin: remMin,
            calendar: cleanCal,
            color: cleanColor,
            caldavHref: origEv.caldavHref || "",
          })
        : `- \`${cleanDate}\` | **${cleanStart ? (cleanEnd ? `${cleanStart}-${cleanEnd}` : cleanStart) : "All day"}** | ${cleanTitle}`;

    const candidatePaths = Array.from(
      new Set([
        origEv.sourcePath || "3-resources/Integrations/Synced/Calendar-Events.md",
        "3-resources/Integrations/Synced/Calendar-Events.md",
        "3-resources/Integrations/Synced/Nextcloud-Events.md",
      ])
    );
    const touched = [];
    for (const p of candidatePaths) {
      const f = this.app.vault.getAbstractFileByPath(p);
      if (!f) continue;
      let replaced = false;
      this.plugin.recordSelfWrite(p);
      this._dirtyPaths.add(p);
      await this.app.vault.process(f, (data) => {
        const lines = String(data || "").replace(/\r\n/g, "\n").split("\n");
        let changed = false;
        const nextLines = lines.map((ln) => {
          if (!changed && this._matchEventLine(ln, origEv)) {
            changed = true;
            return mdLine;
          }
          return ln;
        });
        if (!changed) return data;
        replaced = true;
        return nextLines.join("\n").replace(/\n*$/, "\n");
      });
      if (replaced) touched.push(p);
    }
    if (touched.length === 0) {
      const primaryPath = "3-resources/Integrations/Synced/Calendar-Events.md";
      const f = this.app.vault.getAbstractFileByPath(primaryPath);
      if (f) {
        this.plugin.recordSelfWrite(primaryPath);
        this._dirtyPaths.add(primaryPath);
        await this.app.vault.process(f, (data) => `${String(data || "").trimEnd()}\n${mdLine}\n`);
        touched.push(primaryPath);
      }
    }
    for (const p of touched) this.invalidateCache(true, p);
    this.plugin.playSound?.("morph");
    await this.plugin.dispatchMutation({ paths: touched, originView: this });

    if (this.plugin.settings.enableNextcloudCalendar === false) {
      new Notice(`Updated event: ${cleanTitle}`);
      return { ok: true, synced: false };
    }

    const origFmt = this._formatCalendarEventTitle(origEv.title || "");
    const cliArgs = [
      "--update-event",
      "--old-date", String(origEv.date || ""),
      "--old-time", String(origEv.time || ""),
      "--old-title", origFmt.title,
      ...(origEv.caldavHref ? ["--href", origEv.caldavHref] : []),
      "--title", cleanTitle,
      "--date", cleanDate,
      ...(cleanStart ? ["--start", cleanStart] : []),
      ...(cleanEnd ? ["--end", cleanEnd] : []),
      "--reminder-min", String(remMin),
      ...(cleanCal ? ["--calendar", cleanCal] : []),
      ...(cleanColor ? ["--color", cleanColor] : []),
    ];
    new Notice(`Updated event: ${cleanTitle}`);
    this._runCalendarSyncCli(cliArgs, 20000)
      .then((parsed) => {
        if (parsed && parsed.synced) {
          new Notice(`Synced calendar event: ${cleanTitle}`);
        }
      })
      .catch(() => {});
    return { ok: true, synced: false };
  }

  async deleteCalendarEvent(ev) {
    if (!ev) return { ok: false };
    const evFmt = this._formatCalendarEventTitle(ev.title || "");
    const candidatePaths = Array.from(
      new Set([
        ev.sourcePath || "3-resources/Integrations/Synced/Calendar-Events.md",
        "3-resources/Integrations/Synced/Calendar-Events.md",
        "3-resources/Integrations/Synced/Nextcloud-Events.md",
      ])
    );
    const prevSnapshots = [];
    const touched = [];
    for (const p of candidatePaths) {
      const f = this.app.vault.getAbstractFileByPath(p);
      if (!f) continue;
      const before = await this.app.vault.read(f);
      const lines = before.replace(/\r\n/g, "\n").split("\n");
      const filtered = lines.filter((ln) => !this._matchEventLine(ln, ev));
      if (filtered.length === lines.length) continue;
      prevSnapshots.push({ path: p, file: f, content: before });
      this.plugin.recordSelfWrite(p);
      this._dirtyPaths.add(p);
      await this.app.vault.modify(f, filtered.join("\n").replace(/\n*$/, "\n"));
      this.invalidateCache(true, p);
      touched.push(p);
    }
    this.plugin.playSound?.("click");
    await this.plugin.dispatchMutation({ paths: touched, originView: this });

    if (prevSnapshots.length > 0) {
      this.showUndoToast(`Deleted event · ${evFmt.title.slice(0, 26)}`, async () => {
        for (const snap of prevSnapshots) {
          this.plugin.recordSelfWrite(snap.path);
          this._dirtyPaths.add(snap.path);
          await this.app.vault.modify(snap.file, snap.content);
          this.invalidateCache(true, snap.path);
        }
        await this.plugin.dispatchMutation({ paths: prevSnapshots.map((s) => s.path), originView: this });
      });
    }

    if (this.plugin.settings.enableNextcloudCalendar !== false) {
      const cliArgs = [
        "--delete-event",
        "--date", String(ev.date || ""),
        "--time", String(ev.time || ""),
        "--title", evFmt.title,
        ...(ev.caldavHref ? ["--href", ev.caldavHref] : []),
      ];
      this._runCalendarSyncCli(cliArgs, 20000)
        .then((parsed) => {
          if (parsed && parsed.synced) {
            new Notice(`Deleted calendar event: ${evFmt.title}`);
          }
        })
        .catch(() => {});
    }
    return { ok: true, synced: false };
  }

  openCalendarConnectDialog() {
    document.querySelectorAll("dialog.at-cal-connect-dialog").forEach((d) => {
      try { d.close(); } catch (_) {}
      d.remove();
    });

    const dlg = document.body.createEl("dialog", { cls: "at-native-task-dialog at-cal-connect-dialog" });
    const presetAccent = ACCENT_PRESETS[this.plugin.settings.accentPreset] || ACCENT_PRESETS.copper;
    dlg.style.setProperty("--at-accent", presetAccent.accent);
    dlg.style.setProperty("--at-accent-soft", presetAccent.soft);

    const head = dlg.createDiv({ cls: "at-dlg-head" });
    const titles = head.createDiv({ cls: "at-dlg-titles" });
    titles.createDiv({ cls: "at-modal-eyebrow", text: "CALENDAR ACCOUNTS · ICS / WEBCAL" });
    titles.createEl("h3", { cls: "at-dlg-title", text: "Connect Calendars" });
    const closeX = head.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button", "aria-label": "Close" } });
    mountAtIcon(closeX, "close", { size: 13 });
    closeX.addEventListener("click", () => dlg.close());

    const body = dlg.createDiv({ cls: "at-dlg-body at-cal-connect-body" });
    const feedsWrap = body.createDiv({ cls: "at-cal-feed-list" });
    const guideHost = body.createDiv({ cls: "at-cal-guide-host" });

    const provNames = { google: "Google", icloud: "iCloud", outlook: "Outlook", caldav: "CalDAV", ics: "ICS" };
    const renderConnectedFeeds = () => {
      feedsWrap.empty();
      const feeds = Array.isArray(this.plugin.settings.calendarFeeds) ? this.plugin.settings.calendarFeeds : [];
      const cache = this.plugin.settings.calendarFeedCache || {};
      if (feeds.length === 0) {
        feedsWrap.style.display = "none";
        return;
      }
      feedsWrap.style.display = "flex";
      feedsWrap.createDiv({ cls: "at-cal-feed-list-kicker", text: `CONNECTED FEEDS (${feeds.length})` });

      for (const feed of feeds) {
        if (!feed || !feed.id) continue;
        const entry = cache[feed.id];
        const count = Array.isArray(entry?.events) ? entry.events.length : 0;
        const row = feedsWrap.createDiv({ cls: `at-cal-feed-row${feed.enabled === false ? " is-paused" : ""}` });

        const left = row.createDiv({ cls: "at-cal-feed-row-lead" });
        const dot = left.createSpan({ cls: "at-cal-feed-dot", attr: { "aria-hidden": "true" } });
        dot.style.background = feed.color || "#6c9bd2";
        const info = left.createDiv({ cls: "at-cal-feed-info" });
        const nameLine = info.createDiv({ cls: "at-cal-feed-name-line" });
        nameLine.createSpan({ cls: "at-cal-feed-name", text: feed.name || "Calendar Feed" });
        nameLine.createSpan({ cls: "at-cal-feed-prov", text: provNames[feed.provider] || "ICS" });
        const subText = entry?.error
          ? `Sync issue: ${String(entry.error).slice(0, 48)}`
          : feed.enabled === false
          ? "Paused"
          : `${count} upcoming ${count === 1 ? "event" : "events"}`;
        info.createDiv({ cls: `at-cal-feed-sub${entry?.error ? " is-error" : ""}`, text: subText });

        const acts = row.createDiv({ cls: "at-cal-feed-acts" });
        const toggleBtn = acts.createEl("button", {
          cls: "at-mini-btn ghost",
          text: feed.enabled === false ? "Resume" : "Pause",
          attr: { type: "button" },
        });
        toggleBtn.addEventListener("click", async () => {
          feed.enabled = feed.enabled === false;
          await this.plugin.saveSettings();
          await this.plugin.dispatchMutation?.({ paths: [], force: false, originView: this });
          renderConnectedFeeds();
        });

        const syncBtn = acts.createEl("button", {
          cls: "at-mini-btn ghost",
          attr: { type: "button", title: "Refresh this calendar", "aria-label": `Refresh ${feed.name || "calendar"}` },
        });
        mountAtIcon(syncBtn, "sync", { size: 12 });
        syncBtn.addEventListener("click", async () => {
          syncBtn.disabled = true;
          try {
            if (typeof this.plugin.fetchCalendarFeed === "function") {
              const res = await this.plugin.fetchCalendarFeed(feed);
              if (!this.plugin.settings.calendarFeedCache || typeof this.plugin.settings.calendarFeedCache !== "object") {
                this.plugin.settings.calendarFeedCache = {};
              }
              this.plugin.settings.calendarFeedCache[feed.id] = {
                fetchedAt: res?.fetchedAt || Date.now(),
                error: res?.ok ? "" : res?.error || "Refresh failed",
                events: res?.ok && Array.isArray(res.events) ? res.events : entry?.events || [],
              };
              await this.plugin.saveSettings();
              await this.plugin.dispatchMutation?.({ paths: [], force: false, originView: this });
              new Notice(res?.ok ? `Refreshed ${feed.name} (${res.events?.length || 0} events)` : `Refresh failed: ${res?.error || "offline"}`);
            }
          } finally {
            syncBtn.disabled = false;
            renderConnectedFeeds();
          }
        });

        const delBtn = acts.createEl("button", {
          cls: "at-mini-btn ghost danger",
          attr: { type: "button", title: "Remove calendar feed", "aria-label": `Remove ${feed.name || "calendar"}` },
        });
        mountAtIcon(delBtn, "trash", { size: 12 });
        delBtn.addEventListener("click", async () => {
          this.plugin.settings.calendarFeeds = (this.plugin.settings.calendarFeeds || []).filter((x) => x && x.id !== feed.id);
          if (this.plugin.settings.calendarFeedCache) delete this.plugin.settings.calendarFeedCache[feed.id];
          await this.plugin.saveSettings();
          await this.plugin.dispatchMutation?.({ paths: [], force: false, originView: this });
          new Notice(`Removed ${feed.name || "calendar feed"}`);
          renderConnectedFeeds();
        });
      }
    };

    renderConnectedFeeds();
    if (typeof renderCalendarConnectGuide === "function") {
      renderCalendarConnectGuide(guideHost, this, {
        title: "Add a Calendar Feed",
        showDismiss: false,
        onConnected: () => renderConnectedFeeds(),
        onOpenSettings: () => dlg.close(),
      });
    }

    const foot = dlg.createDiv({ cls: "at-dlg-foot" });
    const setBtn = foot.createEl("button", { cls: "at-mini-btn ghost", text: "Open Integrations Settings", attr: { type: "button" } });
    setBtn.addEventListener("click", () => {
      dlg.close();
      try {
        this.app.setting?.open?.();
        this.app.setting?.openTabById?.(this.plugin?.manifest?.id || "atelier-home");
      } catch (_) {}
    });
    const doneBtn = foot.createEl("button", { cls: "mod-cta", text: "Done", attr: { type: "button" } });
    doneBtn.addEventListener("click", () => dlg.close());

    dlg.addEventListener("close", () => dlg.remove());
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
    dlg.showModal();
  }

  openCalendarEventModal(ev) {
    if (!ev) return;
    document.querySelectorAll("dialog.at-event-edit-dialog").forEach((d) => {
      try { d.close(); } catch (_) {}
      d.remove();
    });
    const evFmt = this._formatCalendarEventTitle(ev.title || "");
    const tf = this.plugin.settings.timeFormat || "12h";
    const df = this.plugin.settings.dateFormat || "MMM D";
    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);

    // Read-only subscribed feed inspection modal (Google / Apple iCloud / Outlook / ICS)
    if (ev.readOnly) {
      const provLabels = {
        google: "GOOGLE CALENDAR",
        icloud: "APPLE ICLOUD",
        outlook: "OUTLOOK CALENDAR",
        caldav: "CALDAV CALENDAR",
        ics: "SUBSCRIBED CALENDAR",
      };
      const dlg = document.body.createEl("dialog", { cls: "at-native-task-dialog at-event-edit-dialog is-readonly" });
      const presetAccent = ACCENT_PRESETS[this.plugin.settings.accentPreset] || ACCENT_PRESETS.copper;
      dlg.style.setProperty("--at-accent", ev.color || presetAccent.accent);
      dlg.style.setProperty("--at-accent-soft", presetAccent.soft);

      const head = dlg.createDiv({ cls: "at-dlg-head" });
      const titles = head.createDiv({ cls: "at-dlg-titles" });
      titles.createDiv({ cls: "at-modal-eyebrow", text: `${provLabels[ev.provider] || "SUBSCRIBED CALENDAR"} · READ-ONLY` });
      titles.createEl("h3", { cls: "at-dlg-title", text: ev.cleanTitle || evFmt.title || "Calendar Event" });
      const closeX = head.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button", "aria-label": "Close" } });
      mountAtIcon(closeX, "close", { size: 13 });
      closeX.addEventListener("click", () => dlg.close());

      const body = dlg.createDiv({ cls: "at-dlg-body" });
      const metaList = body.createDiv({ cls: "at-ev-readonly-meta" });

      const dateRow = metaList.createDiv({ cls: "at-ev-readonly-row" });
      mountAtIcon(dateRow, "calendar", { size: 13, accent: true });
      const dateStr = ev.date ? CORE.formatDateDisplay(ev.date, df, todayIso, { relative: false }) : "";
      const timeStr = /^all\s*day$/i.test(String(ev.time || "").trim())
        ? "All day"
        : CORE.formatTimeRangeDisplay(ev.time || ev.startTime || "", ev.endTime || "", tf);
      dateRow.createSpan({ text: [dateStr, timeStr].filter(Boolean).join(" · ") });

      const calRow = metaList.createDiv({ cls: "at-ev-readonly-row" });
      const cDot = calRow.createSpan({ cls: "at-cal-feed-dot", attr: { "aria-hidden": "true" } });
      cDot.style.background = ev.color || "#6c9bd2";
      calRow.createSpan({ text: ev.calendar || "Subscribed Calendar" });

      if (ev.location) {
        const locRow = metaList.createDiv({ cls: "at-ev-readonly-row" });
        mountAtIcon(locRow, "compass", { size: 13 });
        const locStr = String(ev.location).trim();
        if (/^https?:\/\//i.test(locStr)) {
          locRow.createEl("a", {
            cls: "at-ev-readonly-link",
            text: locStr,
            attr: { href: locStr, target: "_blank", rel: "noopener noreferrer" },
          });
        } else {
          locRow.createSpan({ text: locStr });
        }
      }

      if (ev.description) {
        const descBox = body.createDiv({ cls: "at-ev-readonly-desc" });
        descBox.setText(String(ev.description).trim().slice(0, 1200));
      }

      body.createDiv({
        cls: "at-ev-readonly-hint",
        text: "Synced from your subscribed calendar feed. Edit it in your calendar app, or copy it into an Atelier task.",
      });

      const foot = dlg.createDiv({ cls: "at-dlg-foot" });
      const leftActs = foot.createDiv({ cls: "at-top-actions" });
      const copyTaskBtn = leftActs.createEl("button", {
        cls: "at-mini-btn accent",
        attr: { type: "button", "data-action": "copy-ics-to-task" },
      });
      setAtButtonContent(copyTaskBtn, "select-check", "Copy to Task", { size: 12 });
      copyTaskBtn.addEventListener("click", async () => {
        dlg.close();
        await this.promoteCalendarEventToTask(ev);
      });

      const manageBtn = leftActs.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", "data-action": "manage-calendars" },
      });
      setAtButtonContent(manageBtn, "link-2", "Manage Calendars", { size: 12 });
      manageBtn.addEventListener("click", () => {
        dlg.close();
        this.openCalendarConnectDialog();
      });

      const closeBtn = foot.createEl("button", { cls: "at-mini-btn ghost", text: "Close", attr: { type: "button" } });
      closeBtn.addEventListener("click", () => dlg.close());

      dlg.addEventListener("close", () => dlg.remove());
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) dlg.close();
      });
      dlg.showModal();
      return;
    }

    const metaParts = String(evFmt.meta || "").split(/\s*·\s*/).filter(Boolean);
    const initialCal = metaParts.find((p) => !/alert|at start/i.test(p)) || "Personal";
    const remM = String(evFmt.reminder || "").match(/(\d+)/);
    const initialRem = remM ? Number(remM[1]) : /at start/i.test(evFmt.reminder || "") ? 0 : 15;
    const isAllDayInit = /^all\s*day$/i.test(String(ev.time || "").trim());
    const parsedTime = !isAllDayInit ? CORE.parseTimeRange(ev.time || "", "", 60) : null;
    let chosenColor = typeof CORE.normalizeTaskColor === "function" ? CORE.normalizeTaskColor(ev.color || "") : "";

    const dlg = document.body.createEl("dialog", { cls: "at-native-task-dialog at-event-edit-dialog" });
    const presetAccent = ACCENT_PRESETS[this.plugin.settings.accentPreset] || ACCENT_PRESETS.copper;
    dlg.style.setProperty("--at-accent", presetAccent.accent);
    dlg.style.setProperty("--at-accent-soft", presetAccent.soft);

    const head = dlg.createDiv({ cls: "at-dlg-head" });
    const titles = head.createDiv({ cls: "at-dlg-titles" });
    titles.createDiv({ cls: "at-modal-eyebrow", text: ev.caldavHref ? "CALENDAR EVENT · SYNCED" : "CALENDAR EVENT" });
    titles.createEl("h3", { cls: "at-dlg-title", text: "Edit Event" });
    const closeX = head.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button", "aria-label": "Close" } });
    mountAtIcon(closeX, "close", { size: 13 });
    closeX.addEventListener("click", () => dlg.close());

    const form = dlg.createDiv({ cls: "at-dlg-body" });
    form.createEl("label", { text: "Title" });
    const titleInp = form.createEl("input", {
      type: "text",
      attr: { "data-field": "event-title", placeholder: "Event title..." },
    });
    titleInp.value = evFmt.title;

    const row1 = form.createDiv({ cls: "at-dlg-grid-2" });
    const cDate = row1.createDiv({ cls: "at-dlg-field" });
    cDate.createEl("label", { text: "Date" });
    const dateInp = cDate.createEl("input", { type: "date", attr: { "data-field": "event-date" } });
    dateInp.value = ev.date || this.selectedDate || window.moment().format("YYYY-MM-DD");

    const cRem = row1.createDiv({ cls: "at-dlg-field" });
    cRem.createEl("label", { text: "Reminder" });
    const remSel = cRem.createEl("select", { attr: { "data-field": "event-reminder" } });
    for (const [rv, rlbl] of [
      ["0", "No reminder"],
      ["5", "5 minutes before"],
      ["15", "15 minutes before"],
      ["30", "30 minutes before"],
      ["60", "1 hour before"],
    ]) {
      remSel.createEl("option", { value: rv, text: rlbl });
    }
    if (!["0", "5", "15", "30", "60"].includes(String(initialRem))) {
      remSel.createEl("option", { value: String(initialRem), text: `${initialRem} minutes before` });
    }
    remSel.value = String(initialRem);

    const row2 = form.createDiv({ cls: "at-dlg-grid-2" });
    const cStart = row2.createDiv({ cls: "at-dlg-field" });
    cStart.createEl("label", { text: "Start Time (blank = All day)" });
    const startInp = cStart.createEl("input", { type: "time", attr: { "data-field": "event-start" } });
    startInp.value = parsedTime?.startTime || "";

    const cEnd = row2.createDiv({ cls: "at-dlg-field" });
    cEnd.createEl("label", { text: "End Time" });
    const endInp = cEnd.createEl("input", { type: "time", attr: { "data-field": "event-end" } });
    endInp.value = parsedTime?.endTime || "";

    startInp.addEventListener("change", () => {
      if (startInp.value && !endInp.value) {
        const sMin = CORE.timeToMinutes(startInp.value);
        if (sMin >= 0) endInp.value = CORE.minutesToTime(Math.min(1439, sMin + 60));
      }
    });

    form.createEl("label", { text: "Calendar" });
    const calInp = form.createEl("input", {
      type: "text",
      attr: { "data-field": "event-calendar", placeholder: "Personal" },
    });
    calInp.value = initialCal;

    // Color Swatches (Default Blue + 6 Editorial Hues)
    form.createEl("label", { text: "Event Color" });
    const swRow = form.createDiv({ cls: "at-task-color-row" });
    const defaultBlueBtn = swRow.createEl("button", {
      cls: `at-mini-btn at-task-color-auto${!chosenColor ? " active" : ""}`,
      text: "Default Blue",
      attr: { type: "button", "data-event-color": "" },
    });
    const evSwatches = [];
    const syncEvColor = () => {
      defaultBlueBtn.toggleClass("active", !chosenColor);
      for (const { btn, hex } of evSwatches) {
        btn.toggleClass("is-active", chosenColor.toLowerCase() === hex.toLowerCase());
      }
    };
    defaultBlueBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      chosenColor = "";
      syncEvColor();
    });
    for (const c of CORE.CALENDAR_COLOR_PALETTE || []) {
      const sw = swRow.createEl("button", {
        cls: "at-proj-color-swatch at-task-color-swatch",
        attr: { type: "button", "data-event-color": c.hex, title: c.name, "aria-label": `${c.name} color` },
      });
      sw.style.background = c.hex;
      sw.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        chosenColor = c.hex;
        syncEvColor();
      });
      evSwatches.push({ btn: sw, hex: c.hex });
    }
    syncEvColor();

    // Clean 2-way Calendar Event lifecycle strip (Event -> Task / Event -> Memo)
    const evFlowStrip = form.createDiv({ cls: "at-dlg-flow-strip" });
    evFlowStrip.createSpan({ cls: "at-dlg-flow-lbl", text: "Flow" });
    const evFlowActs = evFlowStrip.createDiv({ cls: "at-dlg-flow-acts" });
    const evToTaskBtn = evFlowActs.createEl("button", {
      cls: "at-mini-btn ghost at-flow-pill",
      attr: { type: "button", "data-action": "event-to-task", title: "Promote this event into a scheduled Task" },
    });
    setAtButtonContent(evToTaskBtn, "task", "Promote to Task", { size: 12 });
    evToTaskBtn.addEventListener("click", async () => {
      const liveEv = {
        ...ev,
        title: titleInp.value.trim() || evFmt.title,
        date: dateInp.value || ev.date,
        startTime: startInp.value || "",
        endTime: startInp.value ? endInp.value : "",
        color: chosenColor,
      };
      dlg.close();
      await this.promoteCalendarEventToTask(liveEv);
    });
    const jotsSpaceOn = typeof this._atSpaceOn === "function" ? this._atSpaceOn("memos") : this.plugin.settings.showMemosTab !== false;
    if (jotsSpaceOn) {
      const evToMemoBtn = evFlowActs.createEl("button", {
        cls: "at-mini-btn ghost at-flow-pill",
        attr: { type: "button", "data-action": "event-to-memo", title: "Demote this event into a native Jot" },
      });
      setAtButtonContent(evToMemoBtn, "memo", "Demote to Jot", { size: 12 });
      evToMemoBtn.addEventListener("click", async () => {
        const liveEv = {
          ...ev,
          title: titleInp.value.trim() || evFmt.title,
          date: dateInp.value || ev.date,
          startTime: startInp.value || "",
          endTime: startInp.value ? endInp.value : "",
        };
        dlg.close();
        await this.demoteCalendarEventToMemo(liveEv);
      });
    }

    const foot = dlg.createDiv({ cls: "at-dlg-foot at-event-dlg-foot" });
    let armedDel = false;
    const delBtn = foot.createEl("button", {
      cls: "at-mini-btn ghost at-link-danger",
      text: "Delete Event",
      attr: { type: "button", "data-action": "delete-calendar-event" },
    });
    delBtn.addEventListener("click", async () => {
      if (!armedDel) {
        armedDel = true;
        delBtn.setText("Confirm Delete?");
        delBtn.addClass("is-confirming");
        setTimeout(() => {
          if (delBtn.isConnected) {
            armedDel = false;
            delBtn.setText("Delete Event");
            delBtn.removeClass("is-confirming");
          }
        }, 3500);
        return;
      }
      dlg.close();
      await this.deleteCalendarEvent(ev);
    });

    const rightActs = foot.createDiv({ cls: "at-top-actions" });
    const cancelBtn = rightActs.createEl("button", { cls: "at-mini-btn ghost", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => dlg.close());
    const saveBtn = rightActs.createEl("button", {
      cls: "mod-cta",
      text: "Save Changes",
      attr: { type: "button", "data-action": "save-calendar-event" },
    });
    const commitSave = async () => {
      saveBtn.disabled = true;
      try {
        await this.updateCalendarEvent(ev, {
          title: titleInp.value.trim() || evFmt.title,
          date: dateInp.value,
          startTime: startInp.value,
          endTime: startInp.value ? endInp.value : "",
          reminderMin: Number(remSel.value || 0),
          calendar: calInp.value.trim() || "Personal",
          color: chosenColor,
        });
        dlg.close();
      } finally {
        saveBtn.disabled = false;
      }
    };
    saveBtn.addEventListener("click", commitSave);
    titleInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitSave();
      }
    });

    dlg.addEventListener("close", () => dlg.remove());
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
    dlg.showModal();
    setTimeout(() => titleInp.focus(), 20);
  }

  async pushCalendarEventToNextcloud(opts = {}) {
    const cleanTitle = String(opts.title || "").trim();
    const cleanDate = String(opts.date || this.selectedDate || window.moment().format("YYYY-MM-DD")).trim();
    if (!cleanTitle || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      new Notice("Enter an event title and valid date first.");
      return { ok: false, synced: false, local_saved: false };
    }
    const cleanStart = String(opts.startTime || opts.start || "").trim();
    let cleanEnd = String(opts.endTime || opts.end || "").trim();
    if (cleanStart && !cleanEnd) {
      const sMin = CORE.timeToMinutes(cleanStart);
      if (sMin >= 0) cleanEnd = CORE.minutesToTime(Math.min(1439, sMin + 60));
    }
    const rawRem = opts.reminderMin !== undefined ? Number(opts.reminderMin) : Number(this.plugin.settings.calendarReminderMinutes ?? 15);
    const remMin = Number.isFinite(rawRem) && rawRem >= 0 ? Math.round(rawRem) : 15;
    const cleanNotes = String(opts.notes || "").trim();
    const cleanCal = String(opts.calendar || "").trim();

    // 1. Immediate optimistic upsert into 3-resources/Integrations/Synced/Calendar-Events.md
    const eventsPath = "3-resources/Integrations/Synced/Calendar-Events.md";
    const mdLine =
      typeof CORE.buildCalendarEventMarkdownLine === "function"
        ? CORE.buildCalendarEventMarkdownLine({
            date: cleanDate,
            startTime: cleanStart,
            endTime: cleanEnd,
            title: cleanTitle,
            reminderMin: remMin,
            calendar: cleanCal || "Calendar",
          })
        : `- \`${cleanDate}\` | **${cleanStart ? (cleanEnd ? `${cleanStart}-${cleanEnd}` : cleanStart) : "All day"}** | ${cleanTitle}`;

    this.plugin.recordSelfWrite(eventsPath);
    this._dirtyPaths.add(eventsPath);
    let evFile = this.app.vault.getAbstractFileByPath(eventsPath);
    const stamp = window.moment ? window.moment().format("YYYY-MM-DD HH:mm") : new Date().toISOString().slice(0, 16).replace("T", " ");
    if (!evFile) {
      await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
      const header = [
        "---",
        "cssclasses:",
        "  - atelier-note",
        `synced_at: "${stamp}"`,
        'status: "Calendar Events"',
        "---",
        "",
        `*Nextcloud Calendar Events: ${stamp}*`,
        "",
        mdLine,
        "",
      ].join("\n");
      evFile = await this.app.vault.create(eventsPath, header);
    } else {
      await this.app.vault.process(evFile, (data) => {
        const lines = String(data || "").replace(/\r\n/g, "\n").split("\n");
        const needle = `\`${cleanDate}\` | **${cleanStart ? (cleanEnd ? `${cleanStart}-${cleanEnd}` : cleanStart) : "All day"}** | ${cleanTitle}`.toLowerCase();
        const alreadyIdx = lines.findIndex((l) => l.toLowerCase().includes(needle));
        if (alreadyIdx >= 0) {
          lines[alreadyIdx] = mdLine;
          return lines.join("\n").replace(/\n*$/, "\n");
        }
        const trimmed = String(data || "").trimEnd();
        return `${trimmed}\n${mdLine}\n`;
      });
    }
    this.invalidateCache(true, eventsPath);
    this.plugin.playSound?.("create");
    await this.plugin.dispatchMutation({ paths: [eventsPath], originView: this });

    // 2. Push to Nextcloud CalDAV with VALARM via calendar sync CLI (dev/homelab mode)
    const basePath = this.app.vault.adapter?.basePath || "";
    if (IS_PUBLIC_RELEASE || !basePath || this.plugin.settings.enableNextcloudCalendar === false) {
      new Notice(`Saved event to Calendar-Events.md${remMin > 0 ? ` (${remMin}m reminder)` : ""}`);
      return { ok: true, synced: false, local_saved: true };
    }

    const cliArgs = [
      "--create-event",
      "--title", cleanTitle,
      "--date", cleanDate,
      ...(cleanStart ? ["--start", cleanStart] : []),
      ...(cleanEnd ? ["--end", cleanEnd] : []),
      "--reminder-min", String(remMin),
      ...(cleanNotes ? ["--notes", cleanNotes] : []),
      ...(cleanCal ? ["--calendar", cleanCal] : []),
    ];

    try {
      const parsed = await this._runCalendarSyncCli(cliArgs, 20000);
      if (parsed && parsed.synced) {
        this._dirtyPaths.add(eventsPath);
        this.invalidateCache(true, eventsPath);
        await this.plugin.dispatchMutation({ paths: [eventsPath], originView: this });
        new Notice(
          remMin > 0
            ? `Synced to Calendar · ${remMin}m reminder`
            : "Synced to Calendar"
        );
        return parsed;
      }
      const errDetail = parsed?.error ? ` (${String(parsed.error).slice(0, 48)})` : "";
      new Notice(`Saved locally to Calendar-Events.md${errDetail}`);
      return parsed || { ok: false, synced: false, local_saved: true };
    } catch (_) {
      new Notice(`Saved locally to Calendar-Events.md (offline — will sync when connected)`);
      return { ok: false, synced: false, local_saved: true };
    }
  }

  /* --------------------------------------------------------------------------
     SECTION 5 — CALENDAR <-> NATIVE MEMOS & CROSS-SPACE TRANSITIONS
     -------------------------------------------------------------------------- */
  _getNativeMemosDir() {
    return (
      String(this.plugin.settings.nativeMemosPath || "0-planning/Memos")
        .trim()
        .replace(/^\/+|\/+$/g, "") || "0-planning/Memos"
    );
  }

  async quickJotToNativeMemos(rawText, targetDateIso = "") {
    const cleanBody = String(rawText || "").replace(/\r\n/g, "\n").trim();
    if (!cleanBody) return null;
    const nowM = window.moment ? window.moment() : null;
    const todayIso = nowM ? nowM.format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const nowHHMM = nowM ? nowM.format("HH:mm") : new Date().toTimeString().slice(0, 5);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(targetDateIso || "").trim())
      ? String(targetDateIso).trim()
      : todayIso;
    const monthKey = date.slice(0, 7);
    const memosDir = this._getNativeMemosDir();
    const filePath = `${memosDir}/${monthKey}.md`;
    const id = typeof CORE.generateNativeMemoId === "function" ? CORE.generateNativeMemoId() : `m_${Date.now().toString(36)}`;
    const memoObj = {
      id,
      date,
      time: nowHHMM,
      timestamp: `${date} ${nowHHMM}`,
      body: cleanBody,
      pinned: false,
      archived: false,
    };

    let file = this.app.vault.getAbstractFileByPath(filePath);
    let prevContent = null;
    this.plugin.recordSelfWrite(filePath);
    this._dirtyPaths.add(filePath);
    if (!file) {
      await this.app.vault.adapter.mkdir(memosDir).catch(() => {});
      const initialMd =
        typeof CORE.upsertNativeMemoInMarkdown === "function"
          ? CORE.upsertNativeMemoInMarkdown("", memoObj)
          : `---\ntype: memos\nmonth: "${monthKey}"\n---\n\n# Memos · ${monthKey}\n\n## ${memoObj.timestamp} <!-- memo:${id} pinned:false archived:false -->\n${cleanBody}\n`;
      file = await this.app.vault.create(filePath, initialMd);
    } else {
      prevContent = await this.app.vault.read(file);
      await this.app.vault.process(file, (data) =>
        typeof CORE.upsertNativeMemoInMarkdown === "function"
          ? CORE.upsertNativeMemoInMarkdown(data, memoObj)
          : `${String(data || "").trimEnd()}\n\n## ${memoObj.timestamp} <!-- memo:${id} pinned:false archived:false -->\n${cleanBody}\n`
      );
    }
    this.invalidateCache(true, filePath);
    this.plugin.playSound?.("create");
    const preview = cleanBody.split("\n")[0].slice(0, 30);
    this.showUndoToast(`Saved to Jots · ${preview}`, async () => {
      const f = this.app.vault.getAbstractFileByPath(filePath);
      if (!f) return;
      this.plugin.recordSelfWrite(filePath);
      this._dirtyPaths.add(filePath);
      if (prevContent !== null) {
        await this.app.vault.modify(f, prevContent);
      } else if (typeof CORE.deleteNativeMemoInMarkdown === "function") {
        await this.app.vault.process(f, (data) => CORE.deleteNativeMemoInMarkdown(data, id).markdown);
      }
      this.invalidateCache(true, filePath);
      await this.plugin.dispatchMutation({ paths: [filePath], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [filePath], originView: this });
    return { ...memoObj, filePath };
  }

  async toggleCalendarMemoCheckbox(memo, checkboxIndex = 0) {
    if (!memo || !memo.filePath || typeof CORE.toggleMemoChecklistLine !== "function") return;
    const file = this.app.vault.getAbstractFileByPath(memo.filePath);
    if (!file) return;
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    await this.app.vault.process(file, (data) => CORE.toggleMemoChecklistLine(data, memo.id, checkboxIndex));
    this.invalidateCache(true, file.path);
    this.plugin.playSound?.("check");
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  renderDateMemosSection(parentEl, data, dateIso, todayStr, df) {
    if (typeof this._atSpaceOn === "function" && !this._atSpaceOn("memos")) return;
    const allMemos = Array.isArray(data.nativeMemos) ? data.nativeMemos : [];
    const dayMemos = allMemos
      .filter((m) => m && !m.archived && m.date === dateIso)
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.timestamp || "").localeCompare(String(a.timestamp || "")));

    const sec = parentEl.createDiv({ cls: "at-cal-memos-block", attr: { "data-cal-memos-date": dateIso } });
    const head = sec.createDiv({ cls: "at-cal-memos-head" });
    const headLeft = head.createDiv({ cls: "at-cal-memos-title-wrap" });
    mountAtIcon(headLeft, "note", { size: 12, accent: true });
    headLeft.createSpan({ cls: "at-panel-meta", text: dayMemos.length > 0 ? `JOTS (${dayMemos.length})` : "JOTS" });
    const openMemosBtn = head.createEl("button", {
      cls: "at-sec-link at-cal-memos-link",
      text: "Open in Jots →",
      attr: { type: "button", "data-action": "open-in-memos", "data-memo-date": dateIso },
    });
    openMemosBtn.addEventListener("click", () => {
      this._atGoSpace("memos", () => {
        this.memoDate = dayMemos.length > 0 ? dateIso : "";
      });
    });

    if (dayMemos.length > 0) {
      const list = sec.createDiv({ cls: "at-cal-memos-list" });
      const tf = this.plugin.settings.timeFormat || "12h";
      for (const m of dayMemos) {
        const pendingCalPromo = this.plugin._pendingMemoPromos?.get(m.id) || null;
        const mCard = list.createDiv({
          cls: `at-cal-memo-card${m.pinned ? " is-pinned" : ""}${pendingCalPromo ? " is-promoting" : ""}`,
          attr: { "data-memo-id": m.id },
        });
        if (pendingCalPromo) {
          const remMs = Math.max(200, pendingCalPromo.expiresAt - Date.now());
          const banner = mCard.createDiv({ cls: "at-memo-promo-banner is-compact", attr: { role: "status", "aria-live": "polite" } });
          const bLeft = banner.createDiv({ cls: "at-memo-promo-left" });
          mountAtIcon(bLeft, "task", { size: 12, accent: true });
          const cdSpan = bLeft.createSpan({
            cls: "at-memo-promo-cd",
            attr: { "data-memo-promo-countdown": "true" },
            text: `To Tasks in ${Math.max(1, Math.ceil(remMs / 1000))}s…`,
          });
          const bRight = banner.createDiv({ cls: "at-memo-promo-acts" });
          const nowB = bRight.createEl("button", {
            cls: "at-sec-link at-memo-promo-now",
            text: "Now",
            attr: { type: "button", "data-memo-action": "commit-promo" },
          });
          nowB.addEventListener("click", (e) => {
            e.stopPropagation();
            pendingCalPromo.toastHandle?.close?.();
            pendingCalPromo.commitNow?.();
          });
          const canB = bRight.createEl("button", {
            cls: "at-mini-btn active at-memo-promo-cancel",
            text: "Cancel",
            attr: { type: "button", "data-memo-action": "cancel-promo" },
          });
          canB.addEventListener("click", (e) => {
            e.stopPropagation();
            pendingCalPromo.toastHandle?.close?.();
            pendingCalPromo.cancel?.();
          });
          const progBar = banner.createDiv({ cls: "at-memo-promo-bar" });
          progBar.style.setProperty("--at-promo-ms", `${remMs}ms`);
          const tickId = setInterval(() => {
            if (!cdSpan.isConnected || pendingCalPromo.cancelled || pendingCalPromo.finalized) {
              clearInterval(tickId);
              return;
            }
            cdSpan.textContent = `To Tasks in ${Math.max(1, Math.ceil((pendingCalPromo.expiresAt - Date.now()) / 1000))}s…`;
          }, 250);
          this._registerCleanup?.(() => clearInterval(tickId));
        }
        const mMeta = mCard.createDiv({ cls: "at-cal-memo-meta" });
        const timeStr = m.time && typeof CORE.formatTimeDisplay === "function" ? CORE.formatTimeDisplay(m.time, tf) : m.time || "";
        if (timeStr) mMeta.createSpan({ cls: "at-cal-memo-time", text: timeStr });
        if (m.pinned) mMeta.createSpan({ cls: "at-cal-memo-pin", text: "Pinned" });
        if (!pendingCalPromo && typeof this.promoteMemoToNativeTask === "function") {
          const promCalBtn = mMeta.createEl("button", {
            cls: "at-cal-memo-promo-btn",
            attr: {
              type: "button",
              "data-memo-action": "to-task",
              title: "Promote jot to Task (5s grace)",
              "aria-label": "Promote jot to task",
            },
          });
          setAtButtonContent(promCalBtn, "task", "Task", { size: 11 });
          promCalBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.promoteMemoToNativeTask(m);
          });
        }

        const bodyEl = mCard.createDiv({ cls: "at-cal-memo-body" });
        const lines = String(m.body || "").replace(/\r\n/g, "\n").split("\n");
        let cbIdx = 0;
        let inFence = false;
        for (const ln of lines) {
          if (/^\s*(```|~~~)/.test(ln)) {
            inFence = !inFence;
            continue;
          }
          const cm = !inFence ? ln.match(/^\s*[-*]\s*\[([ xX])\]\s+(.*)$/) : null;
          if (cm) {
            const idx = cbIdx++;
            const checked = cm[1].toLowerCase() === "x";
            const row = bodyEl.createDiv({ cls: `at-cal-memo-chk-row${checked ? " is-done" : ""}` });
            const cbBtn = row.createEl("button", {
              cls: `at-check-btn at-cal-memo-chk${checked ? " checked" : ""}`,
              attr: {
                type: "button",
                role: "checkbox",
                "aria-checked": checked ? "true" : "false",
                "data-memo-id": m.id,
                "data-memo-checkbox-index": String(idx),
              },
            });
            if (checked) mountAtIcon(cbBtn, "check", { size: 9.5, strokeWidth: 2 });
            cbBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              this.toggleCalendarMemoCheckbox(m, idx);
            });
            row.createSpan({ cls: "at-cal-memo-chk-txt", text: cm[2].trim() });
          } else if (ln.trim()) {
            const p = bodyEl.createDiv({ cls: "at-cal-memo-line" });
            p.setText(ln.replace(/(^|\s)#([^\s#.,;:!?()[\]{}"']+)/g, "$1").replace(/\s{2,}/g, " ").trim() || ln.trim());
          }
        }
        if (Array.isArray(m.tags) && m.tags.length > 0) {
          const tRow = mCard.createDiv({ cls: "at-cal-memo-tags" });
          for (const tg of m.tags.slice(0, 5)) {
            const tb = tRow.createEl("button", {
              cls: "at-task-tag-pill",
              text: `#${tg}`,
              attr: { type: "button", title: `Filter #${tg} in Jots` },
            });
            tb.addEventListener("click", () => {
              this._atGoSpace("memos", () => {
                this.memoTag = tg;
                this.memoDate = "";
              });
            });
          }
        }
      }
    }

    // Sleek 1-line Quick Jot bar stamped directly to selectedDate
    const jotRow = sec.createDiv({ cls: "at-cal-quickjot-row" });
    const fmtDate = typeof CORE.formatDateDisplay === "function" ? CORE.formatDateDisplay(dateIso, df || "MMM D", todayStr) : dateIso;
    const jotInp = jotRow.createEl("input", {
      cls: "at-cal-quickjot-inp",
      type: "text",
      placeholder: `Jot a thought for ${fmtDate}…`,
      attr: { "aria-label": `Quick jot for ${fmtDate}`, "data-quickjot-date": dateIso },
    });
    const jotBtn = jotRow.createEl("button", {
      cls: "at-mini-btn ghost",
      text: "Jot",
      attr: { type: "button", "data-action": "cal-quickjot-submit" },
    });
    const commitCalJot = async () => {
      const val = jotInp.value.trim();
      if (!val) return;
      jotInp.value = "";
      await this.quickJotToNativeMemos(val, dateIso);
    };
    jotBtn.addEventListener("click", commitCalJot);
    jotInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitCalJot();
      }
    });
  }

  async promoteCalendarEventToTask(ev) {
    if (!ev) return false;
    const evFmt = typeof this._formatCalendarEventTitle === "function" ? this._formatCalendarEventTitle(ev.title || "") : { title: String(ev.title || "") };
    const cleanTitle = String(evFmt.title || ev.title || "").trim();
    if (!cleanTitle) return false;

    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const cleanDate = String(ev.date || this.selectedDate || todayIso).trim();
    let cleanStart = String(ev.startTime || "").trim();
    let cleanEnd = String(ev.endTime || "").trim();
    if (!cleanStart && ev.time && !/^all\s*day$/i.test(String(ev.time).trim())) {
      const parsed = CORE.parseTimeRange(ev.time, "", 60);
      if (parsed) {
        cleanStart = parsed.start || "";
        cleanEnd = parsed.end || "";
      }
    }
    const cleanColor = typeof CORE.normalizeTaskColor === "function" ? CORE.normalizeTaskColor(ev.color || "") : "";

    const nativeTasksDir =
      String(this.plugin?.settings?.nativeTasksPath || "0-planning/Tasks")
        .trim()
        .replace(/^\/+|\/+$/g, "") || "0-planning/Tasks";
    const inboxPath = `${nativeTasksDir}/Inbox.md`;
    const existingFile = this.app.vault.getAbstractFileByPath(inboxPath);
    const prevRaw = existingFile ? await this.app.vault.read(existingFile) : null;

    const taskLine =
      typeof CORE.buildNativeTaskLine === "function"
        ? CORE.buildNativeTaskLine({
            text: cleanTitle,
            list: "Inbox",
            due: /^\d{4}-\d{2}-\d{2}$/.test(cleanDate) ? cleanDate : "",
            startTime: cleanStart,
            endTime: cleanStart ? cleanEnd : "",
            color: cleanColor,
            created: todayIso,
          })
        : `- [ ] ${cleanTitle} [list::Inbox] [created::${todayIso}]`;

    const baseDoc =
      prevRaw !== null
        ? prevRaw
        : ["---", "cssclasses:", "  - atelier-note", "type: task-list", 'list: "Inbox"', "---", "", "# Inbox", ""].join("\n");
    const nextDoc =
      typeof CORE.insertTaskIntoNativeMarkdown === "function"
        ? CORE.insertTaskIntoNativeMarkdown(baseDoc, taskLine, "")
        : `${baseDoc.endsWith("\n") || !baseDoc ? "" : "\n"}${taskLine}\n`;

    await this.app.vault.adapter.mkdir(nativeTasksDir).catch(() => {});
    this.plugin.recordSelfWrite(inboxPath);
    this._dirtyPaths.add(inboxPath);
    if (existingFile) await this.app.vault.modify(existingFile, nextDoc);
    else await this.app.vault.create(inboxPath, nextDoc);
    this._justAddedTexts?.add(cleanTitle.toLowerCase());
    this.plugin.playSound?.("create");

    this.invalidateCache(true, inboxPath);
    await this.plugin.dispatchMutation({ paths: [inboxPath], originView: this });
    this.showUndoToast(
      `Promoted to Inbox · ${cleanTitle.slice(0, 24)}`,
      async () => {
        const liveInbox = this.app.vault.getAbstractFileByPath(inboxPath);
        if (!liveInbox) return;
        this.plugin.recordSelfWrite(inboxPath);
        this._dirtyPaths.add(inboxPath);
        if (prevRaw === null) await this.app.vault.delete(liveInbox).catch(() => this.app.vault.modify(liveInbox, ""));
        else await this.app.vault.modify(liveInbox, prevRaw);
        this.invalidateCache(true, inboxPath);
        await this.plugin.dispatchMutation({ paths: [inboxPath], originView: this });
      },
      {
        icon: "task",
        durationMs: 6000,
        secondaryLabel: "View",
        onSecondary: () => {
          this.activeTab = "calendar";
          this.calMode = "tasks";
          this.taskListFilter = "list:Inbox";
          this.taskSearchQuery = "";
          this.taskPriorityFilter = "all";
          this.taskTagFilter = "";
          this._justAddedTexts?.add(cleanTitle.toLowerCase());
          this._pulseKey = `${inboxPath}|${cleanTitle.toLowerCase()}|${cleanDate}|${cleanStart}`;
          this.invalidateCache(true, inboxPath);
          this.render({ preserveScroll: false });
        },
      }
    );
    return true;
  }

  async demoteCalendarEventToMemo(ev) {
    if (!ev) return false;
    const evFmt = typeof this._formatCalendarEventTitle === "function" ? this._formatCalendarEventTitle(ev.title || "") : { title: String(ev.title || "") };
    const cleanTitle = String(evFmt.title || ev.title || "").trim();
    if (!cleanTitle) return false;
    const datePart = ev.date ? ` (${ev.date}${ev.startTime ? ` ${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ""}` : ""})` : "";
    const res = await this.quickJotToNativeMemos(`${cleanTitle}${datePart} #calendar`, ev.date || "");
    if (!res) return false;
    this.plugin.playSound?.("click");
    this.showUndoToast(
      `Saved to Jots · ${cleanTitle.slice(0, 24)}`,
      async () => {
        const liveFile = this.app.vault.getAbstractFileByPath(res.filePath);
        if (!liveFile) return;
        const curRaw = await this.app.vault.read(liveFile);
        const { markdown: prunedRaw, removed } = CORE.deleteNativeMemoInMarkdown(curRaw, res.id);
        if (removed) {
          this.plugin.recordSelfWrite(res.filePath);
          this._dirtyPaths.add(res.filePath);
          await this.app.vault.modify(liveFile, prunedRaw);
          this.invalidateCache(true, res.filePath);
          await this.plugin.dispatchMutation({ paths: [res.filePath], originView: this });
        }
      },
      {
        icon: "memo",
        durationMs: 6000,
        ...(typeof this._atSpaceOn !== "function" || this._atSpaceOn("memos") ? { secondaryLabel: "View" } : {}),
        onSecondary: () => {
          const prep = () => {
            this.memoFilter = "all";
            this.memoDate = "";
            this.memoTag = "";
            this.memoQuery = "";
            this.memoSort = "newest";
            this._pulseMemoId = res.id;
            this.invalidateCache(true, res.filePath);
          };
          if (typeof this._atGoSpace === "function") this._atGoSpace("memos", prep);
          else {
            prep();
            this.activeTab = "memos";
            this.render({ preserveScroll: false });
          }
        },
      }
    );
    return true;
  }

  async convertTaskToVaultNote(task, state = null) {
    if (!task) return null;
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile) return null;

    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const freshNote = state && state.noteLoaded ? state.note : await this._loadTaskNoteFresh(task);
    const mergedTask = {
      ...task,
      text: state?.text?.trim() || task.text,
      due: state ? state.due : task.due,
      deadline: state ? state.deadline : task.deadline,
      priority: state ? state.priority : task.priority,
      listName: state ? state.listName : task.listName,
      tags: state
        ? CORE.normalizeObsidianTags(
            String(state.tags || "")
              .split(/[\s,]+/)
              .map((x) => x.replace(/^#+/, "").trim())
              .filter(Boolean)
          )
        : task.tags,
    };

    const built =
      typeof CORE.buildTaskConvertedNoteMarkdown === "function"
        ? CORE.buildTaskConvertedNoteMarkdown(mergedTask, {
            todayIso,
            note: freshNote,
            attachments: Array.isArray(state?.attachments) ? state.attachments : [],
          })
        : {
            fileName: `${CORE.sanitizeTaskListFileName(mergedTask.text || "Task Note")}.md`,
            title: CORE.sanitizeTaskListFileName(mergedTask.text || "Task Note"),
            markdown: `# ${mergedTask.text}\n`,
          };

    const useProjectsDir = Boolean(mergedTask.listName && !CORE.isGenericTaskList(mergedTask.listName));
    const destDir = useProjectsDir ? "1-projects" : "0-planning/Dump";
    if (typeof this._ensureVaultFolder === "function") {
      await this._ensureVaultFolder(destDir);
    } else {
      await this.app.vault.adapter.mkdir(destDir).catch(() => {});
    }

    let noteBase = built.title;
    let notePath = `${destDir}/${noteBase}.md`;
    let suffix = 2;
    while (
      this.app.vault.getAbstractFileByPath(notePath) ||
      (await this.app.vault.adapter.exists(notePath).catch(() => false))
    ) {
      noteBase = `${built.title} ${suffix}`;
      notePath = `${destDir}/${noteBase}.md`;
      suffix += 1;
    }

    const prevTaskFileContent = await this.app.vault.read(srcFile);
    this.plugin.recordSelfWrite(notePath);
    this._dirtyPaths.add(notePath);
    await this.app.vault.create(notePath, built.markdown);

    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    let linkedTaskText = mergedTask.text;
    await this.app.vault.process(srcFile, (raw) => {
      const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
      const idx = this.resolveTaskLineIndex(lines, task);
      if (idx < 0) return raw;
      let nextLine =
        typeof CORE.linkTaskToNoteInLine === "function"
          ? CORE.linkTaskToNoteInLine(lines[idx], noteBase)
          : `${lines[idx].trimEnd()} [[${noteBase}]]`;
      nextLine = CORE.updateTaskLine(nextLine, { updated: todayIso });
      lines[idx] = nextLine;
      const parsedLinked = CORE.parseTaskLine(nextLine, { path: srcFile.path, line: idx, basename: srcFile.basename }, todayIso);
      if (parsedLinked?.text) linkedTaskText = parsedLinked.text;
      return lines.join("\n");
    });

    this._expandedTaskKey = "";
    this._inlineTaskDrafts?.clear?.();
    this._justAddedTexts.add(linkedTaskText.toLowerCase());
    this.invalidateCache(true, srcFile.path);
    this.invalidateCache(true, notePath);
    this.plugin.playSound?.("create");

    new Notice(`Created note [[${noteBase}]] in ${destDir}/`);
    this.showUndoToast(`Converted to note · [[${noteBase}]]`, async () => {
      const nf = this.app.vault.getAbstractFileByPath(notePath);
      if (nf) {
        this.plugin.recordSelfWrite(notePath);
        await this.app.vault.delete(nf).catch(() => {});
      }
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      await this.app.vault.modify(srcFile, prevTaskFileContent);
      this.invalidateCache(true, srcFile.path);
      this.invalidateCache(true, notePath);
      await this.plugin.dispatchMutation({ paths: [srcFile.path, notePath], originView: this });
    });

    const pulseKey = `${srcFile.path}|${linkedTaskText.toLowerCase()}|${mergedTask.due || ""}|${mergedTask.startTime || ""}`;
    await this.plugin.dispatchMutation({ paths: [srcFile.path, notePath], originView: this, pulseKey });
    return { path: notePath, title: noteBase };
  }

  async demoteTaskToMemo(task, state = null, opts = {}) {
    if (!task) return false;
    const srcFile = task.file || (task.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile) return false;
    const subKey = CORE.getTaskStableKey(task);
    if (!this.plugin._pendingTaskDemotes) this.plugin._pendingTaskDemotes = new Map();
    const pendingMap = this.plugin._pendingTaskDemotes;
    if (pendingMap.has(subKey)) return true;

    const cleanTitle = String(state?.text ?? task.text ?? "").trim();
    if (!cleanTitle) return false;
    const freshNote = state && state.noteLoaded ? state.note : await this._loadTaskNoteFresh(task);
    const rawTags = state && typeof state.tags === "string"
      ? state.tags.split(/[\s,]+/).map((x) => x.replace(/^#+/, "").trim()).filter(Boolean)
      : Array.isArray(task.tags)
      ? task.tags
      : [];
    const cleanTags = typeof CORE.normalizeObsidianTags === "function" ? CORE.normalizeObsidianTags(rawTags) : rawTags;
    const tagSuffix = cleanTags
      .filter((tg) => !new RegExp(`(^|\\s)#${tg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\b|$)`, "i").test(cleanTitle))
      .map((tg) => `#${tg}`)
      .join(" ");

    const bodyParts = [tagSuffix ? `${cleanTitle} ${tagSuffix}` : cleanTitle];
    if (String(freshNote || "").trim()) bodyParts.push(String(freshNote).trim());
    const subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    if (subs.length > 0) {
      bodyParts.push(subs.map((sb) => `- [${sb.done ? "x" : " "}] ${sb.text}`).join("\n"));
    }
    const memoBody = bodyParts.join("\n").trim();

    const stamp = typeof this._getNowMemoStamp === "function" ? this._getNowMemoStamp() : null;
    const nowM = window.moment ? window.moment() : null;
    const todayIso = stamp?.date || (nowM ? nowM.format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10));
    const nowHHMM = stamp?.time || (nowM ? nowM.format("HH:mm") : new Date().toTimeString().slice(0, 5));
    const memosDir = typeof this._getNativeMemosDir === "function" ? this._getNativeMemosDir() : "0-planning/Memos";
    const memoFilePath = `${memosDir}/${todayIso.slice(0, 7)}.md`;
    const memoId =
      typeof CORE.generateNativeMemoId === "function"
        ? CORE.generateNativeMemoId()
        : `m_${Date.now().toString(36)}`;
    const memoObj = {
      id: memoId,
      date: todayIso,
      time: nowHHMM,
      timestamp: `${todayIso} ${nowHHMM}`,
      body: memoBody,
      pinned: false,
      archived: false,
    };

    // 1. Write the Memo immediately so zero context can be lost
    let memoFile = this.app.vault.getAbstractFileByPath(memoFilePath);
    const prevMemoRaw = memoFile ? await this.app.vault.read(memoFile) : null;
    const nextMemoRaw =
      typeof CORE.upsertNativeMemoInMarkdown === "function"
        ? CORE.upsertNativeMemoInMarkdown(prevMemoRaw || "", memoObj)
        : `${prevMemoRaw ? `${prevMemoRaw.trimEnd()}\n\n` : ""}## ${memoObj.timestamp} <!-- memo:${memoId} pinned:false archived:false -->\n${memoBody}\n`;
    await this.app.vault.adapter.mkdir(memosDir).catch(() => {});
    this.plugin.recordSelfWrite(memoFilePath);
    this._dirtyPaths.add(memoFilePath);
    if (memoFile) {
      await this.app.vault.modify(memoFile, nextMemoRaw);
    } else {
      await this.app.vault.create(memoFilePath, nextMemoRaw);
    }
    this.invalidateCache(true, memoFilePath);
    this.plugin.playSound?.("click");

    const removeStagedMemo = async () => {
      const liveMemoFile = this.app.vault.getAbstractFileByPath(memoFilePath);
      if (!liveMemoFile) return;
      const curRaw = await this.app.vault.read(liveMemoFile);
      const { markdown: prunedRaw, removed } = CORE.deleteNativeMemoInMarkdown(curRaw, memoId);
      this.plugin.recordSelfWrite(memoFilePath);
      this._dirtyPaths.add(memoFilePath);
      if (prevMemoRaw === null && (!removed || !/<!--\s*memo:/i.test(prunedRaw))) {
        await this.app.vault.delete(liveMemoFile).catch(() => this.app.vault.modify(liveMemoFile, ""));
      } else if (removed) {
        await this.app.vault.modify(liveMemoFile, prunedRaw);
      }
      this.invalidateCache(true, memoFilePath);
    };

    const removeSourceTask = async () => {
      const liveSrc = this.app.vault.getAbstractFileByPath(srcFile.path) || srcFile;
      const prevTaskContent = await this.app.vault.read(liveSrc);
      this.plugin.recordSelfWrite(liveSrc.path);
      this._dirtyPaths.add(liveSrc.path);
      let removedAny = false;
      await this.app.vault.process(liveSrc, (data) => {
        const lines = data.replace(/\r\n/g, "\n").split("\n");
        const targets = this.findShadowMirrorLines(lines, task).sort((a, b) => b - a);
        if (targets.length === 0) {
          const single = this.resolveTaskLineIndex(lines, task);
          if (single >= 0) targets.push(single);
        }
        if (targets.length === 0) return data;
        for (const idx of targets) {
          if (idx < 0 || idx >= lines.length) continue;
          const blk = CORE.extractTaskBlock(lines, idx);
          const count = blk.blockLines.length > 0 ? blk.blockLines.length : 1;
          lines.splice(idx, count);
          removedAny = true;
        }
        return lines.join("\n");
      });
      this.invalidateCache(true, liveSrc.path);
      return { prevTaskContent, removedAny };
    };

    const graceMs = Number.isFinite(Number(opts.graceMs)) ? Math.max(0, Number(opts.graceMs)) : 5000;

    const finalizeDemote = async () => {
      const curEntry = pendingMap.get(subKey);
      if (curEntry) {
        if (curEntry.cancelled || curEntry.finalized) return;
        curEntry.finalized = true;
        if (curEntry.timer) clearTimeout(curEntry.timer);
        curEntry.toastHandle?.close?.();
        pendingMap.delete(subKey);
      }
      const { prevTaskContent } = await removeSourceTask();
      const activeView = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || this;
      await this.plugin.dispatchMutation({
        paths: [srcFile.path, memoFilePath],
        originView: activeView,
      });
      activeView?.showUndoToast?.(
        `Moved to Jots · ${cleanTitle.slice(0, 24)}`,
        async () => {
          await removeStagedMemo();
          const liveSrc = this.app.vault.getAbstractFileByPath(srcFile.path) || srcFile;
          if (liveSrc) {
            this.plugin.recordSelfWrite(liveSrc.path);
            this._dirtyPaths.add(liveSrc.path);
            await this.app.vault.modify(liveSrc, prevTaskContent);
            this.invalidateCache(true, liveSrc.path);
          }
          await this.plugin.dispatchMutation({
            paths: [srcFile.path, memoFilePath],
            originView: activeView,
          });
        },
        {
          icon: "memo",
          durationMs: 6500,
          ...(typeof activeView._atSpaceOn !== "function" || activeView._atSpaceOn("memos") ? { secondaryLabel: "View" } : {}),
          onSecondary: () => {
            const prep = () => {
              activeView.memoFilter = "all";
              activeView.memoDate = "";
              activeView.memoTag = "";
              activeView.memoQuery = "";
              activeView.memoSort = "newest";
              activeView._pulseMemoId = memoId;
              activeView.invalidateCache(true, memoFilePath);
            };
            if (typeof activeView._atGoSpace === "function") activeView._atGoSpace("memos", prep);
            else {
              prep();
              activeView.activeTab = "memos";
              activeView.render({ preserveScroll: false });
            }
          },
        }
      );
    };

    const cancelDemote = async () => {
      const curEntry = pendingMap.get(subKey);
      if (curEntry) {
        if (curEntry.finalized || curEntry.cancelled) return;
        curEntry.cancelled = true;
        if (curEntry.timer) clearTimeout(curEntry.timer);
        curEntry.toastHandle?.close?.();
        pendingMap.delete(subKey);
      }
      await removeStagedMemo();
      new Notice("Demotion cancelled");
      const activeView = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || this;
      await this.plugin.dispatchMutation({
        paths: [memoFilePath, srcFile.path],
        originView: activeView,
      });
    };

    if (graceMs <= 0) {
      await finalizeDemote();
      return true;
    }

    const nowMs = Date.now();
    const entry = {
      subKey,
      task,
      memoId,
      memoFilePath,
      startedAt: nowMs,
      expiresAt: nowMs + graceMs,
      cancelled: false,
      finalized: false,
      timer: null,
      cancel: cancelDemote,
      commitNow: finalizeDemote,
    };
    entry.timer = setTimeout(() => {
      finalizeDemote().catch(() => {});
    }, graceMs);
    pendingMap.set(subKey, entry);

    entry.toastHandle = this.showUndoToast(
      `Moving to Jots in 5s… · ${cleanTitle.slice(0, 22)}`,
      cancelDemote,
      {
        icon: "memo",
        actionLabel: "Cancel",
        secondaryLabel: "Move now",
        onSecondary: finalizeDemote,
        durationMs: graceMs,
        countdown: true,
        formatCountdown: (sec) => `Moving to Jots in ${sec}s · ${cleanTitle.slice(0, 22)}`,
      }
    );

    await this.plugin.dispatchMutation({ paths: [memoFilePath], originView: this });
    return true;
  }
  }
  for (const k of Object.getOwnPropertyNames(_StudioCalendarMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioCalendarMethods.prototype[k];
  }
})();
