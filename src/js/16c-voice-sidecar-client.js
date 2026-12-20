/* ==========================================================================
   THE ATELIER — Local Voice Sidecar Client (16c-voice-sidecar-client.js)
   Mobile-safe HTTP + WebSocket client for 127.0.0.1:<port>
   ========================================================================== */
(() => {
  const hc = new Map(), sp = new Map(), memOv = new Map(), J = JSON.stringify, S = String, E = (m) => new Error(m), F = Object.freeze;
  const { max, min, round, floor, sqrt } = Math, gt = globalThis;
  const q = (f) => { try { return f(); } catch (_) {} };
  const LOCAL_KEY = "atelier-voice-device-v1";
  const isSafeVoiceHostUrl = (raw) => {
    const u = S(raw || "").trim();
    if (!u) return false;
    try {
      const p = new URL(u);
      if (p.protocol === "https:") return true;
      if (p.protocol !== "http:") return false;
      return /^(127\.0\.0\.1|localhost|\[::1\]|::1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})$/i.test(p.hostname);
    } catch (_) { return false; }
  };
  const portOf = (v) => max(1024, min(65535, floor(Number(v && typeof v === "object" ? v.port ?? v.dictationSidecarPort ?? v.settings?.dictationSidecarPort : v) || 8178)));
  const np = (p) => { const s = S(p || "").trim(); return s ? (s[0] === "/" ? s : `/${s}`) : ""; };
  const hostFrom = (o) => {
    const raw = o && typeof o === "object" ? (o.remoteHost ?? o.dictationRemoteHost ?? o.settings?.dictationRemoteHost) : "";
    return isSafeVoiceHostUrl(raw) ? S(raw).trim().replace(/\/+$/, "") : "";
  };
  const tokFrom = (o) => S((o && typeof o === "object" ? (o.token ?? o.dictationRemoteToken ?? o.settings?.dictationRemoteToken) : "") || "").trim();
  const getBaseUrl = (v) => hostFrom(v) || `http://127.0.0.1:${portOf(v)}`;
  const url = (pr, d, a = d, b) => {
    const n = typeof a === "number", opt = n ? b : (b !== undefined ? b : a), pth = np(n ? (typeof b === "string" && b ? b : d) : (typeof a === "string" ? a : d)), rh = hostFrom(opt);
    return rh ? `${pr === "ws" ? rh.replace(/^http/i, "ws") : rh}${pth}` : `${pr}://127.0.0.1:${portOf(n ? a : opt)}${pth}`;
  };
  const getHttpUrl = (a = "", b) => url("http", "", a, b);
  const getWsUrl = (a = "/v1/audio/stream", b) => {
    const base = url("ws", "/v1/audio/stream", a, b), tok = tokFrom(typeof a === "object" ? a : b);
    return tok ? `${base}${base.includes("?") ? "&" : "?"}token=${encodeURIComponent(tok)}` : base;
  };

  function float32ToPcm16(inp) {
    if (!inp?.length) return new Int16Array(0);
    const out = new Int16Array(inp.length);
    for (let i = 0; i < inp.length; i++) { const s = max(-1, min(1, Number(inp[i]) || 0)); out[i] = round(s * (s < 0 ? 32768 : 32767)); }
    return out;
  }

  function downsampleFloat32(inp, inR, outR = 16000) {
    if (!inp?.length) return new Float32Array(0);
    const ir = Number(inR) || 0, or = Number(outR) || 16000, src = inp instanceof Float32Array ? inp : new Float32Array(inp);
    if (ir <= 0 || ir === or) return src;
    const r = ir / or, n = max(1, floor(src.length / r)), out = new Float32Array(n);
    if (ir < or) {
      for (let i = 0; i < n; i++) { const p = i * r, k = floor(p), a = src[k] || 0; out[i] = a + ((src[min(src.length - 1, k + 1)] || a) - a) * (p - k); }
      return out;
    }
    for (let i = 0, o = 0; i < n; i++) {
      const nx = min(src.length, round((i + 1) * r)); let s = 0;
      for (let j = o; j < nx; j++) s += src[j];
      out[i] = nx > o ? s / (nx - o) : 0; o = nx;
    }
    return out;
  }

  function encodePcm16Wav(pcm16, sr = 16000) {
    const view = pcm16 instanceof Int16Array ? pcm16 : new Int16Array(pcm16?.buffer || pcm16 || 0);
    const dataLen = view.byteLength, out = new Uint8Array(44 + dataLen), dv = new DataView(out.buffer);
    const ws = (off, str) => { for (let i = 0; i < str.length; i++) out[off + i] = str.charCodeAt(i); };
    ws(0, "RIFF"); dv.setUint32(4, 36 + dataLen, true); ws(8, "WAVEfmt "); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true);
    dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    ws(36, "data"); dv.setUint32(40, dataLen, true);
    out.set(new Uint8Array(view.buffer, view.byteOffset, dataLen), 44);
    return out;
  }

  async function blobToWavBlob(blob, targetRate = 16000) {
    if (!blob || /wav/i.test(S(blob.type || ""))) return blob;
    const AC = gt.window?.AudioContext || gt.window?.webkitAudioContext;
    if (!AC || typeof blob.arrayBuffer !== "function") return blob;
    let ctx = null;
    try {
      ctx = new AC();
      const raw = await blob.arrayBuffer(), ab = await ctx.decodeAudioData(raw.slice(0));
      const len = ab.length, ch = max(1, ab.numberOfChannels), mono = new Float32Array(len);
      for (let c = 0; c < ch; c++) { const d = ab.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[i] / ch; }
      return new Blob([encodePcm16Wav(float32ToPcm16(downsampleFloat32(mono, ab.sampleRate || targetRate, targetRate)), targetRate)], { type: "audio/wav" });
    } catch (_) { return blob; } finally { q(() => ctx?.close()); }
  }

  const PRIVACY_BLOG_URL = typeof ATELIER_PRIVACY_BLOG_URL !== "undefined" ? ATELIER_PRIVACY_BLOG_URL : "https://shop.irakozehornet.com/blog/how-atelier-works-and-privacy";
  const MS_PFX = "moonshine-ai/moonshine-";
  const MODEL_CATALOG = Object.fromEntries([
    ["moonshine", [[`${MS_PFX}streaming-medium`, "Moonshine Streaming Medium"], [`${MS_PFX}streaming-small`, "Moonshine Streaming Small"], [`${MS_PFX}streaming-tiny`, "Moonshine Streaming Tiny"], [`${MS_PFX}base`, "Moonshine Base"]]],
    ["parakeet", [["nvidia/parakeet-tdt-0.6b-v2", "Parakeet TDT 0.6B v2"], ["nvidia/parakeet-tdt-0.6b-v3", "Parakeet TDT 0.6B v3"]]],
    ["whisper", [["openai/whisper-large-v3-turbo", "Whisper Large v3 Turbo"], ["distil-whisper/distil-large-v3", "Distil Whisper Large v3"], ["openai/whisper-small", "Whisper Small"]]],
  ].map(([k, a]) => [k, a.map(([id, label]) => ({ id, label }))]));

  const MODEL_STRENGTH_TIERS = F([
    [1, "Featherweight", "Fastest", "~50 MB", "moonshine", `${MS_PFX}streaming-tiny`, "Low-RAM streaming"],
    [2, "Light Studio", "Light", "~120 MB", "moonshine", `${MS_PFX}streaming-small`, "Low battery & crisp"],
    [3, "Balanced Studio", "Recommended", "~240 MB", "moonshine", `${MS_PFX}streaming-medium`, "Everyday streaming"],
    [4, "High Accuracy", "Pro", "~600 MB", "parakeet", "nvidia/parakeet-tdt-0.6b-v2", "High accuracy English"],
    [5, "Maximum Power", "Heaviest", "~1.5 GB", "whisper", "openai/whisper-large-v3-turbo", "Top multilingual"],
  ].map(([level, label, tag, size, engine, model, note]) => F({ level, label, tag, size, engine, model, note })));

  const getStrengthTier = (lvl) => MODEL_STRENGTH_TIERS[max(1, min(5, round(Number(lvl) || 3))) - 1];

  function inferStrengthLevel(s = {}) {
    const hit = MODEL_STRENGTH_TIERS.find((t) => t.model === resolveActiveModel(s));
    if (hit) return hit.level;
    const raw = Math.round(Number(s?.dictationModelStrength));
    return Number.isFinite(raw) && raw >= 1 && raw <= 5 ? raw : s?.dictationSidecarEngine === "whisper" ? 5 : s?.dictationSidecarEngine === "parakeet" ? 4 : 3;
  }

  function resolveActiveModel(s = {}, eng) {
    const e = ["moonshine", "parakeet", "whisper"].includes(S(eng || s?.dictationSidecarEngine)) ? S(eng || s?.dictationSidecarEngine) : "moonshine";
    const cust = s?.dictationUseCustomModel ? S(s?.dictationCustomModel || "").trim() : "";
    if (cust) return cust;
    const pick = S(s?.dictationModel || "").trim(), list = MODEL_CATALOG[e] || MODEL_CATALOG.moonshine;
    return list.some((m) => m.id === pick) ? pick : list[0].id;
  }

  const isMobilePlatform = (o = {}) => {
    if (typeof o.isMobile === "boolean") return o.isMobile;
    const pl = typeof obsidianMod !== "undefined" && obsidianMod?.Platform, nv = gt.navigator;
    return !!(pl?.isIosApp || pl?.isAndroidApp || (nv && /iPhone|iPad|iPod|Android/i.test(nv.userAgent || "")));
  };

  function detectDeviceProfile(o = {}) {
    const hw = o.hw && typeof o.hw === "object" ? o.hw : null, mob = isMobilePlatform(o), nos = q(() => require("os")), nv = gt.navigator;
    const plt = nv ? S((nv.platform || "") + (nv.userAgent || "")) : "";
    const os = S(o.os || hw?.os || (nos ? nos.platform().replace("win32", "windows") : /Win/i.test(plt) ? "windows" : /Mac|iPhone|iPad/i.test(plt) ? "darwin" : "linux")).toLowerCase();
    const arch = S(o.arch || hw?.arch || nos?.arch?.() || (/arm64|aarch64/i.test(plt) ? "arm64" : "x86_64")).toLowerCase();
    const ramGb = Number(o.ramGb ?? hw?.ram_gb ?? (nos ? round(nos.totalmem() / 1073741824) : Number(nv?.deviceMemory) || 0));
    return { os, arch, ramGb, isMobile: mob, isAppleSilicon: !!(o.isAppleSilicon ?? hw?.is_apple_silicon ?? (!mob && os === "darwin" && /arm64|aarch64/.test(arch))), hasCuda: !!(o.hasCuda ?? hw?.has_cuda), gpuVramGb: Number(o.gpuVramGb ?? hw?.gpu_vram_gb ?? 0), label: mob ? "Mobile" : os === "darwin" ? "Mac" : "PC" };
  }

  function recommendVoiceProfile(spec = {}, o = {}) {
    const d = spec && typeof spec === "object" ? spec : detectDeviceProfile(o);
    const t = getStrengthTier(d.hasCuda && d.gpuVramGb >= 8 ? 4 : d.isMobile || (d.ramGb > 0 && d.ramGb < 10) ? 2 : 3), m = !!d.isMobile;
    return { strengthLevel: t.level, engine: t.engine, model: t.model, useCustomModel: false, teleprompterBackend: m ? "auto" : "sidecar", disableCameraDefault: m, disableDwellDefault: m, useRemoteBridge: m, reason: t.note };
  }

  const OV_KEYS = "dictationSidecarEngine dictationModel dictationModelStrength dictationUseCustomModel dictationCustomModel dictationDeviceProfile dictationUseSidecar dictationRemoteHost dictationRemoteToken teleprompterVoiceBackend".split(" ");
  const ls = () => { try { return typeof localStorage !== "undefined" ? (localStorage.getItem(LOCAL_KEY), localStorage) : null; } catch (_) { return null; } };
  function readDeviceVoiceOverride() {
    try {
      const l = ls(), raw = l ? l.getItem(LOCAL_KEY) : memOv.get(LOCAL_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === "object" ? obj : {};
    } catch (_) { return {}; }
  }
  function writeDeviceVoiceOverride(patch = {}) {
    const next = { ...readDeviceVoiceOverride() };
    for (const k of OV_KEYS) if (patch[k] !== undefined) next[k] = patch[k];
    try { const l = ls(), str = J(next); l ? l.setItem(LOCAL_KEY, str) : memOv.set(LOCAL_KEY, str); } catch (_) {}
    return next;
  }
  function clearDeviceVoiceOverride() {
    try { const l = ls(); l ? l.removeItem(LOCAL_KEY) : memOv.delete(LOCAL_KEY); } catch (_) {}
  }
  function getEffectiveVoiceSettings(settings = {}, opts = {}) {
    const s = settings && typeof settings === "object" ? settings : {};
    const ov = s.dictationSyncDeviceProfile ? {} : readDeviceVoiceOverride();
    const merged = { ...s, ...ov };
    const mob = isMobilePlatform(opts);
    const rh = isSafeVoiceHostUrl(merged.dictationRemoteHost) ? S(merged.dictationRemoteHost).trim() : "";
    merged.dictationRemoteHost = rh;
    merged.isMobilePlatform = mob;
    merged.mobileNoBridge = Boolean(mob && !rh);
    return merged;
  }

  const mkH = (p, d, err) => {
    const ok = Boolean(d?.ok), r = { ok, online: ok, engine: S(d?.engine || ""), model: S(d?.model || ""), streaming: Boolean(d?.streaming), ready: Boolean(d?.ready), available_engines: Array.isArray(d?.available_engines) ? d.available_engines : [], version: S(d?.version || "") };
    if (err) r.error = S(err);
    return hc.set(p, { ...r, ts: Date.now() }), r;
  };

  const fj = async (p, path, init = {}, o = {}) => {
    const fn = o?.fetchImpl || (typeof fetch === "function" ? fetch : null);
    if (!fn) throw E("no fetch");
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    const rh = hostFrom(o), tok = tokFrom(o);
    const ms = Math.max(300, Number(o?.timeoutMs) || (rh ? 900 : 1500));
    const t = ac ? setTimeout(() => q(() => ac.abort()), ms) : null;
    const hdrs = { ...(init.headers || {}) };
    if (tok && !hdrs.Authorization) hdrs.Authorization = `Bearer ${tok}`;
    try { const r = await fn(getHttpUrl(path, { port: p, remoteHost: rh }), { ...init, headers: hdrs, ...(ac ? { signal: ac.signal } : {}) }); if (!r.ok) throw E(`HTTP ${r.status}`); return await r.json(); }
    finally { if (t) clearTimeout(t); }
  };
  const postJ = (p, path, body, o) => fj(p, path, { method: "POST", headers: { "Content-Type": "application/json" }, body: J(body) }, o);

  async function checkHealth(o = {}) {
    const p = portOf(o), key = hostFrom(o) || p;
    try { return mkH(key, await fj(p, "/health", { method: "GET" }, o)); }
    catch (e) { return mkH(key, null, e?.message || "offline"); }
  }

  async function switchEngine(engine, o = {}) {
    const p = portOf(o), key = hostFrom(o) || p, b = { engine: S(engine || "moonshine") };
    if (o?.model) b.model = S(o.model);
    if (o?.language !== undefined) b.language = S(o.language || "");
    try {
      const d = await postJ(p, "/v1/config", b, o);
      mkH(key, { ...(hc.get(key) || {}), ok: true, engine: d?.engine || b.engine, model: d?.model || "" });
      return { ok: Boolean(d?.ok ?? true), engine: d?.engine || b.engine, model: d?.model || "", language: d?.language || "" };
    } catch (e) { return { ok: false, error: S(e?.message || "failed") }; }
  }

  async function transcribeBlob(ep, blob, lang = "", prompt = "", opts = {}) {
    const up = await blobToWavBlob(blob);
    const isWav = /wav/i.test(S(up?.type || ""));
    const fd = new FormData();
    fd.append("file", up, isWav ? "audio.wav" : "audio.webm");
    fd.append("model", S(opts?.model || opts?.engine || "whisper-1"));
    if (lang) fd.append("language", lang);
    if (prompt) fd.append("prompt", prompt);
    const hdrs = {}, tok = tokFrom(opts);
    if (tok) hdrs.Authorization = `Bearer ${tok}`;
    const r = await fetch(ep, { method: "POST", body: fd, headers: hdrs });
    if (!r.ok) {
      let msg = "";
      try { const txt = await r.text(), j = JSON.parse(txt); msg = j?.error?.message || j?.message || ""; } catch (_) {}
      throw new Error(msg ? `HTTP ${r.status}: ${msg}` : `HTTP ${r.status}`);
    }
    return String(r.headers.get("content-type") || "").includes("json") ? (await r.json())?.text || "" : await r.text();
  }

  async function startLocalSidecar(o = {}) {
    const p = portOf(o), cur = await checkHealth({ port: p, timeoutMs: 900, fetchImpl: o?.fetchImpl });
    if (cur.ok) return { ...cur, alreadyRunning: true };
    if (sp.has(p)) return sp.get(p);
    const run = (async () => {
      const fail = (m) => mkH(p, null, m);
      let cp, pm, fs;
      try { cp = require("child_process"); pm = require("path"); fs = require("fs"); } catch (_) { return fail("Desktop required"); }
      const ad = o?.plugin?.app?.vault?.adapter || o?.app?.vault?.adapter, base = o?.basePath || ad?.basePath || ad?.getBasePath?.() || "";
      if (!cp?.spawn || !pm || !fs || !base) return fail("No path");
      const win = typeof process !== "undefined" && process.platform === "win32";
      const scr = pm.join(String(base), "3-resources", "Integrations", "voice-sidecar", win ? "start-voice-sidecar.ps1" : "start-voice-sidecar.sh");
      if (!fs.existsSync(scr)) return fail("No launcher");
      const ex = [win ? "-Port" : "--port", String(p)];
      if (o?.engine) ex.push(win ? "-Engine" : "--engine", String(o.engine));
      if (o?.model) ex.push(win ? "-Model" : "--model", String(o.model));
      if (o?.mock) ex.push(win ? "-Mock" : "--mock");
      let se = "", details = "";
      try {
        const ch = cp.spawn(win ? "powershell.exe" : "/bin/bash", win ? ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", scr, ...ex] : [scr, ...ex], { cwd: pm.dirname(scr), detached: !win, stdio: ["ignore","ignore","pipe"], windowsHide: true });
        ch.stderr?.on("data",chunk => { details = (details + chunk.toString()).slice(-1800); });
        ch.stderr?.unref?.();
        ch.on?.("close",code => {
          se = "Speech launcher stopped (exit " + code + "). " + (details.trim().split(/\r?\n/).filter(Boolean).slice(-4).join(" ") || "Check Python and the speech service port.");
        });
        ch.on?.("error", (e) => { se = S(e?.message || "err"); }); ch.unref?.();
      } catch (e) { return fail(e?.message || "Spawn fail"); }
      for (const end = Date.now() + Math.max(2000, Number(o?.timeoutMs) || 45000); Date.now() < end;) {
        if (se) return fail(se);
        await new Promise((r) => setTimeout(r, 250));
        const pr = await checkHealth({ port: p, timeoutMs: 800, fetchImpl: o?.fetchImpl });
        if (pr.ok) return { ...pr, started: true };
      }
      return fail("Speech engine did not start on port " + p + ". Check Python and retry. " + details.trim().slice(-300));
    })();
    sp.set(p, run);
    try { return await run; } finally { sp.delete(p); }
  }

  const stopT = (s) => q(() => s?.getTracks().forEach((t) => t.stop()));
  function createStreamSession(o = {}) {
    const wsUrl = getWsUrl("/v1/audio/stream", o), owns = !o.stream;
    let ws = null, st = o.stream || null, ctx, src, pr, gn, rd = null, dead = false, stopd = false, stT = null, awT = 0, cbC = false, gotAudio = false, pcmQ = [], qLen = 0;
    const flushPcm = () => {
      if (!qLen || ws?.readyState !== 1) return;
      const out = new Int16Array(qLen); let off = 0;
      for (const c of pcmQ) { out.set(c, off); off += c.length; }
      pcmQ.length = qLen = 0; q(() => ws.send(out.buffer));
    };
    const clean = (closeWs = true) => {
      clearTimeout(awT); awT = 0;
      try { rd?.cancel(); } catch (_) {} rd = null;
      if (closeWs && stT) { clearTimeout(stT); stT = null; }
      if (pr) { q(() => { pr.onaudioprocess = null; }); }
      for (const x of [pr, gn, src]) q(() => x.disconnect());
      q(() => ctx.close()); pr = gn = src = ctx = null;
      if (owns && st) { stopT(st); st = null; }
      if (closeWs && ws) { const s = ws; ws = null; q(() => s.readyState < 2 && s.close()); }
    };
    const tx = (buf, sr) => {
      if (dead || stopd || ws?.readyState !== 1 || !buf?.length) return;
      gotAudio = true; clearTimeout(awT);
      if (o.onLevel) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; o.onLevel(sqrt(s / buf.length)); }
      const pcm = float32ToPcm16(downsampleFloat32(buf, sr, 16000));
      if (pcm.length) { pcmQ.push(pcm); qLen += pcm.length; if (qLen >= 800) flushPcm(); }
    };
    const startCtx = () => {
      const AC = gt.window?.AudioContext || gt.window?.webkitAudioContext;
      if (!AC) throw E("No AudioContext");
      ctx = new AC(); if (ctx.state === "suspended") ctx.resume?.().catch(() => {});
      src = ctx.createMediaStreamSource(st); gn = ctx.createGain(); gn.gain.value = 1e-6; gn.connect(ctx.destination);
      const sc = ctx.createScriptProcessor(4096, 1, 1); sc.onaudioprocess = (e) => tx(e?.inputBuffer?.getChannelData?.(0), ctx.sampleRate);
      src.connect(sc); sc.connect(gn); pr = sc; q(() => ctx.resume?.());
    };
    const startA = async () => {
      const nv = gt.navigator;
      if (!st) {
        if (!nv?.mediaDevices?.getUserMedia) throw E("No mic");
        const aud = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
        try {
          const devs = await nv.mediaDevices.enumerateDevices?.();
          const bi = devs?.find?.((d) => d.kind === "audioinput" && /macbook|built-in/i.test(d.label) && !/iphone|boom/i.test(d.label));
          if (bi?.deviceId) aud.deviceId = { ideal: bi.deviceId };
        } catch (_) {}
        st = await nv.mediaDevices.getUserMedia({ audio: aud });
      }
      if (dead || stopd) return clean();
      const at = st.getAudioTracks?.()[0];
      if (at && typeof MediaStreamTrackProcessor === "function") {
        try {
          const r = new MediaStreamTrackProcessor({ track: at }).readable.getReader();
          rd = r;
          (async () => {
            while (!dead && !stopd && rd === r) {
              const { value: ad, done } = await r.read();
              if (done || !ad) break;
              try {
                const n = ad.numberOfFrames;
                if (n > 0) { const f = new Float32Array(n); ad.copyTo(f, { planeIndex: 0, format: "f32-planar" }); tx(f, ad.sampleRate || 48000); }
              } finally { ad.close?.(); }
            }
          })().catch(() => {});
          awT = setTimeout(() => { if (!dead && !stopd && !gotAudio) { q(() => rd?.cancel()); rd = null; try { startCtx(); } catch (_) {} } }, 1200);
          return;
        } catch (_) {}
      }
      startCtx();
    };
    const ready = new Promise((res, rej) => {
      const Ws = o.WebSocketImpl || (typeof WebSocket === "function" ? WebSocket : null);
      if (!Ws) return rej(E("No WS"));
      let done = false; const fail = (e) => { if (!done) { done = true; rej(e); } };
      try { ws = new Ws(wsUrl); ws.binaryType = "arraybuffer"; } catch (e) { return rej(e); }
      ws.onopen = () => {
        if (dead) return clean(), fail(E("Destroyed"));
        const stMsg = { type: "start", sample_rate: 16000, format: "pcm16", engine: S(o.engine || "moonshine"), language: S(o.language || ""), prompt: S(o.prompt || "") };
        if (o.model) stMsg.model = S(o.model);
        q(() => ws.send(J(stMsg)));
        startA().then(() => { if (!done) { done = true; res(); } }, (e) => { clean(); fail(e); });
      };
      ws.onmessage = (ev) => {
        if (dead) return;
        let m; try { m = JSON.parse(S(ev?.data || "{}")); } catch (_) { return; }
        if (m?.type === "ready") o.onReady?.(m);
        else if (m?.type === "interim") o.onInterim?.(S(m.text || ""), m);
        else if (m?.type === "final") { o.onFinal?.(S(m.text || ""), m); if (stopd) clean(); }
        else if (m?.type === "error") o.onError?.(S(m.message || "Error"), m);
      };
      ws.onerror = () => { const e = E("WS error"); if (!done) fail(e); else if (!dead && !stopd) o.onError?.(e.message, e); };
      ws.onclose = (ev) => { clean(false); ws = null; fail(E("WS closed")); if (!cbC) { cbC = true; o.onClose?.(ev); } };
    });
    ready.catch((e) => { if (!dead && !stopd) o.onError?.(S(e?.message || "Failed"), e); });
    return {
      ready, isOpen: () => !dead && ws?.readyState === 1,
      sendPrompt: (p) => (!dead && !stopd && ws?.readyState === 1 ? (q(() => ws.send(J({ type: "prompt", prompt: S(p || "") }))), true) : false),
      stop() { if (!dead && !stopd) { stopd = true; clean(false); if (ws?.readyState === 1) { flushPcm(); q(() => ws.send(J({ type: "stop" }))); stT = setTimeout(() => clean(), 20000); } else { pcmQ.length = qLen = 0; clean(); } } },
      destroy() { if (!dead) { dead = stopd = true; clean(); } },
    };
  }

  async function getInstallStatus(o = {}) {
    try { return await fj(portOf(o), "/v1/install/status", { method: "GET" }, o); }
    catch (e) { return { ok: false, error: S(e?.message || "offline") }; }
  }

  // Match GestureAssets.missing in server.py without starting the engine.
  function handDirectory() {
    const path = require("path");
    return process.env.ATELIER_VOICE_MEDIAPIPE_DIR || path.join(require("os").homedir(), ".cache", "atelier-voice", "mediapipe");
  }
  async function localHandAssets(face = false) {
    const fs = require("fs").promises, path = require("path");
    const dir = handDirectory();
    const files = ["vision_bundle.mjs", face ? "face_landmarker.task" : "gesture_recognizer.task",
      "wasm/vision_wasm_internal.js", "wasm/vision_wasm_internal.wasm",
      "wasm/vision_wasm_nosimd_internal.js", "wasm/vision_wasm_nosimd_internal.wasm"];
    const missing = (await Promise.all(files.map(async name => {
      try {
        const file = await fs.stat(path.join(dir, name));
        return file.isFile() && file.size >= 1024 ? null : name;
      } catch (e) {
        if (e.code === "ENOENT") return name;
        throw e;
      }
    }))).filter(Boolean);
    return { installed: !missing.length, missing };
  }

  async function downloadWindowsHands(progress, face = false) {
    const fs = require("fs").promises, path = require("path"), dir = handDirectory();
    const { missing } = await localHandAssets(face);
    const pkg = "@mediapipe/tasks-vision@0.10.14/";
    for (const [i, name] of missing.entries()) {
      progress?.({message:"Downloading " + name, progress:Math.round(i*100/missing.length)});
      const urls = name.endsWith(".task")
        ? face ? ["https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"] : ["https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task"]
        : ["https://cdn.jsdelivr.net/npm/" + pkg + name, "https://unpkg.com/" + pkg + name];
      let bytes, failure;
      for (const url of urls) {
        let timer;
        try {
          const response = await Promise.race([obsidianMod.requestUrl({url,throw:false}),
            new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Timed out")),60000);})]);
          if (response.status !== 200) throw Error("HTTP " + response.status);
          const data = new Uint8Array(response.arrayBuffer);
          const prefix = new TextDecoder().decode(data.subarray(0,80)).trimStart();
          if (data.length < 1024 || prefix.startsWith("<") ||
              (name.endsWith(".wasm") && !prefix.startsWith("\x00asm")) ||
              (name.endsWith(".task") && !prefix.includes("PK"))) throw Error("Invalid file");
          bytes = data;
          break;
        } catch (e) { failure = e.message; }
        finally { clearTimeout(timer); }
      }
      if (!bytes) return {ok:false,error:name + " failed to download (" + failure + "). Retry to resume."};
      const file = path.join(dir,name), temp = file + (face ? ".face-" : ".hand-") + Date.now();
      await fs.mkdir(path.dirname(file), {recursive:true});
      try { await fs.writeFile(temp, bytes); await fs.rename(temp,file); }
      finally { await fs.unlink(temp).catch(()=>{}); }
    }
    const status = await localHandAssets(face);
    return {ok:status.installed,status};
  }

  async function getGestureStatus(o = {}) {
    try { return await fj(portOf(o), "/v1/gestures/status", { method: "GET" }, { ...o, timeoutMs: o.timeoutMs || 2500 }); }
    catch (e) { return { ok: false, installed: false, error: S(e?.message || "offline") }; }
  }
  async function installGestures(o = {}) {
    const p = portOf(o), prog = (j) => q(() => o.onProgress?.(j));
    try { await postJ(p, "/v1/gestures/install", {}, { ...o, timeoutMs: 8000 }); }
    catch (e) { const j = { status: "error", progress: 0, message: S(e?.message || "offline") }; prog(j); return { ok: false, error: j.message, job: j }; }
    for (let end = Date.now() + Math.max(5000, Number(o.timeoutMs) || 300000); Date.now() < end;) {
      await new Promise((r) => setTimeout(r, o.pollMs || 700));
      const st = await getGestureStatus(o), job = st?.job;
      if (job) prog(job);
      if (st?.installed && job?.status !== "running") return { ok: true, job, status: st };
      if (job?.status === "error") return { ok: false, error: job.message || "Download failed", job };
    }
    return { ok: false, error: "Download timed out" };
  }

  const cd = (p, cls, text) => p.createDiv(text ? { cls, text } : { cls });
  const cs = (p, cls, text) => p.createSpan(text ? { cls, text } : { cls });
  const ce = (p, t, o) => p.createEl(t, o);
  const on = (n, ev, fn) => n.addEventListener(ev, fn);

  async function installModel(o = {}) {
    const p = portOf(o), rh = hostFrom(o), tok = tokFrom(o), eng = S(o.engine || o.plugin?.settings?.dictationSidecarEngine || "moonshine");
    const mod = S(o.model || resolveActiveModel(o.plugin?.settings, eng)).trim(), base = { port: p, remoteHost: rh, token: tok, fetchImpl: o.fetchImpl };
    const prog = (j) => q(() => o.onProgress?.(j));
    const failJ = (msg) => { const j = { status: "error", stage: "error", progress: 0, engine: eng, model: mod, message: S(msg || "Install failed") }; prog(j); return { ok: false, error: j.message, job: j }; };
    prog({ status: "running", stage: "starting", progress: 8, engine: eng, model: mod, message: "Starting local speech engine…" });
    let h = await checkHealth({ ...base, timeoutMs: 1200 });
    if (!h.ok && !rh) h = await startLocalSidecar({ ...base, engine: eng, model: mod, plugin: o.plugin, mock: o.mock });
    if (!h.ok) return failJ(h.error || "Sidecar offline");
    let jobId;
    const mismatch = j => (j?.engine && j.engine !== eng) || (j?.model && j.model !== mod) || (jobId && j?.id && j.id !== jobId);
    try {
      const res = await postJ(p, "/v1/install", { engine: eng, model: mod }, { ...o, ...base, timeoutMs: 8000 });
      if (mismatch(res?.job)) return failJ("Another speech model is installing. Wait for it to finish, then retry.");
      jobId = res?.job?.id;
      if (res?.job) prog(res.job);
    } catch (e) { return failJ("Could not start the speech download. " + e.message); }
    const started = Date.now(), limit = max(5000, Number(o.timeoutMs) || 300000);
    const end = started + limit, stepMs = o.pollMs || (o.mock ? 80 : 1000);
    const timingKey = "atelier.voice.install.duration." + eng + "." + mod;
    const previous = Number(q(() => gt.localStorage.getItem(timingKey)));
    let lastContact = started, lastProgress = 0, estimate = previous > 0 ? started + previous : 0;
    while (Date.now() < end) {
      await new Promise((r) => setTimeout(r, min(stepMs,end-Date.now())));
      if (end-Date.now() < 300) break;
      const job = (await getInstallStatus({ ...base, timeoutMs: min(2500,end-Date.now()) }))?.job;
      if (!job) {
        if (Date.now() - lastContact > 60000) return failJ("Lost contact with the speech engine. Retry to reconnect to the download.");
        continue;
      }
      if (mismatch(job)) return failJ("The active speech download changed. Retry your selected model.");
      lastContact = Date.now();
      if (job.status === "running") {
        // The server reports milestones, not byte counts. Recalculate on changes
        // and never present the timeout deadline as the completion estimate.
        const pct = Number(job.progress);
        if (pct > lastProgress && pct >= 10 && pct < 100) {
          const projected = (lastContact-started)*100/pct;
          estimate = started + (previous > 0 ? (previous+projected)/2 : projected);
          lastProgress = pct;
        }
        const seconds = Math.ceil((estimate-lastContact)/1000);
        const eta = seconds > 0 ? "Estimated time left ~" + floor(seconds/60) + ":" + S(seconds%60).padStart(2,"0")
          : estimate ? "Updating estimate..." : "Estimating time left...";
        prog({...job, message:(job.message || "Installing") + "  " + eta});
      } else prog(job);
      if (job.status === "ready") {
        if (!o.mock && lastContact-started >= 5000) q(() => gt.localStorage.setItem(timingKey,S(lastContact-started)));
        return { ok: true, job, health: await checkHealth({ ...base, timeoutMs: 1500 }) };
      }
      if (job.status === "error") return { ok: false, error: job.message || "Install failed", job };
    }
    return failJ("Setup timed out after " + round(limit/60000) + " minutes. The download may still be running. Retry to reconnect.");
  }

  const voiceSidecar = {
    PRIVACY_BLOG_URL, MODEL_CATALOG, MODEL_STRENGTH_TIERS, isSafeVoiceHostUrl, resolveActiveModel,
    getStrengthTier, inferStrengthLevel, encodePcm16Wav, blobToWavBlob,
    detectDeviceProfile, recommendVoiceProfile,
    readDeviceVoiceOverride, writeDeviceVoiceOverride, clearDeviceVoiceOverride, getEffectiveVoiceSettings,
    getBaseUrl, getHttpUrl, getWsUrl, checkHealth, switchEngine,
    transcribeBlob, startLocalSidecar, getInstallStatus, installModel, getGestureStatus, installGestures, float32ToPcm16, downsampleFloat32, createStreamSession,
    mountStrengthWidget(parent, s, pl, hooks = {}) {
      const wrap = cd(parent, "at-voice-strength-block"), head = cd(wrap, "at-voice-strength-head");
      cs(head, "at-voice-pop-title", "Model strength");
      const badge = cs(head, "at-voice-pop-badge"), sl = ce(wrap, "input", { cls: "at-voice-strength-slider", attr: { type: "range", min: "1", max: "5", step: "1", "aria-label": "Model strength" } });
      sl.value = S(inferStrengthLevel(s));
      const ends = cd(wrap, "at-voice-strength-ends");
      cs(ends, "", "← Lighter & Faster"); cs(ends, "", "Stronger & More Accurate →");
      const sub = cd(wrap, "at-voice-strength-sub");
      const paint = (cu = Boolean(s?.dictationUseCustomModel)) => {
        const t = getStrengthTier(sl.value); sl.disabled = cu;
        badge.textContent = cu ? "Custom" : `${t.label} · ${t.size}`;
        sub.textContent = cu ? (S(s?.dictationCustomModel || "").trim() || "Custom model") : `${t.model} — ${t.note}`;
      };
      on(sl, "input", () => { paint(); hooks.onInput?.(sl.value); });
      on(sl, "change", async () => { const t = await pl?.applyModelStrength?.(sl.value); paint(); hooks.onChange?.(t); });
      return paint(), { wrap, slider: sl, paint };
    },
  };
  if (typeof CORE !== "undefined" && CORE) CORE.voiceSidecar = voiceSidecar;

  if (typeof AtelierHomePlugin !== "undefined" && AtelierHomePlugin.prototype) {
    const sync = (p, r) => { p._sidecarHealth = r; p._dictCtrl?.syncSidecarUi?.(); if (typeof window !== "undefined" && typeof CustomEvent === "function") q(() => window.dispatchEvent(new CustomEvent("atelier:dictation-state", { detail: p.getDictationStatus?.() || {} }))); return r; };
    const eff = (p) => getEffectiveVoiceSettings(p.settings || {});
    const cOpt = (s, x) => ({ port: s.dictationSidecarPort, remoteHost: s.dictationRemoteHost, token: s.dictationRemoteToken, ...x });
    const P = AtelierHomePlugin.prototype;
    P.checkVoiceSidecarHealth = async function () { return sync(this, await voiceSidecar.checkHealth(cOpt(eff(this)))); };
    P.startVoiceSidecar = async function (o = {}) {
      const s = eff(this), eng = s.dictationSidecarEngine || "moonshine";
      return s.mobileNoBridge ? sync(this, { ok: false, online: false, error: "Mobile uses LAN bridge" }) : sync(this, await voiceSidecar.startLocalSidecar({ port: s.dictationSidecarPort, engine: eng, model: resolveActiveModel(s, eng), plugin: this, mock: o?.mock }));
    };
    P.setVoiceSidecarEngine = async function (eng) {
      const s = eff(this), next = ["moonshine", "parakeet", "whisper"].includes(S(eng)) ? S(eng) : "moonshine";
      if (this.settings) { this.settings.dictationSidecarEngine = next; if (!this.settings.dictationSyncDeviceProfile) writeDeviceVoiceOverride({ dictationSidecarEngine: next }); this.saveSettings?.().catch?.(() => {}); }
      const r = await voiceSidecar.switchEngine(next, cOpt(s, { model: resolveActiveModel(s, next), language: s.dictationLanguage || "" }));
      if (r.ok) this._sidecarHealth = { ...(this._sidecarHealth || {}), ok: true, online: true, engine: r.engine, model: r.model };
      return sync(this, this._sidecarHealth || r), r;
    };
    P.readHandAssets = async function (face = false) {
      if (!AT_IS_WIN || !(await localHandAssets(face)).installed) return null;
      const fs = require("fs").promises, path = require("path"), dir = handDirectory();
      return Promise.all(["vision_bundle.mjs","wasm/vision_wasm_internal.js","wasm/vision_wasm_internal.wasm",face ? "face_landmarker.task" : "gesture_recognizer.task"]
        .map(name => fs.readFile(path.join(dir,name))));
    };
    P.getFaceStatus = () => localHandAssets(true);
    P.installFaceModel = function (o = {}) {
      if (!this._faceInstall) this._faceInstall = downloadWindowsHands(o.onProgress, true)
        .then(result => { if (result.ok) this._camCtrl?.restartVision?.(); return result; })
        .finally(()=>{ this._faceInstall = null; });
      return this._faceInstall;
    };
    P.getGestureStatus = async function () {
      if (!AT_IS_WIN) return getGestureStatus(cOpt(eff(this), {}));
      try { return await localHandAssets(); }
      catch { return {error:"Cannot read local hand model files"}; }
    };
    P.installGestureModel = async function (o = {}) {
      if (AT_IS_WIN) {
        if (!this._handInstall) this._handInstall = downloadWindowsHands(o.onProgress)
          .then(result => { if (result.ok) this._camCtrl?.restartVision?.(); return result; })
          .finally(()=>{ this._handInstall = null; });
        return this._handInstall;
      }
      const r = await installGestures(cOpt(eff(this), {onProgress:o.onProgress}));
      typeof Notice === "function" && o.notice !== false && new Notice(r.ok ? "Hand-gesture AI downloaded." : `Hand AI download failed: ${r.error}`, 4000);
      this.syncCameraGestures?.();
      return r;
    };
    P.installVoiceModel = async function (o = {}) {
      const s = eff(this), eng = S(o.engine || s.dictationSidecarEngine || "moonshine"), mod = S(o.model || resolveActiveModel(s, eng));
      const r = await installModel(cOpt(s, { engine: eng, model: mod, plugin: this, onProgress: o.onProgress, mock: o.mock, fetchImpl: o.fetchImpl }));
      if (r.health) sync(this, r.health);
      return r;
    };
    P.applyModelStrength = async function (lvl) {
      const t = getStrengthTier(lvl), patch = { dictationModelStrength: t.level, dictationSidecarEngine: t.engine, dictationModel: t.model, dictationUseCustomModel: false };
      if (this.settings) { !this.settings.dictationSyncDeviceProfile && writeDeviceVoiceOverride(patch); Object.assign(this.settings, patch); await this.saveSettings?.(); }
      if (this._sidecarHealth?.ok) await this.setVoiceSidecarEngine?.(t.engine);
      return sync(this, this._sidecarHealth || { ok: false }), t;
    };
    P.applyRecommendedVoiceProfile = async function (spec = {}) { const r = recommendVoiceProfile(spec); await this.applyModelStrength(r.strengthLevel); return r; };

    const mkModal = () => typeof Modal === "function" ? class extends Modal {} : null;
    P.openHowItWorksModal = function () {
      const Base = mkModal(); if (!Base) return;
      const m = new Base(this.app);
      m.onOpen = () => {
        const el = m.contentEl; el.empty?.(); m.modalEl?.addClass?.("atelier-modal", "at-privacy-modal");
        ce(el, "h3", { cls: "at-privacy-title", text: "How Atelier Works & Privacy" });
        const list = cd(el, "at-privacy-list");
        for (const [t, d] of [
          ["Local-First", "Notes stay in your vault; strength stays per device."],
          ["On-Device Speech", "Runs locally (Moonshine, Parakeet, Whisper, custom, or LAN)."],
          ["Camera Privacy", "Strict opt-in; frames stay in RAM only, never saved or sent."],
          ["Zero Telemetry", "Voice commands & gestures run locally."],
        ]) { const it = cd(list, "at-privacy-item"); cd(it, "at-privacy-item-title", t); cd(it, "at-privacy-item-desc", d); }
        const foot = cd(el, "at-voice-setup-actions");
        ce(foot, "a", { cls: "at-privacy-blog-link", text: "Full guide: shop.irakozehornet.com ↗", attr: { href: PRIVACY_BLOG_URL, target: "_blank", rel: "noopener noreferrer" } });
        on(ce(foot, "button", { cls: "at-voice-status-btn", text: "Close", attr: { type: "button" } }), "click", () => m.close());
      };
      m.open();
    };

    P.openVoiceInstallModal = function (opts = {}) {
      const Base = mkModal(); if (!Base) return;
      const pl = this, s = pl.settings || (pl.settings = {}), m = new Base(pl.app);
      m.onOpen = () => {
        const el = m.contentEl; el.empty?.(); m.modalEl?.addClass?.("atelier-modal", "at-voice-setup-modal");
        ce(el, "h3", { cls: "at-privacy-title", text: "Local Speech Setup" });
        const steps = cd(el, "at-voice-setup-steps"), stEls = ["1. Strength", "2. Download", "3. Ready"].map((t) => cs(steps, "at-voice-setup-step", t));
        const setStep = (idx) => stEls.forEach((n, i) => { n.classList.toggle("is-active", i === idx); n.classList.toggle("is-done", i < idx); });
        setStep(0);
        const mob = isMobilePlatform() && !isSafeVoiceHostUrl(s.dictationRemoteHost), sw = voiceSidecar.mountStrengthWidget(el, s, pl);
        const custWrap = cd(el, "at-voice-setup-custom"), custChk = ce(custWrap, "input", { attr: { type: "checkbox", id: "at-voice-cust-chk" } });
        custChk.checked = !!s.dictationUseCustomModel;
        ce(custWrap, "label", { text: "Custom model or path", attr: { for: "at-voice-cust-chk" } });
        const custInp = ce(el, "input", { cls: "at-voice-setup-input", attr: { type: "text", placeholder: "org/model or /path", value: S(s.dictationCustomModel || "") } });
        const syncCust = () => { const cu = !!custChk.checked; custInp.style.display = cu ? "" : "none"; sw.paint(cu); };
        on(custChk, "change", async () => { s.dictationUseCustomModel = !!custChk.checked; !s.dictationSyncDeviceProfile && writeDeviceVoiceOverride({ dictationUseCustomModel: s.dictationUseCustomModel }); await pl.saveSettings?.(); syncCust(); });
        on(custInp, "input", () => { s.dictationCustomModel = S(custInp.value || "").trim(); !s.dictationSyncDeviceProfile && writeDeviceVoiceOverride({ dictationCustomModel: s.dictationCustomModel }); pl.saveSettings?.(); syncCust(); });
        syncCust();
        const progWrap = cd(el, "at-voice-prog-wrap"), progFill = cd(cd(progWrap, "at-voice-prog-track"), "at-voice-prog-fill");
        const progMsg = cd(progWrap, "at-voice-prog-msg", mob ? "Mobile speech or LAN bridge." : "Downloads selected model.");
        const acts = cd(el, "at-voice-setup-actions"), mkB = (c, t, at, fn) => { const b = ce(acts, "button", { cls: c, text: t, attr: { type: "button", ...at } }); on(b, "click", fn); return b; };
        let ready = false;
        const goBtn = mkB("at-voice-status-btn is-primary", mob ? "Use Mobile Speech" : "Install & Download", { "data-action": "voice-install-go" }, async () => {
          if (mob || ready) {
            m.close();
            if (opts.onReady) return opts.onReady();
            return pl.toggleGlobalDictation?.();
          }
          goBtn.disabled = sw.slider.disabled = custChk.disabled = custInp.disabled = true;
          setStep(1);
          try {
          if (!custChk.checked) await pl.applyModelStrength(sw.slider.value);
          const eng = s.dictationSidecarEngine || "moonshine";
          const res = await pl.installVoiceModel({ engine: eng, model: resolveActiveModel(s, eng), mock: opts.mock, onProgress: (j) => { progFill.style.width = `${max(0, min(100, Number(j?.progress) || 0))}%`; progMsg.textContent = S(j?.message || "Working…"); j?.status === "ready" && setStep(2); } });
          if (res?.ok) { ready = true; setStep(2); progFill.style.width = "100%"; progMsg.textContent = `Ready (${res.job?.model || resolveActiveModel(s)})`; goBtn.textContent = "Start Dictating"; }
          else { setStep(0); progMsg.textContent = S(res?.error || "Sidecar offline."); }
          } catch (err) {
            setStep(0);
            progMsg.textContent = S(err?.message || "Speech setup failed.");
          } finally {
            goBtn.disabled = false;
            sw.slider.disabled = custChk.disabled = custInp.disabled = ready;
            if (!ready) { goBtn.textContent = "Retry"; syncCust(); }
          }
        });
        mkB("at-voice-status-btn", "Skip", {}, () => { m.close(); opts.onSkip?.(); });
        mkB("at-voice-status-btn", "How it works →", {}, () => pl.openHowItWorksModal?.());
      };
      m.open();
    };
  }
})();
