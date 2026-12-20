/* ==========================================================================
   THE ATELIER — Interactive Time & World Clock Studio Modal
   (03k-time-studio-modal.js)
   Apple Clock / Mercury / Linear inspired editorial time studio:
   - Multi-zone top pill strip (Local + saved world clocks + inline searchable IANA picker)
   - Precision animated SVG analog + 24h orbital dial + tabular digital readout
   - Interactive 24-hour SVG Solar & World Overlap Scrubber (scrub any hour across all zones)
   - World Clock comparison matrix with relative offsets, day deltas & work/sleep badges
   - 4-card Temporal Telemetry Grid (Day Progress, Week & Year, Daylight & Solar, Timestamps & Timer)
   - Zero innerHTML · Pure DOM / SVG NS · Dark Noir & Warm Parchment parity
   ========================================================================== */

(function extendCoreWithTimeStudio() {
  const CURATED_TIME_ZONES = [
    { label: "New York", region: "Americas", timeZone: "America/New_York", aliases: "nyc est edt eastern" },
    { label: "Chicago", region: "Americas", timeZone: "America/Chicago", aliases: "cst cdt central" },
    { label: "Denver", region: "Americas", timeZone: "America/Denver", aliases: "mst mdt mountain" },
    { label: "Los Angeles", region: "Americas", timeZone: "America/Los_Angeles", aliases: "la sf san francisco pst pdt pacific" },
    { label: "Toronto", region: "Americas", timeZone: "America/Toronto", aliases: "canada est" },
    { label: "São Paulo", region: "Americas", timeZone: "America/Sao_Paulo", aliases: "brazil brt" },
    { label: "London", region: "Europe", timeZone: "Europe/London", aliases: "uk gmt bst" },
    { label: "Paris", region: "Europe", timeZone: "Europe/Paris", aliases: "france cet cest" },
    { label: "Berlin", region: "Europe", timeZone: "Europe/Berlin", aliases: "germany cet cest" },
    { label: "Zurich", region: "Europe", timeZone: "Europe/Zurich", aliases: "switzerland cet" },
    { label: "Stockholm", region: "Europe", timeZone: "Europe/Stockholm", aliases: "sweden cet" },
    { label: "Istanbul", region: "Europe", timeZone: "Europe/Istanbul", aliases: "turkey trt" },
    { label: "Dubai", region: "Middle East", timeZone: "Asia/Dubai", aliases: "uae gst" },
    { label: "Mumbai", region: "Asia", timeZone: "Asia/Kolkata", aliases: "india delhi bengaluru ist" },
    { label: "Bangkok", region: "Asia", timeZone: "Asia/Bangkok", aliases: "thailand ict" },
    { label: "Singapore", region: "Asia", timeZone: "Asia/Singapore", aliases: "sgt" },
    { label: "Shanghai", region: "Asia", timeZone: "Asia/Shanghai", aliases: "beijing china cst" },
    { label: "Tokyo", region: "Asia", timeZone: "Asia/Tokyo", aliases: "japan jst" },
    { label: "Seoul", region: "Asia", timeZone: "Asia/Seoul", aliases: "korea kst" },
    { label: "Sydney", region: "Oceania", timeZone: "Australia/Sydney", aliases: "australia aest aedt" },
    { label: "Auckland", region: "Oceania", timeZone: "Pacific/Auckland", aliases: "new zealand nzst" },
    { label: "UTC", region: "Universal", timeZone: "UTC", aliases: "gmt zulu coordinated universal" },
  ];

  function getLocalTimeZoneId() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && typeof tz === "string") return tz;
    } catch (_) {}
    return "UTC";
  }

  function friendlyZoneName(timeZone) {
    const raw = String(timeZone || "").trim();
    if (!raw) return "Local";
    if (raw === "UTC" || raw === "Etc/UTC") return "UTC";
    const found = CURATED_TIME_ZONES.find((z) => z.timeZone.toLowerCase() === raw.toLowerCase());
    if (found) return found.label;
    const tail = raw.split("/").pop() || raw;
    return tail.replace(/_/g, " ");
  }

  function isValidTimeZone(timeZone) {
    const tz = String(timeZone || "").trim();
    if (!tz) return false;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
      return true;
    } catch (_) {
      return false;
    }
  }

  function getTimeStudioZoneCatalog() {
    const seen = new Set();
    const out = [];
    for (const item of CURATED_TIME_ZONES) {
      if (!isValidTimeZone(item.timeZone)) continue;
      seen.add(item.timeZone.toLowerCase());
      out.push({
        label: item.label,
        region: item.region,
        timeZone: item.timeZone,
        aliases: item.aliases || "",
        curated: true,
      });
    }
    try {
      if (typeof Intl.supportedValuesOf === "function") {
        const all = Intl.supportedValuesOf("timeZone");
        for (const tz of all) {
          if (!tz || seen.has(tz.toLowerCase())) continue;
          seen.add(tz.toLowerCase());
          const parts = tz.split("/");
          out.push({
            label: friendlyZoneName(tz),
            region: parts.length > 1 ? parts[0].replace(/_/g, " ") : "Global",
            timeZone: tz,
            aliases: tz.toLowerCase().replace(/[/_]/g, " "),
            curated: false,
          });
        }
      }
    } catch (_) {}
    return out;
  }

  function computeOffsetMinutes(date, timeZone) {
    const dt = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    const tz = String(timeZone || "").trim() || getLocalTimeZoneId();
    try {
      const dtf = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
      const parts = dtf.formatToParts(dt);
      const map = {};
      for (const p of parts) {
        if (p.type !== "literal") map[p.type] = p.value;
      }
      let hr = Number(map.hour);
      if (hr === 24) hr = 0;
      const asUtc = Date.UTC(
        Number(map.year),
        Number(map.month) - 1,
        Number(map.day),
        hr,
        Number(map.minute),
        Number(map.second)
      );
      const baseUtc = Math.floor(dt.getTime() / 1000) * 1000;
      return Math.round((asUtc - baseUtc) / 60000);
    } catch (_) {
      return -dt.getTimezoneOffset();
    }
  }

  function formatUtcOffsetLabel(offsetMinutes) {
    const mins = Math.round(Number(offsetMinutes) || 0);
    if (mins === 0) return "UTC+0";
    const sign = mins > 0 ? "+" : "-";
    const abs = Math.abs(mins);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${String(m).padStart(2, "0")}`;
  }

  function formatRelativeOffset(targetOffsetMin, baseOffsetMin) {
    const diff = Math.round((Number(targetOffsetMin) || 0) - (Number(baseOffsetMin) || 0));
    if (diff === 0) return "Same time";
    const sign = diff > 0 ? "+" : "-";
    const abs = Math.abs(diff);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    const span = m === 0 ? `${h}h` : h === 0 ? `${m}m` : `${h}h ${m}m`;
    return `${sign}${span} ${diff > 0 ? "ahead" : "behind"}`;
  }

  function formatRelativeOffsetShort(targetOffsetMin, baseOffsetMin) {
    const diff = Math.round((Number(targetOffsetMin) || 0) - (Number(baseOffsetMin) || 0));
    if (diff === 0) return "Local";
    const sign = diff > 0 ? "+" : "-";
    const abs = Math.abs(diff);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m === 0 ? `${sign}${h}h` : `${sign}${h}:${String(m).padStart(2, "0")}`;
  }

  function formatDayDelta(targetIsoDate, baseIsoDate) {
    if (!targetIsoDate || !baseIsoDate || targetIsoDate === baseIsoDate) return "Today";
    const t = Date.parse(`${targetIsoDate}T00:00:00Z`);
    const b = Date.parse(`${baseIsoDate}T00:00:00Z`);
    if (!Number.isFinite(t) || !Number.isFinite(b)) return "";
    const days = Math.round((t - b) / 86400000);
    if (days === 1) return "Tomorrow";
    if (days === -1) return "Yesterday";
    if (days > 1) return `+${days}d`;
    if (days < -1) return `${days}d`;
    return "Today";
  }

  function formatZoneClockParts(date, timeZone, use24h = false, showSeconds = true) {
    const dt = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    const tz = String(timeZone || "").trim() || getLocalTimeZoneId();
    try {
      const numFmt = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
      const numParts = {};
      for (const p of numFmt.formatToParts(dt)) {
        if (p.type !== "literal") numParts[p.type] = p.value;
      }
      let h24 = Number(numParts.hour);
      if (h24 === 24) h24 = 0;
      const min = String(numParts.minute || "00").padStart(2, "0");
      const sec = String(numParts.second || "00").padStart(2, "0");
      const isoDate = `${numParts.year}-${numParts.month}-${numParts.day}`;

      const dispHour = use24h ? String(h24).padStart(2, "0") : String(h24 % 12 || 12);
      const period = use24h ? "" : h24 >= 12 ? "PM" : "AM";
      const hm = `${dispHour}:${min}`;
      const fullTime = showSeconds ? `${hm}:${sec}${period ? ` ${period}` : ""}` : `${hm}${period ? ` ${period}` : ""}`;

      const labelFmt = new Intl.DateTimeFormat(undefined, {
        timeZone: tz,
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
      const shortDateFmt = new Intl.DateTimeFormat(undefined, {
        timeZone: tz,
        weekday: "short",
        month: "short",
        day: "numeric",
      });

      let tzAbbr = "";
      try {
        const abbrFmt = new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          timeZoneName: "short",
        });
        const abbrPart = abbrFmt.formatToParts(dt).find((p) => p.type === "timeZoneName");
        tzAbbr = abbrPart ? abbrPart.value : "";
      } catch (_) {}

      const offsetMinutes = computeOffsetMinutes(dt, tz);
      return {
        valid: true,
        timeZone: tz,
        hm,
        seconds: sec,
        period,
        fullTime,
        hour24: h24,
        minute: Number(min),
        second: Number(sec),
        isoDate,
        longDate: labelFmt.format(dt),
        shortDate: shortDateFmt.format(dt),
        tzAbbr,
        offsetMinutes,
        offsetLabel: formatUtcOffsetLabel(offsetMinutes),
      };
    } catch (_) {
      return {
        valid: false,
        timeZone: tz,
        hm: "--:--",
        seconds: "00",
        period: "",
        fullTime: "--:--",
        hour24: 0,
        minute: 0,
        second: 0,
        isoDate: "",
        longDate: "",
        shortDate: "",
        tzAbbr: "",
        offsetMinutes: 0,
        offsetLabel: "UTC+0",
      };
    }
  }

  function classifyCircadianPhase(hour24) {
    const h = ((Number(hour24) || 0) % 24 + 24) % 24;
    if (h >= 5 && h < 7) {
      return { id: "dawn", label: "Dawn", icon: "sunrise", windowLabel: "Early morning" };
    }
    if (h >= 7 && h < 12) {
      return { id: "morning", label: "Morning", icon: "sun-horizon", windowLabel: "Work hours" };
    }
    if (h >= 12 && h < 17) {
      return { id: "afternoon", label: "Afternoon", icon: "sun-horizon", windowLabel: "Work hours" };
    }
    if (h >= 17 && h < 20) {
      return { id: "golden", label: "Golden Hour", icon: "sunset", windowLabel: "Evening" };
    }
    if (h >= 20 && h < 23) {
      return { id: "evening", label: "Evening", icon: "moon", windowLabel: "Wind down" };
    }
    return { id: "night", label: "Night", icon: "moon", windowLabel: "Sleeping" };
  }

  function isZoneDstActive(date, timeZone) {
    const dt = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    const yr = dt.getUTCFullYear();
    const jan = computeOffsetMinutes(new Date(Date.UTC(yr, 0, 1, 12, 0, 0)), timeZone);
    const jul = computeOffsetMinutes(new Date(Date.UTC(yr, 6, 1, 12, 0, 0)), timeZone);
    if (jan === jul) return { observesDst: false, isDst: false };
    const cur = computeOffsetMinutes(dt, timeZone);
    return { observesDst: true, isDst: cur === Math.max(jan, jul) };
  }

  function computeTemporalTelemetry(date, timeZone, weatherCache = null) {
    const dt = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    const parts = formatZoneClockParts(dt, timeZone, true, true);
    const minsToday = parts.hour24 * 60 + parts.minute + parts.second / 60;
    const dayPct = Math.max(0, Math.min(100, (minsToday / 1440) * 100));
    const remMins = Math.max(0, Math.round(1440 - minsToday));
    const remH = Math.floor(remMins / 60);
    const remM = remMins % 60;

    // Calendar date in target zone
    const [y, m, d] = (parts.isoDate || "").split("-").map(Number);
    const utcMid = Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)
      ? new Date(Date.UTC(y, m - 1, d))
      : new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));

    const yr = utcMid.getUTCFullYear();
    const startOfYear = Date.UTC(yr, 0, 1);
    const endOfYear = Date.UTC(yr + 1, 0, 1);
    const daysInYear = Math.round((endOfYear - startOfYear) / 86400000);
    const dayOfYear = Math.floor((utcMid.getTime() - startOfYear) / 86400000) + 1;
    const yearPct = Math.max(0, Math.min(100, (dayOfYear / daysInYear) * 100));
    const quarter = Math.floor(utcMid.getUTCMonth() / 3) + 1;

    // ISO week number
    const isoTarget = new Date(utcMid.getTime());
    const dayNum = isoTarget.getUTCDay() || 7;
    isoTarget.setUTCDate(isoTarget.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(isoTarget.getUTCFullYear(), 0, 1));
    const isoWeek = Math.ceil(((isoTarget - yearStart) / 86400000 + 1) / 7);

    // Optional solar info from weatherCache when viewing local zone
    let sunrise = "";
    let sunset = "";
    let daylightText = "";
    if (weatherCache && typeof weatherCache === "object" && weatherCache.sunrise && weatherCache.sunset) {
      const srMatch = String(weatherCache.sunrise).match(/(?:T|\s|^)(\d{1,2}):(\d{2})/);
      const ssMatch = String(weatherCache.sunset).match(/(?:T|\s|^)(\d{1,2}):(\d{2})/);
      if (srMatch && ssMatch) {
        sunrise = `${srMatch[1].padStart(2, "0")}:${srMatch[2]}`;
        sunset = `${ssMatch[1].padStart(2, "0")}:${ssMatch[2]}`;
        const srMin = Number(srMatch[1]) * 60 + Number(srMatch[2]);
        const ssMin = Number(ssMatch[1]) * 60 + Number(ssMatch[2]);
        if (ssMin > srMin) {
          const dl = ssMin - srMin;
          daylightText = `${Math.floor(dl / 60)}h ${dl % 60}m daylight`;
        }
      }
    }

    const dst = isZoneDstActive(dt, timeZone);

    return {
      dayPct,
      dayRemainingLabel: `${remH}h ${remM}m left today`,
      isoWeek,
      dayOfYear,
      daysInYear,
      yearPct,
      quarter,
      dst,
      unixSeconds: Math.floor(dt.getTime() / 1000),
      isoUtc: dt.toISOString().replace(/\.\d{3}Z$/, "Z"),
      sunrise,
      sunset,
      daylightText,
    };
  }

  function normalizeTimeStudioZoneEntry(entry) {
    if (!entry || typeof entry !== "object") return null;
    const tz = String(entry.timeZone || entry.timezone || "").trim();
    if (!tz || !isValidTimeZone(tz)) return null;
    const label = String(entry.label || "").trim() || friendlyZoneName(tz);
    return { label, timeZone: tz };
  }

  Object.assign(CORE, {
    CURATED_TIME_ZONES,
    getLocalTimeZoneId,
    friendlyZoneName,
    isValidTimeZone,
    getTimeStudioZoneCatalog,
    computeOffsetMinutes,
    formatUtcOffsetLabel,
    formatRelativeOffset,
    formatRelativeOffsetShort,
    formatDayDelta,
    formatZoneClockParts,
    classifyCircadianPhase,
    isZoneDstActive,
    computeTemporalTelemetry,
    normalizeTimeStudioZoneEntry,
  });
})();

class AtelierTimeStudioModal extends Modal {
  constructor(app, view, opts = {}) {
    super(app);
    this.view = view;
    this.opts = opts && typeof opts === "object" ? opts : {};
    this._activeZoneKey = "local";
    this._scrubMinutes = 0; // 0 = live now; -720..+720 offset in minutes
    this._addingZone = false;
    this._zoneSearchQuery = "";
    this._clockTimer = null;
    this._liveRefs = null;
    this._copiedKey = "";
    this._copiedTimer = null;
  }

  _getSettings() {
    return this.view?.plugin?.settings || {};
  }

  _resolveUse24h() {
    const s = this._getSettings();
    const raw =
      this.opts.format && this.opts.format !== "auto"
        ? this.opts.format
        : s.clockFormat && s.clockFormat !== "auto"
        ? s.clockFormat
        : s.timeFormat || "12h";
    return String(raw).toLowerCase() === "24h";
  }

  _resolveShowSeconds() {
    const s = this._getSettings();
    return s.timeStudioShowSeconds !== false;
  }

  _getLocalZone() {
    const tz = CORE.getLocalTimeZoneId();
    return {
      key: "local",
      isLocal: true,
      label: CORE.friendlyZoneName(tz),
      timeZone: tz,
    };
  }

  _getSavedZones() {
    const s = this._getSettings();
    const localTz = CORE.getLocalTimeZoneId().toLowerCase();
    const raw = Array.isArray(s.timeStudioZones) ? s.timeStudioZones : [];
    const out = [];
    const seen = new Set([localTz]);

    for (let idx = 0; idx < raw.length; idx++) {
      const norm = CORE.normalizeTimeStudioZoneEntry(raw[idx]);
      if (!norm) continue;
      const tzLow = norm.timeZone.toLowerCase();
      if (seen.has(tzLow)) continue;
      seen.add(tzLow);
      out.push({
        key: `tz:${norm.timeZone}`,
        isLocal: false,
        label: norm.label,
        timeZone: norm.timeZone,
        rawIndex: idx,
      });
    }

    // Surface configured clockSecondZone if not already in saved zones
    const secTz = String(s.clockSecondZone || "").trim();
    if (secTz && CORE.isValidTimeZone(secTz) && !seen.has(secTz.toLowerCase())) {
      seen.add(secTz.toLowerCase());
      out.unshift({
        key: `tz:${secTz}`,
        isLocal: false,
        isPinnedSecond: true,
        label: String(s.clockSecondLabel || "").trim() || CORE.friendlyZoneName(secTz),
        timeZone: secTz,
        rawIndex: -1,
      });
    }

    return out;
  }

  _getActiveZone() {
    const local = this._getLocalZone();
    if (this._activeZoneKey === "local") return local;
    const found = this._getSavedZones().find((z) => z.key === this._activeZoneKey);
    if (found) return found;
    this._activeZoneKey = "local";
    return local;
  }

  _getEffectiveDate() {
    const now = Date.now();
    return new Date(now + this._scrubMinutes * 60000);
  }

  _formatScrubOffset(mins) {
    const m = Math.round(Number(mins) || 0);
    if (m === 0) return "Live";
    const sign = m > 0 ? "+" : "-";
    const abs = Math.abs(m);
    const h = Math.floor(abs / 60);
    const rem = abs % 60;
    if (h === 0) return `${sign}${rem}m`;
    if (rem === 0) return `${sign}${h}h`;
    return `${sign}${h}h ${rem}m`;
  }

  async _refreshHostViews() {
    try {
      if (typeof this.view?.render === "function") {
        this.view.render({ preserveScroll: true });
      }
      if (typeof this.view?.plugin?.refreshStatusBar === "function") {
        this.view.plugin.refreshStatusBar();
      }
    } catch (_) {}
  }

  async _addWorldZone(entry) {
    const s = this._getSettings();
    const norm = CORE.normalizeTimeStudioZoneEntry(entry);
    if (!norm) return;
    if (!Array.isArray(s.timeStudioZones)) s.timeStudioZones = [];
    const exists = s.timeStudioZones.some(
      (z) => String(z?.timeZone || "").toLowerCase() === norm.timeZone.toLowerCase()
    );
    if (!exists && norm.timeZone.toLowerCase() !== CORE.getLocalTimeZoneId().toLowerCase()) {
      s.timeStudioZones.push(norm);
      await this.view?.plugin?.saveSettings?.();
    }
    this._activeZoneKey = `tz:${norm.timeZone}`;
    this._addingZone = false;
    this._zoneSearchQuery = "";
    this._render();
  }

  async _removeWorldZone(zone) {
    const s = this._getSettings();
    if (!zone || zone.isLocal) return;
    if (Array.isArray(s.timeStudioZones)) {
      s.timeStudioZones = s.timeStudioZones.filter(
        (z) => String(z?.timeZone || "").toLowerCase() !== zone.timeZone.toLowerCase()
      );
    }
    if (String(s.clockSecondZone || "").toLowerCase() === zone.timeZone.toLowerCase()) {
      s.clockSecondZone = "";
      s.clockSecondLabel = "";
    }
    await this.view?.plugin?.saveSettings?.();
    if (this._activeZoneKey === zone.key) {
      this._activeZoneKey = "local";
    }
    this._render();
    this._refreshHostViews();
  }

  async _pinAsSecondZone(zone) {
    const s = this._getSettings();
    if (!zone || zone.isLocal) return;
    const isAlready = String(s.clockSecondZone || "").toLowerCase() === zone.timeZone.toLowerCase();
    if (isAlready) {
      s.clockSecondZone = "";
      s.clockSecondLabel = "";
    } else {
      s.clockSecondZone = zone.timeZone;
      s.clockSecondLabel = zone.label;
    }
    await this.view?.plugin?.saveSettings?.();
    this._render();
    this._refreshHostViews();
  }

  _copyText(key, text) {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(String(text || ""));
      }
    } catch (_) {}
    this._copiedKey = key;
    if (this._copiedTimer) window.clearTimeout(this._copiedTimer);
    this._copiedTimer = window.setTimeout(() => {
      this._copiedKey = "";
      this._render();
    }, 1600);
    this._render();
  }

  onOpen() {
    const { modalEl } = this;
    modalEl.addClass("atelier-modal", "at-tm-studio-modal");
    if (this.opts.initialZone && CORE.isValidTimeZone(this.opts.initialZone)) {
      const localTz = CORE.getLocalTimeZoneId().toLowerCase();
      if (String(this.opts.initialZone).toLowerCase() !== localTz) {
        this._activeZoneKey = `tz:${this.opts.initialZone}`;
      }
    }
    this._render();
    if (this._clockTimer) window.clearInterval(this._clockTimer);
    this._clockTimer = window.setInterval(() => this._tickLive(), 1000);
  }

  onClose() {
    if (this._clockTimer) {
      window.clearInterval(this._clockTimer);
      this._clockTimer = null;
    }
    if (this._copiedTimer) {
      window.clearTimeout(this._copiedTimer);
      this._copiedTimer = null;
    }
    this._liveRefs = null;
  }

  _tickLive() {
    if (!this._liveRefs) return;
    const refs = this._liveRefs;
    const dt = this._getEffectiveDate();
    const use24h = this._resolveUse24h();
    const showSec = this._resolveShowSeconds();
    const localZone = this._getLocalZone();
    const activeZone = this._getActiveZone();

    const activeParts = CORE.formatZoneClockParts(dt, activeZone.timeZone, use24h, showSec);
    const localParts = CORE.formatZoneClockParts(dt, localZone.timeZone, use24h, showSec);

    if (refs.heroHm) refs.heroHm.setText(activeParts.hm);
    if (refs.heroSec) {
      refs.heroSec.setText(showSec ? `:${activeParts.seconds}` : "");
      refs.heroSec.style.display = showSec ? "" : "none";
    }
    if (refs.heroPeriod) {
      refs.heroPeriod.setText(activeParts.period);
      refs.heroPeriod.style.display = activeParts.period ? "" : "none";
    }
    if (refs.heroDate) refs.heroDate.setText(activeParts.longDate);

    // Update SVG analog hands
    if (refs.hourHand && refs.minHand && refs.secHand) {
      const sec = activeParts.second;
      const min = activeParts.minute + sec / 60;
      const hr = (activeParts.hour24 % 12) + min / 60;
      refs.hourHand.setAttribute("transform", `rotate(${(hr * 30).toFixed(1)} 52 52)`);
      refs.minHand.setAttribute("transform", `rotate(${(min * 6).toFixed(1)} 52 52)`);
      refs.secHand.setAttribute("transform", `rotate(${(sec * 6).toFixed(1)} 52 52)`);
      refs.secHand.style.display = showSec && this._scrubMinutes === 0 ? "" : "none";
    }

    // Update top pill times
    if (Array.isArray(refs.pillTimes)) {
      for (const item of refs.pillTimes) {
        const zp = CORE.formatZoneClockParts(dt, item.timeZone, use24h, false);
        item.el.setText(zp.fullTime);
      }
    }

    // Update world matrix rows
    if (Array.isArray(refs.worldRows)) {
      for (const row of refs.worldRows) {
        const zp = CORE.formatZoneClockParts(dt, row.timeZone, use24h, false);
        const phase = CORE.classifyCircadianPhase(zp.hour24);
        const delta = CORE.formatDayDelta(zp.isoDate, activeParts.isoDate);
        const rel = CORE.formatRelativeOffset(zp.offsetMinutes, activeParts.offsetMinutes);
        row.timeEl.setText(zp.fullTime);
        row.metaEl.setText(`${row.timeZone} · ${rel}${delta && delta !== "Today" ? ` · ${delta}` : ""}`);
        row.badgeEl.setText(phase.windowLabel);
      }
    }

    // Update telemetry live values
    if (refs.unixEl) refs.unixEl.setText(String(Math.floor(dt.getTime() / 1000)));
    if (refs.dayPctEl || refs.dayRemEl || refs.dayFillEl) {
      const tele = CORE.computeTemporalTelemetry(dt, activeZone.timeZone, this._getSettings().weatherCache);
      if (refs.dayPctEl) refs.dayPctEl.setText(`${Math.round(tele.dayPct)}%`);
      if (refs.dayRemEl) refs.dayRemEl.setText(tele.dayRemainingLabel);
      if (refs.dayFillEl) refs.dayFillEl.style.width = `${Math.max(2, Math.min(100, tele.dayPct)).toFixed(1)}%`;
    }

    // Keep local parts referenced for lint cleanliness
    void localParts;
  }

  _renderZonesStrip(wrap, dt, use24h) {
    const localZone = this._getLocalZone();
    const saved = this._getSavedZones();
    const allZones = [localZone, ...saved];

    const zonesWrap = wrap.createDiv({ cls: "at-tm-studio-zones-wrap" });
    const zonesRow = zonesWrap.createDiv({ cls: "at-tm-studio-zones-row" });
    const strip = zonesRow.createDiv({
      cls: "at-tm-studio-zones-strip",
      attr: { role: "tablist", "aria-label": "World clock timezones" },
    });

    const pillTimes = [];
    for (const zone of allZones) {
      const isActive = zone.key === this._activeZoneKey;
      const zp = CORE.formatZoneClockParts(dt, zone.timeZone, use24h, false);
      const phase = CORE.classifyCircadianPhase(zp.hour24);

      const pill = strip.createDiv({
        cls: `at-tm-zone-pill${zone.isLocal ? " is-local" : " is-removable"}${isActive ? " is-active" : ""}`,
        attr: { "data-zone-key": zone.key },
      });

      const mainBtn = pill.createEl("button", {
        cls: "at-tm-zone-pill-main",
        attr: {
          type: "button",
          role: "tab",
          "aria-selected": isActive ? "true" : "false",
          title: `${zone.label} (${zone.timeZone})`,
          "data-action": "tm-studio-select-zone",
        },
      });

      if (zone.isLocal) {
        const homeIco = mainBtn.createSpan({ cls: "at-tm-zone-home-ico", attr: { "aria-hidden": "true" } });
        mountAtIcon(homeIco, "home", { size: 11.5, accent: true });
      } else {
        const phaseIco = mainBtn.createSpan({ cls: "at-tm-zone-phase-ico", attr: { "aria-hidden": "true" } });
        mountAtIcon(phaseIco, phase.icon, { size: 11.5, accent: phase.id === "dawn" || phase.id === "golden" });
      }

      mainBtn.createSpan({ cls: "at-tm-zone-pill-name", text: zone.label });
      const timeEl = mainBtn.createSpan({ cls: "at-tm-zone-pill-time", text: zp.fullTime });
      pillTimes.push({ timeZone: zone.timeZone, el: timeEl });

      mainBtn.addEventListener("click", () => {
        if (this._activeZoneKey === zone.key) return;
        this._activeZoneKey = zone.key;
        this._render();
      });

      if (!zone.isLocal) {
        const rmBtn = pill.createEl("button", {
          cls: "at-tm-zone-pill-rm",
          attr: {
            type: "button",
            title: `Remove ${zone.label}`,
            "aria-label": `Remove ${zone.label}`,
          },
        });
        mountAtIcon(rmBtn, "x", { size: 10.5 });
        rmBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this._removeWorldZone(zone);
        });
      }
    }

    const addBtn = zonesRow.createEl("button", {
      cls: `at-tm-zone-add-btn${this._addingZone ? " is-open" : ""}`,
      attr: {
        type: "button",
        title: "Add world clock timezone",
        "aria-label": "Add world clock timezone",
        "aria-expanded": this._addingZone ? "true" : "false",
        "data-action": "tm-studio-add-zone",
      },
    });
    mountAtIcon(addBtn, "plus", { size: 12.5, accent: true });
    addBtn.createSpan({ text: "Add Zone" });
    addBtn.addEventListener("click", () => {
      this._addingZone = !this._addingZone;
      this._zoneSearchQuery = "";
      this._render();
    });

    if (this._addingZone) {
      const picker = zonesWrap.createDiv({ cls: "at-tm-zone-picker" });
      const searchRow = picker.createDiv({ cls: "at-tm-zone-search-row" });
      const inp = searchRow.createEl("input", {
        cls: "at-tm-zone-search-inp",
        attr: {
          type: "text",
          placeholder: "Search city or IANA timezone (e.g. Tokyo, London, Europe/Paris)…",
          "aria-label": "Search timezone",
          "data-field": "time-studio-zone-search",
        },
      });
      inp.value = this._zoneSearchQuery;

      const cancelBtn = searchRow.createEl("button", {
        cls: "at-tm-zone-cancel-btn",
        text: "Cancel",
        attr: { type: "button" },
      });
      cancelBtn.addEventListener("click", () => {
        this._addingZone = false;
        this._zoneSearchQuery = "";
        this._render();
      });

      const listEl = picker.createDiv({ cls: "at-tm-zone-results" });
      const catalog = CORE.getTimeStudioZoneCatalog();
      const existingSet = new Set(allZones.map((z) => z.timeZone.toLowerCase()));

      const paintResults = (query) => {
        listEl.empty();
        const q = String(query || "").trim().toLowerCase();
        const matches = catalog
          .filter((item) => {
            if (existingSet.has(item.timeZone.toLowerCase())) return false;
            if (!q) return item.curated;
            return (
              item.label.toLowerCase().includes(q) ||
              item.timeZone.toLowerCase().includes(q) ||
              item.region.toLowerCase().includes(q) ||
              item.aliases.toLowerCase().includes(q)
            );
          })
          .slice(0, 12);

        if (matches.length === 0) {
          listEl.createDiv({ cls: "at-tm-zone-empty", text: "No matching timezones found." });
          return;
        }

        for (const item of matches) {
          const zp = CORE.formatZoneClockParts(dt, item.timeZone, use24h, false);
          const btn = listEl.createEl("button", {
            cls: "at-tm-zone-result-item",
            attr: { type: "button" },
          });
          const left = btn.createDiv({ cls: "at-tm-zone-result-left" });
          left.createSpan({ cls: "at-tm-zone-result-name", text: item.label });
          left.createSpan({ cls: "at-tm-zone-result-tz", text: `${item.timeZone} · ${zp.offsetLabel}` });
          btn.createSpan({ cls: "at-tm-zone-result-time", text: zp.fullTime });
          btn.addEventListener("click", () => {
            this._addWorldZone(item);
          });
        }
      };

      paintResults(this._zoneSearchQuery);
      inp.addEventListener("input", () => {
        this._zoneSearchQuery = inp.value;
        paintResults(inp.value);
      });
      window.setTimeout(() => inp.focus(), 20);
    }

    return pillTimes;
  }

  _renderSolarTimeline(wrap, dt, activeZone, savedZones, use24h) {
    const card = wrap.createDiv({ cls: "at-tm-studio-card at-tm-studio-timeline-card" });
    const head = card.createDiv({ cls: "at-tm-studio-card-head" });
    const titleGrp = head.createDiv({ cls: "at-tm-studio-card-title-grp" });
    mountAtIcon(titleGrp, "sun-horizon", { size: 13, accent: true });
    titleGrp.createSpan({ cls: "at-tm-studio-card-title", text: "24-HOUR SOLAR & OVERLAP SCRUBBER" });

    const headRight = head.createDiv({ cls: "at-tm-studio-scrub-right" });
    const activeParts = CORE.formatZoneClockParts(dt, activeZone.timeZone, use24h, false);
    const phase = CORE.classifyCircadianPhase(activeParts.hour24);
    const scrubReadout = headRight.createSpan({
      cls: "at-tm-studio-scrub-readout",
      text:
        this._scrubMinutes === 0
          ? `Now · ${activeParts.fullTime} · ${phase.label}`
          : `${this._formatScrubOffset(this._scrubMinutes)} · ${activeParts.fullTime} · ${phase.label}`,
    });

    if (this._scrubMinutes !== 0) {
      const resetBtn = headRight.createEl("button", {
        cls: "at-tm-studio-reset-btn",
        text: "Reset to Now",
        attr: { type: "button", "data-action": "tm-studio-reset-scrub" },
      });
      resetBtn.addEventListener("click", () => {
        this._scrubMinutes = 0;
        this._render();
      });
    }

    // SVG 24-hour circadian solar curve
    const SVG_NS = "http://www.w3.org/2000/svg";
    const W = 580;
    const H = 104;
    const padX = 16;
    const padTop = 18;
    const padBot = 24;
    const plotW = W - padX * 2;
    const plotH = H - padTop - padBot;

    const svgWrap = card.createDiv({ cls: "at-tm-studio-chart-host" });
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "at-tm-solar-svg");

    const defs = document.createElementNS(SVG_NS, "defs");
    const grad = document.createElementNS(SVG_NS, "linearGradient");
    grad.setAttribute("id", "at-tm-solar-grad");
    grad.setAttribute("x1", "0");
    grad.setAttribute("y1", "0");
    grad.setAttribute("x2", "0");
    grad.setAttribute("y2", "1");
    const s1 = document.createElementNS(SVG_NS, "stop");
    s1.setAttribute("offset", "0%");
    s1.setAttribute("stop-color", "var(--at-tm-tint, #d9844e)");
    s1.setAttribute("stop-opacity", "0.34");
    const s2 = document.createElementNS(SVG_NS, "stop");
    s2.setAttribute("offset", "100%");
    s2.setAttribute("stop-color", "var(--at-tm-tint, #d9844e)");
    s2.setAttribute("stop-opacity", "0.02");
    grad.appendChild(s1);
    grad.appendChild(s2);
    defs.appendChild(grad);
    svg.appendChild(defs);

    // Working hours band (09:00 - 17:00 in active zone)
    const workX1 = padX + (9 / 24) * plotW;
    const workX2 = padX + (17 / 24) * plotW;
    const workBand = document.createElementNS(SVG_NS, "rect");
    workBand.setAttribute("x", workX1.toFixed(1));
    workBand.setAttribute("y", String(padTop));
    workBand.setAttribute("width", (workX2 - workX1).toFixed(1));
    workBand.setAttribute("height", String(plotH));
    workBand.setAttribute("rx", "6");
    workBand.setAttribute("class", "at-tm-work-band");
    svg.appendChild(workBand);

    // Horizon line (sunrise/sunset threshold)
    const horizonY = padTop + plotH * 0.52;
    const horizon = document.createElementNS(SVG_NS, "line");
    horizon.setAttribute("x1", String(padX));
    horizon.setAttribute("y1", horizonY.toFixed(1));
    horizon.setAttribute("x2", String(W - padX));
    horizon.setAttribute("y2", horizonY.toFixed(1));
    horizon.setAttribute("class", "at-tm-horizon-line");
    svg.appendChild(horizon);

    // Build smooth 24h solar wave (peaks at 13:00, trough at 01:00)
    const pts = [];
    for (let h = 0; h <= 24; h++) {
      const x = padX + (h / 24) * plotW;
      const rad = ((h - 1) / 24) * Math.PI * 2 - Math.PI / 2;
      const norm = (Math.sin(rad) + 1) / 2; // 0..1
      const y = padTop + (1 - norm) * plotH;
      pts.push({ h, x, y });
    }

    let lineD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const cx = ((prev.x + cur.x) / 2).toFixed(1);
      lineD += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${cur.y.toFixed(1)}, ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}`;
    }
    const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    const area = document.createElementNS(SVG_NS, "path");
    area.setAttribute("d", areaD);
    area.setAttribute("fill", "url(#at-tm-solar-grad)");
    svg.appendChild(area);

    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", lineD);
    path.setAttribute("fill", "none");
    path.setAttribute("class", "at-tm-solar-curve");
    svg.appendChild(path);

    // Current / scrubbed hour marker
    const curHourFrac = activeParts.hour24 + activeParts.minute / 60;
    const markerX = padX + (curHourFrac / 24) * plotW;
    const markerRad = ((curHourFrac - 1) / 24) * Math.PI * 2 - Math.PI / 2;
    const markerNorm = (Math.sin(markerRad) + 1) / 2;
    const markerY = padTop + (1 - markerNorm) * plotH;

    const guide = document.createElementNS(SVG_NS, "line");
    guide.setAttribute("x1", markerX.toFixed(1));
    guide.setAttribute("y1", String(padTop));
    guide.setAttribute("x2", markerX.toFixed(1));
    guide.setAttribute("y2", String(padTop + plotH));
    guide.setAttribute("class", "at-tm-solar-guide");
    svg.appendChild(guide);

    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("cx", markerX.toFixed(1));
    dot.setAttribute("cy", markerY.toFixed(1));
    dot.setAttribute("r", "5");
    dot.setAttribute("class", "at-tm-solar-dot");
    svg.appendChild(dot);

    // X-axis labels (00, 06, 12, 18, 24)
    for (const h of [0, 6, 12, 18, 24]) {
      const tx = padX + (h / 24) * plotW;
      const lbl = document.createElementNS(SVG_NS, "text");
      lbl.setAttribute("x", tx.toFixed(1));
      lbl.setAttribute("y", String(H - 5));
      lbl.setAttribute("text-anchor", h === 0 ? "start" : h === 24 ? "end" : "middle");
      lbl.setAttribute("class", "at-tm-solar-axis-lbl");
      const hDisp = h === 24 ? 0 : h;
      lbl.textContent = use24h
        ? `${String(hDisp).padStart(2, "0")}:00`
        : hDisp === 0
        ? "12a"
        : hDisp === 12
        ? "12p"
        : hDisp < 12
        ? `${hDisp}a`
        : `${hDisp - 12}p`;
      svg.appendChild(lbl);
    }

    // Click/pointer scrub across the 24h curve
    const scrubFromClientX = (clientX) => {
      const rect = svg.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const relX = ((clientX - rect.left) / rect.width) * W;
      const frac = Math.max(0, Math.min(1, (relX - padX) / plotW));
      const targetHourMins = Math.round((frac * 1440) / 15) * 15;
      const nowParts = CORE.formatZoneClockParts(new Date(), activeZone.timeZone, true, false);
      const nowHourMins = nowParts.hour24 * 60 + nowParts.minute;
      let delta = targetHourMins - nowHourMins;
      if (delta > 720) delta -= 1440;
      if (delta < -720) delta += 1440;
      this._scrubMinutes = delta;
      this._render();
    };

    const hitRect = document.createElementNS(SVG_NS, "rect");
    hitRect.setAttribute("x", String(padX));
    hitRect.setAttribute("y", "0");
    hitRect.setAttribute("width", String(plotW));
    hitRect.setAttribute("height", String(H));
    hitRect.setAttribute("fill", "transparent");
    hitRect.setAttribute("class", "at-tm-solar-hit");
    hitRect.addEventListener("click", (ev) => scrubFromClientX(ev.clientX));
    svg.appendChild(hitRect);

    svgWrap.appendChild(svg);

    // Quick offset scrub pills (-6h, -3h, Now, +3h, +6h, +9h, +12h)
    const strip = card.createDiv({ cls: "at-tm-studio-offset-strip" });
    const offsets = [-360, -180, -60, 0, 60, 180, 360, 540, 720];
    for (const off of offsets) {
      const isSelected = Math.abs(this._scrubMinutes - off) < 15;
      const label = off === 0 ? "Now" : off > 0 ? `+${off / 60}h` : `${off / 60}h`;
      const btn = strip.createEl("button", {
        cls: `at-tm-studio-offset-pill${isSelected ? " is-active" : ""}`,
        text: label,
        attr: { type: "button", "data-scrub-offset": String(off) },
      });
      btn.addEventListener("click", () => {
        this._scrubMinutes = off;
        this._render();
      });
    }

    // Precision range slider
    const sliderRow = card.createDiv({ cls: "at-tm-studio-slider-row" });
    sliderRow.createSpan({ cls: "at-tm-studio-slider-bound", text: "-12h" });
    const slider = sliderRow.createEl("input", {
      cls: "at-tm-studio-slider",
      attr: {
        type: "range",
        min: "-720",
        max: "720",
        step: "15",
        value: String(this._scrubMinutes),
        "aria-label": "Scrub time offset in 15-minute steps",
      },
    });
    slider.value = String(this._scrubMinutes);
    sliderRow.createSpan({ cls: "at-tm-studio-slider-bound", text: "+12h" });

    slider.addEventListener("input", () => {
      this._scrubMinutes = Number(slider.value) || 0;
      const nextDt = this._getEffectiveDate();
      const nextParts = CORE.formatZoneClockParts(nextDt, activeZone.timeZone, use24h, false);
      const nextPhase = CORE.classifyCircadianPhase(nextParts.hour24);
      scrubReadout.setText(
        this._scrubMinutes === 0
          ? `Now · ${nextParts.fullTime} · ${nextPhase.label}`
          : `${this._formatScrubOffset(this._scrubMinutes)} · ${nextParts.fullTime} · ${nextPhase.label}`
      );
      this._tickLive();
    });
    slider.addEventListener("change", () => {
      this._render();
    });

    void savedZones;
  }

  _render() {
    const { contentEl } = this;
    contentEl.empty();

    const s = this._getSettings();
    const use24h = this._resolveUse24h();
    const showSec = this._resolveShowSeconds();
    const dt = this._getEffectiveDate();

    const localZone = this._getLocalZone();
    const savedZones = this._getSavedZones();
    const activeZone = this._getActiveZone();
    const activeParts = CORE.formatZoneClockParts(dt, activeZone.timeZone, use24h, showSec);
    const localParts = CORE.formatZoneClockParts(dt, localZone.timeZone, use24h, showSec);
    const phase = CORE.classifyCircadianPhase(activeParts.hour24);
    const tele = CORE.computeTemporalTelemetry(dt, activeZone.timeZone, s.weatherCache);

    const wrap = contentEl.createDiv({
      cls: "at-tm-studio-shell",
      attr: { "data-time-phase": phase.id },
    });

    // 0. Saved World Zones Pill Strip
    const pillTimes = this._renderZonesStrip(wrap, dt, use24h);

    // 1. Top Bar
    const topBar = wrap.createDiv({ cls: "at-tm-studio-topbar" });
    const zoneBlock = topBar.createDiv({ cls: "at-tm-studio-zone-block" });

    const badge = zoneBlock.createDiv({ cls: "at-tm-studio-active-zone" });
    mountAtIcon(badge, activeZone.isLocal ? "home" : "clock", { size: 13.5, accent: true });
    badge.createSpan({ cls: "at-tm-studio-zone-name", text: activeZone.label });
    badge.createSpan({
      cls: "at-tm-studio-zone-sub",
      text: `${activeZone.timeZone}${activeParts.tzAbbr ? ` · ${activeParts.tzAbbr}` : ""}`,
    });

    if (activeZone.isLocal) {
      const homeTag = zoneBlock.createSpan({ cls: "at-tm-studio-home-tag" });
      mountAtIcon(homeTag, "home", { size: 10.5, accent: true });
      homeTag.createSpan({ text: "Local" });
    } else {
      const isPinned = String(s.clockSecondZone || "").toLowerCase() === activeZone.timeZone.toLowerCase();
      const pinBtn = zoneBlock.createEl("button", {
        cls: `at-tm-studio-pin-btn${isPinned ? " is-pinned" : ""}`,
        attr: {
          type: "button",
          title: isPinned ? "Unpin from secondary hero/widget clock" : `Pin ${activeZone.label} as secondary clock`,
          "data-action": "tm-studio-pin-second",
        },
      });
      mountAtIcon(pinBtn, isPinned ? "check" : "plus", { size: 11.5, accent: true });
      pinBtn.createSpan({ text: isPinned ? "2nd Clock" : "Pin 2nd Clock" });
      pinBtn.addEventListener("click", () => this._pinAsSecondZone(activeZone));
    }

    const topActs = topBar.createDiv({ cls: "at-tm-studio-top-acts" });

    // 12h / 24h segmented switch
    const fmtSeg = topActs.createDiv({
      cls: "at-tm-studio-fmt-seg",
      attr: { role: "group", "aria-label": "Clock format" },
    });
    for (const fmt of ["12h", "24h"]) {
      const active = (fmt === "24h") === use24h;
      const fb = fmtSeg.createEl("button", {
        cls: active ? "is-active" : "",
        text: fmt.toUpperCase(),
        attr: {
          type: "button",
          "data-tm-fmt": fmt,
          "aria-pressed": active ? "true" : "false",
        },
      });
      fb.addEventListener("click", async () => {
        if ((fmt === "24h") === use24h) return;
        s.clockFormat = fmt;
        s.timeFormat = fmt;
        await this.view?.plugin?.saveSettings?.();
        this._render();
        this._refreshHostViews();
      });
    }

    // Seconds toggle
    const secBtn = topActs.createEl("button", {
      cls: `at-tm-studio-sec-btn${showSec ? " is-active" : ""}`,
      text: "Sec",
      attr: {
        type: "button",
        title: showSec ? "Hide seconds" : "Show seconds",
        "aria-pressed": showSec ? "true" : "false",
        "data-action": "tm-studio-toggle-sec",
      },
    });
    secBtn.addEventListener("click", async () => {
      s.timeStudioShowSeconds = !showSec;
      await this.view?.plugin?.saveSettings?.();
      this._render();
    });

    // Focus Timer bridge button
    const timerBtn = topActs.createEl("button", {
      cls: "at-tm-studio-timer-btn",
      attr: {
        type: "button",
        title: "Open Focus Timer Studio",
        "data-action": "tm-studio-open-timer",
      },
    });
    setAtButtonContent(timerBtn, "clock", "Focus Timer", { size: 12.5 });
    timerBtn.addEventListener("click", () => {
      this.close();
      if (typeof this.view?.openTimerStudioModal === "function") {
        this.view.openTimerStudioModal();
      } else if (typeof this.view?.plugin?.openTimerStudioModal === "function") {
        this.view.plugin.openTimerStudioModal();
      }
    });

    // 2. Editorial Atmospheric Hero Summary (Analog SVG Dial + Tabular Digital Clock)
    const hero = wrap.createDiv({ cls: "at-tm-studio-hero", attr: { "data-time-phase": phase.id } });
    const heroLeft = hero.createDiv({ cls: "at-tm-studio-hero-left" });

    // SVG Analog Dial
    const SVG_NS = "http://www.w3.org/2000/svg";
    const dialWrap = heroLeft.createDiv({ cls: "at-tm-studio-dial-wrap", attr: { "aria-hidden": "true" } });
    const dialSvg = document.createElementNS(SVG_NS, "svg");
    dialSvg.setAttribute("viewBox", "0 0 104 104");
    dialSvg.setAttribute("class", "at-tm-studio-dial-svg");

    const rim = document.createElementNS(SVG_NS, "circle");
    rim.setAttribute("cx", "52");
    rim.setAttribute("cy", "52");
    rim.setAttribute("r", "47");
    rim.setAttribute("class", "at-tm-dial-rim");
    dialSvg.appendChild(rim);

    for (let i = 0; i < 12; i++) {
      const deg = i * 30;
      const isMajor = i % 3 === 0;
      const tick = document.createElementNS(SVG_NS, "line");
      tick.setAttribute("x1", "52");
      tick.setAttribute("y1", isMajor ? "9" : "11");
      tick.setAttribute("x2", "52");
      tick.setAttribute("y2", isMajor ? "16" : "14.5");
      tick.setAttribute("transform", `rotate(${deg} 52 52)`);
      tick.setAttribute("class", isMajor ? "at-tm-dial-tick is-major" : "at-tm-dial-tick");
      dialSvg.appendChild(tick);
    }

    const sec = activeParts.second;
    const min = activeParts.minute + sec / 60;
    const hr = (activeParts.hour24 % 12) + min / 60;

    const hourHand = document.createElementNS(SVG_NS, "line");
    hourHand.setAttribute("x1", "52");
    hourHand.setAttribute("y1", "52");
    hourHand.setAttribute("x2", "52");
    hourHand.setAttribute("y2", "28");
    hourHand.setAttribute("transform", `rotate(${(hr * 30).toFixed(1)} 52 52)`);
    hourHand.setAttribute("class", "at-tm-dial-hour");
    dialSvg.appendChild(hourHand);

    const minHand = document.createElementNS(SVG_NS, "line");
    minHand.setAttribute("x1", "52");
    minHand.setAttribute("y1", "52");
    minHand.setAttribute("x2", "52");
    minHand.setAttribute("y2", "18");
    minHand.setAttribute("transform", `rotate(${(min * 6).toFixed(1)} 52 52)`);
    minHand.setAttribute("class", "at-tm-dial-min");
    dialSvg.appendChild(minHand);

    const secHand = document.createElementNS(SVG_NS, "line");
    secHand.setAttribute("x1", "52");
    secHand.setAttribute("y1", "58");
    secHand.setAttribute("x2", "52");
    secHand.setAttribute("y2", "15");
    secHand.setAttribute("transform", `rotate(${(sec * 6).toFixed(1)} 52 52)`);
    secHand.setAttribute("class", "at-tm-dial-sec");
    if (!showSec || this._scrubMinutes !== 0) secHand.style.display = "none";
    dialSvg.appendChild(secHand);

    const pin = document.createElementNS(SVG_NS, "circle");
    pin.setAttribute("cx", "52");
    pin.setAttribute("cy", "52");
    pin.setAttribute("r", "3");
    pin.setAttribute("class", "at-tm-dial-pin");
    dialSvg.appendChild(pin);
    dialWrap.appendChild(dialSvg);

    const heroReadout = heroLeft.createDiv({ cls: "at-tm-studio-hero-readout" });
    const timeRow = heroReadout.createDiv({ cls: "at-tm-studio-time-row" });
    const heroHm = timeRow.createSpan({ cls: "at-tm-studio-hm", text: activeParts.hm });
    const heroSec = timeRow.createSpan({
      cls: "at-tm-studio-sec",
      text: showSec ? `:${activeParts.seconds}` : "",
    });
    if (!showSec) heroSec.style.display = "none";
    const heroPeriod = timeRow.createSpan({
      cls: "at-tm-studio-period",
      text: activeParts.period,
    });
    if (!activeParts.period) heroPeriod.style.display = "none";

    const heroDate = heroReadout.createDiv({ cls: "at-tm-studio-date", text: activeParts.longDate });
    const phaseRow = heroReadout.createDiv({ cls: "at-tm-studio-phase-row" });
    mountAtIcon(phaseRow, phase.icon, { size: 13.5, accent: true });
    phaseRow.createSpan({ cls: "at-tm-studio-phase-lbl", text: `${phase.label} · ${phase.windowLabel}` });

    const heroRight = hero.createDiv({ cls: "at-tm-studio-hero-right" });
    const badgeRow = heroRight.createDiv({ cls: "at-tm-studio-meta-pills" });
    badgeRow.createSpan({ cls: "at-tm-studio-meta-pill", text: activeParts.offsetLabel });
    if (tele.dst.observesDst) {
      badgeRow.createSpan({
        cls: "at-tm-studio-meta-pill is-muted",
        text: tele.dst.isDst ? "DST Active" : "Standard Time",
      });
    }

    const relText = activeZone.isLocal
      ? "Local System Time"
      : `${CORE.formatRelativeOffset(activeParts.offsetMinutes, localParts.offsetMinutes)} · ${CORE.formatDayDelta(activeParts.isoDate, localParts.isoDate)}`;
    heroRight.createDiv({ cls: "at-tm-studio-rel", text: relText });

    // 3. Interactive 24-Hour Solar & World Overlap Scrubber
    this._renderSolarTimeline(wrap, dt, activeZone, savedZones, use24h);

    // 4. Lower 2-Column Studio Grid: World Clock Matrix + 4-Card Temporal Telemetry
    const lowerGrid = wrap.createDiv({ cls: "at-tm-studio-lower" });

    // 4A. World Clock Comparison Matrix
    const worldCard = lowerGrid.createDiv({ cls: "at-tm-studio-card at-tm-studio-world-card" });
    const wHead = worldCard.createDiv({ cls: "at-tm-studio-card-head" });
    const wTitleGrp = wHead.createDiv({ cls: "at-tm-studio-card-title-grp" });
    mountAtIcon(wTitleGrp, "clock", { size: 13, accent: true });
    wTitleGrp.createSpan({ cls: "at-tm-studio-card-title", text: "WORLD CLOCKS" });

    const allZones = [localZone, ...savedZones];
    const worldList = worldCard.createDiv({ cls: "at-tm-studio-world-list" });
    const worldRows = [];

    for (const zone of allZones) {
      const zp = CORE.formatZoneClockParts(dt, zone.timeZone, use24h, false);
      const zPhase = CORE.classifyCircadianPhase(zp.hour24);
      const delta = CORE.formatDayDelta(zp.isoDate, activeParts.isoDate);
      const rel = CORE.formatRelativeOffset(zp.offsetMinutes, activeParts.offsetMinutes);
      const isCurrent = zone.key === activeZone.key;

      const row = worldList.createDiv({
        cls: `at-tm-studio-world-row${isCurrent ? " is-active" : ""}`,
        attr: { role: "button", tabindex: "0", title: `Focus ${zone.label}` },
      });
      row.addEventListener("click", () => {
        if (this._activeZoneKey === zone.key) return;
        this._activeZoneKey = zone.key;
        this._render();
      });
      row.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          if (this._activeZoneKey !== zone.key) {
            this._activeZoneKey = zone.key;
            this._render();
          }
        }
      });

      const icoCol = row.createDiv({ cls: "at-tm-studio-world-ico" });
      mountAtIcon(icoCol, zone.isLocal ? "home" : zPhase.icon, {
        size: 14,
        accent: zone.isLocal || zPhase.id === "dawn" || zPhase.id === "golden",
      });

      const infoCol = row.createDiv({ cls: "at-tm-studio-world-info" });
      infoCol.createDiv({ cls: "at-tm-studio-world-name", text: zone.label });
      const metaEl = infoCol.createDiv({
        cls: "at-tm-studio-world-meta",
        text: `${zone.timeZone} · ${rel}${delta && delta !== "Today" ? ` · ${delta}` : ""}`,
      });

      const rightCol = row.createDiv({ cls: "at-tm-studio-world-right" });
      const timeEl = rightCol.createDiv({ cls: "at-tm-studio-world-time", text: zp.fullTime });
      const badgeEl = rightCol.createDiv({ cls: "at-tm-studio-world-badge", text: zPhase.windowLabel });

      worldRows.push({ timeZone: zone.timeZone, timeEl, metaEl, badgeEl });
    }

    if (savedZones.length === 0) {
      const starter = worldCard.createDiv({ cls: "at-tm-studio-starter" });
      starter.createDiv({ cls: "at-tm-studio-starter-lbl", text: "Quick-add world clocks:" });
      const chips = starter.createDiv({ cls: "at-tm-studio-starter-chips" });
      for (const preset of [
        { label: "London", timeZone: "Europe/London" },
        { label: "Tokyo", timeZone: "Asia/Tokyo" },
        { label: "Los Angeles", timeZone: "America/Los_Angeles" },
      ]) {
        if (preset.timeZone.toLowerCase() === localZone.timeZone.toLowerCase()) continue;
        const cBtn = chips.createEl("button", {
          cls: "at-tm-studio-starter-chip",
          text: `+ ${preset.label}`,
          attr: { type: "button" },
        });
        cBtn.addEventListener("click", () => this._addWorldZone(preset));
      }
    }

    // 4B. 4-Card Temporal Telemetry Grid
    const teleGrid = lowerGrid.createDiv({ cls: "at-tm-studio-tele-grid" });

    // Card 1: Day Progress
    const dayCard = teleGrid.createDiv({ cls: "at-tm-studio-metric-card" });
    const dayHead = dayCard.createDiv({ cls: "at-tm-studio-metric-head" });
    mountAtIcon(dayHead, "sun-horizon", { size: 13, accent: true });
    dayHead.createSpan({ text: "DAY PROGRESS" });
    const dayPctEl = dayCard.createDiv({ cls: "at-tm-studio-metric-val", text: `${Math.round(tele.dayPct)}%` });
    const dayRemEl = dayCard.createDiv({ cls: "at-tm-studio-metric-sub", text: tele.dayRemainingLabel });
    const dayTrack = dayCard.createDiv({ cls: "at-tm-studio-meter-track" });
    const dayFillEl = dayTrack.createDiv({ cls: "at-tm-studio-meter-fill" });
    dayFillEl.style.width = `${Math.max(2, Math.min(100, tele.dayPct)).toFixed(1)}%`;

    // Card 2: Week & Year
    const yrCard = teleGrid.createDiv({ cls: "at-tm-studio-metric-card" });
    const yrHead = yrCard.createDiv({ cls: "at-tm-studio-metric-head" });
    mountAtIcon(yrHead, "calendar", { size: 13, accent: true });
    yrHead.createSpan({ text: "WEEK & YEAR" });
    yrCard.createDiv({ cls: "at-tm-studio-metric-val", text: `W${tele.isoWeek} · Q${tele.quarter}` });
    yrCard.createDiv({
      cls: "at-tm-studio-metric-sub",
      text: `Day ${tele.dayOfYear}/${tele.daysInYear} (${Math.round(tele.yearPct)}%)`,
    });
    const yrTrack = yrCard.createDiv({ cls: "at-tm-studio-meter-track" });
    const yrFill = yrTrack.createDiv({ cls: "at-tm-studio-meter-fill" });
    yrFill.style.width = `${Math.max(2, Math.min(100, tele.yearPct)).toFixed(1)}%`;

    // Card 3: Daylight / Solar Window
    const solCard = teleGrid.createDiv({ cls: "at-tm-studio-metric-card" });
    const solHead = solCard.createDiv({ cls: "at-tm-studio-metric-head" });
    mountAtIcon(solHead, "sunrise", { size: 13, accent: true });
    solHead.createSpan({ text: tele.sunrise ? "DAYLIGHT" : "CIRCADIAN" });
    if (tele.sunrise && tele.sunset && activeZone.isLocal) {
      const sunRows = solCard.createDiv({ cls: "at-tm-studio-sun-rows" });
      const sr = sunRows.createDiv({ cls: "at-tm-studio-sun-row" });
      mountAtIcon(sr, "sunrise", { size: 12.5, accent: true });
      sr.createSpan({ cls: "at-tm-studio-sun-lbl", text: "Sunrise" });
      sr.createSpan({ cls: "at-tm-studio-sun-val", text: tele.sunrise });
      const ss = sunRows.createDiv({ cls: "at-tm-studio-sun-row" });
      mountAtIcon(ss, "sunset", { size: 12.5 });
      ss.createSpan({ cls: "at-tm-studio-sun-lbl", text: "Sunset" });
      ss.createSpan({ cls: "at-tm-studio-sun-val", text: tele.sunset });
      if (tele.daylightText) {
        solCard.createDiv({ cls: "at-tm-studio-metric-sub", text: tele.daylightText });
      }
    } else {
      solCard.createDiv({ cls: "at-tm-studio-metric-val", text: phase.label });
      solCard.createDiv({
        cls: "at-tm-studio-metric-sub",
        text: `${activeParts.shortDate} · ${activeParts.offsetLabel}`,
      });
    }

    // Card 4: Timestamps & Quick Copy
    const tsCard = teleGrid.createDiv({ cls: "at-tm-studio-metric-card" });
    const tsHead = tsCard.createDiv({ cls: "at-tm-studio-metric-head" });
    mountAtIcon(tsHead, "copy", { size: 13, accent: true });
    tsHead.createSpan({ text: "TIMESTAMPS" });
    const unixEl = tsCard.createDiv({ cls: "at-tm-studio-metric-val at-tm-mono", text: String(tele.unixSeconds) });
    const copyRow = tsCard.createDiv({ cls: "at-tm-studio-copy-row" });
    const copyIsoBtn = copyRow.createEl("button", {
      cls: "at-tm-studio-copy-btn",
      text: this._copiedKey === "iso" ? "Copied!" : "Copy ISO",
      attr: { type: "button" },
    });
    copyIsoBtn.addEventListener("click", () => this._copyText("iso", this._getEffectiveDate().toISOString()));

    const copyUnixBtn = copyRow.createEl("button", {
      cls: "at-tm-studio-copy-btn",
      text: this._copiedKey === "unix" ? "Copied!" : "Unix",
      attr: { type: "button" },
    });
    copyUnixBtn.addEventListener("click", () =>
      this._copyText("unix", String(Math.floor(this._getEffectiveDate().getTime() / 1000)))
    );

    this._liveRefs = {
      heroHm,
      heroSec,
      heroPeriod,
      heroDate,
      hourHand,
      minHand,
      secHand,
      pillTimes,
      worldRows,
      unixEl,
      dayPctEl,
      dayRemEl,
      dayFillEl,
    };
  }
}
