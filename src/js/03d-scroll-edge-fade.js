/* ==========================================================================
   SCROLL EDGE FADE SYSTEM (Inspired by the storefront)
   Effortless directional alpha-mask edge blending for horizontal & vertical
   rails, sidebars, drawers, modals, timegrids, and the EPUB Reader.
   - Pure bounds math exported on CORE for Node unit testing.
   - Stationary .at-rail-mask wrapper architecture prevents Blink scroller-mask
     compositor eviction and keeps outer card/capsule borders 100% razor crisp.
   - Zero phantom fades when content fits (data-fade-overflow="false").
   ========================================================================== */

const ATELIER_AUTO_FADE_TARGETS = [
  // Horizontal strips & pill rails
  { selector: ".at-channel-strip", axis: "x", size: "compact" },
  { selector: ".at-stage-strip", axis: "x", size: "compact" },
  { selector: ".at-gal-boards-strip", axis: "x", size: "compact" },
  { selector: ".at-gal-group-strip", axis: "x", size: "compact" },
  { selector: ".at-bm-tag-strip", axis: "x", size: "compact" },
  { selector: ".at-prof-scope-bar", axis: "x", size: "compact" },
  { selector: ".at-cal-toolbar .at-seg-group", axis: "x", size: "compact" },
  { selector: ".at-reader-bar-group", axis: "x", size: "compact" },
  { selector: ".at-reader-drawer-head .at-seg-group", axis: "x", size: "compact" },
  { selector: ".at-week-tg", axis: "x", size: "rail" },

  // Vertical drawer bodies, modals, lists & stages
  { selector: ".at-lib-dlg-body", axis: "y", size: "drawer" },
  { selector: ".at-bm-peek-body", axis: "y", size: "drawer" },
  { selector: ".at-ci-body", axis: "y", size: "drawer" },
  { selector: ".at-dlg-body", axis: "y", size: "drawer" },
  { selector: ".at-reader-drawer-list", axis: "y", size: "drawer" },
  { selector: ".at-cmd-list", axis: "y", size: "drawer" },
  { selector: ".at-tp-stage", axis: "y", size: "stage" },
  { selector: ".at-bsp-list", axis: "y", size: "compact" },
  { selector: ".at-link-picker-list", axis: "y", size: "compact" },
  { selector: ".at-ci-shot-list", axis: "y", size: "compact" },
  { selector: ".at-wrap-wins-list", axis: "y", size: "compact" },
  { selector: ".at-reorg-list", axis: "y", size: "drawer" },
  { selector: ".at-mig-list", axis: "y", size: "drawer" },
  { selector: ".at-mig-list-preview", axis: "y", size: "compact" },
  { selector: ".at-shelves-mgr-list", axis: "y", size: "drawer" },
  { selector: ".at-upload-staged", axis: "y", size: "compact" },
  { selector: ".at-hl-vault-panel", axis: "y", size: "compact" },
  { selector: ".at-fn-pop-body", axis: "y", size: "compact" },
  { selector: ".at-week-allday", axis: "y", size: "micro" },

  // Dual-axis adaptive reading stage (vertical scroll <-> horizontal 2-col spread)
  { selector: ".at-reader-stage", axis: "auto", size: "reader" },
];

