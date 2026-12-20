/* ==========================================================================
   ALWAYS-AVAILABLE HOVER-DRAGGABLE SPLIT-PANE RESIZERS (2.0)
   Automatically enhances multi-pane Studio split layouts across Tasks,
   Calendar, Memos, Books, Bookmarks, and Homelab without modifying those
   views' DOM structure or breaking 2-column CSS Grid child flow.
   - Injects a position:absolute .at-split-handle anchored on the exact seam.
   - Tactile 3-dot grip capsule (.at-split-handle-grip) + global drag cursor
     lock (body.at-split-dragging).
   - Magnetic default detent via CORE.computeSplitMagneticSnap (.is-snapped +
     "230px · Default" / "334px · 26%" live readout).
   - 1-click sidebar collapse / restore toggle (.at-split-collapse-btn)
     persisted via studioPaneSplits["<id>:collapsed"].
   - Clamps cleanly via CORE.clampSplitPaneWidth, persists to studioPaneSplits,
     supports double-click & keyboard reset, and gracefully skips <760px views.
   ========================================================================== */

const ATELIER_SPLIT_TARGETS = [
  {
    selector: ".at-planify-layout:not(.at-homelab-layout)",
    id: "planify",
    pane: "first",
    defaultPx: 230,
    minPrimary: 175,
    minSecondary: 360,
    maxRatio: 0.42,
    applyMode: "grid-first",
    minContainerWidth: 760,
    collapsible: true,
  },
  {
    selector: ".at-planify-layout.at-homelab-layout",
    id: "homelab",
    pane: "first",
    defaultPx: 230,
    minPrimary: 175,
    minSecondary: 360,
    maxRatio: 0.42,
    applyMode: "grid-first",
    minContainerWidth: 760,
    collapsible: true,
  },
  {
    selector: ".at-cal-layout:not(.tasks-hidden)",
    id: "calendar",
    pane: "first",
    defaultPx: 680,
    minPrimary: 280,
    minSecondary: 340,
    maxRatio: 0.68,
    applyMode: "grid-first",
    minContainerWidth: 760,
    collapsible: false,
  },
  {
    selector: ".at-day-layout:not(.tasks-hidden)",
    id: "calendar-day",
    pane: "first",
    defaultPx: 680,
    minPrimary: 300,
    minSecondary: 300,
    maxRatio: 0.72,
    applyMode: "grid-first",
    minContainerWidth: 760,
    collapsible: false,
  },
  {
    selector: ".at-memos-grid",
    id: "memos",
    pane: "first",
    defaultPx: 274,
    minPrimary: 210,
    minSecondary: 380,
    maxRatio: 0.46,
    applyMode: "grid-first",
    minContainerWidth: 780,
    collapsible: true,
  },
  {
    selector: ".at-books-layout",
    id: "books",
    pane: "first",
    defaultPx: 244,
    minPrimary: 180,
    minSecondary: 380,
    maxRatio: 0.40,
    applyMode: "grid-first",
    minContainerWidth: 760,
    collapsible: true,
  },
  {
    selector: ".at-bm-layout",
    id: "bookmarks",
    pane: "first",
    defaultPx: 224,
    minPrimary: 180,
    minSecondary: 360,
    maxRatio: 0.42,
    applyMode: "grid-first",
    minContainerWidth: 820,
    collapsible: true,
  },
];

const _COLLAPSED_INLINE_PROPS = [
  "visibility",
  "opacity",
  "pointerEvents",
  "overflow",
  "minWidth",
  "maxWidth",
  "width",
  "padding",
  "borderWidth",
  "margin",
  "maxHeight",
];

