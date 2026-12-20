/* ==========================================================================
   ORGANIC PROGRESSIVE DISCOVERY PURE CORE (02u-progressive-discovery-core.js)
   Extends CORE (auto-globbed right after 02t-optical-covers-core.js via build.mjs).
   Zero DOM / zero Node dependencies — pure, deterministic, mobile-safe.
   When settings.progressiveDiscovery is true, secondary/power tools start
   quietly tucked behind progressive disclosure triggers and remember once
   the user engages them. Toggling progressiveDiscovery off reveals everything
   immediately.
   ========================================================================== */

(function extendCoreWithProgressiveDiscovery() {
  const DISCOVERY_MILESTONES = Object.freeze({
    "bookmarks-exports": Object.freeze({
      id: "bookmarks-exports",
      surface: "bookmarks",
      group: "overflow",
      title: "Export & Backup",
      description: "Download bookmarks as Clean Markdown, JSON, CSV, or Browser HTML.",
      ctaLabel: "Open Export & Backup",
      icon: "download",
      defaultTucked: true,
    }),
    "bookmarks-clipper": Object.freeze({
      id: "bookmarks-clipper",
      surface: "bookmarks",
      group: "overflow",
      title: "Save from Browser",
      description: "Clip links in one click with the Bookmarklet or native Manifest V3 extension.",
      ctaLabel: "Set up Browser Clipper",
      icon: "external-link",
      defaultTucked: true,
    }),
    "bookmarks-flows": Object.freeze({
      id: "bookmarks-flows",
      surface: "bookmarks",
      group: "sidebar",
      title: "Saved Search Flows",
      description: "Save recurring filter combinations for instant recall.",
      ctaLabel: "Create a Flow",
      icon: "compass",
      defaultTucked: true,
    }),
    "agenda-habits-nudge": Object.freeze({
      id: "agenda-habits-nudge",
      surface: "agenda",
      group: "nudge",
      title: "Habits & Rhythm",
      description: "Pair your daily schedule with calm habit streaks.",
      ctaLabel: "Open Habits",
      icon: "repeat",
      defaultTucked: true,
    }),
    "custom-board-templates": Object.freeze({
      id: "custom-board-templates",
      surface: "boards",
      group: "templates",
      title: "Custom Board Templates",
      description: "Save your own reusable board layouts or hide built-in starters.",
      ctaLabel: "Customize Templates",
      icon: "layers",
      defaultTucked: true,
    }),
    "canvas-free-layout": Object.freeze({
      id: "canvas-free-layout",
      surface: "home",
      group: "customize",
      title: "Side-by-Side Canvas",
      description: "Drop any card on the left or right edge of another card to split a row.",
      ctaLabel: "Got it",
      icon: "columns",
      defaultTucked: true,
    }),
    "teleprompter-voice": Object.freeze({
      id: "teleprompter-voice",
      surface: "content",
      group: "teleprompter",
      title: "Voice-Follow Teleprompter",
      description: "Pace your script automatically as you speak.",
      ctaLabel: "Try Voice Follow",
      icon: "mic",
      defaultTucked: true,
    }),
    "profile-wrapped": Object.freeze({
      id: "profile-wrapped",
      surface: "profile",
      group: "wrapped",
      title: "Atelier Wrapped",
      description: "Open your interactive Year-in-Review and shareable export studio anytime.",
      ctaLabel: "Open Wrapped",
      icon: "award",
      defaultTucked: true,
    }),
  });

  function _normalizeDiscoveryId(featureId) {
    return String(featureId || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function _readDiscoveredList(settings) {
    const raw = Array.isArray(settings?.discoveredFeatures) ? settings.discoveredFeatures : [];
    const seen = new Set();
    const out = [];
    for (const entry of raw) {
      const id = _normalizeDiscoveryId(entry);
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }

  function _readDismissedTips(settings) {
    const raw = Array.isArray(settings?.dismissedTips) ? settings.dismissedTips : [];
    const set = new Set();
    for (const tip of raw) {
      const id = String(tip || "").trim().toLowerCase();
      if (id) set.add(id);
    }
    return set;
  }

  function hasDiscoveredFeature(settings, featureId) {
    const id = _normalizeDiscoveryId(featureId);
    if (!id) return false;
    return _readDiscoveredList(settings).includes(id);
  }

  function isFeatureRevealed(settings, featureId) {
    const id = _normalizeDiscoveryId(featureId);
    if (!id) return true;
    // Toggling progressiveDiscovery OFF reveals all tucked power tools immediately
    if (settings && settings.progressiveDiscovery === false) return true;
    return _readDiscoveredList(settings).includes(id);
  }

  function markFeatureDiscovered(settings, featureId) {
    const id = _normalizeDiscoveryId(featureId);
    if (!id) {
      return {
        changed: false,
        featureId: "",
        discoveredFeatures: _readDiscoveredList(settings),
      };
    }
    const existing = _readDiscoveredList(settings);
    if (existing.includes(id)) {
      if (settings && typeof settings === "object" && !Array.isArray(settings.discoveredFeatures)) {
        settings.discoveredFeatures = existing;
      }
      return {
        changed: false,
        featureId: id,
        discoveredFeatures: existing,
      };
    }
    const next = [...existing, id].slice(-128);
    if (settings && typeof settings === "object") {
      settings.discoveredFeatures = next;
    }
    return {
      changed: true,
      featureId: id,
      discoveredFeatures: next,
    };
  }

  function resetDiscoveredFeatures(settings) {
    const prev = _readDiscoveredList(settings);
    if (settings && typeof settings === "object") {
      settings.discoveredFeatures = [];
    }
    return {
      changed: prev.length > 0,
      discoveredFeatures: [],
    };
  }

  function _makeHint(milestone, overrides = {}) {
    const id = `discovery:${milestone.id}`;
    return {
      id,
      featureId: milestone.id,
      surface: milestone.surface,
      title: overrides.title || milestone.title,
      body: overrides.body || milestone.description,
      ctaLabel: overrides.ctaLabel || milestone.ctaLabel,
      icon: overrides.icon || milestone.icon || "lightbulb",
    };
  }

  function getContextualDiscoveryHint(surface, context = {}, settings = {}) {
    if (settings && settings.progressiveDiscovery === false) return null;
    const surf = String(surface || "").trim().toLowerCase();
    if (!surf) return null;

    const ctx = context && typeof context === "object" ? context : {};
    const discovered = new Set(_readDiscoveredList(settings));
    const dismissed = _readDismissedTips(settings);
    const isEligible = (featureId) => {
      const clean = _normalizeDiscoveryId(featureId);
      if (!clean) return false;
      if (discovered.has(clean)) return false;
      if (dismissed.has(`discovery:${clean}`) || dismissed.has(clean)) return false;
      return Boolean(DISCOVERY_MILESTONES[clean]);
    };

    if (surf === "bookmarks") {
      const bmCount = Math.max(0, Number(ctx.bookmarkCount ?? ctx.count ?? 0) || 0);
      if (bmCount >= 3 && !ctx.hasUsedClipper && isEligible("bookmarks-clipper")) {
        return _makeHint(DISCOVERY_MILESTONES["bookmarks-clipper"], {
          title: "Save pages from any browser in one click",
          body: "Drag the Atelier Bookmarklet to your bookmarks bar or load the Manifest V3 browser extension.",
        });
      }
      if (bmCount >= 10 && isEligible("bookmarks-exports")) {
        return _makeHint(DISCOVERY_MILESTONES["bookmarks-exports"], {
          title: "Portable backups live under ⋯ → Export & Backup",
          body: "Export your bookmarks anytime as Clean Markdown, JSON, CSV, or Browser HTML.",
        });
      }
      if (bmCount >= 6 && Number(ctx.flowCount || 0) === 0 && isEligible("bookmarks-flows")) {
        return _makeHint(DISCOVERY_MILESTONES["bookmarks-flows"], {
          title: "Turn repeat searches into Saved Flows",
          body: "Pin dynamic tag, collection, or unread filters in the sidebar for 1-click access.",
        });
      }
      return null;
    }

    if (surf === "agenda" || surf === "calendar" || surf === "tasks") {
      const habitsOn = ctx.habitsEnabled !== false && settings?.showHabits !== false;
      const signal = Math.max(0, Number(ctx.completedTasksToday ?? ctx.taskCount ?? 0) || 0);
      if (habitsOn && signal >= 2 && isEligible("agenda-habits-nudge")) {
        return _makeHint(DISCOVERY_MILESTONES["agenda-habits-nudge"], {
          title: "Pair your schedule with daily Habits",
          body: "Track quiet daily rituals in Grid, Rings, or List view without leaving your agenda.",
        });
      }
      return null;
    }

    if (surf === "boards" || surf === "templates") {
      const boardCount = Math.max(0, Number(ctx.boardCount ?? ctx.noteCount ?? 0) || 0);
      if (boardCount >= 2 && isEligible("custom-board-templates")) {
        return _makeHint(DISCOVERY_MILESTONES["custom-board-templates"], {
          title: "Save your own board templates",
          body: "Add custom templates or hide built-in starters anytime from Template Studio.",
        });
      }
      return null;
    }

    if (surf === "home" || surf === "canvas") {
      if (ctx.customizeMode && isEligible("canvas-free-layout")) {
        return _makeHint(DISCOVERY_MILESTONES["canvas-free-layout"], {
          title: "Drag onto any card's left or right edge to split a row",
          body: "Place cards side by side or anchor half-width cards left or right freely.",
        });
      }
      return null;
    }

    if (surf === "content" || surf === "teleprompter") {
      if (ctx.teleprompterOpen && isEligible("teleprompter-voice")) {
        return _makeHint(DISCOVERY_MILESTONES["teleprompter-voice"], {
          title: "Hands-free Voice Follow is built in",
          body: "Turn on Voice Follow to scroll and highlight each spoken word automatically.",
        });
      }
      return null;
    }

    if (surf === "profile") {
      const activeDays = Math.max(0, Number(ctx.activeDays ?? 0) || 0);
      if (activeDays >= 3 && isEligible("profile-wrapped")) {
        return _makeHint(DISCOVERY_MILESTONES["profile-wrapped"], {
          title: "Your Atelier Wrapped is ready anytime",
          body: "Explore your interactive Year-in-Review and export clean shareable posters offline.",
        });
      }
      return null;
    }

    return null;
  }

  Object.assign(CORE, {
    DISCOVERY_MILESTONES,
    hasDiscoveredFeature,
    isFeatureRevealed,
    isFeatureDiscovered: isFeatureRevealed,
    markFeatureDiscovered,
    resetDiscoveredFeatures,
    getContextualDiscoveryHint,
  });
})();