Object.assign(CORE, {
  /**
   * Pure directional scroll-edge fade state calculator.
   * Mirrors the storefront's 3px high-DPI subpixel tolerance & RTL symmetry,
   * and extends it with responsive "auto" axis resolution (vertical desktop <->
   * horizontal mobile/split-pane rails & EPUB scroll <-> spread layouts).
   */
  computeScrollEdgeFadeState(metrics = {}, opts = {}) {
    const thresholdRaw = Number(opts && opts.threshold);
    const threshold = Number.isFinite(thresholdRaw) && thresholdRaw >= 0 ? thresholdRaw : 3;
    const requestedAxis = opts && (opts.axis === "x" || opts.axis === "y" || opts.axis === "auto")
      ? opts.axis
      : "x";
    const isRtl = Boolean(opts && opts.isRtl);

    const scrollLeft = Number(metrics.scrollLeft) || 0;
    const scrollWidth = Number(metrics.scrollWidth) || 0;
    const clientWidth = Number(metrics.clientWidth) || 0;
    const scrollTop = Number(metrics.scrollTop) || 0;
    const scrollHeight = Number(metrics.scrollHeight) || 0;
    const clientHeight = Number(metrics.clientHeight) || 0;

    const maxScrollX = clientWidth > 0 ? Math.max(0, scrollWidth - clientWidth) : 0;
    const maxScrollY = clientHeight > 0 ? Math.max(0, scrollHeight - clientHeight) : 0;
    const overflowX = clientWidth > 0 && maxScrollX > threshold;
    const overflowY = clientHeight > 0 && maxScrollY > threshold;

    let resolvedAxis = requestedAxis;
    if (requestedAxis === "auto") {
      const hasAllowHints =
        opts && (typeof opts.allowX === "boolean" || typeof opts.allowY === "boolean");
      const allowX = hasAllowHints ? Boolean(opts.allowX) : true;
      const allowY = hasAllowHints ? Boolean(opts.allowY) : true;

      if (allowX && !allowY) {
        resolvedAxis = "x";
      } else if (allowY && !allowX) {
        resolvedAxis = "y";
      } else if (overflowX && !overflowY) {
        resolvedAxis = "x";
      } else if (overflowY && !overflowX) {
        resolvedAxis = "y";
      } else if (overflowX && overflowY) {
        const ratioX = clientWidth > 0 ? maxScrollX / clientWidth : 0;
        const ratioY = clientHeight > 0 ? maxScrollY / clientHeight : 0;
        resolvedAxis = ratioX >= ratioY ? "x" : "y";
      } else {
        resolvedAxis = "none";
      }
    }

    let left = false;
    let right = false;
    let top = false;
    let bottom = false;
    let hasOverflow = false;

    if (resolvedAxis === "x") {
      hasOverflow = overflowX;
      if (overflowX) {
        if (isRtl) {
          const absScroll = Math.abs(scrollLeft);
          left = absScroll < maxScrollX - threshold;
          right = absScroll > threshold;
        } else {
          left = scrollLeft > threshold;
          const isAtEnd =
            Math.ceil(scrollLeft + clientWidth) >= scrollWidth - threshold ||
            scrollLeft >= maxScrollX - threshold;
          right = !isAtEnd;
        }
      }
    } else if (resolvedAxis === "y") {
      hasOverflow = overflowY;
      if (overflowY) {
        top = scrollTop > threshold;
        const isAtBottom =
          Math.ceil(scrollTop + clientHeight) >= scrollHeight - threshold ||
          scrollTop >= maxScrollY - threshold;
        bottom = !isAtBottom;
      }
    }

    return {
      axis: hasOverflow ? resolvedAxis : resolvedAxis === "auto" ? "none" : resolvedAxis,
      left,
      right,
      top,
      bottom,
      overflowX,
      overflowY,
      hasOverflow,
    };
  },

  /**
   * Pure top/bottom visibility & proportional opacity ramp calculator for page-level
   * scroll feathers (.at-top-scroll-blur, .at-bottom-scroll-blur, and note-leaf fades).
   * Ramps opacity smoothly from 0 -> 1 over the first topRamp px and 1 -> 0 over the
   * final bottomRamp px so vertical page scrolling feels completely effortless.
   */
  computeViewportScrollEdgeState(metrics = {}, opts = {}) {
    const threshold = opts && opts.threshold !== undefined ? opts.threshold : 3;
    const topRampRaw = Number(opts && opts.topRamp);
    const bottomRampRaw = Number(opts && opts.bottomRamp);
    const topRamp = Number.isFinite(topRampRaw) && topRampRaw > 0 ? topRampRaw : 64;
    const bottomRamp = Number.isFinite(bottomRampRaw) && bottomRampRaw > 0 ? bottomRampRaw : 72;

    const scrollTop = Math.max(0, Number(metrics.scrollTop) || 0);
    const scrollHeight = Math.max(0, Number(metrics.scrollHeight) || 0);
    const clientHeight = Math.max(0, Number(metrics.clientHeight) || 0);
    const maxScroll = clientHeight > 0 ? Math.max(0, scrollHeight - clientHeight) : 0;
    const remainingBottom = Math.max(0, maxScroll - scrollTop);

    const res = CORE.computeScrollEdgeFadeState(metrics, {
      axis: "y",
      threshold,
    });

    const round2 = (n) => Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;
    const topOpacity = res.hasOverflow && res.top ? round2(scrollTop / topRamp) : 0;
    const bottomOpacity = res.hasOverflow && res.bottom ? round2(remainingBottom / bottomRamp) : 0;

    return {
      canScrollTop: res.top,
      canScrollBottom: res.bottom,
      hasOverflow: res.hasOverflow,
      topOpacity,
      bottomOpacity,
    };
  },
});