function _clampSplitPanePx(rawPx, containerWidthPx, spec) {
  const opts =
    spec.applyMode === "grid-second"
      ? {
          minPrimary: spec.minSecondary,
          minSecondary: spec.minPrimary,
          maxRatio: spec.maxRatio,
          defaultPx: spec.defaultPx,
        }
      : {
          minPrimary: spec.minPrimary,
          minSecondary: spec.minSecondary,
          maxRatio: spec.maxRatio,
          defaultPx: spec.defaultPx,
        };
  if (typeof CORE !== "undefined" && typeof CORE.clampSplitPaneWidth === "function") {
    return CORE.clampSplitPaneWidth(rawPx, containerWidthPx, opts);
  }
  const cw = Math.max(0, Number(containerWidthPx) || 0);
  const minP = Math.max(100, Number(opts.minPrimary) || 180);
  const minS = Math.max(120, Number(opts.minSecondary) || 280);
  const maxR = Number(opts.maxRatio) > 0 && Number(opts.maxRatio) < 1 ? Number(opts.maxRatio) : 0.58;
  const defPx = Number(opts.defaultPx) || minP;
  if (cw <= 0) return Math.round(defPx);
  const maxAllowed = Math.max(minP, Math.min(cw - minS, Math.floor(cw * maxR)));
  const val = Number.isFinite(Number(rawPx)) ? Number(rawPx) : defPx;
  return Math.round(Math.max(minP, Math.min(maxAllowed, val)));
}

function _applySplitMagneticSnap(rawPx, defaultPx, snapRadius = 8) {
  if (typeof CORE !== "undefined" && typeof CORE.computeSplitMagneticSnap === "function") {
    const res = CORE.computeSplitMagneticSnap(rawPx, defaultPx, snapRadius);
    if (res && Number.isFinite(Number(res.px))) {
      return { px: Math.round(Number(res.px)), snapped: Boolean(res.snapped) };
    }
  }
  const r = Math.round(Number(rawPx) || 0);
  const d = Math.round(Number(defaultPx) || 0);
  if (d > 0 && Math.abs(r - d) <= snapRadius) {
    return { px: d, snapped: true };
  }
  return { px: r, snapped: false };
}

function _formatSplitReadout(px, containerWidthPx, snapped) {
  const rounded = Math.round(Number(px) || 0);
  if (snapped) return `${rounded}px · Default`;
  const cw = Number(containerWidthPx) || 0;
  if (cw > 0) {
    const pct = Math.max(1, Math.min(99, Math.round((rounded / cw) * 100)));
    return `${rounded}px · ${pct}%`;
  }
  return `${rounded}px`;
}

function _getVisibleSplitPanes(hostEl) {
  const panes = [];
  if (!hostEl || !hostEl.children) return panes;
  for (let i = 0; i < hostEl.children.length; i++) {
    const ch = hostEl.children[i];
    if (!ch || ch.nodeType !== 1) continue;
    if (ch.classList.contains("at-split-handle")) continue;
    const rect = ch.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    panes.push({ el: ch, rect });
  }
  if (panes.length < 2) return [];
  panes.sort((a, b) => a.rect.left - b.rect.left);
  return panes;
}

