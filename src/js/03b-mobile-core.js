/* ==========================================================================
   MOBILE & READER TOUCH CORE — Pure Touch Ergonomics & Tap-Zone Geometry
   Extends CORE (loaded right after 03-epub-core.js via build.mjs).
   Zero DOM / Node dependencies; 100% mobile-safe & unit-testable.
   ========================================================================== */
const READER_IGNORED_TAP_TAGS = new Set([
  "A",
  "BUTTON",
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "OPTION",
  "SUMMARY",
  "LABEL",
  "IMG",
  "VIDEO",
  "AUDIO",
  "MARK",
]);

const READER_IGNORED_TAP_ROLES = new Set([
  "button",
  "link",
  "slider",
  "switch",
  "tab",
  "menuitem",
  "checkbox",
  "radio",
  "textbox",
  "combobox",
  "listbox",
  "option",
]);

Object.assign(CORE, {
  /**
   * Classify a tap X coordinate within the reader stage rect into
   * "prev" (left edgeRatio), "next" (right edgeRatio), or "center".
   */
  classifyReaderTapZone(clientX, rect, opts = {}) {
    const x = Number(clientX);
    if (!Number.isFinite(x) || !rect || typeof rect !== "object") return "center";
    const width = Number(rect.width);
    const left = Number.isFinite(Number(rect.left)) ? Number(rect.left) : 0;
    if (!Number.isFinite(width) || width <= 0) return "center";

    const rawRatio =
      opts && typeof opts.edgeRatio === "number" && Number.isFinite(opts.edgeRatio)
        ? opts.edgeRatio
        : 0.22;
    const edgeRatio = Math.max(0, Math.min(0.49, rawRatio));
    if (edgeRatio <= 0) return "center";

    const rel = (x - left) / width;
    if (rel < edgeRatio) return "prev";
    if (rel > 1 - edgeRatio) return "next";
    return "center";
  },

  /**
   * Classify a horizontal touch gesture as "left" (next), "right" (prev), or null
   * when vertical scroll dominates or distance/duration fail ergonomic thresholds.
   */
  classifySwipeGesture(dx, dy, elapsedMs, opts = {}) {
    const numDx = Number(dx);
    const numDy = Number(dy);
    if (!Number.isFinite(numDx) || !Number.isFinite(numDy)) return null;

    const minDistance =
      opts && typeof opts.minDistance === "number" && Number.isFinite(opts.minDistance)
        ? Math.max(1, opts.minDistance)
        : 56;
    const maxVertical =
      opts && typeof opts.maxVertical === "number" && Number.isFinite(opts.maxVertical)
        ? Math.max(0, opts.maxVertical)
        : 75;
    const dominanceRatio =
      opts && typeof opts.dominanceRatio === "number" && Number.isFinite(opts.dominanceRatio)
        ? Math.max(1, opts.dominanceRatio)
        : 1.4;
    const maxElapsedMs =
      opts && typeof opts.maxElapsedMs === "number" && Number.isFinite(opts.maxElapsedMs)
        ? Math.max(1, opts.maxElapsedMs)
        : 700;

    if (elapsedMs !== undefined && elapsedMs !== null) {
      const ms = Number(elapsedMs);
      if (!Number.isFinite(ms) || ms < 0 || ms > maxElapsedMs) return null;
    }

    const absX = Math.abs(numDx);
    const absY = Math.abs(numDy);
    if (absX < minDistance) return null;
    if (absY > maxVertical) return null;
    if (absX <= absY * dominanceRatio) return null;

    return numDx < 0 ? "left" : "right";
  },

  /**
   * Pure decision helper: return true when a reader stage tap should NOT trigger
   * tap-zone pagination or quiet-mode toggling.
   */
  shouldIgnoreReaderTapTarget(info = {}, opts = {}) {
    const src = info && typeof info === "object" ? info : {};
    const maxMovePx =
      opts && typeof opts.maxMovePx === "number" && Number.isFinite(opts.maxMovePx)
        ? Math.max(0, opts.maxMovePx)
        : 12;

    if (src.hasTextSelection) return true;
    if (src.isInteractive) return true;

    if (src.movedPx !== undefined && src.movedPx !== null) {
      const moved = Number(src.movedPx);
      if (Number.isFinite(moved) && Math.abs(moved) > maxMovePx) return true;
    }

    const tag = String(src.tagName || "").trim().toUpperCase();
    if (tag && READER_IGNORED_TAP_TAGS.has(tag)) return true;

    const role = String(src.role || "").trim().toLowerCase();
    if (role && READER_IGNORED_TAP_ROLES.has(role)) return true;

    const cls = String(src.className || "");
    if (
      cls &&
      /\b(at-hl|at-hl-popover|at-fn-popover|at-reader-ch-note-card|at-reader-chnote-box|at-reader-appear-pop|at-reader-drawer|at-reader-topbar|at-reader-bar|at-reader-bottom|at-reader-footer)\b/.test(
        cls
      )
    ) {
      return true;
    }

    return false;
  },
});