let _atelierFontsReady = null;
let _atelierFontsSettled = false;
function atelierFontsReadyOnce() {
  if (_atelierFontsSettled) return null;
  if (!_atelierFontsReady) {
    if (typeof document === "undefined" || !document.fonts || !document.fonts.ready) return null;
    _atelierFontsReady = document.fonts.ready.then(() => {
      _atelierFontsSettled = true;
    });
  }
  return _atelierFontsReady;
}

/**
 * Create a stationary alpha-mask rail wrapper matching the storefront's
 * shell > .at-rail-mask > track DOM contract.
 * Keeps mask-image off the scrolling element to prevent Blink compositor eviction
 * and preserves crisp outer borders on parent cards/capsules.
 */
function createAtelierRail(parent, opts = {}) {
  const axis = opts.axis === "y" || opts.axis === "auto" ? opts.axis : "x";
  const size = opts.size || (axis === "x" ? "rail" : "drawer");
  const shellCls = [
    "at-rail-shell",
    `at-rail-${axis}`,
    opts.shellCls || "",
  ]
    .filter(Boolean)
    .join(" ");

  const shellAttrs = Object.assign(
    {
      "data-fade-axis": axis === "auto" ? "none" : axis,
      "data-fade-size": size,
      "data-fade-left": "false",
      "data-fade-right": "false",
      "data-fade-top": "false",
      "data-fade-bottom": "false",
      "data-fade-overflow": "false",
    },
    opts.shellAttr || {}
  );

  const shell = parent.createDiv({ cls: shellCls, attr: shellAttrs });
  const mask = shell.createDiv({
    cls: ["at-rail-mask", opts.maskCls || ""].filter(Boolean).join(" "),
  });
  const trackTag = opts.trackTag || "div";
  const trackAttrs = Object.assign(
    {
      "data-at-rail-track": axis,
      "data-at-fade-size": size,
    },
    opts.trackAttr || {}
  );
  const track = mask.createEl(trackTag, {
    cls: opts.trackCls || "",
    attr: trackAttrs,
  });

  return { shell, mask, track };
}

/**
 * Attach directional alpha-mask scroll-edge fade tracking to a single scroll track.
 * Writes data-fade-* onto targetShell (stationary .at-rail-shell or the element
 * itself for direct inner dialog/modal scrollers) with zero layout thrash.
 */