function _attachSingleSplitResizer(hostEl, spec, view) {
  if (typeof document === "undefined" || !hostEl || !spec) {
    return { sync() {}, destroy() {} };
  }

  let alive = true;
  let dragging = false;
  let didMove = false;
  let wasSnapped = false;
  let startX = 0;
  let startPx = spec.defaultPx;
  let usableW = 0;
  let lastPx = null;
  let activePointerId = null;
  let rafId = null;
  let ro = null;

  let sidebarEl = null;
  let savedSidebarInline = null;
  let isCurrentlyCollapsedDom = false;

  const minW = Math.max(760, Number(spec.minContainerWidth) || 760);
  const collapseKey = `${spec.id}:collapsed`;

  // Capture sidebar element reference immediately while both panes are visible
  const initialPanes = _getVisibleSplitPanes(hostEl);
  if (initialPanes.length >= 2) {
    sidebarEl = spec.applyMode === "grid-second" ? initialPanes[1].el : initialPanes[0].el;
  }

  hostEl.classList.add("at-split-host");
  hostEl.setAttribute("data-split-id", spec.id);

  const handle = document.createElement("div");
  handle.className = "at-split-handle";
  handle.setAttribute("role", "separator");
  handle.setAttribute("aria-orientation", "vertical");
  handle.setAttribute("tabindex", "0");
  handle.setAttribute("aria-label", "Resize panes — double-click to reset");
  handle.setAttribute("title", "Drag to resize panes · Double-click to reset");
  handle.setAttribute("data-split-id", spec.id);
  handle.style.display = "none";

  const line = document.createElement("span");
  line.className = "at-split-handle-line";
  line.setAttribute("aria-hidden", "true");
  handle.appendChild(line);

  const grip = document.createElement("span");
  grip.className = "at-split-handle-grip";
  grip.setAttribute("aria-hidden", "true");
  for (let gi = 0; gi < 3; gi++) {
    const dot = document.createElement("span");
    dot.className = "at-split-grip-dot";
    grip.appendChild(dot);
  }
  handle.appendChild(grip);

  const readout = document.createElement("span");
  readout.className = "at-split-readout";
  readout.setAttribute("aria-hidden", "true");
  handle.appendChild(readout);

  let collapseBtn = null;
  const renderCollapseBtnIcon = (collapsed) => {
    if (!collapseBtn) return;
    collapseBtn.textContent = "";
    const iconName = collapsed ? "chevron-right" : "chevron-left";
    if (typeof mountAtIcon === "function") {
      mountAtIcon(collapseBtn, iconName, { size: 12, accent: collapsed });
    } else {
      collapseBtn.textContent = collapsed ? "›" : "‹";
    }
    collapseBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    collapseBtn.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
    collapseBtn.setAttribute("title", collapsed ? "Expand sidebar" : "Collapse sidebar");
  };

  if (spec.collapsible) {
    collapseBtn = document.createElement("button");
    collapseBtn.type = "button";
    collapseBtn.className = "at-split-collapse-btn";
    collapseBtn.setAttribute("data-action", "toggle-split-collapse");
    collapseBtn.setAttribute("data-split-id", spec.id);
    renderCollapseBtnIcon(false);
    handle.appendChild(collapseBtn);
  }

  hostEl.appendChild(handle);

  const getSavedPx = () => {
    const map = view?.plugin?.settings?.studioPaneSplits;
    if (!map || typeof map !== "object") return null;
    const n = Number(map[spec.id]);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const getSavedCollapsed = () => {
    if (!spec.collapsible) return false;
    const map = view?.plugin?.settings?.studioPaneSplits;
    if (!map || typeof map !== "object") return false;
    return Boolean(map[collapseKey]);
  };

  const persistPx = (px) => {
    const settings = view?.plugin?.settings;
    if (!settings) return;
    if (!settings.studioPaneSplits || typeof settings.studioPaneSplits !== "object") {
      settings.studioPaneSplits = {};
    }
    settings.studioPaneSplits[spec.id] = Math.round(px);
    if (typeof view.plugin.saveSettings === "function") {
      view.plugin.saveSettings();
    }
  };

  const persistCollapsed = (collapsed) => {
    const settings = view?.plugin?.settings;
    if (!settings) return;
    if (!settings.studioPaneSplits || typeof settings.studioPaneSplits !== "object") {
      settings.studioPaneSplits = {};
    }
    settings.studioPaneSplits[collapseKey] = Boolean(collapsed);
    if (typeof view.plugin.saveSettings === "function") {
      view.plugin.saveSettings();
    }
  };

  const applySidebarCollapsedStyles = (collapsed) => {
    if (!sidebarEl || !sidebarEl.isConnected) return;
    if (collapsed) {
      if (!savedSidebarInline) {
        savedSidebarInline = {};
        for (const prop of _COLLAPSED_INLINE_PROPS) {
          savedSidebarInline[prop] = sidebarEl.style[prop] || "";
        }
      }
      sidebarEl.classList.add("at-split-pane-collapsed");
      sidebarEl.setAttribute("aria-hidden", "true");
      sidebarEl.style.visibility = "hidden";
      sidebarEl.style.opacity = "0";
      sidebarEl.style.pointerEvents = "none";
      sidebarEl.style.overflow = "hidden";
      sidebarEl.style.minWidth = "0";
      sidebarEl.style.maxWidth = "0";
      sidebarEl.style.width = "0";
      sidebarEl.style.padding = "0";
      sidebarEl.style.borderWidth = "0";
      sidebarEl.style.margin = "0";
      sidebarEl.style.maxHeight = "0";
    } else if (isCurrentlyCollapsedDom || savedSidebarInline) {
      sidebarEl.classList.remove("at-split-pane-collapsed");
      sidebarEl.removeAttribute("aria-hidden");
      for (const prop of _COLLAPSED_INLINE_PROPS) {
        sidebarEl.style[prop] = savedSidebarInline ? savedSidebarInline[prop] || "" : "";
      }
      savedSidebarInline = null;
    }
    isCurrentlyCollapsedDom = collapsed;
  };

  const applyGridCols = (px) => {
    const rounded = Math.round(px);
    if (spec.applyMode === "grid-second") {
      hostEl.style.gridTemplateColumns = `minmax(0, 1fr) ${rounded}px`;
    } else {
      hostEl.style.gridTemplateColumns = `${rounded}px minmax(0, 1fr)`;
    }
    hostEl.style.columnGap = "";
    hostEl.setAttribute("data-split-width", String(rounded));
  };

  const clearGridCols = () => {
    if (hostEl.style.gridTemplateColumns) {
      hostEl.style.gridTemplateColumns = "";
    }
    if (hostEl.style.columnGap) {
      hostEl.style.columnGap = "";
    }
    hostEl.removeAttribute("data-split-width");
  };

  const positionHandleFromPanes = (hostRect, panes, explicitPx = null, explicitSnapped = false) => {
    if (!panes || panes.length < 2) {
      handle.style.display = "none";
      handle.setAttribute("aria-hidden", "true");
      return false;
    }
    const left = panes[0];
    const right = panes[1];
    const sideBySide =
      right.rect.left >= left.rect.right - 8 && right.rect.left - left.rect.left > 40;
    if (!sideBySide) {
      handle.style.display = "none";
      handle.setAttribute("aria-hidden", "true");
      return false;
    }
    sidebarEl = spec.applyMode === "grid-second" ? right.el : left.el;
    const seamX = (left.rect.right + right.rect.left) / 2 - hostRect.left;
    handle.style.display = "";
    handle.removeAttribute("aria-hidden");
    handle.style.left = `${Math.round(seamX)}px`;

    const measuredPx = Math.round(
      explicitPx !== null
        ? explicitPx
        : spec.applyMode === "grid-second"
        ? right.rect.width
        : left.rect.width
    );
    const gapPx = Math.max(0, right.rect.left - left.rect.right);
    const availW = Math.max(300, hostRect.width - gapPx);
    const minVal = _clampSplitPanePx(0, availW, spec);
    const maxVal = _clampSplitPanePx(availW, availW, spec);
    handle.setAttribute("aria-valuemin", String(minVal));
    handle.setAttribute("aria-valuemax", String(maxVal));
    handle.setAttribute("aria-valuenow", String(measuredPx));
    readout.textContent = _formatSplitReadout(measuredPx, hostRect.width, explicitSnapped);
    return true;
  };

  const sync = () => {
    if (!alive || !hostEl.isConnected) return;
    if (hostEl.matches && !hostEl.matches(spec.selector)) {
      applySidebarCollapsedStyles(false);
      hostEl.classList.remove("is-pane-collapsed");
      hostEl.removeAttribute("data-split-collapsed");
      handle.classList.remove("is-collapsed");
      clearGridCols();
      handle.style.display = "none";
      handle.setAttribute("aria-hidden", "true");
      return;
    }

    const hostRect = hostEl.getBoundingClientRect();
    if (!hostRect || hostRect.width < minW) {
      applySidebarCollapsedStyles(false);
      hostEl.classList.remove("is-pane-collapsed");
      hostEl.removeAttribute("data-split-collapsed");
      handle.classList.remove("is-collapsed");
      clearGridCols();
      handle.style.display = "none";
      handle.setAttribute("aria-hidden", "true");
      return;
    }

    const collapsed = !dragging && getSavedCollapsed();
    if (collapsed && sidebarEl && sidebarEl.isConnected) {
      hostEl.classList.add("is-pane-collapsed");
      hostEl.setAttribute("data-split-collapsed", "true");
      hostEl.style.gridTemplateColumns =
        spec.applyMode === "grid-second" ? "minmax(0, 1fr) 0px" : "0px minmax(0, 1fr)";
      hostEl.style.columnGap = "0px";
      hostEl.setAttribute("data-split-width", "0");
      applySidebarCollapsedStyles(true);

      handle.classList.add("is-collapsed");
      handle.style.display = "";
      handle.removeAttribute("aria-hidden");
      handle.style.left = spec.applyMode === "grid-second" ? `${Math.round(hostRect.width)}px` : "0px";
      handle.setAttribute("aria-valuenow", "0");
      readout.textContent = "Collapsed";
      renderCollapseBtnIcon(true);
      return;
    }

    // Expanded state
    if (isCurrentlyCollapsedDom || hostEl.classList.contains("is-pane-collapsed")) {
      applySidebarCollapsedStyles(false);
      hostEl.classList.remove("is-pane-collapsed");
      hostEl.removeAttribute("data-split-collapsed");
      handle.classList.remove("is-collapsed");
      renderCollapseBtnIcon(false);
    }

    if (!dragging) {
      const saved = getSavedPx();
      if (saved !== null) {
        const clamped = _clampSplitPanePx(saved, hostRect.width, spec);
        applyGridCols(clamped);
      } else {
        clearGridCols();
      }
    }

    const panes = _getVisibleSplitPanes(hostEl);
    positionHandleFromPanes(
      hostRect,
      panes,
      dragging && Number.isFinite(lastPx) ? lastPx : null,
      dragging ? wasSnapped : false
    );
  };

  const scheduleSync = () => {
    if (!alive || rafId !== null) return;
    rafId =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => {
            rafId = null;
            if (alive) sync();
          })
        : setTimeout(() => {
            rafId = null;
            if (alive) sync();
          }, 16);
  };

  const toggleCollapsed = () => {
    if (!alive || !spec.collapsible) return;
    const nextCollapsed = !getSavedCollapsed();
    persistCollapsed(nextCollapsed);
    view?.plugin?.playSound?.("click");
    sync();
    scheduleSync();
  };

  const resetSplit = () => {
    const settings = view?.plugin?.settings;
    if (settings?.studioPaneSplits && typeof settings.studioPaneSplits === "object") {
      delete settings.studioPaneSplits[spec.id];
      delete settings.studioPaneSplits[collapseKey];
    }
    applySidebarCollapsedStyles(false);
    hostEl.classList.remove("is-pane-collapsed");
    hostEl.removeAttribute("data-split-collapsed");
    handle.classList.remove("is-collapsed", "is-snapped");
    renderCollapseBtnIcon(false);
    clearGridCols();
    if (typeof view?.plugin?.saveSettings === "function") {
      view.plugin.saveSettings();
    }
    view?.plugin?.playSound?.("click");
    if (typeof Notice === "function") {
      new Notice("Pane width reset");
    }
    sync();
    scheduleSync();
  };

  const detachDragWindowListeners = () => {
    if (typeof window !== "undefined") {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
    }
  };

  const finishDrag = (commit) => {
    if (!dragging) return;
    dragging = false;
    wasSnapped = false;
    detachDragWindowListeners();
    if (activePointerId !== null && typeof handle.releasePointerCapture === "function") {
      try {
        if (!handle.hasPointerCapture || handle.hasPointerCapture(activePointerId)) {
          handle.releasePointerCapture(activePointerId);
        }
      } catch (_) {}
    }
    activePointerId = null;
    handle.classList.remove("is-dragging", "is-snapped");
    hostEl.classList.remove("is-split-dragging", "is-resizing-split");
    document.body?.classList?.remove("at-split-dragging");

    if (commit && didMove && Number.isFinite(lastPx)) {
      persistPx(lastPx);
      view?.plugin?.playSound?.("click");
    }
    scheduleSync();
  };

  const onPointerMove = (e) => {
    if (!dragging || !alive) return;
    if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    const dx = e.clientX - startX;
    if (Math.abs(dx) >= 1) didMove = true;
    const raw = spec.applyMode === "grid-second" ? startPx - dx : startPx + dx;
    const clampedPx = _clampSplitPanePx(raw, usableW, spec);
    const snapRes = _applySplitMagneticSnap(clampedPx, spec.defaultPx, 8);
    const finalPx = _clampSplitPanePx(snapRes.px, usableW, spec);
    const isSnapped = Boolean(snapRes.snapped && finalPx === Math.round(spec.defaultPx));

    if (isSnapped && !wasSnapped) {
      view?.plugin?.playSound?.("click");
    }
    wasSnapped = isSnapped;
    handle.classList.toggle("is-snapped", isSnapped);

    lastPx = finalPx;
    applyGridCols(finalPx);

    const hostRect = hostEl.getBoundingClientRect();
    const panes = _getVisibleSplitPanes(hostEl);
    positionHandleFromPanes(hostRect, panes, finalPx, isSnapped);
  };

  const onPointerEnd = (e) => {
    if (!dragging) return;
    if (activePointerId !== null && e && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    finishDrag(e?.type !== "pointercancel");
  };

  const onPointerDown = (e) => {
    if (!alive) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (collapseBtn && (e.target === collapseBtn || collapseBtn.contains(e.target))) return;
    if (getSavedCollapsed()) return;

    const hostRect = hostEl.getBoundingClientRect();
    if (!hostRect || hostRect.width < minW) return;
    const panes = _getVisibleSplitPanes(hostEl);
    if (panes.length < 2) return;

    e.preventDefault();
    e.stopPropagation();

    const left = panes[0];
    const right = panes[1];
    const gapPx = Math.max(0, right.rect.left - left.rect.right);
    usableW = Math.max(300, hostRect.width - gapPx);
    startX = e.clientX;
    startPx = spec.applyMode === "grid-second" ? right.rect.width : left.rect.width;
    lastPx = Math.round(startPx);
    didMove = false;
    wasSnapped = Math.abs(lastPx - Math.round(spec.defaultPx)) <= 1;
    dragging = true;
    activePointerId = e.pointerId !== undefined ? e.pointerId : null;

    handle.classList.add("is-dragging");
    handle.classList.toggle("is-snapped", wasSnapped);
    hostEl.classList.add("is-split-dragging", "is-resizing-split");
    document.body?.classList?.add("at-split-dragging");
    readout.textContent = _formatSplitReadout(lastPx, hostRect.width, wasSnapped);

    if (activePointerId !== null && typeof handle.setPointerCapture === "function") {
      try {
        handle.setPointerCapture(activePointerId);
      } catch (_) {}
    }
    if (typeof window !== "undefined") {
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerEnd);
      window.addEventListener("pointercancel", onPointerEnd);
    }
  };

  const onDblClick = (e) => {
    if (collapseBtn && (e.target === collapseBtn || collapseBtn.contains(e.target))) return;
    e.preventDefault();
    e.stopPropagation();
    resetSplit();
  };

  const onKeyDown = (e) => {
    if (!alive) return;
    if (collapseBtn && (e.target === collapseBtn || collapseBtn.contains(e.target))) return;
    if (e.key === "Home" || e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      resetSplit();
      return;
    }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (getSavedCollapsed()) {
      e.preventDefault();
      e.stopPropagation();
      toggleCollapsed();
      return;
    }
    const hostRect = hostEl.getBoundingClientRect();
    if (!hostRect || hostRect.width < minW) return;
    const panes = _getVisibleSplitPanes(hostEl);
    if (panes.length < 2) return;

    e.preventDefault();
    e.stopPropagation();

    const left = panes[0];
    const right = panes[1];
    const gapPx = Math.max(0, right.rect.left - left.rect.right);
    const availW = Math.max(300, hostRect.width - gapPx);
    const curPx = spec.applyMode === "grid-second" ? right.rect.width : left.rect.width;
    const step = e.shiftKey ? 40 : 16;
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const delta = spec.applyMode === "grid-second" ? -dir * step : dir * step;
    const nextPx = _clampSplitPanePx(curPx + delta, availW, spec);

    applyGridCols(nextPx);
    persistPx(nextPx);
    view?.plugin?.playSound?.("click");
    const updatedRect = hostEl.getBoundingClientRect();
    const updatedPanes = _getVisibleSplitPanes(hostEl);
    positionHandleFromPanes(updatedRect, updatedPanes, nextPx, false);
  };

  const onCollapsePointerDown = (e) => {
    e.stopPropagation();
  };
  const onCollapseDblClick = (e) => {
    e.stopPropagation();
  };
  const onCollapseClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleCollapsed();
  };

  handle.addEventListener("pointerdown", onPointerDown);
  handle.addEventListener("dblclick", onDblClick);
  handle.addEventListener("keydown", onKeyDown);
  if (collapseBtn) {
    collapseBtn.addEventListener("pointerdown", onCollapsePointerDown);
    collapseBtn.addEventListener("dblclick", onCollapseDblClick);
    collapseBtn.addEventListener("click", onCollapseClick);
  }

  if (typeof window !== "undefined") {
    window.addEventListener("resize", scheduleSync, { passive: true });
  }

  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(scheduleSync);
    try {
      ro.observe(hostEl);
      for (let i = 0; i < Math.min(hostEl.children.length, 4); i++) {
        const ch = hostEl.children[i];
        if (ch && ch !== handle) ro.observe(ch);
      }
    } catch (_) {}
  }

  // Apply persisted width/collapsed state & measure immediately, then re-verify after paint
  sync();
  scheduleSync();

  return {
    sync,
    destroy() {
      alive = false;
      if (dragging) finishDrag(false);
      detachDragWindowListeners();
      if (rafId !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else clearTimeout(rafId);
        rafId = null;
      }
      handle.removeEventListener("pointerdown", onPointerDown);
      handle.removeEventListener("dblclick", onDblClick);
      handle.removeEventListener("keydown", onKeyDown);
      if (collapseBtn) {
        collapseBtn.removeEventListener("pointerdown", onCollapsePointerDown);
        collapseBtn.removeEventListener("dblclick", onCollapseDblClick);
        collapseBtn.removeEventListener("click", onCollapseClick);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", scheduleSync);
      }
      try {
        ro?.disconnect();
      } catch (_) {}
      ro = null;
      applySidebarCollapsedStyles(false);
      hostEl.classList.remove("is-split-dragging", "is-resizing-split", "is-pane-collapsed");
      hostEl.removeAttribute("data-split-collapsed");
      document.body?.classList?.remove("at-split-dragging");
      if (handle.parentNode) handle.remove();
    },
  };
}

