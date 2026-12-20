/* ==========================================================================
   THE ATELIER — Interactive Focus Timer Studio Modal
   (03i-timer-studio-modal.js)
   Apple / Linear inspired calm focus studio:
   - Large animated SVG countdown ring with precision tabular numerals
   - Mode tabs: Focus · Short Break · Long Break · Stopwatch
   - Duration presets (15m | 25m | 45m | 60m | 90m) synced with plugin engine
   - Task binding (<select> of open tasks) + 1-line Session Intention
   - Offline synthesized Web Audio ambient engine (Off | Soft Rain | Brown Noise | Studio Hum)
   - Live Today focused hours pill from plugin.settings.focusLog[YYYY-MM-DD]
   - Pure DOM / SVG NS construction · Dark Noir & Warm Parchment parity
   ========================================================================== */

(function initTimerStudioHelpers() {
  const TIMER_MODES = [
    { id: "focus", label: "Focus" },
    { id: "short-break", label: "Short Break" },
    { id: "long-break", label: "Long Break" },
    { id: "stopwatch", label: "Stopwatch" },
  ];

  const FOCUS_PRESETS = [15, 25, 45, 60, 90];
  const SHORT_BREAK_PRESETS = [5, 10];
  const LONG_BREAK_PRESETS = [15, 20, 30];

  const AMBIENT_MODES = [
    { id: "off", label: "Off", icon: "volume-x" },
    { id: "rain", label: "Rain", icon: "cloud-rain" },
    { id: "brown", label: "Brown", icon: "audio" },
    { id: "hum", label: "Hum", icon: "radio" },
  ];

  function getTimerTodayDateKey() {
    try {
      if (typeof window !== "undefined" && typeof window.moment === "function") {
        return window.moment().format("YYYY-MM-DD");
      }
    } catch (_) {}
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatTimerClock(totalSeconds, allowHours = false) {
    const clean = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    if (allowHours && clean >= 3600) {
      const h = Math.floor(clean / 3600);
      const m = String(Math.floor((clean % 3600) / 60)).padStart(2, "0");
      const s = String(clean % 60).padStart(2, "0");
      return `${h}:${m}:${s}`;
    }
    const m = String(Math.floor(clean / 60)).padStart(2, "0");
    const s = String(clean % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function formatTodayFocusedLabel(mins) {
    const clean = Math.max(0, Math.round(Number(mins) || 0));
    if (clean < 60) return `${clean}m today`;
    const hours = (clean / 60).toFixed(1).replace(/\.0$/, "");
    return `${hours}h today`;
  }

  function buildTaskKey(task) {
    if (!task || typeof task !== "object") return "";
    const path = String(task.path || task.file?.path || "").trim();
    const line = Number.isInteger(task.line) ? task.line : "";
    const text = String(task.text || task.title || "").trim();
    return `${path}::${line}::${text}`;
  }

  function truncateLabel(str, maxLen = 72) {
    const s = String(str || "").trim();
    if (s.length <= maxLen) return s;
    return `${s.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
  }

  function mountIconSafe(parent, name, opts = {}) {
    if (!parent) return null;
    if (typeof mountAtIcon === "function") {
      return mountAtIcon(parent, name, opts);
    }
    return null;
  }

  function setButtonContentSafe(btn, iconName, labelText, opts = {}) {
    if (!btn) return btn;
    if (typeof setAtButtonContent === "function") {
      return setAtButtonContent(btn, iconName, labelText, opts);
    }
    btn.textContent = String(labelText || "");
    return btn;
  }

  // Offline procedural Web Audio API ambient sound synthesizer (zero network / zero files)
  class AtelierAmbientSoundEngine {
    constructor() {
      this._ctx = null;
      this._masterGain = null;
      this._nodes = [];
      this._sources = [];
      this._mode = "off";
      this._volume = 0.4;
    }

    static isSupported() {
      try {
        return Boolean(
          typeof window !== "undefined" &&
            (typeof window.AudioContext === "function" || typeof window.webkitAudioContext === "function")
        );
      } catch (_) {
        return false;
      }
    }

    get mode() {
      return this._mode;
    }

    get volume() {
      return this._volume;
    }

    _getGainTarget(mode, volume) {
      const v = Math.max(0, Math.min(1, Number(volume) || 0));
      if (mode === "rain") return v * 0.28;
      if (mode === "brown") return v * 0.34;
      if (mode === "hum") return v * 0.22;
      return 0;
    }

    setVolume(vol) {
      this._volume = Math.max(0, Math.min(1, Number(vol) || 0));
      if (this._ctx && this._masterGain && this._mode !== "off") {
        try {
          const target = this._getGainTarget(this._mode, this._volume);
          this._masterGain.gain.setTargetAtTime(Math.max(0.0001, target), this._ctx.currentTime, 0.06);
        } catch (_) {}
      }
    }

    _createSeamlessNoiseBuffer(ctx, durationSec, kind) {
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.max(sampleRate, Math.floor(sampleRate * durationSec));
      const buffer = ctx.createBuffer(2, length, sampleRate);
      const fadeSamples = Math.min(2048, Math.floor(length * 0.08));

      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        if (kind === "brown") {
          let lastOut = 0;
          for (let i = 0; i < length; i++) {
            const white = Math.random() * 2 - 1;
            lastOut = (lastOut + 0.02 * white) / 1.02;
            data[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
          }
        } else {
          // Paul Kellet pink noise approximation for natural rain texture
          let b0 = 0;
          let b1 = 0;
          let b2 = 0;
          let b3 = 0;
          let b4 = 0;
          let b5 = 0;
          let b6 = 0;
          for (let i = 0; i < length; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
            b6 = white * 0.115926;
            data[i] = Math.max(-1, Math.min(1, pink * 0.11));
          }
        }

        // Crossfade loop seam so repetition is completely click-free
        for (let i = 0; i < fadeSamples; i++) {
          const t = i / fadeSamples;
          const tailIdx = length - fadeSamples + i;
          data[i] = data[i] * t + data[tailIdx] * (1 - t);
        }
      }
      return buffer;
    }

    _teardownNodes() {
      for (const src of this._sources) {
        try {
          src.stop();
        } catch (_) {}
      }
      for (const node of this._nodes) {
        try {
          node.disconnect();
        } catch (_) {}
      }
      this._sources = [];
      this._nodes = [];
      this._masterGain = null;
    }

    stop() {
      this._teardownNodes();
      const ctx = this._ctx;
      this._ctx = null;
      this._mode = "off";
      if (ctx && ctx.state !== "closed") {
        try {
          const p = ctx.close();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch (_) {}
      }
    }

    start(mode) {
      const cleanMode = ["off", "rain", "brown", "hum"].includes(mode) ? mode : "off";
      if (cleanMode === "off") {
        this.stop();
        return true;
      }
      if (!AtelierAmbientSoundEngine.isSupported()) {
        this._mode = "off";
        return false;
      }

      this.stop();

      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        this._ctx = ctx;
        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
          ctx.resume().catch(() => {});
        }

        const master = ctx.createGain();
        const targetGain = Math.max(0.0001, this._getGainTarget(cleanMode, this._volume));
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 0.18);
        master.connect(ctx.destination);
        this._masterGain = master;
        this._nodes.push(master);

        if (cleanMode === "rain") {
          const src = ctx.createBufferSource();
          src.buffer = this._createSeamlessNoiseBuffer(ctx, 3.2, "pink");
          src.loop = true;

          const highpass = ctx.createBiquadFilter();
          highpass.type = "highpass";
          highpass.frequency.setValueAtTime(240, ctx.currentTime);

          const lowpass = ctx.createBiquadFilter();
          lowpass.type = "lowpass";
          lowpass.frequency.setValueAtTime(2800, ctx.currentTime);
          lowpass.Q.setValueAtTime(0.6, ctx.currentTime);

          const modGain = ctx.createGain();
          modGain.gain.setValueAtTime(0.88, ctx.currentTime);

          const lfo = ctx.createOscillator();
          lfo.type = "sine";
          lfo.frequency.setValueAtTime(0.14, ctx.currentTime);
          const lfoDepth = ctx.createGain();
          lfoDepth.gain.setValueAtTime(0.12, ctx.currentTime);

          lfo.connect(lfoDepth);
          lfoDepth.connect(modGain.gain);
          src.connect(highpass);
          highpass.connect(lowpass);
          lowpass.connect(modGain);
          modGain.connect(master);

          src.start();
          lfo.start();
          this._sources.push(src, lfo);
          this._nodes.push(src, highpass, lowpass, modGain, lfo, lfoDepth);
        } else if (cleanMode === "brown") {
          const src = ctx.createBufferSource();
          src.buffer = this._createSeamlessNoiseBuffer(ctx, 4.0, "brown");
          src.loop = true;

          const lowpass = ctx.createBiquadFilter();
          lowpass.type = "lowpass";
          lowpass.frequency.setValueAtTime(360, ctx.currentTime);
          lowpass.Q.setValueAtTime(0.7, ctx.currentTime);

          src.connect(lowpass);
          lowpass.connect(master);
          src.start();
          this._sources.push(src);
          this._nodes.push(src, lowpass);
        } else if (cleanMode === "hum") {
          // Warm analog studio drone (fundamental + fifth + soft octave + subtle room bed)
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(290, ctx.currentTime);
          filter.Q.setValueAtTime(0.8, ctx.currentTime);
          filter.connect(master);
          this._nodes.push(filter);

          const partials = [
            { freq: 110, type: "sine", gain: 0.42 },
            { freq: 164.81, type: "sine", gain: 0.22 },
            { freq: 220.4, type: "triangle", gain: 0.1 },
          ];
          for (const part of partials) {
            const osc = ctx.createOscillator();
            osc.type = part.type;
            osc.frequency.setValueAtTime(part.freq, ctx.currentTime);
            const g = ctx.createGain();
            g.gain.setValueAtTime(part.gain, ctx.currentTime);
            osc.connect(g);
            g.connect(filter);
            osc.start();
            this._sources.push(osc);
            this._nodes.push(osc, g);
          }

          const lfo = ctx.createOscillator();
          lfo.type = "sine";
          lfo.frequency.setValueAtTime(0.08, ctx.currentTime);
          const lfoGain = ctx.createGain();
          lfoGain.gain.setValueAtTime(45, ctx.currentTime);
          lfo.connect(lfoGain);
          lfoGain.connect(filter.frequency);
          lfo.start();
          this._sources.push(lfo);
          this._nodes.push(lfo, lfoGain);

          const bed = ctx.createBufferSource();
          bed.buffer = this._createSeamlessNoiseBuffer(ctx, 3.5, "brown");
          bed.loop = true;
          const bedGain = ctx.createGain();
          bedGain.gain.setValueAtTime(0.14, ctx.currentTime);
          bed.connect(bedGain);
          bedGain.connect(filter);
          bed.start();
          this._sources.push(bed);
          this._nodes.push(bed, bedGain);
        }

        this._mode = cleanMode;
        return true;
      } catch (_) {
        this.stop();
        return false;
      }
    }
  }

  if (typeof CORE !== "undefined" && CORE && typeof CORE === "object") {
    Object.assign(CORE, {
      getTimerTodayDateKey,
      formatTimerClock,
      formatTodayFocusedLabel,
      AtelierAmbientSoundEngine,
      AT_TIMER_MODES: TIMER_MODES,
      AT_TIMER_FOCUS_PRESETS: FOCUS_PRESETS,
      AT_TIMER_AMBIENT_MODES: AMBIENT_MODES,
    });
  }
})();

class AtelierTimerStudioModal extends Modal {
  constructor(app, plugin, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.opts = opts && typeof opts === "object" ? opts : {};
    this.view = this.opts.view || this._resolveStudioView();

    this._mode = "focus"; // "focus" | "short-break" | "long-break" | "stopwatch"
    this._tasks = this._collectOpenTasks();
    this._selectedTaskKey = "";
    this._intention = String(plugin?._timerStudioIntention || "").trim();
    this._busyStart = false;

    // Local break & stopwatch state (Focus mode syncs directly with plugin engine)
    this._localTimers = {
      "short-break": {
        durationMin: 5,
        totalSeconds: 5 * 60,
        secondsLeft: 5 * 60,
        running: false,
        endsAt: 0,
      },
      "long-break": {
        durationMin: 15,
        totalSeconds: 15 * 60,
        secondsLeft: 15 * 60,
        running: false,
        endsAt: 0,
      },
      stopwatch: {
        running: false,
        accumulatedMs: 0,
        startedAtMs: 0,
      },
    };

    const AudioEngineCtor =
      typeof CORE !== "undefined" && CORE?.AtelierAmbientSoundEngine
        ? CORE.AtelierAmbientSoundEngine
        : null;
    this._ambient = AudioEngineCtor ? new AudioEngineCtor() : null;
    this._audioAvailable = Boolean(AudioEngineCtor && AudioEngineCtor.isSupported());

    this._pollInterval = null;
    this._els = null;
    this._lastRingOffset = null;
    this._lastPrimaryKey = "";

    this._onFocusBridgeEvent = () => {
      if (this.contentEl?.isConnected) this._syncUi();
    };

    this._onKeyDown = (e) => {
      if (!this.contentEl?.isConnected) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== " ") return;
      const tag = String(e.target?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || e.target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      this._handlePrimaryToggle();
    };
  }

  _resolveStudioView() {
    try {
      const viewType = typeof VIEW_TYPE_ATELIER !== "undefined" ? VIEW_TYPE_ATELIER : "atelier-home-view";
      return this.app?.workspace?.getLeavesOfType?.(viewType)?.[0]?.view || null;
    } catch (_) {
      return null;
    }
  }

  _getTodayKey() {
    if (typeof CORE !== "undefined" && typeof CORE.getTimerTodayDateKey === "function") {
      return CORE.getTimerTodayDateKey();
    }
    try {
      if (typeof window !== "undefined" && typeof window.moment === "function") {
        return window.moment().format("YYYY-MM-DD");
      }
    } catch (_) {}
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  _buildTaskKey(task) {
    if (!task || typeof task !== "object") return "";
    const path = String(task.path || task.file?.path || "").trim();
    const line = Number.isInteger(task.line) ? task.line : "";
    const text = String(task.text || task.title || "").trim();
    return `${path}::${line}::${text}`;
  }

  _collectOpenTasks() {
    const out = [];
    const seen = new Set();
    const pushTask = (t) => {
      if (!t || typeof t !== "object") return;
      if (t.completed || t.done || t.isEmail) return;
      const text = String(t.text || t.title || "").trim();
      if (!text) return;
      const key = this._buildTaskKey(t);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(Object.assign({}, t, { text, _tsKey: key }));
    };

    const provided = Array.isArray(this.opts.tasks) ? this.opts.tasks : [];
    for (const t of provided) pushTask(t);

    if (out.length === 0) {
      const todayKey = this._getTodayKey();
      const cached =
        this.view?._cachedData ||
        this._resolveStudioView()?._cachedData ||
        this.plugin?._cachedData ||
        null;
      if (cached) {
        const todayList = Array.isArray(cached.tasksByDate?.[todayKey]) ? cached.tasksByDate[todayKey] : [];
        for (const t of todayList) pushTask(t);
        const openList = Array.isArray(cached.openTasks) ? cached.openTasks : [];
        for (const t of openList) {
          if (t && t.isOverdueOrToday) pushTask(t);
        }
        for (const t of openList) {
          if (out.length >= 60) break;
          pushTask(t);
        }
      }
    }

    if (this.plugin?.focusTask) {
      pushTask(this.plugin.focusTask);
    }

    return out.slice(0, 60);
  }

  _findTaskByKey(key) {
    if (!key) return null;
    return this._tasks.find((t) => t._tsKey === key) || null;
  }

  _initSelectionFromPlugin() {
    const p = this.plugin;
    if (!p) return;
    if (p.focusTask) {
      const key = this._buildTaskKey(p.focusTask);
      const exact = this._tasks.find((t) => t._tsKey === key);
      if (exact) {
        this._selectedTaskKey = exact._tsKey;
        return;
      }
    }
    const lbl = String(p.focusLabel || "").trim();
    if (lbl) {
      const matchByText = this._tasks.find((t) => t.text === lbl);
      if (matchByText) {
        this._selectedTaskKey = matchByText._tsKey;
      } else if (!this._intention) {
        this._intention = lbl;
      }
    }
  }

  _getFocusMinutesSetting() {
    const p = this.plugin;
    const raw = Number(p?.focusTotalMinutes || p?.settings?.focusMinutes || 25);
    return Number.isFinite(raw) && raw >= 1 ? Math.round(raw) : 25;
  }

  _getFocusState() {
    const p = this.plugin || {};
    const totalMins = this._getFocusMinutesSetting();
    const totalSec = Math.max(60, Number(p.focusTotalSeconds) || totalMins * 60);
    let leftSec = Number.isFinite(Number(p.focusSecondsLeft)) ? Math.max(0, Math.round(Number(p.focusSecondsLeft))) : totalSec;
    if (p.focusRunning && Number(p.focusEndsAt) > 0) {
      leftSec = Math.max(0, Math.ceil((Number(p.focusEndsAt) - Date.now()) / 1000));
    }
    const running = Boolean(p.focusRunning);
    const paused = !running && leftSec > 0 && leftSec < totalSec;
    const status = running ? "Focusing" : paused ? "Paused" : "Ready";
    return {
      running,
      paused,
      status,
      totalSec,
      leftSec,
      progressFrac: totalSec > 0 ? Math.max(0, Math.min(1, leftSec / totalSec)) : 1,
      displayText: this._formatClock(leftSec, false),
      label: String(p.focusLabel || "").trim(),
      durationMin: Math.round(totalSec / 60),
    };
  }

  _getTodayFocusedMinutes() {
    const log = this.plugin?.settings?.focusLog;
    if (!log || typeof log !== "object" || Array.isArray(log)) return 0;
    const entry = log[this._getTodayKey()];
    const raw =
      typeof entry === "number"
        ? entry
        : entry && typeof entry === "object"
        ? Number(entry.min ?? entry.minutes ?? 0)
        : Number(entry);
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  }

  _formatClock(sec, allowHours = false) {
    if (typeof CORE !== "undefined" && typeof CORE.formatTimerClock === "function") {
      return CORE.formatTimerClock(sec, allowHours);
    }
    const clean = Math.max(0, Math.floor(Number(sec) || 0));
    if (allowHours && clean >= 3600) {
      const h = Math.floor(clean / 3600);
      const m = String(Math.floor((clean % 3600) / 60)).padStart(2, "0");
      const s = String(clean % 60).padStart(2, "0");
      return `${h}:${m}:${s}`;
    }
    return `${String(Math.floor(clean / 60)).padStart(2, "0")}:${String(clean % 60).padStart(2, "0")}`;
  }

  _mountIcon(parent, name, opts = {}) {
    if (!parent) return null;
    if (typeof mountAtIcon === "function") return mountAtIcon(parent, name, opts);
    return null;
  }

  _setBtn(btn, iconName, text, opts = {}) {
    if (!btn) return btn;
    if (typeof setAtButtonContent === "function") {
      return setAtButtonContent(btn, iconName, text, opts);
    }
    btn.textContent = String(text || "");
    return btn;
  }

  _applyPaletteToModal() {
    try {
      const preset =
        typeof this.plugin?.getActivePaletteTokens === "function"
          ? this.plugin.getActivePaletteTokens()
          : typeof ACCENT_PRESETS !== "undefined" && this.plugin?.settings?.accentPreset
          ? ACCENT_PRESETS[this.plugin.settings.accentPreset] || ACCENT_PRESETS.copper
          : null;
      if (preset && this.modalEl) {
        if (preset.accent) this.modalEl.style.setProperty("--at-accent", preset.accent);
        if (preset.soft) this.modalEl.style.setProperty("--at-accent-soft", preset.soft);
      }
    } catch (_) {}
  }

  onOpen() {
    const { modalEl } = this;
    modalEl.addClass("atelier-modal", "at-timer-studio-modal");
    document.body?.classList?.add("at-timer-modal-open");
    this._applyPaletteToModal();
    this._initSelectionFromPlugin();
    this._buildDom();
    this._syncUi();

    if (typeof window !== "undefined") {
      window.addEventListener("atelier:focus-state", this._onFocusBridgeEvent);
      window.addEventListener("keydown", this._onKeyDown, true);
      if (this._pollInterval) clearInterval(this._pollInterval);
      this._pollInterval = window.setInterval(() => this._onTick(), 250);
    }
  }

  onClose() {
    document.body?.classList?.remove("at-timer-modal-open");
    if (this._pollInterval) {
      clearInterval(this._pollInterval);
      this._pollInterval = null;
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("atelier:focus-state", this._onFocusBridgeEvent);
      window.removeEventListener("keydown", this._onKeyDown, true);
    }
    if (this._ambient) {
      this._ambient.stop();
    }
    this._pauseAllLocalTimers();
    this._els = null;
    if (this.contentEl) this.contentEl.empty();
  }

  _pauseAllLocalTimers() {
    for (const key of ["short-break", "long-break"]) {
      const st = this._localTimers[key];
      if (st.running) {
        st.secondsLeft = Math.max(0, Math.ceil((st.endsAt - Date.now()) / 1000));
        st.running = false;
        st.endsAt = 0;
      }
    }
    const sw = this._localTimers.stopwatch;
    if (sw.running) {
      sw.accumulatedMs += Math.max(0, Date.now() - sw.startedAtMs);
      sw.running = false;
      sw.startedAtMs = 0;
    }
  }

  _onTick() {
    if (!this.contentEl?.isConnected) return;

    // Advance active local break countdown if running
    for (const key of ["short-break", "long-break"]) {
      const st = this._localTimers[key];
      if (!st.running) continue;
      const rem = Math.max(0, Math.ceil((st.endsAt - Date.now()) / 1000));
      st.secondsLeft = rem;
      if (rem <= 0) {
        st.running = false;
        st.endsAt = 0;
        st.secondsLeft = st.totalSeconds;
        try {
          if (typeof this.plugin?.playFocusChime === "function") {
            this.plugin.playFocusChime();
          }
          if (typeof Notice !== "undefined") {
            const label = key === "short-break" ? "Short break" : "Long break";
            new Notice(`${label} complete — ready to focus`);
          }
        } catch (_) {}
      }
    }

    this._syncUi();
  }

  _buildDom() {
    const { contentEl } = this;
    contentEl.empty();

    const SVG_NS = typeof AT_SVG_NS === "string" ? AT_SVG_NS : "http://www.w3.org/2000/svg";
    const shell = contentEl.createDiv({
      cls: "at-ts-shell",
      attr: { "data-timer-mode": this._mode },
    });

    // 1. Top Header Bar
    const topBar = shell.createDiv({ cls: "at-ts-topbar" });
    const brand = topBar.createDiv({ cls: "at-ts-brand" });
    const brandIco = brand.createSpan({ cls: "at-ts-brand-ico" });
    this._mountIcon(brandIco, "timer", { size: 15, accent: true });
    brand.createSpan({ cls: "at-ts-brand-title", text: "Focus" });

    const topMeta = topBar.createDiv({ cls: "at-ts-top-meta" });
    const todayPill = topMeta.createDiv({
      cls: "at-ts-today-pill",
      attr: { "data-role": "today-pill" },
    });
    this._mountIcon(todayPill, "clock", { size: 12, accent: true });
    const todayPillText = todayPill.createSpan({
      cls: "at-ts-today-pill-text",
      text: "0m today",
    });

    const zenBtn = topMeta.createEl("button", {
      cls: "at-ts-zen-btn",
      attr: { type: "button", title: "Open fullscreen Zen focus stage", "data-action": "open-zen" },
    });
    this._setBtn(zenBtn, "expand", "Zen", { size: 11.5 });
    zenBtn.addEventListener("click", () => {
      this.close();
      if (typeof this.plugin?.openFocusOverlay === "function") {
        this.plugin.openFocusOverlay();
      }
    });

    // 2. Mode Tabs Segmented Control
    const modeBar = shell.createDiv({
      cls: "at-ts-mode-bar",
      attr: { role: "tablist", "aria-label": "Timer mode" },
    });
    const modeButtons = {};
    const modes = [
      { id: "focus", label: "Focus" },
      { id: "short-break", label: "Short Break" },
      { id: "long-break", label: "Long Break" },
      { id: "stopwatch", label: "Stopwatch" },
    ];
    for (const m of modes) {
      const btn = modeBar.createEl("button", {
        cls: `at-ts-mode-tab${this._mode === m.id ? " is-active" : ""}`,
        text: m.label,
        attr: {
          type: "button",
          role: "tab",
          "data-timer-mode": m.id,
          "aria-selected": this._mode === m.id ? "true" : "false",
        },
      });
      btn.addEventListener("click", () => this._switchMode(m.id));
      modeButtons[m.id] = btn;
    }

    // 3. Centerpiece Countdown Ring Stage
    const stage = shell.createDiv({ cls: "at-ts-stage" });

    const ringWrap = stage.createDiv({ cls: "at-ts-ring-wrap" });
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("xmlns", SVG_NS);
    svg.setAttribute("viewBox", "0 0 240 240");
    svg.setAttribute("class", "at-ts-ring-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Focus timer progress ring");

    const defs = document.createElementNS(SVG_NS, "defs");
    const gradId = `at-ts-ring-grad-${Date.now().toString(36)}`;
    const grad = document.createElementNS(SVG_NS, "linearGradient");
    grad.setAttribute("id", gradId);
    grad.setAttribute("x1", "0%");
    grad.setAttribute("y1", "0%");
    grad.setAttribute("x2", "100%");
    grad.setAttribute("y2", "100%");
    const stopA = document.createElementNS(SVG_NS, "stop");
    stopA.setAttribute("offset", "0%");
    stopA.setAttribute("class", "at-ts-ring-stop-a");
    const stopB = document.createElementNS(SVG_NS, "stop");
    stopB.setAttribute("offset", "100%");
    stopB.setAttribute("class", "at-ts-ring-stop-b");
    grad.appendChild(stopA);
    grad.appendChild(stopB);
    defs.appendChild(grad);
    svg.appendChild(defs);

    // Subtle 12-hour perimeter dial marks (clean editorial timepiece)
    const tickGroup = document.createElementNS(SVG_NS, "g");
    tickGroup.setAttribute("class", "at-ts-ring-ticks");
    for (let i = 0; i < 12; i++) {
      const angle = ((i * 30 - 90) * Math.PI) / 180;
      const rOuter = 114;
      const rInner = i % 3 === 0 ? 108.5 : 111;
      const tick = document.createElementNS(SVG_NS, "line");
      tick.setAttribute("x1", (120 + Math.cos(angle) * rInner).toFixed(2));
      tick.setAttribute("y1", (120 + Math.sin(angle) * rInner).toFixed(2));
      tick.setAttribute("x2", (120 + Math.cos(angle) * rOuter).toFixed(2));
      tick.setAttribute("y2", (120 + Math.sin(angle) * rOuter).toFixed(2));
      tick.setAttribute("class", i % 3 === 0 ? "at-ts-tick is-major" : "at-ts-tick");
      tickGroup.appendChild(tick);
    }
    svg.appendChild(tickGroup);

    const ringRadius = 97;
    const ringCirc = 2 * Math.PI * ringRadius;

    const trackCircle = document.createElementNS(SVG_NS, "circle");
    trackCircle.setAttribute("cx", "120");
    trackCircle.setAttribute("cy", "120");
    trackCircle.setAttribute("r", String(ringRadius));
    trackCircle.setAttribute("class", "at-ts-ring-track");
    svg.appendChild(trackCircle);

    const progressCircle = document.createElementNS(SVG_NS, "circle");
    progressCircle.setAttribute("cx", "120");
    progressCircle.setAttribute("cy", "120");
    progressCircle.setAttribute("r", String(ringRadius));
    progressCircle.setAttribute("class", "at-ts-ring-progress");
    progressCircle.setAttribute("stroke", `url(#${gradId})`);
    progressCircle.setAttribute("stroke-dasharray", ringCirc.toFixed(2));
    progressCircle.setAttribute("stroke-dashoffset", "0");
    progressCircle.setAttribute("transform", "rotate(-90 120 120)");
    svg.appendChild(progressCircle);

    ringWrap.appendChild(svg);

    const ringCenter = ringWrap.createDiv({ cls: "at-ts-ring-center" });
    const statusPill = ringCenter.createDiv({
      cls: "at-ts-status-badge",
      attr: { "data-role": "status-badge" },
    });
    statusPill.createSpan({ cls: "at-ts-status-dot" });
    const statusText = statusPill.createSpan({
      cls: "at-ts-status-label",
      text: "Ready",
      attr: { "data-role": "status-label" },
    });

    const digitsEl = ringCenter.createDiv({
      cls: "at-ts-digits",
      text: "25:00",
      attr: { "data-role": "time-display", "aria-live": "off" },
    });

    const ringSub = ringCenter.createDiv({
      cls: "at-ts-ring-sub",
      text: "",
      attr: { "data-role": "ring-sub" },
    });

    // Duration Presets Bar
    const presetsWrap = stage.createDiv({
      cls: "at-ts-presets-row",
      attr: { role: "group", "aria-label": "Duration presets", "data-role": "presets-row" },
    });

    // Primary Transport Controls
    const controlsRow = stage.createDiv({ cls: "at-ts-controls" });

    const primaryBtn = controlsRow.createEl("button", {
      cls: "at-ts-btn-primary",
      attr: { type: "button", "data-action": "toggle-timer" },
    });
    primaryBtn.addEventListener("click", () => this._handlePrimaryToggle());

    const stopBtn = controlsRow.createEl("button", {
      cls: "at-ts-btn-stop",
      attr: { type: "button", title: "Stop and reset timer", "data-action": "stop-timer" },
    });
    this._setBtn(stopBtn, "stop", "Stop", { size: 12.5 });
    stopBtn.addEventListener("click", () => this._handleStopReset());

    const extendBtn = controlsRow.createEl("button", {
      cls: "at-ts-btn-extend",
      text: "+5m",
      attr: { type: "button", title: "Add 5 minutes", "data-action": "extend-5m" },
    });
    extendBtn.addEventListener("click", () => this._handleExtend(5));

    // 4. Session Context (Task selector + 1-line note)
    const contextCard = shell.createDiv({ cls: "at-ts-card at-ts-context-card" });

    const selectWrap = contextCard.createDiv({ cls: "at-ts-select-wrap" });
    const taskSelect = selectWrap.createEl("select", {
      cls: "at-ts-select",
      attr: { "aria-label": "Bind focus session to a task", "data-field": "task-select" },
    });
    const selectChev = selectWrap.createSpan({
      cls: "at-ts-select-chevron",
      attr: { "aria-hidden": "true" },
    });
    this._mountIcon(selectChev, "chevron-down", { size: 13 });
    taskSelect.createEl("option", { value: "", text: "No task selected" });
    for (const t of this._tasks) {
      const suffix = t.isOverdueOrToday ? " · Today" : "";
      const cleanText = t.text.length > 68 ? `${t.text.slice(0, 67).trimEnd()}…` : t.text;
      taskSelect.createEl("option", {
        value: t._tsKey,
        text: `${cleanText}${suffix}`,
      });
    }
    taskSelect.value = this._selectedTaskKey;
    taskSelect.addEventListener("change", () => {
      this._selectedTaskKey = taskSelect.value;
      const bound = this._findTaskByKey(this._selectedTaskKey);
      if (this._mode === "focus" && this.plugin?.focusRunning) {
        this.plugin.focusTask = bound || null;
        this.plugin.focusView = this.view || this.plugin.focusView || null;
        this.plugin.focusLabel = bound ? bound.text : this._intention || "";
        if (typeof this.plugin.updateTimerDom === "function") {
          this.plugin.updateTimerDom();
        }
      }
      this._syncUi();
    });

    const intentInput = contextCard.createEl("input", {
      cls: "at-ts-input",
      type: "text",
      placeholder: "Focus note (optional)",
      attr: {
        maxlength: "140",
        "aria-label": "Focus note",
        "data-field": "session-intention",
      },
    });
    intentInput.value = this._intention;
    intentInput.addEventListener("input", () => {
      this._intention = intentInput.value.trim();
      if (this.plugin) this.plugin._timerStudioIntention = this._intention;
      if (this._mode === "focus" && this.plugin?.focusRunning && !this._selectedTaskKey) {
        this.plugin.focusLabel = this._intention;
        if (typeof this.plugin.updateTimerDom === "function") {
          this.plugin.updateTimerDom();
        }
      }
      this._syncUi();
    });
    intentInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        intentInput.blur();
      }
    });

    // 5. Compact Ambient Sound Row
    const ambientCard = shell.createDiv({ cls: "at-ts-card at-ts-ambient-card" });
    const ambHead = ambientCard.createDiv({ cls: "at-ts-ambient-head" });
    const ambTitleGrp = ambHead.createDiv({ cls: "at-ts-field-title-grp" });
    this._mountIcon(ambTitleGrp, "headphones", { size: 12.5, accent: true });
    ambTitleGrp.createSpan({ cls: "at-ts-field-label", text: "Sound" });
    const ambStatusEl = ambTitleGrp.createSpan({
      cls: "at-ts-ambient-status",
      text: this._audioAvailable ? "" : "Unavailable",
    });

    const volWrap = ambHead.createDiv({ cls: "at-ts-vol-wrap" });
    this._mountIcon(volWrap, "volume-2", { size: 12, cls: "at-ts-vol-ico" });
    const volSlider = volWrap.createEl("input", {
      cls: "at-ts-vol-slider",
      type: "range",
      attr: {
        min: "0",
        max: "100",
        step: "1",
        value: String(Math.round((this._ambient?.volume ?? 0.4) * 100)),
        "aria-label": "Ambient sound volume",
        "data-field": "ambient-volume",
      },
    });
    volSlider.disabled = !this._audioAvailable;
    volSlider.addEventListener("input", () => {
      const v = Math.max(0, Math.min(100, Number(volSlider.value) || 0)) / 100;
      if (this._ambient) this._ambient.setVolume(v);
    });

    const ambGrid = ambientCard.createDiv({
      cls: "at-ts-ambient-grid",
      attr: { role: "radiogroup", "aria-label": "Ambient sound" },
    });
    const ambientButtons = {};
    const ambList = [
      { id: "off", label: "Off", icon: "volume-x" },
      { id: "rain", label: "Rain", icon: "cloud-rain" },
      { id: "brown", label: "Brown", icon: "audio" },
      { id: "hum", label: "Hum", icon: "radio" },
    ];
    for (const item of ambList) {
      const btn = ambGrid.createEl("button", {
        cls: `at-ts-ambient-pill${item.id === "off" ? " is-active" : ""}`,
        attr: {
          type: "button",
          role: "radio",
          "data-ambient-mode": item.id,
          "aria-checked": item.id === "off" ? "true" : "false",
        },
      });
      this._setBtn(btn, item.icon, item.label, { size: 12, accent: item.id !== "off" });
      if (!this._audioAvailable && item.id !== "off") {
        btn.disabled = true;
      }
      btn.addEventListener("click", () => this._handleAmbientSelect(item.id));
      ambientButtons[item.id] = btn;
    }

    this._els = {
      shell,
      stage,
      todayPill,
      todayPillText,
      modeButtons,
      progressCircle,
      ringCirc,
      statusPill,
      statusText,
      digitsEl,
      ringSub,
      presetsWrap,
      primaryBtn,
      stopBtn,
      extendBtn,
      taskSelect,
      intentInput,
      ambStatusEl,
      volWrap,
      volSlider,
      ambientButtons,
    };

    this._renderPresets();
  }

  _renderPresets() {
    if (!this._els?.presetsWrap) return;
    const host = this._els.presetsWrap;
    host.empty();

    if (this._mode === "stopwatch") return;

    const presets =
      this._mode === "focus"
        ? [15, 25, 45, 60, 90]
        : this._mode === "short-break"
        ? [5, 10]
        : [15, 20, 30];

    for (const mins of presets) {
      const btn = host.createEl("button", {
        cls: "at-ts-preset-pill",
        text: `${mins}m`,
        attr: {
          type: "button",
          "data-preset-mins": String(mins),
          "aria-pressed": "false",
        },
      });
      btn.addEventListener("click", () => this._handlePresetClick(mins));
    }
  }

  _switchMode(nextMode) {
    if (!["focus", "short-break", "long-break", "stopwatch"].includes(nextMode)) return;
    if (this._mode === nextMode) return;
    // Pause any running local timer before leaving its tab so two local timers never compete
    if (this._mode !== "focus") {
      this._pauseAllLocalTimers();
    }
    this._mode = nextMode;
    this._lastRingOffset = null;
    this._lastPrimaryKey = "";
    this._renderPresets();
    this._syncUi();
  }

  _handlePresetClick(mins) {
    const clean = Math.max(1, Math.min(180, Math.round(Number(mins) || 25)));
    if (this._mode === "focus") {
      if (typeof this.plugin?.setFocusDuration === "function") {
        this.plugin.setFocusDuration(clean);
      } else if (this.plugin) {
        this.plugin.focusTotalMinutes = clean;
        this.plugin.focusTotalSeconds = clean * 60;
        this.plugin.focusSecondsLeft = clean * 60;
        if (this.plugin.settings) this.plugin.settings.focusMinutes = clean;
      }
    } else if (this._mode === "short-break" || this._mode === "long-break") {
      const st = this._localTimers[this._mode];
      st.durationMin = clean;
      st.totalSeconds = clean * 60;
      st.secondsLeft = clean * 60;
      if (st.running) {
        st.endsAt = Date.now() + st.secondsLeft * 1000;
      }
    }
    this._syncUi();
  }

  async _handlePrimaryToggle() {
    if (this._mode === "focus") {
      if (this._busyStart) return;
      const p = this.plugin;
      if (!p) return;

      // Pause when currently running
      if (p.focusRunning) {
        if (typeof p.toggleFocusTimer === "function") {
          p.toggleFocusTimer();
        }
        this._syncUi();
        return;
      }

      const boundTask = this._findTaskByKey(this._selectedTaskKey);
      const st = this._getFocusState();
      const sameBoundTask = Boolean(
        boundTask &&
          p.focusTask &&
          this._buildTaskKey(p.focusTask) === boundTask._tsKey
      );

      // Resume paused session cleanly unless user bound a new task
      if (st.paused && (!boundTask || sameBoundTask)) {
        if (!boundTask && this._intention && !p.focusLabel) {
          p.focusLabel = this._intention;
        }
        if (typeof p.toggleFocusTimer === "function") {
          p.toggleFocusTimer();
        }
        this._syncUi();
        return;
      }

      // Start fresh on bound task via existing plugin.startFocusOnTask engine
      if (boundTask && typeof p.startFocusOnTask === "function") {
        this._busyStart = true;
        try {
          const mins = this._getFocusMinutesSetting();
          const originView = this.view || this._resolveStudioView();
          const wasOverlayOpen = Boolean(
            p._focusOverlay && p._focusOverlay.overlayEl && p._focusOverlay.overlayEl.isConnected
          );
          await p.startFocusOnTask(boundTask.text, boundTask, originView, {
            durationMinutes: mins,
          });
          // Keep Timer Studio Modal front and center instead of covering it with Zen overlay
          if (
            !wasOverlayOpen &&
            p._focusOverlay &&
            p._focusOverlay.overlayEl &&
            p._focusOverlay.overlayEl.isConnected
          ) {
            p._focusOverlay.close();
          }
        } finally {
          this._busyStart = false;
        }
        this._syncUi();
        return;
      }

      // Unbound focus session -> set optional intention label and toggle focus timer
      if (this._intention) {
        p.focusLabel = this._intention;
      }
      if (typeof p.toggleFocusTimer === "function") {
        p.toggleFocusTimer();
      }
      this._syncUi();
      return;
    }

    if (this._mode === "short-break" || this._mode === "long-break") {
      const st = this._localTimers[this._mode];
      if (st.running) {
        st.secondsLeft = Math.max(0, Math.ceil((st.endsAt - Date.now()) / 1000));
        st.running = false;
        st.endsAt = 0;
      } else {
        if (st.secondsLeft <= 0) st.secondsLeft = st.totalSeconds;
        st.running = true;
        st.endsAt = Date.now() + st.secondsLeft * 1000;
      }
      this._syncUi();
      return;
    }

    if (this._mode === "stopwatch") {
      const sw = this._localTimers.stopwatch;
      if (sw.running) {
        sw.accumulatedMs += Math.max(0, Date.now() - sw.startedAtMs);
        sw.running = false;
        sw.startedAtMs = 0;
      } else {
        sw.running = true;
        sw.startedAtMs = Date.now();
      }
      this._syncUi();
    }
  }

  _handleStopReset() {
    if (this._ambient) {
      this._ambient.stop();
    }

    if (this._mode === "focus") {
      if (typeof this.plugin?.resetFocusTimer === "function") {
        this.plugin.resetFocusTimer();
      }
    } else if (this._mode === "short-break" || this._mode === "long-break") {
      const st = this._localTimers[this._mode];
      st.running = false;
      st.endsAt = 0;
      st.secondsLeft = st.totalSeconds;
    } else if (this._mode === "stopwatch") {
      const sw = this._localTimers.stopwatch;
      sw.running = false;
      sw.accumulatedMs = 0;
      sw.startedAtMs = 0;
    }

    this._syncUi();
  }

  _handleExtend(deltaMins = 5) {
    if (this._mode === "focus") {
      if (typeof this.plugin?.extendFocusMinutes === "function") {
        this.plugin.extendFocusMinutes(deltaMins);
      }
    } else if (this._mode === "short-break" || this._mode === "long-break") {
      const st = this._localTimers[this._mode];
      const addSec = Math.max(60, Math.round(deltaMins) * 60);
      st.totalSeconds += addSec;
      st.secondsLeft += addSec;
      st.durationMin = Math.round(st.totalSeconds / 60);
      if (st.running) st.endsAt = Date.now() + st.secondsLeft * 1000;
    }
    this._syncUi();
  }

  _handleAmbientSelect(soundMode) {
    if (!this._ambient) return;
    if (soundMode === "off") {
      this._ambient.stop();
      this._syncUi();
      return;
    }
    if (!this._audioAvailable) return;
    const ok = this._ambient.start(soundMode);
    if (!ok) {
      this._audioAvailable = false;
    }
    this._syncUi();
  }

  _syncUi() {
    const els = this._els;
    if (!els || !this.contentEl?.isConnected) return;

    // 1. Today focused pill
    const todayMins = this._getTodayFocusedMinutes();
    const todayText =
      typeof CORE !== "undefined" && typeof CORE.formatTodayFocusedLabel === "function"
        ? CORE.formatTodayFocusedLabel(todayMins)
        : todayMins >= 60
        ? `${(todayMins / 60).toFixed(1)}h today`
        : `${todayMins}m today`;
    if (els.todayPillText.textContent !== todayText) {
      els.todayPillText.textContent = todayText;
    }
    els.todayPill.setAttribute(
      "title",
      todayMins > 0 ? `${todayMins} minutes focused today` : "No completed focus sessions today"
    );

    // 2. Mode tabs + shell data-timer-mode
    els.shell.setAttribute("data-timer-mode", this._mode);
    for (const [id, btn] of Object.entries(els.modeButtons)) {
      const active = id === this._mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    }

    // 3. Active mode timer readout, status, ring progress, subtitle
    let running = false;
    let paused = false;
    let statusLabel = "Ready";
    let displayText = "25:00";
    let progressFrac = 1;
    let ringSubText = "";
    let activePresetMins = 0;

    if (this._mode === "focus") {
      const st = this._getFocusState();
      running = st.running;
      paused = st.paused;
      statusLabel = st.status;
      displayText = st.displayText;
      progressFrac = st.progressFrac;
      activePresetMins = st.durationMin;

      const boundTask = this._findTaskByKey(this._selectedTaskKey);
      ringSubText = boundTask ? boundTask.text : this._intention || st.label || "";
    } else if (this._mode === "short-break" || this._mode === "long-break") {
      const st = this._localTimers[this._mode];
      const leftSec = st.running
        ? Math.max(0, Math.ceil((st.endsAt - Date.now()) / 1000))
        : st.secondsLeft;
      running = st.running;
      paused = !running && leftSec > 0 && leftSec < st.totalSeconds;
      statusLabel = running ? "Break" : paused ? "Paused" : "Ready";
      displayText = this._formatClock(leftSec, false);
      progressFrac = st.totalSeconds > 0 ? Math.max(0, Math.min(1, leftSec / st.totalSeconds)) : 1;
      activePresetMins = st.durationMin;
    } else if (this._mode === "stopwatch") {
      const sw = this._localTimers.stopwatch;
      const elapsedMs = sw.accumulatedMs + (sw.running ? Math.max(0, Date.now() - sw.startedAtMs) : 0);
      const elapsedSec = Math.floor(elapsedMs / 1000);
      running = sw.running;
      paused = !running && elapsedMs > 0;
      statusLabel = running ? "Running" : paused ? "Paused" : "Ready";
      displayText = this._formatClock(elapsedSec, true);
      progressFrac = elapsedMs === 0 ? 0 : (elapsedMs % 60000) / 60000 || 1;
      const boundTask = this._findTaskByKey(this._selectedTaskKey);
      ringSubText = boundTask ? boundTask.text : this._intention || "";
    }

    els.shell.classList.toggle("is-running", running);
    els.shell.classList.toggle("is-paused", paused);
    els.statusPill.classList.toggle("is-running", running);
    els.statusPill.classList.toggle("is-paused", paused);
    els.statusPill.classList.toggle("is-break", this._mode === "short-break" || this._mode === "long-break");

    if (els.statusText.textContent !== statusLabel) {
      els.statusText.textContent = statusLabel;
    }
    if (els.digitsEl.textContent !== displayText) {
      els.digitsEl.textContent = displayText;
    }
    if (els.ringSub.textContent !== ringSubText) {
      els.ringSub.textContent = ringSubText;
      els.ringSub.setAttribute("title", ringSubText);
    }

    // Smooth SVG ring stroke-dashoffset (avoid reverse whip on 60s stopwatch wrap)
    const nextOffset = els.ringCirc * (1 - Math.max(0, Math.min(1, progressFrac)));
    const isStopwatchWrap =
      this._mode === "stopwatch" &&
      this._lastRingOffset !== null &&
      nextOffset - this._lastRingOffset > els.ringCirc * 0.5;
    els.progressCircle.classList.toggle("is-instant", isStopwatchWrap);
    els.progressCircle.setAttribute("stroke-dashoffset", nextOffset.toFixed(2));
    this._lastRingOffset = nextOffset;

    // 4. Presets active state
    const presetBtns = els.presetsWrap.querySelectorAll("button.at-ts-preset-pill");
    presetBtns.forEach((btn) => {
      const m = Number(btn.getAttribute("data-preset-mins"));
      const isActive = m === activePresetMins;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });

    // 5. Primary / Stop / +5m buttons
    const primaryIcon = running ? "pause" : "play";
    const primaryLabel = running ? "Pause" : paused ? "Resume" : "Start";
    const primaryKey = `${primaryIcon}:${primaryLabel}`;
    if (this._lastPrimaryKey !== primaryKey) {
      this._setBtn(els.primaryBtn, primaryIcon, primaryLabel, { size: 13.5 });
      this._lastPrimaryKey = primaryKey;
    }
    els.primaryBtn.classList.toggle("is-running", running);
    els.primaryBtn.setAttribute("aria-pressed", running ? "true" : "false");

    const canStop =
      this._mode === "focus"
        ? running || paused || Boolean(this.plugin?.focusLabel) || (this._ambient && this._ambient.mode !== "off")
        : running || paused || (this._ambient && this._ambient.mode !== "off");
    els.stopBtn.disabled = !canStop;

    const showExtend = this._mode !== "stopwatch";
    els.extendBtn.classList.toggle("is-hidden", !showExtend);

    // 6. Ambient Sound controls
    const activeAmb = this._ambient ? this._ambient.mode : "off";
    const ambStatusTxt = this._audioAvailable ? "" : "Unavailable";
    if (els.ambStatusEl.textContent !== ambStatusTxt) {
      els.ambStatusEl.textContent = ambStatusTxt;
    }
    els.ambStatusEl.classList.toggle("is-playing", this._audioAvailable && activeAmb !== "off");
    els.volWrap.classList.toggle("is-dim", !this._audioAvailable || activeAmb === "off");
    els.volSlider.disabled = !this._audioAvailable;

    for (const [id, btn] of Object.entries(els.ambientButtons)) {
      const active = id === activeAmb;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
      if (!this._audioAvailable && id !== "off") {
        btn.disabled = true;
      }
    }
  }
}

Promise.resolve().then(() => {
  try {
    if (typeof AtelierHomePlugin !== "undefined") {
      if (!AtelierHomePlugin.prototype.openTimerStudioModal) {
        AtelierHomePlugin.prototype.openTimerStudioModal = function (opts = {}) {
          const m = new AtelierTimerStudioModal(this.app, this, opts);
          m.open();
          return m;
        };
      }
      const syncMiniBarAboveReader = () => {
        try {
          if (typeof document === "undefined" || !document.body) return;
          const readerVisible = Array.from(document.querySelectorAll(".atelier-reader-root")).some((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          document.body.classList.toggle("at-reader-open", readerVisible);
          const bar = document.body.querySelector(".at-focus-mini-bar");
          if (bar) bar.classList.toggle("is-above-reader", readerVisible);
        } catch (_) {}
      };
      const origSync = AtelierHomePlugin.prototype.syncFloatingFocusBar;
      if (typeof origSync === "function" && !origSync._atReaderAware) {
        const wrappedSync = function () {
          const res = origSync.apply(this, arguments);
          syncMiniBarAboveReader();
          if (!this._atReaderMiniBarHooked && this.app?.workspace?.on) {
            this._atReaderMiniBarHooked = true;
            try {
              const ref1 = this.app.workspace.on("active-leaf-change", () => setTimeout(syncMiniBarAboveReader, 30));
              const ref2 = this.app.workspace.on("layout-change", () => setTimeout(syncMiniBarAboveReader, 30));
              if (typeof this.registerEvent === "function") {
                if (ref1) this.registerEvent(ref1);
                if (ref2) this.registerEvent(ref2);
              }
            } catch (_) {}
          }
          return res;
        };
        wrappedSync._atReaderAware = true;
        AtelierHomePlugin.prototype.syncFloatingFocusBar = wrappedSync;
      }
    }
  } catch (_) {}
});

if (typeof module !== "undefined" && module.exports) {}
