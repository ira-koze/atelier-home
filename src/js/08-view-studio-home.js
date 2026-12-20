(function registerStudioHomeMethods() {
  const AT_HERO_COVER_TONE_CACHE = new Map();

  class _StudioHomeMethods {
  _parseBookOpenedMs(book) {
    if (!book || typeof book !== "object") return 0;
    if (typeof CORE.parseBookLastOpenedMs === "function") {
      return CORE.parseBookLastOpenedMs(book);
    }
    const numMs = Number(book.last_opened_ms ?? book.lastOpenedMs ?? 0);
    if (Number.isFinite(numMs) && numMs > 0) return numMs;
    const raw = String(book.last_opened || book.lastOpened || "").trim();
    if (!raw) return 0;
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      const dt = new Date(
        Number(m[1]),
        Number(m[2]) - 1,
        Number(m[3]),
        Number(m[4] || 0),
        Number(m[5] || 0),
        Number(m[6] || 0)
      );
      if (!Number.isNaN(dt.getTime())) return dt.getTime();
    }
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  _sortContinueReading(books = []) {
    const list = Array.isArray(books) ? books.slice() : [];
    if (typeof CORE.sortContinueReadingBooks === "function") {
      return CORE.sortContinueReadingBooks(list);
    }
    return list.sort((a, b) => {
      const msDiff = this._parseBookOpenedMs(b) - this._parseBookOpenedMs(a);
      if (msDiff !== 0) return msDiff;
      const progDiff = (Number(b?.progress) || 0) - (Number(a?.progress) || 0);
      if (progDiff !== 0) return progDiff;
      return String(a?.title || "").localeCompare(String(b?.title || ""));
    });
  }

  _formatBookLastRead(book) {
    const ms = this._parseBookOpenedMs(book);
    if (!ms) return { ms: 0, label: "", tooltip: "" };
    const tf = this.plugin?.settings?.timeFormat || "12h";
    if (typeof CORE.formatLastReadLabel === "function") {
      const label = CORE.formatLastReadLabel(ms, { nowMs: Date.now() }) || "";
      const tooltip =
        typeof CORE.formatLastReadTooltip === "function"
          ? CORE.formatLastReadTooltip(ms, { timeFormat: tf }) || ""
          : "";
      return { ms, label, tooltip };
    }
    const nowMs = Date.now();
    const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
    const dt = new Date(ms);
    const nowDt = new Date(nowMs);
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const dayDiff = Math.round((startOfDay(nowDt) - startOfDay(dt)) / 86400000);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let label = "";
    if (diffSec < 60) label = "Just now";
    else if (diffSec < 3600) label = `${Math.floor(diffSec / 60)}m ago`;
    else if (dayDiff === 0) label = `${Math.floor(diffSec / 3600)}h ago`;
    else if (dayDiff === 1) label = "Yesterday";
    else if (dayDiff > 1 && dayDiff < 7) label = `${dayDiff}d ago`;
    else if (dt.getFullYear() === nowDt.getFullYear()) label = `${months[dt.getMonth()]} ${dt.getDate()}`;
    else label = `${months[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;

    const hh24 = dt.getHours();
    const mm = String(dt.getMinutes()).padStart(2, "0");
    const timePart =
      tf === "24h"
        ? `${String(hh24).padStart(2, "0")}:${mm}`
        : `${hh24 % 12 || 12}:${mm} ${hh24 >= 12 ? "PM" : "AM"}`;
    const tooltip = `${months[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()} · ${timePart}`;
    return { ms, label, tooltip };
  }

  _buildHomeTimeCtx(data) {
    const s = this.plugin.settings;
    const now = window.moment();
    const hour = now.hour();
    const todayStr = now.format("YYYY-MM-DD");
    const weekStartUnit = s.weekStartsOn === "monday" ? "isoWeek" : "week";
    const weekAnchor = now.clone().endOf(weekStartUnit);
    const weekStr = weekAnchor.format("GGGG-[W]WW");
    const weekNum = weekAnchor.format("WW");
    const tf = s.timeFormat || "12h";
    const df = s.dateFormat || "MMM D";
    const vp = data.vp || CORE.detectVaultPaths([], s.vaultPaths);
    const fmtStamp = (rawTs, opts = {}) =>
      typeof CORE.formatTimestampDisplay === "function"
        ? CORE.formatTimestampDisplay(rawTs, tf, opts)
        : CORE.formatTimeDisplay(String(rawTs || "").slice(11, 16) || rawTs, tf);
    const homeScripts = (data.contentItems || []).filter((c) => !c.isNonScriptDoc && !(c.isUntitled && c.isEmptyBody));
    return { s, now, hour, todayStr, weekStr, weekNum, tf, df, vp, fmtStamp, homeScripts };
  }

  renderOverview(shell, data) {
    const s = this.plugin.settings;
    const arch = String(s.workspaceArchetype || "creator").toLowerCase();
    shell.addClass("at-home-stage");
    shell.addClass(`at-arch-${arch}`);

    if (
      typeof this.renderBentoCanvas === "function" &&
      typeof CORE.buildDefaultHomeCanvasLayout === "function" &&
      typeof CORE.normalizeCanvasLayout === "function"
    ) {
      const defaultLayout = CORE.buildDefaultHomeCanvasLayout(s);
      const layout = s.homeCanvasLayout
        ? CORE.normalizeCanvasLayout(s.homeCanvasLayout, { settings: s, fallbackLayout: defaultLayout })
        : defaultLayout;
      this.renderBentoCanvas(shell, data, {
        tabId: "overview",
        isHome: true,
        customTab: null,
        layout,
        onSaveLayout: async (nextLayout) => {
          s.homeCanvasLayout = nextLayout;
          await this.plugin.saveSettings();
        },
      });
      return;
    }

    // Defensive fallback if canvas engine is not registered
    const ctx = this._buildHomeTimeCtx(data);
    this._renderHeroWidget(shell, data, {});
    if (s.showSmartBrief) {
      this.renderSmartBrief(shell, data, ctx.todayStr, ctx.hour, {});
    }
    const sectionOrder = CORE.getAdaptiveHomeOrder(s.workspaceArchetype, {
      showContent: Boolean(s.showStudioDesk && s.showContentTab !== false),
      hasScripts: ctx.homeScripts.length > 0,
      showBooks: Boolean(s.showBookshelfFooter),
      customOrder: Array.isArray(s.homeSectionOrder) ? s.homeSectionOrder : null,
    });
    const renderers = {
      content: () => this._renderContentWidget(shell, data, {}),
      today: () => {
        this._renderTasksWidget(shell, data, {});
        if (s.showRhythmAndScratchpad && arch !== "minimal") {
          this._renderQuickJotWidget(shell, data, {});
        }
      },
      projects: () => this._renderProjectsWidget(shell, data, {}),
      books: () => {
        this._renderBooksWidget(shell, data, {});
        this._renderAreasWidget(shell, data, {});
      },
    };
    for (const secKey of sectionOrder) {
      if (renderers[secKey]) renderers[secKey]();
    }
  }

  _heroResolveTriState(override, fallback) {
    if (override === true || override === "on" || override === "true") return true;
    if (override === false || override === "off" || override === "false") return false;
    return Boolean(fallback);
  }

  _resolveHeroCoverPrefs(s = {}, cfg = {}) {
    const clampY = (val, fb = 50) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fb;
    };
    const validPositions = new Set(["top", "center", "bottom", "custom"]);
    const validScrims = new Set(["adaptive", "soft", "deep", "clear"]);
    const validHeights = new Set(["auto", "compact", "editorial", "cinema"]);

    const cfgPos = String(cfg.coverPosition || "").trim().toLowerCase();
    const sPos = String(s.heroCoverPosition || "center").trim().toLowerCase();
    let posMode = "center";
    let posY = 50;

    if (validPositions.has(cfgPos)) {
      posMode = cfgPos;
      if (cfgPos === "top") posY = 0;
      else if (cfgPos === "center") posY = 50;
      else if (cfgPos === "bottom") posY = 100;
      else posY = clampY(cfg.coverPositionY ?? s.heroCoverPositionY, 50);
    } else if (cfg.coverPositionY !== undefined && cfg.coverPositionY !== null && cfg.coverPositionY !== "" && Number.isFinite(Number(cfg.coverPositionY))) {
      posY = clampY(cfg.coverPositionY, 50);
      posMode = posY === 0 ? "top" : posY === 50 ? "center" : posY === 100 ? "bottom" : "custom";
    } else if (validPositions.has(sPos)) {
      posMode = sPos;
      if (sPos === "top") posY = 0;
      else if (sPos === "center") posY = 50;
      else if (sPos === "bottom") posY = 100;
      else posY = clampY(s.heroCoverPositionY, 50);
    }

    const cfgScrim = String(cfg.coverScrim || "").trim().toLowerCase();
    const sScrim = String(s.heroCoverScrim || "adaptive").trim().toLowerCase();
    const scrimMode = validScrims.has(cfgScrim) ? cfgScrim : validScrims.has(sScrim) ? sScrim : "adaptive";

    const cfgHeight = String(cfg.heightStyle || "").trim().toLowerCase();
    const sHeight = String(s.heroCoverHeight || "auto").trim().toLowerCase();
    const heightMode = validHeights.has(cfgHeight) ? cfgHeight : validHeights.has(sHeight) ? sHeight : "auto";
    const rawCustomH =
      cfg.customHeight !== undefined && cfg.customHeight !== null && cfg.customHeight !== ""
        ? Number(cfg.customHeight)
        : Number(s.heroCoverCustomHeight || 0);
    const customHeight = Number.isFinite(rawCustomH) && rawCustomH >= 52 ? Math.min(640, Math.round(rawCustomH)) : 0;

    const themeAdapt = this._heroResolveTriState(cfg.coverThemeAdapt, s.heroCoverThemeAdapt !== false);

    return { posMode, posY, scrimMode, heightMode, customHeight, themeAdapt };
  }

  _heroHeightBounds(heroLayout = "editorial") {
    if (heroLayout === "focus") return { min: 56, max: 240 };
    if (heroLayout === "minimal") return { min: 112, max: 480 };
    if (heroLayout === "split") return { min: 148, max: 520 };
    return { min: 148, max: 560 };
  }

  _mountHeroResizeHandle(hero, widget = {}, heroLayout = "editorial") {
    const bounds = this._heroHeightBounds(heroLayout);
    const handle = hero.createDiv({
      cls: "at-hero-resize-handle",
      attr: {
        role: "separator",
        "aria-orientation": "horizontal",
        "aria-label": "Drag to resize hero banner height. Double-click to reset to Auto.",
        title: "Drag to resize hero height · Double-click to reset",
        tabindex: "0",
        "data-action": "hero-resize-height",
      },
    });
    const hud = handle.createSpan({ cls: "at-hero-resize-hud" });

    const persistHeight = async (nextPx) => {
      const s = this.plugin?.settings;
      if (!s) return;
      const cleanPx = nextPx > 0 ? Math.max(bounds.min, Math.min(bounds.max, Math.round(nextPx))) : 0;
      const ctx = this._activeCanvasCtx;
      if (!ctx || ctx.isHome) {
        s.heroCoverCustomHeight = cleanPx;
        if (cleanPx === 0 && s.heroCoverHeight === "custom") s.heroCoverHeight = "auto";
      }
      if (widget?.id && ctx?.layout && typeof CORE.updateCanvasWidgetConfig === "function") {
        const nextCfg = { customHeight: cleanPx };
        if (cleanPx === 0 && widget.config?.heightStyle === "custom") nextCfg.heightStyle = "";
        const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, widget.id, { config: nextCfg });
        ctx.layout = nextLayout;
        if (typeof ctx.onSaveLayout === "function") {
          await ctx.onSaveLayout(nextLayout);
        } else {
          await this.plugin.saveSettings();
        }
      } else {
        await this.plugin.saveSettings();
      }
    };

    const applyVisualHeight = (px) => {
      const hostTile = hero.closest?.(".at-bento-widget");
      if (px > 0) {
        hero.classList.add("has-custom-height");
        hero.setAttribute("data-hero-height", "custom");
        hero.style.setProperty("--at-hero-custom-h", `${px}px`);
        if (hostTile) hostTile.setAttribute("data-hero-height", "custom");
      } else {
        hero.classList.remove("has-custom-height");
        hero.style.removeProperty("--at-hero-custom-h");
        const fallbackH = String(widget?.config?.heightStyle || this.plugin?.settings?.heroCoverHeight || "auto").toLowerCase();
        const safeH = ["auto", "compact", "editorial", "cinema"].includes(fallbackH) ? fallbackH : "auto";
        hero.setAttribute("data-hero-height", safeH);
        if (hostTile) hostTile.setAttribute("data-hero-height", safeH);
      }
    };

    const resetToAuto = async () => {
      applyVisualHeight(0);
      await persistHeight(0);
      this.plugin?.playSound?.("click");
      new Notice("Hero height reset to Auto");
    };

    handle.addEventListener("dblclick", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      resetToAuto();
    });

    handle.addEventListener("keydown", async (ev) => {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        ev.stopPropagation();
        const curH = Math.round(hero.getBoundingClientRect().height || bounds.min);
        const nextH = Math.max(bounds.min, Math.min(bounds.max, curH + (ev.key === "ArrowDown" ? 16 : -16)));
        applyVisualHeight(nextH);
        await persistHeight(nextH);
      } else if (ev.key === "Home" || ev.key === "Enter") {
        ev.preventDefault();
        ev.stopPropagation();
        await resetToAuto();
      }
    });

    handle.addEventListener("pointerdown", (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      try { handle.setPointerCapture?.(ev.pointerId); } catch (_) {}
      const startY = ev.clientY;
      const startH = Math.round(hero.getBoundingClientRect().height || bounds.min);
      let liveH = Math.max(bounds.min, Math.min(bounds.max, startH));
      let moved = false;

      hero.classList.add("is-resizing-hero");
      hud.setText(`${liveH}px`);

      const onMove = (mEv) => {
        const dy = mEv.clientY - startY;
        if (!moved && Math.abs(dy) < 3) return;
        moved = true;
        liveH = Math.max(bounds.min, Math.min(bounds.max, Math.round((startH + dy) / 2) * 2));
        applyVisualHeight(liveH);
        hud.setText(`${liveH}px`);
      };

      const finish = async () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
        try { handle.releasePointerCapture?.(ev.pointerId); } catch (_) {}
        hero.classList.remove("is-resizing-hero");
        if (moved) {
          await persistHeight(liveH);
          this.plugin?.playSound?.("click");
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);
    });
  }

  _sampleHeroCoverTone(src, posY = 50, targetEl = null) {
    const safePosY = Math.max(0, Math.min(100, Math.round(Number(posY) || 50)));
    if (!src) {
      if (targetEl) targetEl.setAttribute("data-hero-tone", "balanced");
      return "balanced";
    }
    const bucketY = Math.round(safePosY / 5) * 5;
    const cacheKey = `${src}|${bucketY}`;
    if (AT_HERO_COVER_TONE_CACHE.has(cacheKey)) {
      const cached = AT_HERO_COVER_TONE_CACHE.get(cacheKey);
      if (targetEl) {
        targetEl.setAttribute("data-hero-tone", cached.tone);
        targetEl.style.setProperty("--at-hero-cover-luma", cached.luma.toFixed(3));
      }
      return cached.tone;
    }

    if (targetEl) {
      targetEl.setAttribute("data-hero-tone", "balanced");
    }
    if (typeof Image === "undefined" || typeof document === "undefined") {
      return "balanced";
    }

    const seq = Number(targetEl?.dataset?.heroSampleSeq || 0) + 1;
    if (targetEl?.dataset) targetEl.dataset.heroSampleSeq = String(seq);

    const storeAndApply = (tone, luma = 0.45) => {
      if (AT_HERO_COVER_TONE_CACHE.size >= 64) {
        const oldest = AT_HERO_COVER_TONE_CACHE.keys().next().value;
        if (oldest !== undefined) AT_HERO_COVER_TONE_CACHE.delete(oldest);
      }
      AT_HERO_COVER_TONE_CACHE.set(cacheKey, { tone, luma });
      if (targetEl && targetEl.isConnected && (!targetEl.dataset || targetEl.dataset.heroSampleSeq === String(seq))) {
        targetEl.setAttribute("data-hero-tone", tone);
        targetEl.style.setProperty("--at-hero-cover-luma", luma.toFixed(3));
      }
    };

    try {
      const img = new Image();
      img.decoding = "async";
      if (/^https?:\/\//i.test(String(src))) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => {
        try {
          const nw = img.naturalWidth || img.width || 0;
          const nh = img.naturalHeight || img.height || 0;
          if (!nw || !nh) {
            storeAndApply("balanced", 0.45);
            return;
          }
          const canvas = document.createElement("canvas");
          canvas.width = 16;
          canvas.height = 16;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) {
            storeAndApply("balanced", 0.45);
            return;
          }
          const targetAspect = 3.2;
          let sx = 0;
          let sy = 0;
          let sw = nw;
          let sh = nh;
          if (nw / nh < targetAspect) {
            sh = Math.max(1, nw / targetAspect);
            sy = Math.max(0, (nh - sh) * (safePosY / 100));
          } else {
            sw = Math.max(1, nh * targetAspect);
            sx = Math.max(0, (nw - sw) * 0.5);
          }
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 16, 16);
          const pixels = ctx.getImageData(0, 0, 16, 16).data;
          let allSum = 0;
          let allW = 0;
          let zoneSum = 0;
          let zoneW = 0;
          for (let y = 0; y < 16; y++) {
            for (let x = 0; x < 16; x++) {
              const idx = (y * 16 + x) * 4;
              const a = pixels[idx + 3] / 255;
              if (a <= 0.02) continue;
              const lum = (0.2126 * pixels[idx] + 0.7152 * pixels[idx + 1] + 0.0722 * pixels[idx + 2]) / 255;
              allSum += lum * a;
              allW += a;
              if (y >= 7 && x <= 10) {
                zoneSum += lum * a;
                zoneW += a;
              }
            }
          }
          const avgLuma = allW > 0 ? allSum / allW : 0.45;
          const zoneLuma = zoneW > 0 ? zoneSum / zoneW : avgLuma;
          const effLuma = zoneLuma * 0.65 + avgLuma * 0.35;
          const tone = effLuma >= 0.6 ? "bright" : effLuma <= 0.28 ? "dark" : "balanced";
          storeAndApply(tone, effLuma);
        } catch (_) {
          storeAndApply("balanced", 0.45);
        }
      };
      img.onerror = () => storeAndApply("balanced", 0.45);
      img.src = src;
    } catch (_) {
      storeAndApply("balanced", 0.45);
    }
    return "balanced";
  }

  _heroComputeClock(date, s = {}, timeZone = "") {
    const d = date instanceof Date ? date : new Date();
    if (typeof CORE.formatAmbientClockParts === "function") {
      try {
        const res = CORE.formatAmbientClockParts(d, s, timeZone ? { timeZone } : {});
        if (res && typeof res === "object") {
          if (res.valid === false) return { hm: "", period: "", text: "", valid: false };
          const hm = String(res.hm || res.time || "").trim();
          const period = String(res.period || "").trim();
          const text = String(res.compact || res.formatted || res.text || (period ? `${hm} ${period}` : hm)).trim();
          if (hm || text) {
            return { hm: hm || text, period, text: text || hm, valid: true };
          }
        }
      } catch (_) {}
    }
    const rawFmt =
      typeof CORE.resolveClockFormat === "function"
        ? CORE.resolveClockFormat(s)
        : s.clockFormat && s.clockFormat !== "auto"
        ? s.clockFormat
        : s.timeFormat || "12h";
    const use24h = rawFmt === true || String(rawFmt).toLowerCase() === "24h";
    if (typeof this._formatClockParts === "function") {
      const p = this._formatClockParts(d, use24h, false, timeZone);
      if (p && p.valid && p.hm) {
        return { hm: p.hm, period: p.period || "", text: p.period ? `${p.hm} ${p.period}` : p.hm, valid: true };
      }
      if (timeZone) return { hm: "", period: "", text: "", valid: false };
    }
    try {
      const opts = { hour: use24h ? "2-digit" : "numeric", minute: "2-digit", hour12: !use24h };
      if (timeZone) opts.timeZone = timeZone;
      const parts = new Intl.DateTimeFormat(undefined, opts).formatToParts(d);
      let hour = "";
      let minute = "";
      let period = "";
      for (const p of parts) {
        if (p.type === "hour") hour = p.value;
        else if (p.type === "minute") minute = p.value;
        else if (p.type === "dayPeriod") period = p.value.toUpperCase();
      }
      if (hour && minute) {
        const hm = `${hour}:${minute}`;
        return { hm, period, text: period ? `${hm} ${period}` : hm, valid: true };
      }
    } catch (_) {
      if (timeZone) return { hm: "", period: "", text: "", valid: false };
    }
    const h24 = d.getHours();
    const m = String(d.getMinutes()).padStart(2, "0");
    const h = use24h ? String(h24).padStart(2, "0") : String(h24 % 12 || 12);
    const period = use24h ? "" : h24 >= 12 ? "PM" : "AM";
    const hm = `${h}:${m}`;
    return { hm, period, text: period ? `${hm} ${period}` : hm, valid: true };
  }

  _heroReadWeather(s = {}) {
    const location = String(s.weatherLocation || "").trim();
    if (!location) {
      return { location: "", hasData: false, needsRefresh: false, stale: false };
    }
    const maxAgeMs = 30 * 60 * 1000;
    const isFiniteTemp = (v) => v !== null && v !== undefined && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v));

    if (typeof CORE.readFreshWeatherSnapshot === "function") {
      try {
        const res = CORE.readFreshWeatherSnapshot(s, maxAgeMs);
        if (res && typeof res === "object") {
          if (res.hasData === false || !isFiniteTemp(res.tempC)) {
            return {
              location: String(res.location || location),
              unit: String(res.unit || "C"),
              hasData: false,
              needsRefresh: Boolean(res.needsRefresh ?? true),
              stale: true,
            };
          }
          const unit = String(res.unit || "C").toUpperCase() === "F" ? "F" : "C";
          const tempText =
            String(res.tempLabel || "").trim() ||
            (typeof CORE.formatWeatherTemp === "function"
              ? CORE.formatWeatherTemp(res.tempC, unit)
              : `${Math.round(unit === "F" ? (Number(res.tempC) * 9) / 5 + 32 : Number(res.tempC))}°`);
          const desc =
            res.condition && res.kind
              ? { label: String(res.condition), kind: String(res.kind) }
              : typeof CORE.describeWeatherCode === "function"
              ? CORE.describeWeatherCode(res.code, res.isDay)
              : { label: "Fair", kind: "partly" };
          const resolvedName = String(res.city || res.resolvedName || location).trim();
          const cityShort = resolvedName.split(",")[0].trim() || location;
          const isFresh = Boolean(res.isFresh);
          return {
            location: String(res.location || location),
            unit,
            hasData: true,
            needsRefresh: typeof res.needsRefresh === "boolean" ? res.needsRefresh : !isFresh,
            stale: !isFresh,
            tempText,
            desc,
            resolvedName,
            cityShort,
            snap: res,
          };
        }
      } catch (_) {}
    }

    let unit = "C";
    if (typeof CORE.resolveWeatherUnit === "function") {
      const u = String(CORE.resolveWeatherUnit(s) || "").toUpperCase();
      unit = u === "F" ? "F" : "C";
    } else if (typeof this._wxResolveUnit === "function") {
      unit = this._wxResolveUnit(s.weatherUnits || "auto");
    } else {
      const u = String(s.weatherUnits || "auto").toUpperCase();
      if (u === "C" || u === "F") unit = u;
      else {
        try {
          const loc = String(navigator?.language || "").toUpperCase();
          if (loc.endsWith("-US") || loc === "EN-US") unit = "F";
        } catch (_) {}
      }
    }

    const cache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
    const cacheQuery = String(cache?.query || "").trim().toLowerCase();
    const locLow = location.toLowerCase();
    const matches = Boolean(cache && (!cacheQuery || cacheQuery === locLow) && isFiniteTemp(cache.tempC));

    if (!matches) {
      return { location, unit, hasData: false, needsRefresh: true, stale: true };
    }

    const age = cache.fetchedAt ? Math.max(0, Date.now() - Number(cache.fetchedAt)) : Infinity;
    const isFresh = age < maxAgeMs;
    const tempText =
      typeof CORE.formatWeatherTemp === "function"
        ? CORE.formatWeatherTemp(cache.tempC, unit)
        : typeof this._wxFormatTemp === "function"
        ? this._wxFormatTemp(cache.tempC, unit)
        : `${Math.round(unit === "F" ? (Number(cache.tempC) * 9) / 5 + 32 : Number(cache.tempC))}°`;

    const descRaw =
      typeof CORE.describeWeatherCode === "function"
        ? CORE.describeWeatherCode(cache.code, cache.isDay)
        : typeof this._wxDescribeCode === "function"
        ? this._wxDescribeCode(cache.code, cache.isDay)
        : { label: "Fair", kind: "partly" };
    const desc =
      descRaw && typeof descRaw === "object"
        ? { label: String(descRaw.label || "Fair"), kind: String(descRaw.kind || "partly") }
        : { label: "Fair", kind: "partly" };

    const resolvedName = String(cache.resolvedName || location).trim();
    const cityShort = resolvedName.split(",")[0].trim() || location;

    return {
      location,
      unit,
      hasData: true,
      needsRefresh: !isFresh,
      stale: !isFresh,
      tempText,
      desc,
      resolvedName,
      cityShort,
      snap: cache,
    };
  }

  _heroMountFallbackWxGlyph(parent, size = 14) {
    const SVG_NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 36 36");
    svg.setAttribute("class", "at-wx-glyph is-partly");
    svg.setAttribute("aria-hidden", "true");
    if (size) {
      svg.setAttribute("width", String(size));
      svg.setAttribute("height", String(size));
    }
    const sun = document.createElementNS(SVG_NS, "circle");
    sun.setAttribute("cx", "14");
    sun.setAttribute("cy", "14");
    sun.setAttribute("r", "5");
    sun.setAttribute("class", "at-wx-s-accent");
    const cloud = document.createElementNS(SVG_NS, "path");
    cloud.setAttribute("d", "M12.5 26.5h13a5 5 0 0 0 .6-9.95A6.5 6.5 0 0 0 13.4 16a4.5 4.5 0 0 0-.9 10.5z");
    cloud.setAttribute("class", "at-wx-s-muted");
    svg.appendChild(sun);
    svg.appendChild(cloud);
    parent.appendChild(svg);
    return svg;
  }

  _renderHeroAmbient(parent, s = {}, opts = {}) {
    const variant = String(opts.variant || "chip");
    const wantClock = Boolean(opts.showClock);
    const wantWeather = Boolean(opts.showWeather);

    const wx = wantWeather ? this._heroReadWeather(s) : null;
    if (wx && wx.location && wx.needsRefresh && !this._wxInFlight && !this._wxError && typeof this._wxRefresh === "function") {
      this._wxRefresh(wx.location, { silent: true });
    }

    const hasClock = wantClock;
    const hasWeatherData = Boolean(wx && wx.hasData);
    const hasWeather = wantWeather;
    if (!hasClock && !hasWeather) {
      return { rendered: false, hasClock: false, hasWeather: false, el: null };
    }

    const ambient = parent.createDiv({
      cls: `at-hero-ambient at-hero-ambient--${variant}`,
      attr: {
        "data-ambient-clock": hasClock ? "1" : "0",
        "data-ambient-weather": hasWeather ? "1" : "0",
      },
    });

    if (hasClock) {
      const clockTitle = "Current time — Open Time & World Clock Studio";
      const clockEl = ambient.createSpan({
        cls: "at-hero-ambient-clock is-clickable",
        attr: {
          title: clockTitle,
          "aria-label": clockTitle,
          role: "button",
          tabindex: "0",
          "data-action": "open-time-studio",
        },
      });
      const openTimeStudio = (ev) => {
        ev?.stopPropagation?.();
        if (typeof this.openTimeStudioModal === "function") {
          this.openTimeStudioModal();
        } else if (typeof AtelierTimeStudioModal === "function") {
          new AtelierTimeStudioModal(this.app, this).open();
        }
      };
      clockEl.addEventListener("click", openTimeStudio);
      clockEl.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openTimeStudio(ev);
        }
      });
      const mainWrap = variant === "split" ? clockEl.createDiv({ cls: "at-hero-clock-row" }) : clockEl;
      const hmEl = mainWrap.createSpan({ cls: "at-hero-clock-hm" });
      const periodEl = mainWrap.createSpan({ cls: "at-hero-clock-period" });

      let zoneTimeEl = null;
      const secondZone = variant === "split" ? String(s.clockSecondZone || "").trim() : "";
      const secondLabel = String(s.clockSecondLabel || "").trim();
      if (secondZone) {
        const probe = this._heroComputeClock(new Date(), s, secondZone);
        if (probe.valid) {
          const zPill = clockEl.createDiv({ cls: "at-hero-clock-zone" });
          const zLbl = secondLabel || secondZone.split("/").pop().replace(/_/g, " ");
          zPill.createSpan({ cls: "at-hero-clock-zone-lbl", text: zLbl });
          zoneTimeEl = zPill.createSpan({ cls: "at-hero-clock-zone-time" });
        }
      }

      const paintClock = () => {
        const nowDate = new Date();
        const parts = this._heroComputeClock(nowDate, s);
        hmEl.setText(parts.hm);
        if (parts.period) {
          periodEl.setText(parts.period);
          periodEl.style.display = "";
        } else {
          periodEl.setText("");
          periodEl.style.display = "none";
        }
        if (zoneTimeEl && secondZone) {
          const zp = this._heroComputeClock(nowDate, s, secondZone);
          if (zp.valid) zoneTimeEl.setText(zp.text);
        }
      };

      paintClock();
      const timerId = window.setInterval(() => {
        if (!clockEl.isConnected) {
          window.clearInterval(timerId);
          return;
        }
        paintClock();
      }, 15000);
      if (typeof this._registerCleanup === "function") {
        this._registerCleanup(() => window.clearInterval(timerId));
      }
    }

    if (hasClock && hasWeather && variant !== "split") {
      ambient.createSpan({ cls: "at-hero-ambient-sep", text: "·", attr: { "aria-hidden": "true" } });
    }

    if (hasWeather) {
      const wxTitle = hasWeatherData
        ? `${wx.resolvedName} · ${wx.tempText} · ${wx.desc.label} — Open Weather Studio`
        : wx?.location
        ? `Loading weather for ${wx.location} — Open Weather Studio`
        : "Set weather city — Open Weather Studio";
      const wxEl = ambient.createSpan({
        cls: `at-hero-ambient-weather is-clickable${hasWeatherData ? "" : " is-setup"}`,
        attr: {
          title: wxTitle,
          "aria-label": wxTitle,
          role: "button",
          tabindex: "0",
          "data-action": "open-weather-studio",
        },
      });
      const openWxStudio = (ev) => {
        ev?.stopPropagation?.();
        const wxLoc = wx?.location || s.weatherLocation || "";
        const wxUnit = wx?.unit || s.weatherUnits || "auto";
        if (typeof this.openWeatherStudioModal === "function") {
          this.openWeatherStudioModal({ location: wxLoc, units: wxUnit });
        } else if (typeof AtelierWeatherStudioModal === "function") {
          new AtelierWeatherStudioModal(this.app, this, { location: wxLoc, units: wxUnit }).open();
        }
      };
      wxEl.addEventListener("click", openWxStudio);
      wxEl.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openWxStudio(ev);
        }
      });
      const glyphSize = variant === "split" ? 24 : variant === "inline" ? 13 : 14;
      const glyphHost = wxEl.createSpan({ cls: "at-hero-wx-glyph", attr: { "aria-hidden": "true" } });
      if (hasWeatherData && typeof this._wxMountGlyph === "function") {
        this._wxMountGlyph(glyphHost, wx.desc.kind, { size: glyphSize });
      } else {
        this._heroMountFallbackWxGlyph(glyphHost, glyphSize);
      }

      if (!hasWeatherData) {
        wxEl.createSpan({ cls: "at-hero-wx-cond", text: wx?.location ? "Loading…" : "Set city" });
      } else if (variant === "split") {
        const readout = wxEl.createSpan({ cls: "at-hero-wx-readout" });
        readout.createSpan({ cls: "at-hero-wx-temp", text: wx.tempText });
        const metaParts = [wx.desc.label, wx.cityShort].filter(Boolean);
        readout.createSpan({ cls: "at-hero-wx-meta", text: metaParts.join(" · ") });
      } else if (variant === "inline") {
        wxEl.createSpan({ cls: "at-hero-wx-temp", text: wx.tempText });
        wxEl.createSpan({ cls: "at-hero-wx-cond", text: wx.desc.label });
      } else {
        wxEl.createSpan({ cls: "at-hero-wx-temp", text: wx.tempText });
      }
    }

    return { rendered: true, hasClock, hasWeather, el: ambient };
  }

  _renderHeroWidget(container, data, widget = {}) {
    const { s, now, hour, todayStr, vp, homeScripts } = this._buildHomeTimeCtx(data);
    const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
    const validLayouts = new Set(["editorial", "split", "minimal", "focus"]);
    const cfgLayout = String(cfg.layout || "").toLowerCase();
    const settingsLayout = String(s.heroLayout || "editorial").toLowerCase();
    const heroLayout = validLayouts.has(cfgLayout)
      ? cfgLayout
      : validLayouts.has(settingsLayout)
      ? settingsLayout
      : "editorial";

    const showWinsPill = cfg.showWinsPill !== false;
    const showQuote = cfg.showQuote !== false;
    const showDock = cfg.showDock !== false;
    const showClock = this._heroResolveTriState(cfg.showClock, Boolean(s.heroShowClock));
    const showWeather = this._heroResolveTriState(cfg.showWeather, Boolean(s.heroShowWeather));
    const coverPrefs = this._resolveHeroCoverPrefs(s, cfg);

    const isPhotoFirstLayout = heroLayout === "editorial" || heroLayout === "split";
    const coverModeRaw = String(s.heroCoverMode || "single").trim().toLowerCase();
    const wxForCover = coverModeRaw === "weather" ? this._heroReadWeather(s) : null;
    if (
      wxForCover &&
      wxForCover.location &&
      wxForCover.needsRefresh &&
      !this._wxInFlight &&
      !this._wxError &&
      typeof this._wxRefresh === "function"
    ) {
      this._wxRefresh(wxForCover.location, { silent: true });
    }
    const wxCoverSnap =
      wxForCover?.snap || (s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null);
    const resolvedCover =
      typeof CORE.resolveAdaptiveHeroCover === "function"
        ? CORE.resolveAdaptiveHeroCover(s, {
            now: typeof now?.toDate === "function" ? now.toDate() : new Date(),
            visitSeq: this._heroVisitSeq || 0,
            lastPath: this._heroPrevVisitPath || "",
            manualOffset: this._heroManualOffset || 0,
            weatherCode: wxCoverSnap && wxCoverSnap.code !== undefined ? wxCoverSnap.code : undefined,
            weatherCondition: wxForCover?.desc?.label || wxCoverSnap?.condition || "",
            favoriteImages: Array.isArray(s.galleryFavorites) ? s.galleryFavorites : [],
          })
        : {
            path: String(s.heroImage || "").trim(),
            mode: "single",
            reasonLabel: "Single cover",
            slotKey: "single",
            poolSize: s.heroImage ? 1 : 0,
            canShuffle: false,
          };
    this._heroCurrentCoverPath = resolvedCover.path || "";
    const customHeroSrc = resolvedCover.path ? this.resolveAsset(resolvedCover.path) : "";
    const defaultHeroSrc = this.resolveAsset("assets/images/hero.jpg") || "";
    const photoEnabled = this._heroResolveTriState(cfg.showPhoto, s.heroShowPhoto !== false);
    const wantPhoto = photoEnabled && (isPhotoFirstLayout || Boolean(customHeroSrc) || cfg.showPhoto === true);

    const greeting = CORE.getTimeOfDayGreeting(hour);
    const quote = QUOTES[now.dayOfYear() % QUOTES.length];
    const completedToday = Array.isArray(data.completedToday) ? data.completedToday : [];
    const openDueToday = (data.openTasks || []).filter((t) => !t.isEmail && t.isOverdueOrToday).length;
    const pastDue = (data.openTasks || []).filter((t) => !t.isEmail && t.isOverdueOrToday && t.due && t.due < todayStr).length;
    const acc = CORE.computeDailyAccomplishment({
      completedToday,
      openDueToday,
      readingMinToday: data.readingStats?.todayMin || 0,
      streakDays: data.readingStats?.streakDays || 0,
      hasDailyNote: Boolean(data.dailyNotes?.has?.(todayStr)),
    });

    const heroBg = wantPhoto
      ? customHeroSrc || (isPhotoFirstLayout || cfg.showPhoto === true ? defaultHeroSrc : "")
      : "";

    const customTitle = String(widget.title || "").trim();
    const titleText = customTitle || (s.greetingName ? `${greeting}, ${s.greetingName}.` : `${greeting}.`);
    const hasIntention = Boolean(s.dailyIntention && s.dailyIntentionDate === todayStr);
    const echoPool = Array.isArray(data.echoQuotes) ? data.echoQuotes : [];
    const dailyEcho = !hasIntention && echoPool.length > 0 ? echoPool[now.dayOfYear() % echoPool.length] : null;

    const rankedContent = CORE.rankAdaptiveContent(homeScripts, {
      pinnedPaths: s.pinnedContentPaths || [],
      canvasNames: (data.canvases || []).map((c) => c.name),
      todayStr,
      nowMs: Date.now(),
      daySeed: now.dayOfYear() + (this.adaptiveSeedOffset || 0),
    });

    const agendaOn = typeof CORE.canvasSpaceEnabled === "function" ? CORE.canvasSpaceEnabled(s, "calendar") : true;
    const contentOn = typeof CORE.canvasSpaceEnabled === "function" ? CORE.canvasSpaceEnabled(s, "studio") : s.showContentTab !== false;
    const showArc = agendaOn && s.showDayArc !== false && cfg.showDayArc !== false;

    const heroCls = ["at-hero", `at-hero--${heroLayout}`];
    const hasCustomHeight = coverPrefs.customHeight > 0;
    const effectiveHeightAttr = hasCustomHeight ? "custom" : coverPrefs.heightMode;
    if (hasCustomHeight) heroCls.push("has-custom-height");
    else if (coverPrefs.heightMode === "compact") heroCls.push("at-hero-compact");
    else if (coverPrefs.heightMode === "editorial") heroCls.push("at-hero-editorial");
    else if (coverPrefs.heightMode === "cinema") heroCls.push("at-hero-cinema");
    if (!heroBg) heroCls.push("no-photo");
    if (showArc) heroCls.push("has-arc");

    const hero = container.createDiv({
      cls: heroCls.join(" "),
      attr: {
        "data-hero-layout": heroLayout,
        "data-hero-pos": coverPrefs.posMode,
        "data-hero-scrim": coverPrefs.scrimMode,
        "data-hero-height": effectiveHeightAttr,
        "data-hero-theme-adapt": coverPrefs.themeAdapt ? "on" : "off",
        "data-hero-cover-mode": resolvedCover.mode || "single",
        "data-hero-cover-slot": resolvedCover.slotKey || "",
        "data-hero-cover-path": resolvedCover.path || "",
        "data-hero-cover-reason": resolvedCover.reasonLabel || "",
      },
    });
    hero.style.setProperty("--at-hero-cover-pos-y", `${coverPrefs.posY}%`);
    if (hasCustomHeight) {
      const hBounds = this._heroHeightBounds(heroLayout);
      const clampedH = Math.max(hBounds.min, Math.min(hBounds.max, coverPrefs.customHeight));
      hero.style.setProperty("--at-hero-custom-h", `${clampedH}px`);
    }
    const heroHostTile = container.closest?.(".at-bento-widget");
    if (heroHostTile) {
      heroHostTile.setAttribute("data-hero-layout", heroLayout);
      heroHostTile.setAttribute("data-hero-height", effectiveHeightAttr);
    }
    if (heroBg) {
      hero.style.backgroundImage = `url("${heroBg}")`;
      this._sampleHeroCoverTone(heroBg, coverPrefs.posY, hero);
    }

    const mountWinsPill = (parent, pillOpts = {}) => {
      if (!showWinsPill) return null;
      const isCompact = Boolean(pillOpts.compact);
      const ringSize = Number(pillOpts.ringSize) || (isCompact ? 20 : 26);
      const strokeWidth = Number(pillOpts.strokeWidth) || (isCompact ? 2.5 : 3);
      const winsPill = parent.createEl("button", {
        cls: `at-hero-wins-pill${acc.allClear ? " is-clear" : ""}${isCompact ? " is-compact" : ""}`,
        attr: { type: "button", title: `${acc.headline} — Open Daily Wrap & Wins` },
      });
      const ringMini = winsPill.createSpan({ cls: "at-hero-wins-ring", attr: { "aria-hidden": "true" } });
      mountSvgMarkup(
        ringMini,
        CORE.buildSvgRing(acc.pct, {
          size: ringSize,
          strokeWidth,
          hideLabel: true,
        })
      );
      const winsLabel = isCompact
        ? acc.allClear
          ? `${acc.doneCount} done`
          : acc.doneCount > 0 && acc.totalPlanned > acc.doneCount
          ? `${acc.doneCount}/${acc.totalPlanned}`
          : acc.doneCount > 0
          ? `${acc.doneCount} done`
          : acc.readingMinToday > 0
          ? `${acc.readingMinToday}m`
          : `${acc.openDueToday} due`
        : acc.allClear
        ? `${acc.doneCount} done · All clear`
        : acc.doneCount > 0 && acc.readingMinToday > 0
        ? `${acc.doneCount} done · ${acc.readingMinToday}m read`
        : acc.doneCount > 0 && acc.totalPlanned > acc.doneCount
        ? `${acc.doneCount}/${acc.totalPlanned} done`
        : acc.doneCount > 0
        ? `${acc.doneCount} done today`
        : acc.readingMinToday > 0
        ? `${acc.readingMinToday}m read`
        : pastDue === openDueToday && pastDue > 0
        ? `${pastDue} overdue`
        : pastDue > 0
        ? `${openDueToday - pastDue} today · ${pastDue} overdue`
        : `${acc.openDueToday} due today`;
      winsPill.createSpan({ cls: "at-hero-wins-txt", text: winsLabel });
      winsPill.addEventListener("click", () => this.openDailyWrapModal());
      return winsPill;
    };

    const mountQuoteAndEcho = (parent, quoteOpts = {}) => {
      if (!showQuote) return;
      parent.createEl("p", {
        cls: "at-hero-quote",
        text: hasIntention ? s.dailyIntention : dailyEcho ? `“${dailyEcho.text}”` : quote,
      });
      if (dailyEcho && !quoteOpts.omitEchoRef) {
        const echoRef = parent.createEl("button", {
          cls: "at-echo-ref",
          attr: { type: "button" },
        });
        setAtButtonContent(echoRef, "arrow-up-right", `— ${dailyEcho.bookTitle}`, { iconPos: "right", size: 11 });
        echoRef.addEventListener("click", () => {
          if (dailyEcho.epubPath) {
            this.plugin.openEpubBook({
              slug: dailyEcho.slug,
              title: dailyEcho.bookTitle,
              local_epub_path: dailyEcho.epubPath,
              vault_note_path: dailyEcho.bookPath,
            });
          } else if (dailyEcho.bookPath) {
            this.openPath(dailyEcho.bookPath, true);
          }
        });
      }
    };

    const mountDock = (parent, dockOpts = {}) => {
      if (!showDock) return null;
      const isCompact = Boolean(dockOpts.compact);
      const dock = parent.createDiv({ cls: "at-hero-dock" });
      const addDockBtn = (label, onClick, primary = false) => {
        const b = dock.createEl("button", { cls: `at-btn${primary ? " primary" : ""}`, text: label, attr: { type: "button" } });
        b.addEventListener("click", onClick);
      };
      addDockBtn("Today's Note", () => this.openPath(`${vp.dailyDir}/${todayStr}.md`, true), true);
      const intentLabel = this.realignOpen
        ? "Close"
        : isCompact
        ? "Intention"
        : hasIntention
        ? "Edit Intention"
        : "Set Intention";
      addDockBtn(intentLabel, () => {
        this.realignOpen = !this.realignOpen;
        this.render({ preserveScroll: true });
      });
      if (heroLayout === "focus") {
        const focusBtn = dock.createEl("button", {
          cls: "at-btn",
          attr: { type: "button", "data-action": "hero-open-timer-studio", title: "Open Focus Timer Studio" },
        });
        setAtButtonContent(focusBtn, "timer", this.plugin.focusRunning ? "Focusing" : "Focus", { size: 12.5, accent: Boolean(this.plugin.focusRunning) });
        focusBtn.addEventListener("click", () => {
          const tasks = Array.isArray(data?.openTasks) ? data.openTasks.filter((t) => t && !t.isEmail) : [];
          if (typeof this.openTimerStudioModal === "function") this.openTimerStudioModal({ tasks });
          else this.plugin.openTimerStudioModal?.({ tasks, view: this });
        });
      }
      if (!showWinsPill) addDockBtn("Daily Wrap", () => this.openDailyWrapModal());
      if (!isCompact) {
        const latestActive = contentOn ? rankedContent[0] || homeScripts.find((c) => c.status !== "published") : null;
        if (latestActive) {
          const resumeTitle = normalizeTitle(latestActive.isUntitled && latestActive.firstHeading ? latestActive.firstHeading : latestActive.name);
          addDockBtn(`Resume: ${resumeTitle.slice(0, 24)}`, () => this.openPath(latestActive.path, true));
        } else if (typeof this._lpRecentNotes === "function") {
          const dailyPrefix = `${vp.dailyDir}/`;
          const lastNote = this._lpRecentNotes(data).find((n) => n && n.path && !n.path.startsWith(dailyPrefix));
          if (lastNote) addDockBtn(`Resume: ${String(lastNote.basename || "").slice(0, 24)}`, () => this.openPath(lastNote.path, true));
        }
      }
      return dock;
    };

    const canManualCycle = Boolean(heroBg && resolvedCover.canShuffle && resolvedCover.poolSize > 1);
    const mountNextCoverBtn = (parent, btnOpts = {}) => {
      if (!canManualCycle || !parent) return null;
      const isCompact = Boolean(btnOpts.compact);
      const nextBtn = parent.createEl("button", {
        cls: `at-hero-next-cover-btn${isCompact ? " is-compact" : ""}`,
        attr: {
          type: "button",
          "data-action": "hero-next-cover",
          title: `Next cover (${resolvedCover.reasonLabel} · ${resolvedCover.poolSize} covers)`,
          "aria-label": "Next cover",
        },
      });
      if (typeof mountAtIcon === "function") {
        mountAtIcon(nextBtn, "rotate-cw", { size: isCompact ? 11.5 : 12.5 });
      } else {
        nextBtn.setText("↻");
      }
      nextBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (typeof this._cycleHeroCoverManual === "function") {
          this._cycleHeroCoverManual();
        }
      });
      return nextBtn;
    };

    if (heroLayout === "split") {
      const splitMain = hero.createDiv({ cls: "at-hero-split-main" });
      const hTop = splitMain.createDiv({ cls: "at-hero-top" });
      hTop.createSpan({ cls: "at-eyebrow", text: now.format("dddd · MMMM D, YYYY").toUpperCase() });
      const hBody = splitMain.createDiv({ cls: "at-hero-body" });
      hBody.createEl("h1", { cls: "at-hero-title", text: titleText });
      mountQuoteAndEcho(hBody);
      mountDock(splitMain);

      const splitSide = hero.createDiv({ cls: "at-hero-split-side" });
      const splitTel = splitSide.createDiv({ cls: "at-hero-split-telemetry" });
      const ambRes = this._renderHeroAmbient(splitTel, s, {
        variant: "split",
        showClock,
        showWeather,
      });
      mountWinsPill(splitTel);
      mountNextCoverBtn(splitTel);
      if (!ambRes.rendered) {
        hero.addClass("no-ambient");
        splitSide.addClass("is-ambient-empty");
      }
      if (!ambRes.rendered && !showArc) {
        hero.addClass("is-compact-side");
      }
      if (showArc) {
        const heroFoot = splitSide.createDiv({ cls: "at-hero-foot" });
        this._renderScaledDayArc(heroFoot, data, todayStr);
      }
    } else if (heroLayout === "minimal") {
      const hTop = hero.createDiv({ cls: "at-hero-top" });
      const mastMeta = hTop.createDiv({ cls: "at-hero-mast-meta" });
      mastMeta.createSpan({ cls: "at-eyebrow", text: now.format("dddd · MMM D").toUpperCase() });
      const ambRes = this._renderHeroAmbient(mastMeta, s, {
        variant: "inline",
        showClock,
        showWeather,
      });
      if (ambRes.rendered && ambRes.el) {
        const leadSep = document.createElement("span");
        leadSep.className = "at-hero-mast-sep";
        leadSep.setAttribute("aria-hidden", "true");
        leadSep.textContent = "·";
        mastMeta.insertBefore(leadSep, ambRes.el);
      }
      const hTopRight = hTop.createDiv({ cls: "at-hero-top-right" });
      mountWinsPill(hTopRight);
      mountNextCoverBtn(hTopRight, { compact: true });

      const hBody = hero.createDiv({ cls: "at-hero-body" });
      hBody.createEl("h1", { cls: "at-hero-title", text: titleText });
      mountQuoteAndEcho(hBody);

      const heroFoot = showDock || showArc ? hero.createDiv({ cls: "at-hero-foot" }) : null;
      if (heroFoot) {
        mountDock(heroFoot);
        if (showArc) this._renderScaledDayArc(heroFoot, data, todayStr);
      }
    } else if (heroLayout === "focus") {
      const fLeft = hero.createDiv({ cls: "at-hero-focus-left" });
      fLeft.createEl("h1", { cls: "at-hero-title", text: titleText });
      fLeft.createSpan({ cls: "at-eyebrow", text: now.format("ddd · MMM D").toUpperCase() });

      const fMid = hero.createDiv({ cls: "at-hero-focus-mid" });
      const ambRes = this._renderHeroAmbient(fMid, s, {
        variant: "compact",
        showClock,
        showWeather,
      });
      mountWinsPill(fMid, { compact: true, ringSize: 20, strokeWidth: 2.5 });
      mountNextCoverBtn(fMid, { compact: true });
      if (!ambRes.rendered && !showWinsPill && !canManualCycle) {
        fMid.style.display = "none";
      }

      const heroFoot = showDock || showArc ? hero.createDiv({ cls: "at-hero-foot" }) : null;
      if (heroFoot) {
        mountDock(heroFoot, { compact: true });
        if (showArc) this._renderScaledDayArc(heroFoot, data, todayStr);
      }
    } else {
      // Signature Editorial layout (default)
      const hTop = hero.createDiv({ cls: "at-hero-top" });
      hTop.createSpan({ cls: "at-eyebrow", text: now.format("dddd · MMMM D, YYYY").toUpperCase() });
      const hTopRight = hTop.createDiv({ cls: "at-hero-top-right" });
      this._renderHeroAmbient(hTopRight, s, {
        variant: "chip",
        showClock,
        showWeather,
      });
      mountWinsPill(hTopRight);
      mountNextCoverBtn(hTopRight);

      // Sync freshness is carried by the brand light in the chrome; the hero stays about today.
      const hBody = hero.createDiv({ cls: "at-hero-body" });
      hBody.createEl("h1", { cls: "at-hero-title", text: titleText });
      mountQuoteAndEcho(hBody);

      const heroFoot = showDock || showArc ? hero.createDiv({ cls: "at-hero-foot" }) : null;
      if (heroFoot) {
        mountDock(heroFoot);
        if (showArc) this._renderScaledDayArc(heroFoot, data, todayStr);
      }
    }

    this._mountHeroResizeHandle(hero, widget, heroLayout);

    if (this.realignOpen) {
      this.renderRealignDrawer(container, data, todayStr);
    }
  }

  _stripDisplayMarkdown(raw) {
    let txt = String(raw || "");
    if (!txt) return "";
    txt = txt
      .replace(/\[([^\]]+)\]\((?:[^()\s]+|\([^)]*\))*\)/g, "$1")
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/\*\*([^*\n]+?)\*\*/g, "$1")
      .replace(/__([^_\n]+?)__/g, "$1")
      .replace(/~~([^~\n]+?)~~/g, "$1")
      .replace(/`([^`\n]+?)`/g, "$1")
      .replace(/(^|[\s([{"'])_([^_\n]+?)_(?=[\s)\]}.,!?;:'"]|$)/g, "$1$2")
      .replace(/(^|[\s([{"'])\*([^*\n]+?)\*(?=[\s)\]}.,!?;:'"]|$)/g, "$1$2")
      .replace(/\s+/g, " ")
      .trim();
    return txt;
  }

  _renderScaledDayArc(parent, data, todayStr) {
    if (!parent) return null;
    if (typeof CORE.buildWorkdayDayArc !== "function") {
      return typeof this.renderDayArc === "function" ? this.renderDayArc(parent, data, todayStr) : null;
    }
    const s = this.plugin?.settings || {};
    const tf = s.timeFormat || "12h";
    const fmtT = (hhmm) => {
      if (!hhmm) return "";
      if (typeof CORE.formatTimeDisplay === "function") return CORE.formatTimeDisplay(hhmm, tf, { compact: true });
      return String(hhmm);
    };
    const fmtRange = (startT, endT) => {
      if (typeof CORE.formatTimeRangeDisplay === "function") return CORE.formatTimeRangeDisplay(startT, endT, tf);
      return endT ? `${startT}–${endT}` : startT;
    };
    const formatSpan = (mins) => {
      const m = Math.max(0, Math.round(mins));
      const h = Math.floor(m / 60);
      const r = m % 60;
      if (h > 0 && r > 0) return `${h}h ${r}m`;
      if (h > 0) return `${h}h`;
      return `${r}m`;
    };
    const describeArcNow = (arc) => {
      if (typeof EXPERIENCE_CORE?.describeNow === "function") return EXPERIENCE_CORE.describeNow(arc);
      if (!arc) return { kind: "open", kicker: "Open day", title: "Plan your day", meta: "" };
      if (arc.current) {
        return {
          kind: "now",
          kicker: "Now",
          title: String(arc.current.title || "Untitled block"),
          meta: `${formatSpan(arc.current.endMin - arc.nowMin)} left`,
          block: arc.current,
        };
      }
      if (arc.next) {
        const gap = arc.next.startMin - arc.nowMin;
        return {
          kind: "next",
          kicker: gap <= 15 ? "Up next" : "Next",
          title: String(arc.next.title || "Untitled block"),
          meta: gap < 1 ? "starting" : `in ${formatSpan(gap)}`,
          block: arc.next,
        };
      }
      if (arc.segments.length > 0) {
        return { kind: "clear", kicker: "Clear", title: "Rest of the day is open", meta: "" };
      }
      return { kind: "open", kicker: "Open day", title: "Plan your day", meta: "" };
    };

    const blocks = [
      ...((data?.tasksByDate || {})[todayStr] || [])
        .filter((t) => t && t.startTime && !t.isEmail)
        .map((t) => {
          let color = "";
          try {
            color = typeof this._getTaskBlockColor === "function" ? this._getTaskBlockColor(t) : "";
          } catch (_) {}
          return { kind: "task", startTime: t.startTime, endTime: t.endTime || "", title: this._stripDisplayMarkdown(t.text), task: t, color };
        }),
      ...((data?.eventsByDate || {})[todayStr] || [])
        .filter((ev) => ev && ev.startTime)
        .map((ev) => ({ kind: "event", startTime: ev.startTime, endTime: ev.endTime || "", title: this._stripDisplayMarkdown(ev.title), event: ev, color: ev.color || "" })),
    ];

    const nowMin = () => {
      const m = window.moment();
      return m.hours() * 60 + m.minutes();
    };
    const openBlock = (seg) => {
      if (typeof this._expOpenArcBlock === "function") {
        this._expOpenArcBlock(seg, todayStr);
        return;
      }
      if (seg?.kind === "task" && seg.task) {
        this.openTaskInspector?.(seg.task);
        return;
      }
      this.selectedDate = todayStr;
      this.activeTab = "calendar";
      this.calMode = "day";
      this.render({ preserveScroll: false });
    };
    const openDay = () => {
      if (typeof this._expOpenDay === "function") {
        this._expOpenDay(todayStr);
        return;
      }
      this.selectedDate = todayStr;
      this.activeTab = "calendar";
      this.calMode = "day";
      this.render({ preserveScroll: false });
    };

    let arc = CORE.buildWorkdayDayArc(blocks, nowMin(), this.plugin?.settings);
    const wrap = parent.createDiv({
      cls: "at-day-arc",
      attr: {
        role: "group",
        "aria-label": "Today's timeline",
        "data-workday-start": String(arc.startHour),
        "data-workday-end": String(arc.endHour),
      },
    });
    const cap = wrap.createDiv({ cls: "at-day-arc-cap" });
    const kicker = cap.createSpan({ cls: "at-day-arc-kicker" });
    const title = cap.createEl("button", { cls: "at-day-arc-title", attr: { type: "button" } });
    const meta = cap.createSpan({ cls: "at-day-arc-meta" });
    const track = wrap.createDiv({ cls: "at-day-arc-track" });
    const past = track.createDiv({ cls: "at-day-arc-past", attr: { "aria-hidden": "true" } });
    const ticksEl = wrap.createDiv({ cls: "at-day-arc-ticks", attr: { "aria-hidden": "true" } });

    const segEls = arc.segments.map((seg) => {
      const range = fmtRange(seg.startTime, seg.endTime);
      const el = track.createEl("button", {
        cls: `at-day-arc-seg${seg.kind === "event" ? " is-event" : ""}`,
        attr: { type: "button", title: `${range} · ${seg.title}`, "aria-label": `${range}, ${seg.title}` },
      });
      if (seg.color && !/^var\(/.test(seg.color)) el.style.setProperty("--seg-color", seg.color);
      el.addEventListener("click", () => openBlock(seg));
      return el;
    });
    const needle = track.createDiv({ cls: "at-day-arc-now", attr: { "aria-hidden": "true" } });

    let laidOut = "";
    const layout = () => {
      const key = `${arc.startMin}-${arc.endMin}`;
      if (key === laidOut) return;
      laidOut = key;
      wrap.setAttribute("data-workday-start", String(arc.startHour));
      wrap.setAttribute("data-workday-end", String(arc.endHour));
      arc.segments.forEach((seg, i) => {
        const el = segEls[i];
        if (!el) return;
        el.style.left = `${seg.leftPct.toFixed(3)}%`;
        el.style.width = `${seg.widthPct.toFixed(3)}%`;
      });
      while (ticksEl.firstChild) ticksEl.removeChild(ticksEl.firstChild);
      const span = Math.max(60, arc.endMin - arc.startMin);
      arc.ticks.forEach((t, i) => {
        const hhmm = typeof arc.minutesToHHMM === "function" ? arc.minutesToHHMM(t) : `${String(Math.floor((t % 1440) / 60)).padStart(2, "0")}:00`;
        const lbl = ticksEl.createSpan({ text: fmtT(hhmm) });
        if (arc.tickMinor[i]) lbl.classList.add("is-minor");
        lbl.style.left = `${(((t - arc.startMin) / span) * 100).toFixed(3)}%`;
      });
    };

    let described = null;
    const paint = () => {
      arc = CORE.buildWorkdayDayArc(blocks, nowMin(), this.plugin?.settings);
      layout();
      arc.segments.forEach((seg, i) => {
        const el = segEls[i];
        if (!el) return;
        el.classList.toggle("is-past", seg.state === "past");
        el.classList.toggle("is-now", seg.state === "now");
        el.classList.toggle("is-next", Boolean(arc.next && arc.next === seg));
      });
      past.style.width = `${arc.nowPct.toFixed(3)}%`;
      needle.style.left = `${arc.nowPct.toFixed(3)}%`;
      described = describeArcNow(arc);
      wrap.setAttribute("data-kind", described.kind);
      kicker.textContent =
        described.kind === "next" && described.block
          ? `${described.kicker} · ${fmtT(described.block.startTime)}`
          : described.kicker;
      title.textContent = described.title;
      const until = described.kind === "now" && described.block?.endTime ? ` · until ${fmtT(described.block.endTime)}` : "";
      meta.textContent = described.meta ? `${described.meta}${until}` : "";
      title.setAttribute(
        "title",
        described.block ? `${fmtRange(described.block.startTime, described.block.endTime)} · ${described.block.title}` : "Open today in Tasks & Calendar"
      );
    };
    title.addEventListener("click", () => {
      if (described?.block) openBlock(described.block);
      else openDay();
    });

    paint();
    const timer = window.setInterval(() => {
      if (!wrap.isConnected) return;
      paint();
    }, 30000);
    this._registerCleanup?.(() => window.clearInterval(timer));
    return wrap;
  }

  _renderContentWidget(container, data, widget = {}) {
    const { s, now, todayStr, homeScripts } = this._buildHomeTimeCtx(data);
    const arch = String(s.workspaceArchetype || "creator").toLowerCase();
    const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
    const channelFilter = String(cfg.channel || "all").trim();
    const statusFilter = String(cfg.status || "all").trim();
    const maxItems = Math.max(2, Math.min(8, Number(cfg.maxItems) || 4));
    const showChannels = cfg.showChannels !== false;

    let pool = homeScripts;
    if (channelFilter && channelFilter !== "all") {
      const chLow = channelFilter.toLowerCase();
      pool = pool.filter((c) => String(c.channel || "").toLowerCase() === chLow);
    }
    if (statusFilter && statusFilter !== "all") {
      const stLow = statusFilter.toLowerCase();
      pool = pool.filter((c) => String(c.status || "").toLowerCase() === stLow);
    }

    const rankedContent = CORE.rankAdaptiveContent(pool, {
      pinnedPaths: s.pinnedContentPaths || [],
      canvasNames: (data.canvases || []).map((c) => c.name),
      todayStr,
      nowMs: Date.now(),
      daySeed: now.dayOfYear() + (this.adaptiveSeedOffset || 0),
    });

    const rowSpan = Math.max(1, Math.min(6, Number(widget.rowSpan) || 2));
    const colSpan = Math.max(3, Math.min(12, Number(widget.colSpan) || 12));
    const adaptiveCap =
      rowSpan <= 2
        ? colSpan <= 5
          ? Math.min(maxItems, 3)
          : colSpan <= 7
          ? Math.min(maxItems, 3)
          : Math.min(maxItems, 4)
        : Math.max(maxItems, rowSpan >= 4 ? Math.min(8, maxItems + 2) : maxItems);

    const host = container.createDiv({
      cls: "at-w-section at-content-widget-host",
      attr: { "data-content-rows": String(rowSpan), "data-content-cols": String(colSpan) },
    });
    const sec1 = host.createDiv({ cls: "at-sec-head" });
    const defaultHeading =
      arch === "writer" || arch === "scholar" ? "Drafts & Writing" : "Content";
    sec1.createEl("h2", { cls: "at-sec-title", text: String(widget.title || "").trim() || defaultHeading });
    const s1Acts = sec1.createDiv({ cls: "at-top-actions" });
    if (rankedContent.length > 0) {
      const shuffleBtn = s1Acts.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", title: "Surface fresh recommendations from your pipeline" },
      });
      setAtButtonContent(shuffleBtn, "sync", "Refresh", { size: 12 });
      shuffleBtn.addEventListener("click", () => {
        this.adaptiveSeedOffset = (this.adaptiveSeedOffset || 0) + 1;
        this.render({ preserveScroll: true });
      });
    }
    const s1Link = s1Acts.createEl("button", { cls: "at-sec-link", text: "Full Pipeline →" });
    s1Link.addEventListener("click", () => {
      if (channelFilter && channelFilter !== "all") this.channelFilter = channelFilter;
      this._lpNavigate("studio");
    });

    const activeContent = rankedContent.slice(0, adaptiveCap);
    if (activeContent.length === 0) {
      const emptyCard = host.createDiv({ cls: "at-panel at-home-empty-card" });
      emptyCard.createSpan({ cls: "at-panel-meta", text: "No scripts or drafts match this filter yet." });
      const newScriptB = emptyCard.createEl("button", { cls: "at-action-btn accent", text: "+ New Script" });
      newScriptB.addEventListener("click", () => this.openQuickCapture({ defaultKind: "script" }));
      return;
    }

    const usedCovers = new Set();
    const strip = host.createDiv({ cls: "at-filmstrip" });
    for (let idx = 0; idx < activeContent.length; idx++) {
      const item = activeContent[idx];
      const isFillFourth = adaptiveCap === 4 && idx === 3;
      const card = strip.createDiv({
        cls: `at-story-card${isFillFourth ? " at-story-card-fill" : ""}`,
      });
      card.addEventListener("click", () => this.openPath(item.path, true));
      const displayTitle = normalizeTitle(item.isUntitled && item.firstHeading ? item.firstHeading : item.name);
      const thumb = card.createDiv({ cls: "at-story-thumb" });
      this.applyCoverToEl(thumb, item.cover, usedCovers, item.coverPosition, {
        surface: "script",
        title: displayTitle,
        category: String(item.channel || item.status || "script").replace(/[_-]/g, " "),
        badge: "",
        aspect: "cinema",
        hideEyebrow: true,
      });
      const stageLabel = item.status.replace(/-/g, " ");
      const isHot = item.isPinned || stageLabel.includes("shoot") || stageLabel.includes("ongoing");
      thumb.createSpan({ cls: `at-stage-pill${isHot ? " accent" : ""}`, text: stageLabel });

      const pinBtn = thumb.createEl("button", {
        cls: `at-pin-thumb-btn${item.isPinned ? " pinned" : ""}`,
        attr: { type: "button", title: item.isPinned ? "Unpin from Home" : "Pin to Home", "aria-label": `Pin ${item.name}` },
      });
      mountAtIcon(pinBtn, item.isPinned ? "star-filled" : "star", { size: 13, filled: item.isPinned });
      pinBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        await this.plugin.togglePinContent(item.path);
        await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
      });

      const body = card.createDiv({ cls: "at-story-body" });
      const metaRow = body.createDiv({ cls: "at-story-meta-row" });
      metaRow.createDiv({ cls: "at-story-channel", text: item.channel.replace(/_/g, " ").toUpperCase() });
      if (item.adaptiveBadge && item.adaptiveBadge.toLowerCase() !== stageLabel.toLowerCase()) {
        metaRow.createSpan({
          cls: `at-adaptive-pill${item.isPinned ? " pinned" : ""}`,
          text: item.adaptiveBadge,
        });
      }
      body.createDiv({
        cls: "at-story-title",
        text: normalizeTitle(item.isUntitled && item.firstHeading ? item.firstHeading : item.name),
      });
    }

    const wantChannels = showChannels && arch !== "writer";
    const foot = host.createDiv({ cls: "at-content-widget-foot" });
    if (wantChannels) {
      const { track: chRow } = createAtelierRail(foot, {
        axis: "x",
        size: "compact",
        shellCls: "at-strip-rail-shell",
        trackCls: "at-channel-strip",
      });
      const configuredChannels = Array.isArray(s.channels) && s.channels.length > 0 ? s.channels : DEFAULT_CHANNELS;
      for (const ch of configuredChannels) {
        const chip = chRow.createDiv({
          cls: `at-channel-chip${channelFilter !== "all" && channelFilter.toLowerCase() === String(ch.id || "").toLowerCase() ? " active" : ""}`,
        });
        const avSrc = ch.avatar ? this.resolveAsset(ch.avatar) : "";
        if (avSrc) {
          chip.createEl("img", { cls: "at-ch-avatar", attr: { src: avSrc, alt: ch.name, width: "16", height: "16", decoding: "async" } });
        } else {
          chip.createSpan({ cls: "at-dot" });
        }
        chip.createSpan({ text: ch.name });
        chip.addEventListener("click", () => {
          this.channelFilter = ch.id || "all";
          this._lpNavigate("studio", {
            beforeRender: () => {
              this.contentMode = "grid";
              this.scriptLimit = 18;
            },
          });
        });
      }
    }
    const readyCount = rankedContent.filter((c) => c.status === "ready-to-shoot" || c.status === "ongoing").length;
    const countLabel =
      readyCount > 0
        ? `${rankedContent.length} scripts · ${readyCount} active`
        : `${rankedContent.length} ${rankedContent.length === 1 ? "script" : "scripts"}`;
    foot.createSpan({ cls: "at-content-foot-count", text: countLabel });
  }

  _renderTasksWidget(container, data, widget = {}) {
    const { s, todayStr, tf } = this._buildHomeTimeCtx(data);
    const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
    const scope = String(cfg.scope || "today").toLowerCase();
    const listName = String(cfg.listName || "").trim();
    const tagFilter = String(cfg.tagFilter || "").trim().replace(/^#/, "").toLowerCase();
    const showInlineAdd = cfg.showInlineAdd !== false;
    const showScheduleStrip = cfg.showScheduleStrip !== false;
    const widgetId = String(widget.id || "home-tasks");
    if (!this._expandedTaskWidgets) this._expandedTaskWidgets = new Set();
    const isExpanded = widget.id ? this._expandedTaskWidgets.has(widgetId) : Boolean(this.showAllOverviewTasks);

    const allOpen = Array.isArray(data.openTasks) ? data.openTasks : [];
    const completedToday = Array.isArray(data.completedToday) ? data.completedToday : [];

    let filteredTasks;
    if (scope === "all") {
      filteredTasks = allOpen.filter((t) => !t.isEmail);
    } else if (scope === "overdue") {
      filteredTasks = allOpen.filter((t) => !t.isEmail && t.due && t.due < todayStr);
    } else if (scope === "high") {
      filteredTasks = allOpen.filter((t) => !t.isEmail && (t.priority === "high" || t.priority === "urgent"));
    } else if (scope === "list" && listName) {
      const targetLow = listName.toLowerCase();
      filteredTasks = allOpen.filter(
        (t) =>
          !t.isEmail &&
          (String(t.listName || "").toLowerCase() === targetLow || String(t.source || "").toLowerCase() === targetLow)
      );
    } else {
      filteredTasks = CORE.filterOverviewTasks(allOpen);
    }

    if (tagFilter) {
      filteredTasks = filteredTasks.filter((t) =>
        (Array.isArray(t.tags) ? t.tags : []).some((tg) => String(tg || "").replace(/^#/, "").toLowerCase() === tagFilter)
      );
    }

    const scopeDefaultTitle =
      scope === "overdue"
        ? "Overdue Tasks"
        : scope === "high"
        ? "High Priority"
        : scope === "all"
        ? "All Open Tasks"
        : scope === "list" && listName
        ? listName
        : "Tasks";
    const panelTitle = String(widget.title || "").trim() || scopeDefaultTitle;

    let leftPanel;
    if (container.classList?.contains("at-widget-body")) {
      container.classList.add("at-spread", "single");
      leftPanel = container.createDiv({ cls: "at-panel at-tasks-panel" });
    } else {
      const spread = container.createDiv({ cls: "at-spread single", attr: { style: "height:100%;" } });
      leftPanel = spread.createDiv({ cls: "at-panel at-tasks-panel" });
    }
    const leftTop = leftPanel.createDiv({ cls: "at-panel-top" });
    const lHead = leftTop.createDiv({ cls: "at-panel-head" });
    lHead.createEl("h3", { cls: "at-panel-title", text: panelTitle });

    const dueCount = filteredTasks.filter((t) => t.isOverdueOrToday).length;
    const overdueHome = allOpen.filter((t) => !t.isEmail && t.due && t.due < todayStr);
    const homeCap = CORE.computeDailyCapacity(data.tasksByDate[todayStr] || [], data.eventsByDate[todayStr] || [], 480);
    const lHeadRight = lHead.createDiv({ cls: "at-panel-head-right" });
    if (overdueHome.length > 0 && (scope === "today" || scope === "overdue")) {
      const rollBtn = lHeadRight.createEl("button", {
        cls: "at-rollover-btn",
        text: `Roll Over (${overdueHome.length}) → Today`,
        attr: { title: `Move ${overdueHome.length} overdue tasks to ${todayStr}` },
      });
      rollBtn.addEventListener("click", () => this.rolloverOverdueTasks(overdueHome, todayStr));
    }
    const metaParts = [];
    if (tagFilter) metaParts.push(`#${tagFilter}`);
    metaParts.push(`${dueCount} due · ${filteredTasks.length} open`);
    lHeadRight.createSpan({ cls: "at-panel-meta", text: metaParts.join(" · ") });

    const hasCapBar = scope === "today" && homeCap.blockedMin > 0;
    if (hasCapBar) {
      this.renderCapacityHairline(leftTop, homeCap);
    }

    let hasSchedStrip = false;
    if (showScheduleStrip && scope === "today") {
      const timedToday = [
        ...(data.tasksByDate[todayStr] || [])
          .filter((t) => t.startTime)
          .map((t) => ({ kind: "task", startTime: t.startTime, endTime: t.endTime || "", title: this._stripDisplayMarkdown(t.text), task: t })),
        ...(data.eventsByDate[todayStr] || [])
          .filter((ev) => ev.startTime)
          .map((ev) => ({ kind: "event", startTime: ev.startTime, endTime: ev.endTime || "", title: this._stripDisplayMarkdown(ev.title), event: ev })),
      ].sort((a, b) => a.startTime.localeCompare(b.startTime));

      if (timedToday.length > 0) {
        hasSchedStrip = true;
        const schedStrip = leftTop.createDiv({ cls: "at-home-sched-strip" });
        for (const blk of timedToday.slice(0, 3)) {
          const prettyRange = CORE.formatTimeRangeDisplay(blk.startTime, blk.endTime || "", tf);
          const prettyStart = CORE.formatTimeDisplay(blk.startTime, tf, { compact: true });
          const pill = schedStrip.createEl("button", {
            cls: `at-home-sched-pill${blk.kind === "event" ? " is-event" : ""}`,
            attr: { type: "button", title: `${prettyRange} · ${blk.title}` },
          });
          pill.createSpan({ cls: "at-home-sched-time", text: prettyStart });
          pill.createSpan({ cls: "at-home-sched-title", text: blk.title });
          pill.addEventListener("click", () => {
            if (blk.kind === "task" && blk.task) {
              this.openTaskInspector(blk.task);
            } else {
              this.selectedDate = todayStr;
              this._lpNavigate("calendar", {
                beforeRender: () => {
                this.calMode = "day";
                },
              });
            }
          });
        }
        if (timedToday.length > 3) {
          const moreSched = schedStrip.createEl("button", {
            cls: "at-home-sched-more",
            text: `+${timedToday.length - 3} more`,
            attr: { type: "button" },
          });
          moreSched.addEventListener("click", () => {
            this.selectedDate = todayStr;
            this._lpNavigate("calendar", {
              beforeRender: () => {
              this.calMode = "day";
              },
            });
          });
        }
      }
    }

    const hostTile = container.closest?.(".at-bento-widget") || null;
    const rowSpan = Math.max(
      1,
      Math.min(6, Number(widget?.rowSpan) || Number(hostTile?.getAttribute?.("data-row-span")) || 2)
    );
    const hasWinsDrawer = completedToday.length > 0 && scope === "today" && !tagFilter;
    // Smart auto-calculated initial visible count cleanly fitting rowSpan (1r..4r+) with full breathable rows
    const cardEstH = rowSpan * 152 + Math.max(0, rowSpan - 1) * 18;
    const chromeEstH =
      26 + // panel padding
      26 + // header
      (hasCapBar ? 22 : 0) +
      (hasSchedStrip ? 34 : 0) +
      (hasWinsDrawer ? 28 : 0) +
      (showInlineAdd ? 44 : 0) +
      26; // footer
    const availListH = Math.max(76, cardEstH - chromeEstH);
    const autoFitCount = Math.max(2, Math.floor(availListH / 38));
    const userLimit = Number(cfg.maxItems) > 0 ? Number(cfg.maxItems) : Number(s.maxOverviewTasks) || 0;
    const baseLimit = userLimit > 0 ? Math.max(2, Math.min(userLimit, autoFitCount)) : autoFitCount;
    let expandedNow = isExpanded;
    const syncExpandedClasses = () => {
      leftPanel.classList.toggle("is-tasks-expanded", expandedNow);
      if (hostTile) hostTile.classList.toggle("is-tasks-expanded", expandedNow);
    };
    syncExpandedClasses();

    const ul = leftTop.createEl("ul", { cls: "at-focus-list" });
    const syncScrollCue = () => {
      if (!ul.isConnected) return;
      const canScroll = ul.scrollHeight > ul.clientHeight + 3;
      const hasMoreBelow = canScroll && ul.scrollTop + ul.clientHeight < ul.scrollHeight - 4;
      const hasMoreAbove = canScroll && ul.scrollTop > 4;
      ul.classList.toggle("is-scrollable", canScroll);
      ul.classList.toggle("has-more-below", hasMoreBelow);
      ul.classList.toggle("has-more-above", hasMoreAbove);
    };
    ul.addEventListener("scroll", syncScrollCue, { passive: true });
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(syncScrollCue);
      ro.observe(ul);
      this._registerCleanup?.(() => {
        try {
          ro.disconnect();
        } catch (_) {}
      });
    }
    const justAddedHome = filteredTasks.filter((t) => this._justAddedTexts.has(String(t.text || "").toLowerCase()));
    const restHome = filteredTasks.filter((t) => !this._justAddedTexts.has(String(t.text || "").toLowerCase()));
    const orderedHome = [...justAddedHome, ...restHome];

    const renderTaskRows = (revealFromIndex = -1) => {
      ul.empty();
      const cap = expandedNow ? orderedHome.length : baseLimit;
      const shown = orderedHome.slice(0, cap);

      if (shown.length === 0) {
        ul.style.display = "none";
        if (!leftTop.querySelector(".at-allclear-row")) {
          const clearRow = leftTop.createDiv({ cls: "at-allclear-row" });
          const clearTxt = clearRow.createSpan({
            cls: "at-allclear-txt",
            attr: { style: "display:inline-flex;align-items:center;gap:6px;" },
          });
          if (completedToday.length > 0 && scope === "today" && !tagFilter) {
            mountAtIcon(clearTxt, "check", { size: 12.5, accent: true });
            clearTxt.createSpan({ text: `All clear for today · ${completedToday.length} completed` });
          } else {
            clearTxt.setText("Clean slate — no matching tasks.");
          }
          if (completedToday.length > 0 && scope === "today" && !tagFilter) {
            const wrapLink = clearRow.createEl("button", { cls: "at-sec-link", text: "Daily Wrap →" });
            wrapLink.addEventListener("click", () => this.openDailyWrapModal());
          }
        }
        return shown;
      }

      ul.style.display = "";
      let firstRevealedEl = null;
      shown.forEach((t, idx) => {
        const isFocusedRow = Boolean(this.plugin.focusRunning && this.plugin.focusLabel && t.text === this.plugin.focusLabel);
        const subKey = CORE.getTaskStableKey(t);
        const subs = Array.isArray(t.subtasks) ? t.subtasks : [];
        const isSubOpen = this._expandedSubtasks.has(subKey) || this._addingSubtaskKey === subKey;
        const justRevealed = revealFromIndex >= 0 && idx >= revealFromIndex;
        const li = ul.createEl("li", {
          cls: `at-focus-item${isFocusedRow ? " is-focusing" : ""}${justRevealed ? " is-just-revealed" : ""}`,
          attr: { "data-task-title": t.text },
        });
        if (justRevealed && !firstRevealedEl) firstRevealedEl = li;
        this.bindTaskDrag(li, t);
        li.addEventListener("dragover", (e) => {
          const dragged = this._draggedTask;
          const subDrag = this._draggedSubtask;
          if (!dragged && !subDrag?.sub) return;
          if (dragged && (dragged === t || (dragged.path === t.path && dragged.line === t.line))) return;
          if (subDrag?.parentTask === t) return;
          e.preventDefault();
          li.addClass("is-subtask-drop");
        });
        li.addEventListener("dragleave", (e) => {
          if (!li.contains(e.relatedTarget)) li.removeClass("is-subtask-drop");
        });
        li.addEventListener("drop", async (e) => {
          e.preventDefault();
          li.removeClass("is-subtask-drop");
          const subDrag = this._draggedSubtask;
          const dragged = this._draggedTask;
          this._draggedSubtask = null;
          this._draggedTask = null;
          if (subDrag?.sub) await this.reparentSubtask(subDrag.sub, t);
          else if (dragged && dragged !== t) await this.nestTaskUnderParent(dragged, t);
        });
        const left = li.createDiv({ cls: "at-focus-left" });
        const chk = left.createEl("button", {
          cls: `at-check-btn${t.isOverdueOrToday || t.priority === "high" ? " urgent" : ""}`,
          attr: { title: t.isPlanify ? "Complete task (pushes back to Planify/Nextcloud)" : "Complete task" },
        });
        chk.addEventListener("click", (e) => {
          e.stopPropagation();
          this.toggleTask(t, li);
        });
        const txt = left.createSpan({ cls: "at-focus-text", text: t.text });
        txt.addEventListener("click", () => this.openTaskInspector(t));
        if (subs.length > 0) {
          const doneSubs = subs.filter((x) => x.done).length;
          const subPill = left.createEl("button", {
            cls: `at-subtask-pill${doneSubs === subs.length ? " is-done" : ""}`,
            attr: { type: "button", title: "Toggle subtasks" },
          });
          setAtButtonContent(subPill, isSubOpen ? "chevron-down" : "chevron-right", `${doneSubs}/${subs.length}`, { size: 11 });
          subPill.addEventListener("click", (e) => {
            e.stopPropagation();
            if (this._expandedSubtasks.has(subKey)) this._expandedSubtasks.delete(subKey);
            else this._expandedSubtasks.add(subKey);
            this.render({ preserveScroll: true });
          });
        }
        if (isFocusedRow) {
          left.createSpan({ cls: "at-focus-live-chip", text: "● Focusing" });
        }
        if (t.recurrence) {
          const recBadge = left.createSpan({ cls: "at-rec-badge", attr: { title: `Repeats ${t.recurrence.label}` } });
          mountAtIcon(recBadge, "repeat", { size: 11 });
          recBadge.createSpan({ text: t.recurrence.label });
        }
        const playB = li.createEl("button", {
          cls: "at-focus-play",
          attr: { type: "button", title: "Start Focus Timer & slot onto Today's Calendar" },
        });
        setAtButtonContent(playB, "timer", `${s.focusMinutes || 25}m`, { size: 12.5, accent: true });
        playB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.plugin.startFocusOnTask(t.text, t, this);
        });
        li.createSpan({ cls: "at-focus-tag", text: t.source });

        if (isSubOpen && subs.length > 0) {
          const subUl = ul.createEl("ul", { cls: "at-subtask-list" });
          for (const sub of subs) {
            const sLi = subUl.createEl("li", { cls: `at-subtask-item${sub.done ? " is-done" : ""}` });
            this.bindSubtaskDrag(sLi, sub, t);
            const sChk = sLi.createEl("button", {
              cls: `at-check-btn at-sub-chk${sub.done ? " checked" : ""}`,
              attr: { type: "button", "aria-label": sub.done ? "Mark subtask incomplete" : "Complete subtask" },
            });
            if (sub.done) mountAtIcon(sChk, "check", { size: 10, strokeWidth: 2 });
            sChk.addEventListener("click", (e) => {
              e.stopPropagation();
              this.toggleSubtask(sub);
            });
            sLi.createSpan({ cls: "at-subtask-txt", text: sub.text });
            const promB = sLi.createEl("button", {
              cls: "at-sub-prom-btn",
              attr: { type: "button", title: "Promote to top-level task", "aria-label": "Promote to top-level task" },
            });
            mountAtIcon(promB, "arrow-up-left", { size: 11.5 });
            promB.addEventListener("click", (e) => {
              e.stopPropagation();
              this.promoteSubtask(sub);
            });
          }
        }
      });

      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => {
          if (!ul.isConnected) return;
          if (firstRevealedEl && firstRevealedEl.isConnected && ul.scrollHeight > ul.clientHeight + 3) {
            const bottomOfRevealed = firstRevealedEl.offsetTop + firstRevealedEl.offsetHeight;
            if (bottomOfRevealed > ul.clientHeight) {
              const targetTop = Math.max(0, firstRevealedEl.offsetTop - 24);
              try {
                ul.scrollTo({ top: targetTop, behavior: "smooth" });
              } catch (_) {
                ul.scrollTop = targetTop;
              }
            }
          }
          syncScrollCue();
        });
      } else {
        syncScrollCue();
      }
      return shown;
    };

    const initialShown = renderTaskRows(-1);

    if (completedToday.length > 0 && scope === "today" && !tagFilter) {
      const winsDrawer = leftTop.createEl("details", { cls: "at-wins-drawer" });
      const winsSum = winsDrawer.createEl("summary", { cls: "at-wins-summary" });
      const sumDot = winsSum.createSpan({ cls: "at-wins-sum-dot" });
      mountAtIcon(sumDot, "check", { size: 10.5, strokeWidth: 2 });
      winsSum.createSpan({ text: `Done today · ${completedToday.length}` });
      const winsUl = winsDrawer.createDiv({ cls: "at-wins-list" });
      winsUl.hidden = true;
      winsDrawer.addEventListener("toggle", () => {
        winsUl.hidden = !winsDrawer.open;
      });
      for (const w of completedToday.slice(0, 8)) {
        const wRow = winsUl.createDiv({ cls: "at-wins-item" });
        const wChk = wRow.createSpan({ cls: "at-wins-item-chk" });
        mountAtIcon(wChk, "check", { size: 11, strokeWidth: 1.8 });
        wRow.createSpan({ cls: "at-wins-item-txt", text: w.text });
        if (w.source) wRow.createSpan({ cls: "at-wins-item-src", text: w.source });
        if (w.path) wRow.addEventListener("click", () => this.openPath(w.path, true));
      }
    }

    if (showInlineAdd) {
      const homeAdd = leftPanel.createDiv({ cls: "at-inline-add" });
      const placeholder =
        scope === "list" && listName
          ? `Add task to ${listName}...`
          : tagFilter
          ? `Add #${tagFilter} task...`
          : "Add task for today...";
      const homeTaskInp = homeAdd.createEl("input", {
        cls: "at-inline-input",
        type: "text",
        placeholder,
      });
      const homeAddBtn = homeAdd.createEl("button", { cls: "at-action-btn accent", text: "+ Add" });
      const commitHomeTask = async () => {
        let val = homeTaskInp.value.trim();
        if (!val) return;
        homeTaskInp.value = "";
        if (tagFilter && !new RegExp(`#${tagFilter}\\b`, "i").test(val)) {
          val = `${val} #${tagFilter}`;
        }
        const targetNativePath = scope === "list" && listName ? data.nativeListPaths?.[listName] : "";
        if (targetNativePath) {
          const nf = this.app.vault.getAbstractFileByPath(targetNativePath);
          if (nf) {
            const parsed =
              typeof CORE.parseQuickAddTask === "function"
                ? CORE.parseQuickAddTask(val, todayStr)
                : CORE.parseQuickTaskInput(val, todayStr);
            const cleanText = parsed.text || val;
            const priTag = parsed.priority ? ` [priority::${parsed.priority}]` : "";
            const dueTag = parsed.due ? ` [due::${parsed.due}]` : "";
            const timeTag = parsed.startTime
              ? parsed.endTime
                ? ` [time::${parsed.startTime}-${parsed.endTime}]`
                : ` [time::${parsed.startTime}]`
              : "";
            const hashTags = Array.isArray(parsed.tags) && parsed.tags.length > 0 ? ` ${parsed.tags.map((tg) => `#${tg}`).join(" ")}` : "";
            const newLine = `- [ ] ${cleanText}${priTag}${dueTag}${timeTag}${hashTags} [created::${todayStr}]`;
            this.plugin.recordSelfWrite(targetNativePath);
            this._dirtyPaths.add(targetNativePath);
            this._justAddedTexts.add(cleanText.toLowerCase());
            await this.app.vault.process(nf, (raw) => {
              const sep = raw.endsWith("\n") || !raw ? "" : "\n";
              return `${raw}${sep}${newLine}\n`;
            });
            new Notice(`Added to ${listName}`);
            await this.plugin.dispatchMutation({ paths: [targetNativePath], originView: this });
            return;
          }
        }
        this.addQuickTaskForDate(todayStr, val);
      };
      homeAddBtn.addEventListener("click", commitHomeTask);
      homeTaskInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") commitHomeTask();
      });
    }

    const lFoot = leftPanel.createDiv({ cls: "at-focus-footer" });
    if (orderedHome.length > baseLimit) {
      const hiddenCount = Math.max(1, orderedHome.length - Math.min(orderedHome.length, baseLimit));
      const moreBtn = lFoot.createEl("button", {
        cls: "at-sec-link at-tasks-more-btn",
        text: expandedNow ? "Show less ↑" : `${hiddenCount} more ↓`,
        attr: {
          type: "button",
          "data-action": "tasks-show-more",
          "aria-expanded": expandedNow ? "true" : "false",
        },
      });
      moreBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        expandedNow = !expandedNow;
        if (widget.id) {
          if (expandedNow) this._expandedTaskWidgets.add(widgetId);
          else this._expandedTaskWidgets.delete(widgetId);
        } else {
          this.showAllOverviewTasks = expandedNow;
        }
        syncExpandedClasses();
        renderTaskRows(expandedNow ? baseLimit : -1);
        moreBtn.setText(expandedNow ? "Show less ↑" : `${hiddenCount} more ↓`);
        moreBtn.setAttribute("aria-expanded", expandedNow ? "true" : "false");
        if (!expandedNow) {
          ul.scrollTop = 0;
        }
        this.plugin.playSound?.("click");
      });
    } else {
      lFoot.createSpan({ text: "" });
    }
    const agendaOn = typeof CORE.canvasSpaceEnabled === "function" ? CORE.canvasSpaceEnabled(s, "calendar") : true;
    if (agendaOn) {
      const calJump = lFoot.createEl("button", { cls: "at-sec-link", text: "Agenda →" });
      calJump.addEventListener("click", () => {
        this._lpNavigate("calendar", {
          beforeRender: () => {
            if (scope === "list" && listName) {
              this.calMode = "tasks";
              this.taskListFilter = `list:${listName}`;
            }
          },
        });
      });
    }
  }

  _getHomeJotComposerCollapsed(widget = {}) {
    if (this._homeJotDraft && String(this._homeJotDraft).trim()) return false;
    if (typeof this._homeJotComposerCollapsed === "boolean") return this._homeJotComposerCollapsed;
    try {
      const saved = window.localStorage?.getItem("atelier-home-jot-collapsed");
      if (saved === "1") {
        this._homeJotComposerCollapsed = true;
        return true;
      }
      if (saved === "0") {
        this._homeJotComposerCollapsed = false;
        return false;
      }
    } catch (_) {}
    if (widget?.config?.composerCollapsed === true) {
      this._homeJotComposerCollapsed = true;
      return true;
    }
    this._homeJotComposerCollapsed = false;
    return false;
  }

  _setHomeJotComposerCollapsed(nextCollapsed) {
    const val = Boolean(nextCollapsed);
    this._homeJotComposerCollapsed = val;
    try {
      window.localStorage?.setItem("atelier-home-jot-collapsed", val ? "1" : "0");
    } catch (_) {}
    return val;
  }

  _renderQuickJotWidget(container, data, widget = {}) {
    const { s, now, todayStr, weekStr, weekNum, vp } = this._buildHomeTimeCtx(data);
    const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
    const validLogStyles = new Set(["rail", "quiet", "notebook", "classic"]);
    const rawStyle = String(cfg.style || "rail").trim().toLowerCase();
    const logStyle = validLogStyles.has(rawStyle) ? rawStyle : "rail";
    const rawHomeStyle = String(s.dailyLogHomeStyle || "classic").trim().toLowerCase();
    const homeDailyStyle = rawHomeStyle === "editorial" ? "editorial" : "classic";
    const showRhythm = cfg.showRhythm !== false;
    const showComposer = cfg.showComposer !== false;
    const recentCount = Math.max(0, Math.min(10, cfg.showRecentCount !== undefined ? Number(cfg.showRecentCount) : 4));

    const panelCls = `at-panel at-desk-panel at-log-style-${logStyle} at-daily-log-${homeDailyStyle}${showRhythm ? " has-rhythm" : ""}`;
    let deskPanel;
    if (container.classList?.contains("at-widget-body")) {
      deskPanel = container.createDiv({
        cls: panelCls,
        attr: { "data-log-style": logStyle, "data-daily-log-style": homeDailyStyle },
      });
    } else {
      const spread = container.createDiv({ cls: "at-spread single", attr: { style: "height:100%;" } });
      deskPanel = spread.createDiv({
        cls: panelCls,
        attr: { "data-log-style": logStyle, "data-daily-log-style": homeDailyStyle },
      });
    }
    const jotHostTile = container.closest?.(".at-bento-widget");
    if (jotHostTile) {
      jotHostTile.setAttribute("data-daily-log-style", homeDailyStyle);
    }
    const deskTop = deskPanel.createDiv({ cls: "at-panel-top" });
    const stHead = deskTop.createDiv({ cls: "at-panel-head at-log-head" });
    const logTitleGroup = stHead.createDiv({ cls: "at-log-title-group" });
    const logIcon = logTitleGroup.createSpan({ cls: "at-log-title-icon", attr: { "aria-hidden": "true" } });
    mountAtIcon(logIcon, "memo", { size: 13.5 });
    logTitleGroup.createEl("h3", { cls: "at-panel-title", text: String(widget.title || "").trim() || "Daily Log" });

    if (showRhythm) {
      let litCount = 0;
      const rLogHome = data.readingState?.readingLog || {};
      const loggedToday = data.dailyNotes.has(todayStr);
      const streakStrip = deskTop.createDiv({ cls: "at-streak-strip" });
      for (let offset = 13; offset >= 0; offset--) {
        const d = now.clone().subtract(offset, "days");
        const ds = d.format("YYYY-MM-DD");
        const lit = data.dailyNotes.has(ds);
        if (lit) litCount++;
        const rMins = Math.round(Number(rLogHome[ds] || 0));
        const tipParts = [ds, lit ? "Daily Note logged" : "Click to create Daily Note"];
        if (rMins > 0) tipParts.push(`${rMins}m read`);
        const cell = streakStrip.createDiv({
          cls: `at-streak-cell${lit ? " lit" : ""}${ds === todayStr ? " today" : ""}`,
          text: d.format("D"),
          attr: { title: tipParts.join(" · ") },
        });
        cell.addEventListener("click", () => this.openPath(`${vp.dailyDir}/${ds}.md`, true));
      }
      let curDailyStreak = 0;
      for (let off = loggedToday ? 0 : 1; off < 60; off++) {
        const ds = now.clone().subtract(off, "days").format("YYYY-MM-DD");
        if (data.dailyNotes.has(ds)) curDailyStreak++;
        else break;
      }
      stHead.createSpan({
        cls: `at-panel-meta at-log-rhythm-meta${loggedToday ? " is-logged-today" : ""}`,
        text: curDailyStreak >= 2 ? `${curDailyStreak}D STREAK · ${litCount}/14` : `${litCount}/14 LOGGED`,
      });

      const pBlock = deskTop.createDiv({ cls: "at-period-row" });
      const qtr = `Q${now.quarter()}`;
      const periodLinks =
        vp.mode === "para"
          ? [
              [`${vp.dailyDir}/${todayStr}.md`, "Today"],
              [`0-planning/2-weekly/${weekStr}.md`, `Week ${weekNum}`],
              [`0-planning/3-monthly/${now.format("YYYY-MM")}.md`, now.format("MMMM")],
              [`0-planning/4-quarterly/${now.format("YYYY")}-${qtr}.md`, `${now.format("YYYY")} ${qtr}`],
              [`0-planning/5-yearly/${now.format("YYYY")}.md`, now.format("YYYY")],
            ]
          : [
              [`${vp.dailyDir}/${todayStr}.md`, "Today"],
              [`${vp.dailyDir}/${weekStr}.md`, `Week ${weekNum}`],
              [`${vp.dailyDir}/${now.format("YYYY-MM")}.md`, now.format("MMMM")],
            ];
      for (let pi = 0; pi < periodLinks.length; pi++) {
        const [pp, lbl] = periodLinks[pi];
        const pb = pBlock.createEl("button", {
          cls: `at-pillar-pill${pi === 0 ? " is-today-chip" : ""}`,
          text: lbl,
          attr: { type: "button" },
        });
        pb.addEventListener("click", () => this.openPath(pp, true));
      }
    }

    const memosOn = typeof CORE.canvasSpaceEnabled === "function" ? CORE.canvasSpaceEnabled(s, "memos") : s.showMemosTab !== false;
    let stHeadActs = null;
    if (!showRhythm) {
      stHeadActs = stHead.createDiv({ cls: "at-home-jot-head-acts" });
      if (s.showMemosTab !== false) {
        const openLink = stHeadActs.createEl("button", { cls: "at-sec-link", text: "Jots →", attr: { type: "button" } });
        openLink.addEventListener("click", () => {
          this._lpNavigate("memos");
        });
      }
    }

    if (!memosOn) {
      if (!showRhythm) {
        deskTop.createSpan({ cls: "at-panel-meta", text: "Jots space is off." });
      }
      return;
    }

    let isComposerCollapsed = showComposer ? this._getHomeJotComposerCollapsed(widget) : false;
    const jotSec = deskTop.createDiv({
      cls: `at-home-jot-section${isComposerCollapsed ? " is-composer-collapsed" : ""}`,
      attr: { "data-composer-collapsed": isComposerCollapsed ? "1" : "0" },
    });

    let toggleBtn = null;
    let jotBar = null;
    let jotInp = null;
    let expandPill = null;

    const paintComposerCollapseState = ({ focusInput = false } = {}) => {
      jotSec.classList.toggle("is-composer-collapsed", isComposerCollapsed);
      jotSec.setAttribute("data-composer-collapsed", isComposerCollapsed ? "1" : "0");
      if (jotBar) jotBar.hidden = isComposerCollapsed;
      if (expandPill) expandPill.hidden = !isComposerCollapsed;
      if (toggleBtn) {
        toggleBtn.classList.toggle("is-collapsed", isComposerCollapsed);
        toggleBtn.setAttribute("aria-expanded", String(!isComposerCollapsed));
        toggleBtn.setAttribute(
          "title",
          isComposerCollapsed ? "Show Quick Jot input" : "Collapse Quick Jot input"
        );
        toggleBtn.setAttribute(
          "aria-label",
          isComposerCollapsed ? "Show Quick Jot input" : "Collapse Quick Jot input"
        );
        toggleBtn.empty();
        if (isComposerCollapsed) {
          mountAtIcon(toggleBtn, "plus", { size: 11 });
          toggleBtn.createSpan({ text: "Jot" });
        } else {
          mountAtIcon(toggleBtn, "chevron-up", { size: 12 });
        }
      }
      if (!isComposerCollapsed && focusInput && jotInp) {
        window.requestAnimationFrame(() => jotInp?.focus?.());
      }
    };

    const mountToggleBtn = (hostEl) => {
      if (!showComposer || !hostEl) return null;
      const btn = hostEl.createEl("button", {
        cls: `at-home-jot-collapse-btn${isComposerCollapsed ? " is-collapsed" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-home-jot-composer",
          "aria-expanded": String(!isComposerCollapsed),
        },
      });
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        isComposerCollapsed = this._setHomeJotComposerCollapsed(!isComposerCollapsed);
        this.plugin?.playSound?.("click");
        paintComposerCollapseState({ focusInput: !isComposerCollapsed });
      });
      return btn;
    };

    if (showRhythm) {
      const jotHead = jotSec.createDiv({ cls: "at-panel-head at-desk-subhead at-home-jot-head" });
      jotHead.createSpan({ cls: "at-panel-meta", text: "QUICK JOT" });
      const jotHeadActs = jotHead.createDiv({ cls: "at-home-jot-head-acts" });
      toggleBtn = mountToggleBtn(jotHeadActs);
      if (s.showMemosTab !== false) {
        const openMemosLink = jotHeadActs.createEl("button", {
          cls: "at-sec-link at-home-jot-open-memos",
          text: "Jots →",
          attr: { type: "button", "data-action": "open-memos-from-home" },
        });
        openMemosLink.addEventListener("click", () => {
          this._lpNavigate("memos");
        });
      }
    } else if (stHeadActs) {
      toggleBtn = mountToggleBtn(stHeadActs);
      if (toggleBtn && stHeadActs.firstChild && toggleBtn !== stHeadActs.firstChild) {
        stHeadActs.insertBefore(toggleBtn, stHeadActs.firstChild);
      }
    }

    if (showComposer) {
      jotBar = jotSec.createDiv({ cls: "at-home-jot-bar" });
      jotInp = jotBar.createEl("input", {
        cls: "at-inline-input at-home-jot-inp",
        type: "text",
        placeholder: "Jot a thought, #tag, or - [ ]…",
        attr: { "aria-label": "Quick jot to Jots" },
      });
      if (this._homeJotDraft) jotInp.value = this._homeJotDraft;
      jotInp.addEventListener("input", () => {
        this._homeJotDraft = jotInp.value;
        try {
          if (jotInp.value) window.localStorage?.setItem("atelier-home-jot-draft", jotInp.value);
          else window.localStorage?.removeItem("atelier-home-jot-draft");
        } catch (_) {}
      });

      const pinToggleBtn = jotBar.createEl("button", {
        cls: `at-home-jot-pin-toggle${this._homeJotPinned ? " is-active" : ""}`,
        attr: {
          type: "button",
          "aria-pressed": this._homeJotPinned ? "true" : "false",
          "aria-label": "Pin jot to top",
          title: "Pin jot to top",
          "data-action": "toggle-home-jot-pin",
        },
      });
      mountAtIcon(pinToggleBtn, "pin", { size: 12 });
      pinToggleBtn.addEventListener("click", () => {
        this._homeJotPinned = !this._homeJotPinned;
        pinToggleBtn.classList.toggle("is-active", this._homeJotPinned);
        pinToggleBtn.setAttribute("aria-pressed", this._homeJotPinned ? "true" : "false");
        jotInp.focus();
      });

      const jotBtn = jotBar.createEl("button", {
        cls: "at-mini-btn active at-home-jot-btn",
        text: "Jot",
        attr: { type: "button", "data-action": "submit-home-jot" },
      });
      const commitHomeJot = async () => {
        const val = jotInp.value.trim();
        if (!val) {
          jotInp.focus();
          return;
        }
        const shouldPin = Boolean(this._homeJotPinned);
        jotInp.value = "";
        this._homeJotDraft = "";
        this._homeJotPinned = false;
        pinToggleBtn.classList.remove("is-active");
        pinToggleBtn.setAttribute("aria-pressed", "false");
        try {
          window.localStorage?.removeItem("atelier-home-jot-draft");
        } catch (_) {}
        if (typeof this.createNativeMemo === "function") {
          await this.createNativeMemo(val, { pinned: shouldPin });
        } else {
          await this.addQuickMemo(val);
        }
      };
      jotBtn.addEventListener("click", commitHomeJot);
      jotInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitHomeJot();
        } else if (e.key === "Escape" && !jotInp.value.trim()) {
          e.preventDefault();
          isComposerCollapsed = this._setHomeJotComposerCollapsed(true);
          paintComposerCollapseState();
          toggleBtn?.focus?.();
        }
      });
    }

    const recentHomeMemos = (
      typeof CORE.filterNativeMemos === "function"
        ? CORE.filterNativeMemos(data.nativeMemos || [], { view: "all" })
        : (data.nativeMemos || []).filter((m) => m && !m.archived)
    ).slice(0, recentCount);

    if (showComposer && recentHomeMemos.length === 0) {
      expandPill = jotSec.createEl("button", {
        cls: "at-home-jot-expand-pill",
        attr: {
          type: "button",
          "data-action": "expand-home-jot-composer",
          title: "Open Quick Jot input",
        },
      });
      mountAtIcon(expandPill, "plus", { size: 11.5 });
      expandPill.createSpan({ text: "Quick jot…" });
      expandPill.addEventListener("click", () => {
        isComposerCollapsed = this._setHomeJotComposerCollapsed(false);
        this.plugin?.playSound?.("click");
        paintComposerCollapseState({ focusInput: true });
      });
    }
    if (showComposer) {
      paintComposerCollapseState();
    }

    if (recentHomeMemos.length > 0) {
      const jotFeed = jotSec.createDiv({ cls: "at-home-jot-feed" });
      for (const m of recentHomeMemos) {
        const item = jotFeed.createDiv({
          cls: `at-home-jot-item${m.pinned ? " is-pinned" : ""}`,
          attr: { "data-memo-id": m.id },
        });
        const metaRow = item.createDiv({ cls: "at-home-jot-meta" });
        const metaLeft = metaRow.createDiv({ cls: "at-home-jot-meta-left" });
        const tsLbl =
          typeof this._formatMemoTimestamp === "function"
            ? this._formatMemoTimestamp(m.timestamp)
            : m.timestamp || "";
        const tsBtn = metaLeft.createEl("button", {
          cls: "at-home-jot-ts",
          text: tsLbl,
          attr: { type: "button", title: `Open ${m.date} in Jots` },
        });
        tsBtn.addEventListener("click", () => {
          this._lpNavigate("memos", {
            beforeRender: () => {
            this.memoDate = m.date || "";
            this.memoFilter = "all";
            },
          });
        });
        const tagBox = metaLeft.createDiv({ cls: "at-home-jot-tags" });
        for (const tg of (m.tags || []).slice(0, 3)) {
          const tb = tagBox.createEl("button", {
            cls: "at-memo-tag at-home-jot-tag",
            text: `#${tg}`,
            attr: { type: "button", "data-memo-tag": tg, title: `Filter Jots by #${tg}` },
          });
          tb.addEventListener("click", () => {
            this._lpNavigate("memos", {
              beforeRender: () => {
              this.memoTag = tg;
              this.memoFilter = "all";
              },
            });
          });
        }
        const metaRight = metaRow.createDiv({ cls: "at-home-jot-meta-right" });
        const itemPinBtn = metaRight.createEl("button", {
          cls: `at-home-jot-item-pin${m.pinned ? " is-pinned" : ""}`,
          attr: {
            type: "button",
            "aria-label": m.pinned ? "Unpin jot" : "Pin jot",
            title: m.pinned ? "Unpin jot" : "Pin jot",
            "data-action": "toggle-home-memo-pin",
          },
        });
        mountAtIcon(itemPinBtn, "pin", { size: 10.5 });
        itemPinBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (typeof this.updateNativeMemo === "function") {
            this.updateNativeMemo(m, { pinned: !m.pinned }, { undoLabel: m.pinned ? "Unpinned jot" : "Pinned jot" });
          }
        });

        const lines = String(m.body || "")
          .replace(/\r\n/g, "\n")
          .split("\n")
          .filter((l) => l.trim() && !/^(?:!\[\[[^\]]+\]\]\s*)+$/.test(l.trim()));
        const bodyWrap = item.createDiv({ cls: "at-home-jot-body" });
        let cbIdx = 0;
        let renderedLines = 0;
        for (const ln of lines) {
          const cbM = ln.match(/^\s*[-*]\s*\[([ xX])\]\s+(.+)$/);
          if (cbM) {
            const curCb = cbIdx++;
            if (renderedLines >= 3) continue;
            renderedLines += 1;
            const done = cbM[1].toLowerCase() === "x";
            const cbRow = bodyWrap.createDiv({ cls: `at-memo-check-row at-home-jot-check${done ? " is-done" : ""}` });
            const cbBtn = cbRow.createEl("button", {
              cls: `at-memo-check-box${done ? " is-checked" : ""}`,
              attr: {
                type: "button",
                role: "checkbox",
                "aria-checked": done ? "true" : "false",
                "aria-label": done ? "Mark checklist item incomplete" : "Complete checklist item",
                "data-memo-checkbox-index": String(curCb),
              },
            });
            if (done) mountAtIcon(cbBtn, "check", { size: 10.5 });
            cbBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              if (typeof this.toggleNativeMemoCheckbox === "function") {
                this.toggleNativeMemoCheckbox(m, curCb);
              }
            });
            cbRow.createSpan({ cls: "at-memo-check-text", text: cbM[2].trim() });
          } else if (renderedLines < 2) {
            renderedLines += 1;
            const cleanLine = ln.replace(/!\[\[[^\]]+\]\]/g, "").trim();
            if (cleanLine) {
              bodyWrap.createDiv({ cls: "at-home-jot-line", text: cleanLine });
            }
          }
        }
      }
    }
  }

  _renderProjectsWidget(container, data, widget = {}) {
    const { s, tf, df, vp } = this._buildHomeTimeCtx(data);
    const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
    const filterMode = String(cfg.filter || "active").toLowerCase();
    const maxItems = Math.max(2, Math.min(12, Number(cfg.maxItems) || 6));

    const host = container.createDiv({ cls: "at-w-section" });
    const secProj = host.createDiv({ cls: "at-sec-head" });
    secProj.createEl("h2", { cls: "at-sec-title", text: String(widget.title || "").trim() || "Active Projects" });
    const projActs = secProj.createDiv({ cls: "at-top-actions" });
    projActs.createSpan({ cls: "at-sec-sub", text: `${data.ongoingProjects.length} IN MOTION` });
    const tmplStudioBtn = projActs.createEl("button", {
      cls: "at-mini-btn ghost",
      text: "Templates",
      attr: { title: "Preview & launch native Atelier note templates" },
    });
    tmplStudioBtn.addEventListener("click", () => this.openTemplateStudio("project"));
    const newProjBtn = projActs.createEl("button", { cls: "at-mini-btn ghost", text: "+ Project" });
    newProjBtn.addEventListener("click", () => this.openProjectModal());
    const allProjJump = projActs.createEl("button", { cls: "at-sec-link", text: "All Projects →" });
    allProjJump.addEventListener("click", () => {
      this._lpNavigate("calendar", {
        beforeRender: () => {
        this.calMode = "tasks";
        this.taskListFilter = "projects";
        },
      });
    });

    const savedProjOrder = Array.isArray(s.projectOrder) ? s.projectOrder : [];
    const orderIdx = new Map(savedProjOrder.map((p, i) => [p, i]));
    let projPool = (data.ongoingProjects || []).slice();
    if (filterMode === "active") {
      const incomplete = projPool.filter((p) => !(p.total > 0 && p.done >= p.total));
      if (incomplete.length > 0 && projPool.length > maxItems) {
        // Keep completed visible too if user only has a few projects
        projPool = projPool;
      }
    }
    const homeProjects = projPool
      .sort((a, b) => {
        const ia = orderIdx.has(a.path) ? orderIdx.get(a.path) : 9999;
        const ib = orderIdx.has(b.path) ? orderIdx.get(b.path) : 9999;
        if (ia !== ib) return ia - ib;
        const compA = a.total > 0 && a.done >= a.total ? 1 : 0;
        const compB = b.total > 0 && b.done >= b.total ? 1 : 0;
        if (compA !== compB) return compA - compB;
        const oa = (a.total || 0) - (a.done || 0);
        const ob = (b.total || 0) - (b.done || 0);
        if ((ob > 0 ? 1 : 0) !== (oa > 0 ? 1 : 0)) return (ob > 0 ? 1 : 0) - (oa > 0 ? 1 : 0);
        return (b.mtime || 0) - (a.mtime || 0);
      })
      .slice(0, maxItems);

    if (homeProjects.length === 0) {
      const emptyProj = host.createDiv({ cls: "at-panel at-home-empty-card" });
      const projArt = emptyProj.createDiv({ cls: "at-motion-graphic" });
      mountSvgMarkup(projArt, CORE.buildMotionGraphicSvg("projects"));
      emptyProj.createSpan({
        cls: "at-panel-meta",
        text: `No active projects yet — any Markdown note in ${vp.projectsDir}/ with status: ongoing appears here.`,
      });
      const startProjB = emptyProj.createEl("button", { cls: "at-action-btn accent", text: "+ Create First Project" });
      startProjB.addEventListener("click", () => this.openProjectModal());
    } else {
      const projGrid = host.createDiv({ cls: "at-home-projects-grid" });
      for (const pr of homeProjects) {
        const col = CORE.projectColor(pr.name);
        const pct = pr.total > 0 ? Math.round((pr.done / pr.total) * 100) : 0;
        const isComplete = pr.total > 0 && pr.done >= pr.total;
        const openInProj = data.openTasks.filter((t) => t.path === pr.path);
        const nextTask = openInProj[0] || null;

        const card = projGrid.createDiv({
          cls: `at-home-proj-card${isComplete ? " is-complete" : ""}`,
          attr: { draggable: "true", "data-proj-path": pr.path, title: "Click to open tasks · Drag to reorder projects" },
        });
        card.style.setProperty("--proj-color", col);
        if (isComplete) card.style.opacity = "0.86";
        card.addEventListener("dragstart", (e) => {
          this._draggedProjPath = pr.path;
          card.addClass("is-dragging");
          e.dataTransfer?.setData("text/plain", pr.path);
        });
        card.addEventListener("dragover", (e) => {
          if (!this._draggedProjPath || this._draggedProjPath === pr.path) return;
          e.preventDefault();
          card.addClass("is-proj-drop");
        });
        card.addEventListener("dragleave", (e) => {
          if (!card.contains(e.relatedTarget)) card.removeClass("is-proj-drop");
        });
        card.addEventListener("drop", async (e) => {
          e.preventDefault();
          card.removeClass("is-proj-drop");
          const dragged = this._draggedProjPath;
          this._draggedProjPath = "";
          if (!dragged || dragged === pr.path) return;
          const prevOrder = savedProjOrder.slice();
          const visibleOrder = homeProjects.map((x) => x.path);
          const rest = savedProjOrder.filter((p) => !visibleOrder.includes(p));
          const nextOrder = visibleOrder.concat(rest);
          const fromI = nextOrder.indexOf(dragged);
          const toI = nextOrder.indexOf(pr.path);
          if (fromI < 0 || toI < 0) return;
          nextOrder.splice(fromI, 1);
          nextOrder.splice(toI, 0, dragged);
          s.projectOrder = nextOrder;
          await this.plugin.saveSettings();
          this.showUndoToast("Project order saved", async () => {
            s.projectOrder = prevOrder;
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          });
          this.render({ preserveScroll: true });
        });
        card.addEventListener("dragend", () => {
          card.removeClass("is-dragging");
          this._draggedProjPath = "";
          document.querySelectorAll(".is-proj-drop").forEach((el) => el.classList.remove("is-proj-drop"));
        });
        card.addEventListener("click", () => {
          this._lpNavigate("calendar", {
            beforeRender: () => {
            this.calMode = "tasks";
            this.taskListFilter = `proj:${pr.path}`;
            },
          });
        });

        const openInlineAdd = () => {
          this._addingProjTaskPath = this._addingProjTaskPath === pr.path ? "" : pr.path;
          this.render({ preserveScroll: true });
          if (this._addingProjTaskPath === pr.path) {
            setTimeout(() => {
              const inp = this.contentEl.querySelector(`.at-proj-inline-inp[data-proj-path="${CSS.escape(pr.path)}"]`);
              inp?.focus();
            }, 30);
          }
        };

        const pTop = card.createDiv({ cls: "at-home-proj-top" });
        this.makePieRing(pTop, pr.done, pr.total, col, 24);
        const pTopRight = pTop.createDiv({ cls: "at-top-actions", attr: { style: "gap:5px;" } });
        const pStat = pTopRight.createSpan({ cls: "at-home-proj-stat" });
        if (isComplete) {
          pStat.style.display = "inline-flex";
          pStat.style.alignItems = "center";
          pStat.style.gap = "4px";
          mountAtIcon(pStat, "check", { size: 11, strokeWidth: 2 });
          pStat.createSpan({ text: `${pr.done}/${pr.total} · Complete` });
        } else {
          pStat.setText(pr.total > 0 ? `${pr.done}/${pr.total} · ${pct}%` : "Active");
        }
        if (pr.total > 0 && pr.done > 0) pStat.addClass("has-progress");
        const pAddB = pTopRight.createEl("button", {
          cls: "at-proj-add-btn",
          text: "+ Task",
          attr: { type: "button", title: `Quick-add a task to ${pr.name}` },
        });
        pAddB.addEventListener("click", (e) => {
          e.stopPropagation();
          openInlineAdd();
        });
        const pEditB = pTopRight.createEl("button", {
          cls: "at-proj-edit-btn",
          attr: { type: "button", title: "Edit or archive project", "aria-label": `Edit ${pr.name}` },
        });
        mountAtIcon(pEditB, "edit", { size: 12.5 });
        pEditB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openProjectModal(pr);
        });

        card.createDiv({ cls: "at-home-proj-title", text: pr.name });

        if (pr.goal) {
          card.createDiv({ cls: "at-home-proj-goal", text: `→ ${pr.goal}` });
        }

        if (this._addingProjTaskPath === pr.path) {
          const addWrap = card.createDiv({ cls: "at-proj-inline-add" });
          addWrap.addEventListener("click", (e) => e.stopPropagation());
          const pInp = addWrap.createEl("input", {
            cls: "at-inline-input at-proj-inline-inp",
            type: "text",
            placeholder: `Add task to ${pr.name} (dates, 2pm, !high)…`,
            attr: { "data-proj-path": pr.path },
          });
          const commitProjTask = async () => {
            const v = pInp.value.trim();
            if (!v) return;
            const pf = this.app.vault.getAbstractFileByPath(pr.path);
            if (!pf) return;
            const today = window.moment().format("YYYY-MM-DD");
            const parsed = CORE.parseQuickTaskInput(v, today);
            const cleanText = parsed.text || v;
            const priTag = parsed.priority ? ` [priority::${parsed.priority}]` : "";
            const dueTag = parsed.due ? ` [due::${parsed.due}]` : "";
            const timeTag = parsed.startTime
              ? parsed.endTime
                ? ` [time::${parsed.startTime}-${parsed.endTime}]`
                : ` [time::${parsed.startTime}]`
              : "";
            const repTag = parsed.repeat ? ` [repeat::${parsed.repeat}]` : "";
            const newLine = `- [ ] ${cleanText}${priTag}${dueTag}${timeTag}${repTag} [created::${today}]`;
            this.plugin.recordSelfWrite(pr.path);
            this._dirtyPaths.add(pr.path);
            this._justAddedTexts.add(cleanText.toLowerCase());
            await this.app.vault.process(pf, (content) => {
              const lines = content.split("\n");
              const tIdx = lines.findIndex((l) => /^##\s+(?:Tasks|Next Actions|Action Plan|Milestones)/i.test(l.trim()));
              if (tIdx >= 0) {
                let ins = tIdx + 1;
                while (ins < lines.length && !/^##\s+/.test(lines[ins])) ins++;
                while (ins > tIdx + 1 && !lines[ins - 1].trim()) ins--;
                lines.splice(ins, 0, newLine);
                return lines.join("\n").replace(/\n*$/, "\n");
              }
              const sep = content.endsWith("\n") || !content ? "" : "\n";
              return `${content}${sep}${newLine}\n`;
            });
            this._addingProjTaskPath = "";
            await this.plugin.dispatchMutation({ paths: [pr.path], originView: this });
            const metaBits = [
              parsed.due ? CORE.formatDateDisplay(parsed.due, df, today) : "",
              parsed.startTime ? CORE.formatTimeRangeDisplay(parsed.startTime, parsed.endTime || "", tf) : "",
            ].filter(Boolean);
            new Notice(`Added to ${pr.name}${metaBits.length ? ` (${metaBits.join(" · ")})` : ""}`);
          };
          pInp.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commitProjTask();
            } else if (e.key === "Escape") {
              this._addingProjTaskPath = "";
              this.render({ preserveScroll: true });
            }
          });
        } else if (nextTask) {
          const nextRow = card.createDiv({ cls: "at-home-proj-next" });
          const nChk = nextRow.createEl("button", {
            cls: "at-check-btn at-proj-next-chk",
            attr: { title: "Complete next action" },
          });
          nChk.addEventListener("click", (e) => {
            e.stopPropagation();
            this.toggleTask(nextTask, nextRow);
          });
          nextRow.createSpan({ cls: "at-home-proj-next-k", text: "NEXT" });
          nextRow.createSpan({ cls: "at-home-proj-next-v", text: nextTask.text });
          nextRow.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openTaskInspector(nextTask);
          });
        } else if (isComplete) {
          const doneRow = card.createDiv({ cls: "at-home-proj-done-badge" });
          mountAtIcon(doneRow, "check", { size: 12, strokeWidth: 1.9 });
          doneRow.createSpan({
            text: pr.total === 1 ? "1 task finished" : `All ${pr.total} tasks finished`,
          });
        } else {
          const cueRow = card.createDiv({
            cls: "at-home-proj-next is-empty-cue",
            attr: { role: "button", tabindex: "0", title: `Add next action to ${pr.name}` },
          });
          mountAtIcon(cueRow, "plus", { size: 11.5, accent: true });
          cueRow.createSpan({ cls: "at-home-proj-next-v", text: "Add next action" });
          cueRow.addEventListener("click", (e) => {
            e.stopPropagation();
            openInlineAdd();
          });
          cueRow.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              openInlineAdd();
            }
          });
        }

        const pFoot = card.createDiv({ cls: "at-home-proj-foot" });
        if (pr.total > 0) {
          const tr = pFoot.createDiv({ cls: "at-thread" });
          const fl = tr.createDiv({ cls: "at-thread-fill" });
          fl.style.width = `${pct}%`;
          fl.style.background = col;
        } else {
          pFoot.createSpan({ cls: "at-home-proj-open-cue", text: "Open project →" });
        }
      }
    }

    if (data.goals.length > 0) {
      const nsBar = host.createDiv({ cls: "at-northstar-bar" });
      nsBar.createSpan({ cls: "at-northstar-label", text: "NORTH STAR" });
      const nsList = nsBar.createDiv({ cls: "at-northstar-list" });
      for (const g of data.goals.slice(0, 4)) {
        const chipWrap = nsList.createDiv({ cls: "at-northstar-chip-wrap" });
        const chip = chipWrap.createEl("button", { cls: "at-northstar-chip", text: g.name, attr: { type: "button" } });
        chip.addEventListener("click", () => this.openPath(g.path, true));
        const editG = chipWrap.createEl("button", {
          cls: "at-northstar-edit",
          attr: {
            type: "button",
            title: `Edit goal: ${g.name}`,
            "aria-label": `Edit ${g.name}`,
          },
        });
        mountAtIcon(editG, "edit", { size: 12 });
        editG.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openGoalModal(g);
        });
      }
      const addGoalChip = nsList.createEl("button", {
        cls: "at-northstar-chip at-northstar-add",
        text: "+ Goal",
        attr: { type: "button", title: "Create a native North Star Goal note" },
      });
      addGoalChip.addEventListener("click", () => this.openGoalModal());
    }
  }

  _renderBooksWidget(container, data, widget = {}) {
    const { s, now } = this._buildHomeTimeCtx(data);
    const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
    const mode = String(cfg.mode || "reading").toLowerCase();
    const colSpan = Math.max(3, Math.min(12, Number(widget.colSpan) || 7));
    const rowSpan = Math.max(1, Math.min(6, Number(widget.rowSpan) || 2));
    const hostTile = container.closest?.(".at-bento-widget");
    const gridEl = hostTile?.closest?.(".at-bento-grid");
    const liveW =
      (container.clientWidth || 0) ||
      (hostTile?.clientWidth || 0) ||
      (gridEl?.clientWidth ? Math.round((gridEl.clientWidth * colSpan) / 12) : 0);
    const lockedMax = Boolean(cfg.maxItemsLocked);
    const cap =
      typeof CORE.computeReadingWidgetCapacity === "function"
        ? CORE.computeReadingWidgetCapacity({
            colSpan,
            rowSpan,
            containerWidth: liveW,
            userMaxItems: Number(cfg.maxItems) || 0,
            lockedMax,
          })
        : { cols: Math.max(2, Math.round(colSpan * 0.85)), rows: rowSpan >= 3 ? 2 : 1, count: Math.max(4, Math.min(18, Math.round(colSpan * 0.85) * (rowSpan >= 3 ? 2 : 1))), gridMode: rowSpan >= 3 };
    const maxItems = cap.count;
    const showHighlightsLink = cfg.showHighlightsLink !== false;

    const bkPanel = container.createDiv({
      cls: `at-panel at-books-panel${cap.gridMode ? " is-grid-mode" : ""}`,
      attr: {
        style: "justify-content:flex-start;gap:14px;",
        "data-books-cols": String(cap.cols),
        "data-books-rows": String(cap.rows),
        "data-books-cap": String(maxItems),
      },
    });
    bkPanel.style.setProperty("--at-books-cols", String(cap.cols));
    const bkHead = bkPanel.createDiv({ cls: "at-panel-head" });
    bkHead.createSpan({ cls: "at-panel-meta", text: String(widget.title || "").trim().toUpperCase() || "READING" });

    const bkHeadRight = bkHead.createDiv({ cls: "at-top-actions", attr: { style: "gap:10px;" } });
    if (data.readingStats?.weekMin > 0) {
      const log = data.readingState?.readingLog || {};
      const barVals = [];
      const barLbls = [];
      for (let off = 6; off >= 0; off--) {
        const dd = now.clone().subtract(off, "days");
        const ds = dd.format("YYYY-MM-DD");
        const mins = Math.max(0, Math.round(Number(log[ds] || 0)));
        barVals.push(mins);
        barLbls.push(`${dd.format("ddd MMM D")}: ${mins}m`);
      }
      const streakWrap = bkHeadRight.createDiv({
        cls: "at-reading-mini-wrap",
        attr: { title: `${data.readingStats.weekMin}m this week` },
      });
      mountSvgMarkup(streakWrap, CORE.buildSvgMiniBars(barVals, { width: 52, height: 14, maxVal: 60, labels: barLbls }));
      streakWrap.createSpan({ cls: "at-panel-meta", text: `${data.readingStats.weekMin}m / 7d` });
    }
    if (showHighlightsLink && Array.isArray(data.allHighlights) && data.allHighlights.length > 0) {
      const hlLink = bkHeadRight.createEl("button", { cls: "at-sec-link", text: "Highlights", attr: { type: "button" } });
      hlLink.addEventListener("click", () => {
        this._lpNavigate("library", {
          beforeRender: () => {
          this.libFilter = "highlights";
          },
        });
      });
    }
    const bkLink = bkHeadRight.createEl("button", { cls: "at-sec-link", text: "All Books →", attr: { type: "button" } });
    bkLink.addEventListener("click", () => {
      this._lpNavigate("library");
    });

    const bkStrip = cap.gridMode
      ? bkPanel.createDiv({ cls: "at-books-strip is-grid-mode" })
      : createAtelierRail(bkPanel, {
          axis: "x",
          size: "rail",
          shellCls: "at-books-rail-shell",
          trackCls: "at-books-strip",
        }).track;
    const pinnedBooks = new Set(Array.isArray(s.pinnedBookSlugs) ? s.pinnedBookSlugs : []);
    const catalogBooks = Array.isArray(data.booksCatalog?.books) ? data.booksCatalog.books : [];

    let activeShelfCandidates;
    if (mode === "pinned") {
      activeShelfCandidates = catalogBooks.filter((b) => pinnedBooks.has(b.slug));
    } else if (mode === "recent") {
      activeShelfCandidates = catalogBooks.filter((b) => this._parseBookOpenedMs(b) > 0 || b.progress > 0);
    } else {
      activeShelfCandidates = catalogBooks.filter(
        (b) =>
          pinnedBooks.has(b.slug) ||
          b.status === "reading" ||
          b.progress > 0 ||
          this._parseBookOpenedMs(b) > 0 ||
          (b.cover_path && b.downloaded)
      );
    }
    const liveShelf = this._sortContinueReading(activeShelfCandidates).slice(0, maxItems);
    const liveSet = new Set(liveShelf);
    const fallbackLive =
      liveShelf.length >= maxItems || mode === "pinned"
        ? liveShelf
        : [
            ...liveShelf,
            ...catalogBooks.filter((b) => b.cover_path && !liveSet.has(b)).slice(0, maxItems - liveShelf.length),
          ];
    if (fallbackLive.length < maxItems && mode !== "pinned") {
      const seenFallback = new Set(fallbackLive);
      const moreBooks = catalogBooks.filter((b) => !seenFallback.has(b)).slice(0, maxItems - fallbackLive.length);
      fallbackLive.push(...moreBooks);
    }

    if (fallbackLive.length > 0) {
      for (const kb of fallbackLive) {
        const src = kb.cover_path ? this.resolveAsset(kb.cover_path) : "";
        const shelfColor =
          typeof CORE.projectColor === "function"
            ? CORE.projectColor(kb.category || kb.shelf || kb.title || "")
            : "";
        const lastRead = this._formatBookLastRead(kb);
        const pct = Math.max(0, Math.min(100, Math.round(Number(kb.progress) || 0)));
        const tipParts = [
          kb.title,
          kb.author || "",
          pct > 0 ? `${pct}%` : "",
          lastRead.tooltip ? `Last read ${lastRead.tooltip}` : "",
        ].filter(Boolean);
        const frame = bkStrip.createDiv({
          cls: "at-book-frame",
          attr: { "data-book-slug": kb.slug || "", title: tipParts.join(" · ") },
        });
        const openKb = () => this.plugin.openEpubBook(kb);
        this.createBookCoverEl(frame, src, kb.title, String(kb.format || "").toUpperCase(), openKb, {
          framed: true,
          author: kb.author || "",
          shelfColor,
          progress: pct,
          status: kb.status || "",
        });
        const meta = frame.createDiv({ cls: "at-home-book-meta" });
        meta.addEventListener("click", openKb);
        meta.createSpan({ cls: "at-home-book-title", text: kb.title || "Untitled" });
        const cueBits = [];
        if (kb.status === "finished" || pct >= 100) cueBits.push("Done");
        else if (pct > 0) cueBits.push(`${pct}%`);
        if (lastRead.label) cueBits.push(lastRead.label);
        const cueText = cueBits.join(" · ") || (kb.author ? String(kb.author).split(",")[0].trim() : "");
        if (cueText) {
          meta.createSpan({
            cls: `at-home-book-cue${lastRead.label ? " has-last-read" : ""}`,
            text: cueText,
            attr: lastRead.tooltip ? { title: `Last read ${lastRead.tooltip}` } : {},
          });
        }
      }
    } else if (mode === "pinned") {
      bkStrip.createSpan({ cls: "at-panel-meta", text: "Pin books in Books to feature them on this shelf." });
    } else {
      let addedStatic = 0;
      for (const [imgName, title] of SHELF_BOOKS) {
        const src = this.resolveAsset(`assets/images/${imgName}`);
        if (!src) continue;
        addedStatic++;
        const frame = bkStrip.createDiv({ cls: "at-book-frame", attr: { title } });
        const goLib = () => {
          this._lpNavigate("library");
        };
        this.createBookCoverEl(frame, src, title, "", goLib, { framed: true });
        const meta = frame.createDiv({ cls: "at-home-book-meta" });
        meta.addEventListener("click", goLib);
        meta.createSpan({ cls: "at-home-book-title", text: title });
      }
      if (addedStatic === 0) {
        bkStrip.createSpan({ cls: "at-panel-meta", text: "Drop EPUBs or add books in Library to build your shelf." });
      }
    }

    if (Array.isArray(data.echoQuotes) && data.echoQuotes.length > 0) {
      const q = data.echoQuotes[now.dayOfYear() % data.echoQuotes.length];
      const whisper = bkPanel.createDiv({ cls: "at-echo-whisper" });
      const snippet = q.text.length > 110 ? `${q.text.slice(0, 107)}…` : q.text;
      whisper.createSpan({ cls: "at-echo-whisper-q", text: `“${snippet}”` });
      whisper.createSpan({ cls: "at-echo-whisper-src", text: q.bookTitle });
      whisper.addEventListener("click", () => {
        if (q.epubPath) {
          this.plugin.openEpubBook({ slug: q.slug, title: q.bookTitle, local_epub_path: q.epubPath, vault_note_path: q.bookPath });
        } else if (q.bookPath) {
          this.openPath(q.bookPath, true);
        } else {
          this._lpNavigate("library", {
            beforeRender: () => {
            this.libFilter = "highlights";
            },
          });
        }
      });
    }
  }

  _renderAreasWidget(container, data, widget = {}) {
    const { s, vp } = this._buildHomeTimeCtx(data);
    const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
    const showSystemLinks = cfg.showSystemLinks !== false;
    const maxItems = Math.max(3, Math.min(20, Number(cfg.maxItems) || 8));

    const pilPanel = container.createDiv({
      cls: "at-panel at-areas-panel",
      attr: { style: "justify-content:flex-start;gap:12px;" },
    });
    const pilHead = pilPanel.createDiv({ cls: "at-panel-head" });
    pilHead.createSpan({ cls: "at-panel-meta", text: String(widget.title || "").trim().toUpperCase() || "AREAS" });
    const addAreaB = pilHead.createEl("button", { cls: "at-sec-link", text: "+ Area" });
    addAreaB.addEventListener("click", () => this.openAreaModal());
    const pWrap = pilPanel.createDiv({ cls: "at-pillars" });
    const dynamicPillars = (data.areaFiles || []).slice(0, maxItems).map((af) => [af.path, af.name]);
    if (dynamicPillars.length > 0) {
      for (const [pathStr, label] of dynamicPillars) {
        const pill = pWrap.createEl("button", { cls: "at-pillar-pill", text: label });
        pill.addEventListener("click", () => this.openPath(pathStr, true));
      }
    } else {
      pWrap.createSpan({ cls: "at-panel-meta", text: "No areas yet." });
    }
    const pilFoot = pilPanel.createDiv({ cls: "at-areas-foot" });
    pilFoot.createSpan({
      cls: "at-areas-foot-meta",
      text:
        dynamicPillars.length > 0
          ? `${dynamicPillars.length} life ${dynamicPillars.length === 1 ? "area" : "areas"} · ${vp.areasDir}/`
          : `${vp.areasDir}/`,
    });
    const areaTmplBtn = pilFoot.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
    setAtButtonContent(areaTmplBtn, "arrow-up-right", "Templates", { iconPos: "right", size: 11.5 });
    areaTmplBtn.addEventListener("click", () => this.openTemplateStudio("area"));
  }

  renderRealignDrawer(shell, data, todayStr) {
    const s = this.plugin.settings;
    const panel = shell.createDiv({ cls: "at-realign-panel" });
    const head = panel.createDiv({ cls: "at-panel-head" });
    head.createEl("h3", { cls: "at-panel-title", text: "Today's Direction" });
    const closeB = head.createEl("button", { cls: "at-action-btn", text: "Done" });
    closeB.addEventListener("click", () => {
      this.realignOpen = false;
      this.render();
    });

    if (data.goals.length > 0) {
      panel.createSpan({ cls: "at-panel-meta", text: "GOAL TO MOVE TODAY" });
      const gRow = panel.createDiv({ cls: "at-period-row" });
      for (const g of data.goals) {
        const active = s.activeNorthStar === g.name;
        const gb = gRow.createEl("button", {
          cls: `at-mini-btn${active ? " active" : ""}`,
          text: g.name,
        });
        gb.addEventListener("click", async () => {
          s.activeNorthStar = active ? "" : g.name;
          await this.plugin.saveSettings();
          await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
        });
      }
    }

    panel.createSpan({ cls: "at-panel-meta", text: "TODAY'S INTENTION (SAVES TO TODAY'S NOTE)" });
    const addRow = panel.createDiv({ cls: "at-inline-add", attr: { style: "border-top:none; padding-top:0;" } });
    const inp = addRow.createEl("input", {
      cls: "at-inline-input",
      type: "text",
      placeholder: "What makes today a win?",
    });
    inp.value = s.dailyIntentionDate === todayStr ? s.dailyIntention : "";
    const saveB = addRow.createEl("button", { cls: "at-action-btn accent", text: "Save" });
    const commit = async () => {
      const val = inp.value.trim();
      if (!val) return;
      s.dailyIntention = val;
      s.dailyIntentionDate = todayStr;
      await this.plugin.saveSettings();
      const vp = data.vp || CORE.detectVaultPaths([], s.vaultPaths);
      const { file, path: dailyPath } = await this.plugin.ensureDailyNote(todayStr, { vp, intention: val });
      this.plugin.recordSelfWrite(dailyPath);
      await this.app.vault.process(file, (txt) =>
        typeof CORE.insertIntentionIntoDailyMarkdown === "function"
          ? CORE.insertIntentionIntoDailyMarkdown(txt, val)
          : txt.includes("[!INTENTION]")
          ? txt.replace(/> \[!INTENTION\].*/, `> [!INTENTION] ${val}`)
          : `${txt.trimEnd()}\n\n> [!INTENTION] ${val}\n`
      );
      this.realignOpen = false;
      new Notice("Saved to today's note.");
      await this.plugin.dispatchMutation({ paths: [dailyPath], originView: this });
    };
    saveB.addEventListener("click", commit);
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commit();
    });
  }

  renderSmartBrief(shell, data, todayStr, hour = window.moment().hour(), config = {}) {
    const s = this.plugin.settings;
    const mode = String(config?.mode || "both").toLowerCase();
    const spaceOn = (id) => (typeof CORE.canvasSpaceEnabled === "function" ? CORE.canvasSpaceEnabled(s, id) : true);
    const agendaOn = spaceOn("calendar");
    const booksOn = spaceOn("library");
    const contentOn = spaceOn("studio");
    const showNextUp = mode !== "companion" && agendaOn;
    const showCompanion = mode !== "next-up" || !agendaOn;
    const brief = shell.createDiv({
      cls: `at-brief-bar ${showNextUp && showCompanion ? "at-brief-two" : "at-brief-one"}`,
    });
    const tomorrowStr = window.moment(todayStr).add(1, "days").format("YYYY-MM-DD");
    const vp = data.vp || CORE.detectVaultPaths([], s.vaultPaths);
    const completedToday = Array.isArray(data.completedToday) ? data.completedToday : [];

    // Card 1: Next Up (single clear action with Focus / Done / Snooze / Skip)
    if (showNextUp) {
      const candidates = data.openTasks.filter((t) => t.isOverdueOrToday || t.priority === "high");
      const pool = candidates.length > 0 ? candidates : data.openTasks;
      const topMove = pool.length > 0 ? pool[this.oneMoveSkipIdx % pool.length] : null;
      const c1 = brief.createDiv({ cls: "at-brief-card highlight" });
      c1.createSpan({ cls: "at-brief-kicker", text: !topMove && completedToday.length > 0 ? "ALL CLEAR" : "NEXT UP" });
      const c1Txt = c1.createDiv({
        cls: "at-brief-text",
        text: topMove
          ? topMove.text
          : completedToday.length > 0
          ? `All clear — ${completedToday.length} completed today.`
          : "No open tasks.",
      });
      if (topMove) {
        c1Txt.style.cursor = "pointer";
        c1Txt.addEventListener("click", () => this.openTaskInspector(topMove));
      }
      const f1 = c1.createDiv({ cls: "at-brief-foot" });
      f1.createSpan({ cls: "at-panel-meta", text: topMove ? topMove.source : completedToday.length > 0 ? "MOMENTUM" : "CLEAR" });
      if (!topMove && completedToday.length > 0) {
        const wrapB = f1.createEl("button", { cls: "at-sec-link", text: "Daily Wrap →" });
        wrapB.addEventListener("click", () => this.openDailyWrapModal());
      }
      if (topMove) {
        const btnRow = f1.createDiv({ cls: "at-top-actions", attr: { style: "gap:5px;" } });
        const lockBtn = btnRow.createEl("button", {
          cls: "at-mini-btn",
          attr: { type: "button", title: `Focus ${s.focusMinutes || 25}m on this task` },
        });
        setAtButtonContent(lockBtn, "timer", `${s.focusMinutes || 25}m`, { size: 13, accent: true });
        lockBtn.addEventListener("click", () => this.plugin.startFocusOnTask(topMove.text, topMove, this));
        const doneBtn = btnRow.createEl("button", {
          cls: "at-mini-btn ghost",
          attr: { type: "button", title: "Mark complete" },
        });
        setAtButtonContent(doneBtn, "check", "Done", { size: 11.5 });
        doneBtn.addEventListener("click", () => this.toggleTask(topMove));
        const snoozeBtn = btnRow.createEl("button", {
          cls: "at-mini-btn ghost",
          attr: { type: "button", title: "Defer to tomorrow" },
        });
        setAtButtonContent(snoozeBtn, "calendar-next", "Tmrw", { size: 12.5 });
        snoozeBtn.addEventListener("click", () => this.rescheduleTaskToDate(topMove, tomorrowStr));
        if (pool.length > 1) {
          const nextBtn = btnRow.createEl("button", {
            cls: "at-mini-btn ghost",
            attr: { type: "button", title: "Next task", "aria-label": "Next task" },
          });
          mountAtIcon(nextBtn, "sync", { size: 12 });
          nextBtn.addEventListener("click", () => {
            this.oneMoveSkipIdx += 1;
            this.render({ preserveScroll: true });
          });
        }
      }
    }

    // Card 2: Time-of-Day Adaptive Companion (Morning -> Goal, Afternoon -> Hot Script, Evening -> Reading Now Book)
    if (showCompanion) {
      const isEvening = hour >= 18 || hour < 5;
      const isAfternoon = hour >= 12 && hour < 18;
      const pinnedBooks = new Set(Array.isArray(s.pinnedBookSlugs) ? s.pinnedBookSlugs : []);
      const readingCandidates = (booksOn ? data.booksCatalog?.books || [] : []).filter((b) => {
        const st = String(b.status || "").toLowerCase();
        if (st === "completed" || st === "finished") return false;
        return (
          b.status === "reading" ||
          b.on_deck ||
          (b.progress > 0 && b.progress < 100) ||
          this._parseBookOpenedMs(b) > 0 ||
          pinnedBooks.has(b.slug)
        );
      });
      const activeBook = this._sortContinueReading(readingCandidates)[0] || null;
      const inProd = contentOn
        ? (data.contentItems || []).find((c) => c.status === "ongoing" || c.status === "ready-to-shoot")
        : null;
      // A standalone companion still needs its fallback. Home already offers Today's Note in the hero.
      const hasCompanion = (isEvening && activeBook) || inProd || s.activeNorthStar;
      if (showNextUp && !hasCompanion && shell.closest(".at-home-stage")?.querySelector(".at-hero-dock")) {
        brief.removeClass("at-brief-two");
        brief.addClass("at-brief-one");
        return;
      }
      const c2 = brief.createDiv({ cls: "at-brief-card" });

      if (isEvening && activeBook) {
        c2.addClass("at-brief-book");
        if (activeBook.slug) c2.setAttribute("data-book-slug", activeBook.slug);
        const bRow = c2.createDiv({ cls: "at-brief-book-row" });
        const covSrc = activeBook.cover_path ? this.resolveAsset(activeBook.cover_path) : "";
        const shelfColor =
          typeof CORE.projectColor === "function"
            ? CORE.projectColor(activeBook.category || activeBook.shelf || activeBook.title || "")
            : "";
        const activePct = Math.max(0, Math.min(100, Math.round(Number(activeBook.progress) || 0)));
        const lastRead = this._formatBookLastRead(activeBook);
        const covWrap = bRow.createDiv({ cls: "at-brief-book-cov" });
        this.createBookCoverEl(
          covWrap,
          covSrc,
          activeBook.title,
          String(activeBook.format || "").toUpperCase(),
          () => this.plugin.openEpubBook(activeBook),
          {
            framed: true,
            author: activeBook.author || "",
            shelfColor,
            progress: activePct,
            status: activeBook.status || "",
          }
        );
        const bInfo = bRow.createDiv({ cls: "at-brief-book-info" });
        bInfo.createSpan({ cls: "at-brief-kicker", text: hour >= 22 || hour < 5 ? "NIGHT READ" : "EVENING READ" });
        const bTitleEl = bInfo.createDiv({ cls: "at-brief-text", text: activeBook.title });
        bTitleEl.style.cursor = "pointer";
        bTitleEl.addEventListener("click", () => this.plugin.openEpubBook(activeBook));
        if (activePct > 0) {
          const bProg = bInfo.createDiv({ cls: "at-brief-book-prog" });
          const bProgFill = bProg.createDiv({ cls: "at-brief-book-prog-fill" });
          bProgFill.style.width = `${activePct}%`;
        }
        const f2 = bInfo.createDiv({ cls: "at-brief-foot" });
        const metaBits = [
          activeBook.author,
          activePct > 0 ? `${activePct}%` : "",
          lastRead.label ? `Last read ${lastRead.label}` : "",
        ].filter(Boolean);
        f2.createSpan({
          cls: "at-panel-meta at-brief-book-meta",
          text: metaBits.join(" · ") || "READING NOW",
          attr: lastRead.tooltip ? { title: `Last read ${lastRead.tooltip}` } : {},
        });
        const rdB = f2.createEl("button", { cls: "at-sec-link", text: "Continue Reading →" });
        rdB.addEventListener("click", () => this.plugin.openEpubBook(activeBook));
      } else if (isAfternoon && inProd) {
        c2.createSpan({ cls: "at-brief-kicker", text: inProd.status === "ready-to-shoot" ? "READY TO SHOOT" : "IN PRODUCTION" });
        c2.createDiv({ cls: "at-brief-text", text: normalizeTitle(inProd.name) });
        const f2 = c2.createDiv({ cls: "at-brief-foot" });
        f2.createSpan({ cls: "at-panel-meta", text: `${inProd.channel.toUpperCase()} · ${inProd.status.replace(/-/g, " ").toUpperCase()}` });
        const sb = f2.createEl("button", { cls: "at-sec-link", text: "Open Script →" });
        sb.addEventListener("click", () => this.openPath(inProd.path, true));
      } else if (s.activeNorthStar) {
        c2.createSpan({ cls: "at-brief-kicker", text: "GOAL" });
        c2.createDiv({ cls: "at-brief-text", text: s.activeNorthStar });
        const f2 = c2.createDiv({ cls: "at-brief-foot" });
        const dueTotal = (data.openTasks || []).filter((t) => t.isOverdueOrToday).length;
        f2.createSpan({
          cls: "at-panel-meta",
          text: agendaOn ? `${dueTotal} DUE · ${(data.ongoingProjects || []).length} PROJECTS` : "NORTH STAR",
        });
        const rb = f2.createEl("button", { cls: "at-sec-link", text: "Change →" });
        rb.addEventListener("click", () => {
          this.realignOpen = true;
          this.render({ preserveScroll: true });
        });
      } else if (inProd) {
        c2.createSpan({ cls: "at-brief-kicker", text: "IN PRODUCTION" });
        c2.createDiv({ cls: "at-brief-text", text: normalizeTitle(inProd.name) });
        const f2 = c2.createDiv({ cls: "at-brief-foot" });
        f2.createSpan({ cls: "at-panel-meta", text: `${inProd.channel.toUpperCase()} · ${inProd.status.toUpperCase()}` });
        const sb = f2.createEl("button", { cls: "at-sec-link", text: "Open Script →" });
        sb.addEventListener("click", () => this.openPath(inProd.path, true));
      } else {
        const hasToday = data.dailyNotes.has(todayStr);
        c2.createSpan({ cls: "at-brief-kicker", text: "TODAY" });
        c2.createDiv({
          cls: "at-brief-text",
          text: hasToday ? "Daily note active." : "Start today's note.",
        });
        const f2 = c2.createDiv({ cls: "at-brief-foot" });
        f2.createSpan({ cls: "at-panel-meta", text: hasToday ? "LOGGED" : "OPEN" });
        const rb = f2.createEl("button", { cls: "at-sec-link", text: "Open Note →" });
        rb.addEventListener("click", () => this.openPath(`${vp.dailyDir}/${todayStr}.md`, true));
      }
    }
  }
  }
  for (const k of Object.getOwnPropertyNames(_StudioHomeMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioHomeMethods.prototype[k];
  }
})();