/**
 * Bind always-available hover-draggable split-pane resizers to all multi-pane
 * Studio layouts inside rootEl, with dynamic child-addition/class discovery
 * and single-call destroy().
 */
function bindAtelierSplitResizers(rootEl, view) {
  if (typeof document === "undefined" || !rootEl) {
    return { refresh() {}, destroy() {} };
  }

  const bound = new Map();
  let alive = true;
  let rootMo = null;
  let scanRaf = null;

  const scan = () => {
    if (!alive || !rootEl.isConnected) return;

    // Prune disconnected hosts or hosts that shrunk below split threshold / lost selector match
    for (const [el, entry] of bound.entries()) {
      const minW = Math.max(760, Number(entry.spec.minContainerWidth) || 760);
      const rect = el.isConnected ? el.getBoundingClientRect() : null;
      const stillMatches = el.isConnected && (!el.matches || el.matches(entry.spec.selector));
      if (!stillMatches || !rect || rect.width < minW) {
        if (el.isConnected) {
          if (el.style.gridTemplateColumns) el.style.gridTemplateColumns = "";
          if (el.style.columnGap) el.style.columnGap = "";
          el.removeAttribute("data-split-width");
        }
        entry.ctrl.destroy();
        bound.delete(el);
      }
    }

    for (const spec of ATELIER_SPLIT_TARGETS) {
      const minW = Math.max(760, Number(spec.minContainerWidth) || 760);
      const matches = [];
      if (rootEl.matches && rootEl.matches(spec.selector)) matches.push(rootEl);
      rootEl.querySelectorAll(spec.selector).forEach((el) => matches.push(el));
      for (const el of matches) {
        if (bound.has(el)) {
          bound.get(el).ctrl.sync();
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (!rect || rect.width < minW) {
          if (el.style.gridTemplateColumns) {
            el.style.gridTemplateColumns = "";
            el.style.columnGap = "";
            el.removeAttribute("data-split-width");
          }
          continue;
        }
        const panes = _getVisibleSplitPanes(el);
        if (panes.length < 2) continue;
        const sideBySide =
          panes[1].rect.left >= panes[0].rect.right - 8 &&
          panes[1].rect.left - panes[0].rect.left > 40;
        if (!sideBySide) continue;

        const ctrl = _attachSingleSplitResizer(el, spec, view);
        bound.set(el, { spec, ctrl });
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
  scheduleScan();

  if (typeof window !== "undefined") {
    window.addEventListener("resize", scheduleScan, { passive: true });
  }

  if (typeof MutationObserver !== "undefined") {
    rootMo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "childList" && (m.addedNodes?.length || m.removedNodes?.length)) {
          // Ignore mutations caused solely by our own handle injection
          const onlyHandles =
            Array.from(m.addedNodes || []).every((n) => n?.classList?.contains?.("at-split-handle")) &&
            Array.from(m.removedNodes || []).every((n) => n?.classList?.contains?.("at-split-handle"));
          if (!onlyHandles) {
            scheduleScan();
            return;
          }
        } else if (m.type === "attributes" && m.attributeName === "class") {
          const target = m.target;
          if (
            target &&
            (bound.has(target) ||
              target.classList?.contains("at-cal-layout") ||
              target.classList?.contains("at-day-layout"))
          ) {
            scheduleScan();
            return;
          }
        }
      }
    });
    try {
      rootMo.observe(rootEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class"],
      });
    } catch (_) {}
  }

  return {
    refresh() {
      scan();
    },
    destroy() {
      alive = false;
      if (scanRaf !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(scanRaf);
        else clearTimeout(scanRaf);
        scanRaf = null;
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", scheduleScan);
      }
      try {
        rootMo?.disconnect();
      } catch (_) {}
      rootMo = null;
      for (const entry of bound.values()) {
        try {
          entry.ctrl.destroy();
        } catch (_) {}
      }
      bound.clear();
    },
  };
}
