/* ==========================================================================
   ADAPTIVE HERO COVER ROTATION & CONTEXT ENGINE (02v-adaptive-hero-core.js)
   Extends CORE (auto-globbed right after 02u-progressive-discovery-core.js via build.mjs).
   Zero DOM / zero Node dependencies — pure, deterministic, mobile-safe.
   Supports 5 adaptive hero cover modes:
     - "single"       Single pinned vault cover / URL
     - "every-visit"  Non-repeating rotation across pool each time user returns to Home
     - "interval"     Deterministic calendar bucket rotation (hourly | 3h | 6h | daily | weekly)
     - "time-of-day"  Solar band cover slots (morning | afternoon | evening | night)
     - "weather"      Live Open-Meteo WMO / condition slots (clear | cloudy | rain | storm | snow)
   ========================================================================== */

(function extendCoreWithAdaptiveHero() {
  const HERO_COVER_MODES = Object.freeze(["single", "every-visit", "interval", "time-of-day", "weather"]);
  const HERO_COVER_INTERVALS = Object.freeze(["hourly", "3h", "6h", "daily", "weekly"]);
  const HERO_TIME_SLOTS = Object.freeze(["morning", "afternoon", "evening", "night"]);
  const HERO_WEATHER_SLOTS = Object.freeze(["clear", "cloudy", "rain", "storm", "snow"]);

  const HERO_COVER_MODE_LABELS = Object.freeze({
    single: "Single",
    "every-visit": "Every Visit",
    interval: "Schedule",
    "time-of-day": "Time of Day",
    weather: "Weather",
  });

  const HERO_COVER_INTERVAL_LABELS = Object.freeze({
    hourly: "Hourly",
    "3h": "Every 3h",
    "6h": "Every 6h",
    daily: "Daily",
    weekly: "Weekly",
  });

  const HERO_TIME_SLOT_LABELS = Object.freeze({
    morning: "Morning",
    afternoon: "Afternoon",
    evening: "Evening",
    night: "Night",
  });

  const HERO_WEATHER_SLOT_LABELS = Object.freeze({
    clear: "Clear",
    cloudy: "Cloudy",
    rain: "Rain",
    storm: "Storm",
    snow: "Snow & Fog",
  });

  const TIME_FALLBACK_ORDER = Object.freeze({
    morning: Object.freeze(["morning", "afternoon", "evening", "night"]),
    afternoon: Object.freeze(["afternoon", "morning", "evening", "night"]),
    evening: Object.freeze(["evening", "afternoon", "night", "morning"]),
    night: Object.freeze(["night", "evening", "morning", "afternoon"]),
  });

  // Always check target weather slot first, then "clear" baseline, then closest meteorological neighbor.
  const WEATHER_FALLBACK_ORDER = Object.freeze({
    clear: Object.freeze(["clear", "cloudy", "rain", "snow", "storm"]),
    cloudy: Object.freeze(["cloudy", "clear", "rain", "snow", "storm"]),
    rain: Object.freeze(["rain", "clear", "cloudy", "storm", "snow"]),
    storm: Object.freeze(["storm", "clear", "rain", "cloudy", "snow"]),
    snow: Object.freeze(["snow", "clear", "cloudy", "rain", "storm"]),
  });

  function _cleanPath(val) {
    return typeof val === "string" ? val.trim() : "";
  }

  function _dedupePaths(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of list) {
      const p = _cleanPath(raw);
      if (!p || seen.has(p)) continue;
      seen.add(p);
      out.push(p);
    }
    return out;
  }

  function _toValidDate(dateOrMs) {
    if (dateOrMs instanceof Date && !Number.isNaN(dateOrMs.getTime())) {
      return dateOrMs;
    }
    if (typeof dateOrMs === "number" && Number.isFinite(dateOrMs)) {
      const d = new Date(dateOrMs);
      if (!Number.isNaN(d.getTime())) return d;
    }
    if (typeof dateOrMs === "string" && dateOrMs.trim()) {
      const asNum = Number(dateOrMs);
      const d = Number.isFinite(asNum) && /^\d+$/.test(dateOrMs.trim()) ? new Date(asNum) : new Date(dateOrMs);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return new Date();
  }

  function _normalizeHeroCoverMode(raw) {
    const k = String(raw || "").trim().toLowerCase();
    return HERO_COVER_MODES.includes(k) ? k : "single";
  }

  function _normalizeHeroCoverInterval(raw) {
    const k = String(raw || "").trim().toLowerCase();
    return HERO_COVER_INTERVALS.includes(k) ? k : "daily";
  }

  function _getSingleFallbackPath(s) {
    return _cleanPath(s.heroImage) || _cleanPath(s.heroBannerImage);
  }

  /**
   * Maps an hour (0..23) or Date into one of the 4 solar bands:
   *   5..11  -> "morning"
   *   12..16 -> "afternoon"
   *   17..20 -> "evening"
   *   else   -> "night"
   */
  function resolveHeroTimeSlot(hour) {
    let rawHour = hour;
    if (hour instanceof Date && !Number.isNaN(hour.getTime())) {
      rawHour = hour.getHours();
    }
    const n = Number(rawHour);
    const h = Number.isFinite(n) ? ((Math.floor(n) % 24) + 24) % 24 : 12;
    if (h >= 5 && h <= 11) return "morning";
    if (h >= 12 && h <= 16) return "afternoon";
    if (h >= 17 && h <= 20) return "evening";
    return "night";
  }

  /**
   * Maps an Open-Meteo WMO weather code and/or condition string to one of 5 slots:
   *   0..1               -> "clear"
   *   2..3               -> "cloudy"
   *   45..48, 71..77, 85..86 -> "snow" (Snow & Fog)
   *   51..67, 80..82     -> "rain"
   *   95..99             -> "storm"
   * Falls back to conditionText matching, then "clear".
   */
  function resolveHeroWeatherSlot(wmoCode, conditionText = "") {
    const hasNumericCode =
      wmoCode !== null &&
      wmoCode !== undefined &&
      wmoCode !== "" &&
      typeof wmoCode !== "boolean" &&
      Number.isFinite(Number(wmoCode));

    if (hasNumericCode) {
      const c = Math.round(Number(wmoCode));
      if (c === 0 || c === 1) return "clear";
      if (c === 2 || c === 3) return "cloudy";
      if ((c >= 45 && c <= 48) || (c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
      if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return "rain";
      if (c >= 95 && c <= 99) return "storm";
    }

    const txt = String(conditionText || "").trim().toLowerCase();
    if (txt) {
      if (/(thunder|storm|lightning|squall|hurricane|tornado)/.test(txt)) return "storm";
      if (/(snow|sleet|blizzard|flurr|ice|frost|hail|fog|mist|haze|freezing)/.test(txt)) return "snow";
      if (/(rain|drizzle|shower|downpour|precip)/.test(txt)) return "rain";
      if (/(cloud|overcast|partly|gloomy)/.test(txt)) return "cloudy";
      if (/(clear|sun|fair|bright|fine)/.test(txt)) return "clear";
    }

    return "clear";
  }

  /**
   * Deterministic monotonic integer bucket for interval-based cover rotation
   * in local calendar time (zero DST shift drift).
   */
  function computeHeroIntervalBucket(dateOrMs, intervalKey = "daily") {
    const d = _toValidDate(dateOrMs);
    const key = _normalizeHeroCoverInterval(intervalKey);
    const localDayIndex = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    const localHourIndex = localDayIndex * 24 + d.getHours();

    if (key === "hourly") return localHourIndex;
    if (key === "3h") return Math.floor(localHourIndex / 3);
    if (key === "6h") return Math.floor(localHourIndex / 6);
    if (key === "weekly") {
      // 1970-01-01 was Thursday (day 0); +3 aligns Monday 00:00 as the weekly boundary.
      return Math.floor((localDayIndex + 3) / 7);
    }
    return localDayIndex;
  }

  /**
   * Returns true if ANY single cover, cover pool item, favorites fallback,
   * time-of-day slot, or weather slot is configured.
   */
  function hasConfiguredHeroCover(settings) {
    const s = settings && typeof settings === "object" ? settings : {};
    if (_getSingleFallbackPath(s)) return true;
    if (_dedupePaths(s.heroCoverPool).length > 0) return true;
    if (s.heroCoverPoolUseFavorites && _dedupePaths(s.galleryFavorites).length > 0) return true;
    const tSlots = s.heroCoverTimeSlots && typeof s.heroCoverTimeSlots === "object" ? s.heroCoverTimeSlots : {};
    for (const k of HERO_TIME_SLOTS) {
      if (_cleanPath(tSlots[k])) return true;
    }
    const wSlots = s.heroCoverWeatherSlots && typeof s.heroCoverWeatherSlots === "object" ? s.heroCoverWeatherSlots : {};
    for (const k of HERO_WEATHER_SLOTS) {
      if (_cleanPath(wSlots[k])) return true;
    }
    return false;
  }

  /**
   * Pure Adaptive Hero Cover Resolver.
   * Inputs:
   *   settings: plugin settings object
   *   ctx: { now, visitSeq, lastPath, weatherCode, weatherCondition, favoriteImages, manualOffset, modeOverride }
   * Returns:
   *   { path, mode, reasonLabel, slotKey, poolSize, canShuffle }
   */
  function resolveAdaptiveHeroCover(settings, ctx = {}) {
    const s = settings && typeof settings === "object" ? settings : {};
    const c = ctx && typeof ctx === "object" ? ctx : {};
    const mode = _normalizeHeroCoverMode(c.modeOverride || s.heroCoverMode);
    const singlePath = _getSingleFallbackPath(s);
    const nowDate = _toValidDate(c.now);

    if (mode === "single") {
      return {
        path: singlePath,
        mode: "single",
        reasonLabel: "Single cover",
        slotKey: "single",
        poolSize: singlePath ? 1 : 0,
        canShuffle: false,
      };
    }

    if (mode === "every-visit" || mode === "interval") {
      const explicitPool = _dedupePaths(s.heroCoverPool);
      const favSource = Array.isArray(c.favoriteImages) ? c.favoriteImages : s.galleryFavorites;
      const favPool = s.heroCoverPoolUseFavorites ? _dedupePaths(favSource) : [];
      const pool = explicitPool.length > 0 ? explicitPool : favPool;
      const poolSize = pool.length;

      if (mode === "every-visit") {
        if (poolSize === 0) {
          return {
            path: singlePath,
            mode: "every-visit",
            reasonLabel: "Every visit",
            slotKey: "visit",
            poolSize: 0,
            canShuffle: false,
          };
        }
        if (poolSize === 1) {
          return {
            path: pool[0],
            mode: "every-visit",
            reasonLabel: "Every visit",
            slotKey: "visit",
            poolSize: 1,
            canShuffle: false,
          };
        }
        const seqNum = Number(c.visitSeq);
        const safeSeq = Number.isFinite(seqNum) ? Math.max(0, Math.floor(seqNum)) : 0;
        const idx = safeSeq % poolSize;
        let picked = pool[idx];
        const last = _cleanPath(c.lastPath);
        if (last && picked === last) {
          picked = pool[(idx + 1) % poolSize];
        }
        return {
          path: picked,
          mode: "every-visit",
          reasonLabel: "Every visit",
          slotKey: "visit",
          poolSize,
          canShuffle: true,
        };
      }

      // mode === "interval"
      const intervalKey = _normalizeHeroCoverInterval(s.heroCoverInterval);
      const reasonLabel = HERO_COVER_INTERVAL_LABELS[intervalKey] || "Daily";
      if (poolSize === 0) {
        return {
          path: singlePath,
          mode: "interval",
          reasonLabel,
          slotKey: intervalKey,
          poolSize: 0,
          canShuffle: false,
        };
      }
      const bucket = computeHeroIntervalBucket(nowDate, intervalKey);
      const offsetNum = Number(c.manualOffset);
      const manualOffset = Number.isFinite(offsetNum) ? Math.trunc(offsetNum) : 0;
      const idx = (((bucket + manualOffset) % poolSize) + poolSize) % poolSize;
      return {
        path: pool[idx],
        mode: "interval",
        reasonLabel,
        slotKey: intervalKey,
        poolSize,
        canShuffle: poolSize > 1,
      };
    }

    if (mode === "time-of-day") {
      const targetSlot = resolveHeroTimeSlot(nowDate.getHours());
      const slots = s.heroCoverTimeSlots && typeof s.heroCoverTimeSlots === "object" ? s.heroCoverTimeSlots : {};
      const filledCount = HERO_TIME_SLOTS.filter((k) => Boolean(_cleanPath(slots[k]))).length;
      const order = TIME_FALLBACK_ORDER[targetSlot] || HERO_TIME_SLOTS;
      let picked = "";
      for (const k of order) {
        const candidate = _cleanPath(slots[k]);
        if (candidate) {
          picked = candidate;
          break;
        }
      }
      return {
        path: picked || singlePath,
        mode: "time-of-day",
        reasonLabel: HERO_TIME_SLOT_LABELS[targetSlot] || "Morning",
        slotKey: targetSlot,
        poolSize: filledCount,
        canShuffle: false,
      };
    }

    // mode === "weather"
    const hasCtxCode =
      c.weatherCode !== undefined && c.weatherCode !== null && c.weatherCode !== "" && typeof c.weatherCode !== "boolean";
    const hasCtxCond = typeof c.weatherCondition === "string" && c.weatherCondition.trim().length > 0;
    const cache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
    const effCode = hasCtxCode ? c.weatherCode : !hasCtxCond && cache ? cache.code : undefined;
    const effCond = hasCtxCond ? c.weatherCondition : !hasCtxCode && cache ? cache.condition || "" : "";

    const targetSlot = resolveHeroWeatherSlot(effCode, effCond);
    const slots = s.heroCoverWeatherSlots && typeof s.heroCoverWeatherSlots === "object" ? s.heroCoverWeatherSlots : {};
    const filledCount = HERO_WEATHER_SLOTS.filter((k) => Boolean(_cleanPath(slots[k]))).length;
    const order = WEATHER_FALLBACK_ORDER[targetSlot] || HERO_WEATHER_SLOTS;
    let picked = "";
    for (const k of order) {
      const candidate = _cleanPath(slots[k]);
      if (candidate) {
        picked = candidate;
        break;
      }
    }
    return {
      path: picked || singlePath,
      mode: "weather",
      reasonLabel: HERO_WEATHER_SLOT_LABELS[targetSlot] || "Clear",
      slotKey: targetSlot,
      poolSize: filledCount,
      canShuffle: false,
    };
  }

  Object.assign(CORE, {
    HERO_COVER_MODES,
    HERO_COVER_INTERVALS,
    HERO_TIME_SLOTS,
    HERO_WEATHER_SLOTS,
    HERO_COVER_MODE_LABELS,
    HERO_COVER_INTERVAL_LABELS,
    HERO_TIME_SLOT_LABELS,
    HERO_WEATHER_SLOT_LABELS,
    resolveHeroTimeSlot,
    resolveHeroWeatherSlot,
    computeHeroIntervalBucket,
    hasConfiguredHeroCover,
    resolveAdaptiveHeroCover,
  });
})();