function _attachSingleScrollFade(trackEl, targetShell, axis, size) {
  if (typeof document === "undefined" || !trackEl || !targetShell) {
    return { update() {}, destroy() {} };
  }

  let alive = true;
  let visible = true;
  let rafId = null;
  let ro = null;
  let mo = null;
  let io = null;
  let prevKey = "";

  const isScrollableOverflow = (val) =>
    val === "auto" || val === "scroll" || val === "overlay";

  const hasFixedPopoverInside = () => {
    if (typeof window === "undefined" || !targetShell.querySelector) return false;
    const pop = targetShell.querySelector(".at-bm-col-popover");
    if (!pop) return false;
    try {
      return window.getComputedStyle(pop).position === "fixed";
    } catch (_) {
      return false;
    }
  };

  const applyState = (state, paused) => {
    const key = `${state.axis}|${state.left ? 1 : 0}|${state.right ? 1 : 0}|${state.top ? 1 : 0}|${state.bottom ? 1 : 0}|${state.hasOverflow ? 1 : 0}|${paused ? 1 : 0}`;
    if (key === prevKey) return;
    prevKey = key;

    targetShell.setAttribute("data-fade-axis", state.axis);
    targetShell.setAttribute("data-fade-size", size);
    targetShell.setAttribute("data-fade-left", state.left ? "true" : "false");
    targetShell.setAttribute("data-fade-right", state.right ? "true" : "false");
    targetShell.setAttribute("data-fade-top", state.top ? "true" : "false");
    targetShell.setAttribute("data-fade-bottom", state.bottom ? "true" : "false");
    targetShell.setAttribute("data-fade-overflow", state.hasOverflow ? "true" : "false");
    if (paused) targetShell.setAttribute("data-fade-paused", "true");
    else targetShell.removeAttribute("data-fade-paused");

    if (trackEl !== targetShell) {
      trackEl.setAttribute("data-scroll-left", state.left ? "true" : "false");
      trackEl.setAttribute("data-scroll-right", state.right ? "true" : "false");
      trackEl.setAttribute("data-scroll-top", state.top ? "true" : "false");
      trackEl.setAttribute("data-scroll-bottom", state.bottom ? "true" : "false");
      trackEl.setAttribute("data-has-overflow", state.hasOverflow ? "true" : "false");
    }
  };

  const update = () => {
    if (!alive || !trackEl.isConnected || !targetShell.isConnected) return;

    let allowX;
    let allowY;
    if (axis === "auto" && typeof window !== "undefined") {
      try {
        const cs = window.getComputedStyle(trackEl);
        allowX = isScrollableOverflow(cs.overflowX);
        allowY = isScrollableOverflow(cs.overflowY);
      } catch (_) {}
    }

    const isRtl =
      typeof document !== "undefined" && document.documentElement?.dir === "rtl";

    const state = CORE.computeScrollEdgeFadeState(
      {
        scrollLeft: trackEl.scrollLeft,
        scrollWidth: trackEl.scrollWidth,
        clientWidth: trackEl.clientWidth,
        scrollTop: trackEl.scrollTop,
        scrollHeight: trackEl.scrollHeight,
        clientHeight: trackEl.clientHeight,
      },
      { axis, isRtl, allowX, allowY }
    );

    const paused = state.hasOverflow && hasFixedPopoverInside();
    applyState(state, paused);
  };

  const scheduleUpdate = () => {
    if (!alive || rafId !== null) return;
    rafId =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => {
            rafId = null;
            if (alive) update();
          })
        : setTimeout(() => {
            rafId = null;
            if (alive) update();
          }, 16);
  };

  const observeChildren = () => {
    if (!ro || !trackEl) return;
    try {
      const kids = trackEl.children;
      const limit = Math.min(kids.length, 48);
      for (let i = 0; i < limit; i++) {
        ro.observe(kids[i]);
      }
    } catch (_) {}
  };

  const onResize = () => {
    if (visible) scheduleUpdate();
  };

  // Direct synchronous scroll handler (zero 1-frame hard-edge flicker)
  trackEl.addEventListener("scroll", update, { passive: true });
  trackEl.addEventListener("load", scheduleUpdate, true);
  if (typeof window !== "undefined") {
    window.addEventListener("resize", onResize, { passive: true });
  }

  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(scheduleUpdate);
    try {
      ro.observe(trackEl);
      observeChildren();
    } catch (_) {}
  }

  if (typeof MutationObserver !== "undefined") {
    mo = new MutationObserver(() => {
      observeChildren();
      scheduleUpdate();
    });
    try {
      mo.observe(trackEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["open", "style", "class", "data-layout"],
      });
    } catch (_) {}
  }

  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) scheduleUpdate();
      },
      { threshold: 0 }
    );
    try {
      io.observe(trackEl);
    } catch (_) {}
  }

  // Reading document.fonts.ready forces a style recalc; do it once per page, not per track.
  const fontsReady = atelierFontsReadyOnce();
  if (fontsReady) fontsReady.then(scheduleUpdate).catch(() => {});

  // Initial measurement on next frame so layout has settled cleanly
  scheduleUpdate();

  return {
    update,
    destroy() {
      alive = false;
      if (rafId !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else clearTimeout(rafId);
        rafId = null;
      }
      trackEl.removeEventListener("scroll", update);
      trackEl.removeEventListener("load", scheduleUpdate, true);
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onResize);
      }
      try { ro?.disconnect(); } catch (_) {}
      try { mo?.disconnect(); } catch (_) {}
      try { io?.disconnect(); } catch (_) {}
      ro = null;
      mo = null;
      io = null;
    },
  };
}

