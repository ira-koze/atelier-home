/* THE ATELIER — Accessibility Gestures & Camera Controller (16d-accessibility-gestures.js) */
(() => {
  const mkMap = (s, k) => Object.freeze(Object.fromEntries(s.split(";").map((r) => { const [n, id, label, v] = r.split("|"); return [n, { id, label, [k]: v }]; })));
  const MOUSE_GESTURE_ACTIONS = mkMap("left|prev-tab|Prev tab|←;right|next-tab|Next tab|→;up|scroll-up|Scroll up|↑;down|scroll-down|Scroll down|↓;up-down|toggle-dictation|Dictation|↕;down-up|toggle-dictation|Dictation|↕;left-right|open-spotlight|Spotlight|↔", "symbol");
  const CAMERA_GESTURE_ACTIONS = mkMap("open_palm|pause-voice|Pause voice|hand;pinch|confirm|Confirm|hand;thumbs_up|confirm|Confirm|hand;victory|toggle-dictation|Dictate|hand;nod_down|scroll-down|Scroll down|head;nod_up|scroll-up|Scroll up|head;turn_left|prev-tab|Prev tab|head;turn_right|next-tab|Next tab|head;wink_left|none|Left wink|face;wink_right|none|Right wink|face;raise_brows|none|Raised eyebrows|face;smile|none|Smile|face;mouth_open|none|Open mouth|face", "kind");
  const { min, max, abs, hypot: hyp } = Math;
  const pt = (p) => { if (!p) return null; const x = +(p[0] ?? p.x), y = +(p[1] ?? p.y); return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null; };
  function classifyMouseStroke(points, opts = {}) {
    const pts = Array.isArray(points) ? points.map(pt).filter(Boolean) : [];
    if (pts.length < 2) return null;
    const minD = +opts.minDistance > 0 ? +opts.minDistance : 28, step = +opts.stepSize > 0 ? +opts.stepSize : max(14, minD * 0.55);
    const segs = []; let dist = 0, span = 0, p0 = pts[0], a = p0;
    const push = (dx, dy, l) => {
      const d = abs(dx) >= abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      segs.length && segs[segs.length - 1].d === d ? (segs[segs.length - 1].l += l) : segs.push({ d, l });
    };
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], q = pts[i - 1], dx = p.x - a.x, dy = p.y - a.y, l = hyp(dx, dy);
      dist += hyp(p.x - q.x, p.y - q.y); span = max(span, hyp(p.x - p0.x, p.y - p0.y));
      l >= step && (push(dx, dy, l), (a = p));
    }
    if (dist < minD || span < minD * 0.65) return null;
    const last = pts[pts.length - 1], dx = last.x - a.x, dy = last.y - a.y, tl = hyp(dx, dy);
    (tl >= step * 0.65 || (!segs.length && tl >= minD * 0.5)) && push(dx, dy, tl);
    if (!segs.length) return null;
    const pair = segs.length === 2 ? `${segs[0].d}-${segs[1].d}` : "";
    return segs.length === 1 ? segs[0].d : /^(up-down|down-up|left-right)$/.test(pair) ? pair : segs.reduce((x, y) => y.l > x.l ? y : x).d;
  }
  // Sample by distance so speed, scale and screen position don't determine a match.
  function strokeTemplate(points) {
    const p = Array.isArray(points) ? points.map(pt).filter(Boolean) : [];
    if (p.length < 2) return null;
    const length = [0];
    for (let i=1;i<p.length;i++) length.push(length[i-1]+hyp(p[i].x-p[i-1].x,p[i].y-p[i-1].y));
    const total = length[length.length-1];
    if (total < 28) return null;
    const samples = [];
    for (let i=0,j=1;i<32;i++) {
      const d = total*i/31;
      while (j<p.length-1 && length[j]<d) j++;
      const a=p[j-1], b=p[j], f=(d-length[j-1])/(length[j]-length[j-1] || 1);
      samples.push([a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f]);
    }
    const xs=samples.map(p=>p[0]), ys=samples.map(p=>p[1]);
    const left=min(...xs), top=min(...ys);
    const scale=max(max(...xs)-left,max(...ys)-top);
    if (scale < 18) return null;
    return samples.map(([x,y])=>[Math.round((x-left)*100/scale),Math.round((y-top)*100/scale)]);
  }
  function matchStroke(template,bindings,skip="") {
    if (!template) return null;
    let best=null, distance=11;
    const compare = (key,ref) => {
      if (!Array.isArray(ref) || ref.length!==32 || key===skip) return;
      let error=0;
      for (let i=0;i<32;i++) {
        if (!Array.isArray(ref[i])) return;
        error+=hyp(template[i][0]-ref[i][0],template[i][1]-ref[i][1]);
      }
      if (error/32 < distance) { distance=error/32; best=key; }
    };
    for (const [key,b] of Object.entries(bindings || {})) if (key.startsWith("stroke-")) compare(key,b?.stroke);
    return best;
  }
  const reservedShapes = Object.fromEntries(Object.keys(MOUSE_GESTURE_ACTIONS).map(key=>{
    const points=[[0,0]];
    for (const d of key.split("-")) {
      const [x,y]=points[points.length-1];
      points.push([x+(d==="right"?100:d==="left"?-100:0),y+(d==="down"?100:d==="up"?-100:0)]);
    }
    return ["stroke-"+key,{stroke:strokeTemplate(points)}];
  }));
  function strokeConflict(template,bindings,skip) {
    const reserved=matchStroke(template,reservedShapes);
    return reserved ? reserved.slice(7) : matchStroke(template,bindings,skip);
  }
  function recognizeStroke(points,bindings) {
    if (bindings && Object.keys(bindings).some(k=>k.startsWith("stroke-"))) {
      const template=strokeTemplate(points);
      const key=matchStroke(template,bindings);
      if (key && !matchStroke(template,reservedShapes)) return key;
    }
    return classifyMouseStroke(points);
  }
  const computeDwellProgress = (e, d = 900) => min(1, max(0, +e || 0) / max(100, +d || 900));
  const isWithinDwellRadius = (o, c, r = 14) => { const a = pt(o), b = pt(c); return !!(a && b && hyp(b.x - a.x, b.y - a.y) <= max(1, +r || 14)); };
  function classifyHandLandmarks(landmarks) {
    const lm = Array.isArray(landmarks) && landmarks.length >= 21 ? landmarks.slice(0, 21).map(pt) : null;
    if (!lm || lm.some((p) => !p)) return null;
    const s = hyp(lm[9].x - lm[0].x, lm[9].y - lm[0].y);
    if (!Number.isFinite(s) || s < 1e-4) return null;
    const d = (a, b) => hyp(lm[a].x - lm[b].x, lm[a].y - lm[b].y) / s;
    const [i, m, r, p] = [8, 12, 16, 20].map((t) => d(t, 0) > d(t - 2, 0) * 1.12);
    const th = d(4, 17) > d(3, 17) * 1.06 && d(4, 5) > 0.35, pd = d(4, 8);
    if (pd < 0.38 && (m || r || p || d(8, 0) > d(5, 0) * 1.05)) return "pinch";
    if (i && m && r && p && th && pd >= 0.42) return "open_palm";
    if (i && m && !r && !p && d(8, 12) > 0.2) return "victory";
    return th && !i && !m && !r && !p && lm[4].y < lm[2].y - s * 0.2 ? "thumbs_up" : null;
  }
  function classifyHeadPose(pose, o = {}) {
    if (!pose || typeof pose !== "object") return null;
    const ax = (a, b, ta, tb) => abs(a) < ta && abs(b) < tb ? null : abs(a) / ta >= abs(b) / tb ? (a > 0 ? "nod_down" : "nod_up") : b < 0 ? "turn_left" : "turn_right";
    if (Number.isFinite(+pose.pitch) || Number.isFinite(+pose.yaw)) return ax(+pose.pitch || 0, +pose.yaw || 0, +o.pitchThreshold > 0 ? +o.pitchThreshold : 12, +o.yawThreshold > 0 ? +o.yawThreshold : 14);
    if (Number.isFinite(+pose.dx) || Number.isFinite(+pose.dy)) { const t = +o.offsetThreshold > 0 ? +o.offsetThreshold : 0.14; return ax(+pose.dy || 0, +pose.dx || 0, t, t); }
    return null;
  }
  function createGestureDebouncer(cooldownMs = 750) {
    const cd = max(50, +cooldownMs || 750); let ts = -Infinity, name = null;
    return { canTrigger: (g, n = Date.now()) => !!(g && n - ts >= cd), shouldTrigger: (g, n = Date.now()) => g && n - ts >= cd ? ((ts = n), (name = g), true) : false, reset: () => { ts = -Infinity; name = null; }, lastGesture: () => name };
  }
  const GESTURE_ACTION_OPTIONS = Object.freeze(
    "toggle-dictation|Toggle Dictation;open-spotlight|Open Spotlight;prev-tab|Prev Tab;next-tab|Next Tab;scroll-up|Scroll Up;scroll-down|Scroll Down;pause-voice|Pause Voice;confirm|Confirm / Click;nav|Go to Space;command|Run Obsidian Command;insert|Insert Text Snippet;none|Disabled"
      .split(";").map((r) => { const [id, label] = r.split("|"); return { id, label }; })
  );
  function resolveGestureBinding(g, custom = null) {
    const c = custom && typeof custom === "object" ? custom[g] : null;
    if (c && typeof c === "object" && c.action) {
      const act = String(c.action), opt = GESTURE_ACTION_OPTIONS.find((o) => o.id === act);
      return { action: act, value: String(c.value || ""), label: String(c.label || opt?.label || act) };
    }
    const def = MOUSE_GESTURE_ACTIONS[g] || CAMERA_GESTURE_ACTIONS[g];
    return def ? { action: def.id, value: "", label: def.label, symbol: def.symbol, kind: def.kind } : { action: "confirm", value: "", label: String(g || "") };
  }
  function createFaceTracker() {
    let neutral, candidate, since, armed, frames;
    const reset = () => { neutral = candidate = null; frames = 0; armed = false; since = 0; };
    reset();
    const sample = (face, time) => {
      if (!face) { reset(); return null; }
      const {yaw,pitch,expression:b = {}} = face;
      if (frames < 5) {
        if (!neutral || Math.abs(yaw-neutral.yaw)>6 || Math.abs(pitch-neutral.pitch)>6) {
          neutral = {yaw,pitch}; frames = 0;
        }
        if (++frames === 5) armed = true;
        return null;
      }
      const left = b.eyeBlinkLeft || 0, right = b.eyeBlinkRight || 0;
      const g = left > .72 && right < .25 ? "wink_left"
        : right > .72 && left < .25 ? "wink_right"
        : left > .45 || right > .45 ? null
        : b.browInnerUp > .72 ? "raise_brows"
        : Math.min(b.mouthSmileLeft,b.mouthSmileRight) > .7 ? "smile"
        : b.jawOpen > .65 ? "mouth_open"
        : classifyHeadPose({yaw:yaw-neutral.yaw,pitch:pitch-neutral.pitch});
      if (candidate !== g) { candidate = g; since = time; return null; }
      if (!g && left < .3 && right < .3 && time-since >= 300) armed = true;
      if (g && armed && time-since >= 450) { armed = false; return g; }
      return null;
    };
    return {sample, reset};
  }
  const gesturesCore = { createFaceTracker, strokeTemplate, strokeConflict, recognizeStroke, MOUSE_GESTURE_ACTIONS, CAMERA_GESTURE_ACTIONS, GESTURE_ACTION_OPTIONS, resolveGestureBinding, classifyMouseStroke, computeDwellProgress, isWithinDwellRadius, classifyHandLandmarks, classifyHeadPose, createGestureDebouncer };
  typeof CORE !== "undefined" && CORE && (CORE.gesturesCore = gesturesCore);
  if (typeof AtelierHomePlugin === "undefined") return;
  AtelierHomePlugin.gesturesCore = gesturesCore;
  const P = AtelierHomePlugin.prototype;
  if (!P) return;

  const VS = typeof VIEW_TYPE_ATELIER !== "undefined" ? VIEW_TYPE_ATELIER : "atelier-studio";
  const DWELL = "button,a[href],input,textarea,select,[role=button],[role=tab],[role=switch],[contenteditable=true],.at-nav-pill,.at-action-btn,.clickable-icon";
  const VIS = "is-visible", doc = typeof document !== "undefined" ? document : null, win = typeof window !== "undefined" ? window : null, nav = typeof navigator !== "undefined" ? navigator : null;
  const mk = (c, h) => { const e = doc.createElement("div"); e.className = c; h && (e.innerHTML = h); return e; };
  const mount = (cur, c, h) => cur?.isConnected ? cur : doc.body.appendChild(mk(c, h));
  const cl = (e, k, v) => e?.classList.toggle(k, v), qs = (s) => doc?.querySelector(s), onEv = (t, ev, fn, o) => t?.addEventListener?.(ev, fn, o);
  const posEl = (e, x, y) => { e.style.left = `${x | 0}px`; e.style.top = `${y | 0}px`; };
  const q = (f) => { try { return f(); } catch (_) {} };
  const emit = (pl) => q(() => win?.dispatchEvent(new CustomEvent("atelier:a11y-state", { detail: pl.getAccessibilityStatus() })));
  const studio = (pl) => { const ws = pl?.app?.workspace; return ws?.activeLeaf?.view?.getViewType?.() === VS ? ws.activeLeaf.view : ws?.getLeavesOfType?.(VS)?.[0]?.view || null; };

  function runGesture(pl, g, src, origin) {
    pl._a11yLastGesture = g;
    const b = resolveGestureBinding(g, pl?.settings?.customGestureBindings);
    if (b.action === "none") return;
    const v = studio(pl), act = b.action, val = b.value, cmd = (id) => pl?.app?.commands?.executeCommandById?.(id);
    act === "toggle-dictation" ? pl.toggleGlobalDictation?.()
      : act === "open-spotlight" ? (v?.openCommandPalette ? v.openCommandPalette("") : pl.activateStudioView ? pl.activateStudioView(null, true).then((s) => s?.openCommandPalette?.("")) : cmd("command-palette:open"))
      : act === "nav" ? (val === "@settings" ? (pl?.app?.setting?.open?.(), pl?.app?.setting?.openTabById?.("atelier-home")) : pl?.activateStudioView?.(val || "overview", true))
      : act === "command" ? val && cmd(val)
      : act === "insert" ? (() => {
          const a = doc?.activeElement;
          if (!a || !val) return;
          if ("value" in a) { a.setRangeText?.(val, a.selectionStart ?? a.value.length, a.selectionEnd ?? a.value.length, "end"); a.dispatchEvent(new Event("input", { bubbles: true })); }
          else if (a.isContentEditable) try { doc.execCommand("insertText", false, val); } catch (_) {}
        })()
      : act === "prev-tab" || act === "next-tab" ? (() => {
          const d = act === "prev-tab" ? -1 : 1, t = v?._getOrderedStudioTabs?.().map((x) => x[0]);
          t?.length > 1 && v.navigateToTab ? v.navigateToTab(t[(max(0, t.indexOf(v.activeTab)) + d + t.length) % t.length], { origin: "bar" }) : cmd(d < 0 ? "app:go-back" : "app:go-forward");
        })()
      : act === "scroll-up" || act === "scroll-down" ? (() => {
          let el = origin || doc.activeElement;
          while (el && el !== doc.body && !(el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(win.getComputedStyle(el).overflowY))) el = el.parentElement;
          if (!el || el === doc.body) el = qs(".workspace-leaf.mod-active .cm-scroller,.workspace-leaf.mod-active .at-stage-scroll,.workspace-leaf.mod-active .markdown-preview-view") || v?.contentEl || qs(".view-content");
          el?.scrollBy?.({top:(act==="scroll-down"?1:-1)*max(180,Math.round(el.clientHeight*.65)),behavior:"smooth"});
        })()
      : act === "pause-voice" ? (pl._dictCtrl?.active && pl._dictCtrl.stop?.(), qs(".at-tp-modal .is-playing,.at-tp-modal .at-tp-voice-btn.active")?.click())
      : (() => { const a = doc?.activeElement; a && a !== doc.body && a.matches?.(DWELL) ? a.click() : pl.toggleGlobalDictation?.(); })();
    emit(pl); src === "mouse" && pl.playSound?.("click");
  }

  function makeMouseCtrl(pl) {
    if (!doc) return null;
    const C = 87.96, cfg = () => pl.settings || {}, ac = typeof AbortController === "function" ? new AbortController() : null, sig = ac ? { signal: ac.signal } : {};
    const on = (ev, fn, opt = sig) => win.addEventListener(ev, fn, {...opt,capture:true});
    let st = null, ctxUntil = 0, ov = null, path = null, badge = null, dO = null, dEl = null, dLast = null, dCorner = false, dTs = 0, dRaf = 0, dRing = null, dC = null;
    const cancelDwell = (clr) => { dRaf && cancelAnimationFrame(dRaf); dRaf = 0; cl(dRing, VIS, false); dC?.setAttribute("stroke-dashoffset", C); dO = dEl = null; dCorner = false; clr && (dLast = null); };
    const stepDwell = () => {
      if (!dO || !cfg().enableDwellClick) return cancelDwell();
      const p = computeDwellProgress(performance.now() - dTs, max(400, min(2000, +cfg().dwellClickMs || 900)));
      dC?.setAttribute("stroke-dashoffset", (C * (1 - p)).toFixed(2));
      if (p < 1) return (dRaf = requestAnimationFrame(stepDwell));
      const el = dEl, corner = dCorner; cancelDwell(); dLast = corner ? "corner" : el;
      corner ? pl.toggleGlobalDictation?.() : el?.isConnected && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable ? el.focus() : el.click());
    };
    const cancelStroke = () => {
      st = null;
      cl(ov,VIS,false);
      path?.setAttribute("d","");
    };
    const startStroke = e => {
      if (e.target?.closest?.(".at-stroke-editor")) return;
      if (!cfg().enableMouseGestures || e.button !== (cfg().mouseGestureButton === "middle" ? 1 : 2)) return;
      if (e.pointerType && e.pointerType !== "mouse") return;
      if (e.button === 1 && e.cancelable) e.preventDefault();
      if (st && e.type === "mousedown" && st.button === e.button) return;
      cancelDwell(true);
      cancelStroke();
      ctxUntil = 0;
      st = {button:e.button, origin:e.target, pts:[{x:e.clientX,y:e.clientY}], dist:0, lx:e.clientX, ly:e.clientY};
    };
    on("pointerdown",startStroke);
    on("mousedown",startStroke);
    const moveStroke = e => {
      if (!st) return;
      if (!cfg().enableMouseGestures || (e.isTrusted && !(e.buttons & (st.button===1 ? 4 : 2)))) return cancelStroke();
      const x=e.clientX,y=e.clientY, seg=hyp(x-st.lx,y-st.ly);
      if (seg < 3) return;
      st.dist+=seg; st.lx=x; st.ly=y; st.pts.push({x,y});
      if (st.pts.length > 256) st.pts = st.pts.filter((_,i)=>i%2===0);
      if (st.dist < 10) return;
      ov = mount(ov,"at-mgest-overlay","<svg class='at-mgest-svg'><path class='at-mgest-path'/></svg><div class='at-mgest-badge'></div>");
      path ||= ov.querySelector(".at-mgest-path"); badge ||= ov.lastChild;
      cl(ov,VIS,true);
      path.setAttribute("d","M"+st.pts.map(p=>(p.x|0)+" "+(p.y|0)).join("L"));
      const g=recognizeStroke(st.pts,cfg().customGestureBindings);
      const b=g && resolveGestureBinding(g,cfg().customGestureBindings);
      const label=b ? (MOUSE_GESTURE_ACTIONS[g]?.symbol || cfg().customGestureBindings[g]?.name || "Stroke")+" "+b.label : "Keep dragging";
      if (badge.textContent!==label) badge.textContent=label;
      posEl(badge,min(win.innerWidth-160,max(12,x+14)),min(win.innerHeight-40,max(12,y-14)));
    };
    on("pointermove",moveStroke);
    on("mousemove", (e) => {
      const x = e.clientX, y = e.clientY, cf = cfg();
      if (st) return moveStroke(e);
      if (e.target?.closest?.(".at-stroke-editor")) return cancelDwell(true);
      if (cf.enableDwellClick && !win?.matchMedia?.("(pointer: coarse)")?.matches) {
        const pos = { x, y };
        if (dO && isWithinDwellRadius(dO, pos, 14)) return;
        cancelDwell();
        const corner = x <= 24 && y >= innerHeight - 24, hit = corner ? null : doc.elementFromPoint(x, y)?.closest?.(DWELL);
        if ((!corner && (!hit || hit.closest?.(".at-mgest-overlay,.at-dwell-ring"))) || (corner && dLast === "corner") || (!corner && hit === dLast)) { !corner && !hit && (dLast = null); return; }
        dLast = null; dO = pos; dEl = hit; dCorner = corner; dTs = performance.now();
        dRing = mount(dRing, "at-dwell-ring", "<svg class=at-dwell-svg viewBox='0 0 36 36'><circle class=at-dwell-circle cx=18 cy=18 r=14 stroke-dasharray=87.96 stroke-dashoffset=87.96 /></svg>");
        dC ||= dRing.querySelector(".at-dwell-circle");
        posEl(dRing, x - 18, y - 18); cl(dRing, VIS, true); dRaf = requestAnimationFrame(stepDwell);
      }
    }, { ...sig, passive: true });
    const finishStroke = e => {
      if (!st || e.button !== st.button) return;
      const stroke=st;
      stroke.pts.push({x:e.clientX,y:e.clientY});
      const g=recognizeStroke(stroke.pts,cfg().customGestureBindings);
      cancelStroke();
      if (!g || !cfg().enableMouseGestures) return;
      ctxUntil=Date.now()+350;
      if (e.cancelable) e.preventDefault();
      runGesture(pl,g,"mouse",stroke.origin);
    };
    on("pointerup",finishStroke);
    on("mouseup",finishStroke);
    const suppressMenu = e => {
      if (Date.now()<ctxUntil || (st && classifyMouseStroke(st.pts))) {
        e.preventDefault(); e.stopImmediatePropagation();
      }
    };
    on("contextmenu",suppressMenu);
    on("auxclick",suppressMenu);
    on("pointercancel",cancelStroke);
    on("blur",e=>{if (e.target===win) { cancelStroke(); cancelDwell(true); }});
    on("keydown",e=>{if (e.key==="Escape" && st) {ctxUntil=Date.now()+350;cancelStroke();}});
    return { destroy() { cancelDwell(true); try { ac?.abort(); } catch (_) {} ov?.remove(); dRing?.remove(); } };
  }

  function makeCamCtrl(pl) {
    if (!nav || !doc) return null;
    const W = 80, H = 60, cfg = () => pl.settings || {}, db = createGestureDebouncer(900);
    const windows = typeof AT_IS_WIN !== "undefined" ? AT_IS_WIN : typeof process !== "undefined" && process.platform === "win32";
    const useBridge = AT_IS_MAC && !obsidianMod.Platform?.isMobile;
    let mounted = true, active = false, stream = null, off = null, ctx = null, luma = null, cx = 0.5, cy = 0.5, timer = 0, fbT = 0, wdT = 0, detT = 0;
    let playing = false, gotLive = false, curDevId = "", curLabel = "", bridgeWs = null, bridgeLive = false, brT = 0;

    const pill = mount(null, "at-cam-pill is-visible", "<span class=at-cam-dot></span><span class=at-cam-label>Starting…</span><button type=button class=at-cam-btn>Preview</button><button type=button class=at-cam-btn>Off</button><button type=button class=at-cam-btn title=\"Camera privacy\">?</button>");
    const prev = mount(null, "at-cam-preview", ""), mkEl = (t, c) => { const e = doc.createElement(t); e.className = c; return e; };
    const vid = mkEl("video", "at-cam-video"), cvs = mkEl("canvas", "at-cam-canvas"), camMsg = mkEl("span", "at-cam-preview-msg");
    vid.muted = vid.autoplay = vid.playsInline = true; cvs.width = 160; cvs.height = 120; camMsg.textContent = "Warming up…";
    if (!useBridge) prev.appendChild(vid);
    prev.append(cvs, camMsg);
    cvs.hidden = !useBridge;
    const lbl = pill.children[1], btns = pill.querySelectorAll(".at-cam-btn");

    const sendPreviewPref = () => {
      if (bridgeWs?.readyState === 1) q(() => { bridgeWs.send(JSON.stringify({ type: "preview", show: !doc.hidden && !!cfg().cameraShowPreview })); bridgeWs.send(JSON.stringify({ type: "config", preview: !doc.hidden && !!cfg().cameraShowPreview, mode: cfg().cameraGestureMode || "both", smart: !!cfg().cameraSmartGestures, strength: Math.max(1, Math.min(5, Math.round(Number(cfg().cameraGestureStrength) || 3))) })); });
    };
    const tryPlay = () => {
      if (!mounted || !vid.srcObject || playing || !vid.paused) return;
      playing = true;
      const r = vid.play?.();
      if (r?.finally) r.catch(() => {}).finally(() => { playing = false; });
      else playing = false;
    };
    vid.onloadedmetadata = vid.oncanplay = tryPlay;
    vid.onplaying = () => { if (vid.videoWidth > 0 && !gotLive) camMsg.textContent = ""; };
    const syncPreview = () => { const sh = !!cfg().cameraShowPreview; cl(prev, VIS, sh); cl(btns[0], "is-active", sh); sh && tryPlay(); sendPreviewPref(); };
    const onVis = () => {
      if (useBridge) return sendPreviewPref();
      if ( !stream || !active) return;
      if (doc.hidden) { stopFrames(); vid.pause(); }
      else { tryPlay(); startFrames(); }
    };
    doc.addEventListener("visibilitychange", onVis);
    btns[0].onclick = async () => { if (!pl.settings) return; pl.settings.cameraShowPreview = !pl.settings.cameraShowPreview; await pl.saveSettings?.(); syncPreview(); };
    btns[1].onclick = () => pl.toggleCameraGestures();
    btns[2].onclick = () => pl.openHowItWorksModal?.();
    syncPreview();

    const flag = (g) => { cl(pill, "is-detected", true); lbl.textContent = resolveGestureBinding(g, cfg().customGestureBindings).label || g; clearTimeout(detT); detT = setTimeout(() => { cl(pill, "is-detected", false); lbl.textContent = active ? "Camera on" : "Camera off"; }, 1200); };
    const processLandmarks = (handLm, headPose) => {
      const m = cfg().cameraGestureMode || "both";
      let g = m !== "head" && handLm ? classifyHandLandmarks(handLm) : null;
      !g && m !== "hand" && headPose && (g = classifyHeadPose(headPose));
      return g && db.shouldTrigger(g) ? (flag(g), runGesture(pl, g, "camera"), g) : null;
    };
    // A single frame may be pending. Downsample and read pixels outside the UI thread.
    const frameSource = `
      const ctx = new OffscreenCanvas(80,60).getContext("2d",{willReadFrequently:true});
      let model = null, faceModel = null;
      const load = async (assets, face) => {
        const urls = assets.map((bytes,i)=>URL.createObjectURL(new Blob([bytes],{type:i<2?"text/javascript":i===2?"application/wasm":"application/octet-stream"})));
        try {
          const M = await import(urls[0]);
          const files = {wasmLoaderPath:urls[1],wasmBinaryPath:urls[2]};
          const options = {baseOptions:{modelAssetBuffer:assets[3],delegate:"CPU"},runningMode:"VIDEO"};
          if (face) faceModel = await M.FaceLandmarker.createFromOptions(files,{...options,numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true});
          else model = await M.GestureRecognizer.createFromOptions(files,{...options,numHands:1});
          self.postMessage({state:"ready",face});
        } catch { self.postMessage({state:"failed",face}); }
        finally { urls.forEach(url=>URL.revokeObjectURL(url)); }
      };
      self.onmessage = ({data:frame}) => {
        if (frame.assets) { load(frame.assets,frame.face); return; }
        try {
          ctx.drawImage(frame,0,0,80,60);
          const pixels = ctx.getImageData(0,0,80,60).data;
          let hand = null;
          if (model) {
            try {
              const r = model.recognizeForVideo(frame,performance.now());
              const lm = r.landmarks?.[0], c = r.gestures?.[0]?.[0];
              hand = {name:c?.categoryName,score:c?.score};
              if (lm) hand.pinch = Math.hypot(lm[4].x-lm[8].x,lm[4].y-lm[8].y) < .3*Math.hypot(lm[9].x-lm[0].x,lm[9].y-lm[0].y);
            } catch { model=null; self.postMessage({state:"failed"}); }
          }
          let face = null;
          if (faceModel) {
            try {
              const result = faceModel.detectForVideo(frame,performance.now());
              const m = result.facialTransformationMatrixes?.[0]?.data;
              if (m) face = {
                yaw:-Math.atan2(m[8],m[10])*180/Math.PI,
                pitch:-Math.asin(Math.max(-1,Math.min(1,m[9])))*180/Math.PI,
                expression:Object.fromEntries((result.faceBlendshapes?.[0]?.categories || []).map(c=>[c.categoryName,c.score]))
              };
            } catch { faceModel=null; self.postMessage({state:"failed",face:true}); }
          }
          self.postMessage({pixels,hand,face},[pixels.buffer]);
        } finally { frame.close(); }
      };
    `;
    let worker = null, pending = false, generation = 0, frameAt = -1, lastFrame = 0;
    let candidate = null, hits = 0, armed = false, still = 0;
    const resetMotion = () => {
      candidate = luma = null;
      armed = false; still = hits = 0; cx = cy = .5;
    };
    const observe = g => {
      if (!g) {
        candidate = null; hits = 0;
        if (++still >= 3) armed = true;
        return;
      }
      still = 0;
      if (!armed) return;
      hits = g === candidate ? hits + 1 : 1;
      candidate = g;
      if (hits < 2 || !db.shouldTrigger(g)) return;
      armed = false;
      flag(g);
      runGesture(pl,g,"camera");
    };
    const tracker = createFaceTracker();
    const processPixels = (px, hand, face) => {
      if (!mounted || !active || doc.hidden) return;
      if (wantsFace()) {
        const action = tracker.sample(face,performance.now());
        if (action && db.shouldTrigger(action)) {
          flag(action);
          runGesture(pl,action,"camera");
          return;
        }
      }
      const cur = new Uint8Array(W*H);
      let sw = 0, sx = 0, sy = 0, uw = 0, maxV = 0;
      for (let i = 0; i < 4800; i++) {
        const j = i * 4, v = (cur[i] = (px[j] * 3 + px[j + 1] * 6 + px[j + 2]) / 10);
        if (v > maxV) maxV = v;
        if (luma && abs(v - luma[i]) > 24) { sw++; sx += (i % W) / W; const py = ((i / W) | 0) / H; sy += py; py < 0.45 && uw++; }
      }
      if (maxV <= 8) { resetMotion(); return; }
      if (!gotLive) { gotLive = true; camMsg.style.display = "none"; }
      luma = cur;
      const ratio = sw / (W*H);
      if (hand && cfg().cameraGestureMode !== "head") {
        const score = .95 - .1*(Number(cfg().cameraGestureStrength)||3);
        const g = hand.score >= score && ({Open_Palm:"open_palm",Thumb_Up:"thumbs_up",Victory:"victory"})[hand.name];
        if (g || hand.pinch) return observe(g || "pinch");
      }
      if (ratio < .025) { observe(null); if (still >= 3) cx = cy = .5; return; }
      if (ratio > .65) { resetMotion(); return; }
      const nx = sx/sw, ny = sy/sw, dx = nx-cx, dy = ny-cy;
      if (!candidate && Math.max(abs(dx),abs(dy)) < .13) { cx = nx; cy = ny; }
      const m = cfg().cameraGestureMode || "both";
      let g = !wantsFace() && !hand && m !== "head" && ratio > 0.22 ? "open_palm" : null;
      !g && !wantsFace() && m !== "hand" && (g = classifyHeadPose({ dx, dy }, { offsetThreshold: 0.13 }));
      !g && !wantsFace() && !hand && m !== "head" && uw > sw * 0.72 && ratio > 0.06 && (g = "thumbs_up");
      observe(g);
    };
    const vidDevs = () => nav.mediaDevices?.enumerateDevices?.().then((a) => a.filter((d) => d.kind === "videoinput")).catch(() => []);
    const stopFrames = () => {
      clearInterval(timer); clearTimeout(wdT); clearTimeout(fbT);
      timer = 0;
      worker?.terminate(); worker = null; pending = false;
      frameAt = -1;
      resetMotion();
    };
    const wantsHands = () => windows && !!cfg().cameraSmartGestures && cfg().cameraGestureMode !== "head";
    const wantsFace = () => windows && !!cfg().cameraSmartGestures && cfg().cameraGestureMode !== "hand";
    let requestedHands = false, requestedFace = false;
    const loadVision = async w => {
      tracker.reset();
      requestedFace = wantsFace();
      requestedHands = wantsHands();
      for (const face of [true,false]) {
        if (!(face ? requestedFace : requestedHands)) continue;
        try {
          const assets = await pl.readHandAssets(face);
          if (worker !== w) return;
          if (assets) w.postMessage({assets,face});
          else if (face) lbl.textContent = "Download Face AI";
        } catch { if (worker === w) lbl.textContent = "Model unavailable"; }
      }
    };
    const startFrames = () => {
      stopFrames();
      if (typeof Worker === "function" && typeof OffscreenCanvas === "function" && typeof VideoFrame === "function") {
        const url = URL.createObjectURL(new Blob([frameSource],{type:"text/javascript"}));
        try {
          const w = worker = new Worker(url);
          w.onmessage = e => {
            if (worker !== w) return;
            if (e.data.state) {
              if (e.data.face || !requestedFace) lbl.textContent = (e.data.face ? "Face AI" : "Hand AI") + (e.data.state === "ready" ? " ready" : " unavailable");
              return;
            }
            pending = false;
            clearTimeout(fbT);
            processPixels(e.data.pixels,e.data.hand,e.data.face);
          };
          void loadVision(w);
          w.onerror = () => {
            if (worker !== w) return;
            w.terminate(); worker=null; pending=false;
          };
        } catch (_) { worker = null; }
        finally { URL.revokeObjectURL(url); }
      }
      timer = setInterval(() => {
        if (!mounted || !active || doc.hidden || pending || vid.readyState < 2 || !vid.videoWidth || vid.currentTime === frameAt) return;
        if (!worker && Date.now()-lastFrame < 300) return;
        frameAt = vid.currentTime;
        lastFrame = Date.now();
        if (worker) {
          let frame;
          try {
            frame = new VideoFrame(vid);
            pending = true;
            worker.postMessage(frame,[frame]);
            fbT = setTimeout(() => {
              if (pending) { worker?.terminate(); worker = null; pending = false; }
            },1500);
            return;
          } catch (_) {
            frame?.close();
            worker.terminate(); worker = null; pending = false;
          }
        }
        // Older webviews: cap synchronous readback and stop on a slow driver.
        if (!ctx) {
          off = doc.createElement("canvas");
          off.width = W; off.height = H;
          ctx = off.getContext("2d",{willReadFrequently:true});
        }
        const before = performance.now();
        try {
          ctx.drawImage(vid,0,0,W,H);
          processPixels(ctx.getImageData(0,0,W,H).data);
        } catch (_) { return; }
        if (performance.now()-before > 120) {
          stopFrames();
          stream?.getTracks().forEach(t=>t.stop());
          vid.srcObject = null; active = false;
          cl(pill,"is-cam-on",false); lbl.textContent = "Camera paused";
          camMsg.style.display = ""; camMsg.textContent = "Slow capture. Tap to retry.";
          emit(pl);
        }
      },150);
      wdT = setTimeout(()=>{
        if (!mounted || !active || gotLive) return;
        camMsg.style.display = ""; camMsg.textContent = "No video. Tap to switch.";
      },5000);
    };
    const openCam = async (devId = "") => {
      const ticket = ++generation;
      stopFrames();
      active = false;
      stream?.getTracks().forEach(t=>t.stop());
      stream = vid.srcObject = null;
      gotLive = false;
      camMsg.style.display = ""; camMsg.textContent = "Warming up...";
      const video = {width:{ideal:320},height:{ideal:240},frameRate:windows ? {ideal:30,max:30} : {ideal:10,max:15},
        ...(devId ? {deviceId:{exact:devId}} : {facingMode:"user"})};
      let s;
      try { s = await nav.mediaDevices.getUserMedia({video,audio:false}); }
      catch (err) {
        if (!mounted || ticket !== generation || err.name !== "OverconstrainedError") throw err;
        delete video.frameRate.max;
        s = await nav.mediaDevices.getUserMedia({video,audio:false});
      }
      if (!mounted || ticket !== generation) return s.getTracks().forEach(t=>t.stop());
      const tr = s.getVideoTracks()[0];
      curLabel = tr?.label || ""; curDevId = tr?.getSettings?.()?.deviceId || devId;
      stream = s; active = true;
      prev.title = (curLabel || "Camera")+" - click to switch"; prev.style.cursor = "pointer";
      vid.srcObject = s; tryPlay();
      cl(pill,"is-cam-on",true); cl(pill,"is-error",false); lbl.textContent = "Camera on";
      if (!doc.hidden) startFrames();
      else vid.pause();
      emit(pl);
    };
    const bImg = new Image(); let bBusy = false;
    const connectBridge = () => {
      if (!mounted || !useBridge || bridgeWs) return;
      const sc = typeof CORE !== "undefined" ? CORE.voiceSidecar : null;
      const wsUrl = sc?.getWsUrl ? sc.getWsUrl("/v1/camera/bridge?role=receiver", cfg()) : `ws://127.0.0.1:${cfg().dictationSidecarPort || 8178}/v1/camera/bridge?role=receiver`;
      const Ws = typeof WebSocket === "function" ? WebSocket : null;
      if (!Ws) return;
      try {
        const ws = new Ws(wsUrl);
        bridgeWs = ws;
        ws.onopen = () => sendPreviewPref();
        ws.onmessage = (ev) => {
          if (!mounted || bridgeWs !== ws) return;
          let m; try { m = JSON.parse(String(ev?.data || "{}")); } catch (_) { return; }
          if (m.type === "bridge_status") {
            if (m.connected) {
              bridgeLive = active = gotLive = true;
              stopFrames(); try { stream?.getTracks().forEach((t) => t.stop()); } catch (_) {} stream = null;
              cl(pill, "is-cam-on", true); cl(pill, "is-error", false); lbl.textContent = "Camera bridge"; camMsg.style.display = "none"; syncPreview(); emit(pl);
            } else {
              bridgeLive = false;
              if (useBridge) { active = false; cl(pill, "is-cam-on", false); lbl.textContent = "Open bridge"; camMsg.style.display = ""; camMsg.textContent = "Open Camera Bridge ↗"; emit(pl); }
            }

          } else if (m.type === "frame" && typeof m.jpeg === "string" && m.jpeg.startsWith("data:image/jpeg;base64,")) {
            if (bBusy || !bridgeLive || doc.hidden || !cfg().cameraShowPreview) return;

            bBusy = true; bImg.onload = bImg.onerror = (e) => { bBusy = false; if (e?.type === "load" && mounted && bridgeLive) { gotLive = true; camMsg.style.display = "none"; cvs.getContext("2d")?.drawImage(bImg, 0, 0, 160, 120); } };
            bImg.src = m.jpeg;
          } else if (m.type === "gesture" && !doc.hidden && m.gesture && db.shouldTrigger(m.gesture)) {
            flag(m.gesture); runGesture(pl, m.gesture, "camera");
          }
        };
        ws.onclose = ws.onerror = () => {
          if (bridgeWs !== ws) return;
          bridgeWs = null; active = bridgeLive = false;
          cl(pill,"is-cam-on",false);
          clearTimeout(brT);
          if (mounted && useBridge) { emit(pl); brT = setTimeout(connectBridge,2500); }
        };
      } catch (_) {}
    };

    prev.onclick = async () => {
      if (!mounted) return;
      if (useBridge) return bridgeLive ? undefined : pl.openCameraBridge?.();

      const devs = await vidDevs(), idx = devs.findIndex((d) => d.deviceId === curDevId);
      const next = devs.length ? devs[(idx + 1) % devs.length]?.deviceId : curDevId;
      if (mounted) openCam(next || curDevId).catch(() => { lbl.textContent = "Camera unavailable"; emit(pl); });
    };

    if (useBridge) {
      cl(pill, "is-error", false); lbl.textContent = "Camera bridge"; camMsg.textContent = "Open Camera Bridge ↗";
      prev.style.cursor = "pointer"; prev.title = "Open the local camera in your browser";
      lbl.style.cursor = "pointer"; lbl.onclick = () => { if (mounted && !bridgeLive) pl.openCameraBridge?.(); };
      if (!pl._sidecarHealth?.ok) pl.startVoiceSidecar?.().catch(() => {});
      connectBridge(); emit(pl);
    } else if (!nav.mediaDevices?.getUserMedia) { cl(pill, "is-error", true); lbl.textContent = "Unavailable"; emit(pl); }
    else (async () => {
      try { await openCam(); }
      catch (_) { active = false; cl(pill, "is-error", true); lbl.textContent = "Camera blocked"; camMsg.textContent = "No camera"; }
      emit(pl);
    })();
    return { get active() { return active; }, recenter() { tracker.reset(); lbl.textContent = "Look straight ahead"; clearTimeout(detT); detT = setTimeout(()=>{lbl.textContent="Camera on";},1500); }, restartVision() { if (active && !doc.hidden) startFrames(); }, syncPreview() { syncPreview(); if (windows && active && !doc.hidden && (requestedHands !== wantsHands() || requestedFace !== wantsFace())) startFrames(); }, processLandmarks,

      destroy() { mounted = active = bridgeLive = false; clearTimeout(brT); try { bridgeWs?.close(); } catch (_) {} bridgeWs = null; stopFrames(); clearTimeout(detT); doc.removeEventListener("visibilitychange", onVis); try { stream?.getTracks().forEach((t) => t.stop()); } catch (_) {} try { vid.srcObject = null; } catch (_) {} db.reset(); prev.remove(); pill.remove(); } };
  }

  P.openCameraBridge = async function () {
    const sc = typeof CORE !== "undefined" ? CORE.voiceSidecar : null;
    if (!AT_IS_MAC || obsidianMod.Platform?.isMobile) return;
    const eff = sc?.getEffectiveVoiceSettings?.(this.settings || {}) || this.settings || {};
    if (!this._sidecarHealth?.ok && !eff.mobileNoBridge) await this.startVoiceSidecar?.();
    const base = sc?.getBaseUrl?.(eff) || `http://127.0.0.1:${eff.dictationSidecarPort || 8178}`;
    const url = base + "/camera";
    try { const sh = require("electron")?.shell; if (sh?.openExternal) return sh.openExternal(url); } catch (_) {}
    win?.open?.(url, "_blank", "noopener");
  };

  P.getAccessibilityStatus = function () {
    const s = this.settings || {};
    return { mouseEnabled: !!s.enableMouseGestures, dwellEnabled: !!s.enableDwellClick, cameraEnabled: !!s.enableCameraGestures, cameraActive: !!this._camCtrl?.active, lastGesture: this._a11yLastGesture || null };
  };
  for (const [n, key, slot, mkFn, extra] of [
    ["Mouse", "enableMouseGestures", "_mouseCtrl", makeMouseCtrl, "enableDwellClick"],
    ["Camera", "enableCameraGestures", "_camCtrl", makeCamCtrl],
  ]) {
    const sync = `sync${n}Gestures`;
    P[sync] = function () {
      if (this.settings?.[key] || (extra && this.settings?.[extra])) this[slot] ? this[slot].syncPreview?.() : (this[slot] = mkFn(this));
      else { this[slot]?.destroy(); this[slot] = null; }
      emit(this);
    };
    P[`toggle${n}Gestures`] = async function () {
      if (!this.settings) return false;
      this.settings[key] = !this.settings[key]; this[sync](); await this.saveSettings?.();
      typeof Notice === "function" && new Notice(`${n} gestures ${this.settings[key] ? "enabled" : "disabled"}.`);
      return this.settings[key];
    };
    P[`destroy${n}Gestures`] = function () { this[slot]?.destroy(); this[slot] = null; emit(this); };
  }
})();
