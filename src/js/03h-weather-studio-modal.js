/* ==========================================================================
   THE ATELIER — Interactive Weather Studio Modal & Forecast Core
   (03h-weather-studio-modal.js)
   Apple Weather & Mercury Weather inspired editorial weather studio:
   - Open-Meteo zero-key live forecast (current + 24h hourly + 7-day daily)
   - Instant cached open + deterministic offline fallback
   - Interactive SVG 24h Temperature & Rain Curve with hover/focus scrub
   - 7-Day Forecast with proportional global-range temperature bars
   - 4-card Conditions Grid (UV Index, Humidity, Wind, Sunrise/Sunset arc)
   - Inline Location editor + °C/°F unit switcher + Refresh button
   - Zero innerHTML · Pure DOM / SVG NS · Dark Noir & Warm Parchment parity
   ========================================================================== */

(function extendCoreWithWeatherStudio() {
  const WEATHER_OPEN_METEO_CURRENT =
    "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,surface_pressure";
  const WEATHER_OPEN_METEO_HOURLY = "temperature_2m,precipitation_probability,weather_code,is_day";
  const WEATHER_OPEN_METEO_DAILY =
    "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max";

  function buildWeatherForecastUrl(lat, lon) {
    return (
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}` +
      `&longitude=${encodeURIComponent(String(lon))}` +
      `&current=${WEATHER_OPEN_METEO_CURRENT}` +
      `&hourly=${WEATHER_OPEN_METEO_HOURLY}` +
      `&daily=${WEATHER_OPEN_METEO_DAILY}` +
      `&timezone=auto&forecast_days=7`
    );
  }

  function buildWeatherGeocodingUrl(query) {
    return (
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(String(query || "").trim())}` +
      `&count=1&language=en&format=json`
    );
  }

  function formatWeatherCityLocalTime(timeZone, timeFormat = "12h", now = new Date(), allowLocalFallback = false) {
    const tz = String(timeZone || "").trim();
    const dt = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
    const opts = { hour: "numeric", minute: "2-digit" };
    if (String(timeFormat || "12h").toLowerCase() === "24h") {
      opts.hour12 = false;
    }
    if (tz) {
      try {
        return new Intl.DateTimeFormat(undefined, Object.assign({}, opts, { timeZone: tz })).format(dt);
      } catch (_) {
        if (!allowLocalFallback) return "";
      }
    }
    if (!allowLocalFallback) return "";
    try {
      return new Intl.DateTimeFormat(undefined, opts).format(dt);
    } catch (_) {
      return "";
    }
  }

  function normalizeWeatherCityEntry(entry) {
    if (!entry || typeof entry !== "object") return null;
    const name = String(entry.name || "").trim();
    if (!name) return null;
    return {
      name,
      lat: toWxNum(entry.lat, null),
      lon: toWxNum(entry.lon, null),
      timezone: String(entry.timezone || "").trim(),
    };
  }

  function areWeatherCitiesSame(a, b) {
    if (!a || !b) return false;
    const aLat = toWxNum(a.lat, null);
    const aLon = toWxNum(a.lon, null);
    const bLat = toWxNum(b.lat, null);
    const bLon = toWxNum(b.lon, null);
    if (aLat !== null && aLon !== null && bLat !== null && bLon !== null) {
      if (Math.abs(aLat - bLat) < 0.08 && Math.abs(aLon - bLon) < 0.08) return true;
    }
    const aName = String(a.name || "").trim().toLowerCase();
    const bName = String(b.name || "").trim().toLowerCase();
    if (!aName || !bName) return false;
    if (aName === bName) return true;
    if ((aLat === null || bLat === null) && aName.split(",")[0].trim() === bName.split(",")[0].trim()) {
      return true;
    }
    return false;
  }

  function weatherCityShortName(fullName) {
    const raw = String(fullName || "").trim();
    if (!raw) return "";
    const first = raw.split(",")[0].trim();
    return first || raw;
  }

  function toWxNum(v, fallback = null) {
    if (v === null || v === undefined || v === "" || typeof v === "boolean") return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function weatherCodeToAtelierIcon(code, isDay = 1) {
    const c = Number(code);
    const day = Number(isDay ?? 1) !== 0;
    if (c === 0) {
      return {
        icon: day ? "sun-horizon" : "moon",
        kind: day ? "sun" : "moon",
        label: day ? "Clear" : "Clear night",
      };
    }
    if (c === 1) {
      return {
        icon: day ? "cloud-sun" : "moon",
        kind: day ? "partly" : "moon",
        label: "Mostly clear",
      };
    }
    if (c === 2) {
      return { icon: "cloud-sun", kind: "partly", label: "Partly cloudy" };
    }
    if (c === 3) {
      return { icon: "cloud-sun", kind: "cloud", label: "Overcast" };
    }
    if (c === 45 || c === 48) {
      return { icon: "cloud-sun", kind: "fog", label: "Fog" };
    }
    if (c >= 51 && c <= 57) {
      return { icon: "cloud-rain", kind: "rain", label: "Drizzle" };
    }
    if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) {
      return { icon: "cloud-rain", kind: "rain", label: "Rain" };
    }
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) {
      return { icon: "cloud-rain", kind: "snow", label: "Snow" };
    }
    if (c >= 95) {
      return { icon: "cloud-rain", kind: "storm", label: "Thunderstorm" };
    }
    return { icon: "cloud-sun", kind: "partly", label: "Fair" };
  }

  function convertTemp(tempC, unit = "C") {
    const n = toWxNum(tempC, null);
    if (n === null) return null;
    return String(unit || "C").toUpperCase() === "F" ? (n * 9) / 5 + 32 : n;
  }

  function formatWxTemp(tempC, unit = "C") {
    const val = convertTemp(tempC, unit);
    if (val === null) return "—";
    return `${Math.round(val)}°`;
  }

  function formatWxClockTime(isoOrHm, timeFormat = "12h") {
    const raw = String(isoOrHm || "").trim();
    if (!raw) return "—";
    const m = raw.match(/(?:T|\s|^)(\d{1,2}):(\d{2})/);
    if (!m) return raw;
    const h24 = Number(m[1]);
    const min = m[2];
    if (String(timeFormat || "12h").toLowerCase() === "24h") {
      return `${String(h24).padStart(2, "0")}:${min}`;
    }
    const period = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 || 12;
    return `${h12}:${min} ${period}`;
  }

  function formatWxHourTick(isoOrHm, timeFormat = "12h", isNow = false) {
    if (isNow) return "Now";
    const raw = String(isoOrHm || "").trim();
    const m = raw.match(/(?:T|\s|^)(\d{1,2}):(\d{2})/);
    if (!m) return raw;
    const h24 = Number(m[1]);
    if (String(timeFormat || "12h").toLowerCase() === "24h") {
      return `${String(h24).padStart(2, "0")}h`;
    }
    const period = h24 >= 12 ? "p" : "a";
    return `${h24 % 12 || 12}${period}`;
  }

  function describeUvIndex(uv) {
    const n = toWxNum(uv, null);
    if (n === null) return { label: "—", level: "low", pct: 0 };
    const clamped = Math.max(0, Math.min(12, n));
    const pct = Math.round((clamped / 11) * 100);
    if (n < 3) return { label: "Low", level: "low", pct };
    if (n < 6) return { label: "Moderate", level: "moderate", pct };
    if (n < 8) return { label: "High", level: "high", pct };
    if (n < 11) return { label: "Very High", level: "very-high", pct };
    return { label: "Extreme", level: "extreme", pct: 100 };
  }

  function normalizeWeatherForecast(rawFx, meta = {}) {
    const fx = rawFx && typeof rawFx === "object" ? rawFx : {};
    const cur = fx.current && typeof fx.current === "object" ? fx.current : {};
    const hourly = fx.hourly && typeof fx.hourly === "object" ? fx.hourly : {};
    const daily = fx.daily && typeof fx.daily === "object" ? fx.daily : {};

    const hTimes = Array.isArray(hourly.time) ? hourly.time : [];
    const hTemps = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
    const hPrecip = Array.isArray(hourly.precipitation_probability) ? hourly.precipitation_probability : [];
    const hCodes = Array.isArray(hourly.weather_code) ? hourly.weather_code : [];
    const hIsDay = Array.isArray(hourly.is_day) ? hourly.is_day : [];

    // Align 24h window to current local hour from Open-Meteo current.time
    let startIdx = 0;
    const curTimeStr = String(cur.time || "").slice(0, 13);
    if (curTimeStr && hTimes.length > 0) {
      const exact = hTimes.findIndex((t) => String(t || "").slice(0, 13) === curTimeStr);
      if (exact >= 0) startIdx = exact;
      else {
        const after = hTimes.findIndex((t) => String(t || "") >= curTimeStr);
        if (after >= 0) startIdx = after;
      }
    }

    const hourly24 = [];
    for (let i = startIdx; i < Math.min(hTimes.length, startIdx + 24); i++) {
      const tempC = toWxNum(hTemps[i], null);
      if (tempC === null) continue;
      hourly24.push({
        time: String(hTimes[i] || ""),
        tempC: Math.round(tempC * 10) / 10,
        precipPct: Math.max(0, Math.min(100, Math.round(toWxNum(hPrecip[i], 0) || 0))),
        code: Math.round(toWxNum(hCodes[i], cur.weather_code ?? 0) || 0),
        isDay: Number(hIsDay[i] ?? cur.is_day ?? 1) ? 1 : 0,
      });
    }

    const dTimes = Array.isArray(daily.time) ? daily.time : [];
    const dCodes = Array.isArray(daily.weather_code) ? daily.weather_code : [];
    const dHighs = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
    const dLows = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];
    const dSunrise = Array.isArray(daily.sunrise) ? daily.sunrise : [];
    const dSunset = Array.isArray(daily.sunset) ? daily.sunset : [];
    const dUv = Array.isArray(daily.uv_index_max) ? daily.uv_index_max : [];
    const dPrecip = Array.isArray(daily.precipitation_probability_max) ? daily.precipitation_probability_max : [];

    const daily7 = [];
    for (let i = 0; i < Math.min(7, dTimes.length); i++) {
      const highC = toWxNum(dHighs[i], null);
      const lowC = toWxNum(dLows[i], null);
      if (highC === null || lowC === null) continue;
      daily7.push({
        date: String(dTimes[i] || ""),
        code: Math.round(toWxNum(dCodes[i], 0) || 0),
        highC: Math.round(highC * 10) / 10,
        lowC: Math.round(lowC * 10) / 10,
        precipPct: Math.max(0, Math.min(100, Math.round(toWxNum(dPrecip[i], 0) || 0))),
        uvMax: toWxNum(dUv[i], null),
        sunrise: String(dSunrise[i] || ""),
        sunset: String(dSunset[i] || ""),
      });
    }

    const todayDaily = daily7[0] || null;
    const tempC = toWxNum(cur.temperature_2m, hourly24[0]?.tempC ?? null);
    const feelsLikeC = toWxNum(cur.apparent_temperature, tempC);
    if (hourly24.length > 0 && tempC !== null) {
      hourly24[0] = Object.assign({}, hourly24[0], {
        tempC: Math.round(tempC * 10) / 10,
        code: Math.round(toWxNum(cur.weather_code, hourly24[0].code ?? 0) || 0),
        isDay: Number(cur.is_day ?? hourly24[0].isDay ?? 1) ? 1 : 0,
      });
    }

    return {
      query: String(meta.query || "").trim(),
      resolvedName: String(meta.resolvedName || meta.query || "").trim(),
      lat: toWxNum(meta.lat, null),
      lon: toWxNum(meta.lon, null),
      timezone: String(fx.timezone || meta.timezone || "").trim(),
      fetchedAt: Number(meta.fetchedAt) || Date.now(),
      tempC,
      feelsLikeC,
      highC: todayDaily ? todayDaily.highC : toWxNum(dHighs[0], null),
      lowC: todayDaily ? todayDaily.lowC : toWxNum(dLows[0], null),
      code: Math.round(toWxNum(cur.weather_code, 0) || 0),
      isDay: Number(cur.is_day ?? 1) ? 1 : 0,
      windKmh: Math.round((toWxNum(cur.wind_speed_10m, 0) || 0) * 10) / 10,
      humidityPct: toWxNum(cur.relative_humidity_2m, null),
      pressureHpa: toWxNum(cur.surface_pressure, null),
      uvMax: todayDaily ? todayDaily.uvMax : null,
      sunrise: todayDaily ? todayDaily.sunrise : "",
      sunset: todayDaily ? todayDaily.sunset : "",
      hourly24,
      daily7,
      isOfflineFallback: false,
    };
  }

  function buildFallbackWeatherForecast(existingCache = null, location = "") {
    const cache = existingCache && typeof existingCache === "object" ? existingCache : {};
    const now = new Date();
    const tz = String(cache.timezone || "").trim();
    let curHour = now.getHours();
    if (tz) {
      try {
        const hrStr = new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: tz }).format(now);
        const parsedHr = Number(hrStr);
        if (Number.isFinite(parsedHr)) curHour = parsedHr % 24;
      } catch (_) {}
    }
    const isDay = curHour >= 6 && curHour < 19 ? 1 : 0;

    let defaultTemp = 19;
    let defaultCode = 2;
    const cacheLat = toWxNum(cache.lat, null);
    if ((cache.tempC === undefined || cache.tempC === null) && cacheLat !== null) {
      const absLat = Math.min(75, Math.abs(cacheLat));
      const latTemp = 29 - absLat * 0.34;
      const seed = String(cache.resolvedName || location || "");
      let hash = 0;
      for (let i = 0; i < seed.length; i++) hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
      const jitter = (Math.abs(hash) % 7) - 3;
      defaultTemp = Math.round((latTemp + jitter) * 10) / 10;
      const codes = [0, 1, 2, 3, 61];
      defaultCode = codes[Math.abs(hash) % codes.length];
    }

    const baseTemp = toWxNum(cache.tempC, defaultTemp);
    const baseCode = Math.round(toWxNum(cache.code, defaultCode) ?? defaultCode);
    const highBase = toWxNum(cache.highC, baseTemp + 4);
    const lowBase = toWxNum(cache.lowC, baseTemp - 5);

    const hasHourly = Array.isArray(cache.hourly24) && cache.hourly24.length >= 6;
    const hourly24 = hasHourly
      ? cache.hourly24
      : Array.from({ length: 24 }, (_, idx) => {
          const dt = new Date(now.getTime() + idx * 3600000);
          const hh = (curHour + idx) % 24;
          const dayFrac = Math.sin(((hh - 8) / 24) * Math.PI * 2);
          const span = Math.max(3, (highBase - lowBase) * 0.5);
          const mid = (highBase + lowBase) * 0.5;
          const tC = idx === 0 ? baseTemp : Math.round((mid + dayFrac * span) * 10) / 10;
          const rainBase = baseCode >= 51 ? 55 : baseCode === 3 ? 25 : 10;
          const precipPct = Math.max(0, Math.min(90, Math.round(rainBase + Math.sin(idx * 0.65) * 14)));
          const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}T${String(hh).padStart(2, "0")}:00`;
          return {
            time: iso,
            tempC: tC,
            precipPct,
            code: idx === 0 ? baseCode : precipPct >= 45 ? 61 : baseCode,
            isDay: hh >= 6 && hh < 19 ? 1 : 0,
          };
        });

    const hasDaily = Array.isArray(cache.daily7) && cache.daily7.length >= 3;
    const dayPattern = [0, 1, -1.5, 0.5, 2, -0.5, 1.5];
    const codePattern = [baseCode, 1, 2, 61, 2, 0, 1];
    const daily7 = hasDaily
      ? cache.daily7
      : dayPattern.map((delta, idx) => {
          const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + idx);
          const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
          const code = codePattern[idx % codePattern.length];
          return {
            date: dateStr,
            code,
            highC: Math.round((highBase + delta) * 10) / 10,
            lowC: Math.round((lowBase + delta * 0.7) * 10) / 10,
            precipPct: code >= 51 ? 65 : code === 2 ? 20 : 5,
            uvMax: code >= 51 ? 3 : 6,
            sunrise: `${dateStr}T06:42`,
            sunset: `${dateStr}T19:18`,
          };
        });

    const today = daily7[0] || {};
    return {
      query: String(cache.query || location || "Studio Preview").trim(),
      resolvedName: String(cache.resolvedName || location || "Studio Preview").trim(),
      lat: cacheLat,
      lon: toWxNum(cache.lon, null),
      timezone: tz,
      fetchedAt: Number(cache.fetchedAt) || 0,
      tempC: baseTemp,
      feelsLikeC: toWxNum(cache.feelsLikeC, baseTemp - 0.5),
      highC: toWxNum(today.highC, highBase),
      lowC: toWxNum(today.lowC, lowBase),
      code: baseCode,
      isDay: toWxNum(cache.isDay, isDay),
      windKmh: toWxNum(cache.windKmh, 11),
      humidityPct: toWxNum(cache.humidityPct, 54),
      pressureHpa: toWxNum(cache.pressureHpa, 1016),
      uvMax: toWxNum(cache.uvMax, today.uvMax ?? 5),
      sunrise: String(cache.sunrise || today.sunrise || "06:42"),
      sunset: String(cache.sunset || today.sunset || "19:18"),
      hourly24,
      daily7,
      isOfflineFallback: !(hasHourly && hasDaily),
    };
  }

  function computeWeatherHourlyCurveGeometry(hourly24, unit = "C", width = 560, height = 148) {
    const list = Array.isArray(hourly24) ? hourly24.slice(0, 24) : [];
    const w = Math.max(120, Number(width) || 560);
    const h = Math.max(80, Number(height) || 148);
    if (list.length === 0) {
      return { points: [], linePath: "", areaPath: "", minVal: 0, maxVal: 0, padX: 20, baseY: h - 22 };
    }

    const padX = 20;
    const topY = 24;
    const baseY = h - 26;
    const plotW = Math.max(1, w - padX * 2);
    const plotH = Math.max(1, baseY - topY);

    const vals = list.map((pt) => {
      const v = convertTemp(pt.tempC, unit);
      return Number.isFinite(v) ? v : 0;
    });
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(2, rawMax - rawMin);
    const minVal = rawMin - span * 0.12;
    const maxVal = rawMax + span * 0.14;
    const range = Math.max(1, maxVal - minVal);

    const points = list.map((pt, idx) => {
      const fracX = list.length === 1 ? 0.5 : idx / (list.length - 1);
      const x = Math.round((padX + fracX * plotW) * 10) / 10;
      const val = vals[idx];
      const normY = (val - minVal) / range;
      const y = Math.round((baseY - normY * plotH) * 10) / 10;
      const precipPct = Math.max(0, Math.min(100, Math.round(toWxNum(pt.precipPct, 0) || 0)));
      return {
        index: idx,
        x,
        y,
        tempDisplay: `${Math.round(val)}°`,
        val,
        precipPct,
        time: pt.time || "",
        code: pt.code ?? 0,
        isDay: pt.isDay ?? 1,
      };
    });

    // Smooth Catmull-Rom to cubic Bezier spline
    let linePath = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      const cp1x = Math.round((p1.x + (p2.x - p0.x) / 6) * 10) / 10;
      const cp1y = Math.round((p1.y + (p2.y - p0.y) / 6) * 10) / 10;
      const cp2x = Math.round((p2.x - (p3.x - p1.x) / 6) * 10) / 10;
      const cp2y = Math.round((p2.y - (p3.y - p1.y) / 6) * 10) / 10;
      linePath += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }

    const last = points[points.length - 1];
    const areaPath = `${linePath} L ${last.x} ${baseY} L ${points[0].x} ${baseY} Z`;

    return { points, linePath, areaPath, minVal: rawMin, maxVal: rawMax, padX, baseY, width: w, height: h };
  }

  function getWeatherCityLocalClock(tz, nowDate = new Date()) {
    const cleanTz = String(tz || "").trim();
    if (cleanTz && typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
      try {
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: cleanTz,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          hour12: false,
        }).formatToParts(nowDate);
        const map = {};
        for (const p of parts) map[p.type] = p.value;
        const parsedHour = Number(map.hour);
        if (Number.isFinite(parsedHour) && map.year && map.month && map.day) {
          const hour = parsedHour % 24;
          return {
            year: Number(map.year),
            month: Number(map.month),
            day: Number(map.day),
            hour,
            dateStr: `${map.year}-${map.month}-${map.day}`,
          };
        }
      } catch (_) {}
    }
    const y = nowDate.getFullYear();
    const m = nowDate.getMonth() + 1;
    const d = nowDate.getDate();
    return {
      year: y,
      month: m,
      day: d,
      hour: nowDate.getHours(),
      dateStr: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    };
  }

  function alignWeatherHourlyToCityNow(forecast, nowDate = new Date()) {
    if (!forecast || typeof forecast !== "object") return forecast;
    const localNow = getWeatherCityLocalClock(forecast.timezone, nowDate);
    const curHour = localNow.hour;
    const baseTemp = toWxNum(forecast.tempC, null);
    const baseCode = Math.round(toWxNum(forecast.code, 0) || 0);
    const baseIsDay = toWxNum(forecast.isDay, curHour >= 6 && curHour < 19 ? 1 : 0) ? 1 : 0;
    const highBase = toWxNum(forecast.highC, (baseTemp ?? 19) + 4);
    const lowBase = toWxNum(forecast.lowC, (baseTemp ?? 19) - 5);
    const rawList = Array.isArray(forecast.hourly24) ? forecast.hourly24 : [];

    // Prefer samples strictly at/after the city's current local date-hour, falling back by hour-of-day
    const curKey = `${localNow.dateStr}T${String(curHour).padStart(2, "0")}`;
    const byHour = new Map();
    const forwardByOffset = new Map();
    for (const pt of rawList) {
      const m = String(pt?.time || "").match(/(?:T|\s|^)(\d{1,2}):(\d{2})/);
      if (!m) continue;
      const h = Number(m[1]) % 24;
      if (!byHour.has(h)) byHour.set(h, pt);
      const tKey = String(pt?.time || "").slice(0, 13);
      if (tKey.length >= 13 && tKey >= curKey) {
        const off = (h - curHour + 24) % 24;
        if (!forwardByOffset.has(off)) forwardByOffset.set(off, pt);
      }
    }

    const aligned = Array.from({ length: 24 }, (_, idx) => {
      const hh = (curHour + idx) % 24;
      const src = forwardByOffset.get(idx) || byHour.get(hh) || null;
      const dayDelta = Math.floor((curHour + idx) / 24);
      const dt = new Date(Date.UTC(localNow.year, localNow.month - 1, localNow.day + dayDelta));
      const datePart = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
      const timeIso = `${datePart}T${String(hh).padStart(2, "0")}:00`;
      if (idx === 0) {
        const nowTemp = baseTemp !== null ? baseTemp : toWxNum(src?.tempC, 19);
        return {
          time: timeIso,
          tempC: Math.round(nowTemp * 10) / 10,
          precipPct: Math.max(0, Math.min(100, Math.round(toWxNum(src?.precipPct, baseCode >= 51 ? 55 : 10) || 0))),
          code: baseCode,
          isDay: baseIsDay,
        };
      }
      if (src && toWxNum(src.tempC, null) !== null) {
        return {
          time: timeIso,
          tempC: Math.round(Number(src.tempC) * 10) / 10,
          precipPct: Math.max(0, Math.min(100, Math.round(toWxNum(src.precipPct, 0) || 0))),
          code: Math.round(toWxNum(src.code, baseCode) || 0),
          isDay: Number(src.isDay ?? (hh >= 6 && hh < 19 ? 1 : 0)) ? 1 : 0,
        };
      }
      const dayFrac = Math.sin(((hh - 8) / 24) * Math.PI * 2);
      const span = Math.max(3, (highBase - lowBase) * 0.5);
      const mid = (highBase + lowBase) * 0.5;
      const rainBase = baseCode >= 51 ? 55 : baseCode === 3 ? 25 : 10;
      const precipPct = Math.max(0, Math.min(90, Math.round(rainBase + Math.sin(idx * 0.65) * 14)));
      return {
        time: timeIso,
        tempC: Math.round((mid + dayFrac * span) * 10) / 10,
        precipPct,
        code: precipPct >= 45 ? 61 : baseCode,
        isDay: hh >= 6 && hh < 19 ? 1 : 0,
      };
    });

    return Object.assign({}, forecast, { hourly24: aligned });
  }

  Object.assign(CORE, {
    buildWeatherForecastUrl,
    buildWeatherGeocodingUrl,
    weatherCodeToAtelierIcon,
    normalizeWeatherForecast,
    buildFallbackWeatherForecast,
    alignWeatherHourlyToCityNow,
    computeWeatherHourlyCurveGeometry,
    formatWeatherCityLocalTime,
    normalizeWeatherCityEntry,
    areWeatherCitiesSame,
    weatherCityShortName,
  });
})();

class AtelierWeatherStudioModal extends Modal {
  constructor(app, view, opts = {}) {
    super(app);
    this.view = view;
    this.opts = opts && typeof opts === "object" ? opts : {};
    this._editingLocation = false;
    this._addingCity = false;
    this._addingCityBusy = false;
    this._addCityDraft = "";
    this._addCityError = "";
    this._activeCityKey = "home";
    this._headerPanel = "";
    this._loading = false;
    this._loadingKeys = new Set();
    this._errorMsg = "";
    this._errorByKey = new Map();
    this._activeHourIdx = 0;
    this._clockTimer = null;
    this._pillRefs = new Map();
    this._localCityCache = new Map();
    this._localCityInFlight = new Map();
  }

  _getSettings() {
    return this.view?.plugin?.settings || {};
  }

  _getCityCacheMap() {
    const plugin = this.view?.plugin;
    if (plugin) {
      if (!(plugin._wxCityCache instanceof Map)) plugin._wxCityCache = new Map();
      return plugin._wxCityCache;
    }
    return this._localCityCache;
  }

  _getCityInFlightMap() {
    const plugin = this.view?.plugin;
    if (plugin) {
      if (!(plugin._wxCityInFlightMap instanceof Map)) plugin._wxCityInFlightMap = new Map();
      return plugin._wxCityInFlightMap;
    }
    return this._localCityInFlight;
  }

  _makeCityKey(city) {
    if (!city || typeof city !== "object") return "";
    const lat = Number(city.lat);
    const lon = Number(city.lon);
    if (city.lat !== null && city.lat !== undefined && city.lon !== null && city.lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon)) {
      return `geo:${lat.toFixed(3)},${lon.toFixed(3)}`;
    }
    return `name:${String(city.name || "").trim().toLowerCase()}`;
  }

  _getHomeCity() {
    const s = this._getSettings();
    const query = String(s.weatherLocation || this.opts.location || "").trim();
    const cache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
    const cacheMatches = Boolean(
      cache && (!query || String(cache.query || "").trim().toLowerCase() === query.toLowerCase())
    );
    const lat =
      s.weatherLat !== null && s.weatherLat !== undefined && Number.isFinite(Number(s.weatherLat))
        ? Number(s.weatherLat)
        : cacheMatches && cache.lat !== null && cache.lat !== undefined && Number.isFinite(Number(cache.lat))
        ? Number(cache.lat)
        : null;
    const lon =
      s.weatherLon !== null && s.weatherLon !== undefined && Number.isFinite(Number(s.weatherLon))
        ? Number(s.weatherLon)
        : cacheMatches && cache.lon !== null && cache.lon !== undefined && Number.isFinite(Number(cache.lon))
        ? Number(cache.lon)
        : null;
    const resolvedName = String((cacheMatches && cache.resolvedName) || query || "").trim();
    const timezone = String((cacheMatches && cache.timezone) || "").trim();
    return {
      key: "home",
      isHome: true,
      name: resolvedName,
      query,
      lat,
      lon,
      timezone,
    };
  }

  _getSavedCities() {
    const s = this._getSettings();
    const raw = Array.isArray(s.weatherCities) ? s.weatherCities : [];
    const home = this._getHomeCity();
    const out = [];
    for (let idx = 0; idx < raw.length; idx++) {
      const norm = CORE.normalizeWeatherCityEntry(raw[idx]);
      if (!norm) continue;
      if (home.name && CORE.areWeatherCitiesSame(norm, home)) continue;
      if (out.some((existing) => CORE.areWeatherCitiesSame(existing, norm))) continue;
      out.push(
        Object.assign({}, norm, {
          key: this._makeCityKey(norm),
          isHome: false,
          rawIndex: idx,
        })
      );
    }
    return out;
  }

  _getActiveCity() {
    if (this._activeCityKey === "home") return this._getHomeCity();
    const saved = this._getSavedCities();
    const found = saved.find((c) => c.key === this._activeCityKey);
    if (found) return found;
    this._activeCityKey = "home";
    return this._getHomeCity();
  }

  _isCityLoading(cityKey) {
    return cityKey === "home" ? Boolean(this._loading) : this._loadingKeys.has(cityKey);
  }

  _getCityError(cityKey) {
    return cityKey === "home" ? this._errorMsg : this._errorByKey.get(cityKey) || "";
  }

  _resolveUnit() {
    const s = this._getSettings();
    const pref = this.opts.units && this.opts.units !== "auto" ? this.opts.units : s.weatherUnits || "auto";
    if (typeof this.view?._wxResolveUnit === "function") return this.view._wxResolveUnit(pref);
    const u = String(pref || "auto").toUpperCase();
    if (u === "C" || u === "F") return u;
    try {
      const loc = String(navigator?.language || "").toUpperCase();
      if (loc.endsWith("-US") || loc === "EN-US") return "F";
    } catch (_) {}
    return "C";
  }

  _formatTemp(tempC, unit) {
    if (tempC === null || tempC === undefined || !Number.isFinite(Number(tempC))) return "—";
    const val = unit === "F" ? (Number(tempC) * 9) / 5 + 32 : Number(tempC);
    return `${Math.round(val)}°`;
  }

  _formatTime(isoOrHm) {
    const tf = this._getSettings().timeFormat || "12h";
    const raw = String(isoOrHm || "").trim();
    if (!raw) return "—";
    const m = raw.match(/(?:T|\s|^)(\d{1,2}):(\d{2})/);
    if (!m) return raw;
    const h24 = Number(m[1]);
    const min = m[2];
    if (String(tf).toLowerCase() === "24h") return `${String(h24).padStart(2, "0")}:${min}`;
    const period = h24 >= 12 ? "PM" : "AM";
    return `${h24 % 12 || 12}:${min} ${period}`;
  }

  _formatHourTick(isoOrHm, isNow = false) {
    if (isNow) return "Now";
    const tf = this._getSettings().timeFormat || "12h";
    const raw = String(isoOrHm || "").trim();
    const m = raw.match(/(?:T|\s|^)(\d{1,2}):(\d{2})/);
    if (!m) return raw;
    const h24 = Number(m[1]);
    if (String(tf).toLowerCase() === "24h") return `${String(h24).padStart(2, "0")}:00`;
    return `${h24 % 12 || 12}${h24 >= 12 ? "p" : "a"}`;
  }

  _formatDayLabel(dateStr, index) {
    if (index === 0) return "Today";
    const raw = String(dateStr || "").trim();
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return `Day ${index + 1}`;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return names[dt.getDay()] || raw;
  }

  _formatCityClock(city, forecast = null) {
    const tf = this._getSettings().timeFormat || "12h";
    const tz = String(forecast?.timezone || city?.timezone || "").trim();
    return CORE.formatWeatherCityLocalTime(tz, tf, new Date(), Boolean(city?.isHome));
  }

  _getHomeForecast() {
    const s = this._getSettings();
    const location = String(s.weatherLocation || this.opts.location || "").trim();
    const cache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
    const matches = Boolean(
      cache &&
        (!location || String(cache.query || "").trim().toLowerCase() === location.toLowerCase()) &&
        Number.isFinite(Number(cache.tempC))
    );
    const rawFx =
      matches && Array.isArray(cache.hourly24) && cache.hourly24.length >= 6 && Array.isArray(cache.daily7) && cache.daily7.length >= 3
        ? Object.assign({}, cache, { isOfflineFallback: false })
        : CORE.buildFallbackWeatherForecast(matches ? cache : null, location);
    return typeof CORE.alignWeatherHourlyToCityNow === "function" ? CORE.alignWeatherHourlyToCityNow(rawFx) : rawFx;
  }

  _getForecastForCity(city) {
    if (!city || city.isHome) return this._getHomeForecast();
    const cached = this._getCityCacheMap().get(city.key);
    const rawFx =
      cached &&
      Number.isFinite(Number(cached.tempC)) &&
      Array.isArray(cached.hourly24) &&
      cached.hourly24.length >= 6 &&
      Array.isArray(cached.daily7) &&
      cached.daily7.length >= 3
        ? Object.assign({}, cached, {
            resolvedName: cached.resolvedName || city.name,
            timezone: cached.timezone || city.timezone || "",
            isOfflineFallback: false,
          })
        : CORE.buildFallbackWeatherForecast(
            {
              query: city.name,
              resolvedName: city.name,
              lat: city.lat,
              lon: city.lon,
              timezone: city.timezone,
            },
            city.name
          );
    return typeof CORE.alignWeatherHourlyToCityNow === "function" ? CORE.alignWeatherHourlyToCityNow(rawFx) : rawFx;
  }

  _getCurrentForecast() {
    return this._getForecastForCity(this._getActiveCity());
  }

  async _requestJson(url) {
    if (typeof this.view?._wxRequestJson === "function") {
      return await this.view._wxRequestJson(url);
    }
    if (typeof obsidianMod !== "undefined" && obsidianMod && typeof obsidianMod.requestUrl === "function") {
      const res = await obsidianMod.requestUrl({ url, method: "GET", throw: false });
      if (res && res.status >= 200 && res.status < 300) {
        return res.json !== undefined ? res.json : JSON.parse(res.text || "{}");
      }
      throw new Error(`HTTP ${res?.status || "error"}`);
    }
    if (typeof fetch === "function") {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    }
    throw new Error("Offline");
  }

  async _geocodeCity(query) {
    const clean = String(query || "").trim();
    if (!clean) {
      const err = new Error("Empty city");
      err.code = "EMPTY";
      throw err;
    }
    let geo = null;
    try {
      geo = await this._requestJson(CORE.buildWeatherGeocodingUrl(clean));
    } catch (_) {
      const err = new Error("Offline");
      err.code = "OFFLINE";
      throw err;
    }
    const hit = Array.isArray(geo?.results) ? geo.results[0] : null;
    if (!hit || !Number.isFinite(Number(hit.latitude)) || !Number.isFinite(Number(hit.longitude))) {
      const err = new Error("City not found");
      err.code = "NOT_FOUND";
      throw err;
    }
    const baseName = String(hit.name || clean).trim();
    const admin1 = String(hit.admin1 || "").trim();
    const cc = String(hit.country_code || "").trim();
    const resolvedName =
      admin1 && admin1.toLowerCase() !== baseName.toLowerCase()
        ? `${baseName}, ${admin1}`
        : cc
        ? `${baseName}, ${cc}`
        : baseName;
    return {
      name: resolvedName,
      shortName: baseName,
      lat: Number(hit.latitude),
      lon: Number(hit.longitude),
      timezone: String(hit.timezone || "").trim(),
    };
  }

  _refreshHostViews() {
    const plugin = this.view?.plugin;
    if (typeof plugin?.refreshOpenViews === "function") {
      plugin.refreshOpenViews(false, false);
      const viewType = typeof VIEW_TYPE_ATELIER !== "undefined" ? VIEW_TYPE_ATELIER : "atelier-home";
      const leaves = this.app?.workspace?.getLeavesOfType?.(viewType) || [];
      if (!leaves.some((leaf) => leaf?.view === this.view)) {
        this.view?.render?.({ preserveScroll: true });
      }
    } else if (typeof plugin?.refreshViews === "function") {
      plugin.refreshViews();
    } else {
      this.view?.render?.({ preserveScroll: true });
    }
  }

  _isTypingInForm() {
    if (!this._addingCity && !this._editingLocation) return false;
    const active = typeof document !== "undefined" ? document.activeElement : null;
    return Boolean(active && this.contentEl && this.contentEl.contains(active) && active.tagName === "INPUT");
  }

  _patchCityPill(cityKey) {
    const ref = this._pillRefs.get(cityKey);
    if (!ref || !ref.pillEl?.isConnected) return;
    const city = cityKey === "home" ? this._getHomeCity() : this._getSavedCities().find((c) => c.key === cityKey) || ref.city;
    if (!city) return;
    ref.city = city;
    const unit = this._resolveUnit();
    const wx = this._getForecastForCity(city);
    const desc = CORE.weatherCodeToAtelierIcon(wx.code, wx.isDay);
    const clockStr = this._formatCityClock(city, wx);
    if (ref.timeEl) {
      ref.timeEl.setText(clockStr);
      ref.timeEl.classList.toggle("is-empty", !clockStr);
    }
    if (ref.iconHost) {
      ref.iconHost.empty();
      mountAtIcon(ref.iconHost, desc.icon, {
        size: 12.5,
        accent: desc.kind === "sun" || desc.kind === "partly",
      });
    }
    if (ref.tempEl) {
      ref.tempEl.setText(this._formatTemp(wx.tempC, unit));
    }
  }

  _refreshAllCityClocks() {
    if (!this.contentEl?.isConnected) {
      if (this._clockTimer) {
        window.clearInterval(this._clockTimer);
        this._clockTimer = null;
      }
      return;
    }
    if (this._headerClock?.isConnected) {
      const city = this._getActiveCity();
      this._headerClock.setText(this._formatCityClock(city, this._getForecastForCity(city)));
    }
    for (const [cityKey, ref] of this._pillRefs.entries()) {
      if (!ref || !ref.timeEl?.isConnected) continue;
      const city = cityKey === "home" ? this._getHomeCity() : ref.city;
      const wx = this._getForecastForCity(city);
      const clockStr = this._formatCityClock(city, wx);
      ref.timeEl.setText(clockStr);
      ref.timeEl.classList.toggle("is-empty", !clockStr);
    }
  }

  async _refreshForecast(cityQuery, opts = {}) {
    const s = this._getSettings();
    const query = String(cityQuery || s.weatherLocation || this.opts.location || "").trim();
    if (!query) return;
    this._loading = true;
    this._errorMsg = "";
    if (this._activeCityKey === "home" && !this._isTypingInForm()) {
      this._render();
    }
    try {
      if (typeof this.view?._wxRefresh === "function") {
        const res = await this.view._wxRefresh(query, {
          force: true,
          regeocode: Boolean(opts.regeocode),
          silent: true,
        });
        if (!res && this.view._wxError) {
          this._errorMsg = this.view._wxError;
        }
      }
    } catch (_) {
      this._errorMsg = "Offline";
    } finally {
      this._loading = false;
      if (this.contentEl?.isConnected) {
        this._patchCityPill("home");
        if (this._activeCityKey === "home" && !this._isTypingInForm()) {
          this._render();
        }
      }
    }
  }

  async _refreshCityForecast(city, opts = {}) {
    if (!city) return null;
    if (city.isHome) {
      return await this._refreshForecast(city.query, opts);
    }
    const cityKey = city.key;
    const inFlightMap = this._getCityInFlightMap();
    const existing = inFlightMap.get(cityKey);
    if (existing && !opts.force) return existing;

    this._loadingKeys.add(cityKey);
    this._errorByKey.delete(cityKey);
    if (this._activeCityKey === cityKey && !this._isTypingInForm()) {
      this._render();
    }

    const run = (async () => {
      try {
        let lat = city.lat;
        let lon = city.lon;
        let tz = city.timezone || "";
        let cityName = city.name;
        let settingsDirty = false;

        if (lat === null || lon === null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
          const geo = await this._geocodeCity(city.name);
          lat = geo.lat;
          lon = geo.lon;
          if (!tz && geo.timezone) tz = geo.timezone;
          settingsDirty = true;
        }

        const fx = await this._requestJson(CORE.buildWeatherForecastUrl(lat, lon));
        const resolvedTz = String(fx?.timezone || tz || "").trim();
        const normalized = CORE.normalizeWeatherForecast(fx, {
          query: cityName,
          resolvedName: cityName,
          lat,
          lon,
          timezone: resolvedTz,
          fetchedAt: Date.now(),
        });

        const nextKey = this._makeCityKey({ name: cityName, lat, lon });
        const cacheMap = this._getCityCacheMap();
        cacheMap.set(cityKey, normalized);
        if (nextKey && nextKey !== cityKey) {
          cacheMap.set(nextKey, normalized);
        }

        const s = this._getSettings();
        if (Array.isArray(s.weatherCities) && (settingsDirty || (resolvedTz && resolvedTz !== city.timezone))) {
          const targetIdx = s.weatherCities.findIndex((entry) => CORE.areWeatherCitiesSame(entry, city));
          if (targetIdx >= 0) {
            s.weatherCities[targetIdx] = {
              name: String(s.weatherCities[targetIdx].name || cityName).trim(),
              lat,
              lon,
              timezone: resolvedTz || String(s.weatherCities[targetIdx].timezone || "").trim(),
            };
            await this.view?.plugin?.saveSettings?.();
          }
        }

        return normalized;
      } catch (err) {
        this._errorByKey.set(cityKey, err?.code === "NOT_FOUND" ? "City not found" : "Offline");
        return null;
      } finally {
        this._loadingKeys.delete(cityKey);
        if (inFlightMap.get(cityKey) === run) {
          inFlightMap.delete(cityKey);
        }
        if (this.contentEl?.isConnected) {
          this._patchCityPill(cityKey);
          if (this._activeCityKey === cityKey && !this._isTypingInForm()) {
            this._render();
          }
        }
      }
    })();

    inFlightMap.set(cityKey, run);
    return run;
  }

  async _handleAddCitySubmit(rawQuery) {
    const query = String(rawQuery || "").trim();
    if (!query || this._addingCityBusy) return;
    this._addingCityBusy = true;
    this._addCityDraft = query;
    this._addCityError = "";
    if (this.contentEl?.isConnected) this._render();

    try {
      const geo = await this._geocodeCity(query);
      const s = this._getSettings();
      if (!Array.isArray(s.weatherCities)) s.weatherCities = [];

      const home = this._getHomeCity();
      if (home.name && CORE.areWeatherCitiesSame(geo, home)) {
        this._addingCity = false;
        this._headerPanel = "";
        this._addCityDraft = "";
        this._addCityError = "";
        this._activeCityKey = "home";
        this._activeHourIdx = 0;
        this._addingCityBusy = false;
        if (this.contentEl?.isConnected) this._render();
        return;
      }

      const existingSaved = this._getSavedCities().find((c) => CORE.areWeatherCitiesSame(c, geo));
      if (existingSaved) {
        this._addingCity = false;
        this._headerPanel = "";
        this._addCityDraft = "";
        this._addCityError = "";
        this._activeCityKey = existingSaved.key;
        this._activeHourIdx = 0;
        this._addingCityBusy = false;
        if (this.contentEl?.isConnected) this._render();
        return;
      }

      let resolvedTz = geo.timezone || "";
      let fetchedForecast = null;
      try {
        const fx = await this._requestJson(CORE.buildWeatherForecastUrl(geo.lat, geo.lon));
        if (fx && typeof fx === "object") {
          if (typeof fx.timezone === "string" && fx.timezone.trim()) {
            resolvedTz = fx.timezone.trim();
          }
          fetchedForecast = CORE.normalizeWeatherForecast(fx, {
            query: geo.name,
            resolvedName: geo.name,
            lat: geo.lat,
            lon: geo.lon,
            timezone: resolvedTz,
            fetchedAt: Date.now(),
          });
        }
      } catch (_) {
        // Offline forecast fallback still works deterministically using lat/lon/timezone
      }

      const newEntry = {
        name: geo.name,
        lat: geo.lat,
        lon: geo.lon,
        timezone: resolvedTz,
      };
      s.weatherCities.push(newEntry);
      await this.view?.plugin?.saveSettings?.();

      const newKey = this._makeCityKey(newEntry);
      if (fetchedForecast) {
        this._getCityCacheMap().set(newKey, fetchedForecast);
      }

      this._addingCity = false;
        this._headerPanel = "";
      this._addCityDraft = "";
      this._addCityError = "";
      this._activeCityKey = newKey;
      this._activeHourIdx = 0;
      this._addingCityBusy = false;

      if (this.contentEl?.isConnected) {
        this._render();
        const ref = this._pillRefs.get(newKey);
        ref?.pillEl?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
      }
    } catch (err) {
      this._addingCityBusy = false;
      this._addCityError =
        err?.code === "NOT_FOUND"
          ? `No city found for "${query}".`
          : "Offline — unable to look up city right now.";
      if (this.contentEl?.isConnected) this._render();
    }
  }

  async _handleRemoveCity(city) {
    if (!city || city.isHome) return;
    const s = this._getSettings();
    if (!Array.isArray(s.weatherCities)) return;
    s.weatherCities = s.weatherCities.filter((entry) => !CORE.areWeatherCitiesSame(entry, city));
    await this.view?.plugin?.saveSettings?.();
    if (this._activeCityKey === city.key) {
      this._activeCityKey = "home";
      this._activeHourIdx = 0;
    }
    if (this.contentEl?.isConnected) this._render();
  }

  async _handleSetAsHome(city) {
    if (!city || city.isHome) return;
    const s = this._getSettings();
    if (!Array.isArray(s.weatherCities)) s.weatherCities = [];

    const prevHome = this._getHomeCity();
    const prevHomeCache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
    const cacheMap = this._getCityCacheMap();

    // Preserve previous home city's live cache in per-city cache before swapping
    if (prevHome.name && prevHomeCache && Number.isFinite(Number(prevHomeCache.tempC))) {
      const prevKey = this._makeCityKey(prevHome);
      if (prevKey) {
        cacheMap.set(
          prevKey,
          Object.assign({}, prevHomeCache, {
            query: prevHome.name,
            resolvedName: prevHome.name,
            lat: prevHome.lat,
            lon: prevHome.lon,
            timezone: prevHome.timezone || prevHomeCache.timezone || "",
          })
        );
      }
    }

    const nextCityCache = cacheMap.get(city.key) || null;

    // Write promoted city into home settings keys
    s.weatherLocation = city.name;
    s.weatherLat = city.lat;
    s.weatherLon = city.lon;
    this.opts.location = city.name;

    if (nextCityCache && Number.isFinite(Number(nextCityCache.tempC))) {
      s.weatherCache = Object.assign({}, nextCityCache, {
        query: city.name,
        resolvedName: city.name,
        lat: city.lat,
        lon: city.lon,
        timezone: nextCityCache.timezone || city.timezone || "",
      });
    } else {
      s.weatherCache = null;
    }

    // Remove promoted city from saved list & preserve previous home city without duplicates
    const remaining = s.weatherCities.filter((entry) => !CORE.areWeatherCitiesSame(entry, city));
    if (
      prevHome.query &&
      !CORE.areWeatherCitiesSame(prevHome, city) &&
      !remaining.some((entry) => CORE.areWeatherCitiesSame(entry, prevHome))
    ) {
      remaining.unshift({
        name: prevHome.name || prevHome.query,
        lat: prevHome.lat,
        lon: prevHome.lon,
        timezone: prevHome.timezone || "",
      });
    }
    s.weatherCities = remaining;

    this._activeCityKey = "home";
    this._activeHourIdx = 0;
    this._editingLocation = false;
    this._errorMsg = "";

    await this.view?.plugin?.saveSettings?.();
    this._refreshHostViews();

    if (this.contentEl?.isConnected) this._render();

    const cacheFresh =
      s.weatherCache &&
      s.weatherCache.fetchedAt &&
      Date.now() - Number(s.weatherCache.fetchedAt) < 30 * 60 * 1000 &&
      Array.isArray(s.weatherCache.hourly24) &&
      s.weatherCache.hourly24.length >= 6 &&
      Array.isArray(s.weatherCache.daily7) &&
      s.weatherCache.daily7.length >= 5;
    if (!cacheFresh) {
      this._refreshForecast(city.name, { regeocode: city.lat === null || city.lon === null });
    }
  }

  onOpen() {
    const { modalEl } = this;
    modalEl.addClass("atelier-modal", "at-wx-studio-modal");
    const s = this._getSettings();
    const home = this._getHomeCity();
    const savedCities = this._getSavedCities();
    if (!home.query && savedCities.length === 0) {
      this._editingLocation = true;
    }
    this._render();

    if (this._clockTimer) window.clearInterval(this._clockTimer);
    this._clockTimer = window.setInterval(() => this._refreshAllCityClocks(), 15000);

    // Refresh home forecast silently in background if missing detail or older than 30 min
    const cache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
    const cacheMatches = Boolean(cache && home.query && String(cache.query || "").toLowerCase() === home.query.toLowerCase());
    const ageMs = cacheMatches && cache.fetchedAt ? Math.max(0, Date.now() - Number(cache.fetchedAt)) : Infinity;
    const hasExpanded = Boolean(
      cacheMatches &&
        Array.isArray(cache.hourly24) &&
        cache.hourly24.length >= 6 &&
        Array.isArray(cache.daily7) &&
        cache.daily7.length >= 5
    );
    if (home.query && (!hasExpanded || ageMs >= 30 * 60 * 1000)) {
      this._refreshForecast(home.query, { regeocode: !cacheMatches });
    }

    // Refresh stale/uncached saved cities silently in background
    const cacheMap = this._getCityCacheMap();
    for (const city of savedCities) {
      const cached = cacheMap.get(city.key);
      const cAge = cached && cached.fetchedAt ? Math.max(0, Date.now() - Number(cached.fetchedAt)) : Infinity;
      const cHasDetail = Boolean(
        cached &&
          Array.isArray(cached.hourly24) &&
          cached.hourly24.length >= 6 &&
          Array.isArray(cached.daily7) &&
          cached.daily7.length >= 5
      );
      if (!cHasDetail || cAge >= 30 * 60 * 1000) {
        this._refreshCityForecast(city, { force: false });
      }
    }
  }

  onClose() {
    if (this._clockTimer) {
      window.clearInterval(this._clockTimer);
      this._clockTimer = null;
    }
    this._pillRefs.clear();
  }

  _renderCitiesStrip(wrap, unit) {
    const home = this._getHomeCity();
    const saved = this._getSavedCities();
    const allCities = [home, ...saved];

    const citiesWrap = wrap.createDiv({ cls: "at-wx-studio-cities-wrap" });
    const citiesRow = citiesWrap.createDiv({ cls: "at-wx-studio-cities-row" });
    const strip = citiesRow.createDiv({
      cls: "at-wx-studio-cities-strip",
      attr: { role: "group", "aria-label": "Saved weather cities" },
    });

    this._pillRefs.clear();

    for (const city of allCities) {
      const isActive = city.key === this._activeCityKey;
      const wx = this._getForecastForCity(city);
      const desc = CORE.weatherCodeToAtelierIcon(wx.code, wx.isDay);
      const fullName = city.name || (city.isHome ? "Home" : "");
      const clockStr = this._formatCityClock(city, wx);

      const pill = strip.createDiv({
        cls: `at-wx-city-pill${city.isHome ? " is-home" : " is-removable"}${isActive ? " is-active" : ""}`,
        attr: {
          "data-city-key": city.key,
          "data-city-home": city.isHome ? "1" : "0",
        },
      });

      const mainBtn = pill.createEl("button", {
        cls: "at-wx-city-pill-main",
        attr: {
          type: "button",
          "aria-pressed": isActive ? "true" : "false",
          title: city.isHome ? `${fullName || "Home"} (Home city)` : fullName,
          "data-action": "wx-studio-select-city",
        },
      });

      if (city.isHome) {
        const homeIco = mainBtn.createSpan({
          cls: "at-wx-city-home-ico",
          attr: { "aria-hidden": "true" },
        });
        mountAtIcon(homeIco, "home", { size: 11.5, accent: true });
      }

      mainBtn.createSpan({ cls: "at-wx-city-pill-name", text: fullName || "Home" });

      const timeEl = mainBtn.createSpan({
        cls: `at-wx-city-pill-time${clockStr ? "" : " is-empty"}`,
        text: clockStr,
      });

      const wxWrap = mainBtn.createSpan({ cls: "at-wx-city-pill-wx" });
      const iconHost = wxWrap.createSpan({ cls: "at-wx-city-pill-ico", attr: { "aria-hidden": "true" } });
      mountAtIcon(iconHost, desc.icon, {
        size: 12.5,
        accent: desc.kind === "sun" || desc.kind === "partly",
      });
      const tempEl = wxWrap.createSpan({
        cls: "at-wx-city-pill-temp",
        text: this._formatTemp(wx.tempC, unit),
      });

      mainBtn.addEventListener("click", () => {
        if (this._activeCityKey === city.key) {
          this._headerPanel = "";
          this._addingCity = false;
          this._render();
          return;
        }
        this._activeCityKey = city.key;
        this._activeHourIdx = 0;
        this._headerPanel = "";
        this._addingCity = false;
        this._editingLocation = false;
        this._render();
        if (!city.isHome) {
          const cached = this._getCityCacheMap().get(city.key);
          const stale = !cached || !cached.fetchedAt || Date.now() - Number(cached.fetchedAt) >= 30 * 60 * 1000;
          if (stale) this._refreshCityForecast(city, { force: false });
        }
      });

      if (!city.isHome) {
        const rmBtn = pill.createEl("button", {
          cls: "at-wx-city-pill-rm",
          attr: {
            type: "button",
            title: `Remove ${fullName}`,
            "aria-label": `Remove ${fullName}`,
            "data-action": "wx-studio-remove-city",
          },
        });
        mountAtIcon(rmBtn, "close", { size: 10 });
        rmBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this._handleRemoveCity(city);
        });
      }

      this._pillRefs.set(city.key, {
        pillEl: pill,
        timeEl,
        iconHost,
        tempEl,
        city,
      });
    }

    const addBtn = citiesRow.createEl("button", {
      cls: `at-wx-city-add-btn${this._addingCity ? " is-open" : ""}`,
      attr: {
        type: "button",
        "aria-expanded": this._addingCity ? "true" : "false",
        "data-action": "wx-studio-add-city",
      },
    });
    mountAtIcon(addBtn, "plus", { size: 11.5 });
    addBtn.createSpan({ text: "Add City" });
    addBtn.addEventListener("click", () => {
      this._addingCity = !this._addingCity;
      if (this._addingCity) {
        this._editingLocation = false;
        this._addCityError = "";
      }
      this._render();
    });

    if (this._addingCity) {
      const form = citiesWrap.createEl("form", { cls: "at-wx-studio-add-form" });
      const inp = form.createEl("input", {
        cls: "at-wx-studio-add-inp",
        type: "text",
        placeholder: "Add city (e.g. Tokyo, Zurich, Lisbon)…",
        attr: { "aria-label": "Add saved weather city", "data-field": "weather-studio-add-city" },
      });
      inp.value = this._addCityDraft;
      inp.disabled = this._addingCityBusy;
      inp.addEventListener("input", () => {
        this._addCityDraft = inp.value;
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          this._addingCity = false;
          this._addCityDraft = "";
          this._addCityError = "";
          this._render();
        }
      });

      const submitBtn = form.createEl("button", {
        cls: "at-action-btn accent at-wx-studio-add-submit",
        text: this._addingCityBusy ? "Adding…" : "Add",
        attr: { type: "submit" },
      });
      submitBtn.disabled = this._addingCityBusy;

      const cancelBtn = form.createEl("button", {
        cls: "at-mini-btn ghost at-wx-studio-add-cancel",
        text: "Cancel",
        attr: { type: "button" },
      });
      cancelBtn.disabled = this._addingCityBusy;
      cancelBtn.addEventListener("click", () => {
        this._addingCity = false;
        this._addCityDraft = "";
        this._addCityError = "";
        this._render();
      });

      if (this._addCityError) {
        form.createDiv({ cls: "at-wx-studio-add-err", text: this._addCityError });
      }

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = inp.value.trim();
        if (!val) {
          inp.focus();
          return;
        }
        this._handleAddCitySubmit(val);
      });

      if (!this._addingCityBusy) {
        setTimeout(() => {
          if (inp.isConnected) inp.focus();
        }, 20);
      }
    }
  }

  _render() {
    const { contentEl } = this;
    contentEl.empty();

    const s = this._getSettings();
    const unit = this._resolveUnit();
    const activeCity = this._getActiveCity();
    const isHomeActive = Boolean(activeCity.isHome);
    const location = activeCity.isHome ? activeCity.query : activeCity.name;
    const wx = this._getForecastForCity(activeCity);
    const desc = CORE.weatherCodeToAtelierIcon(wx.code, wx.isDay);
    const isLoading = this._isCityLoading(activeCity.key);
    const errorMsg = this._getCityError(activeCity.key);

    const wrap = contentEl.createDiv({
      cls: "at-wx-studio-shell",
      attr: { "data-wx-cond": desc.kind },
    });

    // Primary header: location switcher, local time, and secondary options.
    this._pillRefs.clear();
    const topBar = wrap.createDiv({ cls: "at-wx-studio-topbar at-wx-header" });
    const heading = topBar.createDiv({ cls: "at-wx-header-heading" });
    const cityToggle = heading.createEl("button", {
      cls: "at-wx-header-location",
      attr: { type: "button", "aria-expanded": String(this._headerPanel === "cities"), "aria-label": "Choose weather location" },
    });
    cityToggle.createSpan({ text: wx.resolvedName || location || "Choose location" });
    mountAtIcon(cityToggle, this._headerPanel === "cities" ? "chevron-up" : "chevron-down", { size: 14 });
    const headerClock = heading.createSpan({ cls: "at-wx-header-time", text: this._formatCityClock(activeCity, wx) });
    this._headerClock = headerClock;
    const optionsToggle = topBar.createEl("button", {
      cls: "at-wx-header-options",
      text: "⋯",
      attr: { type: "button", title: "Weather options", "aria-label": "Weather options", "aria-expanded": String(this._headerPanel === "options" || this._editingLocation) },
    });
    const togglePanel = (panel) => {
      const wasOpen = this._headerPanel === panel || (panel === "options" && this._editingLocation);
      this._headerPanel = wasOpen ? "" : panel;
      this._editingLocation = false;
      this._addingCity = false;
      this._render();
      this.contentEl.querySelector(panel === "cities" ? ".at-wx-header-location" : ".at-wx-header-options")?.focus();
    };
    cityToggle.addEventListener("click", () => togglePanel("cities"));
    optionsToggle.addEventListener("click", () => togglePanel("options"));
    const panel = wrap.createDiv({ cls: "at-wx-header-panel" });
    panel.hidden = !this._headerPanel && !this._editingLocation;
    panel.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      togglePanel(this._headerPanel || "options");
    });
    if (this._headerPanel === "cities") {
      this._renderCitiesStrip(panel, unit);
    }
    const options = panel.createDiv({ cls: "at-wx-header-settings" });
    options.hidden = this._headerPanel !== "options" && !this._editingLocation;
    const locBlock = options.createDiv({ cls: "at-wx-studio-loc-block" });

    if (isHomeActive && this._editingLocation) {
      const form = locBlock.createEl("form", { cls: "at-wx-studio-loc-form" });
      const inp = form.createEl("input", {
        cls: "at-wx-studio-loc-inp",
        type: "text",
        placeholder: "Enter city (e.g. Kyoto, Zurich)…",
        attr: { "aria-label": "Weather location", "data-field": "weather-studio-city" },
      });
      inp.value = location;
      const saveBtn = form.createEl("button", {
        cls: "at-action-btn accent at-wx-studio-loc-save",
        text: "Set City",
        attr: { type: "submit" },
      });
      if (location) {
        const cancelBtn = form.createEl("button", {
          cls: "at-mini-btn ghost",
          text: "Cancel",
          attr: { type: "button" },
        });
        cancelBtn.addEventListener("click", () => {
          this._editingLocation = false;
          this._render();
        });
      }
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const nextCity = inp.value.trim();
        if (!nextCity) {
          inp.focus();
          return;
        }
        saveBtn.disabled = true;
        s.weatherLocation = nextCity;
        s.weatherLat = null;
        s.weatherLon = null;
        this.opts.location = nextCity;
        this._editingLocation = false;
        await this.view?.plugin?.saveSettings?.();
        await this._refreshForecast(nextCity, { regeocode: true });
        this._refreshHostViews();
      });
      setTimeout(() => {
        if (inp.isConnected) inp.focus();
      }, 20);
    } else if (isHomeActive) {
      const locBtn = locBlock.createEl("button", {
        cls: "at-wx-studio-city-btn",
        attr: { type: "button", title: "Change home location", "data-action": "wx-studio-edit-location" },
      });
      setAtButtonContent(locBtn, "edit", "Change home location", { size: 13 });
      locBtn.addEventListener("click", () => {
        this._addingCity = false;
        this._headerPanel = "options";
        this._editingLocation = true;
        this._render();
      });
    } else {
      const setHomeBtn = locBlock.createEl("button", {
        cls: "at-wx-studio-set-home-btn",
        attr: {
          type: "button",
          title: `Set ${activeCity.name} as your home weather city`,
          "data-action": "wx-studio-set-home",
        },
      });
      mountAtIcon(setHomeBtn, "home", { size: 11.5, accent: true });
      setHomeBtn.createSpan({ text: "Set as Home" });
      setHomeBtn.addEventListener("click", () => {
        this._handleSetAsHome(activeCity);
      });
    }

    if (!(isHomeActive && this._editingLocation)) {
      const statusBits = [];
      if (isLoading) statusBits.push("Updating…");
      else if (errorMsg) statusBits.push(errorMsg);
      else if (wx.isOfflineFallback) statusBits.push(location ? "Offline preview" : "Preview · Set your city");
      else if (wx.fetchedAt && typeof this.view?._wxAgo === "function") {
        statusBits.push(`Updated ${this.view._wxAgo(wx.fetchedAt)}`);
      }
      if (statusBits.length > 0) {
        locBlock.createSpan({
          cls: `at-wx-studio-status-pill${wx.isOfflineFallback || errorMsg ? " is-muted" : ""}`,
          text: statusBits.join(" · "),
        });
      }
    }

    const topActs = options.createDiv({ cls: "at-wx-studio-top-acts" });
    const unitSeg = topActs.createDiv({
      cls: "at-wx-studio-unit-seg",
      attr: { role: "group", "aria-label": "Temperature unit" },
    });
    for (const u of ["C", "F"]) {
      const active = unit === u;
      const ub = unitSeg.createEl("button", {
        cls: active ? "is-active" : "",
        text: `°${u}`,
        attr: {
          type: "button",
          "data-wx-unit": u,
          "aria-pressed": active ? "true" : "false",
        },
      });
      ub.addEventListener("click", async () => {
        if (unit === u) return;
        s.weatherUnits = u;
        this.opts.units = u;
        await this.view?.plugin?.saveSettings?.();
        this._render();
        this._refreshHostViews();
      });
    }

    const refBtn = topActs.createEl("button", {
      cls: `at-wx-studio-ref-btn${isLoading ? " is-busy" : ""}`,
      attr: { type: "button", title: "Refresh forecast", "aria-label": "Refresh forecast", "data-action": "wx-studio-refresh" },
    });
    setAtButtonContent(refBtn, "sync", "Refresh", { size: 12.5 });
    refBtn.disabled = isLoading || !location;
    refBtn.addEventListener("click", () => {
      if (isHomeActive) {
        this._refreshForecast(location, { regeocode: false });
      } else {
        this._refreshCityForecast(activeCity, { force: true });
      }
    });

    if (isLoading || errorMsg || wx.isOfflineFallback) {
      wrap.createDiv({ cls: "at-wx-header-notice", text: isLoading ? "Updating forecast…" : errorMsg || (location ? "Offline preview" : "Choose a location for live weather") });
    }

    // 2. Editorial Atmospheric Hero Summary
    const hero = wrap.createDiv({ cls: "at-wx-studio-hero", attr: { "data-wx-cond": desc.kind } });
    const heroLeft = hero.createDiv({ cls: "at-wx-studio-hero-left" });
    const heroIconWrap = heroLeft.createDiv({ cls: "at-wx-studio-hero-icon" });
    mountAtIcon(heroIconWrap, desc.icon, { size: 36, accent: true });
    const heroTempGrp = heroLeft.createDiv({ cls: "at-wx-studio-hero-temp-grp" });
    heroTempGrp.createDiv({ cls: "at-wx-studio-temp", text: this._formatTemp(wx.tempC, unit) });
    const condRow = heroTempGrp.createDiv({ cls: "at-wx-studio-cond-row" });
    mountAtIcon(condRow, desc.icon, { size: 14, accent: true });
    condRow.createSpan({ cls: "at-wx-studio-cond-lbl", text: desc.label });

    const heroRight = hero.createDiv({ cls: "at-wx-studio-hero-right" });
    const hlRow = heroRight.createDiv({ cls: "at-wx-studio-hl-row" });
    hlRow.createSpan({ cls: "at-wx-studio-hl-pill", text: `H ${this._formatTemp(wx.highC, unit)}` });
    hlRow.createSpan({ cls: "at-wx-studio-hl-pill is-low", text: `L ${this._formatTemp(wx.lowC, unit)}` });
    if (Number.isFinite(Number(wx.feelsLikeC))) {
      heroRight.createDiv({
        cls: "at-wx-studio-feels",
        text: `Feels like ${this._formatTemp(wx.feelsLikeC, unit)}`,
      });
    }
    const curPrecip = Array.isArray(wx.hourly24) && wx.hourly24[0] ? wx.hourly24[0].precipPct : 0;
    if (curPrecip > 0) {
      const rainHint = heroRight.createDiv({ cls: "at-wx-studio-rain-hint" });
      mountAtIcon(rainHint, "cloud-rain", { size: 12.5, accent: true });
      rainHint.createSpan({ text: `${curPrecip}% chance of rain` });
    }

    // 3. Interactive 24-Hour Temperature & Rain Curve (SVG)
    const hourlyCard = wrap.createDiv({ cls: "at-wx-studio-card at-wx-studio-hourly-card" });
    const hourlyHead = hourlyCard.createDiv({ cls: "at-wx-studio-card-head" });
    const hHeadLeft = hourlyHead.createDiv({ cls: "at-wx-studio-card-title-grp" });
    mountAtIcon(hHeadLeft, "clock", { size: 13, accent: true });
    hHeadLeft.createSpan({ cls: "at-wx-studio-card-title", text: "24-HOUR FORECAST" });
    const scrubReadout = hourlyHead.createSpan({ cls: "at-wx-studio-scrub-readout" });

    const hourly24 = Array.isArray(wx.hourly24) ? wx.hourly24.slice(0, 24) : [];
    const geom = CORE.computeWeatherHourlyCurveGeometry(hourly24, unit, 580, 116);
    const activeIdx = Math.max(0, Math.min(geom.points.length - 1, this._activeHourIdx || 0));

    const updateScrubReadout = (idx) => {
      const pt = geom.points[idx];
      if (!pt) {
        scrubReadout.setText("");
        return;
      }
      const pDesc = CORE.weatherCodeToAtelierIcon(pt.code, pt.isDay);
      const tLbl = this._formatHourTick(pt.time, idx === 0);
      const rainTxt = pt.precipPct > 0 ? ` · ${pt.precipPct}% rain` : "";
      scrubReadout.setText(`${tLbl} · ${pt.tempDisplay} · ${pDesc.label}${rainTxt}`);
    };
    updateScrubReadout(activeIdx);

    const chartHost = hourlyCard.createDiv({ cls: "at-wx-studio-chart-host" });
    if (geom.points.length >= 2) {
      const SVG_NS = typeof AT_SVG_NS === "string" ? AT_SVG_NS : "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("xmlns", SVG_NS);
      svg.setAttribute("viewBox", `0 0 ${geom.width} ${geom.height}`);
      svg.setAttribute("class", "at-wx-studio-curve-svg");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "24-hour temperature and precipitation curve");

      const defs = document.createElementNS(SVG_NS, "defs");
      const gradId = `at-wx-area-${Date.now().toString(36)}`;
      const grad = document.createElementNS(SVG_NS, "linearGradient");
      grad.setAttribute("id", gradId);
      grad.setAttribute("x1", "0");
      grad.setAttribute("y1", "0");
      grad.setAttribute("x2", "0");
      grad.setAttribute("y2", "1");
      const stop1 = document.createElementNS(SVG_NS, "stop");
      stop1.setAttribute("offset", "0%");
      stop1.setAttribute("stop-color", "var(--at-accent, #d9844e)");
      stop1.setAttribute("stop-opacity", "0.34");
      const stop2 = document.createElementNS(SVG_NS, "stop");
      stop2.setAttribute("offset", "100%");
      stop2.setAttribute("stop-color", "var(--at-accent, #d9844e)");
      stop2.setAttribute("stop-opacity", "0.0");
      grad.appendChild(stop1);
      grad.appendChild(stop2);
      defs.appendChild(grad);
      svg.appendChild(defs);

      // Subtle baseline
      const baseLine = document.createElementNS(SVG_NS, "line");
      baseLine.setAttribute("x1", String(geom.padX));
      baseLine.setAttribute("y1", String(geom.baseY));
      baseLine.setAttribute("x2", String(geom.width - geom.padX));
      baseLine.setAttribute("y2", String(geom.baseY));
      baseLine.setAttribute("class", "at-wx-curve-axis");
      svg.appendChild(baseLine);

      // Precipitation probability bars along base
      const barW = Math.max(4, Math.min(12, Math.floor((geom.width - geom.padX * 2) / geom.points.length) - 6));
      for (const pt of geom.points) {
        if (pt.precipPct < 5) continue;
        const barH = Math.max(3, Math.round((pt.precipPct / 100) * 34));
        const rect = document.createElementNS(SVG_NS, "rect");
        rect.setAttribute("x", String(Math.round((pt.x - barW / 2) * 10) / 10));
        rect.setAttribute("y", String(geom.baseY - barH));
        rect.setAttribute("width", String(barW));
        rect.setAttribute("height", String(barH));
        rect.setAttribute("rx", "2");
        rect.setAttribute("class", "at-wx-curve-rain-bar");
        svg.appendChild(rect);
      }

      // Area fill + smooth curve stroke
      const areaEl = document.createElementNS(SVG_NS, "path");
      areaEl.setAttribute("d", geom.areaPath);
      areaEl.setAttribute("fill", `url(#${gradId})`);
      svg.appendChild(areaEl);

      const lineEl = document.createElementNS(SVG_NS, "path");
      lineEl.setAttribute("d", geom.linePath);
      lineEl.setAttribute("class", "at-wx-curve-stroke");
      svg.appendChild(lineEl);

      // Active scrubber vertical guide + focus dot
      const guideLine = document.createElementNS(SVG_NS, "line");
      guideLine.setAttribute("class", "at-wx-curve-guide");
      svg.appendChild(guideLine);

      const activeHalo = document.createElementNS(SVG_NS, "circle");
      activeHalo.setAttribute("r", "7");
      activeHalo.setAttribute("class", "at-wx-curve-dot-halo");
      svg.appendChild(activeHalo);

      const activeDot = document.createElementNS(SVG_NS, "circle");
      activeDot.setAttribute("r", "3.8");
      activeDot.setAttribute("class", "at-wx-curve-dot");
      svg.appendChild(activeDot);

      const moveMarker = (idx) => {
        const pt = geom.points[idx];
        if (!pt) return;
        this._activeHourIdx = idx;
        guideLine.setAttribute("x1", String(pt.x));
        guideLine.setAttribute("x2", String(pt.x));
        guideLine.setAttribute("y1", String(pt.y));
        guideLine.setAttribute("y2", String(geom.baseY));
        activeHalo.setAttribute("cx", String(pt.x));
        activeHalo.setAttribute("cy", String(pt.y));
        activeDot.setAttribute("cx", String(pt.x));
        activeDot.setAttribute("cy", String(pt.y));
        updateScrubReadout(idx);
      };
      moveMarker(activeIdx);

      // Key tick labels every 4 hours
      for (let i = 0; i < geom.points.length; i += 4) {
        const pt = geom.points[i];
        const tVal = document.createElementNS(SVG_NS, "text");
        tVal.setAttribute("x", String(pt.x));
        tVal.setAttribute("y", String(Math.max(12, pt.y - 9)));
        tVal.setAttribute("text-anchor", "middle");
        tVal.setAttribute("class", "at-wx-curve-temp-lbl");
        tVal.textContent = pt.tempDisplay;
        svg.appendChild(tVal);

        const xLbl = document.createElementNS(SVG_NS, "text");
        xLbl.setAttribute("x", String(pt.x));
        xLbl.setAttribute("y", String(geom.height - 7));
        xLbl.setAttribute("text-anchor", "middle");
        xLbl.setAttribute("class", "at-wx-curve-time-lbl");
        xLbl.textContent = this._formatHourTick(pt.time, i === 0);
        svg.appendChild(xLbl);
      }

      // Interactive pointer hover/tap zones
      const hitW = (geom.width - geom.padX * 2) / Math.max(1, geom.points.length - 1);
      for (const pt of geom.points) {
        const hit = document.createElementNS(SVG_NS, "rect");
        hit.setAttribute("x", String(Math.max(0, pt.x - hitW / 2)));
        hit.setAttribute("y", "0");
        hit.setAttribute("width", String(Math.max(12, hitW)));
        hit.setAttribute("height", String(geom.height));
        hit.setAttribute("fill", "transparent");
        hit.setAttribute("class", "at-wx-curve-hit");
        hit.addEventListener("pointerenter", () => moveMarker(pt.index));
        hit.addEventListener("click", () => moveMarker(pt.index));
        svg.appendChild(hit);
      }

      chartHost.appendChild(svg);

      // Compact 6-slot tactile hourly pill strip below SVG
      const strip = hourlyCard.createDiv({ cls: "at-wx-studio-hour-strip" });
      for (let i = 0; i < geom.points.length; i += 4) {
        const pt = geom.points[i];
        const pDesc = CORE.weatherCodeToAtelierIcon(pt.code, pt.isDay);
        const pill = strip.createEl("button", {
          cls: `at-wx-studio-hour-pill${i === activeIdx ? " is-active" : ""}`,
          attr: { type: "button" },
        });
        pill.createSpan({ cls: "at-wx-studio-hour-time", text: this._formatHourTick(pt.time, i === 0) });
        mountAtIcon(pill, pDesc.icon, { size: 13.5, accent: pDesc.kind === "sun" || pDesc.kind === "partly" });
        pill.createSpan({ cls: "at-wx-studio-hour-temp", text: pt.tempDisplay });
        if (pt.precipPct >= 15) {
          pill.createSpan({ cls: "at-wx-studio-hour-rain", text: `${pt.precipPct}%` });
        }
        pill.addEventListener("click", () => {
          strip.querySelectorAll(".at-wx-studio-hour-pill").forEach((el) => el.classList.remove("is-active"));
          pill.classList.add("is-active");
          moveMarker(pt.index);
        });
      }
    }

    // 4. Lower 2-Column Studio Grid: 7-Day Forecast + 4-Card Conditions Grid
    const lowerGrid = wrap.createDiv({ cls: "at-wx-studio-lower" });

    // 4A. 7-Day Forecast with Apple-style proportional temperature range bars
    const dailyCard = lowerGrid.createDiv({ cls: "at-wx-studio-card at-wx-studio-daily-card" });
    const dHead = dailyCard.createDiv({ cls: "at-wx-studio-card-head" });
    const dTitleGrp = dHead.createDiv({ cls: "at-wx-studio-card-title-grp" });
    mountAtIcon(dTitleGrp, "calendar", { size: 13, accent: true });
    dTitleGrp.createSpan({ cls: "at-wx-studio-card-title", text: "7-DAY FORECAST" });

    const daily7 = Array.isArray(wx.daily7) ? wx.daily7.slice(0, 7) : [];
    const globalMin = daily7.length > 0 ? Math.min(...daily7.map((d) => Number(d.lowC))) : 0;
    const globalMax = daily7.length > 0 ? Math.max(...daily7.map((d) => Number(d.highC))) : 1;
    const globalSpan = Math.max(1, globalMax - globalMin);

    const dayList = dailyCard.createDiv({ cls: "at-wx-studio-day-list" });
    daily7.forEach((d, idx) => {
      const dInfo = CORE.weatherCodeToAtelierIcon(d.code, 1);
      const row = dayList.createDiv({ cls: `at-wx-studio-day-row${idx === 0 ? " is-today" : ""}` });
      row.createSpan({ cls: "at-wx-studio-day-name", text: this._formatDayLabel(d.date, idx) });

      const icoCol = row.createDiv({ cls: "at-wx-studio-day-ico" });
      mountAtIcon(icoCol, dInfo.icon, { size: 14, accent: dInfo.kind === "sun" || dInfo.kind === "partly" });
      if (d.precipPct >= 15) {
        icoCol.createSpan({ cls: "at-wx-studio-day-rain", text: `${d.precipPct}%` });
      }

      row.createSpan({ cls: "at-wx-studio-day-low", text: this._formatTemp(d.lowC, unit) });

      const barTrack = row.createDiv({ cls: "at-wx-studio-range-track" });
      const leftPct = Math.max(0, Math.min(92, ((Number(d.lowC) - globalMin) / globalSpan) * 100));
      const widthPct = Math.max(8, Math.min(100 - leftPct, ((Number(d.highC) - Number(d.lowC)) / globalSpan) * 100));
      const barFill = barTrack.createDiv({ cls: "at-wx-studio-range-fill" });
      barFill.style.left = `${leftPct.toFixed(1)}%`;
      barFill.style.width = `${widthPct.toFixed(1)}%`;

      if (idx === 0 && Number.isFinite(Number(wx.tempC))) {
        const nowPct = Math.max(2, Math.min(98, ((Number(wx.tempC) - globalMin) / globalSpan) * 100));
        const nowDot = barTrack.createSpan({ cls: "at-wx-studio-range-now" });
        nowDot.style.left = `${nowPct.toFixed(1)}%`;
      }

      row.createSpan({ cls: "at-wx-studio-day-high", text: this._formatTemp(d.highC, unit) });
    });

    // 4B. Conditions Grid (UV Index, Humidity, Wind, Sunrise/Sunset)
    const condGrid = lowerGrid.createDiv({ cls: "at-wx-studio-cond-grid" });

    // UV Index tile
    const uvVal = Number.isFinite(Number(wx.uvMax)) ? Math.round(Number(wx.uvMax) * 10) / 10 : null;
    const uvMeta =
      uvVal === null
        ? { label: "Unavailable", pct: 0 }
        : uvVal < 3
        ? { label: "Low", pct: Math.round((uvVal / 11) * 100) }
        : uvVal < 6
        ? { label: "Moderate", pct: Math.round((uvVal / 11) * 100) }
        : uvVal < 8
        ? { label: "High", pct: Math.round((uvVal / 11) * 100) }
        : { label: "Very High", pct: Math.min(100, Math.round((uvVal / 11) * 100)) };
    const uvCard = condGrid.createDiv({ cls: "at-wx-studio-metric-card" });
    const uvHead = uvCard.createDiv({ cls: "at-wx-studio-metric-head" });
    mountAtIcon(uvHead, "sun-horizon", { size: 13, accent: true });
    uvHead.createSpan({ text: "UV INDEX" });
    uvCard.createDiv({ cls: "at-wx-studio-metric-val", text: uvVal !== null ? String(Math.round(uvVal)) : "—" });
    uvCard.createDiv({ cls: "at-wx-studio-metric-sub", text: uvMeta.label });
    const uvBar = uvCard.createDiv({ cls: "at-wx-studio-uv-bar" });
    const uvMarker = uvBar.createSpan({ cls: "at-wx-studio-uv-dot" });
    uvMarker.style.left = `${Math.max(4, Math.min(96, uvMeta.pct))}%`;

    // Humidity tile
    const humVal = Number.isFinite(Number(wx.humidityPct)) ? Math.round(Number(wx.humidityPct)) : null;
    const humNote = humVal === null ? "—" : humVal < 35 ? "Dry air" : humVal <= 65 ? "Comfortable" : "Humid";
    const humCard = condGrid.createDiv({ cls: "at-wx-studio-metric-card" });
    const humHead = humCard.createDiv({ cls: "at-wx-studio-metric-head" });
    mountAtIcon(humHead, "droplets", { size: 13, accent: true });
    humHead.createSpan({ text: "HUMIDITY" });
    humCard.createDiv({ cls: "at-wx-studio-metric-val", text: humVal !== null ? `${humVal}%` : "—" });
    humCard.createDiv({ cls: "at-wx-studio-metric-sub", text: humNote });
    const humTrack = humCard.createDiv({ cls: "at-wx-studio-meter-track" });
    const humFill = humTrack.createDiv({ cls: "at-wx-studio-meter-fill" });
    humFill.style.width = `${Math.max(4, Math.min(100, humVal ?? 0))}%`;

    // Wind tile
    const windKmh = Number.isFinite(Number(wx.windKmh)) ? Number(wx.windKmh) : null;
    const windVal = windKmh !== null ? (unit === "F" ? Math.round(windKmh * 0.621371) : Math.round(windKmh)) : null;
    const windUnit = unit === "F" ? "mph" : "km/h";
    const windNote =
      windKmh === null ? "—" : windKmh < 10 ? "Calm breeze" : windKmh < 24 ? "Light wind" : windKmh < 40 ? "Breezy" : "Strong wind";
    const windCard = condGrid.createDiv({ cls: "at-wx-studio-metric-card" });
    const windHead = windCard.createDiv({ cls: "at-wx-studio-metric-head" });
    mountAtIcon(windHead, "wind", { size: 13, accent: true });
    windHead.createSpan({ text: "WIND" });
    const windValRow = windCard.createDiv({ cls: "at-wx-studio-metric-val" });
    windValRow.createSpan({ text: windVal !== null ? String(windVal) : "—" });
    if (windVal !== null) windValRow.createSpan({ cls: "at-wx-studio-metric-unit", text: ` ${windUnit}` });
    windCard.createDiv({
      cls: "at-wx-studio-metric-sub",
      text: Number.isFinite(Number(wx.pressureHpa)) ? `${windNote} · ${Math.round(Number(wx.pressureHpa))} hPa` : windNote,
    });

    // Sunrise & Sunset tile
    const sunCard = condGrid.createDiv({ cls: "at-wx-studio-metric-card at-wx-studio-sun-card" });
    const sunHead = sunCard.createDiv({ cls: "at-wx-studio-metric-head" });
    mountAtIcon(sunHead, "sunrise", { size: 13, accent: true });
    sunHead.createSpan({ text: "SUNRISE & SUNSET" });
    const sunRows = sunCard.createDiv({ cls: "at-wx-studio-sun-rows" });
    const srRow = sunRows.createDiv({ cls: "at-wx-studio-sun-row" });
    mountAtIcon(srRow, "sunrise", { size: 13, accent: true });
    srRow.createSpan({ cls: "at-wx-studio-sun-lbl", text: "Sunrise" });
    srRow.createSpan({ cls: "at-wx-studio-sun-val", text: this._formatTime(wx.sunrise) });
    const ssRow = sunRows.createDiv({ cls: "at-wx-studio-sun-row" });
    mountAtIcon(ssRow, "sunset", { size: 13 });
    ssRow.createSpan({ cls: "at-wx-studio-sun-lbl", text: "Sunset" });
    ssRow.createSpan({ cls: "at-wx-studio-sun-val", text: this._formatTime(wx.sunset) });
  }
}