/**
 * Bind scroll-edge fades to all stationary rails and direct inner scroll surfaces
 * inside rootEl, with dynamic child-addition discovery and single-call destroy().
 */
function bindAtelierScrollEdgeFades(rootEl) {
  if (typeof document === "undefined" || !rootEl) {
    return { refresh() {}, destroy() {} };
  }

  const bound = new Map();
  let alive = true;
  let rootMo = null;
  let scanRaf = null;

  const bindTrack = (trackEl, targetShell, axis, size, isDirect) => {
    if (!trackEl || !targetShell || bound.has(trackEl)) return;
    if (isDirect) {
      targetShell.setAttribute("data-at-fade-direct", "true");
    }
    const handle = _attachSingleScrollFade(trackEl, targetShell, axis, size);
    bound.set(trackEl, handle);
  };

  const scan = () => {
    if (!alive || !rootEl.isConnected) return;

    // Prune disconnected tracks first
    for (const [el, handle] of bound.entries()) {
      if (!el.isConnected) {
        handle.destroy();
        bound.delete(el);
      }
    }

    // 1. Explicit stationary-mask rails: .at-rail-shell > .at-rail-mask > [data-at-rail-track]
    const explicitTracks = [];
    if (rootEl.matches && rootEl.matches("[data-at-rail-track]")) explicitTracks.push(rootEl);
    rootEl.querySelectorAll("[data-at-rail-track]").forEach((el) => explicitTracks.push(el));
    for (const trackEl of explicitTracks) {
      const shell = trackEl.closest(".at-rail-shell");
      if (!shell) continue;
      const axis = trackEl.getAttribute("data-at-rail-track") || "x";
      const size = trackEl.getAttribute("data-at-fade-size") || (axis === "x" ? "rail" : "drawer");
      bindTrack(trackEl, shell, axis, size, false);
    }

    // 2. Direct inner scroll surfaces (modals, drawers, strips, stages)
    for (const spec of ATELIER_AUTO_FADE_TARGETS) {
      const matches = [];
      if (rootEl.matches && rootEl.matches(spec.selector)) matches.push(rootEl);
      rootEl.querySelectorAll(spec.selector).forEach((el) => matches.push(el));
      for (const el of matches) {
        if (bound.has(el)) continue;
        // Skip if already wrapped inside an explicit stationary-mask shell
        if (el.hasAttribute("data-at-rail-track") || el.closest(".at-rail-mask")) continue;
        bindTrack(el, el, spec.axis, spec.size, true);
      }
    }
  };

  const scheduleScan = () => {
    if (!alive || scanRaf !== null) return;
    scanRaf =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => {
            scanRaf = null;
            if (alive) scan();
          })
        : setTimeout(() => {
            scanRaf = null;
            if (alive) scan();
          }, 16);
  };

  scan();

  if (typeof MutationObserver !== "undefined") {
    rootMo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length > 0) {
          scheduleScan();
          return;
        }
      }
    });
    try {
      rootMo.observe(rootEl, { childList: true, subtree: true });
    } catch (_) {}
  }

  return {
    refresh() {
      scan();
      for (const handle of bound.values()) handle.update();
    },
    destroy() {
      alive = false;
      if (scanRaf !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(scanRaf);
        else clearTimeout(scanRaf);
        scanRaf = null;
      }
      try { rootMo?.disconnect(); } catch (_) {}
      rootMo = null;
      for (const handle of bound.values()) handle.destroy();
      bound.clear();
    },
  };
}

