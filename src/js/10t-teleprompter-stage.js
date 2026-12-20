"use strict";
/* ==========================================================================
   Wave 16 — Immersive teleprompter stage
   - Lyrics-style reading: each line is its own row; the current word fills
     left-to-right as you reach it (Apple Music "word-on" feel), the active
     line is bright, past lines recede, distant lines soften.
   - Voice that works on a Mac: Electron has no Google speech service, so
     webkitSpeechRecognition fails instantly ("network"). On desktop we pace by
     your microphone level instead (scrolls while you talk, holds when you
     pause, like VoiceGlide). Where real recognition works (iOS/Safari) we keep
     word-matching and fall back to voice pace if it errors.
   - One slim control pill; everything else lives in a settings sheet. Controls
     fade while you read and return on any movement.
   ========================================================================== */

/* ---------- pure helpers (unit-tested) ---------- */
(function registerTeleprompterStageCore() {
  if (typeof CORE === "undefined" || !CORE) return;

  // Voice gate: decides "speaking" from mic RMS with a calibrated noise floor + hysteresis.
  function tpCreateVoiceGate() {
    return { floor: 0, calib: [], calibMs: 0, speaking: false, aboveMs: 0, belowMs: 0 };
  }

  function tpVoiceGateStep(gate, rms, dtMs, opts = {}) {
    const g = gate || tpCreateVoiceGate();
    const r = Math.max(0, Number(rms) || 0);
    const dt = Math.max(0, Math.min(250, Number(dtMs) || 16));
    const calibWindow = Number(opts.calibMs) || 450;
    if (g.calibMs < calibWindow) {
      g.calibMs += dt;
      g.calib.push(r);
      if (g.calibMs >= calibWindow) {
        const sorted = g.calib.slice().sort((a, b) => a - b);
        g.floor = Math.max(0.0015, sorted[Math.floor(sorted.length / 2)] || 0);
        g.calib = [];
      }
      return { speaking: false, level: 0, calibrating: g.calibMs < calibWindow, threshold: 0 };
    }
    const threshold = Math.max(g.floor * 2.6, g.floor + 0.01);
    if (r > threshold) {
      g.aboveMs += dt;
      g.belowMs = 0;
      if (g.aboveMs >= (opts.onMs || 70)) g.speaking = true;
    } else {
      g.belowMs += dt;
      g.aboveMs = 0;
      if (g.belowMs >= (opts.offMs || 520)) g.speaking = false;
      // Room noise drifts; follow it slowly while quiet.
      if (!g.speaking) g.floor = Math.max(0.0015, g.floor * 0.996 + r * 0.004);
    }
    const level = Math.max(0, Math.min(1, (r - g.floor) / Math.max(0.0001, threshold * 2.2)));
    return { speaking: g.speaking, level, calibrating: false, threshold };
  }

  // How long the current word's fill should take at a given pace (longer words take longer).
  function tpWordFillMs(word, wpm, rec) {
    const base = 60000 / Math.max(60, Math.min(260, Number(wpm) || 150));
    const len = String(word || "").replace(/[^\p{L}\p{N}]/gu, "").length || 3;
    const shape = Math.max(0.55, Math.min(1.75, 0.5 + len * 0.1));
    const cadence = rec && rec.hasPauseCueAfter ? 1.6 : rec && rec.isSentenceEnd ? 1.25 : 1;
    return Math.round(base * shape * cadence);
  }

  const _TP_FILLERS = new Set(["uh", "um", "erm", "uhh", "umm", "hmm", "mm", "ah", "er"]);

  function tpNormalizeToken(raw) {
    return String(raw || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’`]/g, "")
      .replace(/[^\p{L}\p{N}]/gu, "")
      .trim();
  }

  function tpTokenSimilarity(a, b, isInterim = false) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (isInterim && a.length >= 3 && b.startsWith(a)) return 0.88;
    if (a.length >= 4 && b.length >= 4 && (b.startsWith(a) || a.startsWith(b))) {
      return Math.max(0.8, Math.min(a.length, b.length) / Math.max(a.length, b.length));
    }
    const la = a.length;
    const lb = b.length;
    const maxL = Math.max(la, lb);
    if (Math.abs(la - lb) > Math.ceil(maxL * 0.4)) return 0;
    const prev = new Uint16Array(lb + 1);
    const curr = new Uint16Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      curr[0] = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lb; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= lb; j++) prev[j] = curr[j];
    }
    return Math.max(0, 1 - prev[lb] / maxL);
  }

  /**
   * Upgraded word-by-word fuzzy sliding-window matcher with interim support.
   * Aligns trailing 2-5 spoken tokens over [cur-1 .. cur+windowAhead] with skip tolerance
   * and monotonic forward clamping for flicker-free interim scrolling.
   */
  function tpMatchSpeechSliding(transcript, words, cursorIdx = 0, opts = {}) {
    const list = Array.isArray(words) ? words : [];
    const total = list.length;
    if (!total) return { matched: false, nextIdx: 0, confidence: 0 };
    const cur = Math.max(0, Math.min(total - 1, Math.floor(Number(cursorIdx) || 0)));
    const isInterim = Boolean(opts.interim);
    const winAhead = Math.max(6, Math.min(36, Number(opts.windowAhead) || 22));
    const winStart = isInterim ? cur : Math.max(0, cur - 1);
    const winEnd = Math.min(total - 1, cur + winAhead);

    const spoken = String(transcript || "")
      .split(/\s+/)
      .map(tpNormalizeToken)
      .filter((w) => w && !_TP_FILLERS.has(w));
    if (!spoken.length) return { matched: false, nextIdx: cur, confidence: 0 };

    const tail = spoken.slice(-6);
    const tLen = tail.length;
    const last = tail[tLen - 1];
    const normAt = (idx) => list[idx]?.norm || tpNormalizeToken(list[idx]?.raw || "");

    // Multi-word sliding anchor (bigrams / trigrams with 1-word skip tolerance)
    let best = null;
    if (tLen >= 2) {
      for (let j = winStart; j <= winEnd; j++) {
        const sLast = tpTokenSimilarity(last, normAt(j), isInterim);
        if (sLast < 0.72) continue;
        let score = sLast;
        let hits = 1;
        let sp = tLen - 2;
        let sc = j - 1;
        while (sp >= 0 && sc >= Math.max(0, cur - 2) && hits < 4) {
          const wSp = tail[sp];
          const sDirect = tpTokenSimilarity(wSp, normAt(sc), false);
          if (sDirect >= 0.74) {
            score += sDirect * (wSp.length >= 4 ? 1.15 : 0.9);
            hits++;
            sp--;
            sc--;
            continue;
          }
          // Tolerate 1 skipped script word or 1 stumbled spoken word
          const sSkipSc = sc - 1 >= Math.max(0, cur - 2) ? tpTokenSimilarity(wSp, normAt(sc - 1), false) : 0;
          const sSkipSp = sp - 1 >= 0 ? tpTokenSimilarity(tail[sp - 1], normAt(sc), false) : 0;
          if (sSkipSc >= 0.8 && sSkipSc >= sSkipSp) {
            score += sSkipSc - 0.12;
            hits++;
            sp--;
            sc -= 2;
          } else if (sSkipSp >= 0.8) {
            score += sSkipSp - 0.14;
            hits++;
            sp -= 2;
            sc--;
          } else {
            break;
          }
        }
        if (hits >= 2) {
          const dist = Math.max(0, j - cur);
          if (dist > 10 && hits < 3 && score < 2.2) continue;
          const rank = score - dist * 0.028;
          if (!best || rank > best.rank) best = { idx: j, conf: Math.min(1, score / (hits * 1.05)), rank };
        }
      }
    }
    if (best) {
      return { matched: true, nextIdx: best.idx, confidence: Number(best.conf.toFixed(2)) };
    }

    // Immediate next-word progression (0..2 words ahead) for instant interim word-by-word flow
    const nearEnd = Math.min(winEnd, cur + 2);
    for (let j = cur; j <= nearEnd; j++) {
      const s = tpTokenSimilarity(last, normAt(j), isInterim);
      if (s >= (isInterim ? 0.82 : 0.78)) {
        return { matched: true, nextIdx: j, confidence: Number(s.toFixed(2)) };
      }
    }
    // Single distinctive content word recovery (+3..+6)
    if (last.length >= 5) {
      for (let j = cur + 3; j <= Math.min(winEnd, cur + 6); j++) {
        const s = tpTokenSimilarity(last, normAt(j), isInterim);
        if (s >= 0.86) return { matched: true, nextIdx: j, confidence: Number(s.toFixed(2)) };
      }
    }
    return { matched: false, nextIdx: cur, confidence: 0 };
  }

  // Which voice engine to use on this device.
  function tpPickVoiceEngine(env = {}) {
    const pref = String(env.backend || "auto").toLowerCase();
    const hasEp = Boolean(env.endpoint && !env.endpointBroken);
    const hasSidecar = Boolean(env.sidecarHealthy && !env.sidecarBroken);
    if (pref === "pace") return env.hasMic ? "pace" : "none";
    if (pref === "sidecar") {
      if (!env.hasMic) return "none";
      return !env.sidecarBroken && (hasSidecar || env.useSidecar !== false) ? "sidecar" : "pace";
    }
    if (pref === "endpoint") return hasEp && env.hasMic ? "endpoint" : env.hasMic ? "pace" : "none";
    if (pref === "webspeech") {
      if (!env.speechBroken && env.hasRecognition) return "words";
      return env.hasMic ? "pace" : "none";
    }
    if (hasSidecar && env.hasMic) return "sidecar";
    if (hasEp && env.hasMic) return "endpoint";
    if (env.speechBroken) return env.hasMic ? "pace" : "none";
    if (!env.hasRecognition) return env.hasMic ? "pace" : "none";
    if (env.isElectron) return env.hasMic ? "pace" : "none";
    return "words";
  }

  Object.assign(CORE, { tpCreateVoiceGate, tpVoiceGateStep, tpWordFillMs, tpPickVoiceEngine, tpMatchSpeechSliding, tpTokenSimilarity });
})();

/* ---------- stage layer ---------- */
(function atelierTeleprompterStage() {
  if (typeof AtelierStudioView === "undefined" || !AtelierStudioView.TeleprompterModal) return;
  const TP = AtelierStudioView.TeleprompterModal;
  const P = TP.prototype;
  const PRESETS = AtelierStudioView.TeleprompterPacePresets || [
    { id: "slow", label: "Slow", wpm: 115 },
    { id: "natural", label: "Natural", wpm: 150 },
    { id: "crisp", label: "Crisp", wpm: 180 },
  ];

  const base = {
    renderUi: P.renderUi,
    applyWord: P._applyWordHighlight,
    stopVoice: P.stopVoiceFollow,
    toggleVoice: P.toggleVoiceFollow,
    handleKey: P.handleKey,
    startAutoPlay: P.startAutoPlay,
    stopScroll: P.stopScroll,
    resetToTop: P.resetToTop,
    onClose: P.onClose,
    setStatus: P._setStatusPill,
  };

  const isElectron = () => typeof navigator !== "undefined" && /Electron\//.test(navigator.userAgent || "");
  const isMac = () => typeof navigator !== "undefined" && /Mac/i.test(navigator.platform || navigator.userAgent || "");
  const hasMic = () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

  P._tpSettings = function () {
    const raw = this.view?.plugin?.settings || {};
    return typeof CORE !== "undefined" && CORE.voiceSidecar?.getEffectiveVoiceSettings ? CORE.voiceSidecar.getEffectiveVoiceSettings(raw) : raw;
  };
  P._tpSave = function (patch) {
    const s = this.view?.plugin?.settings;
    if (!s) return;
    Object.assign(s, patch);
    this.view.plugin.saveSettings?.().catch?.(() => {});
  };

  const isSafeSpeechUrl = (raw) => {
    const u = String(raw || "").trim();
    if (!u) return false;
    try {
      const p = new URL(u);
      return p.protocol === "https:" || (p.protocol === "http:" && /^(127\.0\.0\.1|localhost|\[::1\]|::1)$/i.test(p.hostname));
    } catch (_) {
      return false;
    }
  };

  P._tpVoiceEngine = function () {
    const s = this._tpSettings();
    const ep = String(s.dictationEndpoint || "").trim();
    const cachedOk = typeof CORE !== "undefined" ? CORE.voiceSidecar?.getCachedHealth?.(s)?.ok : false;
    return CORE.tpPickVoiceEngine({
      speechBroken: this._speechBroken,
      endpointBroken: this._endpointBroken,
      sidecarBroken: this._sidecarBroken || Boolean(s.mobileNoBridge),
      sidecarHealthy: Boolean(!s.mobileNoBridge && (this._sidecarHealthy ?? this.view?.plugin?._sidecarHealth?.ok ?? cachedOk)),
      useSidecar: s.dictationUseSidecar !== false && !s.mobileNoBridge,
      endpoint: isSafeSpeechUrl(ep) ? ep : "",
      backend: s.mobileNoBridge && s.teleprompterVoiceBackend === "sidecar" ? "auto" : (s.teleprompterVoiceBackend || "auto"),
      hasRecognition: Boolean(this._getSpeechRecognitionCtor()),
      isElectron: isElectron(),
      hasMic: hasMic(),
    });
  };

  /* ---------- render ---------- */
  P.renderUi = function () {
    const modal = this.modalEl;
    if (this.mode !== "teleprompter") {
      this._stageMode = false;
      clearTimeout(this._immT);
      if (this._manualScrollRaf) {
        cancelAnimationFrame(this._manualScrollRaf);
        this._manualScrollRaf = 0;
      }
      modal?.removeClass("is-tp-stage", "is-immersed", "is-voice-paused", "is-tp-paused");
      return base.renderUi.call(this);
    }
    const s = this._tpSettings();
    if (!this._stagePrefsLoaded) {
      this._stagePrefsLoaded = true;
      const fs = Number(s.teleprompterFontSize);
      this.fontSize = Number.isFinite(fs) && fs >= 22 && fs <= 72 ? fs : 40;
      this.focusStyle = s.teleprompterFocus === "classic" ? "classic" : "lyrics";
    }
    const { contentEl } = this;
    clearTimeout(this._immT);
    if (this._manualScrollRaf) {
      cancelAnimationFrame(this._manualScrollRaf);
      this._manualScrollRaf = 0;
    }
    this.cancelCountdown();
    this.stopVoiceFollow(true);
    this.stopScroll();
    contentEl.empty();
    this._stageMode = true;
    if (this.view?.plugin) this.view.plugin._activeTeleprompter = this;
    this._durBadgeEl = null;
    this._wordEls = [];
    this._lineEls = new Map();
    this._prevWordIdx = -1;
    this._prevLineIdx = -1;
    this._ctxLine = -1;
    this._fillEl = null;
    this._currentWordIdx = 0;
    this._wordFloat = 0;
    this._presetBtns = [];
    this._sheetOpen = false;
    modal?.addClass("is-tp-stage");
    modal?.removeClass("is-immersed", "is-voice-paused", "is-tp-paused");

    const item = this.item || {};
    const rawTitle = item.isUntitled && item.firstHeading ? item.firstHeading : item.name || "Untitled script";
    const title = String(rawTitle).replace(/\.md$/i, "");
    // If the hook already opens a paragraph, read it in place (once) instead of as a clipped excerpt.
    let hook = item.hook || CORE.extractScriptHook(this._bodyText);
    const norm = (t) =>
      String(t || "")
        .toLowerCase()
        .replace(/[“”"'‘’….,!?;:—–\-()[\]]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const hookNorm = norm(hook);
    const hookKey = hookNorm.slice(0, 44);
    let hookParaIdx = -1;
    if (hookKey.length >= 8) {
      const paras = (CORE.cleanScriptForTeleprompter(this._bodyText || "") || []).filter((b) => b.kind === "para");
      hookParaIdx = paras.findIndex((b) => {
        const pn = norm(b.text);
        if (!pn) return false;
        return pn.startsWith(hookKey) || (pn.length >= 8 && hookNorm.startsWith(pn));
      });
      if (hookParaIdx >= 0) hook = "";
    }
    this._scriptData = CORE.tokenizeTeleprompterScript(this._bodyText || "", hook);

    /* head */
    const head = contentEl.createDiv({ cls: "at-panel-head at-modal-head at-tp-head is-stage-head" });
    const titleBox = head.createDiv({ cls: "at-tp-title-box" });
    titleBox.createEl("h2", { text: title });
    const subRow = titleBox.createDiv({ cls: "at-tp-sub-row" });
    this._durBadgeEl = subRow.createSpan({ cls: "at-speak-badge" });
    this._statusPillEl = subRow.createSpan({
      cls: "at-tp-status-pill",
      attr: { "data-tp-status": "auto", role: "status", "aria-live": "polite" },
    });
    this._startEngineBtn = subRow.createEl("button", { cls: "at-tp-chip at-tp-start-engine", text: "Start Engine", attr: { type: "button", title: "Start local speech sidecar" } });
    this._startEngineBtn.style.display = "none";
    this._startEngineBtn.addEventListener("click", async () => {
      const b = this._startEngineBtn;
      if (!this.view?.plugin?.startVoiceSidecar) return;
      b.disabled = true; b.setText("Starting…");
      const res = await this.view.plugin.startVoiceSidecar();
      if (this._closed) return;
      b.disabled = false; b.setText("Start Engine");
      this._sidecarHealthy = Boolean(res?.ok); this._sidecarBroken = !res?.ok; this._syncTpSidecarUi?.();
      if (res?.ok) { if (this.voiceFollowActive) this.stopVoiceFollow(true); this.toggleVoiceFollow(); }
      else this._setStatusPill("fallback", "Engine offline", res?.error || "Check Voice settings");
    });
    this._heardEl = subRow.createSpan({ cls: "at-tp-heard-pill" });
    this._heardEl.style.display = "none";

    const headRight = head.createDiv({ cls: "at-top-actions at-tp-head-acts" });
    const modeSeg = headRight.createDiv({ cls: "at-seg-group at-seg-compact" });
    for (const [mk, ml] of [
      ["peek", "Peek"],
      ["teleprompter", "Teleprompter"],
    ]) {
      const mb = modeSeg.createEl("button", { cls: `at-seg-btn${this.mode === mk ? " active" : ""}`, text: ml, attr: { type: "button" } });
      mb.addEventListener("click", () => {
        if (this.mode === mk) return;
        this.mode = mk;
        this.renderUi();
      });
    }
    const editNoteB = headRight.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
    applyModalBtnIcon(editNoteB, "arrow-up-right", "Edit Note", { iconPos: "right", size: 12 });
    editNoteB.addEventListener("click", () => {
      this.close();
      if (item.path) this.view.openPath(item.path, true);
    });

    /* stage */
    const stageWrap = contentEl.createDiv({ cls: `at-tp-stage-wrap is-smart-tp is-stage-wrap is-${this.focusStyle}` });
    this._stageWrapEl = stageWrap;
    const progBar = stageWrap.createDiv({ cls: "at-tp-prog-track", attr: { "aria-hidden": "true" } });
    this._progressFillEl = progBar.createDiv({ cls: "at-tp-prog-fill" });
    stageWrap.createDiv({ cls: "at-tp-eyeline", attr: { "aria-hidden": "true" } });

    const cd = stageWrap.createDiv({ cls: "at-tp-countdown-overlay", attr: { "aria-hidden": "true" } });
    cd.createSpan({ cls: "at-tp-cd-eyebrow", text: "GET READY" });
    cd.createSpan({ cls: "at-tp-cd-num", text: "3" });
    const cdCancel = cd.createEl("button", { cls: "at-mini-btn ghost at-tp-cd-cancel", text: "Cancel (Esc)", attr: { type: "button" } });
    cdCancel.addEventListener("click", () => this.cancelCountdown());
    this._countdownEl = cd;

    const stage = stageWrap.createDiv({ cls: `at-tp-stage${this.mirrored ? " mirrored" : ""}` });
    stage.style.setProperty("--at-tp-size", `${this.fontSize}px`);
    this._stageEl = stage;
    const inner = stage.createDiv({ cls: "at-tp-content" });
    let rendered = 0;
    let paraNo = 0;
    for (const blk of this._scriptData.blocks) {
      if (blk.kind === "hook") {
        const hk = inner.createDiv({ cls: "at-tp-block is-hook" });
        hk.createSpan({ cls: "at-tp-eyebrow", text: "Hook" });
        this._mountTokenizedLines(hk.createEl("p", { cls: "at-tp-para" }), blk.lines);
        rendered++;
      } else if (blk.kind === "heading") {
        inner.createEl("h3", { cls: "at-tp-section", text: blk.text });
        rendered++;
      } else if (blk.kind === "para") {
        if (paraNo++ === hookParaIdx) inner.createSpan({ cls: "at-tp-eyebrow", text: "Hook" });
        this._mountTokenizedLines(inner.createEl("p", { cls: "at-tp-para" }), blk.lines);
        rendered++;
      }
    }
    if (!rendered) {
      inner.createEl("p", { cls: "at-tp-para at-tp-empty", text: "No spoken lines yet. Open the note and write what you'll say." });
    }
    inner.addEventListener("click", (e) => {
      const wEl = e.target?.closest?.(".at-tp-word[data-tp-word-idx]");
      if (!wEl) return;
      const idx = Number(wEl.getAttribute("data-tp-word-idx"));
      if (!Number.isFinite(idx)) return;
      this._wordFloat = idx;
      this._applyWordHighlight(idx);
      this._scrollToWord(idx, false);
    });
    stage.addEventListener(
      "scroll",
      () => {
        if (this._isProgrammaticScroll || this.playing || this.voiceFollowActive || this._manualScrollRaf) return;
        this._manualScrollRaf = requestAnimationFrame(() => {
          this._manualScrollRaf = 0;
          if (!this._closed && !this.playing && !this.voiceFollowActive) this._syncActiveWordFromViewport();
        });
      },
      { passive: true }
    );

    /* dock: Play · Voice · pace · time left · settings */
    const dock = contentEl.createDiv({ cls: "at-tp-dock is-smart-dock is-stage-dock" });
    this._playBtn = dock.createEl("button", { cls: "at-tp-stage-btn accent at-tp-play", attr: { type: "button", title: "Play / Pause (Space)" } });
    applyModalBtnIcon(this._playBtn, "play", "Play", { size: 13 });
    this._playBtn.addEventListener("click", () => {
      this._playBtn.blur();
      this.togglePlay();
    });

    const engine = this._tpVoiceEngine();
    this._voiceBtn = dock.createEl("button", {
      cls: "at-tp-stage-btn at-tp-voice-btn is-stage-voice",
      attr: {
        type: "button",
        "data-action": "tp-voice-follow",
        "aria-pressed": "false",
        title:
          engine === "sidecar" || engine === "endpoint"
            ? "Local AI voice follow (V): tracks your spoken words via Moonshine/Parakeet/Whisper"
            : engine === "words"
            ? "Voice follow (V): highlights each word as you say it"
            : engine === "pace"
            ? "Voice pace (V): scrolls while you speak, holds when you pause"
            : "No microphone available",
      },
    });
    mountAtIcon(this._voiceBtn, "mic", { size: 13 });
    this._voiceLbl = this._voiceBtn.createSpan({ cls: "at-btn-lbl", text: "Voice" });
    const meter = this._voiceBtn.createSpan({ cls: "at-tp-meter", attr: { "aria-hidden": "true" } });
    this._meterBars = [0, 1, 2, 3].map(() => meter.createSpan());
    if (engine === "none") this._voiceBtn.disabled = true;
    this._voiceBtn.addEventListener("click", () => {
      this._voiceBtn.blur();
      this.toggleVoiceFollow();
    });

    dock.createSpan({ cls: "at-tp-dock-sep", attr: { "aria-hidden": "true" } });
    const pace = dock.createDiv({ cls: "at-tp-pace" });
    const slower = pace.createEl("button", { cls: "at-tp-icon-btn", attr: { type: "button", "aria-label": "Slower (↓)", title: "Slower (↓)" } });
    mountAtIcon(slower, "minus", { size: 13 });
    slower.addEventListener("click", () => this.setWpm(this.wpm - 10, true));
    this._wpmLbl = pace.createSpan({ cls: "at-tp-val", text: `${this.wpm} wpm`, attr: { title: "Speaking pace in words per minute" } });
    const faster = pace.createEl("button", { cls: "at-tp-icon-btn", attr: { type: "button", "aria-label": "Faster (↑)", title: "Faster (↑)" } });
    mountAtIcon(faster, "plus", { size: 13 });
    faster.addEventListener("click", () => this.setWpm(this.wpm + 10, true));

    dock.createSpan({ cls: "at-tp-dock-sep", attr: { "aria-hidden": "true" } });
    this._progressMetaEl = dock.createSpan({ cls: "at-tp-dock-meta" });
    const moreBtn = dock.createEl("button", {
      cls: "at-tp-icon-btn at-tp-more-btn",
      attr: { type: "button", "aria-label": "Teleprompter settings (?)", title: "Settings (?)", "aria-expanded": "false" },
    });
    mountAtIcon(moreBtn, "sliders", { size: 14 });
    moreBtn.addEventListener("click", () => this._toggleSheet());
    this._moreBtn = moreBtn;

    /* settings sheet (progressive disclosure) */
    const sheet = contentEl.createDiv({ cls: "at-tp-sheet", attr: { role: "dialog", "aria-label": "Teleprompter settings" } });
    this._sheetEl = sheet;
    const row = (label) => {
      const r = sheet.createDiv({ cls: "at-tp-sheet-row" });
      r.createSpan({ cls: "at-tp-sheet-lbl", text: label });
      return r.createDiv({ cls: "at-tp-sheet-ctl" });
    };
    const paceCtl = row("Pace");
    const seg = paceCtl.createDiv({ cls: "at-tp-seg" });
    for (const pr of PRESETS) {
      const b = seg.createEl("button", { cls: "at-tp-seg-btn", text: pr.label, attr: { type: "button", title: `${pr.wpm} wpm` } });
      b.addEventListener("click", () => this.setWpm(pr.wpm, true));
      this._presetBtns.push([pr.wpm, b]);
    }
    const slider = paceCtl.createEl("input", { cls: "at-tp-slider", attr: { type: "range", min: "90", max: "220", step: "5", "aria-label": "Speaking pace" } });
    slider.value = String(this.wpm);
    slider.addEventListener("input", () => this.setWpm(Number(slider.value), false));
    slider.addEventListener("change", () => this._persistWpm());
    this._wpmSliderEl = slider;

    const sizeCtl = row("Text size");
    const smaller = sizeCtl.createEl("button", { cls: "at-tp-icon-btn", attr: { type: "button", "aria-label": "Smaller text (-)" } });
    smaller.setText("A−");
    smaller.addEventListener("click", () => this.adjustFontSize(-4));
    this._sizeLbl = sizeCtl.createSpan({ cls: "at-tp-sheet-val", text: `${this.fontSize}px` });
    const larger = sizeCtl.createEl("button", { cls: "at-tp-icon-btn", attr: { type: "button", "aria-label": "Larger text (+)" } });
    larger.setText("A+");
    larger.addEventListener("click", () => this.adjustFontSize(4));

    const markSeg = (segEl, activeBtn) => segEl.querySelectorAll(".at-tp-seg-btn").forEach((x) => {
      const on = x === activeBtn; x.toggleClass("active", on); x.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const focusCtl = row("Reading style");
    const fseg = focusCtl.createDiv({ cls: "at-tp-seg" });
    for (const [id, label, tip] of [
      ["lyrics", "Lyrics", "Current line in focus, words fill as you go"],
      ["classic", "Classic", "Even, high-contrast text with a reading line"],
    ]) {
      const b = fseg.createEl("button", {
        cls: `at-tp-seg-btn${this.focusStyle === id ? " active" : ""}`,
        text: label,
        attr: { type: "button", title: tip, "aria-pressed": this.focusStyle === id ? "true" : "false" },
      });
      b.addEventListener("click", () => {
        this.focusStyle = id;
        this._tpSave({ teleprompterFocus: id });
        stageWrap.removeClass("is-lyrics", "is-classic");
        stageWrap.addClass(`is-${id}`);
        markSeg(fseg, b);
        this._scrollToWord(this._currentWordIdx, true);
      });
    }

    const mirrorCtl = row("Mirror");
    this._mirrorBtn = mirrorCtl.createEl("button", {
      cls: `at-tp-toggle${this.mirrored ? " active" : ""}`,
      attr: { type: "button", role: "switch", "aria-checked": this.mirrored ? "true" : "false", title: "Flip for beam-splitter glass (M)" },
    });
    this._mirrorBtn.createSpan({ cls: "at-tp-toggle-knob" });
    this._mirrorBtn.addEventListener("click", () => {
      this.mirrored = !this.mirrored;
      stage.toggleClass("mirrored", this.mirrored);
      this._mirrorBtn.toggleClass("active", this.mirrored);
      this._mirrorBtn.setAttribute("aria-checked", this.mirrored ? "true" : "false");
    });

    const startCtl = row("Start");
    const cdBtn = startCtl.createEl("button", { cls: "at-tp-chip", text: "3 · 2 · 1 countdown", attr: { type: "button", title: "Countdown, then play (C)" } });
    cdBtn.addEventListener("click", () => {
      this._toggleSheet(false);
      this.startCountdownAndPlay();
    });
    const topBtn = startCtl.createEl("button", { cls: "at-tp-chip", text: "Back to top", attr: { type: "button", title: "Back to top (R)" } });
    topBtn.addEventListener("click", () => this.resetToTop());

    const voiceEngCtl = row("Voice engine");
    const vseg = voiceEngCtl.createDiv({ cls: "at-tp-seg" });
    const curBackend = ["auto", "sidecar", "webspeech", "endpoint", "pace"].includes(s.teleprompterVoiceBackend) ? s.teleprompterVoiceBackend : "auto";
    const engOpts = [
      ["auto", "Auto"],
      ["sidecar", "Local AI"],
      ["webspeech", "Speech"],
      ["pace", "Mic Pace"],
    ];
    if (curBackend === "endpoint") engOpts.push(["endpoint", "Endpoint"]);
    for (const [vid, vlbl] of engOpts) {
      const vb = vseg.createEl("button", {
        cls: `at-tp-seg-btn${curBackend === vid ? " active" : ""}`,
        text: vlbl,
        attr: { type: "button", "aria-pressed": curBackend === vid ? "true" : "false" },
      });
      vb.addEventListener("click", () => {
        this._speechBroken = this._endpointBroken = this._sidecarBroken = false;
        this._tpSave({ teleprompterVoiceBackend: vid });
        markSeg(vseg, vb);
        this._syncTpSidecarUi?.();
        if (this.voiceFollowActive) { this.stopVoiceFollow(true); this.toggleVoiceFollow(); }
      });
    }

    sheet.createDiv({
      cls: "at-tp-sheet-note",
      text:
        engine === "sidecar" || engine === "endpoint"
          ? "Local AI tracks your words live via your speech engine."
          : engine === "words"
          ? "Voice follows your words live, including ad-libs."
          : engine === "pace"
          ? "Voice pace scrolls while you speak and holds when you pause."
          : "Connect a microphone to use voice pacing.",
    });
    const hint = sheet.createDiv({ cls: "at-tp-shortcuts-hint" });
    for (const [k, l] of [
      ["Space", "Play"],
      ["V", "Voice"],
      ["← →", "Sentence"],
      ["↑ ↓", "Pace"],
      ["+ −", "Size"],
      ["C", "3·2·1"],
      ["M", "Mirror"],
      ["R", "Top"],
      ["?", "Settings"],
    ]) {
      const it = hint.createSpan({ cls: "at-tp-kbd-item" });
      it.createEl("kbd", { text: k });
      it.createSpan({ text: l });
    }

    /* controls fade while reading; any movement brings them back */
    if (modal && !modal._tpWakeBound) {
      modal._tpWakeBound = true;
      const wake = () => this._armImmersion?.();
      modal.addEventListener("pointermove", wake, { passive: true });
      modal.addEventListener("pointerdown", (ev) => {
        wake();
        if (this._sheetOpen && this._sheetEl && !this._sheetEl.contains(ev.target) && !this._moreBtn?.contains(ev.target)) {
          this._toggleSheet(false);
        }
      });
      modal.addEventListener("touchstart", wake, { passive: true });
    }

    this._syncTpSidecarUi = () => {
      if (!this._startEngineBtn) return;
      const cfg = this._tpSettings();
      const useSc = cfg.dictationUseSidecar !== false;
      const backend = String(cfg.teleprompterVoiceBackend || "auto").toLowerCase();
      const showStart = useSc && (backend === "auto" || backend === "sidecar") && !this._sidecarHealthy;
      this._startEngineBtn.style.display = showStart ? "" : "none";
    };

    this.updateWpmUi();
    this._setStatusPill("auto", "Ready");
    if (this._wordEls.length > 0) this._applyWordHighlight(0);
    requestAnimationFrame(() => this._scrollToWord(0, true));

    const probePromise =
      s.dictationUseSidecar !== false && typeof CORE !== "undefined" && CORE.voiceSidecar?.checkHealth
        ? CORE.voiceSidecar.checkHealth({ port: s.dictationSidecarPort, timeoutMs: 700 }).then((res) => {
            if (this._closed || !this._stageMode) return res;
            this._sidecarHealthy = Boolean(res?.ok);
            this._sidecarBroken = false;
            if (this.view?.plugin) this.view.plugin._sidecarHealth = res;
            this._syncTpSidecarUi();
            return res;
          })
        : Promise.resolve(null);

    if (s.teleprompterVoiceFollow && this._wordEls.length > 0 && engine !== "none") {
      Promise.race([probePromise, new Promise((r) => setTimeout(r, 260))]).then(() => {
        if (!this._closed && this._stageMode && !this.voiceFollowActive) this.toggleVoiceFollow();
      });
    } else {
      probePromise.catch?.(() => {});
    }
  };

  P._toggleSheet = function (force) {
    if (!this._sheetEl) return;
    const open = typeof force === "boolean" ? force : !this._sheetOpen;
    this._sheetOpen = open;
    this._sheetEl.toggleClass("is-open", open);
    this._moreBtn?.setAttribute("aria-expanded", open ? "true" : "false");
    this._moreBtn?.toggleClass("active", open);
    this._armImmersion();
  };

  P._armImmersion = function () {
    const m = this.modalEl;
    if (!m) return;
    clearTimeout(this._immT);
    m.removeClass("is-immersed");
    if (!this._stageMode || this._sheetOpen || !(this.playing || this.voiceFollowActive)) return;
    this._immT = setTimeout(() => {
      if (this._stageMode && !this._sheetOpen && (this.playing || this.voiceFollowActive)) m.addClass("is-immersed");
    }, 2200);
  };

  /* ---------- word fill + lyric line context ---------- */
  P._applyWordHighlight = function (nextIdx) {
    base.applyWord.call(this, nextIdx);
    if (!this._stageMode) return;
    const el = this._wordEls[this._currentWordIdx];
    if (el && el !== this._fillEl) {
      if (this._fillEl) this._fillEl.classList.remove("is-filling");
      const timed = this.playing || (this.voiceFollowActive && this.voiceMode === "pace");
      const rec = this._scriptData.words[this._currentWordIdx];
      const ms = timed ? CORE.tpWordFillMs(rec?.raw || el.textContent, this.wpm, rec) : 120;
      el.style.setProperty("--at-tp-wdur", `${ms}ms`);
      el.classList.remove("is-filling");
      void el.offsetWidth;
      el.classList.add("is-filling");
      this._fillEl = el;
    }
    const line = this._scriptData.words[this._currentWordIdx]?.lineIdx ?? -1;
    if (line !== this._ctxLine) {
      this._ctxLine = line;
      for (const [idx, lineEl] of this._lineEls) {
        const d = idx - line;
        lineEl.classList.toggle("is-tp-past", d < 0);
        lineEl.classList.toggle("is-tp-next", d === 1);
        lineEl.classList.toggle("is-tp-far", Math.abs(d) >= 3);
      }
    }
  };

  P.adjustFontSize = function (delta) {
    this.fontSize = Math.max(22, Math.min(72, this.fontSize + delta));
    if (this._sizeLbl) this._sizeLbl.setText(`${this.fontSize}px`);
    if (this._stageEl) {
      this._stageEl.style.setProperty("--at-tp-size", `${this.fontSize}px`);
      this._scrollToWord(this._currentWordIdx, true);
    }
    if (this._stageMode) this._tpSave({ teleprompterFontSize: this.fontSize });
  };

  /* ---------- status (calm, human labels) ---------- */
  P._setStatusPill = function (mode, label, title = "") {
    if (!this._stageMode || !this._voiceBtn?.classList.contains("is-stage-voice")) return base.setStatus.call(this, mode, label, title);
    const text = mode === "auto" && /auto-pace/i.test(label || "") ? "Ready" : label;
    this.voiceStatus = mode;
    this.voiceStatusText = text;
    if (title) this.voiceStatusTitle = title;
    const pill = this._statusPillEl;
    if (pill) {
      pill.setText(text);
      pill.dataset.tpStatus = mode;
      pill.toggleClass("is-listening", mode === "listening" || mode === "locked");
      pill.toggleClass("is-locked", mode === "locked");
      pill.toggleClass("is-fallback", mode === "fallback");
      if (this.voiceStatusTitle) pill.setAttribute("title", this.voiceStatusTitle);
    }
    const active = this.voiceFollowActive;
    this._voiceBtn.toggleClass("active", active);
    this._voiceBtn.toggleClass("is-voice-live", active);
    this._voiceBtn.setAttribute("aria-pressed", active ? "true" : "false");
    if (this._voiceLbl) {
      this._voiceLbl.setText(
        active ? (this.voiceMode === "pace" ? "Voice pace" : this.voiceMode === "sidecar" || this.voiceMode === "endpoint" ? "Local AI" : "Following") : "Voice"
      );
    }
    if (this._heardEl) {
      this._heardEl.style.display = active && this._heardSnippet ? "" : "none";
      this._heardEl.setText(this._heardSnippet ? `“${this._heardSnippet}”` : "");
    }
  };

  P._paintMeter = function (level, speaking) {
    const bars = this._meterBars;
    if (!bars) return;
    const l = Math.max(0, Math.min(1, level || 0));
    for (let i = 0; i < bars.length; i++) {
      const on = Math.max(0.18, Math.min(1, l * 1.6 - i * 0.18));
      bars[i].style.transform = `scaleY(${on.toFixed(2)})`;
    }
    this._voiceBtn?.toggleClass("is-speaking", Boolean(speaking));
  };

  P._applySpokenTranscript = function (transcript, opts = {}) {
    const clean = String(transcript || "").trim();
    if (!clean || !this._scriptData?.words?.length) return false;
    const parts = clean.split(/\s+/).filter(Boolean);
    this._heardSnippet = parts.slice(-4).join(" ");
    const match = CORE.tpMatchSpeechSliding(clean, this._scriptData.words, this._currentWordIdx, {
      interim: Boolean(opts.interim),
      windowAhead: 22,
    });
    if (match.matched) {
      this._wordFloat = match.nextIdx;
      this._applyWordHighlight(match.nextIdx);
      this._scrollToWord(match.nextIdx, false);
      this._setStatusPill(
        "locked",
        this.voiceMode === "sidecar" || this.voiceMode === "endpoint" ? "Local AI locked" : "Following your words",
        `Word match (${Math.round(match.confidence * 100)}%)`
      );
      if (this._vad?.sidecarSession && Math.abs(match.nextIdx - (this._lastPromptIdx ?? -99)) >= 3) {
        this._lastPromptIdx = match.nextIdx;
        const promptWords = this._scriptData.words.slice(match.nextIdx, match.nextIdx + 18).map((w) => w.raw).join(" ");
        if (promptWords) this._vad.sidecarSession.sendPrompt(promptWords);
      }
      return true;
    }
    if (this._heardEl) {
      this._heardEl.style.display = "";
      this._heardEl.setText(`“${this._heardSnippet}”`);
    }
    return false;
  };

  /* ---------- voice ---------- */
  P.toggleVoiceFollow = function () {
    if (!this._stageMode) return base.toggleVoice.call(this);
    if (this.voiceFollowActive) {
      this.stopVoiceFollow(false);
      return;
    }
    if (this._scriptData.words.length === 0) {
      this._setStatusPill("fallback", "Nothing to read", "Write a few spoken lines first");
      return;
    }
    const engine = this._tpVoiceEngine();
    if (engine === "none") return this._setStatusPill("fallback", "No microphone", "Connect a microphone to use voice");
    const fn = { sidecar: "startVoiceSidecar", endpoint: "startVoiceEndpoint", pace: "startVoicePace" }[engine];
    if (fn) return this[fn]();
    // Upgraded Web Speech word-following (instant interim + multi-alternative fuzzy sliding window)
    base.toggleVoice.call(this);
    this.voiceMode = "words";
    const rec = this._recognition;
    if (rec) {
      const s = this._tpSettings();
      if (s.dictationLanguage) rec.lang = s.dictationLanguage;
      rec.maxAlternatives = 3;
      rec.onresult = (event) => {
        if (this._closed || !this.voiceFollowActive || this._recognition !== rec) return;
        const results = event?.results;
        if (!results || !results.length) return;
        const lastIdx = results.length - 1;
        const lastRes = results[lastIdx];
        const isInterim = !lastRes?.isFinal;
        const prefix = lastIdx > 0 ? String(results[lastIdx - 1]?.[0]?.transcript || "").trim() : "";
        let bestText = "";
        let bestMatch = null;
        const altCount = Math.min(3, lastRes?.length || 0);
        for (let a = 0; a < altCount; a++) {
          const alt = String(lastRes[a]?.transcript || "").trim();
          if (!alt) continue;
          const combined = prefix ? `${prefix} ${alt}` : alt;
          if (!bestText) bestText = combined;
          const m = CORE.tpMatchSpeechSliding(combined, this._scriptData.words, this._currentWordIdx, {
            interim: isInterim,
            windowAhead: 22,
          });
          if (m.matched && (!bestMatch || m.confidence > bestMatch.confidence)) {
            bestMatch = m;
            bestText = combined;
          }
        }
        if (bestText) this._applySpokenTranscript(bestText, { interim: isInterim });
      };
      const origErr = rec.onerror;
      rec.onerror = (ev) => {
        const code = String(ev?.error || "");
        if (code === "no-speech" || code === "aborted") return;
        if (code === "not-allowed") {
          this.stopVoiceFollow(true);
          this._micBlocked();
          return;
        }
        this._speechBroken = true;
        this.stopVoiceFollow(true);
        this.startVoicePace();
      };
      rec._origErr = origErr;
    }
    this._armImmersion();
  };

  P._beginVoiceMode = function (mode, label, tip) {
    this.cancelCountdown(); base.stopScroll.call(this);
    const runId = (this._vadRunId = (this._vadRunId || 0) + 1);
    this.voiceFollowActive = true; this.voiceMode = mode;
    this.modalEl?.removeClass("is-tp-paused");
    this._setStatusPill("listening", label, tip);
    return runId;
  };

  P.startVoiceSidecar = async function () {
    const s = this._tpSettings(), sc = typeof CORE !== "undefined" ? CORE.voiceSidecar : null;
    if (!sc || !hasMic() || s.mobileNoBridge) { this._sidecarBroken = true; return this.startVoicePace(); }
    const runId = this._beginVoiceMode("sidecar", "Local AI connecting…", "Probing local speech sidecar");
    const health = await sc.checkHealth({ port: s.dictationSidecarPort, remoteHost: s.dictationRemoteHost, token: s.dictationRemoteToken, timeoutMs: 1200 });
    if (this._vadRunId !== runId || this._closed || !this.voiceFollowActive || this.voiceMode !== "sidecar") return;
    this._sidecarHealthy = Boolean(health?.ok);
    if (this.view?.plugin) this.view.plugin._sidecarHealth = health;
    this._syncTpSidecarUi?.();
    if (!health?.ok) {
      this._sidecarBroken = true; this.stopVoiceFollow(true); this.startVoicePace();
      this._setStatusPill("fallback", "Engine offline · Voice pace", "Click Start Engine for AI word tracking");
      return;
    }
    const eng = String(s.dictationSidecarEngine || health.engine || "moonshine");
    this._lastPromptIdx = this._currentWordIdx;
    const initPrompt = (this._scriptData?.words || []).slice(this._currentWordIdx, this._currentWordIdx + 18).map((w) => w.raw).join(" ");
    const gate = CORE.tpCreateVoiceGate(); let lastTs = 0;
    const drop = () => {
      if (!this._closed && this.voiceFollowActive && this._vad?.sidecarSession === sess) {
        this._sidecarHealthy = false; this._sidecarBroken = true; this._syncTpSidecarUi?.();
        this.stopVoiceFollow(true); this.startVoicePace();
      }
    };
    const live = () => this._vad?.sidecarSession === sess && !this._closed && this.voiceFollowActive;
    const sess = sc.createStreamSession({
      port: s.dictationSidecarPort, remoteHost: s.dictationRemoteHost, token: s.dictationRemoteToken, engine: eng, model: sc.resolveActiveModel?.(s, eng) || "", language: s.dictationLanguage || "", prompt: initPrompt,
      onReady: () => this._vad?.sidecarSession === sess && !this._closed && this._setStatusPill("listening", "Local AI listening…", `Streaming via ${eng}`),
      onLevel: (rms) => {
        if (this._vad?.sidecarSession !== sess || this._closed) return;
        const now = performance.now(), st = CORE.tpVoiceGateStep(gate, rms, lastTs ? Math.min(100, now - lastTs) : 24);
        lastTs = now; this._paintMeter(st.level, st.speaking);
      },
      onInterim: (t) => live() && t && this._applySpokenTranscript(t, { interim: true }),
      onFinal: (t) => live() && t && this._applySpokenTranscript(t, { interim: false }),
      onError: drop, onClose: drop,
    });
    this._vad = { sidecarSession: sess };
    this._setStatusPill("listening", "Local AI listening…", `Streaming via ${eng}`);
    this._armImmersion();
  };

  const calcRms = (buf) => { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); };

  P._openMicRig = async function (runId, mode, requireAc = false) {
    const stopTracks = (s) => { try { s?.getTracks?.().forEach((t) => { t.onended = null; t.stop(); }); } catch (_) {} };
    const stale = () => this._vadRunId !== runId || this._closed || !this.voiceFollowActive || this.voiceMode !== mode;
    const abortAc = (s, sr, c) => {
      stopTracks(s); try { sr?.disconnect(); } catch (_) {} try { c?.close(); } catch (_) {}
      if (this._vadRunId !== runId || this._closed) return null;
      this.voiceFollowActive = false; this.voiceMode = null;
      this._setStatusPill("fallback", "Audio unavailable", "Couldn't open the microphone audio");
      return null;
    };
    let stream = null;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) {
      if (this._vadRunId !== runId || this._closed) return null;
      this.voiceFollowActive = false; this.voiceMode = null;
      if (/NotAllowed|Permission|Security/i.test(String(e?.name || ""))) this._micBlocked();
      else this._setStatusPill("fallback", "No microphone", "Connect a microphone, then press V again");
      return null;
    }
    if (stale()) return stopTracks(stream), null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return requireAc ? abortAc(stream) : { stream, ctx: null, src: null, an: null };
    let ctx = null, src = null, an = null;
    try {
      ctx = new AC(); if (ctx.state === "suspended") await ctx.resume().catch(() => {});
      if (stale()) { stopTracks(stream); try { ctx.close(); } catch (_) {} return null; }
      src = ctx.createMediaStreamSource(stream); an = ctx.createAnalyser(); an.fftSize = 1024; src.connect(an);
      return { stream, ctx, src, an };
    } catch (_) {
      if (!requireAc) { try { src?.disconnect(); } catch (__) {} try { ctx?.close(); } catch (__) {} return { stream, ctx: null, src: null, an: null }; }
      return abortAc(stream, src, ctx);
    }
  };

  P.startVoiceEndpoint = async function () {
    const s = this._tpSettings(), endpoint = String(s.dictationEndpoint || "").trim();
    if (!isSafeSpeechUrl(endpoint) || typeof MediaRecorder === "undefined") { this._endpointBroken = true; this.startVoicePace(); return; }
    const runId = this._beginVoiceMode("endpoint", "Local AI listening…", `Transcribing via ${endpoint}`);
    const rig = await this._openMicRig(runId, "endpoint", false);
    if (!rig) return;
    const { stream, ctx, src, an } = rig;
    const mime = ["audio/webm;codecs=opus", "audio/webm"].find((x) => MediaRecorder.isTypeSupported?.(x)) || "";
    const v = { stream, ctx, src, an, buf: an ? new Float32Array(an.fftSize) : null, gate: CORE.tpCreateVoiceGate(), raf: 0, last: 0, spokeInSlice: false, sliceTimer: 0, mr: null, inFlight: false, failCount: 0 };
    this._vad = v; this._armImmersion();
    const epFail = () => { this._endpointBroken = true; this.stopVoiceFollow(true); this.startVoicePace(); };
    const sendSlice = async (blob) => {
      if (this._vad !== v || this._closed || !this.voiceFollowActive || v.inFlight || !blob || blob.size < 800) return;
      v.inFlight = true;
      try {
        const pw = (this._scriptData?.words || []).slice(this._currentWordIdx, this._currentWordIdx + 18).map((w) => w.raw).join(" ");
        const text = await CORE.voiceSidecar.transcribeBlob(endpoint, blob, s.dictationLanguage || "", pw);
        v.failCount = 0;
        if (this._vad === v && !this._closed && this.voiceFollowActive && text) this._applySpokenTranscript(text, { interim: false });
      } catch (_) {
        if (++v.failCount >= 2 && this._vad === v && !this._closed && this.voiceFollowActive) epFail();
      } finally { v.inFlight = false; }
    };
    const startSlice = () => {
      if (this._vad !== v || this._closed || !this.voiceFollowActive) return;
      const chunks = []; let mr;
      try { mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
      catch (_) { return epFail(); }
      v.mr = mr; v.spokeInSlice = !v.an;
      mr.ondataavailable = (ev) => ev.data?.size > 0 && chunks.push(ev.data);
      mr.onstop = () => { if (this._vad !== v || this._closed || !this.voiceFollowActive) return; if (v.spokeInSlice && chunks.length) sendSlice(new Blob(chunks, { type: mime || "audio/webm" })); startSlice(); };
      mr.start();
      v.sliceTimer = setTimeout(() => { if (this._vad === v && mr.state !== "inactive") try { mr.stop(); } catch (_) {} }, 1700);
    };
    startSlice();
    if (v.an && v.buf) {
      const meterLoop = (ts) => {
        if (this._vad !== v || this._closed || !this.voiceFollowActive) return;
        const dt = v.last ? Math.min(100, ts - v.last) : 16; v.last = ts;
        v.an.getFloatTimeDomainData(v.buf);
        const st = CORE.tpVoiceGateStep(v.gate, calcRms(v.buf), dt);
        if (st.speaking) v.spokeInSlice = true;
        this._paintMeter(st.level, st.speaking);
        v.raf = requestAnimationFrame(meterLoop);
      };
      v.raf = requestAnimationFrame(meterLoop);
    }
  };

  P._micBlocked = function () {
    this._setStatusPill("fallback", "Microphone blocked", isMac() ? "Allow Obsidian in System Settings › Privacy & Security › Microphone, then press V again" : "Allow microphone access for Obsidian, then press V again");
    if (this._sheetEl && !this._sheetOpen) {
      const note = this._sheetEl.querySelector(".at-tp-sheet-note");
      if (note) note.setText(this.voiceStatusTitle);
    }
  };

  P.startVoicePace = async function () {
    const runId = this._beginVoiceMode("pace", "Listening…", "Voice pace: scrolls while you speak, holds when you pause");
    const rig = await this._openMicRig(runId, "pace", true);
    if (!rig) return;
    const { stream, ctx, src, an } = rig;
    const v = { stream, ctx, src, an, buf: new Float32Array(an.fftSize), gate: CORE.tpCreateVoiceGate(), raf: 0, last: 0, vel: 0, speaking: null };
    this._vad = v;
    const primaryTrack = stream.getAudioTracks?.()[0];
    if (primaryTrack) {
      primaryTrack.onended = () => {
        if (this._vad !== v || this._closed) return;
        this.stopVoiceFollow(true);
        this._setStatusPill("fallback", "Microphone disconnected", "Reconnect a microphone and press V to resume");
      };
    }
    this._armImmersion();
    const loop = (ts) => {
      if (this._vad !== v || this._closed || !this.voiceFollowActive) return;
      const dt = v.last ? Math.min(100, ts - v.last) : 16; v.last = ts;
      v.an.getFloatTimeDomainData(v.buf);
      const st = CORE.tpVoiceGateStep(v.gate, calcRms(v.buf), dt);
      this._paintMeter(st.level, st.speaking);
      if (!st.calibrating) {
        const target = st.speaking ? 1 : 0;
        v.vel += (target - v.vel) * Math.min(1, dt / (st.speaking ? 140 : 280));
        if (st.speaking !== v.speaking) {
          v.speaking = st.speaking;
          this.modalEl?.toggleClass("is-voice-paused", !st.speaking);
          this._setStatusPill(st.speaking ? "locked" : "listening", st.speaking ? "Following your voice" : "Paused · waiting for you");
        }
        if (v.vel > 0.01 && this._wordEls.length) {
          const rec = this._scriptData.words[Math.min(this._wordEls.length - 1, Math.floor(this._wordFloat))];
          const cad = rec?.hasPauseCueAfter ? 0.45 : rec?.isSentenceEnd ? 0.7 : 1;
          this._wordFloat += (this.wpm / 60) * cad * v.vel * (dt / 1000);
          const idx = Math.min(this._wordEls.length - 1, Math.floor(this._wordFloat));
          if (idx !== this._currentWordIdx) {
            this._applyWordHighlight(idx);
            this._scrollToWord(idx, false);
          }
          if (this._wordFloat >= this._wordEls.length - 0.05) {
            this.stopVoiceFollow(true);
            this._setStatusPill("auto", "Finished", "You reached the end. Press R to go back to the top");
            return;
          }
        }
      }
      v.raf = requestAnimationFrame(loop);
    };
    v.raf = requestAnimationFrame(loop);
  };

  P.stopVoiceFollow = function (silent = false) {
    this._vadRunId = (this._vadRunId || 0) + 1;
    const v = this._vad;
    this._vad = null;
    if (v) {
      if (v.sidecarSession) {
        try { v.sidecarSession.destroy(); } catch (_) {}
      }
      cancelAnimationFrame(v.raf);
      if (v.sliceTimer) clearTimeout(v.sliceTimer);
      try {
        if (v.mr && v.mr.state !== "inactive") v.mr.stop();
      } catch (_) {}
      try {
        v.stream?.getTracks?.().forEach((t) => {
          t.onended = null;
          t.stop();
        });
      } catch (_) {}
      try {
        v.src?.disconnect();
      } catch (_) {}
      try {
        v.an?.disconnect();
      } catch (_) {}
      try {
        v.ctx?.close();
      } catch (_) {}
    }
    this.voiceMode = null;
    this.modalEl?.removeClass("is-voice-paused");
    this._paintMeter?.(0, false);
    const r = base.stopVoice.call(this, silent);
    this._armImmersion?.();
    return r;
  };

  P.startAutoPlay = function () {
    this.modalEl?.removeClass("is-tp-paused");
    const r = base.startAutoPlay.call(this);
    this._armImmersion();
    return r;
  };

  P.stopScroll = function () {
    const wasPlaying = this.playing;
    const r = base.stopScroll.call(this);
    if (this._stageMode && wasPlaying && !this.voiceFollowActive) {
      this.modalEl?.addClass("is-tp-paused");
    }
    this._armImmersion?.();
    return r;
  };

  P.resetToTop = function () {
    this._fillEl = null;
    this._ctxLine = -1;
    this.modalEl?.removeClass("is-tp-paused");
    const r = base.resetToTop.call(this);
    if (this._stageMode && this._wordEls.length > 0) {
      requestAnimationFrame(() => this._scrollToWord(0, true));
    }
    return r;
  };

  P.handleKey = function (e) {
    if (this._stageMode && !e.metaKey && !e.ctrlKey && !e.altKey) {
      this._armImmersion();
      const tag = (e.target?.tagName || "").toUpperCase();
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable;
      if (e.key === "Escape" && this._sheetOpen) {
        e.preventDefault();
        e.stopPropagation();
        this._toggleSheet(false);
        return;
      }
      if (!typing && (e.key === "?" || e.key === "/")) {
        e.preventDefault();
        this._toggleSheet();
        return;
      }
      if (!typing && (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_")) {
        e.preventDefault();
        this.adjustFontSize(e.key === "+" || e.key === "=" ? 4 : -4);
        return;
      }
      if (!typing && (e.key === "m" || e.key === "M")) {
        e.preventDefault();
        this._mirrorBtn?.click();
        return;
      }
    }
    return base.handleKey.call(this, e);
  };

  P.onClose = function () {
    clearTimeout(this._immT);
    if (this.view?.plugin?._activeTeleprompter === this) this.view.plugin._activeTeleprompter = null;
    if (this._manualScrollRaf) {
      cancelAnimationFrame(this._manualScrollRaf);
      this._manualScrollRaf = 0;
    }
    this.stopVoiceFollow(true);
    this.modalEl?.removeClass("is-tp-stage", "is-immersed", "is-voice-paused", "is-tp-paused");
    return base.onClose.call(this);
  };
})();
