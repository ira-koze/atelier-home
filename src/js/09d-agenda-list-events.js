/**
 * ============================================================================
 * THE ATELIER — Calendar events inside Today / Upcoming task lists (09d)
 * ============================================================================
 * Events read as first-class rows (time rail, calendar color, no checkbox),
 * so the list answers "what does my day actually look like" without leaving it.
 * Toggle: Display ▸ Calendar events (settings.showTaskListEvents, default on).
 */
(function () {
  class _AgendaListEventMethods {
    _taskListEventsEnabled() {
      return this.plugin?.settings?.showTaskListEvents !== false;
    }

    _taskListEventDays(data, filter, todayStr) {
      if (!this._taskListEventsEnabled() || typeof CORE.agendaEventsForTaskList !== "function") return [];
      const now = window.moment ? window.moment() : null;
      const nowMin = now ? now.hour() * 60 + now.minute() : new Date().getHours() * 60 + new Date().getMinutes();
      return CORE.agendaEventsForTaskList(data?.eventsByDate || {}, { filter, todayStr, nowMin, horizonDays: 14 });
    }

    /** Event rows appended to an existing <ul> (Upcoming date groups). */
    _renderTaskListEventRows(ul, rows, opts = {}) {
      const tf = this.plugin?.settings?.timeFormat || "12h";
      const fmt = (min) => {
        if (min < 0) return "";
        const hh = String(Math.floor(min / 60) % 24).padStart(2, "0");
        const mm = String(min % 60).padStart(2, "0");
        return typeof CORE.formatTimeDisplay === "function" ? CORE.formatTimeDisplay(`${hh}:${mm}`, tf) : `${hh}:${mm}`;
      };
      for (const r of rows) {
        const li = ul.createEl("li", {
          cls: `at-focus-item at-list-event${r.isAllDay ? " is-all-day" : ""}${r.isPast ? " is-past" : ""}${r.isNow ? " is-now" : ""}${r.ev?.readOnly ? " is-subscribed" : ""}`,
          attr: { "data-list-event": r.title, tabindex: "0", role: "button" },
        });
        if (r.ev?.color) li.style.setProperty("--ev-color", r.ev.color);
        const time = li.createSpan({ cls: "at-le-time" });
        if (r.isAllDay) time.setText("All day");
        else {
          time.createSpan({ cls: "at-le-start", text: fmt(r.startMin) });
          if (r.endMin > r.startMin) time.createSpan({ cls: "at-le-end", text: fmt(r.endMin) });
        }
        li.createSpan({ cls: "at-le-bar", attr: { "aria-hidden": "true" } });
        const main = li.createSpan({ cls: "at-le-main" });
        main.createSpan({ cls: "at-le-title", text: r.title });
        const metaBits = [];
        if (r.isNow) metaBits.push("Now");
        else if (!r.isAllDay && r.endMin > r.startMin && typeof CORE.formatDuration === "function") metaBits.push(CORE.formatDuration(r.endMin - r.startMin));
        if (r.ev?.calendar && opts.showCalendar !== false) metaBits.push(r.ev.calendar);
        if (metaBits.length) main.createSpan({ cls: "at-le-meta", text: metaBits.join(" · ") });
        const open = (e) => {
          e.stopPropagation();
          if (typeof this.openCalendarEventModal === "function") this.openCalendarEventModal(r.ev);
        };
        li.addEventListener("click", open);
        li.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open(e);
          }
        });
      }
    }

    /** Tasks and events in one chronological <ul>: all-day first, events slot before the first later timed task. */
    _renderTasksWithEvents(ul, tasks, events, renderRow, opts = {}) {
      const toMin = (t) => {
        const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
        return m ? Number(m[1]) * 60 + Number(m[2]) : 9999;
      };
      const allDay = events.filter((r) => r.isAllDay);
      if (allDay.length) this._renderTaskListEventRows(ul, allDay, opts);
      const timed = events.filter((r) => !r.isAllDay);
      let ei = 0;
      tasks.forEach((t, ti) => {
        const tMin = toMin(t.startTime);
        const before = [];
        while (ei < timed.length && timed[ei].startMin <= tMin) before.push(timed[ei++]);
        if (before.length) this._renderTaskListEventRows(ul, before, opts);
        renderRow(ul, t, tasks, ti);
      });
      if (ei < timed.length) this._renderTaskListEventRows(ul, timed.slice(ei), opts);
    }

    /** Today: a quiet "Schedule" band above the task groups. */
    _renderTodayEventsBand(host, data, todayStr) {
      const days = this._taskListEventDays(data, "today", todayStr);
      const rows = days[0]?.events || [];
      if (!rows.length) return null;
      const upcoming = rows.filter((r) => !r.isPast);
      const band = host.createDiv({ cls: `at-list-events-band${upcoming.length === 0 ? " is-all-past" : ""}`, attr: { "data-list-events": "today" } });
      const head = band.createDiv({ cls: "at-list-events-head" });
      const ttl = head.createSpan({ cls: "at-list-events-title" });
      mountAtIcon(ttl, "calendar", { size: 11 });
      ttl.createSpan({ text: "Schedule" });
      head.createSpan({
        cls: "at-task-group-cnt",
        text: upcoming.length === rows.length ? String(rows.length) : `${upcoming.length} left`,
      });
      const ul = band.createEl("ul", { cls: "at-focus-list at-list-events-list" });
      this._renderTaskListEventRows(ul, rows, { showCalendar: false });
      return band;
    }

    /** Upcoming (not date-grouped): compact per-day band so events still show. */
    _renderUpcomingEventsBand(host, data, todayStr, maxDays = 5) {
      const days = this._taskListEventDays(data, "upcoming", todayStr).slice(0, maxDays);
      if (!days.length) return null;
      const df = this.plugin?.settings?.dateFormat || "MMM D";
      const band = host.createDiv({ cls: "at-list-events-band is-upcoming", attr: { "data-list-events": "upcoming" } });
      const head = band.createDiv({ cls: "at-list-events-head" });
      const ttl = head.createSpan({ cls: "at-list-events-title" });
      mountAtIcon(ttl, "calendar", { size: 11 });
      ttl.createSpan({ text: "On your calendar" });
      for (const d of days) {
        band.createDiv({
          cls: "at-list-events-day",
          text: CORE.formatDateDisplay(d.iso, df === "MMM D" ? "ddd, MMM D" : df, todayStr),
        });
        const ul = band.createEl("ul", { cls: "at-focus-list at-list-events-list" });
        this._renderTaskListEventRows(ul, d.events);
      }
      return band;
    }
  }

  for (const k of Object.getOwnPropertyNames(_AgendaListEventMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _AgendaListEventMethods.prototype[k];
  }
})();