/**
 * Drive top & bottom Studio viewport scroll feathers (.at-top-scroll-blur &
 * .at-bottom-scroll-blur) so they appear ONLY when there is more content in
 * that direction and glide cleanly to opacity: 0 at either end.
 */
function bindAtelierViewportEdgeBlurs(scrollEl, topBlurEl, bottomBlurEl) {
  if (typeof document === "undefined" || !scrollEl) {
    return { update() {}, destroy() {} };
  }

  let alive = true;
  let rafId = null;
  let ro = null;
  let mo = null;
  let prevTopKey = "";
  let prevBottomKey = "";

  const update = () => {
    if (!alive || !scrollEl.isConnected) return;
    const state = CORE.computeViewportScrollEdgeState({
      scrollTop: scrollEl.scrollTop,
      scrollHeight: scrollEl.scrollHeight,
      clientHeight: scrollEl.clientHeight,
    });
    if (topBlurEl) {
      const topKey = `${state.canScrollTop ? 1 : 0}:${state.topOpacity}`;
      if (topKey !== prevTopKey) {
        prevTopKey = topKey;
        topBlurEl.setAttribute("data-visible", state.canScrollTop ? "true" : "false");
        topBlurEl.style.setProperty("--at-vp-op", String(state.topOpacity));
      }
    }
    if (bottomBlurEl) {
      const botKey = `${state.canScrollBottom ? 1 : 0}:${state.bottomOpacity}`;
      if (botKey !== prevBottomKey) {
        prevBottomKey = botKey;
        bottomBlurEl.setAttribute("data-visible", state.canScrollBottom ? "true" : "false");
        bottomBlurEl.style.setProperty("--at-vp-op", String(state.bottomOpacity));
      }
    }
  };

  const scheduleUpdate = () => {
    if (!alive || rafId !== null) return;
    rafId =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => {
            rafId = null;
            if (alive) update();
          })
        : setTimeout(() => {
            rafId = null;
            if (alive) update();
          }, 16);
  };

  scrollEl.addEventListener("scroll", update, { passive: true });
  if (typeof window !== "undefined") {
    window.addEventListener("resize", scheduleUpdate, { passive: true });
  }

  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(scheduleUpdate);
    try {
      ro.observe(scrollEl);
      const shell = scrollEl.querySelector(".atelier-studio-shell");
      if (shell) ro.observe(shell);
    } catch (_) {}
  }

  if (typeof MutationObserver !== "undefined") {
    mo = new MutationObserver(scheduleUpdate);
    try {
      mo.observe(scrollEl, { childList: true, subtree: true });
    } catch (_) {}
  }

  scheduleUpdate();

  return {
    update,
    destroy() {
      alive = false;
      if (rafId !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else clearTimeout(rafId);
        rafId = null;
      }
      scrollEl.removeEventListener("scroll", update);
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", scheduleUpdate);
      }
      try { ro?.disconnect(); } catch (_) {}
      try { mo?.disconnect(); } catch (_) {}
      ro = null;
      mo = null;
    },
  };
}

