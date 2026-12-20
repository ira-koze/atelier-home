function atelierCallPreview(panel, meeting) {
  const doc = panel.ownerDocument, win = doc.defaultView;
  const dialog = panel.createEl("dialog", { cls: "at-call-check", attr: { "aria-label": "Camera and microphone check" } });
  const title = dialog.createEl("strong", { text: "Before your call" });
  const video = dialog.createEl("video");
  video.muted = true;
  video.playsInline = true;
  const status = dialog.createEl("p", { text: "Check your camera, lighting and mic locally. No recording." });
  const meter = dialog.createEl("meter", { attr: { min: "0", max: "1", "aria-label": "Mic level" } });
  const start = dialog.createEl("button", { text: "Enable camera and mic" });
  const close = dialog.createEl("button", { text: "Close" });
  let stream, audio, timer, disposed = false;
  const stop = () => {
    stream?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    if (audio) audio.close().catch(() => {});
    audio = null;
    win.clearInterval(timer);
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    stop();
    win.removeEventListener("pagehide", dispose);
    dialog.remove();
    panel._stopCheck = null;
  };
  panel._stopCheck = dispose;
  win.addEventListener("pagehide", dispose);
  dialog.onclose = dispose;
  close.onclick = dispose;
  if (meeting) dialog.createEl("button", { text: "Join " + meeting.provider }).onclick = () => { dispose(); atelierOpenInvite(meeting); };
  start.onclick = async () => {
    start.disabled = true;
    status.setText("Waiting for device access…");
    try {
      stream = await win.navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (disposed) return stop();
      video.srcObject = stream;
      await video.play();
      if (disposed) return;
      audio = new win.AudioContext();
      const analyser = audio.createAnalyser();
      audio.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const canvas = doc.createElement("canvas");
      canvas.width = canvas.height = 16;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      title.setText("Camera ready");
      start.hidden = true;
      timer = win.setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((s,x) => s + (x - 128) ** 2, 0) / samples.length);
        meter.value = Math.min(1, rms / 25);
        ctx.drawImage(video, 0, 0, 16, 16);
        const pixels = ctx.getImageData(0, 0, 16, 16).data;
        let sum = 0;
        for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] * .21 + pixels[i+1] * .72 + pixels[i+2] * .07;
        status.setText("Mic level · " + (sum < 60 * 256 ? "Low light" : sum > 215 * 256 ? "Very bright" : "Lighting looks good"));
      }, 150);
    } catch {
      stop();
      status.setText("Camera or mic unavailable. Check device permissions.");
      start.disabled = false;
    }
  };
  dialog.showModal();
}

function atelierCalendarStatus(plugin, toggle) {
  const el = plugin.addStatusBarItem();
  if (!el) return;
  el.classList.add("at-calendar-status");
  el.tabIndex = 0;
  el.setAttribute("role","button");
  el.title = "Mini Calendar · Right-click to customize";
  const defaults = ["Date", "Next event", "Countdown"];
  const tokens = () => plugin.settings.calendarStatusTokens || defaults;
  const refresh = () => {
    const now = window.moment();
    const view = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0]?.view;
    const data = view?.data;
    const mins = now.hour() * 60 + now.minute();
    const events = (data?.eventsByDate?.[now.format("YYYY-MM-DD")] || []).map(ev => ({
      ev, range: CORE.parseTimeRange(ev.startTime || ev.time, ev.endTime)
    })).filter(x => x.range && x.range.endMin > mins).sort((a,b) => a.range.startMin - b.range.startMin);
    const first = events[0], delta = first ? first.range.startMin - mins : 0;
    const fmt = plugin.settings.timeFormat === "24h" ? "HH:mm" : "h:mm A";
    const values = {
      Date: now.format("ddd, MMM D"), Time: now.format(fmt), Week: "W" + now.isoWeek(),
      "Next event": first ? (first.ev.cleanTitle || first.ev.title || "").slice(0,28) : "",
      Countdown: first ? delta <= 0 ? "Now" : delta + "m" : "",
      "Day %": Math.floor(mins / 14.4) + "%", "Year %": Math.floor((now.dayOfYear()-1) / (now.isLeapYear()?366:365) * 100) + "%",
      "Events left": data ? events.length + " left" : "",
      "Time left": Math.floor((1440-mins)/60) + "h " + (1440-mins)%60 + "m",
      "World clock": "Tokyo " + atelierZoneClock("Asia/Tokyo", fmt !== "HH:mm")
    };
    el.setText(tokens().map(t => values[t]).filter(Boolean).join(" · ") || "Calendar");
    return Object.keys(values);
  };
  plugin._refreshCalendarStatus = refresh;
  plugin.registerInterval(window.setInterval(refresh, 30000));
  plugin._bindPluginDomEvent(el, "click", () => toggle());
  plugin._bindPluginDomEvent(el, "keydown", e => { if (e.key === "Enter") toggle(); });
  plugin._bindPluginDomEvent(el, "contextmenu", e => {
    e.preventDefault();
    const menu = new obsidianMod.Menu();
    for (const token of refresh()) menu.addItem(item => item.setTitle(token).setChecked(tokens().includes(token)).onClick(async () => {
      plugin.settings.calendarStatusTokens = tokens().includes(token) ? tokens().filter(t => t !== token) : [...tokens(), token];
      refresh();
      await plugin.saveSettings();
    }));
    menu.showAtMouseEvent(e);
  });
  refresh();
}
