function atelierInviteLinks(ev) {
  if (!ev) return [];
  const found = new Map();
  const text = [ev.url, ev.conference, ev.location, ev.description, ev.note, ev.notes, ev.title, ev.meta].join(" ");
  for (const token of text.match(/https:\/\/[^\s<>"']+/gi) || []) {
    let url;
    try { url = new URL(token.replace(/[.,;!?)\]}]+$/, "")); } catch { continue; }
    if (url.username || url.password || url.port || url.protocol !== "https:") continue;
    const host = url.hostname;
    const path = url.pathname;
    let provider = "", id = "";
    if (/(^|\.)zoom\.(us|com)$/.test(host) && /^\/(j|my|s|wc)\//.test(path)) {
      provider = "Zoom";
      id = path.match(/\/(\d{8,12})(?:\/|$)/)?.[1] || "";
    } else if (host === "meet.google.com" && /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/i.test(path)) {
      provider = "Meet";
      id = path.split("/")[1];
    } else if (["teams.microsoft.com","teams.live.com","teams.cloud.microsoft"].includes(host) && /^\/(l\/meetup-join|meet)\//.test(path)) {
      provider = "Teams";
      id = path.match(/^\/meet\/(\d+)/)?.[1] || "";
    } else if (/(^|\.)webex\.com$/.test(host) && (/\/(meet|join|j)\//i.test(path) || url.searchParams.has("MTID"))) {
      provider = "Webex";
    }
    found.set(url.href, { url: url.href, host, provider, id });
  }
  return [...found.values()];
}

function atelierOpenInvite(link) {
  window.open(link.url, "_blank", "noopener,noreferrer");
}

async function atelierCalendarCopy(value) {
  try { await navigator.clipboard.writeText(value); new Notice("Copied"); }
  catch { new Notice("Clipboard unavailable"); }
}

function atelierQuickEvent(raw, base) {
  let text = raw.trim();
  if (/(\bevery\b|\brepeat|\bweekly\b|\bmonthly\b|\byesterday\b)/i.test(text)) return null;
  const calendar = text.match(/\s+\/([\w-]+)$/)?.[1] || "";
  if (calendar) text = text.slice(0, -calendar.length - 2).trim();
  const duration = text.match(/\s+for\s+(\d+)\s*(hours?|hrs?|h|minutes?|mins?|m)$/i);
  const length = duration ? Number(duration[1]) * (/^h/i.test(duration[2]) ? 60 : 1) : 60;
  if (duration) text = text.slice(0, duration.index).trim();
  const time = text.match(/\s+(?:at\s+)?(\d{1,2})(?::(\d\d))?\s*(am|pm)?$/i);
  if (!time || (!time[2] && !time[3]) || length <= 0) return null;
  let h = Number(time[1]), m = Number(time[2] || 0);
  if (m > 59 || h > 23 || (time[3] && (!h || h > 12))) return null;
  if (time[3]) h = h % 12 + (/pm/i.test(time[3]) ? 12 : 0);
  const start = h * 60 + m;
  if (start + length >= 1440) return null;
  text = text.slice(0, time.index).trim();
  const date = text.match(/\s+(today|tomorrow|\d{4}-\d\d-\d\d|(?:next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i);
  const day = date ? atelierCalendarDate(date[1]) : base;
  if (date) text = text.slice(0, date.index).trim();
  if (!day || !text) return null;
  return { title: text, date: day.format("YYYY-MM-DD"), startTime: CORE.minutesToTime(start),
    endTime: CORE.minutesToTime(start + length), calendar };
}

function atelierCalendarDate(raw) {
  const q = raw.toLowerCase().trim();
  const now = window.moment();
  if (q === "today") return now;
  if (q === "tomorrow") return now.add(1, "day");
  const index = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"].indexOf(q.replace(/^next /, ""));
  if (index >= 0) return now.add((index - now.day() + 7) % 7 || 7, "days");
  const date = window.moment(q, "YYYY-MM-DD", true);
  return date.isValid() ? date : null;
}

function atelierZoneClock(zone, hour12, date = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12,
    ...(!hour12 ? { hourCycle: "h23" } : {}) }).format(date);
}