/**
 * Watch document.body for dynamically mounted Atelier modals (.modal.atelier-modal)
 * and native <dialog> drawers (dialog[class*="at-"]) and bind scroll-edge fades
 * automatically with leak-free teardown on removal/close.
 */
function installAtelierOverlayFadeObserver() {
  if (typeof document === "undefined" || !document.body || typeof MutationObserver === "undefined") {
    return { destroy() {} };
  }

  const active = new Map();
  const isAtelierOverlay = (node) => {
    if (!node || node.nodeType !== 1 || !node.matches) return false;
    return node.matches('.modal.atelier-modal, dialog[class*="at-"], .at-reader-appear-pop');
  };

  const attachOverlay = (el) => {
    if (!el || active.has(el)) return;
    const ctrl = bindAtelierScrollEdgeFades(el);
    const onClose = () => detachOverlay(el);
    if (el.tagName === "DIALOG") {
      el.addEventListener("close", onClose, { once: true });
    }
    active.set(el, { ctrl, onClose });
  };

  const detachOverlay = (el) => {
    const entry = active.get(el);
    if (!entry) return;
    active.delete(el);
    if (el.tagName === "DIALOG") {
      el.removeEventListener("close", entry.onClose);
    }
    entry.ctrl.destroy();
  };

  const scanNode = (node) => {
    if (!node || node.nodeType !== 1) return;
    if (isAtelierOverlay(node)) attachOverlay(node);
    if (node.querySelectorAll) {
      node.querySelectorAll('.modal.atelier-modal, dialog[class*="at-"]').forEach(attachOverlay);
    }
  };

  const pruneDisconnected = () => {
    for (const el of Array.from(active.keys())) {
      if (!el.isConnected) detachOverlay(el);
    }
  };

  scanNode(document.body);

  const mo = new MutationObserver((mutations) => {
    let removed = false;
    for (const m of mutations) {
      if (m.addedNodes && m.addedNodes.length > 0) {
        m.addedNodes.forEach(scanNode);
      }
      if (m.removedNodes && m.removedNodes.length > 0) {
        removed = true;
      }
    }
    if (removed) pruneDisconnected();
  });

  try {
    mo.observe(document.body, { childList: true, subtree: true });
  } catch (_) {}

  return {
    destroy() {
      try { mo.disconnect(); } catch (_) {}
      for (const el of Array.from(active.keys())) detachOverlay(el);
      active.clear();
    },
  };
}

/**
 * Mount proportional top & bottom effortless page-scroll dissolves onto an
 * Obsidian Markdown note leaf (.view-content.at-note-leaf), tracking both
 * Live Preview (.cm-scroller) and Reading View (.markdown-preview-view)
 * without touching CodeMirror internals or scrollbars.
 */
const _atelierNoteBlurRegistry = typeof WeakMap !== "undefined" ? new WeakMap() : null;

function detachAtelierNoteScrollBlurs(viewContentEl) {
  if (!viewContentEl) return;
  const existing = _atelierNoteBlurRegistry ? _atelierNoteBlurRegistry.get(viewContentEl) : null;
  if (existing) {
    existing.destroy();
    _atelierNoteBlurRegistry.delete(viewContentEl);
  }
  if (viewContentEl.querySelectorAll) {
    viewContentEl.querySelectorAll(":scope > .at-note-scroll-blur").forEach((el) => el.remove());
  }
}

