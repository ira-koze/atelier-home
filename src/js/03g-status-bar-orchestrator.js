/* ==========================================================================
   THE ATELIER — Smart Status Bar Orchestrator (03g-status-bar-orchestrator.js)
   Auto-globbed right after 03f-homelab-runtime.js via build.mjs.
   Solves bottom-right .status-bar collisions (Gallery batch bar, Tasks batch,
   Reader HUD/footer, right-edge drawers, popovers, Canvas controls) with:
   - Pure zero-DOM deterministic state machine exported on CORE
   - Untransformed resting-rect caching (zero 60Hz lift/drop oscillation)
   - Retiring legacy body.at-autohide-statusbar -> body.at-sb-managed
   - Hover / :focus-within / Aperture popover / open menu interaction lock
   - External Hider / Minimal / Border auto-yield without !important
   - 100% teardown on destroy() / plugin.onunload()
   ========================================================================== */

(function extendCoreWithStatusBarOrchestrator() {
  const STATUS_BAR_MODES = ["smart", "hover", "show", "hide", "obsidian"];
  const STATUS_BAR_YIELD_BEHAVIORS = ["fade", "lift", "off"];

  const STATUS_BAR_COLLIDER_SELECTORS = [
    ".at-gal-batch-host.is-open .at-gal-batch-bar",
    ".at-batch-bar",
    ".at-reader-quiet-hud",
    ".atelier-reader-root .at-reader-footer",
    ".at-tts-bar",
    ".at-undo-toast",
    ".at-focus-mini-bar",
    ".at-reminder-pill-host",
    ".at-chord-hud.is-on",
    ".at-widget-drawer",
    ".at-widget-inspector-drawer",
    ".at-media-drawer",
    ".at-reader-appear-pop.open",
    ".at-bm-col-popover",
    ".at-display-menu",
    ".at-dg-menu",
    ".at-widget-size-popover",
    ".at-canvas-preset-popover",
    ".at-canvas-ctx-menu",
    ".at-book-shelf-popover",
    ".at-lib-display-popover",
    ".at-content-popover",
    ".at-note-export-pop",
    ".at-hl-popover",
    ".at-fn-popover",
    ".at-tour-card",
    ".at-dict-pill",
    ".at-cam-pill",
    ".canvas-controls",
    ".canvas-card-menu",
  ];

  const COLLIDER_SELECTOR_STRING = STATUS_BAR_COLLIDER_SELECTORS.join(", ");
  const STICKY_COLLIDER_SELECTOR = ".at-gal-batch-host.is-open .at-gal-batch-bar";
  const ENTER_MARGIN_PX = 10;
  const EXIT_MARGIN_PX = 18;
  const LIFT_GAP_PX = 10;
  const MAX_LIFT_PX = 120;
  const MIN_VIEWPORT_HEIGHT_FOR_LIFT = 480;
  const MIN_TOP_CLEARANCE_FOR_LIFT = 72;

  function clampStatusBarOpacity(raw, fallback = 0.78) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    // Accept either 0.05..1.0 decimals or 5..100 slider percentages cleanly
    const normalized = n >= 5 ? n / 100 : n;
    const clamped = Math.max(0.05, Math.min(1.0, normalized));
    return Math.round(clamped * 100) / 100;
  }

  function normalizeStatusBarMode(raw, fallback = "smart") {
    const m = String(raw || "").trim().toLowerCase();
    return STATUS_BAR_MODES.includes(m) ? m : fallback;
  }

  function normalizeYieldBehavior(raw, fallback = "fade") {
    const b = String(raw || "").trim().toLowerCase();
    return STATUS_BAR_YIELD_BEHAVIORS.includes(b) ? b : fallback;
  }

  function migrateStatusBarSettings(rawSaved, settings) {
    const target = settings && typeof settings === "object" ? settings : {};
    const saved = rawSaved && typeof rawSaved === "object" ? rawSaved : null;
    if (saved && saved.statusBarMode === undefined) {
      if (saved.autoHideStatusBar === false) {
        target.statusBarMode = "obsidian";
      } else {
        target.statusBarMode = "smart";
      }
    }
    target.statusBarMode = normalizeStatusBarMode(target.statusBarMode, "smart");
    target.statusBarOpacity = clampStatusBarOpacity(target.statusBarOpacity, 0.78);
    target.statusBarYieldBehavior = normalizeYieldBehavior(target.statusBarYieldBehavior, "fade");
    target.statusBarHideInStudio = Boolean(target.statusBarHideInStudio);
    target.statusBarFloatStyle = Boolean(target.statusBarFloatStyle);
    return target;
  }

  function computeRestingStatusBarRect(rawRect, appliedLiftY = 0) {
    if (!rawRect || typeof rawRect !== "object") {
      return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    }
    const lift = Number.isFinite(Number(appliedLiftY)) ? Number(appliedLiftY) : 0;
    const width = Number.isFinite(Number(rawRect.width))
      ? Number(rawRect.width)
      : Math.max(0, Number(rawRect.right || 0) - Number(rawRect.left || 0));
    const height = Number.isFinite(Number(rawRect.height))
      ? Number(rawRect.height)
      : Math.max(0, Number(rawRect.bottom || 0) - Number(rawRect.top || 0));
    const left = Number(rawRect.left || 0);
    const right = Number.isFinite(Number(rawRect.right)) ? Number(rawRect.right) : left + width;
    const top = Number(rawRect.top || 0) - lift;
    const bottom = (Number.isFinite(Number(rawRect.bottom)) ? Number(rawRect.bottom) : Number(rawRect.top || 0) + height) - lift;
    return { left, right, top, bottom, width, height };
  }

  function rectsOverlapWithMargin(a, b, margin = 0) {
    if (!a || !b) return false;
    if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
    const m = Math.max(0, Number(margin) || 0);
    return (
      a.left - m < b.right &&
      a.right + m > b.left &&
      a.top - m < b.bottom &&
      a.bottom + m > b.top
    );
  }

  function evaluateStatusBarState(ctx = {}) {
    const mode = normalizeStatusBarMode(ctx.mode, "smart");
    const opacity = clampStatusBarOpacity(ctx.opacity, 0.78);
    const yieldBehavior = normalizeYieldBehavior(ctx.yieldBehavior, "fade");
    const hideInStudio = Boolean(ctx.hideInStudio);
    const floatStyle = Boolean(ctx.floatStyle);
    const isMobile = Boolean(ctx.isMobile);
    const externalHiderActive = Boolean(ctx.externalHiderActive);
    const isStudioLeafActive = Boolean(ctx.isStudioLeafActive);
    const isHovered = Boolean(ctx.isHovered);
    const isFocusWithin = Boolean(ctx.isFocusWithin);
    const isAperturePopoverOpen = Boolean(ctx.isAperturePopoverOpen);
    const isStatusBarMenuOpen = Boolean(ctx.isStatusBarMenuOpen);
    const hotEdgeHovered = Boolean(ctx.hotEdgeHovered);
    const prevColliding = Boolean(ctx.prevColliding);
    const prevLiftY = Number.isFinite(Number(ctx.prevLiftY)) ? Number(ctx.prevLiftY) : 0;
    const viewportHeight = Math.max(0, Number(ctx.viewportHeight) || 0);
    const restingRect = ctx.restingRect || null;
    const colliders = Array.isArray(ctx.colliders) ? ctx.colliders : [];

    // 1. Bypass: Obsidian native, mobile, or external Hider/Minimal/Border
    if (mode === "obsidian" || isMobile || externalHiderActive) {
      const reason = mode === "obsidian" ? "obsidian" : isMobile ? "mobile" : "external-hider";
      return {
        state: "bypass",
        reason,
        managed: false,
        mode,
        colliding: false,
        liftY: 0,
        opacity,
        floatStyle: false,
      };
    }

    // Detect geometric collision against resting untransformed status-bar rect
    const margin = prevColliding ? EXIT_MARGIN_PX : ENTER_MARGIN_PX;
    const overlapping = [];
    if (restingRect && restingRect.width > 0 && restingRect.height > 0) {
      for (const rect of colliders) {
        if (!rect || rect.width <= 0 || rect.height <= 0) continue;
        if (rectsOverlapWithMargin(restingRect, rect, margin)) {
          overlapping.push(rect);
        }
      }
    }
    const colliding = overlapping.length > 0;
    const interactionLocked = isHovered || isFocusWithin || isAperturePopoverOpen || isStatusBarMenuOpen;

    // 2. Hidden mode (or Hide inside Atelier Studio when not locked by interaction)
    if (mode === "hide") {
      return {
        state: "hidden",
        reason: "hide-mode",
        managed: true,
        mode,
        colliding,
        liftY: 0,
        opacity: 0,
        floatStyle,
      };
    }
    if (hideInStudio && isStudioLeafActive && !interactionLocked) {
      return {
        state: "hidden",
        reason: "hide-in-studio",
        managed: true,
        mode,
        colliding,
        liftY: 0,
        opacity: 0,
        floatStyle,
      };
    }

    // 3. Interaction Lock (hover, keyboard focus, Aperture popover, open status bar menu)
    if (interactionLocked) {
      return {
        state: "visible",
        reason: "engaged",
        managed: true,
        mode,
        colliding,
        liftY: prevLiftY,
        opacity: 1,
        floatStyle,
      };
    }

    // 4. Active Collision Yield (Smart or Hover mode when yieldBehavior !== "off")
    if ((mode === "smart" || mode === "hover") && yieldBehavior !== "off" && colliding) {
      if (mode === "hover") {
        // Hover mode ALWAYS yields to fade and suppresses hot-edge reveal while colliding
        return {
          state: "yielded",
          reason: "collision-fade",
          managed: true,
          mode,
          colliding: true,
          liftY: 0,
          opacity: 0,
          floatStyle,
        };
      }

      if (yieldBehavior === "lift" && restingRect) {
        let minColliderTop = Infinity;
        for (const r of overlapping) {
          if (r.top < minColliderTop) minColliderTop = r.top;
        }
        const neededLiftY = Math.round(-(restingRect.bottom - minColliderTop + LIFT_GAP_PX));
        const liftedRect = {
          left: restingRect.left,
          right: restingRect.right,
          top: restingRect.top + neededLiftY,
          bottom: restingRect.bottom + neededLiftY,
          width: restingRect.width,
          height: restingRect.height,
        };
        const tallOrInvalid = neededLiftY >= 0 || Math.abs(neededLiftY) > MAX_LIFT_PX;
        const tightViewport =
          (viewportHeight > 0 && viewportHeight < MIN_VIEWPORT_HEIGHT_FOR_LIFT) ||
          liftedRect.top < MIN_TOP_CLEARANCE_FOR_LIFT;
        const blockedByUpperCollider = colliders.some(
          (other) => other && other.width > 0 && other.height > 0 && rectsOverlapWithMargin(liftedRect, other, 4)
        );

        if (!tallOrInvalid && !tightViewport && !blockedByUpperCollider) {
          return {
            state: "lifted",
            reason: "collision-lift",
            managed: true,
            mode,
            colliding: true,
            liftY: neededLiftY,
            opacity,
            floatStyle,
          };
        }
      }

      return {
        state: "yielded",
        reason: "collision-fade",
        managed: true,
        mode,
        colliding: true,
        liftY: 0,
        opacity: 0,
        floatStyle,
      };
    }

    // 5. Non-colliding Resting / Auto-hidden States
    if (mode === "hover") {
      if (hotEdgeHovered && !colliding) {
        return {
          state: "visible",
          reason: "hot-edge",
          managed: true,
          mode,
          colliding: false,
          liftY: 0,
          opacity: 1,
          floatStyle,
        };
      }
      return {
        state: "hidden",
        reason: "hover-idle",
        managed: true,
        mode,
        colliding: false,
        liftY: 0,
        opacity: 0,
        floatStyle,
      };
    }

    return {
      state: "resting",
      reason: "resting",
      managed: true,
      mode,
      colliding,
      liftY: 0,
      opacity,
      floatStyle,
    };
  }

  Object.assign(CORE, {
    STATUS_BAR_MODES,
    STATUS_BAR_YIELD_BEHAVIORS,
    STATUS_BAR_COLLIDER_SELECTORS,
    clampStatusBarOpacity,
    migrateStatusBarSettings,
    computeRestingStatusBarRect,
    rectsOverlapWithMargin,
    evaluateStatusBarState,
  });

  // Expose runtime class globally in bundle scope (consumed by 15-plugin.js)
  class AtelierStatusBarOrchestrator {
    constructor(plugin) {
      this.plugin = plugin;
      this._mounted = false;
      this._abortCtrl = null;
      this._mutObserver = null;
      this._resizeObserver = null;
      this._observedStatusBar = null;
      this._rafId = 0;
      this._releaseTimer = null;
      this._pointerMoveAttached = false;
      this._scrollAttached = false;
      this._isHovered = false;
      this._isFocusWithin = false;
      this._hotEdgeHovered = false;
      this._prevColliding = false;
      this._appliedLiftY = 0;
      this._lastState = "";
      this._lastMode = "";
      this._lastOpacity = "";
      this._lastFloat = null;
      this._lastExternal = null;
      this._onPointerMoveBound = this._handleWindowPointerMove.bind(this);
      this._onScrollBound = () => this.scheduleEval();
    }

    mount() {
      if (this._mounted || typeof document === "undefined" || !document.body) return;
      this._mounted = true;
      this._abortCtrl = typeof AbortController === "function" ? new AbortController() : null;
      const sig = this._abortCtrl ? { signal: this._abortCtrl.signal } : undefined;

      // Always retire legacy at-autohide-statusbar class immediately
      document.body.classList.toggle("at-autohide-statusbar", false);

      this._attachStatusBarListeners();

      if (typeof window !== "undefined") {
        window.addEventListener("resize", () => this.scheduleEval(), Object.assign({ passive: true }, sig || {}));
      }

      if (typeof MutationObserver === "function") {
        this._mutObserver = new MutationObserver((mutations) => {
          if (!this._mounted) return;
          let relevant = false;
          for (const m of mutations) {
            const target = m.target;
            if (target === document.body) {
              relevant = true;
              break;
            }
            if (target && target.nodeType === 1) {
              // Fast-path skip high-frequency editor typing mutations
              if (
                target.closest?.(".cm-content, .cm-scroller, .markdown-preview-sizer") &&
                !target.matches?.(COLLIDER_SELECTOR_STRING)
              ) {
                continue;
              }
              if (
                target.classList?.contains("status-bar") ||
                target.matches?.(COLLIDER_SELECTOR_STRING) ||
                target.closest?.(".at-gal-batch-host, .menu, .at-widget-drawer, .at-widget-inspector-drawer, .at-media-drawer")
              ) {
                relevant = true;
                break;
              }
            }
            if (m.type === "childList" && (m.addedNodes.length > 0 || m.removedNodes.length > 0)) {
              for (const node of [...Array.from(m.addedNodes), ...Array.from(m.removedNodes)]) {
                if (!node || node.nodeType !== 1) continue;
                if (
                  node.classList?.contains("status-bar") ||
                  node.classList?.contains("menu") ||
                  node.classList?.contains("at-gal-batch-host") ||
                  node.matches?.(COLLIDER_SELECTOR_STRING) ||
                  node.querySelector?.(COLLIDER_SELECTOR_STRING)
                ) {
                  relevant = true;
                  break;
                }
              }
              if (relevant) break;
            }
          }
          if (relevant) this.scheduleEval();
        });
        this._mutObserver.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class", "hidden", "open"],
        });
      }

      this.sync(this.plugin?.settings || {});
    }

    _getStatusBarEl() {
      if (typeof document === "undefined") return null;
      return document.querySelector(".app-container > .status-bar") || document.querySelector(".status-bar");
    }

    _attachStatusBarListeners() {
      const sb = this._getStatusBarEl();
      if (!sb || sb === this._observedStatusBar) return;
      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (_) {}
      }
      this._observedStatusBar = sb;
      const sig = this._abortCtrl ? { signal: this._abortCtrl.signal } : undefined;
      sb.addEventListener(
        "pointerenter",
        () => {
          this._isHovered = true;
          this.scheduleEval();
        },
        sig
      );
      sb.addEventListener(
        "pointerleave",
        () => {
          this._isHovered = false;
          this._hotEdgeHovered = false;
          this.scheduleEval();
        },
        sig
      );
      sb.addEventListener(
        "focusin",
        () => {
          this._isFocusWithin = true;
          this.scheduleEval();
        },
        sig
      );
      sb.addEventListener(
        "focusout",
        () => {
          this._isFocusWithin = Boolean(
            typeof document !== "undefined" && document.activeElement && sb.contains(document.activeElement)
          );
          this.scheduleEval();
        },
        sig
      );

      if (typeof ResizeObserver === "function") {
        this._resizeObserver = new ResizeObserver(() => this.scheduleEval());
        this._resizeObserver.observe(sb);
      }
    }

    _setHoverMoveListener(enabled) {
      if (typeof window === "undefined") return;
      if (enabled && !this._pointerMoveAttached) {
        window.addEventListener("pointermove", this._onPointerMoveBound, { passive: true });
        this._pointerMoveAttached = true;
      } else if (!enabled && this._pointerMoveAttached) {
        window.removeEventListener("pointermove", this._onPointerMoveBound);
        this._pointerMoveAttached = false;
        this._hotEdgeHovered = false;
      }
    }

    _setStickyScrollListener(enabled) {
      if (typeof document === "undefined") return;
      if (enabled && !this._scrollAttached) {
        document.addEventListener("scroll", this._onScrollBound, { passive: true, capture: true });
        this._scrollAttached = true;
      } else if (!enabled && this._scrollAttached) {
        document.removeEventListener("scroll", this._onScrollBound, { capture: true });
        this._scrollAttached = false;
      }
    }

    _handleWindowPointerMove(ev) {
      if (!this._mounted || !ev) return;
      const mode = normalizeStatusBarMode(this.plugin?.settings?.statusBarMode, "smart");
      if (mode !== "hover") return;
      // Never trigger hot-edge reveal while a collider occupies the bottom-right corner
      if (this._prevColliding) {
        if (this._hotEdgeHovered) {
          this._hotEdgeHovered = false;
          this.scheduleEval();
        }
        return;
      }
      const sb = this._getStatusBarEl();
      if (!sb) return;
      const rest = computeRestingStatusBarRect(sb.getBoundingClientRect(), this._appliedLiftY);
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      const isRtl = typeof document !== "undefined" && document.dir === "rtl";
      const zoneW = Math.max(120, rest.width + 12);
      const zoneH = Math.max(10, rest.height * 0.45);
      const inHoriz = isRtl ? ev.clientX <= zoneW : ev.clientX >= vw - zoneW;
      const inVert = ev.clientY >= vh - zoneH;
      const nextHot = Boolean(inHoriz && inVert);
      if (nextHot !== this._hotEdgeHovered) {
        this._hotEdgeHovered = nextHot;
        this.scheduleEval();
      }
    }

    sync(settings) {
      if (!this._mounted) return;
      const s = settings || this.plugin?.settings || {};
      const mode = normalizeStatusBarMode(s.statusBarMode, "smart");
      this._setHoverMoveListener(mode === "hover");
      this.evaluateNow();
    }

    refresh() {
      this.scheduleEval();
    }

    scheduleEval() {
      if (!this._mounted) return;
      if (this._rafId) return;
      const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
      this._rafId = raf(() => {
        this._rafId = 0;
        if (this._mounted) this.evaluateNow();
      });
    }

    _detectExternalHider(sb) {
      if (typeof document === "undefined" || !document.body) return false;
      if (document.body.classList.contains("hider-status")) return true;
      if (document.body.classList.contains("status-bar-autohide")) return true;
      if (sb && typeof getComputedStyle === "function") {
        try {
          const cs = getComputedStyle(sb);
          if (cs && cs.display === "none") return true;
        } catch (_) {}
      }
      return false;
    }

    _isStudioLeafActive() {
      try {
        const activeLeaf = this.plugin?.app?.workspace?.activeLeaf;
        if (activeLeaf?.view?.getViewType) {
          return activeLeaf.view.getViewType() === VIEW_TYPE_ATELIER;
        }
        if (typeof document !== "undefined") {
          return Boolean(
            document.querySelector('.workspace-leaf.mod-active .workspace-leaf-content[data-type="atelier-studio"]')
          );
        }
      } catch (_) {}
      return false;
    }

    _isStatusBarMenuOpen(sb) {
      if (!sb || typeof document === "undefined") return false;
      const menus = Array.from(document.querySelectorAll("body > .menu"));
      if (menus.length === 0) return false;
      const sbRect = computeRestingStatusBarRect(sb.getBoundingClientRect(), this._appliedLiftY);
      for (const m of menus) {
        const mr = m.getBoundingClientRect();
        if (mr.width <= 0 || mr.height <= 0) continue;
        // Menu anchored near bottom-right status bar
        if (mr.bottom >= sbRect.top - 36 && mr.right >= sbRect.left - 48) return true;
      }
      return false;
    }

    _collectActiveColliders() {
      if (typeof document === "undefined") return { rects: [], hasSticky: false };
      const nodes = Array.from(document.querySelectorAll(COLLIDER_SELECTOR_STRING));
      const rects = [];
      let hasSticky = false;
      for (const el of nodes) {
        if (!el || !el.isConnected) continue;
        if (el.classList?.contains("at-bottom-scroll-blur")) continue;
        if (el.tagName === "DIALOG") {
          // Skip top-layer modal dialogs (already above status bar)
          try {
            if (el.matches(":modal")) continue;
          } catch (_) {}
          if (!el.hasAttribute("open")) continue;
        }
        const isChordHud = el.classList?.contains("at-chord-hud");
        if (typeof getComputedStyle === "function") {
          const cs = getComputedStyle(el);
          if (!cs || cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
          if (cs.pointerEvents === "none" && !isChordHud) continue;
        }
        const r = el.getBoundingClientRect();
        if (!r || r.width <= 0 || r.height <= 0) continue;
        if (el.matches?.(STICKY_COLLIDER_SELECTOR)) hasSticky = true;
        rects.push({
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        });
      }
      return { rects, hasSticky };
    }

    evaluateNow() {
      if (!this._mounted || typeof document === "undefined" || !document.body) return null;
      const body = document.body;
      body.classList.toggle("at-autohide-statusbar", false);

      const sb = this._getStatusBarEl();
      if (sb && sb !== this._observedStatusBar) {
        this._attachStatusBarListeners();
      }

      const s = this.plugin?.settings || {};
      const mode = normalizeStatusBarMode(s.statusBarMode, "smart");
      this._setHoverMoveListener(mode === "hover");

      const isMobile = body.classList.contains("is-mobile");
      const externalHiderActive = this._detectExternalHider(sb);
      if (externalHiderActive !== this._lastExternal) {
        this._lastExternal = externalHiderActive;
        if (externalHiderActive) body.dataset.atSbExternal = "1";
        else delete body.dataset.atSbExternal;
      }

      const restingRect = sb
        ? computeRestingStatusBarRect(sb.getBoundingClientRect(), this._appliedLiftY)
        : null;
      const { rects: colliders, hasSticky } =
        mode === "obsidian" || isMobile || externalHiderActive
          ? { rects: [], hasSticky: false }
          : this._collectActiveColliders();

      this._setStickyScrollListener(hasSticky);

      const nextResult = evaluateStatusBarState({
        mode,
        opacity: s.statusBarOpacity,
        yieldBehavior: s.statusBarYieldBehavior,
        hideInStudio: s.statusBarHideInStudio,
        floatStyle: s.statusBarFloatStyle,
        isMobile,
        externalHiderActive,
        isStudioLeafActive: this._isStudioLeafActive(),
        isHovered: this._isHovered,
        isFocusWithin: this._isFocusWithin,
        isAperturePopoverOpen: body.classList.contains("ap-popover-visible"),
        isStatusBarMenuOpen: this._isStatusBarMenuOpen(sb),
        hotEdgeHovered: this._hotEdgeHovered,
        restingRect,
        colliders,
        viewportWidth: typeof window !== "undefined" ? window.innerWidth || 0 : 0,
        viewportHeight: typeof window !== "undefined" ? window.innerHeight || 0 : 0,
        prevColliding: this._prevColliding,
        prevLiftY: this._appliedLiftY,
      });

      // Debounce colliding -> clear release by 120ms to prevent scroll/animation flicker
      if (this._prevColliding && !nextResult.colliding && (this._lastState === "yielded" || this._lastState === "lifted")) {
        if (!this._releaseTimer) {
          this._releaseTimer = setTimeout(() => {
            this._releaseTimer = null;
            this._prevColliding = false;
            if (this._mounted) this.evaluateNow();
          }, 120);
        }
        return nextResult;
      }

      if (nextResult.colliding && this._releaseTimer) {
        clearTimeout(this._releaseTimer);
        this._releaseTimer = null;
      }

      this._prevColliding = nextResult.colliding;
      this._applyResult(nextResult, sb);
      return nextResult;
    }

    _applyResult(res, sb) {
      const body = document.body;
      const root = document.documentElement;
      if (!res.managed) {
        body.classList.toggle("at-sb-managed", false);
        body.classList.toggle("at-sb-float", false);
        delete body.dataset.atSbMode;
        delete body.dataset.atSbState;
        root.style.removeProperty("--at-sb-opacity");
        root.style.removeProperty("--at-sb-lift-y");
        if (sb && sb.style) {
          sb.style.removeProperty("--at-sb-opacity");
          sb.style.removeProperty("--at-sb-lift-y");
        }
        this._appliedLiftY = 0;
        this._lastState = "bypass";
        this._lastMode = res.mode;
        this._lastFloat = false;
        return;
      }

      // Forced toggles avoid notifying our own body observer on unchanged classes.
      body.classList.toggle("at-sb-managed", true);
      if (this._lastFloat !== res.floatStyle) {
        body.classList.toggle("at-sb-float", res.floatStyle);
        this._lastFloat = res.floatStyle;
      }
      if (this._lastMode !== res.mode) {
        body.dataset.atSbMode = res.mode;
        this._lastMode = res.mode;
      }
      if (this._lastState !== res.state) {
        body.dataset.atSbState = res.state;
        this._lastState = res.state;
      }

      const opStr = String(clampStatusBarOpacity(this.plugin?.settings?.statusBarOpacity, 0.78));
      if (this._lastOpacity !== opStr) {
        root.style.setProperty("--at-sb-opacity", opStr);
        if (sb && sb.style) sb.style.setProperty("--at-sb-opacity", opStr);
        this._lastOpacity = opStr;
      }

      const liftY = Number.isFinite(res.liftY) ? Math.round(res.liftY) : 0;
      if (this._appliedLiftY !== liftY || liftY === 0) {
        const liftVal = `${liftY}px`;
        root.style.setProperty("--at-sb-lift-y", liftVal);
        if (sb && sb.style) sb.style.setProperty("--at-sb-lift-y", liftVal);
        this._appliedLiftY = liftY;
      }
    }

    destroy() {
      this._mounted = false;
      if (this._rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(this._rafId);
      }
      this._rafId = 0;
      if (this._releaseTimer) {
        clearTimeout(this._releaseTimer);
        this._releaseTimer = null;
      }
      if (this._mutObserver) {
        try { this._mutObserver.disconnect(); } catch (_) {}
        this._mutObserver = null;
      }
      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (_) {}
        this._resizeObserver = null;
      }
      if (this._abortCtrl) {
        try { this._abortCtrl.abort(); } catch (_) {}
        this._abortCtrl = null;
      }
      this._setHoverMoveListener(false);
      this._setStickyScrollListener(false);
      this._observedStatusBar = null;
      this._isHovered = false;
      this._isFocusWithin = false;
      this._hotEdgeHovered = false;
      this._prevColliding = false;
      this._appliedLiftY = 0;

      if (typeof document !== "undefined") {
        const body = document.body;
        const root = document.documentElement;
        if (body) {
          body.classList.remove("at-autohide-statusbar", "at-sb-managed", "at-sb-float");
          delete body.dataset.atSbMode;
          delete body.dataset.atSbState;
          delete body.dataset.atSbExternal;
        }
        if (root && root.style) {
          root.style.removeProperty("--at-sb-opacity");
          root.style.removeProperty("--at-sb-lift-y");
        }
        const sb = this._getStatusBarEl();
        if (sb && sb.style) {
          sb.style.removeProperty("--at-sb-opacity");
          sb.style.removeProperty("--at-sb-lift-y");
        }
      }
    }
  }

  // Expose globally inside the bundled plugin scope + on CORE for tests
  if (typeof globalThis !== "undefined") {
    globalThis.AtelierStatusBarOrchestrator = AtelierStatusBarOrchestrator;
  }
  CORE.AtelierStatusBarOrchestrator = AtelierStatusBarOrchestrator;
})();
