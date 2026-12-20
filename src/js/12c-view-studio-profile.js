/* ==========================================================================
   THE ATELIER — Wave 14 Unified User Profile & Cross-Studio Analytics Dashboard
   (12c-view-studio-profile.js — auto-globbed after 12b-view-studio-jots.js)
   Full Grimoire Profile & Stats parity elevated across Bookmarks, Tasks,
   Reading, Jots, Content Studio & Gallery.
   ========================================================================== */

(function registerStudioProfileMethods() {
  const VALID_SCOPES = [
    ["overview", "Overview"],
    ["notes", "Notes"],
    ["tasks", "Tasks"],
    ["habits", "Habits"],
    ["reading", "Reading"],
    ["creative", "Studio"],
    ["bookmarks", "Bookmarks"],
  ];

  function plural(n, singular, pluralWord = "") {
    return Number(n) === 1 ? singular : pluralWord || `${singular}s`;
  }

  function formatCompactDuration(totalMinutes = 0) {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    if (mins < 60) return `${mins}m`;
    const hrs = mins / 60;
    return hrs >= 10 ? `${Math.round(hrs)}h` : `${hrs.toFixed(1)}h`;
  }

  function formatDeadlineMeta(deadlineIso = "", todayIso = "") {
    if (!deadlineIso) return null;
    if (typeof CORE.formatDeadlineCountdown === "function") {
      const info = CORE.formatDeadlineCountdown(deadlineIso, todayIso);
      if (info) return { label: info.label || deadlineIso, urgent: info.urgency === "overdue" || info.urgency === "urgent" };
    }
    const diffMs = Date.parse(`${deadlineIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`);
    if (!Number.isFinite(diffMs)) return { label: deadlineIso, urgent: false };
    const days = Math.round(diffMs / 86400000);
    if (days < 0) return { label: `${Math.abs(days)}d overdue`, urgent: true };
    if (days === 0) return { label: "Due today", urgent: true };
    if (days <= 3) return { label: `${days}d left`, urgent: true };
    return { label: deadlineIso.slice(5), urgent: false };
  }

  const PROF_SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function parseProfileTimestampMs(raw) {
    if (raw === null || raw === undefined || raw === "") return 0;
    if (typeof raw === "number") {
      if (!Number.isFinite(raw) || raw <= 0) return 0;
      return raw < 1e11 ? Math.round(raw * 1000) : Math.round(raw);
    }
    const s = String(raw).trim();
    if (!s) return 0;
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      if (!Number.isFinite(n) || n <= 0) return 0;
      return n < 1e11 ? Math.round(n * 1000) : Math.round(n);
    }
    const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}/.test(s) ? s.replace(/\s+/, "T") : s;
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }

  function formatProfileLastRead(tsVal) {
    if (tsVal === null || tsVal === undefined || tsVal === "" || tsVal === 0) return null;
    if (typeof CORE !== "undefined" && typeof CORE.formatLastReadLabel === "function") {
      const coreLabel = String(CORE.formatLastReadLabel(tsVal) || "").trim();
      if (!coreLabel) return null;
      const coreTip =
        typeof CORE.formatLastReadTooltip === "function"
          ? String(CORE.formatLastReadTooltip(tsVal) || "").trim()
          : "";
      return { label: coreLabel, tooltip: coreTip || coreLabel };
    }
    const ms = parseProfileTimestampMs(tsVal);
    if (!ms) return null;
    const dt = new Date(ms);
    if (Number.isNaN(dt.getTime())) return null;
    const now = new Date();
    const diffMs = Math.max(0, now.getTime() - ms);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfTarget = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
    const calDays = Math.round((startOfToday - startOfTarget) / 86400000);

    let label = "";
    if (diffMs < 60000) {
      label = "Just now";
    } else if (diffMs < 3600000) {
      label = `${Math.floor(diffMs / 60000)}m ago`;
    } else if (calDays === 0) {
      label = `${Math.floor(diffMs / 3600000)}h ago`;
    } else if (calDays === 1) {
      label = "Yesterday";
    } else if (calDays > 1 && calDays < 7) {
      label = `${calDays}d ago`;
    } else if (dt.getFullYear() === now.getFullYear()) {
      label = `${PROF_SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}`;
    } else {
      label = `${PROF_SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
    }

    const hrs24 = dt.getHours();
    const ampm = hrs24 >= 12 ? "PM" : "AM";
    const hrs12 = hrs24 % 12 || 12;
    const mins = String(dt.getMinutes()).padStart(2, "0");
    const tooltip = `${PROF_SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()} · ${hrs12}:${mins} ${ampm}`;
    return { label, tooltip };
  }

  class _StudioProfileMethods {
    _profSpaceOn(tabId) {
      const s = this.plugin?.settings || {};
      if (typeof CORE !== "undefined" && CORE) {
        if (typeof CORE.isSpaceEnabled === "function") {
          try {
            return Boolean(CORE.isSpaceEnabled(s, tabId));
          } catch (_) {}
        }
        if (typeof CORE.canvasSpaceEnabled === "function") {
          try {
            return Boolean(CORE.canvasSpaceEnabled(s, tabId));
          } catch (_) {}
        }
      }
      switch (tabId) {
        case "calendar":
          return s.showAgendaTab !== false;
        case "studio":
          return s.showContentTab !== false;
        case "library":
          return s.showLibraryTab !== false;
        case "jots":
          return s.showJotsTab !== false;
        case "gallery":
          return Boolean(s.showGalleryTab);
        case "bookmarks":
          return Boolean(s.showBookmarksTab);
        default:
          return true;
      }
    }

    _profEnabledScopes(data = null) {
      const s = this.plugin?.settings || {};
      const hasHabits = Array.isArray(data?.habits) && data.habits.some((h) => h && !h.archived);
      let scopeIds = null;
      if (typeof CORE !== "undefined" && CORE && typeof CORE.getEnabledProfileScopes === "function") {
        try {
          const ids = CORE.getEnabledProfileScopes(s, { hasHabits });
          if (Array.isArray(ids) && ids.length > 0) scopeIds = ids;
        } catch (_) {}
      }
      if (!scopeIds) {
        scopeIds = ["overview"];
        if (this._profSpaceOn("calendar")) scopeIds.push("tasks");
        if (s.showHabits !== false && (s.showHabits === true || hasHabits)) scopeIds.push("habits");
        if (this._profSpaceOn("library")) scopeIds.push("reading");
        if (this._profSpaceOn("studio") || this._profSpaceOn("jots") || this._profSpaceOn("gallery")) scopeIds.push("creative");
        if (this._profSpaceOn("bookmarks")) scopeIds.push("bookmarks");
        if (scopeIds.length <= 2) scopeIds.splice(1, 0, "notes");
      }
      const allow = new Set(scopeIds);
      const studioOn = this._profSpaceOn("studio");
      const jotSpaceEnabled = this._profSpaceOn("jots");
      const galleryOn = this._profSpaceOn("gallery");
      const creativeKinds = (studioOn ? 1 : 0) + (jotSpaceEnabled ? 1 : 0) + (galleryOn ? 1 : 0);
      const creativeLbl = creativeKinds > 1 ? "Studio" : studioOn ? "Content" : galleryOn ? "Gallery" : jotSpaceEnabled ? "Jots" : "Studio";
      const out = VALID_SCOPES.filter(([id]) => allow.has(id)).map(([id, lbl]) => [id, id === "creative" ? creativeLbl : lbl]);
      return out.length > 0 ? out : [["overview", "Overview"]];
    }

    _profNavigate(tabId, opts = {}) {
      if (typeof this.navigateToTab === "function") return this.navigateToTab(tabId, opts);
      if (typeof this._lpNavigate === "function") return this._lpNavigate(tabId, opts);
      if (!this._profSpaceOn(tabId)) {
        if (typeof opts.fallback === "function") opts.fallback();
        else new Notice(`${tabId} space is off`);
        return false;
      }
      if (typeof opts.beforeRender === "function") opts.beforeRender(this);
      this.activeTab = tabId;
      this.render({ preserveScroll: false });
      return true;
    }

    _jumpToBookmarksFromProfile(filterOpts = {}, bookmarksPool = []) {
      this._profNavigate("bookmarks", {
        beforeRender: () => {
          this.bmView = filterOpts.view || "all";
          this.bmCategory = "all";
          this.bmChannel = "all";
          this.bmCollection = "all";
          this.bmKind = filterOpts.kind || "all";
          this.bmTagFilter = filterOpts.tag || "all";
          this.bmQuery = filterOpts.query || "";
          if (filterOpts.sort) this.bmSort = filterOpts.sort;

          const col = String(filterOpts.collection || "").trim();
          if (col && col.toLowerCase() !== "all") {
            const low = col.toLowerCase();
            const pool = Array.isArray(bookmarksPool) ? bookmarksPool : [];
            const hasChannelMatch = pool.some(
              (b) =>
                (Array.isArray(b?.channels) && b.channels.some((c) => String(c || "").toLowerCase() === low)) ||
                (Array.isArray(b?.collections) && b.collections.some((c) => String(c || "").toLowerCase() === low))
            );
            const hasCategoryMatch = pool.some((b) => String(b?.category || "").toLowerCase() === low);
            if (hasChannelMatch) {
              this.bmChannel = col;
              this.bmCollection = col;
            } else if (hasCategoryMatch) {
              this.bmCategory = col;
            } else {
              this.bmQuery = col;
            }
          } else if (filterOpts.category && filterOpts.category !== "all") {
            this.bmCategory = filterOpts.category;
          }
          this.plugin.playSound?.("tab");
        },
      });
    }

    _jumpToTasksFromProfile(filter = "today") {
      this._profNavigate("calendar", {
        beforeRender: () => {
          this.plugin.playSound?.("tab");
          this.calMode = "tasks";
          if (filter) this.taskListFilter = filter;
        },
      });
    }

    _jumpToLibraryFromProfile(filter = "reading") {
      this._profNavigate("library", {
        beforeRender: () => {
          this.plugin.playSound?.("tab");
          if (filter) this.libFilter = filter;
        },
      });
    }

    _jumpToStudioFromProfile(tabId = "jots") {
      this._profNavigate(tabId, {
        beforeRender: () => {
          this.plugin.playSound?.("tab");
        },
      });
    }

    _openProfileBookmark(bm) {
      if (!bm || !bm.url) return;
      if (typeof this.openBookmarkLink === "function") {
        this.openBookmarkLink(bm);
        return;
      }
      if (typeof this.openBookmarkExternal === "function") {
        this.openBookmarkExternal(bm);
        return;
      }
      if (typeof this.recordBookmarkOpen === "function") {
        this.recordBookmarkOpen(bm);
      } else if (typeof this.trackBookmarkOpen === "function") {
        this.trackBookmarkOpen(bm);
      }
      window.open(bm.url, "_blank", "noopener,noreferrer");
    }

    _renderProfileBookmarkThumb(parent, bm) {
      const thumb = parent.createDiv({ cls: "at-prof-bm-thumb" });
      const mono = (bm.accentSeed?.monogram || (bm.domain || bm.title || "B").slice(0, 2)).toUpperCase();
      if (!this._profFailedImgUrls) this._profFailedImgUrls = new Set();
      const applyFallback = () => {
        thumb.empty();
        thumb.addClass("is-monogram");
        if (bm.accentSeed?.accent) {
          thumb.style.setProperty("--at-prof-thumb-accent", bm.accentSeed.accent);
        }
        thumb.createSpan({ cls: "at-prof-bm-mono", text: mono });
      };
      const isLocalOrSafeSrc = (src) => {
        const s = String(src || "").trim();
        if (!s) return "";
        if (/^(?:data:image\/|app:\/\/|capacitor:\/\/|https?:\/\/(?:localhost|127\.0\.0\.1)(?:[:/]|$))/i.test(s)) return s;
        if (!/^https?:\/\//i.test(s) && typeof this.resolveAsset === "function") {
          return this.resolveAsset(s) || "";
        }
        return "";
      };
      const coverRaw = String(bm.image || "").trim();
      const coverSrc =
        coverRaw && !this._profFailedImgUrls.has(coverRaw)
          ? /^https?:\/\//i.test(coverRaw)
            ? coverRaw
            : isLocalOrSafeSrc(coverRaw)
          : "";
      const safeIconSrc = !coverSrc ? isLocalOrSafeSrc(bm.icon) : "";
      const finalSrc = coverSrc || safeIconSrc;
      applyFallback();
      if (finalSrc && !this._profFailedImgUrls.has(finalSrc)) {
        const img = thumb.createEl("img", {
          cls: coverSrc ? "at-prof-bm-img" : "at-prof-bm-ico",
          attr: { src: finalSrc, alt: "", decoding: "async", referrerpolicy: "no-referrer" },
        });
        img.addEventListener("load", () => {
          if (img.naturalWidth > 0) {
            thumb.removeClass("is-monogram");
            thumb.querySelector(".at-prof-bm-mono")?.remove();
            img.addClass("is-loaded");
          } else {
            this._profFailedImgUrls.add(finalSrc);
            if (coverRaw) this._profFailedImgUrls.add(coverRaw);
            img.remove();
          }
        });
        img.addEventListener("error", () => {
          this._profFailedImgUrls.add(finalSrc);
          if (coverRaw) this._profFailedImgUrls.add(coverRaw);
          img.remove();
        });
      }
      return thumb;
    }

    _renderProfileBookmarksSection(root, stats, data, opts = {}) {
      const bm = stats.bookmarks;
      const bmPool = Array.isArray(data?.bookmarks) ? data.bookmarks : [];
      const sec = root.createDiv({ cls: "at-prof-section at-prof-bookmarks-section" });

      if (opts.showSectionBar) {
        const bar = sec.createDiv({ cls: "at-prof-sec-head" });
        bar.createEl("h3", { cls: "at-prof-sec-title", text: "Bookmarks Insights" });
        const openBmBtn = bar.createEl("button", {
          cls: "at-sec-link",
          attr: { type: "button", "data-action": "profile-open-bookmarks" },
        });
        setAtButtonContent(openBmBtn, "arrow-right", "Open Bookmarks", { iconPos: "right", size: 12 });
        openBmBtn.addEventListener("click", () => this._jumpToBookmarksFromProfile({ view: "all" }, bmPool));
      }

      // 1. KPI Grid (Tabular Numerals — full Grimoire Profile parity)
      const bmMetricsLblId = "at-prof-bm-metrics-lbl";
      sec.createSpan({ cls: "at-sr-only", text: "Bookmarks metrics", attr: { id: bmMetricsLblId } });
      const kpiGrid = sec.createDiv({ cls: "at-prof-kpi-grid", attr: { role: "region", "aria-labelledby": bmMetricsLblId } });
      const kpis = [
        {
          id: "bookmarks-total",
          label: "Total Bookmarks",
          value: String(bm.total),
          sub: `${bm.unread} unread · ${bm.read} read`,
          icon: "bookmark",
          onClick: () => this._jumpToBookmarksFromProfile({ view: "all" }, bmPool),
        },
        {
          id: "bookmarks-week",
          label: "Added This Week",
          value: String(bm.addedThisWeek),
          sub: bm.addedThisWeek === 1 ? "1 saved in 7d" : `${bm.addedThisWeek} saved in 7d`,
          icon: "activity",
          accent: bm.addedThisWeek > 0,
          onClick: () => this._jumpToBookmarksFromProfile({ view: "all", sort: "recent" }, bmPool),
        },
        {
          id: "bookmarks-opens",
          label: "Total Opens",
          value: String(bm.totalOpens),
          sub: `${bm.flagged} flagged · ${bm.starred} starred`,
          icon: "eye",
          onClick: () => this._jumpToBookmarksFromProfile({ view: bm.starred > 0 ? "starred" : "all" }, bmPool),
        },
        {
          id: "bookmarks-collections",
          label: "Collections",
          value: String(bm.totalCollections),
          sub: bm.topCollection ? `Top: ${bm.topCollection.name} (${bm.topCollection.count})` : "No collections yet",
          icon: "layers",
          onClick: () =>
            this._jumpToBookmarksFromProfile(
              bm.topCollection ? { collection: bm.topCollection.name } : { view: "all" },
              bmPool
            ),
        },
        {
          id: "bookmarks-domains",
          label: "Unique Domains",
          value: String(bm.uniqueDomains),
          sub: bm.topDomains[0] ? `Top: ${bm.topDomains[0].domain}` : "Save links to track",
          icon: "globe",
          onClick: () =>
            this._jumpToBookmarksFromProfile(
              bm.topDomains[0] ? { query: bm.topDomains[0].domain } : { view: "all" },
              bmPool
            ),
        },
      ];

      for (const k of kpis) {
        const card = kpiGrid.createEl("button", {
          cls: `at-prof-kpi-card${k.accent ? " is-accent" : ""}`,
          attr: { type: "button", "data-kpi": k.id },
        });
        const top = card.createDiv({ cls: "at-prof-kpi-top" });
        top.createSpan({ cls: "at-prof-kpi-lbl", text: k.label });
        const icoWrap = top.createSpan({ cls: "at-prof-kpi-ico" });
        mountAtIcon(icoWrap, k.icon, { size: 13.5, accent: Boolean(k.accent) });
        card.createDiv({ cls: "at-prof-kpi-val", text: k.value });
        card.createDiv({ cls: "at-prof-kpi-sub", text: k.sub });
        card.addEventListener("click", k.onClick);
      }

      // 2. Analytics Band — Weekly Activity Timeline SVG + Top Domains Bars
      const analyticsGrid = sec.createDiv({ cls: "at-prof-analytics-grid" });

      // 2A. Bookmarks Activity Timeline Card
      const tlCard = analyticsGrid.createDiv({ cls: "at-prof-card at-prof-timeline-card" });
      const tlHead = tlCard.createDiv({ cls: "at-prof-card-head" });
      const tlTitleGrp = tlHead.createDiv({ cls: "at-prof-card-title-grp" });
      tlTitleGrp.createEl("h4", { cls: "at-prof-card-title", text: "Bookmarks Activity" });
      const weekSum = (bm.timelineWeeks || []).reduce((acc, w) => acc + (Number(w.count) || 0), 0);
      tlHead.createSpan({
        cls: "at-prof-card-meta",
        text: `Last ${(bm.timelineWeeks || []).length || 8} weeks · ${weekSum} saved`,
      });

      const chartWrap = tlCard.createDiv({ cls: "at-prof-chart-wrap" });
      const chartSvg = CORE.buildProfileTimelineSvg(bm.timelineWeeks || [], {
        width: 520,
        height: 176,
        title: "Bookmarks added per week",
        ariaLabel: `Bookmarks added per week, ${weekSum} saved over the last ${(bm.timelineWeeks || []).length || 8} weeks`,
        accent: "#d9844e",
        showTrend: true,
      });
      mountSvgMarkup(chartWrap, chartSvg);

      if (Array.isArray(bm.kindBreakdown) && bm.kindBreakdown.length > 0) {
        const kindStrip = tlCard.createDiv({ cls: "at-prof-kind-strip" });
        for (const kb of bm.kindBreakdown.slice(0, 6)) {
          const pill = kindStrip.createEl("button", {
            cls: "at-prof-kind-pill",
            attr: { type: "button", "data-kind": kb.kind, title: `Filter Bookmarks by ${kb.label}` },
          });
          pill.createSpan({ cls: "at-prof-kind-name", text: kb.label });
          pill.createSpan({ cls: "at-prof-kind-cnt", text: String(kb.count) });
          pill.addEventListener("click", () => this._jumpToBookmarksFromProfile({ kind: kb.kind }, bmPool));
        }
      }

      // 2B. Top Domains Card (Ranked horizontal warm copper bars, clickable!)
      const domCard = analyticsGrid.createDiv({ cls: "at-prof-card at-prof-domains-card at-prof-secondary-card" });
      const domHead = domCard.createDiv({ cls: "at-prof-card-head" });
      domHead.createEl("h4", { cls: "at-prof-card-title", text: "Top Domains" });
      domHead.createSpan({ cls: "at-prof-card-meta", text: `${bm.uniqueDomains} unique` });

      if (bm.topDomains.length === 0) {
        const emp = domCard.createDiv({ cls: "at-prof-empty" });
        emp.createSpan({ text: "Save bookmarks to see your top domains." });
      } else {
        const domList = domCard.createDiv({ cls: "at-prof-domain-list" });
        const maxDomainCount = Math.max(1, bm.topDomains[0]?.count || 1);
        for (const d of bm.topDomains.slice(0, 6)) {
          const row = domList.createEl("button", {
            cls: "at-prof-domain-row",
            attr: {
              type: "button",
              "data-domain": d.domain,
              title: `Filter Bookmarks by ${d.domain}`,
            },
          });
          const rowTop = row.createDiv({ cls: "at-prof-domain-top" });
          const left = rowTop.createDiv({ cls: "at-prof-domain-left" });
          const badge = left.createSpan({
            cls: "at-prof-domain-badge",
            text: (d.domain.split(".")[0] || d.domain).slice(0, 2).toUpperCase(),
          });
          badge.setAttribute("aria-hidden", "true");
          left.createSpan({ cls: "at-prof-domain-name", text: d.domain });
          rowTop.createSpan({ cls: "at-prof-domain-stats", text: `${d.count} · ${d.pct}%` });

          const track = row.createDiv({ cls: "at-prof-bar-track" });
          const fill = track.createDiv({ cls: "at-prof-bar-fill" });
          fill.style.width = `${Math.max(5, Math.round((d.count / maxDomainCount) * 100))}%`;

          row.addEventListener("click", () => this._jumpToBookmarksFromProfile({ query: d.domain }, bmPool));
        }
      }

      // 3. Lists Band — Latest Bookmarks & Most-Opened Bookmarks
      const listsGrid = sec.createDiv({ cls: "at-prof-lists-grid at-prof-secondary-card" });

      // 3A. Latest Bookmarks
      const latCard = listsGrid.createDiv({ cls: "at-prof-card at-prof-latest-card" });
      const latHead = latCard.createDiv({ cls: "at-prof-card-head" });
      latHead.createEl("h4", { cls: "at-prof-card-title", text: "Latest Bookmarks" });
      const latAllBtn = latHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      setAtButtonContent(latAllBtn, "arrow-right", "All", { iconPos: "right", size: 11.5 });
      latAllBtn.addEventListener("click", () => this._jumpToBookmarksFromProfile({ view: "all", sort: "recent" }, bmPool));

      if (bm.latest.length === 0) {
        const emp = latCard.createDiv({ cls: "at-prof-empty" });
        emp.createSpan({ text: "No bookmarks saved yet." });
      } else {
        const latList = latCard.createDiv({ cls: "at-prof-bm-list" });
        for (const item of bm.latest) {
          const row = latList.createDiv({ cls: "at-prof-bm-row", attr: { "data-url": item.url } });
          const openBtn = row.createEl("button", {
            cls: "at-prof-bm-main",
            attr: { type: "button", title: `Open ${item.url}` },
          });
          this._renderProfileBookmarkThumb(openBtn, item);
          const info = openBtn.createDiv({ cls: "at-prof-bm-info" });
          info.createDiv({ cls: "at-prof-bm-title", text: item.title });
          const metaBits = [item.domain || "link"];
          const colLbl = item.collections?.[0] || (item.category && item.category !== "General" ? item.category : "");
          if (colLbl) metaBits.push(colLbl);
          if (item.created) metaBits.push(item.created);
          info.createDiv({ cls: "at-prof-bm-meta", text: metaBits.join(" · ") });
          openBtn.addEventListener("click", () => this._openProfileBookmark(item));

          const jumpBtn = row.createEl("button", {
            cls: "at-prof-bm-jump",
            attr: { type: "button", title: "Inspect in Bookmarks", "aria-label": `Inspect ${item.title} in Bookmarks` },
          });
          mountAtIcon(jumpBtn, "arrow-up-right", { size: 12.5 });
          jumpBtn.addEventListener("click", () =>
            this._jumpToBookmarksFromProfile({ query: item.title || item.domain }, bmPool)
          );
        }
      }

      // 3B. Most-Opened Bookmarks
      const openCard = listsGrid.createDiv({ cls: "at-prof-card at-prof-opened-card" });
      const openHead = openCard.createDiv({ cls: "at-prof-card-head" });
      openHead.createEl("h4", { cls: "at-prof-card-title", text: "Most Opened" });
      openHead.createSpan({ cls: "at-prof-card-meta", text: `${bm.totalOpens} total opens` });

      if (bm.mostOpened.length === 0) {
        const emp = openCard.createDiv({ cls: "at-prof-empty" });
        emp.createSpan({ text: "Open bookmarks to surface your most-revisited links here." });
      } else {
        const openList = openCard.createDiv({ cls: "at-prof-bm-list" });
        bm.mostOpened.forEach((item, idx) => {
          const row = openList.createDiv({ cls: "at-prof-bm-row", attr: { "data-url": item.url } });
          const openBtn = row.createEl("button", {
            cls: "at-prof-bm-main",
            attr: { type: "button", title: `Open ${item.url}` },
          });
          openBtn.createSpan({ cls: "at-prof-rank-pill", text: String(idx + 1) });
          this._renderProfileBookmarkThumb(openBtn, item);
          const info = openBtn.createDiv({ cls: "at-prof-bm-info" });
          info.createDiv({ cls: "at-prof-bm-title", text: item.title });
          info.createDiv({
            cls: "at-prof-bm-meta",
            text: [item.domain || "link", item.collections?.[0] || item.category].filter(Boolean).join(" · "),
          });
          openBtn.addEventListener("click", () => this._openProfileBookmark(item));

          row.createSpan({
            cls: "at-prof-opens-pill",
            text: `${item.openedTimes} ${item.openedTimes === 1 ? "open" : "opens"}`,
          });
        });
      }

      // 4. Collections Breakdown (in dedicated Bookmarks scope)
      if (opts.showCollectionsCard && Array.isArray(bm.topCollections) && bm.topCollections.length > 0) {
        const colCard = sec.createDiv({ cls: "at-prof-card at-prof-collections-card at-prof-secondary-card" });
        const colHead = colCard.createDiv({ cls: "at-prof-card-head" });
        colHead.createEl("h4", { cls: "at-prof-card-title", text: "Collections & Categories" });
        colHead.createSpan({ cls: "at-prof-card-meta", text: `${bm.totalCollections} collections` });

        const colGrid = colCard.createDiv({ cls: "at-prof-col-grid" });
        const maxCol = Math.max(1, bm.topCollections[0]?.count || 1);
        for (const c of bm.topCollections) {
          const colBtn = colGrid.createEl("button", {
            cls: "at-prof-domain-row at-prof-col-row",
            attr: { type: "button", "data-collection": c.name, title: `Open ${c.name} in Bookmarks` },
          });
          const topRow = colBtn.createDiv({ cls: "at-prof-domain-top" });
          topRow.createSpan({ cls: "at-prof-domain-name", text: c.name });
          topRow.createSpan({ cls: "at-prof-domain-stats", text: `${c.count} · ${c.pct}%` });
          const track = colBtn.createDiv({ cls: "at-prof-bar-track" });
          const fill = track.createDiv({ cls: "at-prof-bar-fill" });
          fill.style.width = `${Math.max(5, Math.round((c.count / maxCol) * 100))}%`;
          colBtn.addEventListener("click", () => this._jumpToBookmarksFromProfile({ collection: c.name }, bmPool));
        }
      }
    }

    _switchProfileScope(scopeId, opts = {}) {
      const validIds = this._profEnabledScopes().map(([id]) => id);
      const next = validIds.includes(scopeId) ? scopeId : "overview";
      if (this.profileSection === next) return;
      this.plugin.playSound?.("click");
      this.profileSection = next;
      this.render({ preserveScroll: false });
      if (opts.focusTab) {
        requestAnimationFrame(() => {
          const btn = this.contentEl?.querySelector?.(`.at-profile-view button.at-prof-scope-pill[data-profile-scope="${next}"]`);
          btn?.focus?.();
        });
      }
    }

    _openProfileBook(bk, fallbackFilter = "reading") {
      if (!bk || typeof bk !== "object") {
        this._jumpToLibraryFromProfile(fallbackFilter);
        return;
      }
      if (bk.local_epub_path && typeof this.plugin?.openEpubBook === "function") {
        this.plugin.openEpubBook({
          slug: bk.slug,
          title: bk.title,
          author: bk.author,
          cover_path: bk.cover_path,
          local_epub_path: bk.local_epub_path,
          vault_note_path: bk.vault_note_path,
        });
        return;
      }
      if (bk.vault_note_path && typeof this.openPath === "function") {
        this.openPath(bk.vault_note_path, true);
        return;
      }
      this._jumpToLibraryFromProfile(fallbackFilter);
    }

    _resolveProfileSafeImage(rawPath = "") {
      const s = String(rawPath || "").trim();
      if (!s) return "";
      if (!this._profFailedImgUrls) this._profFailedImgUrls = new Set();
      if (this._profFailedImgUrls.has(s)) return "";
      if (/^(?:data:image\/|app:\/\/|capacitor:\/\/|https?:\/\/)/i.test(s)) return s;
      if (typeof this.resolveAsset === "function") return this.resolveAsset(s) || "";
      return "";
    }

    _mountResilientImage(container, src, cls, onLoaded) {
      if (!src) return;
      if (!this._profFailedImgUrls) this._profFailedImgUrls = new Set();
      if (this._profFailedImgUrls.has(src)) return;
      const img = container.createEl("img", {
        cls,
        attr: { src, alt: "", decoding: "async", referrerpolicy: "no-referrer" },
      });
      img.addEventListener("load", () => {
        if (img.naturalWidth > 0) {
          img.addClass("is-loaded");
          if (typeof onLoaded === "function") onLoaded(img);
        } else {
          this._profFailedImgUrls.add(src);
          img.remove();
        }
      });
      img.addEventListener("error", () => {
        this._profFailedImgUrls.add(src);
        img.remove();
      });
    }

    _resolveProfileBookLastRead(bk, data = null, mergedBooks = null) {
      if (!bk || typeof bk !== "object") return null;
      const directTs = bk.last_opened_ms ?? bk.lastOpenedMs ?? bk.last_opened ?? bk.lastOpened;
      if (directTs) {
        const res = formatProfileLastRead(directTs);
        if (res) return res;
      }

      const slug = String(bk.slug || bk.id || "").trim();
      const notePath = String(bk.vault_note_path || bk.path || "").trim();
      const titleLow = String(bk.title || "").trim().toLowerCase();

      const pool = Array.isArray(mergedBooks)
        ? mergedBooks
        : Array.isArray(data?.booksCatalog?.books)
          ? data.booksCatalog.books
          : [];
      if (pool.length > 0) {
        const match = pool.find(
          (b) =>
            b &&
            ((slug && String(b.slug || b.id || "") === slug) ||
              (notePath && String(b.vault_note_path || b.path || "") === notePath) ||
              (titleLow && String(b.title || "").trim().toLowerCase() === titleLow))
        );
        if (match) {
          const mTs = match.last_opened_ms ?? match.lastOpenedMs ?? match.last_opened ?? match.lastOpened;
          if (mTs) {
            const res = formatProfileLastRead(mTs);
            if (res) return res;
          }
        }
      }

      const rsBooks = data?.readingState?.books;
      if (slug && rsBooks && typeof rsBooks === "object" && rsBooks[slug]) {
        const rsTs = rsBooks[slug].last_opened_ms ?? rsBooks[slug].lastOpenedMs ?? rsBooks[slug].last_opened ?? rsBooks[slug].lastOpened;
        if (rsTs) return formatProfileLastRead(rsTs);
      }
      return null;
    }

    _renderProfileBookCoverCard(parent, bk, lastReadInfo = null) {
      const tipParts = [bk.title];
      if (bk.progress > 0) tipParts.push(`${bk.progress}%`);
      if (lastReadInfo?.label) tipParts.push(`Last read ${lastReadInfo.label}`);
      const card = parent.createEl("button", {
        cls: "at-prof-book-card",
        attr: { type: "button", title: tipParts.join(" · ") },
      });
      const frame = card.createDiv({ cls: "at-prof-book-frame" });
      const spine = frame.createDiv({ cls: "at-prof-book-spine" });
      const tones = ["#b8622c", "#5b7c68", "#5b7699", "#8c5f78", "#9c7b38"];
      let hash = 0;
      for (let i = 0; i < (bk.title || "").length; i++) hash = (hash * 31 + bk.title.charCodeAt(i)) >>> 0;
      spine.style.setProperty("--at-prof-spine-tone", tones[hash % tones.length]);
      spine.createDiv({ cls: "at-prof-book-spine-title", text: bk.title });
      if (bk.author) spine.createDiv({ cls: "at-prof-book-spine-author", text: bk.author });

      const covSrc = this._resolveProfileSafeImage(bk.cover_path);
      this._mountResilientImage(frame, covSrc, "at-prof-book-img", () => {
        spine.addClass("is-covered");
      });

      if (bk.progress > 0) {
        const progTrack = frame.createDiv({ cls: "at-prof-book-prog" });
        const progFill = progTrack.createDiv({ cls: "at-prof-book-prog-fill" });
        progFill.style.width = `${Math.max(4, Math.min(100, bk.progress))}%`;
      }

      const metaRow = card.createDiv({ cls: "at-prof-book-meta" });
      metaRow.createSpan({ cls: "at-prof-book-title", text: bk.title });
      metaRow.createSpan({
        cls: "at-prof-book-pct",
        text: bk.rating > 0 && !bk.progress ? `${bk.rating}★` : `${bk.progress}%`,
      });
      card.addEventListener("click", () => this._openProfileBook(bk));
      return card;
    }

    _renderProfileBookmarkPoster(parent, item) {
      const card = parent.createEl("button", {
        cls: "at-prof-bm-poster",
        attr: { type: "button", title: `Open ${item.url}`, "data-url": item.url },
      });
      const frame = card.createDiv({ cls: "at-prof-bm-poster-frame" });
      const fallback = frame.createDiv({ cls: "at-prof-bm-poster-fallback" });
      if (item.accentSeed?.accent) {
        fallback.style.setProperty("--at-prof-thumb-accent", item.accentSeed.accent);
      }
      const mono = (item.accentSeed?.monogram || (item.domain || item.title || "B").slice(0, 2)).toUpperCase();
      fallback.createSpan({ cls: "at-prof-bm-poster-mono", text: mono });

      const covSrc = this._resolveProfileSafeImage(item.image);
      this._mountResilientImage(frame, covSrc, "at-prof-bm-poster-img", () => {
        fallback.addClass("is-covered");
      });

      const info = card.createDiv({ cls: "at-prof-bm-poster-info" });
      info.createDiv({ cls: "at-prof-bm-poster-title", text: item.title });
      info.createDiv({ cls: "at-prof-bm-poster-dom", text: item.domain || "link" });
      card.addEventListener("click", () => this._openProfileBookmark(item));
      return card;
    }

    _renderProfileOverviewScope(root, stats, data, mergedBooks = null) {
      const { tasks, reading, creative, bookmarks, overview, meta } = stats;
      const notes = stats.notes || { totalNotes: 0, edited7d: 0, editedInHorizon: 0, estimatedWords: 0, recentNotes: [], topFolders: [], topTags: [] };
      const focus = stats.focus || { totalMinutes: 0, horizonMinutes: 0, horizonSessions: 0, todayMinutes: 0 };
      const habits = stats.habits || { enabled: false, total: 0, doneToday: 0, avgRate30: 0, items: [] };
      const signals = stats.signals || {};
      const bmPool = Array.isArray(data?.bookmarks) ? data.bookmarks : [];
      const vp = data?.vp || CORE.detectVaultPaths([], this.plugin?.settings?.vaultPaths);
      const dailyDir = vp?.dailyDir || "0-planning/1-daily";

      const sec = root.createDiv({ cls: "at-prof-section at-prof-overview-section" });
      const enabledScopeSet = new Set(this._profEnabledScopes(data).map(([id]) => id));
      const studioOn = this._profSpaceOn("studio");
      const jotSpaceEnabled = this._profSpaceOn("jots");
      const galleryOn = this._profSpaceOn("gallery");

      // Day-1 Welcome Portrait (warm editorial state instead of cold wall of 0s)
      if (overview.isDayOneEmpty) {
        const welcome = sec.createDiv({ cls: "at-prof-card at-prof-welcome-card", attr: { "data-prof-welcome": "true" } });
        const wHead = welcome.createDiv({ cls: "at-prof-welcome-copy" });
        wHead.createSpan({ cls: "at-prof-welcome-kicker", text: "FRESH CANVAS" });
        wHead.createEl("h3", {
          cls: "at-prof-welcome-title",
          text:
            notes.totalNotes > 0
              ? `${notes.totalNotes.toLocaleString()} vault ${plural(notes.totalNotes, "note")} ready in your studio`
              : "Your studio rhythm starts with one small move",
        });
        wHead.createEl("p", {
          cls: "at-prof-welcome-sub",
          text: "As you write, focus, or create in your enabled spaces, your quiet cadence will appear here.",
        });
        const wActs = welcome.createDiv({ cls: "at-prof-welcome-acts" });
        const addAction = (label, icon, fn, accent = false) => {
          const btn = wActs.createEl("button", { cls: `at-mini-btn ${accent ? "active" : "ghost"}`, attr: { type: "button" } });
          setAtButtonContent(btn, icon, label, { size: 12 });
          btn.addEventListener("click", fn);
        };
        if (this._profSpaceOn("calendar")) {
          addAction("Add First Task", "select-check", () => this.openQuickCapture?.({ defaultKind: "task" }), true);
        }
        if (this._profSpaceOn("library")) {
          addAction("Open Books", "book", () => this._jumpToLibraryFromProfile("reading"));
        }
        if (jotSpaceEnabled) {
          addAction("Write a Jot", "edit", () => this._jumpToStudioFromProfile("jots"));
        }
        addAction("Open Today’s Note", "note", () => this.openPath?.(`${dailyDir}/${meta.todayIso}.md`, true), wActs.childElementCount === 0);
      }

      // 1. Dynamic Space-Adaptive Pillar Strip (Zero hidden-tab leaks, zero empty strip!)
      const ovMetricsLblId = "at-prof-ov-metrics-lbl";
      sec.createSpan({ cls: "at-sr-only", text: "Studio overview metrics", attr: { id: ovMetricsLblId } });
      const hasReadingMinutes = reading.totalMinutes > 0;
      const totalScripts = creative.scriptsActive + creative.scriptsPublished;
      const hasScripts = studioOn && totalScripts > 0;
      const creativeJumpTab = hasScripts ? "studio" : jotSpaceEnabled ? "jots" : galleryOn ? "gallery" : "studio";
      const creativeVal = hasScripts
        ? String(totalScripts)
        : galleryOn && !jotSpaceEnabled
        ? String(creative.galleryTotal)
        : jotSpaceEnabled && !galleryOn
        ? String(creative.jotsTotal)
        : String((jotSpaceEnabled ? creative.jotsTotal : 0) + (galleryOn ? creative.galleryTotal : 0));
      const creativeSub = hasScripts
        ? `${creative.canvasesTotal} ${plural(creative.canvasesTotal, "board")}`
        : galleryOn && !jotSpaceEnabled
        ? `${creative.galleryBoards} ${plural(creative.galleryBoards, "board")}`
        : `${creative.jotsTotal} ${plural(creative.jotsTotal, "jot")}`;

      const allKpis = [
        {
          scope: "tasks",
          id: "overview-tasks",
          label: "Tasks",
          value: String(tasks.completedTotal),
          sub: tasks.completedThisWeek > 0 ? `${tasks.completedThisWeek} this week` : `${tasks.open} open`,
          icon: "select-check",
          accent: tasks.completedThisWeek > 0,
          onClick: () => this._jumpToTasksFromProfile("today"),
        },
        {
          scope: "reading",
          id: "overview-reading",
          label: "Reading",
          value: hasReadingMinutes ? formatCompactDuration(reading.totalMinutes) : String(reading.totalBooks),
          sub: hasReadingMinutes
            ? reading.streakDays >= 3 && !overview.restMode
              ? `${reading.streakDays}d rhythm`
              : `${reading.readingNow} active`
            : `${reading.totalBooks} ${plural(reading.totalBooks, "book")}`,
          icon: "book",
          accent: reading.todayMinutes > 0,
          onClick: () => this._jumpToLibraryFromProfile("reading"),
        },
        {
          scope: "creative",
          id: "overview-creative",
          label: creative.label || (hasScripts ? "Studio" : "Creative"),
          value: creativeVal,
          sub: creativeSub,
          icon: hasScripts ? "script" : galleryOn && !jotSpaceEnabled ? "image" : "jot",
          accent: false,
          onClick: () => this._jumpToStudioFromProfile(creativeJumpTab),
        },
        {
          scope: "bookmarks",
          id: "overview-bookmarks",
          label: "Bookmarks",
          value: String(bookmarks.total),
          sub:
            bookmarks.totalCollections > 0
              ? `${bookmarks.totalCollections} ${plural(bookmarks.totalCollections, "collection")}`
              : `${bookmarks.uniqueDomains} ${plural(bookmarks.uniqueDomains, "domain")}`,
          icon: "bookmark",
          accent: false,
          onClick: () => this._jumpToBookmarksFromProfile({ view: "all" }, bmPool),
        },
      ];
      const kpis = allKpis.filter((k) => enabledScopeSet.has(k.scope));

      // Supplement with Universal Vault Notes / Deep Focus / Habits when minimal or < 4 pillars
      if (enabledScopeSet.has("habits") && kpis.length < 4) {
        kpis.push({
          scope: "habits",
          id: "overview-habits",
          label: "Habits",
          value: habits.total > 0 ? `${habits.avgRate30}%` : "0",
          sub: habits.total > 0 ? `${habits.doneToday}/${habits.total} today` : "No habits yet",
          icon: "check",
          accent: habits.doneToday > 0,
          onClick: () => this._switchProfileScope("habits"),
        });
      }
      if (kpis.length < 2 || enabledScopeSet.has("notes")) {
        kpis.unshift({
          scope: "notes",
          id: "overview-notes",
          label: "Vault Notes",
          value: String(notes.totalNotes),
          sub: notes.editedInHorizon > 0 ? `${notes.editedInHorizon} active · ${meta.horizon}` : `${notes.edited7d} this week`,
          icon: "note",
          accent: notes.edited7d > 0,
          onClick: () => this._switchProfileScope(enabledScopeSet.has("notes") ? "notes" : "overview"),
        });
      }
      if ((focus.horizonMinutes > 0 || kpis.length < 2) && kpis.length < 4) {
        kpis.push({
          scope: "notes",
          id: "overview-focus",
          label: "Deep Focus",
          value: formatCompactDuration(focus.horizonMinutes || focus.totalMinutes),
          sub: focus.horizonSessions > 0 ? `${focus.horizonSessions} ${plural(focus.horizonSessions, "session")}` : "Focus sprints",
          icon: "clock",
          accent: focus.todayMinutes > 0,
          onClick: () => this._switchProfileScope(enabledScopeSet.has("notes") ? "notes" : "overview"),
        });
      }
      const shownKpis = kpis.slice(0, 4);
      const kpiGrid = sec.createDiv({
        cls: `at-prof-kpi-grid ${shownKpis.length === 4 ? "is-four" : "is-auto"} at-prof-pillar-strip`,
        attr: { role: "region", "aria-labelledby": ovMetricsLblId, "data-col-count": String(shownKpis.length) },
      });

      for (const k of shownKpis) {
        const card = kpiGrid.createEl("button", {
          cls: `at-prof-kpi-card${k.accent ? " is-accent" : ""}`,
          attr: { type: "button", "data-kpi": k.id },
        });
        const top = card.createDiv({ cls: "at-prof-kpi-top" });
        top.createSpan({ cls: "at-prof-kpi-lbl", text: k.label });
        mountAtIcon(top.createSpan({ cls: "at-prof-kpi-ico" }), k.icon, { size: 13.5, accent: Boolean(k.accent) });
        card.createDiv({ cls: "at-prof-kpi-val", text: k.value });
        card.createDiv({ cls: "at-prof-kpi-sub", text: k.sub });
        card.addEventListener("click", k.onClick);
      }

      // 2. Editorial Visual Band: On the Desk (Books OR Universal Recent Notes!) & Visual Rhythm
      const showReadingDesk = enabledScopeSet.has("reading");
      const showRecentNotesDesk = !showReadingDesk && (notes.recentNotes.length > 0 || !overview.isDayOneEmpty);
      const editorialGrid = sec.createDiv({
        cls: `at-prof-analytics-grid at-prof-editorial-grid${showReadingDesk || showRecentNotesDesk ? "" : " is-single"}`,
      });

      // 2A-Alt. Universal "On the Desk · Recent Notes" Showcase when Books is disabled
      if (showRecentNotesDesk) {
        const notesDesk = editorialGrid.createDiv({
          cls: "at-prof-card at-prof-studio-card at-prof-desk-card at-prof-secondary-card",
          attr: { "data-studio-card": "notes-desk" },
        });
        const ndHead = notesDesk.createDiv({ cls: "at-prof-card-head" });
        ndHead.createEl("h3", { cls: "at-prof-card-title", text: "On the Desk · Recent Notes" });
        if (enabledScopeSet.has("notes")) {
          const ndJump = ndHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
          setAtButtonContent(ndJump, "arrow-right", "Notes", { iconPos: "right", size: 11.5 });
          ndJump.addEventListener("click", () => this._switchProfileScope("notes"));
        }
        if (notes.recentNotes.length === 0) {
          notesDesk.createDiv({ cls: "at-prof-empty" }).createSpan({ text: "Open or create a note to see recent writing here." });
        } else {
          const nList = notesDesk.createDiv({ cls: "at-prof-proj-list at-prof-notes-desk-list" });
          for (const rn of notes.recentNotes.slice(0, 5)) {
            const row = nList.createEl("button", {
              cls: "at-prof-proj-row at-prof-note-desk-row",
              attr: { type: "button", title: rn.path || rn.title },
            });
            const topR = row.createDiv({ cls: "at-prof-domain-top" });
            topR.createSpan({ cls: "at-prof-proj-name", text: rn.title });
            if (rn.folder) topR.createSpan({ cls: "at-prof-opens-pill", text: rn.folder });
            if (rn.snippet) row.createDiv({ cls: "at-prof-bm-meta", text: rn.snippet });
            row.addEventListener("click", () => rn.path && this.openPath?.(rn.path, true));
          }
        }
      }

      // 2A. On the Desk — Visual Reading Shelf + Literary Highlight Echo
      if (showReadingDesk) {
      const deskCard = editorialGrid.createDiv({
        cls: "at-prof-card at-prof-studio-card at-prof-desk-card at-prof-secondary-card",
        attr: { "data-studio-card": "reading" },
      });
      const dkHead = deskCard.createDiv({ cls: "at-prof-card-head" });
      dkHead.createEl("h3", { cls: "at-prof-card-title", text: "On the Desk" });
      const dkJump = dkHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      setAtButtonContent(dkJump, "arrow-right", "Books", { iconPos: "right", size: 11.5 });
      dkJump.addEventListener("click", () => this._jumpToLibraryFromProfile("reading"));

      const shelfBooks =
        reading.currentlyReading.length > 0 ? reading.currentlyReading.slice(0, 4) : reading.topRated.slice(0, 4);
      if (shelfBooks.length > 0) {
        const coverShelf = deskCard.createDiv({ cls: "at-prof-cover-shelf" });
        for (const bk of shelfBooks) {
          const lastReadInfo = this._resolveProfileBookLastRead(bk, data, mergedBooks);
          this._renderProfileBookCoverCard(coverShelf, bk, lastReadInfo);
        }
      } else {
        const emp = deskCard.createDiv({ cls: "at-prof-empty" });
        emp.createSpan({ text: "Open a book in Books to see your reading shelf here." });
      }

      // Featured personal highlight echo (serene serif quote)
      if (reading.featuredHighlight) {
        const hl = reading.featuredHighlight;
        const quoteBtn = deskCard.createEl("button", {
          cls: "at-prof-quote-echo",
          attr: { type: "button", title: hl.bookTitle ? `Open ${hl.bookTitle}` : "Open Highlights" },
        });
        quoteBtn.createEl("span", { cls: "at-prof-quote-text", text: `“${hl.text}”` });
        if (hl.bookTitle) {
          quoteBtn.createEl("span", { cls: "at-prof-quote-src", text: `— ${hl.bookTitle}` });
        }
        quoteBtn.addEventListener("click", () => {
          if (hl.epubPath && typeof this.plugin?.openEpubBook === "function") {
            this.plugin.openEpubBook({ slug: hl.slug, title: hl.bookTitle, local_epub_path: hl.epubPath, vault_note_path: hl.bookPath });
          } else if (hl.bookPath && typeof this.openPath === "function") {
            this.openPath(hl.bookPath, true);
          } else {
            this._jumpToLibraryFromProfile("highlights");
          }
        });
      }

      // Progressive Disclosure: Yearly Reading Goal & Library Stats
      const goalYear = meta.todayIso.slice(0, 4);
      const readDisclosure = deskCard.createEl("details", { cls: "at-prof-disclosure" });
      if (this._profReadGoalOpen) readDisclosure.open = true;
      readDisclosure.addEventListener("toggle", () => {
        this._profReadGoalOpen = readDisclosure.open;
      });
      const readSum = readDisclosure.createEl("summary", {
        cls: "at-prof-disclosure-sum",
        attr: { title: `Toggle ${goalYear} reading goal & quick actions` },
      });
      mountAtIcon(readSum.createSpan({ cls: "at-prof-disclosure-chev" }), "chevron-right", { size: 11.5 });
      readSum.createSpan({ cls: "at-prof-disclosure-lbl", text: `${goalYear} Reading Goal` });
      readSum.createSpan({
        cls: "at-prof-disclosure-meta",
        text: `${reading.finishedThisYear}/${reading.goal} · ${reading.highlightsTotal} ${plural(reading.highlightsTotal, "highlight")}`,
      });
      const readDiscBody = readDisclosure.createDiv({ cls: "at-prof-disclosure-body" });
      const goalTrack = readDiscBody.createDiv({ cls: "at-prof-bar-track is-tall" });
      const goalFill = goalTrack.createDiv({ cls: "at-prof-bar-fill" });
      goalFill.style.width = `${Math.max(reading.finishedThisYear > 0 ? 6 : 0, reading.goalPct)}%`;
      const readDetailRow = readDiscBody.createDiv({ cls: "at-prof-detail-line" });
      readDetailRow.createSpan({ text: `${reading.totalBooks} ${plural(reading.totalBooks, "book")} in library · ${reading.localBooks} offline` });
      if (reading.todayMinutes > 0) {
        readDetailRow.createSpan({ text: `${reading.todayMinutes}m today` });
      }
      const readLinks = readDiscBody.createDiv({ cls: "at-prof-quiet-links" });
      const editGoalBtn = readLinks.createEl("button", {
        cls: "at-prof-quiet-row",
        attr: { type: "button", "data-action": "edit-reading-goal", title: `Update ${goalYear} reading goal` },
      });
      editGoalBtn.createSpan({ text: `Set ${goalYear} Goal` });
      editGoalBtn.createSpan({ cls: "at-prof-quiet-val", text: `${reading.goal} ${plural(reading.goal, "book")}` });
      editGoalBtn.addEventListener("click", () => {
        if (readLinks.querySelector(".at-prof-goal-edit-row")) return;
        editGoalBtn.style.display = "none";
        const edRow = readLinks.createDiv({ cls: "at-prof-goal-edit-row" });
        const inp = edRow.createEl("input", {
          cls: "at-prof-goal-inp",
          type: "number",
          attr: { min: "1", max: "365", "aria-label": `${goalYear} yearly reading goal` },
        });
        inp.value = String(reading.goal);
        const saveB = edRow.createEl("button", { cls: "at-mini-btn active", text: "Save", attr: { type: "button" } });
        const cancelB = edRow.createEl("button", { cls: "at-mini-btn ghost", text: "Cancel", attr: { type: "button" } });
        const commitGoal = async () => {
          const nextGoal = Math.max(1, Math.min(365, Math.round(Number(inp.value) || reading.goal)));
          if (this.plugin?.settings) {
            this.plugin.settings.readingGoalYearly = nextGoal;
            await this.plugin.saveSettings?.();
          }
          this.render({ preserveScroll: true });
        };
        saveB.addEventListener("click", commitGoal);
        cancelB.addEventListener("click", () => {
          edRow.remove();
          editGoalBtn.style.display = "";
        });
        inp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            commitGoal();
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            edRow.remove();
            editGoalBtn.style.display = "";
          }
        });
        inp.focus();
        inp.select();
      });
      const readingScopeBtn = readLinks.createEl("button", {
        cls: "at-prof-quiet-row",
        attr: { type: "button", "data-action": "open-reading-scope", title: "Open Reading Analytics" },
      });
      readingScopeBtn.createSpan({ text: "Reading Analytics" });
      readingScopeBtn.createSpan({ cls: "at-prof-quiet-val", text: `${reading.goalPct}%` });
      readingScopeBtn.addEventListener("click", () => this._switchProfileScope("reading"));
      const openBooksBtn = readLinks.createEl("button", {
        cls: "at-prof-quiet-row",
        attr: { type: "button", "data-action": "open-books-from-goal", title: "Open Books Library" },
      });
      openBooksBtn.createSpan({ text: "Open Books" });
      openBooksBtn.createSpan({ cls: "at-prof-quiet-val", text: "Library →" });
      openBooksBtn.addEventListener("click", () => this._jumpToLibraryFromProfile("reading"));
      }

      // 2B. Rhythm — Compassionate Visual Pulse + Horizon Stacked Chart + Quiet Signals + Collapsible Goals
      const rhythmCard = editorialGrid.createDiv({ cls: `at-prof-card at-prof-rhythm-card${overview.restMode ? " is-rest-mode" : ""}` });
      const rhHead = rhythmCard.createDiv({ cls: "at-prof-card-head" });
      rhHead.createEl("h3", { cls: "at-prof-card-title", text: "Rhythm" });
      rhHead.createSpan({
        cls: "at-prof-card-meta",
        text: overview.rhythmHeadline || `${overview.activeDays14}/14 days`,
      });

      // Clean Visual 14-Day Pulse Tiles (uses --at-accent tokens, enabled streams only)
      const pulseLblId = "at-prof-pulse-lbl";
      rhythmCard.createSpan({ cls: "at-sr-only", text: "Recent studio activity rhythm", attr: { id: pulseLblId } });
      const pulseStrip = rhythmCard.createDiv({
        cls: "at-prof-pulse-strip",
        attr: { role: "group", "aria-labelledby": pulseLblId },
      });
      for (const day of overview.pulse14 || []) {
        const tipBits = [day.label];
        if (day.tasks > 0) tipBits.push(`${day.tasks} ${plural(day.tasks, "task")} done`);
        if (day.readingMin > 0) tipBits.push(`${day.readingMin}m read`);
        if (day.focusMin > 0) tipBits.push(`${day.focusMin}m focus`);
        if (day.notes > 0) tipBits.push(`${day.notes} ${plural(day.notes, "note")}`);
        if (day.habits > 0) tipBits.push(`${day.habits} ${plural(day.habits, "habit")}`);
        if (day.bookmarks > 0) tipBits.push(`${day.bookmarks} ${plural(day.bookmarks, "bookmark")}`);
        if (tipBits.length === 1) tipBits.push("Open daily note");
        const tip = tipBits.join(" · ");
        const cell = pulseStrip.createEl("button", {
          cls: `at-prof-pulse-cell lvl-${day.level}${day.isToday ? " is-today" : ""}`,
          attr: {
            type: "button",
            "data-pulse-date": day.date,
            "data-level": String(day.level),
            title: tip,
            "aria-label": tip,
          },
        });
        cell.addEventListener("click", () => {
          if (typeof this.openPath === "function") {
            this.openPath(`${dailyDir}/${day.date}.md`, true);
          }
        });
      }

      // Horizon-Aware Stacked Activity Chart
      const seriesPoints = Array.isArray(overview.horizonSeries) && overview.horizonSeries.length > 0 ? overview.horizonSeries : overview.timelineWeeks || [];
      const totalsH = overview.streamTotalsHorizon || overview.streamTotals8w || { tasks: 0, reading: 0, writing: 0, bookmarks: 0, total: 0 };
      const chartFigure = rhythmCard.createEl("figure", { cls: "at-prof-chart-figure" });
      const chartWrap = chartFigure.createDiv({ cls: "at-prof-chart-wrap" });
      const stackedSvg = CORE.buildProfileOverviewTimelineSvg(seriesPoints, {
        width: 440,
        height: 152,
        title: `Studio activity (${meta.horizonLabel || "Last 30 Days"})`,
        emptyText: overview.restMode ? "Rest mode active" : "Quiet stretch — your next creation lights this up",
        ariaLabel: `Studio activity over ${meta.horizonLabel || "Last 30 Days"}: ${totalsH.total} events`,
      });
      mountSvgMarkup(chartWrap, stackedSvg);

      const streamDefs = [
        { key: "tasks", scope: "tasks", label: "Tasks", count: totalsH.tasks, color: "var(--at-accent, #d9844e)", show: enabledScopeSet.has("tasks") },
        { key: "reading", scope: "reading", label: "Reading", count: totalsH.reading, color: "#6fa884", show: enabledScopeSet.has("reading") },
        { key: "writing", scope: enabledScopeSet.has("creative") ? "creative" : "notes", label: "Notes", count: totalsH.writing, color: "#d4af37", show: true },
        { key: "bookmarks", scope: "bookmarks", label: "Saves", count: totalsH.bookmarks, color: "#6c9bd2", show: enabledScopeSet.has("bookmarks") },
      ].filter((st) => st.show);
      if (streamDefs.length > 0) {
        const streamStrip = rhythmCard.createDiv({ cls: "at-prof-kind-strip at-prof-stream-strip" });
        for (const st of streamDefs) {
          const pill = streamStrip.createEl("button", {
            cls: "at-prof-kind-pill at-prof-stream-pill",
            attr: {
              type: "button",
              "data-stream-jump": st.scope,
              title: `${st.label}: ${st.count} (${meta.horizonLabel || "30d"})`,
            },
          });
          const dot = pill.createSpan({ cls: "at-prof-stream-dot", attr: { "aria-hidden": "true" } });
          dot.style.backgroundColor = st.color;
          pill.createSpan({ cls: "at-prof-kind-name", text: st.label });
          pill.addEventListener("click", () => this._switchProfileScope(st.scope));
        }
      }

      if (overview.insightLine) {
        rhythmCard.createDiv({ cls: "at-prof-insight-line", text: overview.insightLine });
      }

      // Quiet Glance Pills for Homelab & Inbox when enabled
      if (signals.homelab || signals.email) {
        const sigStrip = rhythmCard.createDiv({ cls: "at-prof-signals-strip" });
        if (signals.homelab) {
          const hlBtn = sigStrip.createEl("button", { cls: "at-prof-signal-pill", attr: { type: "button", "data-signal": "homelab" } });
          mountAtIcon(hlBtn, "server", { size: 11.5, accent: true });
          hlBtn.createSpan({ text: signals.homelab.services > 0 ? `Homelab · ${signals.homelab.services} online` : "Homelab" });
          hlBtn.addEventListener("click", () => this._profNavigate("ecosystem"));
        }
        if (signals.email) {
          const emBtn = sigStrip.createEl("button", { cls: "at-prof-signal-pill", attr: { type: "button", "data-signal": "email" } });
          mountAtIcon(emBtn, "mail", { size: 11.5, accent: true });
          emBtn.createSpan({ text: signals.email.unread > 0 ? `Inbox · ${signals.email.unread} unread` : "Inbox · Clear" });
          emBtn.addEventListener("click", () => this._profNavigate(this.plugin?.settings?.showEmailTab ? "email" : "ecosystem"));
        }
      }

      // Progressive Disclosure: North-Star Goals / Life Areas (calmly tucked until expanded)
      const goalsList = Array.isArray(overview.goals) ? overview.goals : [];
      const areasList = Array.isArray(overview.areas) ? overview.areas : [];
      if (goalsList.length > 0 || areasList.length > 0) {
        const goalDisc = rhythmCard.createEl("details", { cls: "at-prof-disclosure" });
        const gSum = goalDisc.createEl("summary", { cls: "at-prof-disclosure-sum" });
        mountAtIcon(gSum.createSpan({ cls: "at-prof-disclosure-chev" }), "chevron-right", { size: 11.5 });
        gSum.createSpan({
          cls: "at-prof-disclosure-lbl",
          text: goalsList.length > 0 ? "Goals" : "Life Areas",
        });
        gSum.createSpan({
          cls: "at-prof-disclosure-meta",
          text: String(goalsList.length > 0 ? goalsList.length : areasList.length),
        });
        const gBody = goalDisc.createDiv({ cls: "at-prof-disclosure-body" });
        if (goalsList.length > 0) {
          const gList = gBody.createDiv({ cls: "at-prof-goal-list" });
          for (const g of goalsList) {
            const gRow = gList.createEl("button", {
              cls: "at-prof-goal-row",
              attr: { type: "button", title: `Open goal: ${g.name}` },
            });
            mountAtIcon(gRow.createSpan({ cls: "at-prof-goal-ico" }), "target", { size: 12, accent: true });
            gRow.createSpan({ cls: "at-prof-goal-name", text: g.name });
            gRow.addEventListener("click", () => {
              if (g.path && typeof this.openPath === "function") this.openPath(g.path, true);
            });
          }
        } else {
          const pills = gBody.createDiv({ cls: "at-prof-kind-strip at-prof-areas-strip" });
          for (const area of areasList.slice(0, 6)) {
            const ab = pills.createEl("button", {
              cls: "at-prof-kind-pill",
              text: area.name,
              attr: { type: "button" },
            });
            ab.addEventListener("click", () => {
              if (area.path && typeof this.openPath === "function") this.openPath(area.path, true);
            });
          }
        }
      }

      // 3. Visual 3-Column Spaces Spread (Gallery & Studio · In Motion · Recent Saves — ZERO metric-box soup!)
      this._renderUnifiedStudioStrip(root, stats, data);
    }

    _renderUnifiedStudioStrip(root, stats, data) {
      const { tasks, creative, bookmarks, meta } = stats;
      const bmPool = Array.isArray(data?.bookmarks) ? data.bookmarks : [];
      const galleryOn = this._profSpaceOn("gallery");
      const studioOn = this._profSpaceOn("studio");
      const jotSpaceEnabled = this._profSpaceOn("jots");
      const showCreativeCard = galleryOn || studioOn || jotSpaceEnabled;
      const showTasksCard = this._profSpaceOn("calendar");
      const showBookmarksCard = this._profSpaceOn("bookmarks");
      const cardCount = (showCreativeCard ? 1 : 0) + (showTasksCard ? 1 : 0) + (showBookmarksCard ? 1 : 0);
      if (cardCount === 0) return;

      const stripWrap = root.createDiv({ cls: "at-prof-section at-prof-studio-section at-prof-secondary-card" });
      const strip = stripWrap.createDiv({
        cls: `at-prof-studio-strip${cardCount < 3 ? " is-auto" : ""}`,
        attr: { "data-col-count": String(cardCount) },
      });

      // A. Gallery & Studio (Real 4-Image Visual Moodboard Mosaic + Quiet Studio Links)
      if (showCreativeCard) {
      const creCard = strip.createDiv({
        cls: "at-prof-card at-prof-studio-card",
        attr: { "data-studio-card": "creative" },
      });
      const ccHead = creCard.createDiv({ cls: "at-prof-card-head" });
      ccHead.createEl("h3", {
        cls: "at-prof-card-title",
        text: galleryOn && (studioOn || jotSpaceEnabled) ? "Gallery & Studio" : galleryOn ? "Gallery" : studioOn ? "Studio" : "Jots",
      });
      const primaryCreTab = galleryOn ? "gallery" : studioOn ? "studio" : "jots";
      const primaryCreLbl = galleryOn ? "Gallery" : studioOn ? "Studio" : "Jots";
      const ccJump = ccHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      setAtButtonContent(ccJump, "arrow-right", primaryCreLbl, { iconPos: "right", size: 11.5 });
      ccJump.addEventListener("click", () => this._jumpToStudioFromProfile(primaryCreTab));

      if (galleryOn) {
        const visuals = Array.isArray(creative.visualPreview) ? creative.visualPreview : [];
        if (visuals.length > 0) {
          const mosaic = creCard.createDiv({ cls: "at-prof-visual-mosaic" });
          for (const item of visuals) {
            const tile = mosaic.createEl("button", {
              cls: "at-prof-mosaic-tile",
              attr: { type: "button", title: item.name || "Open Gallery" },
            });
            const src = this._resolveProfileSafeImage(item.path);
            this._mountResilientImage(tile, src, "at-prof-mosaic-img");
            tile.addEventListener("click", () => this._jumpToStudioFromProfile("gallery"));
          }
        } else {
          const emp = creCard.createDiv({ cls: "at-prof-empty is-compact" });
          emp.createSpan({ text: "Drop imagery in your vault to build a visual strip." });
        }
      }

      if (studioOn || jotSpaceEnabled) {
        const creFoot = creCard.createDiv({ cls: "at-prof-quiet-links" });
        const addQuietLink = (icon, label, val, tabId) => {
          const row = creFoot.createEl("button", {
            cls: "at-prof-quiet-row",
            attr: { type: "button", "data-space-jump": tabId },
          });
          const left = row.createDiv({ cls: "at-prof-quiet-left" });
          mountAtIcon(left, icon, { size: 12.5, accent: true });
          left.createSpan({ text: label });
          row.createSpan({ cls: "at-prof-quiet-val", text: val });
          row.addEventListener("click", () => this._jumpToStudioFromProfile(tabId));
        };
        if (studioOn) addQuietLink("script", "Scripts", `${creative.scriptsActive} active`, "studio");
        if (jotSpaceEnabled) addQuietLink("edit", "Jots", String(creative.jotsTotal), "jots");
      }
      }

      // B. In Motion (Active Projects with Things 3 Pie Rings + Collapsible Queue Disclosure)
      if (showTasksCard) {
      const taskCard = strip.createDiv({
        cls: "at-prof-card at-prof-studio-card",
        attr: { "data-studio-card": "tasks" },
      });
      const tcHead = taskCard.createDiv({ cls: "at-prof-card-head" });
      tcHead.createEl("h3", { cls: "at-prof-card-title", text: "In Motion" });
      const tcJump = tcHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      setAtButtonContent(tcJump, "arrow-right", "Tasks", { iconPos: "right", size: 11.5 });
      tcJump.addEventListener("click", () => this._jumpToTasksFromProfile("today"));

      if (tasks.topProjects.length === 0) {
        const emp = taskCard.createDiv({ cls: "at-prof-empty is-compact" });
        emp.createSpan({ text: "No active projects in motion." });
      } else {
        const projList = taskCard.createDiv({ cls: "at-prof-proj-list" });
        for (const p of tasks.topProjects.slice(0, 4)) {
          const pRow = projList.createEl("button", {
            cls: "at-prof-proj-row",
            attr: { type: "button", title: `Open ${p.name} in Tasks`, "data-project-path": p.path || "" },
          });
          const left = pRow.createDiv({ cls: "at-prof-proj-left" });
          if (typeof this.makePieRing === "function") {
            this.makePieRing(left, p.done, p.total, "var(--at-accent)", 15);
          }
          left.createSpan({ cls: "at-prof-proj-name", text: p.name });
          const right = pRow.createDiv({ cls: "at-prof-proj-right" });
          const dl = formatDeadlineMeta(p.deadline, meta.todayIso);
          if (dl) {
            right.createSpan({ cls: `at-prof-deadline-pill${dl.urgent ? " is-urgent" : ""}`, text: dl.label });
          }
          right.createSpan({ cls: "at-prof-proj-stat", text: p.total > 0 ? `${p.pct}%` : "Active" });
          pRow.addEventListener("click", () => this._jumpToTasksFromProfile(p.path ? `proj:${p.path}` : "projects"));
        }
      }

      // Progressive Disclosure: Task Queue Breakdown
      const qDisc = taskCard.createEl("details", { cls: "at-prof-disclosure at-prof-disclosure-foot" });
      const qSum = qDisc.createEl("summary", { cls: "at-prof-disclosure-sum" });
      mountAtIcon(qSum.createSpan({ cls: "at-prof-disclosure-chev" }), "chevron-right", { size: 11.5 });
      qSum.createSpan({ cls: "at-prof-disclosure-lbl", text: "Queue" });
      qSum.createSpan({
        cls: "at-prof-disclosure-meta",
        text: tasks.overdue > 0 ? `${tasks.overdue} overdue · ${tasks.open} open` : `${tasks.open} open`,
      });
      const qBody = qDisc.createDiv({ cls: "at-prof-disclosure-body" });
      const qLinks = qBody.createDiv({ cls: "at-prof-quiet-links" });
      const addQueueBtn = (lbl, val, filter) => {
        const b = qLinks.createEl("button", { cls: "at-prof-quiet-row", attr: { type: "button" } });
        b.createSpan({ text: lbl });
        b.createSpan({ cls: "at-prof-quiet-val", text: String(val) });
        b.addEventListener("click", () => this._jumpToTasksFromProfile(filter));
      };
      addQueueBtn("Due today", tasks.dueToday, "today");
      if (tasks.overdue > 0) addQueueBtn("Overdue", tasks.overdue, "overdue");
      addQueueBtn("Completed this week", tasks.completedThisWeek, "logbook");
      }

      // C. Recent Saves (Visual 2-Card Bookmark Posters + Quiet Top Collection Link)
      if (showBookmarksCard) {
      const bmCard = strip.createDiv({
        cls: "at-prof-card at-prof-studio-card",
        attr: { "data-studio-card": "bookmarks" },
      });
      const bcHead = bmCard.createDiv({ cls: "at-prof-card-head" });
      bcHead.createEl("h3", { cls: "at-prof-card-title", text: "Recent Saves" });
      const bcJump = bcHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      setAtButtonContent(bcJump, "arrow-right", "Bookmarks", { iconPos: "right", size: 11.5 });
      bcJump.addEventListener("click", () => this._jumpToBookmarksFromProfile({ view: "all" }, bmPool));

      const bmVisuals =
        Array.isArray(bookmarks.visualLatest) && bookmarks.visualLatest.length > 0
          ? bookmarks.visualLatest
          : bookmarks.latest.slice(0, 2);
      if (bmVisuals.length === 0) {
        const emp = bmCard.createDiv({ cls: "at-prof-empty is-compact" });
        emp.createSpan({ text: "No bookmarks saved yet." });
      } else {
        const posterGrid = bmCard.createDiv({ cls: "at-prof-bm-visual-grid" });
        for (const item of bmVisuals) {
          this._renderProfileBookmarkPoster(posterGrid, item);
        }
      }

      if (bookmarks.topCollection) {
        const bmFoot = bmCard.createDiv({ cls: "at-prof-quiet-links" });
        const colRow = bmFoot.createEl("button", {
          cls: "at-prof-quiet-row",
          attr: { type: "button", title: `Open ${bookmarks.topCollection.name} collection` },
        });
        const left = colRow.createDiv({ cls: "at-prof-quiet-left" });
        mountAtIcon(left, "layers", { size: 12.5, accent: true });
        left.createSpan({ text: bookmarks.topCollection.name });
        colRow.createSpan({ cls: "at-prof-quiet-val", text: String(bookmarks.topCollection.count) });
        colRow.addEventListener("click", () =>
          this._jumpToBookmarksFromProfile({ collection: bookmarks.topCollection.name }, bmPool)
        );
      }
      }
    }

    _renderProfileTasksScope(root, stats) {
      const { tasks, meta } = stats;
      const sec = root.createDiv({ cls: "at-prof-section" });
      const kpiGrid = sec.createDiv({ cls: "at-prof-kpi-grid is-four" });
      const items = [
        { id: "tasks-done", label: "Completed Total", value: String(tasks.completedTotal), sub: `${tasks.completedThisWeek} this week`, icon: "select-check", accent: true, filter: "logbook" },
        { id: "tasks-open", label: "Open Tasks", value: String(tasks.open), sub: `${tasks.dueToday} due today`, icon: "calendar", filter: "today" },
        { id: "tasks-overdue", label: "Pending", value: String(tasks.overdue), sub: tasks.overdue > 0 ? "Ready to reschedule" : "All caught up", icon: "clock", filter: "overdue" },
        { id: "tasks-projects", label: "Active Projects", value: String(tasks.activeProjects), sub: `${tasks.topProjects.length} tracked`, icon: "target", filter: "projects" },
      ];
      for (const k of items) {
        const card = kpiGrid.createEl("button", {
          cls: `at-prof-kpi-card${k.accent ? " is-accent" : ""}`,
          attr: { type: "button", "data-kpi": k.id },
        });
        const top = card.createDiv({ cls: "at-prof-kpi-top" });
        top.createSpan({ cls: "at-prof-kpi-lbl", text: k.label });
        mountAtIcon(top.createSpan({ cls: "at-prof-kpi-ico" }), k.icon, { size: 13.5, accent: Boolean(k.accent) });
        card.createDiv({ cls: "at-prof-kpi-val", text: k.value });
        card.createDiv({ cls: "at-prof-kpi-sub", text: k.sub });
        card.addEventListener("click", () => this._jumpToTasksFromProfile(k.filter));
      }

      const grid = sec.createDiv({ cls: "at-prof-analytics-grid" });

      const tlCard = grid.createDiv({ cls: "at-prof-card" });
      const tlHead = tlCard.createDiv({ cls: "at-prof-card-head" });
      tlHead.createEl("h4", { cls: "at-prof-card-title", text: "Weekly Task Completions" });
      tlHead.createSpan({ cls: "at-prof-card-meta", text: `${tasks.completedThisWeek} this week` });
      const tlWrap = tlCard.createDiv({ cls: "at-prof-chart-wrap" });
      mountSvgMarkup(
        tlWrap,
        CORE.buildProfileTimelineSvg(tasks.timelineWeeks || [], {
          width: 520,
          height: 176,
          title: "Tasks completed per week",
          accent: "#d9844e",
          showTrend: true,
        })
      );

      const projCard = grid.createDiv({ cls: "at-prof-card at-prof-secondary-card" });
      const pHead = projCard.createDiv({ cls: "at-prof-card-head" });
      pHead.createEl("h4", { cls: "at-prof-card-title", text: "Active Projects & Deadlines" });
      const openTasksBtn = pHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      setAtButtonContent(openTasksBtn, "arrow-right", "Open Tasks", { iconPos: "right", size: 11.5 });
      openTasksBtn.addEventListener("click", () => this._jumpToTasksFromProfile("projects"));

      if (tasks.topProjects.length === 0) {
        projCard.createDiv({ cls: "at-prof-empty" }).createSpan({ text: "No active projects yet." });
      } else {
        const pList = projCard.createDiv({ cls: "at-prof-proj-list" });
        for (const p of tasks.topProjects) {
          const row = pList.createEl("button", {
            cls: "at-prof-proj-row is-detailed",
            attr: { type: "button", title: `Open ${p.name} in Tasks`, "data-project-path": p.path || "" },
          });
          const topR = row.createDiv({ cls: "at-prof-domain-top" });
          const left = topR.createDiv({ cls: "at-prof-proj-left" });
          if (typeof this.makePieRing === "function") {
            this.makePieRing(left, p.done, p.total, "var(--at-accent)", 15);
          }
          left.createSpan({ cls: "at-prof-proj-name", text: p.name });
          const right = topR.createDiv({ cls: "at-prof-proj-right" });
          const dl = formatDeadlineMeta(p.deadline, meta.todayIso);
          if (dl) right.createSpan({ cls: `at-prof-deadline-pill${dl.urgent ? " is-urgent" : ""}`, text: dl.label });
          right.createSpan({ cls: "at-prof-proj-stat", text: `${p.done}/${p.total} (${p.pct}%)` });
          const tr = row.createDiv({ cls: "at-prof-bar-track" });
          const fl = tr.createDiv({ cls: "at-prof-bar-fill" });
          fl.style.width = `${Math.max(p.pct > 0 ? 5 : 0, p.pct)}%`;
          row.addEventListener("click", () => this._jumpToTasksFromProfile(p.path ? `proj:${p.path}` : "projects"));
        }
      }
    }

    _renderProfileReadingScope(root, stats, data = null, mergedBooks = null) {
      const { reading, meta } = stats;
      const sec = root.createDiv({ cls: "at-prof-section" });
      const kpiGrid = sec.createDiv({ cls: "at-prof-kpi-grid is-four" });
      const items = [
        { id: "reading-goal", label: `${meta.todayIso.slice(0, 4)} Goal`, value: `${reading.finishedThisYear}/${reading.goal}`, sub: `${reading.goalPct}% complete`, icon: "target", accent: true, filter: "reading" },
        { id: "reading-books", label: "Library Books", value: String(reading.totalBooks), sub: `${reading.localBooks} offline · ${reading.readingNow} reading`, icon: "book", filter: "kavita" },
        { id: "reading-time", label: "Reading Time", value: formatCompactDuration(reading.totalMinutes), sub: reading.streakDays >= 3 && !stats.overview?.restMode ? `${reading.streakDays}d rhythm` : `${reading.weekMinutes || 0}m this week`, icon: "clock", filter: "reading" },
        { id: "reading-highlights", label: "Highlights", value: String(reading.highlightsTotal), sub: `${reading.finishedTotal} finished all-time`, icon: "bookmark", filter: "highlights" },
      ];
      for (const k of items) {
        const card = kpiGrid.createEl("button", {
          cls: `at-prof-kpi-card${k.accent ? " is-accent" : ""}`,
          attr: { type: "button", "data-kpi": k.id },
        });
        const top = card.createDiv({ cls: "at-prof-kpi-top" });
        top.createSpan({ cls: "at-prof-kpi-lbl", text: k.label });
        mountAtIcon(top.createSpan({ cls: "at-prof-kpi-ico" }), k.icon, { size: 13.5, accent: Boolean(k.accent) });
        card.createDiv({ cls: "at-prof-kpi-val", text: k.value });
        card.createDiv({ cls: "at-prof-kpi-sub", text: k.sub });
        card.addEventListener("click", () => this._jumpToLibraryFromProfile(k.filter));
      }

      const grid = sec.createDiv({ cls: "at-prof-lists-grid" });

      const curCard = grid.createDiv({ cls: "at-prof-card" });
      const curHead = curCard.createDiv({ cls: "at-prof-card-head" });
      curHead.createEl("h4", { cls: "at-prof-card-title", text: "Currently Reading" });
      const curJump = curHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      setAtButtonContent(curJump, "arrow-right", "Books", { iconPos: "right", size: 11.5 });
      curJump.addEventListener("click", () => this._jumpToLibraryFromProfile("reading"));
      if (reading.currentlyReading.length === 0) {
        curCard.createDiv({ cls: "at-prof-empty" }).createSpan({ text: "Open a book in the Library to start reading." });
      } else {
        const list = curCard.createDiv({ cls: "at-prof-proj-list" });
        const tones = ["#b8622c", "#5b7c68", "#5b7699", "#8c5f78", "#9c7b38"];
        for (const bk of reading.currentlyReading) {
          const lastRead = this._resolveProfileBookLastRead(bk, data, mergedBooks);
          const row = list.createEl("button", {
            cls: "at-prof-proj-row is-detailed at-prof-reading-row",
            attr: {
              type: "button",
              title: lastRead ? `${bk.title} · Last read ${lastRead.tooltip}` : bk.title,
            },
          });
          const mainRow = row.createDiv({ cls: "at-prof-read-main" });
          const thumb = mainRow.createDiv({ cls: "at-prof-read-thumb", attr: { "aria-hidden": "true" } });
          const spine = thumb.createDiv({ cls: "at-prof-book-spine" });
          let hash = 0;
          for (let i = 0; i < (bk.title || "").length; i++) hash = (hash * 31 + bk.title.charCodeAt(i)) >>> 0;
          spine.style.setProperty("--at-prof-spine-tone", tones[hash % tones.length]);
          spine.createDiv({ cls: "at-prof-book-spine-title", text: bk.title });
          const covSrc = this._resolveProfileSafeImage(bk.cover_path);
          this._mountResilientImage(thumb, covSrc, "at-prof-book-img", () => {
            spine.addClass("is-covered");
          });

          const copyCol = mainRow.createDiv({ cls: "at-prof-read-copy" });
          const top = copyCol.createDiv({ cls: "at-prof-domain-top" });
          top.createSpan({ cls: "at-prof-proj-name", text: bk.title });
          top.createSpan({ cls: "at-prof-proj-stat", text: `${bk.progress}%` });

          if (bk.author || lastRead) {
            const subRow = copyCol.createDiv({ cls: "at-prof-bm-meta at-prof-read-sub" });
            if (bk.author) {
              subRow.createSpan({ cls: "at-prof-read-author", text: bk.author });
            }
            if (bk.author && lastRead) {
              subRow.createSpan({ cls: "at-prof-read-sep", text: "·", attr: { "aria-hidden": "true" } });
            }
            if (lastRead) {
              subRow.createSpan({
                cls: "at-prof-book-lastread",
                text: `Last read ${lastRead.label}`,
                attr: { title: `Last read ${lastRead.tooltip}` },
              });
            }
          }

          const tr = copyCol.createDiv({ cls: "at-prof-bar-track" });
          const fl = tr.createDiv({ cls: "at-prof-bar-fill" });
          fl.style.width = `${Math.max(bk.progress > 0 ? 4 : 0, bk.progress)}%`;
          row.addEventListener("click", () => this._jumpToLibraryFromProfile("reading"));
        }
      }

      const ratedCard = grid.createDiv({ cls: "at-prof-card at-prof-secondary-card" });
      const rHead = ratedCard.createDiv({ cls: "at-prof-card-head" });
      rHead.createEl("h4", { cls: "at-prof-card-title", text: "Top Rated Books" });
      rHead.createSpan({ cls: "at-prof-card-meta", text: `${reading.topRated.length} rated` });
      if (reading.topRated.length === 0) {
        ratedCard.createDiv({ cls: "at-prof-empty" }).createSpan({ text: "Rate finished books in Book Details to rank favorites." });
      } else {
        const list = ratedCard.createDiv({ cls: "at-prof-proj-list" });
        for (const bk of reading.topRated) {
          const lastRead = this._resolveProfileBookLastRead(bk, data, mergedBooks);
          const row = list.createEl("button", {
            cls: "at-prof-proj-row at-prof-rated-row",
            attr: {
              type: "button",
              title: lastRead ? `${bk.title} · Last read ${lastRead.tooltip}` : bk.title,
            },
          });
          const left = row.createDiv({ cls: "at-prof-proj-left at-prof-rated-left" });
          left.createSpan({ cls: "at-prof-proj-name", text: bk.title });
          if (lastRead) {
            left.createSpan({
              cls: "at-prof-book-lastread",
              text: `Last read ${lastRead.label}`,
              attr: { title: `Last read ${lastRead.tooltip}` },
            });
          }
          const right = row.createDiv({ cls: "at-prof-proj-right" });
          right.createSpan({ cls: "at-prof-opens-pill", text: `${"★".repeat(Math.round(bk.rating))} ${bk.rating}` });
          row.addEventListener("click", () => this._openProfileBook(bk, "kavita"));
        }
      }
    }

    _renderProfileNotesScope(root, stats, data) {
      const notes = stats.notes || { totalNotes: 0, edited7d: 0, editedInHorizon: 0, estimatedWords: 0, topFolders: [], topTags: [], recentNotes: [] };
      const focus = stats.focus || { totalMinutes: 0, horizonMinutes: 0, horizonSessions: 0, todayMinutes: 0 };
      const sec = root.createDiv({ cls: "at-prof-section" });
      const kpiGrid = sec.createDiv({ cls: "at-prof-kpi-grid is-four", attr: { "data-col-count": "4" } });
      const items = [
        { id: "notes-total", label: "Vault Notes", value: String(notes.totalNotes), sub: `${notes.editedInHorizon} active · ${stats.meta?.horizon || "30d"}`, icon: "note", accent: true },
        { id: "notes-week", label: "Edited (7d)", value: String(notes.edited7d), sub: `${stats.overview?.dailyNotesThisWeek || 0} daily notes`, icon: "edit" },
        { id: "notes-words", label: "Est. Words", value: notes.estimatedWords > 999 ? `${(notes.estimatedWords / 1000).toFixed(1)}k` : String(notes.estimatedWords), sub: "Across recent writing", icon: "book" },
        { id: "notes-focus", label: "Deep Focus", value: formatCompactDuration(focus.horizonMinutes || focus.totalMinutes), sub: `${focus.horizonSessions || 0} ${plural(focus.horizonSessions || 0, "session")}`, icon: "clock" },
      ];
      for (const k of items) {
        const card = kpiGrid.createDiv({ cls: `at-prof-kpi-card${k.accent ? " is-accent" : ""}`, attr: { "data-kpi": k.id } });
        const top = card.createDiv({ cls: "at-prof-kpi-top" });
        top.createSpan({ cls: "at-prof-kpi-lbl", text: k.label });
        mountAtIcon(top.createSpan({ cls: "at-prof-kpi-ico" }), k.icon, { size: 13.5, accent: Boolean(k.accent) });
        card.createDiv({ cls: "at-prof-kpi-val", text: k.value });
        card.createDiv({ cls: "at-prof-kpi-sub", text: k.sub });
      }

      const grid = sec.createDiv({ cls: "at-prof-lists-grid" });
      const recCard = grid.createDiv({ cls: "at-prof-card" });
      recCard.createDiv({ cls: "at-prof-card-head" }).createEl("h4", { cls: "at-prof-card-title", text: "Recent Notes" });
      if (notes.recentNotes.length === 0) {
        recCard.createDiv({ cls: "at-prof-empty" }).createSpan({ text: "Start writing in any Markdown note to build your vault pulse." });
      } else {
        const list = recCard.createDiv({ cls: "at-prof-proj-list" });
        for (const rn of notes.recentNotes.slice(0, 6)) {
          const row = list.createEl("button", { cls: "at-prof-proj-row", attr: { type: "button", title: rn.path || rn.title } });
          const topR = row.createDiv({ cls: "at-prof-domain-top" });
          topR.createSpan({ cls: "at-prof-proj-name", text: rn.title });
          if (rn.folder) topR.createSpan({ cls: "at-prof-opens-pill", text: rn.folder });
          if (rn.snippet) row.createDiv({ cls: "at-prof-bm-meta", text: rn.snippet });
          row.addEventListener("click", () => rn.path && this.openPath?.(rn.path, true));
        }
      }

      const taxCard = grid.createDiv({ cls: "at-prof-card at-prof-secondary-card" });
      taxCard.createDiv({ cls: "at-prof-card-head" }).createEl("h4", { cls: "at-prof-card-title", text: "Active Folders & Tags" });
      if (notes.topFolders.length === 0 && notes.topTags.length === 0) {
        taxCard.createDiv({ cls: "at-prof-empty" }).createSpan({ text: "Folders and tags appear automatically as you organize notes." });
      } else {
        if (notes.topFolders.length > 0) {
          const fWrap = taxCard.createDiv({ cls: "at-prof-kind-strip" });
          for (const f of notes.topFolders) {
            const name = typeof f === "string" ? f : f.name || f.folder || "";
            const cnt = typeof f === "object" ? f.count : 0;
            const b = fWrap.createEl("button", { cls: "at-prof-kind-pill", attr: { type: "button" } });
            b.createSpan({ text: cnt ? `${name} · ${cnt}` : name });
            b.addEventListener("click", () => this.openSpotlight?.(`folder:${name}`));
          }
        }
        if (notes.topTags.length > 0) {
          const tWrap = taxCard.createDiv({ cls: "at-prof-kind-strip" });
          for (const tg of notes.topTags) {
            const name = typeof tg === "string" ? tg : tg.tag || tg.name || "";
            const cnt = typeof tg === "object" ? tg.count : 0;
            const clean = String(name).replace(/^#+/, "");
            const b = tWrap.createEl("button", { cls: "at-prof-kind-pill", attr: { type: "button" } });
            b.createSpan({ text: cnt ? `#${clean} · ${cnt}` : `#${clean}` });
            b.addEventListener("click", () => this.openSpotlight?.(`#${clean}`));
          }
        }
      }
    }

    _renderProfileHabitsScope(root, stats) {
      const habits = stats.habits || { total: 0, doneToday: 0, avgRate30: 0, items: [] };
      const sec = root.createDiv({ cls: "at-prof-section" });
      const kpiGrid = sec.createDiv({ cls: "at-prof-kpi-grid is-auto", attr: { "data-col-count": "3" } });
      for (const k of [
        { id: "habits-today", label: "Today", value: `${habits.doneToday}/${habits.total}`, sub: "Completed today", icon: "check", accent: habits.doneToday > 0 },
        { id: "habits-rate", label: "30-Day Cadence", value: `${habits.avgRate30}%`, sub: "Calm consistency", icon: "target" },
        { id: "habits-count", label: "Active Habits", value: String(habits.total), sub: "Tracked routines", icon: "calendar" },
      ]) {
        const card = kpiGrid.createEl("button", { cls: `at-prof-kpi-card${k.accent ? " is-accent" : ""}`, attr: { type: "button", "data-kpi": k.id } });
        const top = card.createDiv({ cls: "at-prof-kpi-top" });
        top.createSpan({ cls: "at-prof-kpi-lbl", text: k.label });
        mountAtIcon(top.createSpan({ cls: "at-prof-kpi-ico" }), k.icon, { size: 13.5, accent: Boolean(k.accent) });
        card.createDiv({ cls: "at-prof-kpi-val", text: k.value });
        card.createDiv({ cls: "at-prof-kpi-sub", text: k.sub });
        card.addEventListener("click", () =>
          this._profNavigate("calendar", { beforeRender: () => { this.calMode = "habits"; } })
        );
      }

      const card = sec.createDiv({ cls: "at-prof-card" });
      card.createDiv({ cls: "at-prof-card-head" }).createEl("h4", { cls: "at-prof-card-title", text: "Habit Consistency (30d)" });
      if (habits.items.length === 0) {
        card.createDiv({ cls: "at-prof-empty" }).createSpan({ text: "Add habits in Agenda to track calm daily consistency." });
      } else {
        const list = card.createDiv({ cls: "at-prof-proj-list" });
        for (const h of habits.items) {
          const row = list.createDiv({ cls: "at-prof-proj-row is-detailed" });
          const topR = row.createDiv({ cls: "at-prof-domain-top" });
          const left = topR.createDiv({ cls: "at-prof-proj-left" });
          if (typeof this.makePieRing === "function") this.makePieRing(left, h.rate30d, 100, "var(--at-accent)", 16);
          left.createSpan({ cls: "at-prof-proj-name", text: h.name });
          const right = topR.createDiv({ cls: "at-prof-proj-right" });
          if (h.streak >= 3 && !stats.overview?.restMode) right.createSpan({ cls: "at-prof-opens-pill", text: `${h.streak}d` });
          right.createSpan({ cls: "at-prof-proj-stat", text: `${h.rate30d}% · ${h.d7}/7d` });
          const tr = row.createDiv({ cls: "at-prof-bar-track" });
          const fl = tr.createDiv({ cls: "at-prof-bar-fill" });
          fl.style.width = `${Math.max(h.rate30d > 0 ? 4 : 0, h.rate30d)}%`;
        }
      }
    }

    _renderProfileCreativeScope(root, stats) {
      const { creative } = stats;
      const sec = root.createDiv({ cls: "at-prof-section" });
      const jotSpaceEnabled = this._profSpaceOn("jots");
      const studioOn = this._profSpaceOn("studio");
      const galleryOn = this._profSpaceOn("gallery");
      const restMode = Boolean(stats.overview?.restMode);
      const items = [
        { id: "creative-jots", label: "Jots Written", value: String(creative.jotsTotal), sub: creative.jotsStreak >= 3 && !restMode ? `${creative.jotsStreak}d rhythm · ${creative.activeDays} active days` : `${creative.activeDays} active days`, icon: "edit", accent: true, tab: "jots" },
        { id: "creative-scripts", label: "Active Scripts", value: String(creative.scriptsActive), sub: `${creative.scriptsPublished} published`, icon: "script", tab: "studio" },
        { id: "creative-canvases", label: "Storyboards", value: String(creative.canvasesTotal), sub: "Visual planning boards", icon: "canvas", tab: "studio" },
        { id: "creative-gallery", label: "Gallery Media", value: String(creative.galleryTotal), sub: `${creative.galleryBoards} curated boards`, icon: "image", tab: "gallery" },
      ].filter((k) => this._profSpaceOn(k.tab));
      const kpiGrid = sec.createDiv({
        cls: `at-prof-kpi-grid ${items.length === 4 ? "is-four" : "is-auto"}`,
        attr: { "data-col-count": String(items.length) },
      });
      for (const k of items) {
        const card = kpiGrid.createEl("button", {
          cls: `at-prof-kpi-card${k.accent ? " is-accent" : ""}`,
          attr: { type: "button", "data-kpi": k.id },
        });
        const top = card.createDiv({ cls: "at-prof-kpi-top" });
        top.createSpan({ cls: "at-prof-kpi-lbl", text: k.label });
        mountAtIcon(top.createSpan({ cls: "at-prof-kpi-ico" }), k.icon, { size: 13.5, accent: Boolean(k.accent) });
        card.createDiv({ cls: "at-prof-kpi-val", text: k.value });
        card.createDiv({ cls: "at-prof-kpi-sub", text: k.sub });
        card.addEventListener("click", () => this._jumpToStudioFromProfile(k.tab));
      }

      if (jotSpaceEnabled) {
        const tlCard = sec.createDiv({ cls: "at-prof-card" });
        const tlHead = tlCard.createDiv({ cls: "at-prof-card-head" });
        tlHead.createEl("h4", { cls: "at-prof-card-title", text: "Jot Writing Cadence" });
        tlHead.createSpan({
          cls: "at-prof-card-meta",
          text: creative.jotsStreak >= 3 && !restMode ? `${creative.jotsThisWeek} this week · ${creative.jotsStreak}d rhythm` : `${creative.jotsThisWeek} this week`,
        });
        const tlWrap = tlCard.createDiv({ cls: "at-prof-chart-wrap" });
        mountSvgMarkup(
          tlWrap,
          CORE.buildProfileTimelineSvg(creative.timelineWeeks || [], {
            width: 680,
            height: 180,
            title: "Jots written per week",
            mode: "area",
            accent: "var(--at-accent, #d9844e)",
          })
        );
        if (Array.isArray(creative.topJotTags) && creative.topJotTags.length > 0) {
          const tagRow = tlCard.createDiv({ cls: "at-prof-kind-strip" });
          for (const mt of creative.topJotTags) {
            tagRow.createSpan({ cls: "at-prof-kind-pill", text: `#${mt.tag} · ${mt.count}` });
          }
        }
      }

      if (studioOn && Array.isArray(creative.stageBreakdown) && creative.stageBreakdown.length > 0) {
        const stCard = sec.createDiv({ cls: "at-prof-card" });
        const stHead = stCard.createDiv({ cls: "at-prof-card-head" });
        stHead.createEl("h4", { cls: "at-prof-card-title", text: "Production Pipeline" });
        const goC = stHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
        setAtButtonContent(goC, "arrow-right", "Content", { iconPos: "right", size: 11.5 });
        goC.addEventListener("click", () => this._jumpToStudioFromProfile("studio"));
        const stList = stCard.createDiv({ cls: "at-prof-proj-list" });
        const maxStage = Math.max(1, ...creative.stageBreakdown.map((x) => x.count));
        for (const st of creative.stageBreakdown) {
          const row = stList.createDiv({ cls: "at-prof-proj-row" });
          const topR = row.createDiv({ cls: "at-prof-domain-top" });
          topR.createSpan({ cls: "at-prof-proj-name", text: st.stage });
          topR.createSpan({ cls: "at-prof-proj-stat", text: String(st.count) });
          const tr = row.createDiv({ cls: "at-prof-bar-track" });
          tr.createDiv({ cls: "at-prof-bar-fill" }).style.width = `${Math.max(8, Math.round((st.count / maxStage) * 100))}%`;
        }
      }

      if (galleryOn) {
        const gCard = sec.createDiv({ cls: "at-prof-card" });
        const gHead = gCard.createDiv({ cls: "at-prof-card-head" });
        gHead.createEl("h4", { cls: "at-prof-card-title", text: "Gallery Contact Sheet" });
        const goG = gHead.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
        setAtButtonContent(goG, "arrow-right", "Gallery", { iconPos: "right", size: 11.5 });
        goG.addEventListener("click", () => this._jumpToStudioFromProfile("gallery"));
        const previews = Array.isArray(creative.visualPreview) ? creative.visualPreview : [];
        if (previews.length === 0) {
          gCard.createDiv({ cls: "at-prof-empty" }).createSpan({ text: "Pin visuals in Gallery to build your contact sheet." });
        } else {
          const sheet = gCard.createDiv({ cls: "at-prof-gallery-sheet" });
          for (const pv of previews.slice(0, 8)) {
            const tile = sheet.createEl("button", { cls: "at-prof-gallery-tile", attr: { type: "button", title: pv.name || "Visual" } });
            const src = this._resolveProfileSafeImage(pv.path || pv.src || "");
            if (src) this._mountResilientImage(tile, src, "at-prof-gallery-img");
            tile.addEventListener("click", () => this._jumpToStudioFromProfile("gallery"));
          }
        }
      }
    }

    _openProfileExportModal(stats) {
      const s = this.plugin?.settings || {};
      const host = this.contentEl || document.body;
      host.querySelectorAll(".at-prof-export-backdrop").forEach((el) => el.remove());

      let aspect = "portrait"; // "portrait" (4:5 1080x1350) | "story" (9:16 1080x1920)
      let cardTheme = document.body.classList.contains("theme-light") ? "light" : "dark";
      let hideTitles = false;

      const prevFocus = document.activeElement;
      const backdrop = host.createDiv({ cls: "at-prof-export-backdrop", attr: { role: "dialog", "aria-modal": "true", "aria-label": "Export Editorial Craft Card" } });
      const modal = backdrop.createDiv({ cls: "at-prof-export-modal" });
      const head = modal.createDiv({ cls: "at-prof-export-head" });
      head.createEl("h3", { text: "Export Editorial Craft Card" });
      const closeB = head.createEl("button", { cls: "at-mini-btn ghost", text: "Close", attr: { type: "button", "data-action": "close-prof-export" } });
      let closed = false;
      const onExportKeyDown = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeModal();
        }
      };
      const teardownExportListeners = () => {
        document.removeEventListener("keydown", onExportKeyDown, true);
      };
      const closeModal = () => {
        if (closed) return;
        closed = true;
        teardownExportListeners();
        backdrop.remove();
        if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
          prevFocus.focus({ preventScroll: true });
        }
      };
      document.addEventListener("keydown", onExportKeyDown, true);
      this._registerCleanup?.(teardownExportListeners);
      closeB.addEventListener("click", closeModal);
      backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeModal(); });
      setTimeout(() => {
        if (closeB.isConnected) closeB.focus({ preventScroll: true });
      }, 0);

      const controls = modal.createDiv({ cls: "at-prof-export-controls" });
      const mkSeg = (label, opts, getCur, onPick) => {
        const grp = controls.createDiv({ cls: "at-style-seg" });
        for (const [val, txt] of opts) {
          const b = grp.createEl("button", {
            cls: `at-style-seg-btn${getCur() === val ? " is-active" : ""}`,
            text: txt,
            attr: { type: "button", "data-export-opt": `${label}:${val}` },
          });
          b.addEventListener("click", () => {
            onPick(val);
            grp.querySelectorAll(".at-style-seg-btn").forEach((el) => el.classList.toggle("is-active", el === b));
            paintCanvas();
          });
        }
      };
      mkSeg("aspect", [["portrait", "4:5 Card"], ["story", "9:16 Story"]], () => aspect, (v) => { aspect = v; });
      mkSeg("theme", [["dark", "Dark Noir"], ["light", "Parchment"]], () => cardTheme, (v) => { cardTheme = v; });
      const privBtn = controls.createEl("button", {
        cls: "at-mini-btn ghost",
        text: "Hide titles",
        attr: { type: "button", "aria-pressed": "false", "data-action": "toggle-export-privacy" },
      });
      privBtn.addEventListener("click", () => {
        hideTitles = !hideTitles;
        privBtn.classList.toggle("active", hideTitles);
        privBtn.setAttribute("aria-pressed", String(hideTitles));
        paintCanvas();
      });

      const previewWrap = modal.createDiv({ cls: "at-prof-export-preview" });
      const canvas = previewWrap.createEl("canvas", { cls: "at-prof-export-canvas" });

      const paintCanvas = () => {
        const W = 1080;
        const H = aspect === "story" ? 1920 : 1350;
        canvas.width = W;
        canvas.height = H;
        const ctx2d = canvas.getContext("2d");
        if (!ctx2d) return;
        const cardData =
          typeof CORE.buildProfileReviewCardData === "function"
            ? CORE.buildProfileReviewCardData(stats, s, { hideTitles })
            : { title: "The Atelier", initials: "A", horizonLabel: "Last 30 Days", hero: { label: "Studio", value: "—", sub: "" }, highlights: [], pulse: [], quote: null };
        const isLight = cardTheme === "light";
        const accentHex =
          typeof CORE.resolveActiveAccentHex === "function"
            ? CORE.resolveActiveAccentHex(s, isLight)
            : isLight
            ? "#b8622c"
            : "#d9844e";
        const bg = isLight ? "#f7f2ea" : "#111116";
        const panelBg = isLight ? "#ffffff" : "#1a1921";
        const ink = isLight ? "#1c1917" : "#f4f0e8";
        const muted = isLight ? "#6b635b" : "#a69f96";
        const hairline = isLight ? "rgba(34,28,22,0.12)" : "rgba(244,238,228,0.12)";

        ctx2d.fillStyle = bg;
        ctx2d.fillRect(0, 0, W, H);
        // Subtle ambient radial glow
        const grad = ctx2d.createRadialGradient(W * 0.16, H * 0.12, 20, W * 0.16, H * 0.12, W * 0.72);
        grad.addColorStop(0, isLight ? "rgba(184,98,44,0.10)" : "rgba(217,132,78,0.16)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx2d.fillStyle = grad;
        ctx2d.fillRect(0, 0, W, H);

        // Masthead + Monogram seal
        ctx2d.strokeStyle = accentHex;
        ctx2d.lineWidth = 3;
        ctx2d.beginPath();
        ctx2d.arc(112, 118, 38, 0, Math.PI * 2);
        ctx2d.stroke();
        ctx2d.fillStyle = ink;
        ctx2d.font = "600 28px Georgia, serif";
        ctx2d.textAlign = "center";
        ctx2d.fillText(cardData.initials || "A", 112, 128);

        ctx2d.textAlign = "left";
        ctx2d.fillStyle = ink;
        ctx2d.font = "600 44px Georgia, serif";
        ctx2d.fillText(cardData.title, 174, 116);
        ctx2d.fillStyle = muted;
        ctx2d.font = "500 24px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx2d.fillText(`${cardData.horizonLabel} · ${cardData.rhythmHeadline}`, 174, 152);

        // Hero Metric Band
        const heroY = 230;
        ctx2d.fillStyle = panelBg;
        ctx2d.strokeStyle = hairline;
        ctx2d.lineWidth = 2;
        ctx2d.beginPath();
        ctx2d.roundRect?.(74, heroY, W - 148, 250, 28);
        if (!ctx2d.roundRect) ctx2d.rect(74, heroY, W - 148, 250);
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.fillStyle = accentHex;
        ctx2d.font = "700 22px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx2d.fillText(String(cardData.hero.label || "RHYTHM").toUpperCase(), 116, heroY + 62);
        ctx2d.fillStyle = ink;
        ctx2d.font = "600 108px Georgia, serif";
        ctx2d.fillText(String(cardData.hero.value || "0"), 116, heroY + 178);
        ctx2d.fillStyle = muted;
        ctx2d.font = "500 26px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx2d.fillText(String(cardData.hero.sub || ""), 116, heroY + 220);

        // 14-Day Mini Pulse Strip
        const pulseY = heroY + 300;
        const cells = cardData.pulse || [];
        const cellW = 54;
        const cellGap = 12;
        for (let i = 0; i < Math.min(14, cells.length); i++) {
          const lv = cells[i].level || 0;
          ctx2d.fillStyle = lv === 0 ? hairline : accentHex;
          ctx2d.globalAlpha = lv === 0 ? 1 : lv === 1 ? 0.35 : lv === 2 ? 0.68 : 1;
          ctx2d.fillRect(74 + i * (cellW + cellGap), pulseY, cellW, 44);
        }
        ctx2d.globalAlpha = 1;

        // 2x2 Highlights Grid (deduplicated against Hero metric so Vault Notes never renders twice)
        const gridY = pulseY + 86;
        const cardW = (W - 148 - 28) / 2;
        const cardH = 190;
        const seenGridKeys = new Set([
          String(cardData.hero?.key || "").toLowerCase(),
          String(cardData.hero?.label || "").toLowerCase(),
        ]);
        const gridHighlights = (cardData.highlights || [])
          .filter((hl) => {
            const k = String(hl?.key || "").toLowerCase();
            const l = String(hl?.label || "").toLowerCase();
            if ((k && seenGridKeys.has(k)) || (l && seenGridKeys.has(l))) return false;
            if (k) seenGridKeys.add(k);
            if (l) seenGridKeys.add(l);
            return true;
          })
          .slice(0, 4);
        gridHighlights.forEach((hl, i) => {
          const col = i % 2;
          const row = Math.floor(i / 2);
          const x = 74 + col * (cardW + 28);
          const y = gridY + row * (cardH + 28);
          ctx2d.fillStyle = panelBg;
          ctx2d.strokeStyle = hairline;
          ctx2d.beginPath();
          ctx2d.roundRect?.(x, y, cardW, cardH, 22);
          if (!ctx2d.roundRect) ctx2d.rect(x, y, cardW, cardH);
          ctx2d.fill();
          ctx2d.stroke();
          ctx2d.fillStyle = muted;
          ctx2d.font = "600 22px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx2d.fillText(String(hl.label || ""), x + 32, y + 52);
          ctx2d.fillStyle = ink;
          ctx2d.font = "600 58px Georgia, serif";
          ctx2d.fillText(String(hl.value || ""), x + 32, y + 124);
          ctx2d.fillStyle = muted;
          ctx2d.font = "500 21px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx2d.fillText(String(hl.sub || ""), x + 32, y + 162);
        });

        // Optional Quote
        if (cardData.quote && cardData.quote.text) {
          const qY = H - 220;
          ctx2d.fillStyle = ink;
          ctx2d.font = "italic 28px Georgia, serif";
          ctx2d.fillText(`“${String(cardData.quote.text).slice(0, 68)}”`, 74, qY);
          if (cardData.quote.source) {
            ctx2d.fillStyle = muted;
            ctx2d.font = "500 22px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx2d.fillText(`— ${cardData.quote.source}`, 74, qY + 42);
          }
        }

        // Colophon
        ctx2d.fillStyle = muted;
        ctx2d.font = "500 20px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx2d.fillText(`THE ATELIER · ${cardData.todayIso || ""}`, 74, H - 64);
      };

      const foot = modal.createDiv({ cls: "at-prof-export-foot" });
      const dlPngBtn = foot.createEl("button", { cls: "at-action-btn accent", text: "Download PNG", attr: { type: "button", "data-action": "export-prof-png" } });
      dlPngBtn.addEventListener("click", () => {
        try {
          const url = canvas.toDataURL("image/png");
          const a = document.createElement("a");
          a.href = url;
          a.download = `atelier-review-${stats.meta?.todayIso || "card"}.png`;
          a.click();
          new Notice("Saved Editorial Craft Card PNG");
        } catch (err) {
          new Notice(`Could not export PNG: ${err?.message || err}`);
        }
      });

      const copyMdBtn = foot.createEl("button", { cls: "at-action-btn", text: "Copy Clean MD", attr: { type: "button", "data-action": "export-prof-copy-md" } });
      copyMdBtn.addEventListener("click", async () => {
        const md = CORE.buildProfileReviewMarkdown?.(stats, s, { hideTitles }) || "";
        try {
          await navigator.clipboard?.writeText?.(md);
          new Notice("Copied Clean Markdown Review");
        } catch (_) {
          new Notice("Clean Markdown prepared");
        }
      });

      const saveMdBtn = foot.createEl("button", { cls: "at-action-btn", text: "Save to Vault (.md)", attr: { type: "button", "data-action": "export-prof-save-md" } });
      saveMdBtn.addEventListener("click", async () => {
        const md = CORE.buildProfileReviewMarkdown?.(stats, s, { hideTitles }) || "";
        const monthStamp = String(stats.meta?.todayIso || new Date().toISOString().slice(0, 10)).slice(0, 7);
        const relPath = `0-planning/Reviews/${monthStamp} Studio Review.md`;
        try {
          if (typeof this.plugin?.platform?.writeFile === "function") {
            await this.plugin.platform.writeFile(relPath, md);
          } else if (this.app?.vault) {
            const folder = "0-planning/Reviews";
            if (!this.app.vault.getAbstractFileByPath(folder)) {
              await this.app.vault.createFolder(folder).catch(() => {});
            }
            const existing = this.app.vault.getAbstractFileByPath(relPath);
            if (existing) await this.app.vault.modify(existing, md);
            else await this.app.vault.create(relPath, md);
          }
          new Notice(`Saved ${relPath}`);
          closeModal();
          this.openPath?.(relPath, true);
        } catch (err) {
          new Notice(`Could not save review: ${err?.message || err}`);
        }
      });

      paintCanvas();
    }

    _parseHexRgb(hex = "#d9844e") {
      const clean = String(hex || "").trim().replace(/^#/, "");
      const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
      if (!/^[0-9a-f]{6}$/i.test(full)) return { r: 217, g: 132, b: 78 };
      return {
        r: parseInt(full.slice(0, 2), 16),
        g: parseInt(full.slice(2, 4), 16),
        b: parseInt(full.slice(4, 6), 16),
      };
    }

    _paintWrappedCanvas(canvas, wrapped, opts = {}) {
      if (!canvas || !wrapped) return;
      const s = this.plugin?.settings || {};
      const what = opts.what === "slide" ? "slide" : "summary";
      const ratio = ["story", "portrait", "wide"].includes(opts.ratio) ? opts.ratio : "portrait";
      const look = ["noir", "parchment", "accent"].includes(opts.look) ? opts.look : "noir";
      const hideTitles = Boolean(opts.hideTitles);
      const showIdentity = opts.showIdentity !== false;
      const includeYearBadge = opts.includeYearBadge !== false;
      const slideIdx = Math.max(0, Math.min(5, Math.floor(Number(opts.slideIdx) || 0)));

      const dims = ratio === "story" ? [1080, 1920] : ratio === "wide" ? [1920, 1080] : [1080, 1350];
      const W = dims[0];
      const H = dims[1];
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const view =
        typeof CORE.applyWrappedPrivacy === "function"
          ? CORE.applyWrappedPrivacy(wrapped, { hideTitles, showIdentity, includeYearBadge })
          : {
              year: wrapped.year || new Date().getFullYear(),
              displayName: showIdentity ? wrapped.identity?.displayName || "The Atelier" : "The Atelier",
              initials: showIdentity ? wrapped.identity?.initials || "AT" : "AT",
              archetype: wrapped.archetype || { title: "The Quiet Architect", badge: "CALM CRAFT", tagline: "" },
              headlineStats: wrapped.headlineStats || [],
              rhythm: wrapped.rhythm || { months: [] },
              slides: wrapped.slides || [],
            };

      const isParchment = look === "parchment";
      const isAccentLook = look === "accent";
      const rawAccentHex =
        typeof CORE.resolveActiveAccentHex === "function"
          ? CORE.resolveActiveAccentHex(s, isParchment)
          : isParchment
            ? "#b8622c"
            : "#d9844e";
      const accRgb = this._parseHexRgb(rawAccentHex);
      const rgba = (rgb, a) => `rgba(${rgb.r},${rgb.g},${rgb.b},${a})`;
      const mix = (c1, c2, t) => ({
        r: Math.round(c1.r + (c2.r - c1.r) * t),
        g: Math.round(c1.g + (c2.g - c1.g) * t),
        b: Math.round(c1.b + (c2.b - c1.b) * t),
      });

      const deepDark = { r: 13, g: 13, b: 19 };
      const deepAccentBg = mix(deepDark, accRgb, 0.28);
      const deepAccentCard = mix({ r: 22, g: 20, b: 27 }, accRgb, 0.22);
      const lightAccent = mix(accRgb, { r: 255, g: 244, b: 230 }, 0.35);
      const darkAccent = mix(accRgb, { r: 28, g: 18, b: 12 }, 0.22);

      const pal = isParchment
        ? {
            bg: "#f7f2e9",
            bg2: "#efe6d8",
            card: "#ffffff",
            cardStroke: "rgba(34,28,22,0.11)",
            ink: "#1c1917",
            muted: "#655b52",
            faint: "rgba(34,28,22,0.12)",
            accent: `rgb(${darkAccent.r},${darkAccent.g},${darkAccent.b})`,
            accentSoft: rgba(accRgb, 0.14),
            glow1: rgba(accRgb, 0.15),
            glow2: rgba(accRgb, 0.08),
            badgeBg: rgba(accRgb, 0.13),
            badgeInk: `rgb(${darkAccent.r},${darkAccent.g},${darkAccent.b})`,
          }
        : isAccentLook
          ? {
              bg: `rgb(${deepAccentBg.r},${deepAccentBg.g},${deepAccentBg.b})`,
              bg2: `rgb(${Math.max(8, deepAccentBg.r - 12)},${Math.max(8, deepAccentBg.g - 12)},${Math.max(10, deepAccentBg.b - 12)})`,
              card: `rgba(${deepAccentCard.r},${deepAccentCard.g},${deepAccentCard.b},0.84)`,
              cardStroke: rgba(lightAccent, 0.26),
              ink: "#faf5ee",
              muted: "rgba(250,245,238,0.72)",
              faint: rgba(lightAccent, 0.18),
              accent: `rgb(${lightAccent.r},${lightAccent.g},${lightAccent.b})`,
              accentSoft: rgba(lightAccent, 0.18),
              glow1: rgba(accRgb, 0.42),
              glow2: rgba(lightAccent, 0.16),
              badgeBg: rgba(lightAccent, 0.18),
              badgeInk: "#fff6ea",
            }
          : {
              bg: "#0e0e14",
              bg2: "#14141d",
              card: "rgba(24,24,33,0.92)",
              cardStroke: "rgba(244,238,228,0.12)",
              ink: "#f5f0e8",
              muted: "#a69e94",
              faint: "rgba(244,238,228,0.12)",
              accent: rawAccentHex,
              accentSoft: rgba(accRgb, 0.16),
              glow1: rgba(accRgb, 0.24),
              glow2: rgba(accRgb, 0.1),
              badgeBg: rgba(accRgb, 0.16),
              badgeInk: `rgb(${lightAccent.r},${lightAccent.g},${lightAccent.b})`,
            };

      const roundRect = (x, y, w, h, r) => {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
      };

      const wrapLines = (text, maxWidth, maxLines = 3) => {
        const clean = String(text || "").replace(/\s+/g, " ").trim();
        if (!clean) return [];
        const words = clean.split(" ");
        const lines = [];
        let cur = "";
        for (const word of words) {
          const test = cur ? `${cur} ${word}` : word;
          if (ctx.measureText(test).width <= maxWidth || !cur) {
            cur = test;
          } else {
            lines.push(cur);
            cur = word;
            if (lines.length === maxLines - 1) break;
          }
        }
        if (cur) {
          let tail = cur;
          const usedWords = lines.join(" ").split(" ").filter(Boolean).length + cur.split(" ").filter(Boolean).length;
          if (usedWords < words.length) tail += "…";
          while (tail.length > 3 && ctx.measureText(tail).width > maxWidth) {
            tail = `${tail.slice(0, -2)}…`;
          }
          lines.push(tail);
        }
        return lines.slice(0, maxLines);
      };

      // Background canvas gradient + atmospheric ambient glows
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, pal.bg);
      bgGrad.addColorStop(1, pal.bg2);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const g1 = ctx.createRadialGradient(W * 0.16, H * 0.12, 20, W * 0.16, H * 0.12, Math.max(W, H) * 0.65);
      g1.addColorStop(0, pal.glow1);
      g1.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, W, H);

      const g2 = ctx.createRadialGradient(W * 0.88, H * 0.86, 10, W * 0.88, H * 0.86, Math.max(W, H) * 0.55);
      g2.addColorStop(0, pal.glow2);
      g2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural inner frame
      const framePad = ratio === "wide" ? 42 : 34;
      roundRect(framePad, framePad, W - framePad * 2, H - framePad * 2, 34);
      ctx.strokeStyle = pal.cardStroke;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle monumental watermark year
      if (includeYearBadge) {
        ctx.save();
        ctx.fillStyle = isParchment ? "rgba(34,28,22,0.045)" : "rgba(255,250,242,0.04)";
        ctx.font = `600 ${ratio === "wide" ? 300 : 240}px Georgia, Cambria, serif`;
        ctx.textAlign = "right";
        ctx.fillText(String(view.year), W - framePad - 24, framePad + (ratio === "wide" ? 260 : 210));
        ctx.restore();
      }

      const drawSilhouette = (months, x, y, w, h) => {
        const list = Array.isArray(months) && months.length === 12 ? months : [];
        if (list.length === 0) return;
        const maxSig = Math.max(1, ...list.map((m) => Number(m.signals) || 0));
        const peakIdx = list.reduce((best, m, i) => (m.signals > (list[best]?.signals || 0) ? i : best), 0);
        const gap = 12;
        const barW = (w - gap * 11) / 12;
        const plotH = h - 34;
        const baseY = y + plotH;

        for (let i = 0; i < 12; i++) {
          const m = list[i];
          const sig = Number(m.signals) || 0;
          const bh = sig > 0 ? Math.max(12, Math.round((sig / maxSig) * plotH)) : 6;
          const bx = x + i * (barW + gap);
          const by = baseY - bh;
          const isPeak = i === peakIdx && sig > 0;
          roundRect(bx, by, barW, bh, Math.min(8, barW / 2));
          ctx.fillStyle = isPeak ? pal.accent : sig > 0 ? pal.accentSoft : pal.faint;
          ctx.fill();
          if (isPeak) {
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.fillStyle = isPeak ? pal.ink : pal.muted;
          ctx.font = `600 17px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textAlign = "center";
          ctx.fillText(String(m.label || "").slice(0, 1), bx + barW / 2, y + h - 4);
        }
        ctx.textAlign = "left";
      };

      const drawStatCard = (item, x, y, w, h) => {
        roundRect(x, y, w, h, 24);
        ctx.fillStyle = pal.card;
        ctx.fill();
        ctx.strokeStyle = pal.cardStroke;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = pal.muted;
        ctx.font = `600 20px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(String(item.label || "").toUpperCase(), x + 32, y + 48);

        ctx.fillStyle = pal.ink;
        const valStr = String(item.value ?? "0");
        const valSize = valStr.length > 8 ? 44 : valStr.length > 5 ? 54 : 64;
        ctx.font = `600 ${valSize}px Georgia, Cambria, serif`;
        ctx.fillText(valStr, x + 32, y + 122);

        if (item.sub) {
          ctx.fillStyle = pal.muted;
          ctx.font = `500 22px -apple-system, BlinkMacSystemFont, sans-serif`;
          const subLines = wrapLines(item.sub, w - 64, 1);
          if (subLines[0]) ctx.fillText(subLines[0], x + 32, y + h - 30);
        }
      };

      const drawMasthead = (x, y, maxRight) => {
        // Monogram circle
        ctx.beginPath();
        ctx.arc(x + 30, y + 30, 30, 0, Math.PI * 2);
        ctx.fillStyle = pal.badgeBg;
        ctx.fill();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = pal.ink;
        ctx.font = `600 22px Georgia, Cambria, serif`;
        ctx.textAlign = "center";
        ctx.fillText(view.initials || "AT", x + 30, y + 38);
        ctx.textAlign = "left";

        ctx.fillStyle = pal.ink;
        ctx.font = `600 28px Georgia, Cambria, serif`;
        const cleanName = String(view.displayName || "").trim();
        const brandTitle =
          showIdentity && cleanName && cleanName !== "The Atelier" && cleanName !== "Atelier"
            ? `${cleanName}’s Atelier`
            : "The Atelier";
        ctx.fillText(brandTitle, x + 78, y + 28);

        ctx.fillStyle = pal.muted;
        ctx.font = `600 17px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(includeYearBadge ? `ATELIER WRAPPED · ${view.year}` : "ATELIER WRAPPED", x + 78, y + 54);

        if (includeYearBadge) {
          const badgeTxt = `${view.year} EDITION`;
          ctx.font = `700 17px ui-monospace, SFMono-Regular, Menlo, monospace`;
          const bw = ctx.measureText(badgeTxt).width + 36;
          const bx = maxRight - bw;
          roundRect(bx, y + 8, bw, 42, 21);
          ctx.fillStyle = pal.badgeBg;
          ctx.fill();
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = pal.badgeInk;
          ctx.textAlign = "center";
          ctx.fillText(badgeTxt, bx + bw / 2, y + 35);
          ctx.textAlign = "left";
        }
      };

      const activeSlide = (view.slides && view.slides[slideIdx]) || view.slides?.[0] || {};
      const isSummaryExport = what === "summary" || activeSlide.id === "summary";

      const eyebrowText = isSummaryExport
        ? includeYearBadge
          ? `YOUR ${view.year} CRAFT ARCHETYPE`
          : "YOUR CRAFT ARCHETYPE"
        : String(activeSlide.eyebrow || "ATELIER WRAPPED");
      const mainTitle = isSummaryExport ? view.archetype?.title || "The Quiet Architect" : activeSlide.title || `Your ${view.year} in The Atelier`;
      const mainSub = isSummaryExport
        ? view.archetype?.tagline || ""
        : activeSlide.subtitle || activeSlide.heroLabel || "";
      const cardsPool = isSummaryExport
        ? (view.headlineStats || []).slice(0, 4)
        : activeSlide.id === "cover"
          ? [
              { label: activeSlide.heroLabel || "Active Days", value: activeSlide.heroValue || "0", sub: `in ${view.year}` },
              { label: activeSlide.secondaryLabel || "Craft Signals", value: activeSlide.secondaryValue || "0", sub: "across enabled spaces" },
              ...(view.headlineStats || []).slice(0, 2),
            ].slice(0, 4)
          : (activeSlide.metrics || []).slice(0, 4);

      if (ratio === "wide") {
        // 16:9 Widescreen Editorial Split (1920 x 1080)
        const padX = 96;
        const leftW = 790;
        const rightX = 960;
        const rightW = W - rightX - padX;

        drawMasthead(padX, 88, W - padX);

        // Left Column: Eyebrow + Monumental Heading + Subtitle + Silhouette
        ctx.fillStyle = pal.accent;
        ctx.font = `700 22px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(eyebrowText.toUpperCase(), padX, 240);

        if (!isSummaryExport && activeSlide.heroValue && activeSlide.id !== "cover") {
          ctx.fillStyle = pal.ink;
          ctx.font = `600 118px Georgia, Cambria, serif`;
          ctx.fillText(String(activeSlide.heroValue), padX, 368);

          ctx.fillStyle = pal.ink;
          ctx.font = `500 42px Georgia, Cambria, serif`;
          const tLines = wrapLines(mainTitle, leftW, 2);
          tLines.forEach((ln, idx) => ctx.fillText(ln, padX, 434 + idx * 52));

          ctx.fillStyle = pal.muted;
          ctx.font = `500 26px -apple-system, BlinkMacSystemFont, sans-serif`;
          const sLines = wrapLines(mainSub, leftW, 2);
          sLines.forEach((ln, idx) => ctx.fillText(ln, padX, 558 + idx * 36));
        } else {
          ctx.fillStyle = pal.ink;
          ctx.font = `600 84px Georgia, Cambria, serif`;
          const tLines = wrapLines(mainTitle, leftW, 3);
          tLines.forEach((ln, idx) => ctx.fillText(ln, padX, 336 + idx * 96));

          const afterTitleY = 336 + tLines.length * 96 + 12;
          ctx.fillStyle = pal.muted;
          ctx.font = `500 30px -apple-system, BlinkMacSystemFont, sans-serif`;
          const sLines = wrapLines(mainSub, leftW, 3);
          sLines.forEach((ln, idx) => ctx.fillText(ln, padX, afterTitleY + idx * 42));
        }

        // Bottom-left 12-Month Silhouette Ribbon
        if (isSummaryExport || activeSlide.id === "rhythm") {
          ctx.fillStyle = pal.muted;
          ctx.font = `600 18px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.fillText("12-MONTH CADENCE", padX, 718);
          drawSilhouette(view.rhythm?.months, padX, 738, leftW, 180);
        } else if (!hideTitles && activeSlide.featuredQuote?.text) {
          roundRect(padX, 680, leftW, 224, 24);
          ctx.fillStyle = pal.card;
          ctx.fill();
          ctx.strokeStyle = pal.cardStroke;
          ctx.stroke();
          ctx.fillStyle = pal.ink;
          ctx.font = `italic 28px Georgia, Cambria, serif`;
          const qLines = wrapLines(`“${activeSlide.featuredQuote.text}”`, leftW - 64, 3);
          qLines.forEach((ln, idx) => ctx.fillText(ln, padX + 32, 742 + idx * 40));
          if (activeSlide.featuredQuote.bookTitle) {
            ctx.fillStyle = pal.muted;
            ctx.font = `500 22px -apple-system, BlinkMacSystemFont, sans-serif`;
            ctx.fillText(`— ${activeSlide.featuredQuote.bookTitle}`, padX + 32, 874);
          }
        }

        // Right Column: 2x2 Architectural Stat Grid
        const gridTop = 224;
        const cardGap = 24;
        const cW = (rightW - cardGap) / 2;
        const cH = cardsPool.length <= 2 ? 310 : 280;
        cardsPool.forEach((it, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          drawStatCard(it, rightX + col * (cW + cardGap), gridTop + row * (cH + cardGap), cW, cH);
        });

        // Colophon
        ctx.fillStyle = pal.muted;
        ctx.font = `600 18px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(`THE ATELIER${includeYearBadge ? ` · ${view.year}` : ""} · OFFLINE EDITION`, padX, H - 72);
        return;
      }

      // Vertical Poster Layouts: 4:5 (1080x1350) & 9:16 (1080x1920)
      const isStory = ratio === "story";
      const padX = 82;
      const innerW = W - padX * 2;
      drawMasthead(padX, isStory ? 96 : 74, W - padX);

      let cursorY = isStory ? 268 : 210;
      ctx.fillStyle = pal.accent;
      ctx.font = `700 22px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(eyebrowText.toUpperCase(), padX, cursorY);
      cursorY += 26;

      if (!isSummaryExport && activeSlide.heroValue && activeSlide.id !== "cover") {
        cursorY += isStory ? 118 : 94;
        ctx.fillStyle = pal.ink;
        ctx.font = `600 ${isStory ? 128 : 104}px Georgia, Cambria, serif`;
        ctx.fillText(String(activeSlide.heroValue), padX, cursorY);
        cursorY += 56;
        ctx.fillStyle = pal.ink;
        ctx.font = `500 ${isStory ? 44 : 38}px Georgia, Cambria, serif`;
        const tLines = wrapLines(mainTitle, innerW, 2);
        tLines.forEach((ln) => {
          ctx.fillText(ln, padX, cursorY);
          cursorY += isStory ? 54 : 46;
        });
      } else {
        cursorY += isStory ? 84 : 68;
        ctx.fillStyle = pal.ink;
        ctx.font = `600 ${isStory ? 84 : 70}px Georgia, Cambria, serif`;
        const tLines = wrapLines(mainTitle, innerW, 2);
        tLines.forEach((ln) => {
          ctx.fillText(ln, padX, cursorY);
          cursorY += isStory ? 96 : 80;
        });
      }

      if (mainSub) {
        cursorY += 4;
        ctx.fillStyle = pal.muted;
        ctx.font = `500 ${isStory ? 29 : 25}px -apple-system, BlinkMacSystemFont, sans-serif`;
        const sLines = wrapLines(mainSub, innerW, 2);
        sLines.forEach((ln) => {
          ctx.fillText(ln, padX, cursorY);
          cursorY += isStory ? 40 : 34;
        });
      }

      // Middle Visual Band: 12-Month Silhouette OR Quote Echo
      cursorY += isStory ? 48 : 26;
      if (isSummaryExport || activeSlide.id === "rhythm") {
        const silH = isStory ? 240 : 172;
        roundRect(padX, cursorY, innerW, silH + 56, 26);
        ctx.fillStyle = pal.card;
        ctx.fill();
        ctx.strokeStyle = pal.cardStroke;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = pal.muted;
        ctx.font = `600 18px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const peakLbl = view.rhythm?.peakMonth ? `PEAK · ${view.rhythm.peakMonth.fullLabel.toUpperCase()}` : "12-MONTH RHYTHM";
        ctx.fillText(peakLbl, padX + 30, cursorY + 38);
        drawSilhouette(view.rhythm?.months, padX + 30, cursorY + 56, innerW - 60, silH - 18);
        cursorY += silH + (isStory ? 92 : 76);
      } else if (!hideTitles && activeSlide.featuredQuote?.text) {
        const qBoxH = isStory ? 228 : 176;
        roundRect(padX, cursorY, innerW, qBoxH, 24);
        ctx.fillStyle = pal.card;
        ctx.fill();
        ctx.strokeStyle = pal.cardStroke;
        ctx.stroke();
        ctx.fillStyle = pal.ink;
        ctx.font = `italic ${isStory ? 30 : 25}px Georgia, Cambria, serif`;
        const qLines = wrapLines(`“${activeSlide.featuredQuote.text}”`, innerW - 64, 3);
        qLines.forEach((ln, idx) => ctx.fillText(ln, padX + 32, cursorY + 56 + idx * 38));
        if (activeSlide.featuredQuote.bookTitle) {
          ctx.fillStyle = pal.muted;
          ctx.font = `500 22px -apple-system, BlinkMacSystemFont, sans-serif`;
          ctx.fillText(`— ${activeSlide.featuredQuote.bookTitle}`, padX + 32, cursorY + qBoxH - 28);
        }
        cursorY += qBoxH + (isStory ? 42 : 28);
      }

      // 2x2 Stat Card Grid
      const gap = 24;
      const cW = (innerW - gap) / 2;
      const maxAvailH = H - 120 - cursorY;
      const rows = Math.max(1, Math.ceil(cardsPool.length / 2));
      const cH = Math.max(164, Math.min(isStory ? 248 : 202, Math.floor((maxAvailH - (rows - 1) * gap) / rows)));
      cardsPool.forEach((it, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const spanFull = cardsPool.length === 3 && idx === 2;
        const w = spanFull ? innerW : cW;
        const x = spanFull ? padX : padX + col * (cW + gap);
        drawStatCard(it, x, cursorY + row * (cH + gap), w, cH);
      });

      // Colophon Footer
      ctx.fillStyle = pal.muted;
      ctx.font = `600 19px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(`THE ATELIER${includeYearBadge ? ` · ${view.year}` : ""}`, padX, H - 70);
      ctx.textAlign = "right";
      ctx.fillText(String(view.archetype?.badge || "CRAFT EDITION"), W - padX, H - 70);
      ctx.textAlign = "left";
    }

    _openAtelierWrappedModal(statsInput, initialYear = null, todayIso = "") {
      const s = this.plugin?.settings || {};
      const host = this.contentEl || document.body;
      if (typeof this._closeWrappedModal === "function") this._closeWrappedModal();
      host.querySelectorAll(".at-wrapped-backdrop").forEach((el) => el.remove());

      const safeToday =
        todayIso ||
        (typeof window !== "undefined" && typeof window.moment === "function"
          ? window.moment().format("YYYY-MM-DD")
          : new Date().toISOString().slice(0, 10));

      let selectedYear = Number(initialYear) || Number(safeToday.slice(0, 4)) || new Date().getFullYear();
      let slideIdx = 0;
      let studioOpen = false;
      let exportWhat = "summary"; // "summary" | "slide"
      let exportRatio = "portrait"; // "story" | "portrait" | "wide"
      let exportLook = document.body.classList.contains("theme-light") ? "parchment" : "noir";
      let hideTitles = false;
      let showIdentity = true;
      let includeYearBadge = true;
      let wrapped = CORE.buildAtelierWrappedData(statsInput, s, selectedYear, { todayIso: safeToday });

      const backdrop = host.createDiv({
        cls: "at-wrapped-backdrop",
        attr: { role: "dialog", "aria-modal": "true", "aria-label": `${wrapped.year} Atelier Wrapped` },
      });
      const shell = backdrop.createDiv({
        cls: "at-wrapped-shell",
        attr: { "data-wrapped-slide": "0", tabindex: "-1" },
      });

      // Story Column
      const storyCol = shell.createDiv({ cls: "at-wrapped-story-col" });
      storyCol.createDiv({ cls: "at-wrapped-ambient", attr: { "aria-hidden": "true" } });

      // Top Segmented Progress Bars (6 clickable segments)
      const progBar = storyCol.createDiv({
        cls: "at-wrapped-progress",
        attr: { role: "tablist", "aria-label": "Wrapped story slides" },
      });
      const segButtons = [];
      for (let i = 0; i < 6; i++) {
        const seg = progBar.createEl("button", {
          cls: "at-wrapped-prog-seg",
          attr: { type: "button", role: "tab", "aria-label": `Slide ${i + 1} of 6`, "data-wrapped-seg": String(i) },
        });
        seg.createSpan({ cls: "at-wrapped-prog-fill" });
        seg.addEventListener("click", () => goSlide(i));
        segButtons.push(seg);
      }

      // Top Chrome Bar (Identity + Year Switcher + Share & Export + Close)
      const topBar = storyCol.createDiv({ cls: "at-wrapped-topbar" });
      const topLeft = topBar.createDiv({ cls: "at-wrapped-top-left" });
      const badgeWrap = topLeft.createSpan({ cls: "at-wrapped-brand-pill" });
      mountAtIcon(badgeWrap, "award", { size: 13, accent: true });
      badgeWrap.createSpan({ text: "Atelier Wrapped" });

      const yearHost = topLeft.createDiv({ cls: "at-wrapped-year-host" });
      const renderYearControl = () => {
        yearHost.empty();
        const years = Array.isArray(wrapped.availableYears) && wrapped.availableYears.length > 0 ? wrapped.availableYears : [selectedYear];
        if (years.length > 1) {
          const sel = yearHost.createEl("select", {
            cls: "at-wrapped-year-select",
            attr: { "aria-label": "Select Wrapped year", "data-wrapped-year-select": "true" },
          });
          for (const yr of years) {
            const opt = sel.createEl("option", { value: String(yr), text: String(yr) });
            if (yr === selectedYear) opt.selected = true;
          }
          sel.addEventListener("change", () => {
            selectedYear = Number(sel.value) || selectedYear;
            wrapped = CORE.buildAtelierWrappedData(statsInput, s, selectedYear, { todayIso: safeToday });
            backdrop.setAttribute("aria-label", `${wrapped.year} Atelier Wrapped`);
            renderSlide();
            refreshCanvas();
          });
        } else {
          yearHost.createSpan({ cls: "at-wrapped-year-pill", text: String(selectedYear) });
        }
      };

      const topRight = topBar.createDiv({ cls: "at-wrapped-top-right" });
      const shareToggleBtn = topRight.createEl("button", {
        cls: "at-wrapped-chrome-btn is-share",
        attr: { type: "button", "data-action": "toggle-wrapped-export", "aria-expanded": "false" },
      });
      setAtButtonContent(shareToggleBtn, "external-link", "Share & Export", { size: 12.5, accent: true });

      const closeBtn = topRight.createEl("button", {
        cls: "at-wrapped-chrome-btn is-icon",
        attr: { type: "button", "data-action": "close-wrapped", "aria-label": "Close Atelier Wrapped" },
      });
      mountAtIcon(closeBtn, "close", { size: 14 });

      // Slide Stage Viewport
      const stageBody = storyCol.createDiv({ cls: "at-wrapped-stage-body" });

      // Bottom Story Navigation Bar
      const navFoot = storyCol.createDiv({ cls: "at-wrapped-foot" });
      const prevBtn = navFoot.createEl("button", {
        cls: "at-wrapped-nav-btn",
        attr: { type: "button", "data-action": "wrapped-prev", "aria-label": "Previous slide" },
      });
      setAtButtonContent(prevBtn, "chevron-left", "Prev", { size: 13 });

      const counterEl = navFoot.createSpan({ cls: "at-wrapped-counter", text: "1 / 6" });

      const nextBtn = navFoot.createEl("button", {
        cls: "at-wrapped-nav-btn is-primary",
        attr: { type: "button", "data-action": "wrapped-next", "aria-label": "Next slide" },
      });
      setAtButtonContent(nextBtn, "chevron-right", "Next", { iconPos: "right", size: 13 });

      // Share & Export Studio Drawer
      const studioCol = shell.createDiv({ cls: "at-wrapped-studio-col", attr: { "data-wrapped-studio": "true" } });
      const studioHead = studioCol.createDiv({ cls: "at-wrapped-studio-head" });
      const stTitleWrap = studioHead.createDiv({ cls: "at-wrapped-studio-title-wrap" });
      stTitleWrap.createSpan({ cls: "at-wrapped-eyebrow", text: "EXPORT STUDIO" });
      stTitleWrap.createEl("h3", { cls: "at-wrapped-studio-title", text: "Share Your Year" });
      const backToStoryBtn = studioHead.createEl("button", {
        cls: "at-wrapped-chrome-btn at-wrapped-mobile-back",
        attr: { type: "button", "data-action": "wrapped-studio-back" },
      });
      setAtButtonContent(backToStoryBtn, "chevron-left", "Story", { size: 12 });

      const previewBox = studioCol.createDiv({ cls: "at-wrapped-preview-box" });
      const exportCanvas = previewBox.createEl("canvas", { cls: "at-wrapped-export-canvas" });

      const studioControls = studioCol.createDiv({ cls: "at-wrapped-studio-controls" });
      const addControlGroup = (label, key, options, getVal, setVal) => {
        const grp = studioControls.createDiv({ cls: "at-wrapped-ctrl-grp" });
        grp.createSpan({ cls: "at-wrapped-ctrl-lbl", text: label });
        const seg = grp.createDiv({ cls: "at-wrapped-ctrl-seg", attr: { role: "radiogroup", "aria-label": label } });
        for (const [val, txt] of options) {
          const b = seg.createEl("button", {
            cls: `at-wrapped-seg-btn${getVal() === val ? " is-active" : ""}`,
            text: txt,
            attr: {
              type: "button",
              role: "radio",
              "aria-checked": String(getVal() === val),
              [`data-wrapped-${key}`]: val,
            },
          });
          b.addEventListener("click", () => {
            setVal(val);
            seg.querySelectorAll(".at-wrapped-seg-btn").forEach((el) => {
              const on = el === b;
              el.classList.toggle("is-active", on);
              el.setAttribute("aria-checked", String(on));
            });
            refreshCanvas();
          });
        }
      };

      addControlGroup(
        "What to Export",
        "export-what",
        [
          ["summary", "Full Summary Poster"],
          ["slide", "Current Slide"],
        ],
        () => exportWhat,
        (v) => {
          exportWhat = v;
        }
      );

      addControlGroup(
        "Format / Ratio",
        "ratio",
        [
          ["story", "9:16 Story"],
          ["portrait", "4:5 Portrait"],
          ["wide", "16:9 Wide"],
        ],
        () => exportRatio,
        (v) => {
          exportRatio = v;
        }
      );

      addControlGroup(
        "Look",
        "look",
        [
          ["noir", "Dark Noir"],
          ["parchment", "Warm Parchment"],
          ["accent", "Editorial Accent"],
        ],
        () => exportLook,
        (v) => {
          exportLook = v;
        }
      );

      // Privacy & Identity Toggles
      const privGrp = studioControls.createDiv({ cls: "at-wrapped-ctrl-grp" });
      privGrp.createSpan({ cls: "at-wrapped-ctrl-lbl", text: "Privacy & Details" });
      const privList = privGrp.createDiv({ cls: "at-wrapped-toggle-list" });
      const addToggle = (optKey, label, getVal, onToggle) => {
        const b = privList.createEl("button", {
          cls: `at-wrapped-toggle-row${getVal() ? " is-on" : ""}`,
          attr: { type: "button", "aria-pressed": String(getVal()), "data-wrapped-opt": optKey },
        });
        b.createSpan({ cls: "at-wrapped-toggle-txt", text: label });
        const pill = b.createSpan({ cls: "at-wrapped-toggle-pill", attr: { "aria-hidden": "true" } });
        pill.createSpan({ cls: "at-wrapped-toggle-knob" });
        b.addEventListener("click", () => {
          const next = !getVal();
          onToggle(next);
          b.classList.toggle("is-on", next);
          b.setAttribute("aria-pressed", String(next));
          renderSlide();
          refreshCanvas();
        });
      };

      addToggle("hideTitles", "Hide personal note/book titles", () => hideTitles, (v) => {
        hideTitles = v;
      });
      addToggle("showIdentity", "Show identity name", () => showIdentity, (v) => {
        showIdentity = v;
      });
      addToggle("includeYearBadge", "Include year badge", () => includeYearBadge, (v) => {
        includeYearBadge = v;
      });

      // Export Actions
      const studioActs = studioCol.createDiv({ cls: "at-wrapped-studio-actions" });
      const dlBtn = studioActs.createEl("button", {
        cls: "at-wrapped-act-btn is-accent",
        attr: { type: "button", "data-action": "wrapped-download-png" },
      });
      setAtButtonContent(dlBtn, "download", "Download PNG", { size: 13 });
      dlBtn.addEventListener("click", () => {
        try {
          refreshCanvas();
          const url = exportCanvas.toDataURL("image/png");
          const a = document.createElement("a");
          a.href = url;
          a.download = `atelier-wrapped-${wrapped.year}-${exportWhat}-${exportRatio}.png`;
          a.click();
          new Notice(`Saved ${wrapped.year} Atelier Wrapped PNG`);
        } catch (err) {
          new Notice(`Could not export PNG: ${err?.message || err}`);
        }
      });

      const copyBtn = studioActs.createEl("button", {
        cls: "at-wrapped-act-btn",
        attr: { type: "button", "data-action": "wrapped-copy-md" },
      });
      setAtButtonContent(copyBtn, "copy", "Copy Clean Summary", { size: 12.5 });
      copyBtn.addEventListener("click", async () => {
        const md = CORE.buildWrappedShareMarkdown?.(wrapped, { hideTitles, showIdentity, includeYearBadge }) || "";
        try {
          await navigator.clipboard?.writeText?.(md);
          new Notice("Copied Atelier Wrapped Markdown summary");
        } catch (_) {
          new Notice("Atelier Wrapped summary ready");
        }
      });

      const saveBtn = studioActs.createEl("button", {
        cls: "at-wrapped-act-btn",
        attr: { type: "button", "data-action": "wrapped-save-md" },
      });
      setAtButtonContent(saveBtn, "note", "Save to Vault (.md)", { size: 12.5 });
      saveBtn.addEventListener("click", async () => {
        const md = CORE.buildWrappedShareMarkdown?.(wrapped, { hideTitles, showIdentity, includeYearBadge }) || "";
        const relPath = `0-planning/Reviews/${wrapped.year} Atelier Wrapped.md`;
        try {
          if (typeof this.plugin?.platform?.writeFile === "function") {
            await this.plugin.platform.writeFile(relPath, md);
          } else if (this.app?.vault) {
            const folder = "0-planning/Reviews";
            if (!this.app.vault.getAbstractFileByPath(folder)) {
              await this.app.vault.createFolder(folder).catch(() => {});
            }
            const existing = this.app.vault.getAbstractFileByPath(relPath);
            if (existing) await this.app.vault.modify(existing, md);
            else await this.app.vault.create(relPath, md);
          }
          new Notice(`Saved ${relPath}`);
          closeModal();
          this.openPath?.(relPath, true);
        } catch (err) {
          new Notice(`Could not save summary: ${err?.message || err}`);
        }
      });

      const updateFootNextBtn = () => {
        if (slideIdx === 5) {
          setAtButtonContent(nextBtn, studioOpen ? "close" : "external-link", studioOpen ? "Close Studio" : "Share Poster", {
            iconPos: "right",
            size: 12.5,
          });
        } else {
          setAtButtonContent(nextBtn, "chevron-right", slideIdx === 0 ? "Begin" : "Next", { iconPos: "right", size: 13 });
        }
      };

      const setStudioOpen = (open) => {
        studioOpen = Boolean(open);
        shell.classList.toggle("is-studio-open", studioOpen);
        shareToggleBtn.classList.toggle("is-active", studioOpen);
        shareToggleBtn.setAttribute("aria-expanded", String(studioOpen));
        updateFootNextBtn();
        if (studioOpen) refreshCanvas();
      };

      const refreshCanvas = () => {
        if (!studioOpen) return;
        this._paintWrappedCanvas(exportCanvas, wrapped, {
          what: exportWhat,
          ratio: exportRatio,
          look: exportLook,
          hideTitles,
          showIdentity,
          includeYearBadge,
          slideIdx,
        });
      };

      const renderSlide = () => {
        const view = CORE.applyWrappedPrivacy(wrapped, { hideTitles, showIdentity, includeYearBadge });
        const sl = view.slides[slideIdx] || view.slides[0];
        shell.setAttribute("data-wrapped-slide", String(slideIdx));

        segButtons.forEach((btn, i) => {
          btn.classList.toggle("is-past", i < slideIdx);
          btn.classList.toggle("is-active", i === slideIdx);
          btn.setAttribute("aria-selected", String(i === slideIdx));
        });

        counterEl.textContent = `${slideIdx + 1} / 6`;
        prevBtn.disabled = slideIdx === 0;
        updateFootNextBtn();

        stageBody.empty();
        const card = stageBody.createDiv({ cls: `at-wrapped-slide at-wrapped-slide-${sl.id}` });

        // Watermark numeral on Cover & Archetype slides
        if ((sl.id === "cover" || sl.id === "summary") && includeYearBadge) {
          card.createSpan({ cls: "at-wrapped-watermark", text: String(view.year), attr: { "aria-hidden": "true" } });
        }

        const headGrp = card.createDiv({ cls: "at-wrapped-slide-head" });
        headGrp.createSpan({ cls: "at-wrapped-eyebrow", text: sl.eyebrow || "ATELIER WRAPPED" });

        if (sl.id === "cover") {
          const sealRow = headGrp.createDiv({ cls: "at-wrapped-cover-ident" });
          const seal = sealRow.createSpan({ cls: "at-wrapped-seal", text: view.initials || "AT" });
          seal.setAttribute("aria-hidden", "true");
          if (showIdentity && view.displayName !== "The Atelier") {
            sealRow.createSpan({ cls: "at-wrapped-ident-name", text: view.displayName });
          }
          headGrp.createEl("h2", { cls: "at-wrapped-display-title", text: sl.title });
          headGrp.createEl("p", { cls: "at-wrapped-lead", text: sl.subtitle });

          const duet = card.createDiv({ cls: "at-wrapped-cover-duet" });
          for (const [val, lbl] of [
            [sl.heroValue, sl.heroLabel],
            [sl.secondaryValue, sl.secondaryLabel],
          ]) {
            const box = duet.createDiv({ cls: "at-wrapped-stat-tile is-hero" });
            box.createDiv({ cls: "at-wrapped-stat-val", text: String(val) });
            box.createDiv({ cls: "at-wrapped-stat-lbl", text: String(lbl) });
          }

          if (Array.isArray(sl.metaPills) && sl.metaPills.length > 0) {
            const pills = card.createDiv({ cls: "at-wrapped-pill-row" });
            for (const p of sl.metaPills) {
              pills.createSpan({ cls: "at-wrapped-meta-pill", text: p });
            }
          }
        } else if (sl.id === "rhythm") {
          const heroWrap = headGrp.createDiv({ cls: "at-wrapped-hero-num-wrap" });
          heroWrap.createDiv({ cls: "at-wrapped-hero-num", text: String(sl.heroValue || view.year) });
          heroWrap.createEl("h2", { cls: "at-wrapped-slide-title", text: sl.title });
          heroWrap.createDiv({ cls: "at-wrapped-hero-sub", text: sl.heroLabel || "" });

          // Interactive 12-Month Mini Bar Silhouette
          const months = Array.isArray(sl.months) ? sl.months : [];
          const silCard = card.createDiv({ cls: "at-wrapped-sil-card" });
          const silBars = silCard.createDiv({
            cls: "at-wrapped-sil-bars",
            attr: { role: "img", "aria-label": `Monthly activity silhouette across ${view.year}` },
          });
          const peakSig = Math.max(1, ...months.map((m) => Number(m.signals) || 0));
          for (const m of months) {
            const col = silBars.createDiv({
              cls: `at-wrapped-sil-col${m.signals > 0 && m.signals === peakSig ? " is-peak" : ""}`,
              attr: { title: `${m.fullLabel}: ${m.signals} signals (${m.activeDays} active days)` },
            });
            const barTrack = col.createDiv({ cls: "at-wrapped-sil-track" });
            const bar = barTrack.createDiv({ cls: "at-wrapped-sil-bar" });
            const pct = m.signals > 0 ? Math.max(12, Math.round((m.signals / peakSig) * 100)) : 5;
            bar.style.height = `${pct}%`;
            col.createSpan({ cls: "at-wrapped-sil-lbl", text: m.label.slice(0, 1) });
          }

          const metGrid = card.createDiv({ cls: "at-wrapped-metric-grid is-three" });
          for (const m of sl.metrics || []) {
            const tile = metGrid.createDiv({ cls: "at-wrapped-stat-tile" });
            const top = tile.createDiv({ cls: "at-wrapped-tile-top" });
            top.createSpan({ cls: "at-wrapped-stat-lbl", text: m.label });
            mountAtIcon(top.createSpan({ cls: "at-wrapped-tile-ico" }), m.icon || "calendar", { size: 13, accent: true });
            tile.createDiv({ cls: "at-wrapped-stat-val is-sm", text: String(m.value) });
            if (m.sub) tile.createDiv({ cls: "at-wrapped-stat-sub", text: m.sub });
          }
        } else if (sl.id === "summary") {
          const arch = view.archetype || {};
          const crest = headGrp.createDiv({ cls: "at-wrapped-arch-crest" });
          mountAtIcon(crest, "award", { size: 20, accent: true });
          crest.createSpan({ text: arch.badge || "CRAFT EDITION" });
          headGrp.createEl("h2", { cls: "at-wrapped-display-title", text: arch.title || "The Quiet Architect" });
          headGrp.createEl("p", { cls: "at-wrapped-lead", text: arch.tagline || "" });

          const grid = card.createDiv({ cls: "at-wrapped-metric-grid is-two" });
          for (const h of (view.headlineStats || []).slice(0, 4)) {
            const tile = grid.createDiv({ cls: "at-wrapped-stat-tile" });
            const top = tile.createDiv({ cls: "at-wrapped-tile-top" });
            top.createSpan({ cls: "at-wrapped-stat-lbl", text: h.label });
            mountAtIcon(top.createSpan({ cls: "at-wrapped-tile-ico" }), h.icon || "award", { size: 13, accent: true });
            tile.createDiv({ cls: "at-wrapped-stat-val", text: String(h.value) });
            if (h.sub) tile.createDiv({ cls: "at-wrapped-stat-sub", text: h.sub });
          }

          if (arch.description) {
            card.createDiv({ cls: "at-wrapped-arch-note", text: arch.description });
          }

          const ctaRow = card.createDiv({ cls: "at-wrapped-summary-cta" });
          const openExportBtn = ctaRow.createEl("button", {
            cls: "at-wrapped-act-btn is-accent",
            attr: { type: "button", "data-action": "wrapped-open-poster-studio" },
          });
          setAtButtonContent(openExportBtn, "download", "Customize & Share Poster", { size: 13 });
          openExportBtn.addEventListener("click", () => {
            exportWhat = "summary";
            studioControls.querySelectorAll("[data-wrapped-export-what]").forEach((el) => {
              const on = el.getAttribute("data-wrapped-export-what") === "summary";
              el.classList.toggle("is-active", on);
              el.setAttribute("aria-checked", String(on));
            });
            setStudioOpen(true);
          });
        } else {
          // Slides 3 (Focus), 4 (Library), 5 (Creative / Adaptive Craft)
          const heroWrap = headGrp.createDiv({ cls: "at-wrapped-hero-num-wrap" });
          heroWrap.createDiv({ cls: "at-wrapped-hero-num", text: String(sl.heroValue ?? "0") });
          heroWrap.createEl("h2", { cls: "at-wrapped-slide-title", text: sl.title });
          heroWrap.createDiv({ cls: "at-wrapped-hero-sub", text: sl.heroLabel || "" });

          const mets = Array.isArray(sl.metrics) ? sl.metrics : [];
          if (mets.length > 0) {
            const metGrid = card.createDiv({
              cls: `at-wrapped-metric-grid ${mets.length === 3 ? "is-three" : "is-two"}`,
            });
            for (const m of mets) {
              const tile = metGrid.createDiv({ cls: "at-wrapped-stat-tile" });
              const top = tile.createDiv({ cls: "at-wrapped-tile-top" });
              top.createSpan({ cls: "at-wrapped-stat-lbl", text: m.label });
              mountAtIcon(top.createSpan({ cls: "at-wrapped-tile-ico" }), m.icon || "check", { size: 13, accent: true });
              tile.createDiv({ cls: "at-wrapped-stat-val", text: String(m.value) });
              if (m.sub) tile.createDiv({ cls: "at-wrapped-stat-sub", text: m.sub });
            }
          }

          if (sl.id === "library") {
            if (!hideTitles && sl.featuredQuote?.text) {
              const qEl = card.createDiv({ cls: "at-wrapped-quote-box" });
              qEl.createDiv({ cls: "at-wrapped-quote-txt", text: `“${sl.featuredQuote.text}”` });
              if (sl.featuredQuote.bookTitle) {
                qEl.createDiv({ cls: "at-wrapped-quote-src", text: `— ${sl.featuredQuote.bookTitle}` });
              }
            }
            const themeChips = !hideTitles && Array.isArray(sl.topThemes) && sl.topThemes.length > 0
              ? sl.topThemes.map((t) => `${t.name} · ${t.count}`)
              : !hideTitles && Array.isArray(sl.topFolders) && sl.topFolders.length > 0
                ? sl.topFolders.slice(0, 3).map((f) => f.name)
                : Array.isArray(sl.genericThemes) && sl.genericThemes.length > 0
                  ? sl.genericThemes.slice(0, 3).map((t) => `${t.name} · ${t.count}`)
                  : [];
            if (themeChips.length > 0) {
              const chipRow = card.createDiv({ cls: "at-wrapped-pill-row" });
              for (const ch of themeChips) chipRow.createSpan({ cls: "at-wrapped-meta-pill", text: ch });
            }
          }

          if (sl.id === "creative" && !hideTitles) {
            if (sl.featuredWorkTitle) {
              const fw = card.createDiv({ cls: "at-wrapped-feature-line" });
              fw.createSpan({ cls: "at-wrapped-eyebrow", text: sl.adaptedTo === "creative" ? "FEATURED WORK" : "RECENT NOTE" });
              fw.createSpan({ cls: "at-wrapped-feature-val", text: sl.featuredWorkTitle });
            }
            if (Array.isArray(sl.topTags) && sl.topTags.length > 0) {
              const chipRow = card.createDiv({ cls: "at-wrapped-pill-row" });
              for (const tg of sl.topTags) chipRow.createSpan({ cls: "at-wrapped-meta-pill", text: `#${tg.tag} · ${tg.count}` });
            }
          }
        }
      };

      const goSlide = (nextIdx) => {
        const clamped = Math.max(0, Math.min(5, nextIdx));
        if (clamped === slideIdx) return;
        slideIdx = clamped;
        this.plugin?.playSound?.("click");
        renderSlide();
        if (studioOpen && exportWhat === "slide") refreshCanvas();
      };

      prevBtn.addEventListener("click", () => goSlide(slideIdx - 1));
      nextBtn.addEventListener("click", () => {
        if (slideIdx === 5) {
          setStudioOpen(!studioOpen);
        } else {
          goSlide(slideIdx + 1);
        }
      });
      shareToggleBtn.addEventListener("click", () => setStudioOpen(!studioOpen));
      backToStoryBtn.addEventListener("click", () => setStudioOpen(false));

      // Swipe gesture on story viewport
      let touchX = 0;
      let touchY = 0;
      stageBody.addEventListener(
        "touchstart",
        (ev) => {
          const t = ev.changedTouches?.[0];
          if (t) {
            touchX = t.clientX;
            touchY = t.clientY;
          }
        },
        { passive: true }
      );
      stageBody.addEventListener(
        "touchend",
        (ev) => {
          const t = ev.changedTouches?.[0];
          if (!t) return;
          const dx = t.clientX - touchX;
          const dy = t.clientY - touchY;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            if (dx < 0) goSlide(slideIdx + 1);
            else goSlide(slideIdx - 1);
          }
        },
        { passive: true }
      );

      const onKeyDown = (ev) => {
        if (!backdrop.isConnected) {
          document.removeEventListener("keydown", onKeyDown);
          return;
        }
        const tag = String(ev.target?.tagName || "").toLowerCase();
        const inField = tag === "input" || tag === "textarea" || tag === "select";
        if (ev.key === "Escape") {
          ev.preventDefault();
          if (studioOpen && window.innerWidth <= 820) {
            setStudioOpen(false);
          } else {
            closeModal();
          }
          return;
        }
        if (inField) return;
        if (ev.key === "ArrowRight") {
          ev.preventDefault();
          goSlide(slideIdx + 1);
        } else if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          goSlide(slideIdx - 1);
        } else if (ev.key === " " && tag !== "button") {
          ev.preventDefault();
          goSlide((slideIdx + 1) % 6);
        }
      };

      const closeModal = () => {
        document.removeEventListener("keydown", onKeyDown);
        backdrop.remove();
        if (this._closeWrappedModal === closeModal) this._closeWrappedModal = null;
      };
      this._closeWrappedModal = closeModal;

      closeBtn.addEventListener("click", closeModal);
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) closeModal();
      });
      document.addEventListener("keydown", onKeyDown);

      renderYearControl();
      renderSlide();
      requestAnimationFrame(() => shell.focus?.({ preventScroll: true }));
    }

    renderProfile(shell, data) {
      const s = this.plugin.settings || {};
      const todayIso =
        typeof window !== "undefined" && typeof window.moment === "function"
          ? window.moment().format("YYYY-MM-DD")
          : new Date().toISOString().slice(0, 10);

      const rawHorizon = String(this.profileHorizon || s.profileHorizon || "30d").toLowerCase();
      const activeHorizon = ["7d", "30d", "90d", "year"].includes(rawHorizon) ? rawHorizon : "30d";
      this.profileHorizon = activeHorizon;

      const mergedBooks =
        typeof this.getMergedLibraryBooks === "function" ? this.getMergedLibraryBooks(data || {}) : undefined;
      const rawVaultBooks = Array.isArray(data?.books) ? data.books : [];
      const enrichedVaultBooks = rawVaultBooks.map((vb) => {
        if (!vb || typeof vb !== "object") return vb;
        const fm = vb.file ? this.app?.metadataCache?.getFileCache?.(vb.file)?.frontmatter || vb.fm || null : vb.fm || null;
        if (!fm && vb.rating !== undefined) return vb;
        return Object.assign({}, vb, {
          fm: fm || vb.fm || null,
          rating: vb.rating ?? fm?.rating,
          book_slug: vb.book_slug || fm?.book_slug || "",
          vault_note_path: vb.vault_note_path || vb.path || "",
          local_epub_path: vb.local_epub_path || fm?.epub_path || "",
          cover_path: vb.cover_path || vb.cover || fm?.cover || "",
        });
      });
      const statsInput = Object.assign(
        {},
        data || {},
        mergedBooks ? { mergedBooks } : {},
        enrichedVaultBooks.length > 0 ? { books: enrichedVaultBooks } : {}
      );
      const stats = CORE.buildAtelierProfileStats(statsInput, s, todayIso, { horizon: activeHorizon });

      const enabledScopes = this._profEnabledScopes(data);
      const validIds = enabledScopes.map(([id]) => id);
      const activeScope = validIds.includes(this.profileSection) ? this.profileSection : "overview";
      this.profileSection = activeScope;

      const activeProfileStyle = ["editorial", "compact", "focus"].includes(s.profileStyle) ? s.profileStyle : "editorial";
      const root = shell.createDiv({
        cls: `at-profile-view${stats.overview.restMode ? " is-rest-mode" : ""}`,
        attr: {
          "data-profile-section": activeScope,
          "data-at-profile-style": activeProfileStyle,
          "data-profile-horizon": activeHorizon,
          "data-rest-mode": stats.overview.restMode ? "true" : "false",
        },
      });

      // 1. Editorial Profile Header
      const header = root.createDiv({ cls: "at-prof-header" });
      header.createDiv({ cls: "at-prof-hero-ambient", attr: { "aria-hidden": "true" } });
      const ident = header.createDiv({ cls: "at-prof-identity" });
      const avatar = ident.createDiv({ cls: "at-prof-avatar", attr: { "aria-hidden": "true" } });
      avatar.createSpan({ cls: "at-prof-avatar-text", text: stats.meta.initials });

      const copy = ident.createDiv({ cls: "at-prof-identity-copy" });
      const rawGreetingName = String(s.greetingName || "").trim();
      const titleText = !rawGreetingName
        ? "Studio Profile"
        : /^the\s+atelier$/i.test(rawGreetingName) || /^atelier$/i.test(rawGreetingName)
        ? "The Atelier"
        : `${rawGreetingName}’s Atelier`;
      copy.createEl("h2", { cls: "at-prof-title", text: titleText });

      const rhythmWhisper = [];
      if (stats.overview.restMode) {
        rhythmWhisper.push("Rest mode · recharging");
      } else {
        if (stats.overview.positiveStreak >= 3) rhythmWhisper.push(`${stats.overview.positiveStreak}-day rhythm`);
        if (stats.focus?.horizonMinutes >= 15) {
          rhythmWhisper.push(`${formatCompactDuration(stats.focus.horizonMinutes)} focused`);
        } else if (this._profSpaceOn("library") && stats.reading.totalMinutes > 0) {
          rhythmWhisper.push(`${formatCompactDuration(stats.reading.totalMinutes)} read`);
        } else if (this._profSpaceOn("calendar") && stats.tasks.completedTotal > 0) {
          rhythmWhisper.push(`${stats.tasks.completedTotal} completed`);
        } else if (stats.notes?.totalNotes > 0) {
          rhythmWhisper.push(`${stats.notes.totalNotes} vault ${plural(stats.notes.totalNotes, "note")}`);
        }
      }
      if (rhythmWhisper.length === 0) rhythmWhisper.push("Personal Studio");
      copy.createEl("p", { cls: "at-prof-summary", text: rhythmWhisper.join(" · ") });

      const headerTools = header.createDiv({ cls: "at-prof-header-tools" });

      // Prominent "2026 Wrapped" pill button — available anytime!
      const wrappedYear = Number(todayIso.slice(0, 4)) || new Date().getFullYear();
      const wrappedBtn = headerTools.createEl("button", {
        cls: "at-prof-wrapped-btn",
        attr: {
          type: "button",
          "data-action": "open-atelier-wrapped",
          "aria-label": `Open ${wrappedYear} Atelier Wrapped`,
          title: `Explore your ${wrappedYear} Atelier Wrapped story & export poster anytime`,
        },
      });
      setAtButtonContent(wrappedBtn, "award", `${wrappedYear} Wrapped`, { size: 13, accent: true });
      wrappedBtn.addEventListener("click", () => {
        this.plugin?.playSound?.("click");
        this._openAtelierWrappedModal(statsInput, wrappedYear, todayIso);
      });

      // Single-space quiet return button
      const studioTabs = typeof CORE.getEnabledStudioTabs === "function" ? CORE.getEnabledStudioTabs(s) : [];
      if (studioTabs.length === 1 && studioTabs[0][0] !== "profile") {
        const backBtn = headerTools.createEl("button", {
          cls: "at-mini-btn ghost at-prof-back-btn",
          text: `← ${studioTabs[0][1]}`,
          attr: { type: "button", "data-action": "profile-back-space" },
        });
        backBtn.addEventListener("click", () => this._profNavigate(studioTabs[0][0]));
      }

      // Scope Filter Pills (filtered to enabled spaces; omitted if only Overview)
      if (enabledScopes.length > 1) {
        const scopeLabelId = "at-prof-scope-label";
        headerTools.createSpan({
          cls: "at-sr-only",
          text: "Profile analytics scope",
          attr: { id: scopeLabelId },
        });
        const { track: scopeBar } = createAtelierRail(headerTools, {
          axis: "x",
          size: "tabs",
          shellCls: "at-prof-scope-shell",
          trackCls: "at-prof-scope-bar",
          trackAttr: { role: "tablist", "aria-labelledby": scopeLabelId },
        });
        enabledScopes.forEach(([scopeId, label], idx) => {
          const isSelected = activeScope === scopeId;
          const pill = scopeBar.createEl("button", {
            cls: `at-prof-scope-pill${isSelected ? " active" : ""}`,
            text: label,
            attr: {
              id: `at-prof-tab-${scopeId}`,
              type: "button",
              role: "tab",
              tabindex: isSelected ? "0" : "-1",
              "aria-selected": isSelected ? "true" : "false",
              "data-profile-scope": scopeId,
            },
          });
          pill.addEventListener("click", () => this._switchProfileScope(scopeId));
          pill.addEventListener("keydown", (ev) => {
            let nextIdx = -1;
            if (ev.key === "ArrowRight") nextIdx = (idx + 1) % enabledScopes.length;
            else if (ev.key === "ArrowLeft") nextIdx = (idx - 1 + enabledScopes.length) % enabledScopes.length;
            else if (ev.key === "Home") nextIdx = 0;
            else if (ev.key === "End") nextIdx = enabledScopes.length - 1;
            if (nextIdx >= 0) {
              ev.preventDefault();
              this._switchProfileScope(enabledScopes[nextIdx][0], { focusTab: true });
            }
          });
        });
      }

      // Horizon Lens Switcher (7d | 30d | 90d | Year)
      const horizonSeg = headerTools.createDiv({
        cls: "at-style-seg at-prof-horizon-seg",
        attr: { role: "radiogroup", "aria-label": "Time horizon" },
      });
      for (const [hid, hlbl] of [
        ["7d", "7d"],
        ["30d", "30d"],
        ["90d", "90d"],
        ["year", "Year"],
      ]) {
        const on = activeHorizon === hid;
        const hb = horizonSeg.createEl("button", {
          cls: `at-style-seg-btn${on ? " is-active" : ""}`,
          text: hlbl,
          attr: { type: "button", role: "radio", "aria-checked": String(on), "data-profile-horizon": hid },
        });
        hb.addEventListener("click", async () => {
          if (activeHorizon === hid) return;
          this.profileHorizon = hid;
          if (this.plugin?.settings) {
            this.plugin.settings.profileHorizon = hid;
            await this.plugin.saveSettings?.();
          }
          this.render({ preserveScroll: true });
        });
      }

      // Quiet Rest Mode Toggle & Export Craft Card
      const restBtn = headerTools.createEl("button", {
        cls: `at-mini-btn ${stats.overview.restMode ? "active" : "ghost"} at-prof-rest-btn`,
        text: stats.overview.restMode ? "Resting" : "Rest",
        attr: { type: "button", "aria-pressed": String(Boolean(stats.overview.restMode)), "data-action": "toggle-profile-rest", title: "Gently pause cadence comparisons during rest" },
      });
      restBtn.addEventListener("click", async () => {
        if (this.plugin?.settings) {
          this.plugin.settings.profileRestMode = !Boolean(this.plugin.settings.profileRestMode);
          await this.plugin.saveSettings?.();
        }
        this.render({ preserveScroll: true });
      });

      const exportBtn = headerTools.createEl("button", {
        cls: "at-mini-btn ghost at-prof-export-btn",
        text: "Export",
        attr: { type: "button", "data-action": "open-profile-export", title: "Export Editorial Craft Card PNG or Clean Markdown Review" },
      });
      exportBtn.addEventListener("click", () => this._openProfileExportModal(stats));

      // Quiet 3-Way Style Toggle (Editorial | Compact | Focus)
      const styleSeg = headerTools.createDiv({
        cls: "at-style-seg at-prof-style-seg",
        attr: { role: "radiogroup", "aria-label": "Profile style" },
      });
      for (const [id, lbl] of [
        ["editorial", "Editorial"],
        ["compact", "Compact"],
        ["focus", "Focus"],
      ]) {
        const on = activeProfileStyle === id;
        const sb = styleSeg.createEl("button", {
          cls: `at-style-seg-btn${on ? " is-active" : ""}`,
          text: lbl,
          attr: {
            type: "button",
            role: "radio",
            "aria-checked": String(on),
            "aria-pressed": String(on),
            "data-profile-style": id,
          },
        });
        sb.addEventListener("click", async () => {
          if (activeProfileStyle === id) return;
          if (this.plugin?.settings) {
            this.plugin.settings.profileStyle = id;
            await this.plugin.saveSettings?.();
          }
          this.plugin.playSound?.("morph");
          this.render({ preserveScroll: true });
        });
      }

      // 2. Scope Content Panel
      const panel = root.createDiv({
        cls: "at-prof-tabpanel",
        attr: { role: "tabpanel", "aria-labelledby": `at-prof-tab-${activeScope}` },
      });
      if (activeScope === "overview") {
        this._renderProfileOverviewScope(panel, stats, data, mergedBooks);
      } else if (activeScope === "notes") {
        this._renderProfileNotesScope(panel, stats, data);
      } else if (activeScope === "habits") {
        this._renderProfileHabitsScope(panel, stats);
      } else if (activeScope === "bookmarks") {
        this._renderProfileBookmarksSection(panel, stats, data, { showSectionBar: true, showCollectionsCard: true });
      } else if (activeScope === "tasks") {
        this._renderProfileTasksScope(panel, stats);
      } else if (activeScope === "reading") {
        this._renderProfileReadingScope(panel, stats, data, mergedBooks);
      } else if (activeScope === "creative") {
        this._renderProfileCreativeScope(panel, stats);
      }
    }
  }

  for (const k of Object.getOwnPropertyNames(_StudioProfileMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioProfileMethods.prototype[k];
  }
})();