function atelierCalendarCommands(panel, view, getDate, selectDate, refresh) {
  const box = panel.createDiv({ cls: "at-calendar-commands" });
  box.hidden = true;
  const input = box.createEl("input", { attr: { type: "search", placeholder: "Search, jump to a date, or create…", "aria-label": "Calendar commands" } });
  const list = box.createDiv();
  const zones = Intl.supportedValuesOf?.("timeZone") || ["Europe/London","Asia/Tokyo","America/New_York"];
  let index = 0, busy = false;
  const hide = () => { box.hidden = true; };
  const show = (value = "") => { box.hidden = false; input.value = value; search(); input.focus(); };
  const hour12 = () => view.plugin.settings.timeFormat !== "24h";
  function highlight() {
    [...list.children].forEach((el,i) => el.classList.toggle("is-selected", index === i));
    list.children[index]?.scrollIntoView({ block: "nearest" });
  }
  function search() {
    list.empty();
    index = 0;
    const q = input.value.trim().toLowerCase();
    const action = (label, run, hint = "") => {
      const b = list.createEl("button", { attr: { type: "button" } });
      b.createSpan({ text: label });
      if (hint) b.createEl("small", { text: hint });
      b.onclick = async () => {
        if (busy) return;
        busy = true;
        try { await run(); hide(); }
        catch { new Notice("Could not complete calendar action"); }
        finally { busy = false; }
      };
    };
    const day = q && atelierCalendarDate(q);
    if (q.length >= 3 && "camera and mic check".includes(q)) action("Camera and mic check", () => atelierCallPreview(panel));
    if (day) action("Go to " + day.format("ddd, MMM D"), () => selectDate(day));
    const taskText = input.value.trim().match(/^(?:task|remind me to)\s+(.+)$/i)?.[1];
    if (taskText) {
      const parsed = CORE.parseQuickTaskInput(taskText, window.moment().format("YYYY-MM-DD"));
      const date = parsed.due || getDate().format("YYYY-MM-DD");
      if (parsed.text && window.moment(date, "YYYY-MM-DD", true).isValid()) {
        action("Add task · " + parsed.text, async () => {
          await view.addScheduledTask({ text: taskText, date });
          selectDate(window.moment(date));
        }, [date, parsed.startTime].filter(Boolean).join(" · "));
      }
    }
    const draft = !taskText && atelierQuickEvent(input.value, getDate());
    if (!q) {
      for (const [label, example] of [["Create event","Lunch tomorrow 12pm"],["Add task","Task Send report 2pm"]]) {
        const b = list.createEl("button", { attr: { type: "button" } });
        b.createSpan({ text: label });
        b.createEl("small", { text: example });
        b.onclick = () => { show(example); input.select(); };
      }
      action("Camera and mic check", () => atelierCallPreview(panel));
    }
    if (draft) action("Create · " + draft.title, async () => {
      const result = await view.pushCalendarEventToNextcloud(draft);
      if (result?.ok || result?.local_saved) selectDate(window.moment(draft.date));
    }, [draft.date, draft.startTime + "–" + draft.endTime, draft.calendar].filter(Boolean).join(" · "));
    const iso = getDate().format("YYYY-MM-DD");
    const today = window.moment().format("YYYY-MM-DD");
    if (!q || "copy agenda".includes(q)) action("Copy agenda", () => {
      const lines = [...(view.data?.eventsByDate?.[iso] || []).map(e => [e.time, e.cleanTitle || e.title]),
        ...(view.data?.tasksByDate?.[iso] || []).map(t => [t.startTime, t.text])];
      return atelierCalendarCopy([iso, ...lines.map(([time,title]) => [time,title].filter(Boolean).join(" "))].join("\n"));
    }, iso);
    if (!q || /^(24|12|time format)/.test(q)) action("Use " + (hour12() ? "24" : "12") + "-hour time", async () => {
      view.plugin.settings.timeFormat = hour12() ? "24h" : "12h";
      await view.plugin.saveSettings();
      refresh();
    });
    if (!q || q.startsWith("time in ") || q === "world clock") {
      const city = q.replace(/^time in /, "");
      const matches = !q || q === "world clock" ? ["America/New_York","Europe/London","Asia/Tokyo"]
        : zones.filter(z => z.toLowerCase().replaceAll("_"," ").includes(city)).slice(0,8);
      for (const zone of matches) {
        const time = atelierZoneClock(zone, hour12());
        const label = zone.split("/").pop().replaceAll("_"," ");
        action(label, () => atelierCalendarCopy(label + " " + time), time);
      }
    }
    if (q) {
      const data = view.data || {};
      const dates = [...new Set([...Object.keys(data.eventsByDate || {}), ...Object.keys(data.tasksByDate || {})])];
      dates.sort((a,b) => (a < today) !== (b < today) ? (a < today ? 1 : -1) : a < today ? b.localeCompare(a) : a.localeCompare(b));
      for (const date of dates) {
        for (const item of [...(data.eventsByDate?.[date] || []), ...(data.tasksByDate?.[date] || [])]) {
          if (![item.title,item.text,item.location,item.description,item.calendar,item.note,item.people].join(" ").toLowerCase().includes(q)) continue;
          action(item.cleanTitle || item.title || item.text, () => selectDate(window.moment(date)), date + " · " + (item.time || item.startTime || "Anytime"));
          if (list.childElementCount >= 40) break;
        }
        if (list.childElementCount >= 40) break;
      }
    }
    if (!list.children.length) list.createSpan({ text: "No matches. Try Lunch tomorrow 12pm for 45m or Time in Tokyo." });
    highlight();
  }
  input.oninput = search;
  input.onkeydown = e => {
    e.stopPropagation();
    const n = list.querySelectorAll("button").length;
    if (!n) return;
    if (e.key === "Enter") list.children[index].click();
    if (["ArrowDown","ArrowUp"].includes(e.key)) {
      e.preventDefault();
      index = (index + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      highlight();
    }
  };
  return { show, hide, box };
}