function attachAtelierNoteScrollBlurs(viewContentEl) {
  if (typeof document === "undefined" || !viewContentEl || !_atelierNoteBlurRegistry) return null;
  if (_atelierNoteBlurRegistry.has(viewContentEl)) {
    const existing = _atelierNoteBlurRegistry.get(viewContentEl);
    existing.update();
    return existing;
  }

  const topEl = document.createElement("div");
  topEl.className = "at-note-scroll-blur is-top";
  topEl.setAttribute("aria-hidden", "true");
  topEl.setAttribute("data-visible", "false");

  const botEl = document.createElement("div");
  botEl.className = "at-note-scroll-blur is-bottom";
  botEl.setAttribute("aria-hidden", "true");
  botEl.setAttribute("data-visible", "false");

  viewContentEl.appendChild(topEl);
  viewContentEl.appendChild(botEl);

  let alive = true;
  let rafId = null;
  let ro = null;
  let mo = null;
  let boundScrollers = new Set();
  let prevTopKey = "";
  let prevBotKey = "";

  const findActiveScroller = () => {
    const candidates = [
      viewContentEl.querySelector(".markdown-source-view .cm-scroller"),
      viewContentEl.querySelector(".markdown-preview-view"),
    ].filter(Boolean);

    for (const el of candidates) {
      if (el.clientHeight > 0 && el.offsetParent !== null) return el;
    }
    for (const el of candidates) {
      if (el.clientHeight > 0) return el;
    }
    return candidates[0] || null;
  };

  const update = () => {
    if (!alive || !viewContentEl.isConnected) return;
    const scroller = findActiveScroller();
    const state = scroller
      ? CORE.computeViewportScrollEdgeState({
          scrollTop: scroller.scrollTop,
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
        })
      : { canScrollTop: false, canScrollBottom: false, topOpacity: 0, bottomOpacity: 0 };

    const topKey = `${state.canScrollTop ? 1 : 0}:${state.topOpacity}`;
    if (topKey !== prevTopKey) {
      prevTopKey = topKey;
      topEl.setAttribute("data-visible", state.canScrollTop ? "true" : "false");
      topEl.style.setProperty("--at-vp-op", String(state.topOpacity));
    }
    const botKey = `${state.canScrollBottom ? 1 : 0}:${state.bottomOpacity}`;
    if (botKey !== prevBotKey) {
      prevBotKey = botKey;
      botEl.setAttribute("data-visible", state.canScrollBottom ? "true" : "false");
      botEl.style.setProperty("--at-vp-op", String(state.bottomOpacity));
    }
  };

  const scheduleUpdate = () => {
    if (!alive || rafId !== null) return;
    rafId =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => {
            rafId = null;
            if (alive) update();
          })
        : setTimeout(() => {
            rafId = null;
            if (alive) update();
          }, 16);
  };

  const syncScrollers = () => {
    if (!alive || !viewContentEl.isConnected) return;
    const found = [
      viewContentEl.querySelector(".markdown-source-view .cm-scroller"),
      viewContentEl.querySelector(".markdown-preview-view"),
    ].filter(Boolean);
    for (const s of found) {
      if (!boundScrollers.has(s)) {
        boundScrollers.add(s);
        s.addEventListener("scroll", update, { passive: true });
        if (ro) {
          try {
            ro.observe(s);
            if (s.firstElementChild) ro.observe(s.firstElementChild);
          } catch (_) {}
        }
      }
    }
    scheduleUpdate();
  };

  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(scheduleUpdate);
    try { ro.observe(viewContentEl); } catch (_) {}
  }

  if (typeof MutationObserver !== "undefined") {
    mo = new MutationObserver(syncScrollers);
    try {
      mo.observe(viewContentEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["style", "class", "data-mode"],
      });
    } catch (_) {}
  }

  if (typeof window !== "undefined") {
    window.addEventListener("resize", scheduleUpdate, { passive: true });
  }

  syncScrollers();

  const handle = {
    update,
    destroy() {
      alive = false;
      if (rafId !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else clearTimeout(rafId);
        rafId = null;
      }
      for (const s of boundScrollers) {
        s.removeEventListener("scroll", update);
      }
      boundScrollers.clear();
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", scheduleUpdate);
      }
      try { ro?.disconnect(); } catch (_) {}
      try { mo?.disconnect(); } catch (_) {}
      ro = null;
      mo = null;
      topEl.remove();
      botEl.remove();
    },
  };

  _atelierNoteBlurRegistry.set(viewContentEl, handle);
  return handle;
}
