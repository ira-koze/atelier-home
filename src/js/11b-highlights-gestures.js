/**
 * ============================================================================
 * THE ATELIER — Highlights Review gestures (11b)
 * ============================================================================
 * Drag / swipe the review card: right = Keep, left = Snooze, up = Mastered.
 * Works with mouse, pen and touch; buttons and links inside the card still click.
 */
(function () {
  const PREVIEW_THRESH = 24;
  const COMMIT_THRESH = 96;
  class _HighlightGestureMethods {
    _bindReviewSwipe(card, onAct) {
      if (!card || typeof onAct !== "function") return;
      card.classList.add("is-swipeable");
      const badge = card.createDiv({ cls: "at-review-swipe-badge", attr: { "aria-hidden": "true" } });
      let start = null;
      let committed = false;
      let settleTimer = 0;
      let flyTimer = 0;

      const pickDirection = (dx, dy, thresh) => {
        if (-dy > thresh && Math.abs(dy) > Math.abs(dx)) return "mastered";
        if (dx > thresh) return "keep";
        if (dx < -thresh) return "snooze";
        return "";
      };

      const LABEL = { keep: "Keep", snooze: "Snooze", mastered: "Mastered" };

      const clearTimers = () => {
        if (settleTimer) {
          clearTimeout(settleTimer);
          settleTimer = 0;
        }
        if (flyTimer) {
          clearTimeout(flyTimer);
          flyTimer = 0;
        }
      };

      const reset = () => {
        card.style.transform = "";
        card.style.removeProperty("--swipe-p");
        card.classList.remove("is-dragging", "is-armed", "swipe-keep", "swipe-snooze", "swipe-mastered");
        badge.textContent = "";
      };

      const releaseCapture = (pointerId) => {
        try {
          if (card.hasPointerCapture?.(pointerId)) card.releasePointerCapture(pointerId);
        } catch (_) {}
      };

      card.addEventListener("pointerdown", (e) => {
        if (committed || e.button > 0) return;
        if (e.target.closest("button, a, input, textarea, select, [contenteditable='true']")) return;
        if (settleTimer) {
          clearTimeout(settleTimer);
          settleTimer = 0;
          card.classList.remove("is-settling");
        }
        start = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
      });

      card.addEventListener("pointermove", (e) => {
        if (!start || e.pointerId !== start.id || committed) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (!start.moved) {
          // Yield downward drags to native vertical scroll on touch/trackpad
          if (dy > 14 && Math.abs(dy) > Math.abs(dx)) {
            start = null;
            return;
          }
          if (Math.hypot(dx, dy) < 8) return;
          start.moved = true;
          try {
            card.setPointerCapture(e.pointerId);
          } catch (_) {}
          card.classList.add("is-dragging");
        }
        e.preventDefault();
        const preview = pickDirection(dx, dy, PREVIEW_THRESH);
        const armed = Boolean(pickDirection(dx, dy, COMMIT_THRESH));
        const p = Math.min(1, Math.max(Math.abs(dx), -dy, 0) / COMMIT_THRESH);
        card.style.setProperty("--swipe-p", p.toFixed(2));
        card.style.transform = `translate(${dx}px, ${Math.min(0, dy)}px) rotate(${(dx / 28).toFixed(2)}deg)`;
        card.classList.toggle("swipe-keep", preview === "keep");
        card.classList.toggle("swipe-snooze", preview === "snooze");
        card.classList.toggle("swipe-mastered", preview === "mastered");
        card.classList.toggle("is-armed", armed);
        badge.textContent = preview ? LABEL[preview] : "";
      });

      const end = (e) => {
        if (!start || e.pointerId !== start.id) return;
        const moved = start.moved;
        const act = moved ? pickDirection(e.clientX - start.x, e.clientY - start.y, COMMIT_THRESH) : "";
        const pid = start.id;
        start = null;
        releaseCapture(pid);
        if (!act || committed) {
          if (moved) {
            card.classList.add("is-settling");
            reset();
            settleTimer = setTimeout(() => {
              settleTimer = 0;
              if (card.isConnected) card.classList.remove("is-settling");
            }, 260);
          }
          return;
        }
        committed = true;
        const fly =
          act === "mastered"
            ? "translate(0,-120%)"
            : `translate(${act === "keep" ? 130 : -130}%, 0) rotate(${act === "keep" ? 10 : -10}deg)`;
        card.classList.add("is-flying");
        card.style.transform = fly;
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        flyTimer = setTimeout(() => {
          flyTimer = 0;
          if (!card.isConnected) return;
          onAct(act);
        }, reduce ? 0 : 220);
      };

      const cancel = (e) => {
        if (!start || (e && e.pointerId !== start.id)) return;
        const pid = start.id;
        start = null;
        releaseCapture(pid);
        if (!committed) reset();
      };

      card.addEventListener("pointerup", end);
      card.addEventListener("pointercancel", cancel);
      card.addEventListener("lostpointercapture", cancel);
      this._registerCleanup?.(clearTimers);
    }
  }
  for (const k of Object.getOwnPropertyNames(_HighlightGestureMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _HighlightGestureMethods.prototype[k];
  }
})();
