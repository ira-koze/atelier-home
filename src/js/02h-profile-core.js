/* ==========================================================================
   PROFILE & CROSS-STUDIO ANALYTICS PURE CORE (Wave 14)
   Auto-globbed right after 02g-content-milanote-core.js via build.mjs.
   Pure, deterministic, zero-DOM / zero-Node analytics aggregator & inline
   SVG timeline chart generator across Bookmarks, Tasks, Reading & Creative.
   ========================================================================== */

(function extendCoreWithProfileAnalytics() {
  const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;
  const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const KIND_LABELS = {
    article: "Articles",
    tool: "Tools",
    design: "Design",
    video: "Videos",
    code: "Code",
    shopping: "Shopping",
    reference: "Reference",
  };

  function xmlEscape(str = "") {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function parseUtcIso(raw = "") {
    const m = String(raw || "").trim().match(ISO_DATE_RE);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function formatUtcIso(dt) {
    if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return "";
    return dt.toISOString().slice(0, 10);
  }

  function addUtcDays(isoStr, deltaDays) {
    const dt = parseUtcIso(isoStr);
    if (!dt) return "";
    dt.setUTCDate(dt.getUTCDate() + Math.round(Number(deltaDays) || 0));
    return formatUtcIso(dt);
  }

  function diffUtcDays(earlierIso, laterIso) {
    const a = parseUtcIso(earlierIso);
    const b = parseUtcIso(laterIso);
    if (!a || !b) return NaN;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function extractIsoDate(val) {
    if (val === null || val === undefined || val === "") return "";
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      const ms = val < 1e11 ? val * 1000 : val;
      const dt = new Date(ms);
      return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
    }
    const s = String(val).trim();
    if (!s) return "";
    const m = s.match(ISO_DATE_RE);
    if (m) {
      const cand = `${m[1]}-${m[2]}-${m[3]}`;
      return parseUtcIso(cand) ? cand : "";
    }
    const parsed = Date.parse(s);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString().slice(0, 10);
    }
    return "";
  }

  function formatShortMonthDay(isoStr = "") {
    const dt = parseUtcIso(isoStr);
    if (!dt) return String(isoStr || "").slice(5, 10);
    return `${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
  }

  function fallbackExtractDomain(url = "") {
    const raw = String(url || "").trim();
    if (!raw) return "";
    const cand = /^https?:\/\//i.test(raw)
      ? raw
      : /^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw)
        ? `https://${raw}`
        : "";
    if (!cand) return "";
    try {
      return String(new URL(cand).hostname || "").toLowerCase().replace(/^www\./i, "");
    } catch (_) {
      const m = cand.match(/^https?:\/\/([^/\s:?#]+)/i);
      return m ? m[1].toLowerCase().replace(/^www\./i, "") : "";
    }
  }

  function resolveDomain(bm) {
    if (!bm || typeof bm !== "object") return "";
    const rawDom = String(bm.domain || "").trim().toLowerCase().replace(/^www\./i, "");
    if (rawDom) return rawDom;
    if (typeof CORE.extractBookmarkDomain === "function") {
      return String(CORE.extractBookmarkDomain(bm.url || "") || "").toLowerCase().replace(/^www\./i, "");
    }
    return fallbackExtractDomain(bm.url || "");
  }

  function resolveUrlKey(url = "") {
    if (typeof CORE.normalizeBookmarkUrl === "function") {
      return CORE.normalizeBookmarkUrl(url);
    }
    return String(url || "").trim().replace(/\/+$/, "").toLowerCase();
  }

  function getProfileInitials(name = "") {
    const clean = String(name || "").trim();
    if (!clean) return "AT";
    const words = clean.split(/[\s._-]+/).filter(Boolean);
    if (words.length >= 2) {
      return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
    }
    const single = words[0].replace(/[^a-z0-9]/gi, "");
    return (single.slice(0, 1) || clean.slice(0, 1) || "A").toUpperCase();
  }

  function buildWeeklyTimeline(isoDates = [], todayIso = "", weekCount = 8, weekStartsOn = "monday") {
    const count = Math.max(4, Math.min(26, Math.floor(Number(weekCount) || 8)));
    const todayDt = parseUtcIso(todayIso) || new Date();
    const safeToday = formatUtcIso(todayDt);
    const dow = todayDt.getUTCDay(); // 0=Sun..6=Sat
    const startSunday = String(weekStartsOn || "").toLowerCase() === "sunday";
    const offsetToStart = startSunday ? dow : (dow + 6) % 7;
    const currentWeekStart = addUtcDays(safeToday, -offsetToStart);

    const buckets = [];
    for (let i = count - 1; i >= 0; i--) {
      const weekStart = addUtcDays(currentWeekStart, -i * 7);
      const weekEnd = addUtcDays(weekStart, 6);
      buckets.push({
        label: formatShortMonthDay(weekStart),
        weekStart,
        weekEnd,
        count: 0,
      });
    }

    // O(N) direct bucket indexing (safe at 40k+ entries)
    const firstStart = buckets[0]?.weekStart || "";
    const lastEnd = buckets[buckets.length - 1]?.weekEnd || "";
    const firstMs = parseUtcIso(firstStart)?.getTime() ?? NaN;
    if (Number.isFinite(firstMs)) {
      for (const rawD of isoDates) {
        const iso = extractIsoDate(rawD);
        if (!iso || iso < firstStart || iso > lastEnd) continue;
        const dt = parseUtcIso(iso);
        if (!dt) continue;
        const bIdx = Math.floor((dt.getTime() - firstMs) / (7 * 86400000));
        if (bIdx >= 0 && bIdx < buckets.length) {
          buckets[bIdx].count += 1;
        }
      }
    }

    return buckets;
  }

  function buildCollectionUrlLookup(settings = {}) {
    const byUrl = new Map();
    const declaredNames = new Map(); // low -> display name
    const registerMap = (src) => {
      if (!src || typeof src !== "object" || Array.isArray(src)) return;
      for (const [k, v] of Object.entries(src)) {
        if (!Array.isArray(v)) continue;
        if (/^https?:\/\//i.test(k)) {
          const uk = resolveUrlKey(k);
          if (!uk) continue;
          if (!byUrl.has(uk)) byUrl.set(uk, []);
          const arr = byUrl.get(uk);
          for (const col of v) {
            const cName = String(col || "").trim();
            if (!cName) continue;
            const low = cName.toLowerCase();
            if (!declaredNames.has(low)) declaredNames.set(low, cName);
            if (!arr.some((x) => x.toLowerCase() === low)) arr.push(cName);
          }
        } else {
          const cName = String(k || "").trim();
          if (!cName) continue;
          const low = cName.toLowerCase();
          if (!declaredNames.has(low)) declaredNames.set(low, cName);
          for (const urlStr of v) {
            const uk = resolveUrlKey(urlStr);
            if (!uk) continue;
            if (!byUrl.has(uk)) byUrl.set(uk, []);
            const arr = byUrl.get(uk);
            if (!arr.some((x) => x.toLowerCase() === low)) arr.push(cName);
          }
        }
      }
    };
    registerMap(settings?.bookmarkChannels);
    registerMap(settings?.bookmarkCollections);
    return { byUrl, declaredNames };
  }

  function normalizeBookStatusFallback(status) {
    if (typeof CORE.normalizeBookStatus === "function") return CORE.normalizeBookStatus(status);
    const k = String(status || "").trim().toLowerCase();
    if (["finished", "completed", "complete", "done", "read"].includes(k)) return "finished";
    if (["reading", "in-progress", "active", "on-deck", "current"].includes(k)) return "reading";
    if (["paused", "on-hold", "hold"].includes(k)) return "paused";
    if (["dropped", "dnf", "abandoned"].includes(k)) return "dropped";
    return "unread";
  }

  function parseBookRating(val) {
    if (typeof val === "number") {
      return Number.isFinite(val) && val > 0 ? Math.min(5, Math.max(0, val)) : 0;
    }
    const raw = String(val ?? "").trim();
    if (!raw) return 0;
    const m = raw.match(/^([0-9]+(?:\.[0-9]+)?)/);
    if (!m) return 0;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > 0 ? Math.min(5, Math.max(0, n)) : 0;
  }

  function gatherUnifiedBooks(data = {}) {
    const hasPreMerged = Array.isArray(data.mergedBooks);
    const out = [];
    const seen = new Set();

    const pushBaseBook = (b) => {
      if (!b || typeof b !== "object" || b.hidden === true) return;
      const clone = Object.assign({}, b);
      const r = parseBookRating(clone.rating ?? clone.fm?.rating ?? clone.frontmatter?.rating);
      if (r > 0) clone.rating = r;
      if (hasPreMerged) {
        out.push(clone);
        return;
      }
      const key = String(clone.slug || clone.id || clone.path || clone.title || "").trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(clone);
    };

    if (hasPreMerged) {
      for (const b of data.mergedBooks) pushBaseBook(b);
    } else {
      for (const b of Array.isArray(data.booksCatalog?.books) ? data.booksCatalog.books : []) pushBaseBook(b);
      for (const b of Array.isArray(data.grimoireBooks) ? data.grimoireBooks : []) pushBaseBook(b);
    }

    const byNotePath = new Map();
    const bySlug = new Map();
    const byTitle = new Map();
    const indexBook = (b) => {
      const np = String(b.vault_note_path || b.path || "").replace(/\\/g, "/").trim().toLowerCase();
      const sl = String(b.slug || b.id || b.book_slug || "").trim().toLowerCase();
      const ti = String(b.title || "").trim().toLowerCase();
      if (np && !byNotePath.has(np)) byNotePath.set(np, b);
      if (sl && !bySlug.has(sl)) bySlug.set(sl, b);
      if (ti && !byTitle.has(ti)) byTitle.set(ti, b);
    };
    for (const b of out) indexBook(b);

    const ovBooks = data.bookOverrides?.books && typeof data.bookOverrides.books === "object" ? data.bookOverrides.books : {};
    const vaultBooks = Array.isArray(data.books) ? data.books : [];
    for (const vb of vaultBooks) {
      if (!vb || typeof vb !== "object" || vb.hidden === true) continue;
      const fm =
        vb.fm && typeof vb.fm === "object"
          ? vb.fm
          : vb.frontmatter && typeof vb.frontmatter === "object"
            ? vb.frontmatter
            : null;
      const vbPath = String(vb.vault_note_path || vb.path || "").replace(/\\/g, "/").trim();
      if (fm?.type && String(fm.type).toLowerCase() !== "book") continue;
      const baseName = vbPath.split("/").pop() || "";
      if (!fm?.type && /^\d{4}-\d{2}-\d{2}(?:\.md)?$/i.test(baseName) && !vb.rating && !fm?.rating && !vb.author && !fm?.author) {
        continue;
      }

      const vbRating = parseBookRating(vb.rating ?? fm?.rating);
      const vbSlug = String(vb.book_slug || vb.slug || vb.id || fm?.book_slug || "").trim();
      const vbTitle = String(vb.title || fm?.title || vb.basename || baseName.replace(/\.md$/i, "")).trim();
      const rawAuthor = Array.isArray(vb.author) ? vb.author.join(", ") : vb.author || (Array.isArray(fm?.author) ? fm.author.join(", ") : fm?.author || "");
      const vbAuthor = String(rawAuthor).replace(/[\[\]"]/g, "").trim();
      const vbCover = String(vb.cover_path || vb.cover || fm?.cover || "").trim();
      const vbStatus = normalizeBookStatusFallback(vb.status || fm?.shelf || vb.shelf || "unread");
      const vbEpub = String(vb.local_epub_path || fm?.epub_path || "").trim();

      const match =
        (vbPath && byNotePath.get(vbPath.toLowerCase())) ||
        (vbSlug && bySlug.get(vbSlug.toLowerCase())) ||
        (vbTitle && byTitle.get(vbTitle.toLowerCase())) ||
        null;

      if (match) {
        const mSlug = String(match.slug || match.id || "");
        const ov = ovBooks[mSlug];
        const hasExplicitRatingOv = Boolean(ov && ov.rating !== undefined && ov.rating !== null && ov.rating !== "");
        if (!hasExplicitRatingOv && vbRating > 0 && !(parseBookRating(match.rating) > 0)) {
          match.rating = vbRating;
        }
        if (!match.vault_note_path && vbPath) {
          match.vault_note_path = vbPath;
          byNotePath.set(vbPath.toLowerCase(), match);
        }
        if (!match.cover_path && !match.cover && vbCover) {
          match.cover_path = vbCover;
        }
        continue;
      }

      if (vbSlug && ovBooks[vbSlug]?.hidden === true) continue;
      if (!hasPreMerged || vbRating > 0) {
        const entry = Object.assign({}, vb, {
          id: vbSlug || vbPath || vbTitle,
          slug: vbSlug || vbPath || vbTitle,
          title: vbTitle || "Untitled Book",
          author: vbAuthor,
          category: String(vb.category || fm?.category || "").replace(/[\[\]"]/g, "").trim(),
          cover_path: vbCover,
          status: vbStatus,
          rating: vbRating,
          progress: Number.isFinite(Number(vb.progress)) ? Number(vb.progress) : vbStatus === "finished" ? 100 : 0,
          vault_note_path: vbPath,
          local_epub_path: vbEpub,
        });
        out.push(entry);
        indexBook(entry);
      }
    }

    return out;
  }

  function buildAtelierProfileStats(data = {}, settings = {}, todayIso = "", opts = {}) {
    const safeData = data && typeof data === "object" ? data : {};
    const safeSettings = settings && typeof settings === "object" ? settings : {};
    const safeOpts = opts && typeof opts === "object" ? opts : {};
    const today = extractIsoDate(todayIso) || new Date().toISOString().slice(0, 10);
    const curYear = Number(today.slice(0, 4)) || new Date().getUTCFullYear();
    const weekStartsOn = String(safeSettings.weekStartsOn || "monday").toLowerCase();
    const rawHorizon = String(safeOpts.horizon || safeSettings.profileHorizon || "30d").trim().toLowerCase();
    const horizon = ["7d", "30d", "90d", "year"].includes(rawHorizon) ? rawHorizon : "30d";
    const horizonDays = horizon === "7d" ? 7 : horizon === "30d" ? 30 : horizon === "90d" ? 90 : 365;
    const horizonLabel =
      horizon === "7d" ? "Last 7 Days" : horizon === "30d" ? "Last 30 Days" : horizon === "90d" ? "Last 90 Days" : `${curYear} Year`;
    const spaceOn = (id) =>
      typeof CORE.isSpaceEnabled === "function" ? CORE.isSpaceEnabled(safeSettings, id) : true;
    const tasksOn = spaceOn("calendar");
    const readingOn = spaceOn("library");
    const studioOn = spaceOn("studio");
    const jotSpaceEnabled = spaceOn("jots");
    const galleryOn = spaceOn("gallery");
    const bookmarksOn = spaceOn("bookmarks");
    const homelabOn = Boolean(safeSettings.showServerTab);
    const emailOn = Boolean(safeSettings.showEmailTab || safeSettings.enableEmail);
    const rawHabitsList = Array.isArray(safeData.habits) ? safeData.habits.filter((h) => h && !h.archived) : [];
    const habitsOn = safeSettings.showHabits !== false && (safeSettings.showHabits === true || rawHabitsList.length > 0);

    const rawProfileName = String(safeSettings.greetingName || safeSettings.userName || "").trim();
    const displayName = rawProfileName || "Atelier";
    const initials = getProfileInitials(rawProfileName);

    // =========================================================================
    // 1. BOOKMARKS ANALYTICS (Full Grimoire Profile & Stats parity)
    // =========================================================================
    const rawBookmarks = Array.isArray(safeData.bookmarks)
      ? safeData.bookmarks.filter((b) => b && typeof b === "object" && (b.url || b.title))
      : [];
    const { byUrl: settingsColByUrl, declaredNames } = buildCollectionUrlLookup(safeSettings);

    let bmAddedThisWeek = 0;
    let bmUnread = 0;
    let bmRead = 0;
    let bmArchived = 0;
    let bmFlagged = 0;
    let bmStarred = 0;
    let bmTotalOpens = 0;

    const domainCounts = new Map();
    const collectionCounts = new Map(); // low -> { name, count }
    const kindCounts = new Map();
    const bmDateList = [];
    let generalOnlyCount = 0;

    for (const [low, cName] of declaredNames.entries()) {
      collectionCounts.set(low, { name: cName, count: 0 });
    }

    const enrichedBookmarks = rawBookmarks.map((bm, idx) => {
      const url = String(bm.url || "").trim();
      const urlKey = resolveUrlKey(url);
      const domain = resolveDomain(bm);
      const createdRaw = String(bm.created || bm.created_at || bm.added_at || "").trim();
      const updatedRaw = String(bm.updated || bm.updated_at || "").trim();
      const createdDate = extractIsoDate(createdRaw || updatedRaw);
      const opens = Math.max(0, Math.round(Number(bm.openedTimes ?? bm.opened_times ?? bm.opens) || 0));

      const isArchived = bm.status === "archived" || bm.archived === true;
      const isUnread = !isArchived && (bm.status === "unread" || bm.read === false);
      const isRead = !isArchived && !isUnread;
      const isFlagged = Boolean(bm.flagged || bm.important || Number(bm.importance) >= 2);
      const isStarred = Boolean(bm.starred);

      if (isArchived) bmArchived += 1;
      else if (isUnread) bmUnread += 1;
      else bmRead += 1;

      if (isFlagged) bmFlagged += 1;
      if (isStarred) bmStarred += 1;
      bmTotalOpens += opens;

      if (createdDate) {
        bmDateList.push(createdDate);
        const age = diffUtcDays(createdDate, today);
        if (Number.isFinite(age) && age >= 0 && age < 7) {
          bmAddedThisWeek += 1;
        }
      }

      if (domain) {
        domainCounts.set(domain, (domainCounts.get(domain) || 0) + 1);
      }

      const bmCols = new Map();
      const addCol = (c) => {
        const clean = String(c || "").trim();
        if (!clean) return;
        const low = clean.toLowerCase();
        if (!bmCols.has(low)) bmCols.set(low, clean);
      };
      if (Array.isArray(bm.collections)) {
        for (const c of bm.collections) addCol(c);
      }
      if (Array.isArray(bm.channels)) {
        for (const c of bm.channels) addCol(c);
      }
      if (urlKey && settingsColByUrl.has(urlKey)) {
        for (const c of settingsColByUrl.get(urlKey)) addCol(c);
      }
      const cat = String(bm.category || "").trim();
      if (cat && !/^(?:general|uncategorized)$/i.test(cat)) {
        addCol(cat);
      } else if (cat && bmCols.size === 0) {
        generalOnlyCount += 1;
      }

      for (const [low, cName] of bmCols.entries()) {
        const prev = collectionCounts.get(low);
        if (prev) prev.count += 1;
        else collectionCounts.set(low, { name: cName, count: 1 });
      }

      const rawKind = String(bm.kind || "").trim().toLowerCase();
      const kind = KIND_LABELS[rawKind]
        ? rawKind
        : typeof CORE.classifyBookmarkKind === "function"
          ? CORE.classifyBookmarkKind(url, bm.title || "", bm.tags || [])
          : "article";
      kindCounts.set(kind, (kindCounts.get(kind) || 0) + 1);

      return {
        title: String(bm.title || domain || url || "Bookmark").trim(),
        url,
        domain,
        category: cat || "General",
        collections: Array.from(bmCols.values()),
        kind,
        created: createdDate,
        sortStamp: createdRaw || updatedRaw || "",
        openedTimes: opens,
        image: String(bm.image || bm.imageUrl || bm.image_url || "").trim(),
        icon: String(bm.icon || bm.iconUrl || bm.icon_url || "").trim(),
        starred: isStarred,
        flagged: isFlagged,
        status: isArchived ? "archived" : isUnread ? "unread" : "active",
        accentSeed:
          bm.accentSeed ||
          (typeof CORE.buildBookmarkAccentSeed === "function" ? CORE.buildBookmarkAccentSeed(domain || url) : null),
        _idx: idx,
      };
    });

    if (collectionCounts.size === 0 && generalOnlyCount > 0) {
      collectionCounts.set("general", { name: "General", count: generalOnlyCount });
    }

    const totalBm = enrichedBookmarks.length;
    const sortedCollections = Array.from(collectionCounts.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    );
    const topCollection =
      sortedCollections.length > 0 && sortedCollections[0].count > 0
        ? { name: sortedCollections[0].name, count: sortedCollections[0].count }
        : sortedCollections.length > 0
          ? { name: sortedCollections[0].name, count: sortedCollections[0].count }
          : null;
    const topCollections = sortedCollections.slice(0, 8).map((c) => ({
      name: c.name,
      count: c.count,
      pct: totalBm > 0 ? Math.round((c.count / totalBm) * 100) : 0,
    }));

    const topDomains = Array.from(domainCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([domain, count]) => ({
        domain,
        count,
        pct: totalBm > 0 ? Math.round((count / totalBm) * 100) : 0,
      }));

    const bmTimelineWeeks = buildWeeklyTimeline(bmDateList, today, 8, weekStartsOn);

    const activePool = enrichedBookmarks.filter((b) => b.status !== "archived");
    const latestPool = activePool.length > 0 ? activePool : enrichedBookmarks;
    const latestBookmarks = latestPool
      .slice()
      .sort((a, b) => {
        const dc = String(b.sortStamp || b.created || "").localeCompare(String(a.sortStamp || a.created || ""));
        return dc !== 0 ? dc : a._idx - b._idx;
      })
      .slice(0, 6)
      .map(({ _idx, sortStamp, ...rest }) => rest);

    const mostOpenedBookmarks = enrichedBookmarks
      .filter((b) => b.openedTimes > 0)
      .sort((a, b) => {
        if (b.openedTimes !== a.openedTimes) return b.openedTimes - a.openedTimes;
        return String(b.sortStamp || b.created || "").localeCompare(String(a.sortStamp || a.created || ""));
      })
      .slice(0, 6)
      .map(({ _idx, sortStamp, ...rest }) => rest);

    const kindBreakdown = Array.from(kindCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([kind, count]) => ({
        kind,
        label: KIND_LABELS[kind] || kind,
        count,
        pct: totalBm > 0 ? Math.round((count / totalBm) * 100) : 0,
      }));

    // =========================================================================
    // 2. TASKS & PROJECTS ANALYTICS
    // =========================================================================
    const openTasks = (Array.isArray(safeData.openTasks) ? safeData.openTasks : []).filter(
      (t) => t && typeof t === "object" && !t.isEmail
    );
    let tasksOverdue = 0;
    let tasksDueToday = 0;
    const openByPath = new Map();
    for (const t of openTasks) {
      const due = extractIsoDate(t.due);
      const sched = extractIsoDate(t.scheduled);
      if (due && due < today) tasksOverdue += 1;
      if (due === today || (!due && sched === today)) tasksDueToday += 1;
      if (t.path) openByPath.set(t.path, (openByPath.get(t.path) || 0) + 1);
    }

    const completedRaw = Array.isArray(safeData.completedLogFull)
      ? safeData.completedLogFull
      : Array.isArray(safeData.completedLog)
        ? safeData.completedLog
        : [];
    const completedTodayArr = Array.isArray(safeData.completedToday) ? safeData.completedToday : [];
    const mergedDone = [];
    const seenDone = new Set();
    for (const item of [...completedRaw, ...completedTodayArr]) {
      if (!item || typeof item !== "object") continue;
      const d = extractIsoDate(item.date || item.completion || item.completedAt || "");
      const txt = String(item.text || "").trim().toLowerCase();
      const key = `${d}|${txt}`;
      if (!txt || seenDone.has(key)) continue;
      seenDone.add(key);
      mergedDone.push({ text: item.text, date: d });
    }

    let completedThisWeek = 0;
    let completedTodayCount = 0;
    const doneDates = [];
    for (const item of mergedDone) {
      if (item.date) {
        doneDates.push(item.date);
        const age = diffUtcDays(item.date, today);
        if (Number.isFinite(age) && age >= 0 && age < 7) completedThisWeek += 1;
        if (item.date === today) completedTodayCount += 1;
      }
    }
    const tasksTimelineWeeks = buildWeeklyTimeline(doneDates, today, 8, weekStartsOn);

    const projectMeta =
      safeSettings.projectMeta && typeof safeSettings.projectMeta === "object" ? safeSettings.projectMeta : {};
    const ongoingProjects = Array.isArray(safeData.ongoingProjects) ? safeData.ongoingProjects : [];
    const topProjects = ongoingProjects
      .filter((p) => p && typeof p === "object")
      .map((p) => {
        const done = Math.max(0, Math.round(Number(p.done) || 0));
        const inferredOpen =
          p.open !== undefined
            ? Math.max(0, Math.round(Number(p.open) || 0))
            : p.total !== undefined && Number(p.total) >= done
              ? Math.max(0, Math.round(Number(p.total) - done))
              : openByPath.get(p.path) || 0;
        const total = done + inferredOpen;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const metaRec = projectMeta[p.path] || projectMeta[p.name] || {};
        const deadline = extractIsoDate(p.deadline || p.target_date || metaRec.deadline || "");
        return {
          name: String(p.name || "Untitled Project").trim(),
          path: String(p.path || "").trim(),
          goal: String(p.goal || "").trim(),
          open: inferredOpen,
          done,
          total,
          pct,
          deadline,
          _mtime: Number(p.mtime) || 0,
        };
      })
      .sort((a, b) => {
        if (Boolean(a.deadline) !== Boolean(b.deadline)) return a.deadline ? -1 : 1;
        if (b.total !== a.total) return b.total - a.total;
        return b._mtime - a._mtime;
      })
      .slice(0, 6)
      .map(({ _mtime, ...rest }) => rest);

    // =========================================================================
    // 3. READING & HIGHLIGHTS ANALYTICS
    // =========================================================================
    const unifiedBooks = gatherUnifiedBooks(safeData);
    const readingState = safeData.readingState && typeof safeData.readingState === "object" ? safeData.readingState : {};
    const yearlyGoal = Math.max(1, Math.round(Number(safeSettings.readingGoalYearly) || 12));

    let rAnalytics = null;
    if (typeof CORE.computeReadingAnalytics === "function") {
      rAnalytics = CORE.computeReadingAnalytics(unifiedBooks, readingState, curYear, yearlyGoal, { todayStr: today });
    }

    let localBooks = 0;
    let readingNow = 0;
    let finishedTotal = 0;
    let finishedThisYear = 0;
    const yearPrefix = `${curYear}-`;
    const rsBooks = readingState.books && typeof readingState.books === "object" ? readingState.books : {};

    for (const b of unifiedBooks) {
      const slug = String(b.slug || b.id || "");
      const prog = Math.max(0, Math.min(100, Number(b.progress) || 0));
      const st = normalizeBookStatusFallback(
        b.status || b.shelf || (prog >= 100 ? "finished" : prog > 0 ? "reading" : "unread")
      );
      if (b.downloaded || b.local_path || b.local_epub_path) localBooks += 1;
      if (st === "finished") {
        finishedTotal += 1;
        const finDate = String(b.finished_at || b.finishedAt || rsBooks[slug]?.finished_at || b.last_opened || "").trim();
        if (finDate.startsWith(yearPrefix)) finishedThisYear += 1;
      } else if (st === "reading" || b.on_deck || (prog > 0 && prog < 100)) {
        readingNow += 1;
      }
    }

    if (rAnalytics) {
      finishedTotal = Math.max(finishedTotal, Number(rAnalytics.finishedTotal) || 0);
      finishedThisYear = Math.max(finishedThisYear, Number(rAnalytics.finishedThisYear) || 0);
      localBooks = Math.max(localBooks, Number(rAnalytics.localCount) || 0);
      readingNow = Math.max(readingNow, Number(rAnalytics.readingCount) || 0);
    }

    const rLog = readingState.readingLog && typeof readingState.readingLog === "object" ? readingState.readingLog : {};
    let totalMinutesLog = 0;
    let yearMinutesLog = 0;
    let weekMinutesLog = 0;
    let readingDaysThisWeek = 0;
    const readingDates = [];
    const readingMinutesByDate = new Map();
    for (const [dk, mins] of Object.entries(rLog)) {
      const m = Math.max(0, Math.round(Number(mins) || 0));
      totalMinutesLog += m;
      if (String(dk).startsWith(yearPrefix)) yearMinutesLog += m;
      const iso = extractIsoDate(dk);
      if (iso && m > 0) {
        readingMinutesByDate.set(iso, (readingMinutesByDate.get(iso) || 0) + m);
        if (iso <= today) {
          readingDates.push(iso);
          const age = diffUtcDays(iso, today);
          if (Number.isFinite(age) && age >= 0 && age < 7) {
            readingDaysThisWeek += 1;
            weekMinutesLog += m;
          }
        }
      }
    }
    const readingTimelineWeeks = buildWeeklyTimeline(readingDates, today, 8, weekStartsOn);

    const rStats =
      safeData.readingStats && typeof safeData.readingStats === "object"
        ? safeData.readingStats
        : typeof CORE.computeReadingStats === "function"
          ? CORE.computeReadingStats(rLog, today)
          : { todayMin: 0, weekMin: 0, streakDays: 0 };

    const totalMinutes = Math.max(
      totalMinutesLog,
      Number(rAnalytics?.totalMinutesAll) || 0,
      Number(rStats?.weekMin) || 0,
      Number(rStats?.todayMin) || 0
    );
    const yearMinutes = Math.max(yearMinutesLog, Number(rAnalytics?.totalMinutesYear) || 0);
    const weekMinutes = Math.max(weekMinutesLog, Number(rStats?.weekMin) || 0);
    const todayMinutes = Math.max(Number(rStats?.todayMin) || 0, Number(rAnalytics?.todayMin) || 0);
    const readingStreak = Math.max(Number(rAnalytics?.streakDays) || 0, Number(rStats?.streakDays) || 0);
    const highlightsTotal = Math.max(
      Array.isArray(safeData.allHighlights) ? safeData.allHighlights.length : 0,
      Number(rAnalytics?.totalHighlights) || 0
    );
    const goalPct = Math.min(100, Math.round((finishedThisYear / yearlyGoal) * 100));

    const topRated = unifiedBooks
      .filter((b) => parseBookRating(b.rating) > 0)
      .slice()
      .sort((a, b) => {
        const rd = parseBookRating(b.rating) - parseBookRating(a.rating);
        if (rd !== 0) return rd;
        const pd = (Number(b.progress) || 0) - (Number(a.progress) || 0);
        if (pd !== 0) return pd;
        return String(a.title || "").localeCompare(String(b.title || ""));
      })
      .slice(0, 5)
      .map((b) => ({
        slug: String(b.slug || b.id || ""),
        title: String(b.title || "Untitled Book").trim(),
        author: String(b.author || "").trim(),
        rating: parseBookRating(b.rating),
        progress: Math.min(100, Math.max(0, Math.round(Number(b.progress) || 0))),
        status: normalizeBookStatusFallback(b.status || b.shelf),
        category: String(b.category || "").trim(),
        cover_path: String(b.cover_path || b.cover || "").trim(),
        vault_note_path: String(b.vault_note_path || b.path || "").trim(),
        local_epub_path: String(b.local_epub_path || b.local_path || "").trim(),
      }));

    const bookLastOpenedScore = (b) => {
      const slug = String(b.slug || b.id || "");
      const rsEntry = slug ? rsBooks[slug] : null;
      const ms = Number(b.last_opened_ms ?? b.lastOpenedMs ?? rsEntry?.last_opened_ms ?? 0);
      if (Number.isFinite(ms) && ms > 0) return ms;
      const raw = String(b.last_opened || b.lastOpened || rsEntry?.last_opened || "").trim();
      if (!raw) return 0;
      const parsed = Date.parse(raw.replace(" ", "T"));
      return Number.isFinite(parsed) ? parsed : 0;
    };

    const currentlyReading = unifiedBooks
      .filter((b) => {
        const prog = Math.max(0, Math.min(100, Number(b.progress) || 0));
        const st = normalizeBookStatusFallback(b.status || b.shelf);
        return st === "reading" || b.on_deck || (prog > 0 && prog < 100);
      })
      .slice()
      .sort((a, b) => {
        const msDiff = bookLastOpenedScore(b) - bookLastOpenedScore(a);
        if (msDiff !== 0) return msDiff;
        const pd = (Number(b.progress) || 0) - (Number(a.progress) || 0);
        if (pd !== 0) return pd;
        return String(a.title || "").localeCompare(String(b.title || ""));
      })
      .slice(0, 4)
      .map((b) => {
        const slug = String(b.slug || b.id || "");
        const rsEntry = slug ? rsBooks[slug] : null;
        return {
          slug,
          title: String(b.title || "Untitled Book").trim(),
          author: String(b.author || "").trim(),
          progress: Math.min(100, Math.max(0, Math.round(Number(b.progress) || 0))),
          category: String(b.category || "").trim(),
          cover_path: String(b.cover_path || b.cover || rsEntry?.cover_path || "").trim(),
          local_epub_path: String(b.local_epub_path || rsEntry?.epub_path || "").trim(),
          vault_note_path: String(b.vault_note_path || b.path || rsEntry?.vault_note_path || "").trim(),
        };
      });

    const rawHlPool = Array.isArray(safeData.allHighlights) && safeData.allHighlights.length > 0
      ? safeData.allHighlights
      : Array.isArray(safeData.echoQuotes)
        ? safeData.echoQuotes
        : [];
    let featuredHighlight = null;
    {
      const rankedHls = rawHlPool
        .filter((h) => h && typeof h === "object" && String(h.text || "").trim().length >= 18)
        .map((h, idx) => {
          const clean = String(h.text || "").replace(/\s+/g, " ").trim();
          const created = extractIsoDate(h.created || "");
          const idealLen = clean.length >= 36 && clean.length <= 165 ? 2 : 1;
          return {
            text: clean.length > 152 ? `${clean.slice(0, 148).replace(/\s+\S*$/, "")}…` : clean,
            bookTitle: String(h.bookTitle || h.title || "").trim(),
            author: String(h.author || "").trim(),
            bookPath: String(h.bookPath || "").trim(),
            epubPath: String(h.epubPath || "").trim(),
            slug: String(h.slug || "").trim(),
            created,
            _score: idealLen,
            _idx: idx,
          };
        })
        .sort((a, b) => {
          const dc = String(b.created || "").localeCompare(String(a.created || ""));
          if (dc !== 0) return dc;
          if (b._score !== a._score) return b._score - a._score;
          return a._idx - b._idx;
        });
      if (rankedHls.length > 0) {
        const { _score, _idx, ...pick } = rankedHls[0];
        featuredHighlight = pick;
      }
    }

    // =========================================================================
    // 4. CREATIVE, JOTS & GALLERY ANALYTICS
    // =========================================================================
    const rawJots =
      Array.isArray(safeData.nativeJots) && safeData.nativeJots.length > 0
        ? safeData.nativeJots
        : Array.isArray(safeData.jots)
          ? safeData.jots
          : [];
    const activeJots = rawJots.filter((m) => m && typeof m === "object" && !m.archived);

    let jotsTotal = activeJots.length;
    let jotsStreak = 0;
    let activeDays = 0;
    if (typeof CORE.buildJotActivityHeatmap === "function" && activeJots.length > 0) {
      const hm = CORE.buildJotActivityHeatmap(activeJots, today, 12);
      jotsTotal = Number(hm.totalJots) || activeJots.length;
      jotsStreak = Number(hm.streakDays) || 0;
      activeDays = Number(hm.activeDays) || 0;
    } else if (activeJots.length > 0) {
      const daySet = new Set();
      for (const m of activeJots) {
        const d = extractIsoDate(m.date || m.timestamp || m.ts || "");
        if (d) daySet.add(d);
      }
      activeDays = daySet.size;
      let cursor = daySet.has(today) ? today : daySet.has(addUtcDays(today, -1)) ? addUtcDays(today, -1) : "";
      while (cursor && daySet.has(cursor)) {
        jotsStreak += 1;
        cursor = addUtcDays(cursor, -1);
      }
    }

    let jotsThisWeek = 0;
    const jotDates = [];
    for (const m of activeJots) {
      const d = extractIsoDate(m.date || m.timestamp || m.ts || "");
      if (d) {
        jotDates.push(d);
        const age = diffUtcDays(d, today);
        if (Number.isFinite(age) && age >= 0 && age < 7) jotsThisWeek += 1;
      }
    }
    const creativeTimelineWeeks = buildWeeklyTimeline(jotDates, today, 8, weekStartsOn);

    const contentItems = Array.isArray(safeData.contentItems) ? safeData.contentItems : [];
    let scriptsActive = 0;
    let scriptsPublished = 0;
    for (const sc of contentItems) {
      if (!sc || typeof sc !== "object" || sc.isNonScriptDoc) continue;
      const st = String(sc.status || "").toLowerCase();
      if (st === "published") scriptsPublished += 1;
      else if (st !== "archived") scriptsActive += 1;
    }

    const canvasesTotal = Array.isArray(safeData.canvases) ? safeData.canvases.length : 0;
    const galleryArr = Array.isArray(safeData.galleryMedia)
      ? safeData.galleryMedia
      : Array.isArray(safeData.galleryItems)
        ? safeData.galleryItems
        : [];
    const galleryTotal = galleryArr.length;
    const favGallerySet = new Set(
      Array.isArray(safeSettings.galleryFavorites) ? safeSettings.galleryFavorites.map((p) => String(p || "")) : []
    );
    const visualPreview = galleryArr
      .filter((m) => {
        if (!m || typeof m !== "object" || !m.path) return false;
        const p = String(m.path || "");
        const ext = String(m.ext || p.split(".").pop() || "").toLowerCase();
        const isImg = m.kind === "image" || ["png", "jpg", "jpeg", "webp", "avif", "gif"].includes(ext);
        if (!isImg) return false;
        if (/wave14-og-cover|w14-task-att/i.test(p)) return false;
        return true;
      })
      .map((m, idx) => {
        const p = String(m.path || "");
        const base = String(m.name || p.split("/").pop() || "").trim();
        const isFav = favGallerySet.has(p) ? 1 : 0;
        const isInImages = p.toLowerCase().startsWith("assets/images/") ? 1 : 0;
        const isScreenshot = /^screenshot\b|^img_\d|^screen\s+shot/i.test(base) ? 1 : 0;
        const rank = isFav * 10 + isInImages * 4 + (isScreenshot ? 0 : 3);
        return {
          name: base,
          path: p,
          folder: String(m.folder || "").trim(),
          _rank: rank,
          _mtime: Number(m.mtime) || 0,
          _idx: idx,
        };
      })
      .sort((a, b) => b._rank - a._rank || b._mtime - a._mtime || a._idx - b._idx)
      .slice(0, 4)
      .map(({ _rank, _mtime, _idx, ...rest }) => rest);

    const recencySortedBm = latestPool.slice().sort((a, b) => {
      const dc = String(b.sortStamp || b.created || "").localeCompare(String(a.sortStamp || a.created || ""));
      return dc !== 0 ? dc : a._idx - b._idx;
    });
    const visualBookmarks = [
      ...recencySortedBm.filter((b) => Boolean(b.image) && !/wave14-og-cover/i.test(String(b.image || ""))),
      ...recencySortedBm.filter((b) => !b.image || /wave14-og-cover/i.test(String(b.image || ""))),
    ]
      .filter((b, i, arr) => arr.findIndex((x) => x.url === b.url) === i)
      .slice(0, 2)
      .map(({ _idx, sortStamp, ...rest }) => rest);
    const boardsObj =
      safeSettings.galleryBoards && typeof safeSettings.galleryBoards === "object" ? safeSettings.galleryBoards : {};
    const galleryBoards = Object.keys(boardsObj).filter((k) => k && !k.startsWith("__")).length;
    const flowsCount = Array.isArray(safeSettings.bookmarkFlows) ? safeSettings.bookmarkFlows.length : 0;

    // =========================================================================
    // 5. UNIFIED CROSS-STUDIO OVERVIEW (Daily Log, Pulse, Streaks, Stacked Timeline & Goals)
    // =========================================================================
    const rawDailyNotes =
      safeData.dailyNotes instanceof Set
        ? Array.from(safeData.dailyNotes)
        : Array.isArray(safeData.dailyNotes)
          ? safeData.dailyNotes
          : [];
    const dailyNoteSet = new Set();
    const dailyDatesPastOrToday = [];
    let dailyNotesThisWeek = 0;
    for (const rawDn of rawDailyNotes) {
      const iso = extractIsoDate(rawDn);
      if (!iso) continue;
      dailyNoteSet.add(iso);
      if (iso <= today) {
        dailyDatesPastOrToday.push(iso);
        const age = diffUtcDays(iso, today);
        if (Number.isFinite(age) && age >= 0 && age < 7) dailyNotesThisWeek += 1;
      }
    }
    let dailyStreak = 0;
    {
      let cursor = dailyNoteSet.has(today) ? today : dailyNoteSet.has(addUtcDays(today, -1)) ? addUtcDays(today, -1) : "";
      while (cursor && dailyNoteSet.has(cursor)) {
        dailyStreak += 1;
        cursor = addUtcDays(cursor, -1);
      }
    }

    const writingDates = [...(jotSpaceEnabled ? jotDates : []), ...dailyDatesPastOrToday];
    const writingTimelineWeeks = buildWeeklyTimeline(writingDates, today, 8, weekStartsOn);

    // =========================================================================
    // 5A. UNIVERSAL VAULT PULSE (Zero-I/O TFile.stat / fallback), DEEP FOCUS,
    //     HABITS, CREATIVE SUB-BREAKDOWNS & QUIET SIGNALS (HOMELAB / EMAIL)
    // =========================================================================
    const vns = safeData.vaultNoteStats && typeof safeData.vaultNoteStats === "object" ? safeData.vaultNoteStats : null;
    const rawRecentNotes = Array.isArray(vns?.recentNotes)
      ? vns.recentNotes
      : Array.isArray(vns?.recentEdited)
      ? vns.recentEdited
      : Array.isArray(safeData.recentNotes)
      ? safeData.recentNotes
      : [];
    const vaultTouchesByDay = new Map();
    if (vns?.dailyTouches && typeof vns.dailyTouches === "object") {
      for (const [k, v] of Object.entries(vns.dailyTouches)) {
        const iso = extractIsoDate(k);
        const cnt = Math.max(0, Math.round(Number(v) || 0));
        if (iso && iso <= today && cnt > 0) vaultTouchesByDay.set(iso, cnt);
      }
    } else {
      for (const rn of rawRecentNotes) {
        const iso = extractIsoDate(rn?.mtime || rn?.date || rn?.updated || "");
        if (iso && iso <= today) vaultTouchesByDay.set(iso, (vaultTouchesByDay.get(iso) || 0) + 1);
      }
    }
    for (const d of dailyDatesPastOrToday) {
      if (!vaultTouchesByDay.has(d)) vaultTouchesByDay.set(d, 1);
    }

    let notesInHorizon = 0;
    let notesEdited7d = 0;
    let notesEdited30d = 0;
    for (const [d, cnt] of vaultTouchesByDay.entries()) {
      const age = diffUtcDays(d, today);
      if (Number.isFinite(age) && age >= 0) {
        if (age < horizonDays) notesInHorizon += cnt;
        if (age < 7) notesEdited7d += cnt;
        if (age < 30) notesEdited30d += cnt;
      }
    }
    const vaultTotalNotes = Math.max(
      Number(vns?.totalNotes) || 0,
      rawRecentNotes.length,
      dailyDatesPastOrToday.length
    );
    const vaultEstimatedWords = Math.max(
      0,
      Math.round(Number(vns?.estimatedWords ?? vns?.estimatedWords30d ?? vns?.estimatedTotalWords) || 0)
    );
    const topFolders = Array.isArray(vns?.topFolders) ? vns.topFolders.slice(0, 6) : [];
    const topTags = Array.isArray(vns?.topTags) ? vns.topTags.slice(0, 8) : [];
    const recentNotesDesk = rawRecentNotes
      .filter((n) => n && (n.path || n.basename || n.title))
      .slice(0, 6)
      .map((n) => ({
        title: String(n.title || n.basename || String(n.path || "").split("/").pop().replace(/\.md$/i, "")).trim(),
        path: String(n.path || "").trim(),
        folder: String(n.folder || "").trim(),
        snippet: String(n.snippet || "").trim(),
        mtime: Number(n.mtime) || 0,
        date: extractIsoDate(n.mtime || n.date || "") || "",
      }));

    // Deep Focus Sprints (settings.focusLog + completed Focus entries from Daily Notes)
    const focusByDay = new Map(); // iso -> { min, sessions }
    const rawFocusLog = safeSettings.focusLog && typeof safeSettings.focusLog === "object" ? safeSettings.focusLog : {};
    for (const [rawDay, entry] of Object.entries(rawFocusLog)) {
      const iso = extractIsoDate(rawDay);
      if (!iso || iso > today) continue;
      const min = Math.max(0, Math.round(typeof entry === "number" ? entry : Number(entry?.min || entry?.minutes) || 0));
      const sessions = Math.max(min > 0 ? 1 : 0, Math.round(typeof entry === "object" ? Number(entry?.sessions) || 0 : 1));
      if (min > 0 || sessions > 0) focusByDay.set(iso, { min, sessions });
    }
    for (const t of mergedDone) {
      const txt = String(t?.text || "");
      const fm = txt.match(/(\d+)\s*m(?:in)?\s+focus\b/i);
      if (!fm) continue;
      const iso = extractIsoDate(t.completion || t.completedAt || t.due || "");
      if (!iso || iso > today) continue;
      const mins = Math.max(1, Math.min(360, Number(fm[1]) || 25));
      if (!rawFocusLog[iso]) {
        const cur = focusByDay.get(iso) || { min: 0, sessions: 0 };
        cur.min += mins;
        cur.sessions += 1;
        focusByDay.set(iso, cur);
      }
    }
    let focusTotalMin = 0;
    let focusHorizonMin = 0;
    let focusHorizonSessions = 0;
    let focusTodayMin = focusByDay.get(today)?.min || 0;
    for (const [iso, f] of focusByDay.entries()) {
      focusTotalMin += f.min;
      const age = diffUtcDays(iso, today);
      if (Number.isFinite(age) && age >= 0 && age < horizonDays) {
        focusHorizonMin += f.min;
        focusHorizonSessions += f.sessions;
      }
    }

    // Habits Telemetry (cadence-fair, active-period aware, handles both Array log & object-map log, zero guilt)
    const toHabitLogSet = (h) => {
      const out = new Set();
      if (!h || !h.log) return out;
      if (Array.isArray(h.log)) {
        for (const item of h.log) {
          const iso = extractIsoDate(item);
          if (iso) out.add(iso);
        }
      } else if (typeof h.log === "object") {
        for (const [dk, val] of Object.entries(h.log)) {
          if (!val) continue;
          const iso = extractIsoDate(dk);
          if (iso) out.add(iso);
        }
      }
      return out;
    };

    const habitsByDay = new Map();
    const habitSummaries = [];
    let habitsDoneToday = 0;
    let habitsRate30Sum = 0;

    // Determine the earliest logged habit day within the last 30 days so fresh/day-1 vaults
    // reflect accurate active-period adherence (e.g., 2/3 checked today -> 67%, never 0%!)
    const habitLogSets = rawHabitsList.map((h) => toHabitLogSet(h));
    let globalEarliestOff = -1;
    rawHabitsList.forEach((h, idx) => {
      const logSet = habitLogSets[idx];
      for (let off = 0; off < 30; off++) {
        const ds = addUtcDays(today, -off);
        if (logSet.has(ds) || (off === 0 && h.doneToday)) {
          if (off > globalEarliestOff) globalEarliestOff = off;
        }
      }
      const createdIso = extractIsoDate(h.created || h.createdAt || h.startDate || "");
      if (createdIso) {
        const ageDays = diffIsoDays(today, createdIso);
        if (Number.isFinite(ageDays) && ageDays >= 0) {
          const clampedAge = Math.min(29, ageDays);
          if (clampedAge > globalEarliestOff) globalEarliestOff = clampedAge;
        }
      }
    });
    const activePeriodDays = globalEarliestOff >= 0 ? Math.max(1, Math.min(30, globalEarliestOff + 1)) : 30;

    rawHabitsList.forEach((h, idx) => {
      const logSet = habitLogSets[idx];
      const doneToday = Boolean(h.doneToday || logSet.has(today));
      if (doneToday) habitsDoneToday += 1;
      let d7 = 0;
      let d30 = 0;
      for (let off = 0; off < 30; off++) {
        const ds = addUtcDays(today, -off);
        const checkedOnDay = logSet.has(ds) || (off === 0 && doneToday);
        if (checkedOnDay) {
          d30 += 1;
          if (off < 7) d7 += 1;
          habitsByDay.set(ds, (habitsByDay.get(ds) || 0) + 1);
        }
      }
      const targetWeek = Math.max(1, Math.min(7, Number(h.targetPerWeek || (h.cadence === "weekdays" ? 5 : 7)) || 7));
      const activeWindow7 = Math.min(7, activePeriodDays);
      const expected7 = Math.max(1, Math.round((targetWeek / 7) * activeWindow7));
      const expectedActive = Math.max(1, Math.round((targetWeek / 7) * activePeriodDays));
      const rate7d = Math.min(100, Math.round((d7 / expected7) * 100));
      const rate30d = Math.min(100, Math.round((d30 / expectedActive) * 100));
      habitsRate30Sum += rate30d;
      const cleanName = String(h.title || h.name || "Habit").trim();
      habitSummaries.push({
        id: String(h.id || h.title || h.name || ""),
        name: cleanName,
        title: cleanName,
        icon: String(h.icon || "check"),
        doneToday,
        streak: Math.max(0, Number(h.streak) || 0),
        d7,
        d30,
        rate7d,
        rate30d,
        cadence: String(h.cadence || "daily"),
      });
    });
    const habitsAvgRate30 = habitSummaries.length > 0 ? Math.round(habitsRate30Sum / habitSummaries.length) : 0;

    // Creative sub-breakdowns (for Jots-only, Content-only, Gallery-only)
    const jotTagCounts = new Map();
    for (const m of Array.isArray(safeData.nativeJots) ? safeData.nativeJots : []) {
      for (const tg of Array.isArray(m?.tags) ? m.tags : []) {
        const clean = String(tg || "").replace(/^#+/, "").trim().toLowerCase();
        if (clean) jotTagCounts.set(clean, (jotTagCounts.get(clean) || 0) + 1);
      }
    }
    const topJotTags = Array.from(jotTagCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));

    const stageCounts = new Map();
    for (const c of Array.isArray(safeData.contentItems) ? safeData.contentItems : []) {
      const st = String(c?.status || "Idea").trim();
      stageCounts.set(st, (stageCounts.get(st) || 0) + 1);
    }
    const stageBreakdown = Array.from(stageCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([stage, count]) => ({ stage, count }));

    const galleryBoardsList = Object.entries(boardsObj)
      .filter(([k]) => k && !k.startsWith("__"))
      .map(([name, val]) => ({
        name,
        count: Array.isArray(val) ? val.length : Number(val?.count) || 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const creativeEnabledKinds = (studioOn ? 1 : 0) + (jotSpaceEnabled ? 1 : 0) + (galleryOn ? 1 : 0);
    const creativeLabel =
      creativeEnabledKinds > 1 ? "Studio" : studioOn ? "Content" : galleryOn ? "Gallery" : jotSpaceEnabled ? "Jots" : "Studio";

    // Quiet Homelab & Email overview signals
    const hlConnectors = Array.isArray(safeSettings.homelabConnectors)
      ? safeSettings.homelabConnectors.filter((c) => c && c.enabled !== false)
      : [];
    const hlOnline = hlConnectors.length > 0 ? hlConnectors.length : safeData.homelabVitals ? 1 : 0;
    const rawEmails = Array.isArray(safeData.emailTriageItems) ? safeData.emailTriageItems : [];
    const emailUnread = rawEmails.filter((e) => e && e.unread).length;
    const signals = {
      homelab: homelabOn ? { enabled: true, services: hlOnline, hasVitals: Boolean(safeData.homelabVitals) } : null,
      email: emailOn ? { enabled: true, total: rawEmails.length, unread: emailUnread } : null,
    };

    // =========================================================================
    // 5B. STRICTLY SPACE-FILTERED STREAMS, HORIZON SERIES & ANTI-SHAME RHYTHM
    // =========================================================================
    const tasksByDay = new Map();
    if (tasksOn) {
      for (const d of doneDates) {
        if (d && d <= today) tasksByDay.set(d, (tasksByDay.get(d) || 0) + 1);
      }
    }
    const readingActiveByDay = new Map();
    if (readingOn) {
      for (const [d, mins] of readingMinutesByDate.entries()) {
        if (d && d <= today && mins > 0) readingActiveByDay.set(d, mins);
      }
    }
    const notesByDay = new Map();
    if (jotSpaceEnabled) {
      for (const d of jotDates) {
        if (d && d <= today) notesByDay.set(d, (notesByDay.get(d) || 0) + 1);
      }
    }
    for (const [d, cnt] of vaultTouchesByDay.entries()) {
      notesByDay.set(d, (notesByDay.get(d) || 0) + cnt);
    }
    const bookmarksByDay = new Map();
    if (bookmarksOn) {
      for (const d of bmDateList) {
        if (d && d <= today) bookmarksByDay.set(d, (bookmarksByDay.get(d) || 0) + 1);
      }
    }

    const allActiveDaySet = new Set();
    for (const d of tasksByDay.keys()) allActiveDaySet.add(d);
    for (const d of readingActiveByDay.keys()) allActiveDaySet.add(d);
    for (const d of notesByDay.keys()) allActiveDaySet.add(d);
    for (const d of bookmarksByDay.keys()) allActiveDaySet.add(d);
    for (const d of focusByDay.keys()) allActiveDaySet.add(d);
    if (habitsOn) {
      for (const d of habitsByDay.keys()) allActiveDaySet.add(d);
    }

    let studioStreak = 0;
    {
      let cursor = allActiveDaySet.has(today)
        ? today
        : allActiveDaySet.has(addUtcDays(today, -1))
          ? addUtcDays(today, -1)
          : "";
      while (cursor && allActiveDaySet.has(cursor)) {
        studioStreak += 1;
        cursor = addUtcDays(cursor, -1);
      }
    }

    const buildDayCell = (iso) => {
      const dt = parseUtcIso(iso);
      const tCnt = tasksByDay.get(iso) || 0;
      const rMin = readingActiveByDay.get(iso) || 0;
      const nCnt = notesByDay.get(iso) || 0;
      const bCnt = bookmarksByDay.get(iso) || 0;
      const fMin = focusByDay.get(iso)?.min || 0;
      const hCnt = habitsOn ? habitsByDay.get(iso) || 0 : 0;
      const streamsActive =
        (tCnt > 0 ? 1 : 0) +
        (rMin > 0 ? 1 : 0) +
        (nCnt > 0 ? 1 : 0) +
        (bCnt > 0 ? 1 : 0) +
        (fMin > 0 ? 1 : 0) +
        (hCnt > 0 ? 1 : 0);
      const totalEvents = tCnt + (rMin > 0 ? 1 : 0) + nCnt + bCnt + (fMin > 0 ? 1 : 0) + hCnt;
      const level = streamsActive === 0 ? 0 : streamsActive >= 3 || totalEvents >= 5 ? 3 : streamsActive === 2 || totalEvents >= 2 ? 2 : 1;
      return {
        date: iso,
        dayNum: dt ? dt.getUTCDate() : Number(iso.slice(8, 10)) || 0,
        label: formatShortMonthDay(iso),
        tasks: tCnt,
        readingMin: rMin,
        notes: nCnt,
        bookmarks: bCnt,
        focusMin: fMin,
        habits: hCnt,
        streamsActive,
        totalEvents,
        level,
        hasDailyNote: dailyNoteSet.has(iso),
        isToday: iso === today,
      };
    };

    const pulse14 = [];
    let activeDays14 = 0;
    for (let offset = 13; offset >= 0; offset--) {
      const cell = buildDayCell(addUtcDays(today, -offset));
      if (cell.streamsActive > 0) activeDays14 += 1;
      pulse14.push(cell);
    }

    // Horizon-aware pulse & chart series (7d daily, 30d 5-wk, 90d 13-wk, year 12-mo)
    const pulseHorizonDays = horizon === "7d" ? 7 : horizon === "30d" ? 30 : 14;
    const pulseHorizon = [];
    let horizonActiveDays = 0;
    const dowTotals = [0, 0, 0, 0, 0, 0, 0];
    for (let offset = horizonDays - 1; offset >= 0; offset--) {
      const iso = addUtcDays(today, -offset);
      const cell = buildDayCell(iso);
      if (cell.streamsActive > 0) {
        horizonActiveDays += 1;
        const dt = parseUtcIso(iso);
        if (dt) dowTotals[dt.getUTCDay()] += cell.totalEvents;
      }
      if (offset < pulseHorizonDays) pulseHorizon.push(cell);
    }

    const buildHorizonSeries = () => {
      if (horizon === "7d") {
        const days = [];
        for (let off = 6; off >= 0; off--) {
          const iso = addUtcDays(today, -off);
          const c = buildDayCell(iso);
          const dt = parseUtcIso(iso);
          const dowNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
          days.push({
            label: dt ? dowNames[dt.getUTCDay()] : c.label,
            weekStart: iso,
            weekEnd: iso,
            tasks: c.tasks,
            reading: c.readingMin > 0 ? 1 : 0,
            writing: c.notes + (c.focusMin > 0 ? 1 : 0) + c.habits,
            bookmarks: c.bookmarks,
            total: c.tasks + (c.readingMin > 0 ? 1 : 0) + c.notes + (c.focusMin > 0 ? 1 : 0) + c.habits + c.bookmarks,
          });
        }
        return days;
      }
      if (horizon === "year") {
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const dtNow = parseUtcIso(today) || new Date();
        const out = [];
        const byMonth = new Map();
        for (let m = 11; m >= 0; m--) {
          const d = new Date(Date.UTC(dtNow.getUTCFullYear(), dtNow.getUTCMonth() - m, 1));
          const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
          const row = {
            label: months[d.getUTCMonth()],
            weekStart: `${key}-01`,
            weekEnd: `${key}-31`,
            tasks: 0,
            reading: 0,
            writing: 0,
            bookmarks: 0,
            total: 0,
          };
          byMonth.set(key, row);
          out.push(row);
        }
        const bump = (map, field, isPresence = false) => {
          for (const [iso, val] of map.entries()) {
            const k = iso.slice(0, 7);
            const row = byMonth.get(k);
            if (!row) continue;
            const inc = isPresence ? (val > 0 ? 1 : 0) : typeof val === "object" ? (val.sessions || 1) : Number(val) || 0;
            row[field] += inc;
            row.total += inc;
          }
        };
        bump(tasksByDay, "tasks");
        bump(readingActiveByDay, "reading", true);
        bump(notesByDay, "writing");
        bump(focusByDay, "writing", true);
        if (habitsOn) bump(habitsByDay, "writing");
        bump(bookmarksByDay, "bookmarks");
        return out;
      }
      const wkCnt = horizon === "90d" ? 13 : 5;
      const tW = tasksOn ? buildWeeklyTimeline(doneDates, today, wkCnt, weekStartsOn) : buildWeeklyTimeline([], today, wkCnt, weekStartsOn);
      const rW = readingOn
        ? buildWeeklyTimeline(Array.from(readingActiveByDay.keys()), today, wkCnt, weekStartsOn)
        : buildWeeklyTimeline([], today, wkCnt, weekStartsOn);
      const wDates = [...Array.from(notesByDay.keys()), ...Array.from(focusByDay.keys()), ...(habitsOn ? Array.from(habitsByDay.keys()) : [])];
      const wW = buildWeeklyTimeline(wDates, today, wkCnt, weekStartsOn);
      const bW = bookmarksOn ? buildWeeklyTimeline(bmDateList, today, wkCnt, weekStartsOn) : buildWeeklyTimeline([], today, wkCnt, weekStartsOn);
      return tW.map((tw, idx) => {
        const tVal = Number(tw.count) || 0;
        const rVal = Number(rW[idx]?.count) || 0;
        const wVal = Number(wW[idx]?.count) || 0;
        const bVal = Number(bW[idx]?.count) || 0;
        return {
          label: tw.label,
          weekStart: tw.weekStart,
          weekEnd: tw.weekEnd,
          tasks: tVal,
          reading: rVal,
          writing: wVal,
          bookmarks: bVal,
          total: tVal + rVal + wVal + bVal,
        };
      });
    };

    const horizonSeries = buildHorizonSeries();

    const overviewTimelineWeeks = tasksTimelineWeeks.map((tw, idx) => {
      const tVal = tasksOn ? Number(tw.count) || 0 : 0;
      const rVal = readingOn ? Number(readingTimelineWeeks[idx]?.count) || 0 : 0;
      const wVal = Number(writingTimelineWeeks[idx]?.count) || 0;
      const bVal = bookmarksOn ? Number(bmTimelineWeeks[idx]?.count) || 0 : 0;
      return {
        label: tw.label,
        weekStart: tw.weekStart,
        weekEnd: tw.weekEnd,
        tasks: tVal,
        reading: rVal,
        writing: wVal,
        bookmarks: bVal,
        total: tVal + rVal + wVal + bVal,
      };
    });

    const streamTotalsHorizon = horizonSeries.reduce(
      (acc, w) => {
        acc.tasks += w.tasks;
        acc.reading += w.reading;
        acc.writing += w.writing;
        acc.bookmarks += w.bookmarks;
        acc.total += w.total;
        return acc;
      },
      { tasks: 0, reading: 0, writing: 0, bookmarks: 0, total: 0 }
    );

    const streamTotals8w = overviewTimelineWeeks.reduce(
      (acc, w) => {
        acc.tasks += w.tasks;
        acc.reading += w.reading;
        acc.writing += w.writing;
        acc.bookmarks += w.bookmarks;
        acc.total += w.total;
        return acc;
      },
      { tasks: 0, reading: 0, writing: 0, bookmarks: 0, total: 0 }
    );

    const rawGoals = Array.isArray(safeData.goals) ? safeData.goals : [];
    const activeGoals = rawGoals
      .filter((g) => {
        if (!g || typeof g !== "object") return false;
        const gp = String(g.path || "").replace(/\\/g, "/").toLowerCase();
        if (gp.startsWith("templates/") || gp.includes("/templates/") || gp.startsWith("4-archives/")) return false;
        const st = String(g.status || "").trim().toLowerCase();
        return !["done", "completed", "complete", "archived"].includes(st);
      })
      .map((g) => ({
        name: String(g.name || g.title || "").trim(),
        path: String(g.path || "").trim(),
        status: String(g.status || "").trim(),
      }))
      .filter((g) => g.name)
      .slice(0, 4);

    const rawAreas = Array.isArray(safeData.areas)
      ? safeData.areas
      : Array.isArray(safeData.areaFiles)
        ? safeData.areaFiles
        : [];
    const lifeAreas = rawAreas
      .filter((a) => a && typeof a === "object" && a.name)
      .map((a) => ({
        name: String(a.name || "").trim(),
        path: String(a.path || "").trim(),
      }))
      .slice(0, 8);

    const activeSpacesCount =
      (tasksOn && openTasks.length + mergedDone.length + ongoingProjects.length > 0 ? 1 : 0) +
      (readingOn && unifiedBooks.length + highlightsTotal + totalMinutes > 0 ? 1 : 0) +
      ((studioOn || jotSpaceEnabled || galleryOn) && jotsTotal + scriptsActive + scriptsPublished + canvasesTotal + galleryTotal > 0 ? 1 : 0) +
      (bookmarksOn && totalBm > 0 ? 1 : 0) +
      (habitsOn && habitSummaries.length > 0 ? 1 : 0);

    const totalActionsThisWeek =
      (tasksOn ? completedThisWeek : 0) +
      (readingOn ? readingDaysThisWeek : 0) +
      (jotSpaceEnabled ? jotsThisWeek : 0) +
      dailyNotesThisWeek +
      (bookmarksOn ? bmAddedThisWeek : 0) +
      notesEdited7d;

    const ouraReadiness = Number(safeData.ouraReadiness);
    const restMode = Boolean(safeSettings.profileRestMode) || (Number.isFinite(ouraReadiness) && ouraReadiness > 0 && ouraReadiness < 60);
    const positiveStreak = !restMode && studioStreak >= 3 ? studioStreak : 0;
    const isDayOneEmpty =
      allActiveDaySet.size === 0 &&
      (!tasksOn || (openTasks.length === 0 && mergedDone.length === 0)) &&
      (!readingOn || unifiedBooks.length === 0) &&
      (!jotSpaceEnabled || jotsTotal === 0) &&
      (!studioOn || scriptsActive + scriptsPublished === 0) &&
      (!galleryOn || galleryTotal === 0) &&
      (!bookmarksOn || totalBm === 0) &&
      (!habitsOn || habitSummaries.length === 0) &&
      focusTotalMin === 0;

    const rhythmHeadline = restMode
      ? "Rest mode · space to recharge"
      : horizonActiveDays > 0
      ? `Active ${horizonActiveDays} of ${Math.min(horizonDays, 365)} days`
      : "Quiet stretch · space to recharge";

    // Deterministic 1-line personal insight
    const dowFull = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
    let bestDowIdx = -1;
    let bestDowVal = 0;
    for (let i = 0; i < 7; i++) {
      if (dowTotals[i] > bestDowVal) {
        bestDowVal = dowTotals[i];
        bestDowIdx = i;
      }
    }
    const insightBits = [];
    if (restMode) {
      insightBits.push("Gentle cadence active — take the pace you need");
    } else {
      if (bestDowIdx >= 0 && bestDowVal >= 2) insightBits.push(`Most active on ${dowFull[bestDowIdx]}`);
      if (focusHorizonMin >= 15) {
        const hrs = focusHorizonMin >= 60 ? `${(focusHorizonMin / 60).toFixed(1)}h` : `${focusHorizonMin}m`;
        insightBits.push(`${hrs} deep focus across ${focusHorizonSessions} ${focusHorizonSessions === 1 ? "session" : "sessions"}`);
      } else if (readingOn && weekMinutes >= 15) {
        insightBits.push(`${weekMinutes}m read this week`);
      } else if (notesInHorizon > 0) {
        insightBits.push(`${notesInHorizon} ${notesInHorizon === 1 ? "note" : "notes"} shaped in ${horizonLabel.toLowerCase()}`);
      } else if (tasksOn && completedThisWeek > 0) {
        insightBits.push(`${completedThisWeek} ${completedThisWeek === 1 ? "task" : "tasks"} completed this week`);
      }
    }
    const insightLine = insightBits.join(" · ");

    return {
      meta: {
        displayName,
        initials,
        todayIso: today,
        horizon,
        horizonLabel,
        horizonDays,
      },
      overview: {
        studioStreak,
        positiveStreak,
        dailyStreak,
        dailyNotesTotal: dailyDatesPastOrToday.length,
        dailyNotesThisWeek,
        activeDays14,
        horizonActiveDays,
        totalActionsThisWeek,
        activeSpacesCount,
        pulse14,
        pulseHorizon,
        timelineWeeks: overviewTimelineWeeks,
        horizonSeries,
        streamTotals8w,
        streamTotalsHorizon,
        restMode,
        isDayOneEmpty,
        rhythmHeadline,
        insightLine,
        goals: activeGoals,
        areas: lifeAreas,
      },
      notes: {
        totalNotes: vaultTotalNotes,
        edited7d: notesEdited7d,
        edited30d: notesEdited30d,
        editedInHorizon: notesInHorizon,
        estimatedWords: vaultEstimatedWords,
        topFolders,
        topTags,
        recentNotes: recentNotesDesk,
      },
      focus: {
        totalMinutes: focusTotalMin,
        horizonMinutes: focusHorizonMin,
        horizonSessions: focusHorizonSessions,
        todayMinutes: focusTodayMin,
      },
      habits: {
        enabled: habitsOn,
        total: habitSummaries.length,
        doneToday: habitsDoneToday,
        avgRate30: habitsAvgRate30,
        items: habitSummaries,
      },
      signals,
      bookmarks: {
        total: totalBm,
        addedThisWeek: bmAddedThisWeek,
        unread: bmUnread,
        read: bmRead,
        archived: bmArchived,
        flagged: bmFlagged,
        starred: bmStarred,
        totalOpens: bmTotalOpens,
        totalCollections: sortedCollections.length,
        topCollection,
        topCollections,
        uniqueDomains: domainCounts.size,
        topDomains,
        timelineWeeks: bmTimelineWeeks,
        latest: latestBookmarks,
        visualLatest: visualBookmarks,
        mostOpened: mostOpenedBookmarks,
        kindBreakdown,
        flowsCount,
      },
      tasks: {
        open: openTasks.length,
        completedTotal: mergedDone.length,
        completedThisWeek,
        completedToday: completedTodayCount,
        overdue: tasksOverdue,
        dueToday: tasksDueToday,
        activeProjects: ongoingProjects.length,
        topProjects,
        timelineWeeks: tasksTimelineWeeks,
      },
      reading: {
        totalBooks: unifiedBooks.length,
        localBooks,
        readingNow,
        finishedTotal,
        finishedThisYear,
        goal: yearlyGoal,
        goalPct,
        totalMinutes,
        yearMinutes,
        weekMinutes,
        todayMinutes,
        readingDaysThisWeek,
        streakDays: readingStreak,
        highlightsTotal,
        featuredHighlight,
        topRated,
        currentlyReading,
        timelineWeeks: readingTimelineWeeks,
      },
      creative: {
        label: creativeLabel,
        jotsTotal,
        jotsThisWeek,
        jotsStreak,
        activeDays,
        topJotTags,
        scriptsActive,
        scriptsPublished,
        stageBreakdown,
        canvasesTotal,
        galleryTotal,
        galleryBoards,
        galleryBoardsList,
        visualPreview,
        timelineWeeks: creativeTimelineWeeks,
      },
    };
  }

  function buildProfileTimelineSvg(points = [], opts = {}) {
    const rawPoints = Array.isArray(points) && points.length > 0 ? points : [];
    const width = Math.max(220, Math.round(Number(opts.width) || 520));
    const height = Math.max(100, Math.round(Number(opts.height) || 172));
    const mode = String(opts.mode || "bar").toLowerCase() === "area" ? "area" : "bar";
    const title = String(opts.title || "Weekly activity timeline").trim();
    const ariaLabel = String(opts.ariaLabel || title).trim();
    const accent = String(opts.accent || "#d9844e").replace(/["<>]/g, "");
    const showTrend = Boolean(opts.showTrend);

    const normalized = rawPoints.map((p, idx) => ({
      label: String(p?.label || p?.weekStart || `W${idx + 1}`).trim(),
      weekStart: String(p?.weekStart || "").trim(),
      count: Math.max(0, Math.round(Number(p?.count ?? p?.value ?? 0) || 0)),
    }));

    const padTop = 22;
    const padRight = 14;
    const padBottom = 28;
    const padLeft = 28;
    const plotW = Math.max(40, width - padLeft - padRight);
    const plotH = Math.max(36, height - padTop - padBottom);
    const baseY = padTop + plotH;

    const maxVal = Math.max(1, ...normalized.map((p) => p.count));
    const midVal = Math.max(1, Math.round(maxVal / 2));
    const totalSum = normalized.reduce((acc, p) => acc + p.count, 0);

    // Deterministic short ID so multiple SVG charts in the same DOM never collide
    let idHash = 5381;
    const idSeed = `${title}|${mode}|${normalized.length}`;
    for (let i = 0; i < idSeed.length; i++) {
      idHash = ((idHash << 5) + idHash + idSeed.charCodeAt(i)) >>> 0;
    }
    const gradId = `at-prof-grad-${idHash.toString(36)}`;

    const defs = [
      `<defs>`,
      `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">`,
      `<stop offset="0%" stop-color="${accent}" stop-opacity="0.95"/>`,
      `<stop offset="100%" stop-color="${accent}" stop-opacity="${mode === "area" ? "0.08" : "0.48"}"/>`,
      `</linearGradient>`,
      `</defs>`,
    ].join("");

    // Subtle horizontal editorial hairlines (0, mid, max)
    const midY = (padTop + plotH / 2).toFixed(1);
    const gridLines = [
      `<g class="at-prof-svg-grid" aria-hidden="true">`,
      `<line x1="${padLeft}" y1="${padTop}" x2="${padLeft + plotW}" y2="${padTop}" stroke="currentColor" stroke-opacity="0.09" stroke-dasharray="2 3"/>`,
      `<line x1="${padLeft}" y1="${midY}" x2="${padLeft + plotW}" y2="${midY}" stroke="currentColor" stroke-opacity="0.07" stroke-dasharray="2 3"/>`,
      `<line x1="${padLeft}" y1="${baseY}" x2="${padLeft + plotW}" y2="${baseY}" stroke="currentColor" stroke-opacity="0.16"/>`,
      `<text x="${padLeft - 6}" y="${padTop + 3}" text-anchor="end" font-size="9.5" fill="currentColor" fill-opacity="0.48">${maxVal}</text>`,
      maxVal >= 2
        ? `<text x="${padLeft - 6}" y="${(Number(midY) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="currentColor" fill-opacity="0.38">${midVal}</text>`
        : "",
      `<text x="${padLeft - 6}" y="${baseY + 3}" text-anchor="end" font-size="9.5" fill="currentColor" fill-opacity="0.38">0</text>`,
      `</g>`,
    ].join("");

    if (normalized.length === 0) {
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscape(ariaLabel)}" class="at-prof-chart-svg">`,
        `<title>${xmlEscape(title)}</title>`,
        gridLines,
        `<text x="${(width / 2).toFixed(1)}" y="${(padTop + plotH / 2).toFixed(1)}" text-anchor="middle" font-size="11.5" fill="currentColor" fill-opacity="0.5">No timeline activity yet</text>`,
        `</svg>`,
      ].join("");
    }

    const n = normalized.length;
    const step = plotW / n;
    const barW = Math.max(8, Math.min(36, Math.round(step * 0.56)));
    const labelStride = n > 10 ? 2 : 1;

    const coords = normalized.map((p, i) => {
      const cx = padLeft + step * i + step / 2;
      const ratio = p.count / maxVal;
      const barH = p.count > 0 ? Math.max(5, Math.round(ratio * plotH * 10) / 10) : 2.5;
      const y = Number((baseY - barH).toFixed(1));
      return { ...p, cx: Number(cx.toFixed(1)), y, barH, isLast: i === n - 1, idx: i };
    });

    let bodyMarkup = "";
    if (mode === "area") {
      const linePts = coords.map((c) => `${c.cx},${c.y}`).join(" ");
      const firstX = coords[0].cx;
      const lastX = coords[coords.length - 1].cx;
      const areaD = `M ${firstX} ${baseY} L ${coords.map((c) => `${c.cx} ${c.y}`).join(" L ")} L ${lastX} ${baseY} Z`;
      const dots = coords
        .map(
          (c) =>
            `<g class="at-prof-svg-pt"><circle cx="${c.cx}" cy="${c.y}" r="${c.isLast ? 4 : 3}" fill="${accent}" stroke="var(--at-surface, #131317)" stroke-width="1.5"><title>${xmlEscape(c.label)}: ${c.count}</title></circle>${
              c.count > 0
                ? `<text x="${c.cx}" y="${Math.max(11, c.y - 7).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="currentColor" fill-opacity="0.72">${c.count}</text>`
                : ""
            }</g>`
        )
        .join("");
      bodyMarkup = [
        `<path d="${areaD}" fill="url(#${gradId})" class="at-prof-svg-area"/>`,
        `<polyline points="${linePts}" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="at-prof-svg-line"/>`,
        dots,
      ].join("");
    } else {
      const bars = coords
        .map((c) => {
          const x = (c.cx - barW / 2).toFixed(1);
          const fill = c.count > 0 ? `url(#${gradId})` : "currentColor";
          const fillOp = c.count > 0 ? (c.isLast ? "1" : "0.86") : "0.14";
          const valLabel =
            c.count > 0
              ? `<text x="${c.cx}" y="${Math.max(11, c.y - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="currentColor" fill-opacity="${c.isLast ? "0.92" : "0.68"}">${c.count}</text>`
              : "";
          return `<g class="at-prof-svg-bar-grp"><rect x="${x}" y="${c.y}" width="${barW}" height="${c.barH}" rx="3.5" fill="${fill}" fill-opacity="${fillOp}" data-week="${xmlEscape(c.weekStart)}" data-count="${c.count}"><title>${xmlEscape(c.label)}: ${c.count}</title></rect>${valLabel}</g>`;
        })
        .join("");

      let trendMarkup = "";
      if (showTrend && totalSum > 0 && coords.length >= 2) {
        const pts = coords.map((c) => `${c.cx},${c.y}`).join(" ");
        trendMarkup = `<polyline points="${pts}" fill="none" stroke="${accent}" stroke-opacity="0.42" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="3 3" class="at-prof-svg-trend"/>`;
      }
      bodyMarkup = `${bars}${trendMarkup}`;
    }

    const xLabels = coords
      .filter((c) => c.idx % labelStride === 0 || c.isLast)
      .map(
        (c) =>
          `<text x="${c.cx}" y="${(height - 7).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="currentColor" fill-opacity="${c.isLast ? "0.86" : "0.52"}" font-weight="${c.isLast ? "600" : "500"}">${xmlEscape(c.label)}</text>`
      )
      .join("");

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscape(ariaLabel)}" class="at-prof-chart-svg">`,
      `<title>${xmlEscape(title)}</title>`,
      defs,
      gridLines,
      bodyMarkup,
      `<g class="at-prof-svg-xlabels">${xLabels}</g>`,
      `</svg>`,
    ].join("");
  }

  function buildProfileOverviewTimelineSvg(weeks = [], opts = {}) {
    const rawWeeks = Array.isArray(weeks) && weeks.length > 0 ? weeks : [];
    const width = Math.max(240, Math.round(Number(opts.width) || 540));
    const height = Math.max(120, Math.round(Number(opts.height) || 184));
    const title = String(opts.title || "Cross-studio weekly activity").trim();
    const ariaLabel = String(opts.ariaLabel || title).trim();
    const palette = Object.assign(
      {
        tasks: "var(--at-accent, #d9844e)",
        reading: "#6fa884",
        writing: "#d4af37",
        bookmarks: "#6c9bd2",
      },
      opts.colors && typeof opts.colors === "object" ? opts.colors : {}
    );
    const streams = [
      { key: "tasks", label: "tasks", color: String(palette.tasks).replace(/["<>]/g, "") },
      { key: "reading", label: "reading", color: String(palette.reading).replace(/["<>]/g, "") },
      { key: "writing", label: "notes & jots", color: String(palette.writing).replace(/["<>]/g, "") },
      { key: "bookmarks", label: "bookmarks", color: String(palette.bookmarks).replace(/["<>]/g, "") },
    ];

    const normalized = rawWeeks.map((w, idx) => {
      const tasks = Math.max(0, Math.round(Number(w?.tasks) || 0));
      const reading = Math.max(0, Math.round(Number(w?.reading) || 0));
      const writing = Math.max(0, Math.round(Number(w?.writing) || 0));
      const bookmarks = Math.max(0, Math.round(Number(w?.bookmarks) || 0));
      return {
        label: String(w?.label || w?.weekStart || `W${idx + 1}`).trim(),
        weekStart: String(w?.weekStart || "").trim(),
        tasks,
        reading,
        writing,
        bookmarks,
        total: tasks + reading + writing + bookmarks,
      };
    });

    const padTop = 22;
    const padRight = 14;
    const padBottom = 28;
    const padLeft = 28;
    const plotW = Math.max(40, width - padLeft - padRight);
    const plotH = Math.max(40, height - padTop - padBottom);
    const baseY = padTop + plotH;

    const maxVal = Math.max(1, ...normalized.map((p) => p.total));
    const midVal = Math.max(1, Math.round(maxVal / 2));
    const totalSum = normalized.reduce((acc, p) => acc + p.total, 0);

    const midY = (padTop + plotH / 2).toFixed(1);
    const gridLines = [
      `<g class="at-prof-svg-grid" aria-hidden="true">`,
      `<line x1="${padLeft}" y1="${padTop}" x2="${padLeft + plotW}" y2="${padTop}" stroke="currentColor" stroke-opacity="0.09" stroke-dasharray="2 3"/>`,
      `<line x1="${padLeft}" y1="${midY}" x2="${padLeft + plotW}" y2="${midY}" stroke="currentColor" stroke-opacity="0.07" stroke-dasharray="2 3"/>`,
      `<line x1="${padLeft}" y1="${baseY}" x2="${padLeft + plotW}" y2="${baseY}" stroke="currentColor" stroke-opacity="0.16"/>`,
      `<text x="${padLeft - 6}" y="${padTop + 3}" text-anchor="end" font-size="9.5" fill="currentColor" fill-opacity="0.48">${maxVal}</text>`,
      maxVal >= 2
        ? `<text x="${padLeft - 6}" y="${(Number(midY) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="currentColor" fill-opacity="0.38">${midVal}</text>`
        : "",
      `<text x="${padLeft - 6}" y="${baseY + 3}" text-anchor="end" font-size="9.5" fill="currentColor" fill-opacity="0.38">0</text>`,
      `</g>`,
    ].join("");

    if (normalized.length === 0) {
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscape(ariaLabel)}" data-chart-kind="overview-stacked" class="at-prof-chart-svg">`,
        `<title>${xmlEscape(title)}</title>`,
        gridLines,
        `<text x="${(width / 2).toFixed(1)}" y="${(padTop + plotH / 2).toFixed(1)}" text-anchor="middle" font-size="11.5" fill="currentColor" fill-opacity="0.5">No cross-studio activity yet</text>`,
        `</svg>`,
      ].join("");
    }

    let idHash = 5381;
    const idSeed = `ov|${title}|${normalized.length}|${totalSum}`;
    for (let i = 0; i < idSeed.length; i++) {
      idHash = ((idHash << 5) + idHash + idSeed.charCodeAt(i)) >>> 0;
    }
    const clipPrefix = `at-prof-ovclip-${idHash.toString(36)}`;

    const n = normalized.length;
    const step = plotW / n;
    const barW = Math.max(10, Math.min(36, Math.round(step * 0.56)));
    const labelStride = n > 10 ? 2 : 1;

    const clipDefs = [];
    const barGroups = [];
    const xLabels = [];

    normalized.forEach((p, idx) => {
      const cx = Number((padLeft + step * idx + step / 2).toFixed(1));
      const x = (cx - barW / 2).toFixed(1);
      const isLast = idx === n - 1;

      if (idx % labelStride === 0 || isLast) {
        xLabels.push(
          `<text x="${cx}" y="${(height - 7).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="currentColor" fill-opacity="${isLast ? "0.86" : "0.52"}" font-weight="${isLast ? "600" : "500"}">${xmlEscape(p.label)}</text>`
        );
      }

      if (p.total <= 0) {
        barGroups.push(
          `<g class="at-prof-svg-bar-grp" data-week="${xmlEscape(p.weekStart)}" data-total="0"><rect x="${x}" y="${(baseY - 2.5).toFixed(1)}" width="${barW}" height="2.5" rx="1.25" fill="currentColor" fill-opacity="0.14"><title>${xmlEscape(p.label)}: 0 events</title></rect></g>`
        );
        return;
      }

      const colH = Math.max(6, Math.round((p.total / maxVal) * plotH * 10) / 10);
      const colY = Number((baseY - colH).toFixed(1));
      const clipId = `${clipPrefix}-${idx}`;
      clipDefs.push(
        `<clipPath id="${clipId}"><rect x="${x}" y="${colY}" width="${barW}" height="${colH.toFixed(1)}" rx="3.5"/></clipPath>`
      );

      const activeStreams = streams.filter((st) => p[st.key] > 0);
      const tipParts = activeStreams.map((st) => `${p[st.key]} ${st.label}`);
      const tipText = `${p.label}: ${p.total} ${p.total === 1 ? "event" : "events"} (${tipParts.join(", ")})`;

      const segRects = [];
      let cursorBottom = baseY;
      activeStreams.forEach((st, sIdx) => {
        const isTopSeg = sIdx === activeStreams.length - 1;
        const rawH = (p[st.key] / p.total) * colH;
        const segTop = isTopSeg ? colY : Math.max(colY, Number((cursorBottom - Math.max(2, rawH)).toFixed(1)));
        const segH = Math.max(1.5, Number((cursorBottom - segTop).toFixed(1)));
        segRects.push(
          `<rect x="${x}" y="${segTop.toFixed(1)}" width="${barW}" height="${segH.toFixed(1)}" fill="${st.color}" fill-opacity="${isLast ? "0.98" : "0.88"}" data-stream="${st.key}" data-count="${p[st.key]}"/>`
        );
        cursorBottom = segTop;
      });

      const valLabel = `<text x="${cx}" y="${Math.max(11, colY - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="currentColor" fill-opacity="${isLast ? "0.94" : "0.7"}">${p.total}</text>`;

      barGroups.push(
        `<g class="at-prof-svg-bar-grp" data-week="${xmlEscape(p.weekStart)}" data-total="${p.total}"><title>${xmlEscape(tipText)}</title><g clip-path="url(#${clipId})">${segRects.join("")}</g>${valLabel}</g>`
      );
    });

    const emptyLabel = String(opts.emptyText || "Quiet rhythm — start creating in any enabled space").trim();
    const emptyOverlay =
      totalSum === 0
        ? `<text x="${(padLeft + plotW / 2).toFixed(1)}" y="${(padTop + plotH / 2 - 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.48">${xmlEscape(emptyLabel)}</text>`
        : "";

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscape(ariaLabel)}" data-chart-kind="overview-stacked" class="at-prof-chart-svg">`,
      `<title>${xmlEscape(title)}</title>`,
      clipDefs.length > 0 ? `<defs>${clipDefs.join("")}</defs>` : "",
      gridLines,
      barGroups.join(""),
      emptyOverlay,
      `<g class="at-prof-svg-xlabels">${xLabels.join("")}</g>`,
      `</svg>`,
    ].join("");
  }

  function buildProfileReviewCardData(stats = {}, settings = {}, opts = {}) {
    const s = settings && typeof settings === "object" ? settings : {};
    const hideTitles = Boolean(opts.hideTitles);
    const meta = stats.meta || { displayName: "Atelier", initials: "A", todayIso: "", horizonLabel: "Last 30 Days" };
    const ov = stats.overview || {};
    const notes = stats.notes || {};
    const focus = stats.focus || {};
    const reading = stats.reading || {};
    const tasks = stats.tasks || {};
    const habits = stats.habits || {};
    const creative = stats.creative || {};
    const bookmarks = stats.bookmarks || {};
    const on = (id) => (typeof CORE.isSpaceEnabled === "function" ? CORE.isSpaceEnabled(s, id) : true);

    const fmtDur = (m) => {
      const n = Math.max(0, Math.round(Number(m) || 0));
      if (n < 60) return `${n}m`;
      const h = n / 60;
      return h >= 10 ? `${Math.round(h)}h` : `${h.toFixed(1)}h`;
    };

    const highlights = [];
    if (focus.horizonMinutes > 0) {
      highlights.push({ key: "focus", label: "Deep Focus", value: fmtDur(focus.horizonMinutes), sub: `${focus.horizonSessions || 1} sessions`, weight: focus.horizonMinutes * 2 });
    }
    if (on("library") && (reading.totalMinutes > 0 || reading.totalBooks > 0)) {
      highlights.push({
        key: "reading",
        label: "Reading",
        value: reading.totalMinutes > 0 ? fmtDur(reading.totalMinutes) : String(reading.totalBooks),
        sub: reading.finishedThisYear > 0 ? `${reading.finishedThisYear} finished` : `${reading.totalBooks} books`,
        weight: reading.totalMinutes + reading.finishedThisYear * 90 + reading.totalBooks * 5,
      });
    }
    if (on("calendar") && tasks.completedTotal > 0) {
      highlights.push({ key: "tasks", label: "Completed", value: String(tasks.completedTotal), sub: `${tasks.completedThisWeek || 0} this week`, weight: tasks.completedTotal * 12 });
    }
    if (notes.totalNotes > 0 || notes.editedInHorizon > 0) {
      highlights.push({
        key: "notes",
        label: "Vault Notes",
        value: String(notes.editedInHorizon > 0 ? notes.editedInHorizon : notes.totalNotes),
        sub: notes.estimatedWords > 0 ? `~${notes.estimatedWords.toLocaleString()} words` : `${notes.totalNotes} total`,
        weight: notes.editedInHorizon * 15 + notes.totalNotes,
      });
    }
    if (habits.enabled && habits.total > 0) {
      highlights.push({ key: "habits", label: "Habits", value: `${habits.avgRate30 || 0}%`, sub: `${habits.total} tracked`, weight: (habits.avgRate30 || 0) * 3 });
    }
    if ((on("studio") || on("jots") || on("gallery")) && (creative.jotsTotal + creative.scriptsPublished + creative.galleryTotal > 0)) {
      highlights.push({
        key: "creative",
        label: creative.label || "Studio",
        value: String(creative.scriptsPublished > 0 ? creative.scriptsPublished : creative.jotsTotal || creative.galleryTotal),
        sub: creative.scriptsPublished > 0 ? "shipped" : creative.jotsTotal > 0 ? "jots" : "visuals",
        weight: (creative.scriptsPublished * 40) + creative.jotsTotal * 6 + creative.galleryTotal * 4,
      });
    }
    if (on("bookmarks") && bookmarks.total > 0) {
      highlights.push({ key: "bookmarks", label: "Saves", value: String(bookmarks.total), sub: `${bookmarks.uniqueDomains || 0} domains`, weight: bookmarks.total * 3 });
    }

    highlights.sort((a, b) => b.weight - a.weight);
    // Deduplicate by key and label so tiles (e.g. Vault Notes) never appear twice
    const dedupedHighlights = [];
    const seenHlKeys = new Set();
    for (const hl of highlights) {
      const k = String(hl.key || "").toLowerCase();
      const l = String(hl.label || "").toLowerCase();
      if ((k && seenHlKeys.has(k)) || (l && seenHlKeys.has(l))) continue;
      if (k) seenHlKeys.add(k);
      if (l) seenHlKeys.add(l);
      dedupedHighlights.push(hl);
    }
    const hero = dedupedHighlights[0] || {
      key: "rhythm",
      label: "Active Rhythm",
      value: `${ov.horizonActiveDays || ov.activeDays14 || 0}d`,
      sub: meta.horizonLabel || "Last 30 Days",
    };
    const gridHighlights = dedupedHighlights
      .filter((hl) => hl.key !== hero.key && String(hl.label || "").toLowerCase() !== String(hero.label || "").toLowerCase())
      .slice(0, 4)
      .map(({ weight, ...rest }) => rest);

    const quote =
      !hideTitles && on("library") && reading.featuredHighlight?.text
        ? { text: String(reading.featuredHighlight.text).slice(0, 160), source: String(reading.featuredHighlight.bookTitle || "") }
        : null;

    const rawGreeting = String(s.greetingName || "").trim();
    const cleanTitle =
      !rawGreeting || /^the\s+atelier$/i.test(rawGreeting) || /^atelier$/i.test(rawGreeting)
        ? "The Atelier"
        : `${rawGreeting}’s Atelier`;

    return {
      title: cleanTitle,
      initials: meta.initials || "A",
      horizonLabel: meta.horizonLabel || "Last 30 Days",
      todayIso: meta.todayIso || "",
      restMode: Boolean(ov.restMode),
      rhythmHeadline: ov.rhythmHeadline || "Personal Studio",
      insightLine: ov.insightLine || "",
      hero: (({ weight, ...rest }) => rest)(hero),
      highlights: gridHighlights,
      pulse: (ov.pulse14 || []).map((p) => ({ date: p.date, level: p.level })),
      quote,
      hideTitles,
    };
  }

  function buildProfileReviewMarkdown(stats = {}, settings = {}, opts = {}) {
    const card = buildProfileReviewCardData(stats, settings, opts);
    const lines = [
      "---",
      "type: review",
      `date: ${card.todayIso || new Date().toISOString().slice(0, 10)}`,
      `horizon: "${card.horizonLabel}"`,
      "---",
      "",
      `# ${card.title} — ${card.horizonLabel} Review`,
      "",
      `> ${card.rhythmHeadline}${card.insightLine ? ` · ${card.insightLine}` : ""}`,
      "",
      "## Highlights",
      "",
    ];
    const mdHighlights = [
      ...(card.hero && card.hero.label ? [card.hero] : []),
      ...(card.highlights || []).filter((h) => h && h.label !== card.hero?.label),
    ];
    if (mdHighlights.length === 0) {
      lines.push("- Quiet season — ready for the next chapter.");
    } else {
      for (const h of mdHighlights) {
        lines.push(`- **${h.label}:** ${h.value}${h.sub ? ` (${h.sub})` : ""}`);
      }
    }
    if (card.quote && card.quote.text) {
      lines.push("", "## Highlight Echo", "", `> “${card.quote.text}”`);
      if (card.quote.source) lines.push(`> — *${card.quote.source}*`);
    }
    lines.push("", "## Reflection", "", "- What gave me energy this period?", "- What deserves quiet focus next?", "");
    return lines.join("\n");
  }

  // ===========================================================================
  // WAVE 24 — ATELIER WRAPPED (Pure Year-in-Review Engine + Privacy & MD Export)
  // ===========================================================================

  const FULL_MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const FULL_WEEKDAYS = [
    "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
  ];

  function extractClockHour(val) {
    if (val === null || val === undefined || val === "") return -1;
    if (typeof val === "number" && Number.isFinite(val) && val > 1e9) {
      const ms = val < 1e11 ? val * 1000 : val;
      const dt = new Date(ms);
      return Number.isNaN(dt.getTime()) ? -1 : dt.getUTCHours();
    }
    const s = String(val).trim();
    if (!s) return -1;
    const m = s.match(/[T\s](\d{1,2}):(\d{2})/);
    if (m) {
      const h = Number(m[1]);
      return Number.isFinite(h) && h >= 0 && h <= 23 ? h : -1;
    }
    return -1;
  }

  function formatWrappedHours(totalMinutes = 0) {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    if (mins === 0) return "0h";
    if (mins < 60) return `${mins}m`;
    const hrs = mins / 60;
    return hrs >= 10 ? `${Math.round(hrs)}h` : `${hrs.toFixed(1)}h`;
  }

  function classifyTimeBucket(hour) {
    if (hour >= 5 && hour <= 8) return "dawn";
    if (hour >= 9 && hour <= 11) return "morning";
    if (hour >= 12 && hour <= 16) return "afternoon";
    if (hour >= 17 && hour <= 20) return "evening";
    return "late-night";
  }

  const TIME_SIGNATURES = {
    dawn: { id: "dawn", label: "Dawn Studio", eyebrow: "5 AM – 9 AM", phrase: "Early morning clarity" },
    morning: { id: "morning", label: "Morning Light", eyebrow: "9 AM – 12 PM", phrase: "Bright morning momentum" },
    afternoon: { id: "afternoon", label: "Afternoon Flow", eyebrow: "12 PM – 5 PM", phrase: "Steady midday stride" },
    evening: { id: "evening", label: "Golden Hour", eyebrow: "5 PM – 9 PM", phrase: "Reflective evening hours" },
    "late-night": { id: "late-night", label: "Midnight Lamp", eyebrow: "After 9 PM", phrase: "Quiet late-night sessions" },
    steady: { id: "steady", label: "Quiet Cadence", eyebrow: "Daily Rhythm", phrase: "Unhurried daily practice" },
  };

  function buildAtelierWrappedData(data = {}, settings = {}, year = null, opts = {}) {
    const safeData = data && typeof data === "object" ? data : {};
    const safeSettings = settings && typeof settings === "object" ? settings : {};
    let resolvedOpts = opts && typeof opts === "object" ? opts : {};
    let rawYear = year;
    if (year && typeof year === "object") {
      resolvedOpts = year;
      rawYear = year.year;
    }

    const today = extractIsoDate(resolvedOpts.todayIso || "") || new Date().toISOString().slice(0, 10);
    const currentYear = Number(today.slice(0, 4)) || new Date().getUTCFullYear();
    const parsedYear = Number(rawYear);
    const targetYear =
      Number.isFinite(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100 ? Math.floor(parsedYear) : currentYear;
    const yearPrefix = `${targetYear}-`;

    const spaceOn = (id) =>
      typeof CORE.isSpaceEnabled === "function" ? CORE.isSpaceEnabled(safeSettings, id) : true;
    const tasksOn = spaceOn("calendar");
    const readingOn = spaceOn("library");
    const studioOn = spaceOn("studio");
    const jotSpaceEnabled = spaceOn("jots");
    const galleryOn = spaceOn("gallery");
    const bookmarksOn = spaceOn("bookmarks");
    const rawHabitsList = Array.isArray(safeData.habits) ? safeData.habits.filter((h) => h && !h.archived) : [];
    const habitsOn = safeSettings.showHabits !== false && (safeSettings.showHabits === true || rawHabitsList.length > 0);
    const creativeOn = studioOn || jotSpaceEnabled || galleryOn;

    const rawProfileName = String(safeSettings.greetingName || safeSettings.userName || "").trim();
    const displayName = rawProfileName || "Atelier";
    const initials = getProfileInitials(rawProfileName);

    const availableYearSet = new Set([currentYear, targetYear]);
    const noteYear = (iso) => {
      if (!iso || iso.length < 4) return;
      const y = Number(iso.slice(0, 4));
      if (Number.isFinite(y) && y >= 2000 && y <= 2100) availableYearSet.add(y);
    };

    const hourBucketCounts = { dawn: 0, morning: 0, afternoon: 0, evening: 0, "late-night": 0 };
    let clockSampleCount = 0;
    const recordClock = (rawTs, isoDate) => {
      if (!isoDate || !isoDate.startsWith(yearPrefix)) return;
      const h = extractClockHour(rawTs);
      if (h >= 0) {
        hourBucketCounts[classifyTimeBucket(h)] += 1;
        clockSampleCount += 1;
      }
    };

    const daySignals = new Map(); // iso -> { count, streams: Set }
    const addDaySignal = (iso, stream, amount = 1) => {
      if (!iso || !iso.startsWith(yearPrefix)) return;
      const n = Math.max(0, Math.round(Number(amount) || 0));
      if (n <= 0) return;
      let rec = daySignals.get(iso);
      if (!rec) {
        rec = { count: 0, streams: new Set() };
        daySignals.set(iso, rec);
      }
      rec.count += n;
      rec.streams.add(stream);
    };

    // -------------------------------------------------------------------------
    // 1. UNIVERSAL VAULT NOTES & DAILY NOTES
    // -------------------------------------------------------------------------
    const vns = safeData.vaultNoteStats && typeof safeData.vaultNoteStats === "object" ? safeData.vaultNoteStats : null;
    const rawDailyNotes =
      safeData.dailyNotes instanceof Set
        ? Array.from(safeData.dailyNotes)
        : Array.isArray(safeData.dailyNotes)
          ? safeData.dailyNotes
          : [];
    const dailyNotesYearSet = new Set();
    for (const rawDn of rawDailyNotes) {
      const iso = extractIsoDate(rawDn);
      if (!iso) continue;
      noteYear(iso);
      if (iso.startsWith(yearPrefix)) dailyNotesYearSet.add(iso);
    }

    const rawRecentNotes = Array.isArray(vns?.recentNotes)
      ? vns.recentNotes
      : Array.isArray(vns?.recentEdited)
        ? vns.recentEdited
        : Array.isArray(safeData.recentNotes)
          ? safeData.recentNotes
          : [];

    const noteTouchesByDay = new Map();
    if (vns?.dailyTouches && typeof vns.dailyTouches === "object") {
      for (const [k, v] of Object.entries(vns.dailyTouches)) {
        const iso = extractIsoDate(k);
        const cnt = Math.max(0, Math.round(Number(v) || 0));
        if (!iso || cnt <= 0) continue;
        noteYear(iso);
        if (iso.startsWith(yearPrefix)) noteTouchesByDay.set(iso, (noteTouchesByDay.get(iso) || 0) + cnt);
      }
    }
    const recentNoteTitlesYear = [];
    for (const rn of rawRecentNotes) {
      if (!rn || typeof rn !== "object") continue;
      const rawTs = rn.mtime || rn.date || rn.updated || "";
      const iso = extractIsoDate(rawTs);
      if (iso) {
        noteYear(iso);
        recordClock(rawTs, iso);
        if (iso.startsWith(yearPrefix)) {
          if (!vns?.dailyTouches) noteTouchesByDay.set(iso, (noteTouchesByDay.get(iso) || 0) + 1);
          const title = String(rn.title || rn.basename || String(rn.path || "").split("/").pop().replace(/\.md$/i, "")).trim();
          if (title && recentNoteTitlesYear.length < 6 && !recentNoteTitlesYear.includes(title)) {
            recentNoteTitlesYear.push(title);
          }
        }
      }
    }
    for (const d of dailyNotesYearSet) {
      if (!noteTouchesByDay.has(d)) noteTouchesByDay.set(d, 1);
    }

    let notesWrittenYear = 0;
    for (const [iso, cnt] of noteTouchesByDay.entries()) {
      notesWrittenYear += cnt;
      addDaySignal(iso, "notes", cnt);
    }
    const vaultTotalNotes = Math.max(Number(vns?.totalNotes) || 0, rawRecentNotes.length, rawDailyNotes.length);
    const estimatedWords = Math.max(
      0,
      Math.round(Number(vns?.estimatedWords ?? vns?.estimatedWords30d ?? vns?.estimatedTotalWords) || 0)
    );
    const topFolders = (Array.isArray(vns?.topFolders) ? vns.topFolders : [])
      .slice(0, 5)
      .map((f) => ({
        name: String(typeof f === "string" ? f : f?.name || f?.folder || "").trim(),
        count: typeof f === "object" ? Math.max(0, Math.round(Number(f?.count) || 0)) : 0,
      }))
      .filter((f) => f.name);

    // -------------------------------------------------------------------------
    // 2. DEEP FOCUS & COMPLETED TASKS / HABITS
    // -------------------------------------------------------------------------
    const mergedDone = [];
    const seenDone = new Set();
    const donePools = [
      Array.isArray(safeData.completedLogFull) ? safeData.completedLogFull : [],
      Array.isArray(safeData.completedLog) ? safeData.completedLog : [],
      Array.isArray(safeData.completedToday) ? safeData.completedToday : [],
      Array.isArray(safeData.completedTasks) ? safeData.completedTasks : [],
    ];
    for (const pool of donePools) {
      for (const item of pool) {
        if (!item || typeof item !== "object") continue;
        const rawTs = item.completedAt || item.completion || item.date || "";
        const d = extractIsoDate(rawTs);
        const txt = String(item.text || item.title || "").trim();
        const key = `${d}|${txt.toLowerCase()}`;
        if (!txt || seenDone.has(key)) continue;
        seenDone.add(key);
        mergedDone.push({ text: txt, date: d, rawTs });
      }
    }

    const focusByDay = new Map();
    const ingestFocusObj = (obj) => {
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return;
      for (const [rawDay, entry] of Object.entries(obj)) {
        const iso = extractIsoDate(rawDay);
        if (!iso) continue;
        noteYear(iso);
        if (!iso.startsWith(yearPrefix)) continue;
        const min = Math.max(0, Math.round(typeof entry === "number" ? entry : Number(entry?.min ?? entry?.minutes) || 0));
        const sessions = Math.max(
          min > 0 ? 1 : 0,
          Math.round(typeof entry === "object" && entry !== null ? Number(entry.sessions) || 0 : Math.max(1, Math.round(min / 25)))
        );
        if (min > 0 || sessions > 0) {
          const prev = focusByDay.get(iso) || { min: 0, sessions: 0 };
          prev.min = Math.max(prev.min, min);
          prev.sessions = Math.max(prev.sessions, sessions);
          focusByDay.set(iso, prev);
        }
      }
    };
    ingestFocusObj(safeSettings.focusLog);
    ingestFocusObj(safeData.focusLog);

    if (Array.isArray(safeData.focusSessions)) {
      for (const fs of safeData.focusSessions) {
        if (!fs || typeof fs !== "object") continue;
        const rawTs = fs.completedAt || fs.timestamp || fs.date || "";
        const iso = extractIsoDate(rawTs);
        if (!iso) continue;
        noteYear(iso);
        if (!iso.startsWith(yearPrefix)) continue;
        recordClock(rawTs, iso);
        const min = Math.max(1, Math.round(Number(fs.minutes ?? fs.min ?? fs.duration) || 25));
        const prev = focusByDay.get(iso) || { min: 0, sessions: 0 };
        prev.min += min;
        prev.sessions += 1;
        focusByDay.set(iso, prev);
      }
    }

    for (const t of mergedDone) {
      const fm = String(t.text || "").match(/(\d+)\s*m(?:in)?\s+focus\b/i);
      if (!fm || !t.date) continue;
      noteYear(t.date);
      if (!t.date.startsWith(yearPrefix)) continue;
      recordClock(t.rawTs, t.date);
      const mins = Math.max(1, Math.min(360, Number(fm[1]) || 25));
      if (!safeSettings.focusLog?.[t.date] && !safeData.focusLog?.[t.date]) {
        const cur = focusByDay.get(t.date) || { min: 0, sessions: 0 };
        cur.min += mins;
        cur.sessions += 1;
        focusByDay.set(t.date, cur);
      }
    }

    let focusMinutesYear = 0;
    let focusSessionsYear = 0;
    for (const [iso, f] of focusByDay.entries()) {
      focusMinutesYear += f.min;
      focusSessionsYear += f.sessions;
      addDaySignal(iso, "focus", Math.max(1, f.sessions));
    }
    const focusHoursYear = Math.round((focusMinutesYear / 60) * 10) / 10;

    let tasksCompletedYear = 0;
    if (tasksOn) {
      for (const t of mergedDone) {
        if (!t.date) continue;
        noteYear(t.date);
        if (!t.date.startsWith(yearPrefix)) continue;
        tasksCompletedYear += 1;
        recordClock(t.rawTs, t.date);
        addDaySignal(t.date, "tasks", 1);
      }
    }
    const activeProjectsCount = tasksOn && Array.isArray(safeData.ongoingProjects) ? safeData.ongoingProjects.length : 0;

    let habitCheckInsYear = 0;
    let habitConsistencyPct = 0;
    let topHabit = null;
    if (habitsOn && rawHabitsList.length > 0) {
      const yearEndIso = targetYear === currentYear ? today : `${targetYear}-12-31`;
      let rateSum = 0;
      for (const h of rawHabitsList) {
        const logDates = [];
        if (Array.isArray(h.log)) {
          for (const item of h.log) {
            const iso = extractIsoDate(item);
            if (iso) logDates.push(iso);
          }
        } else if (h.log && typeof h.log === "object") {
          for (const [dk, val] of Object.entries(h.log)) {
            if (!val) continue;
            const iso = extractIsoDate(dk);
            if (iso) logDates.push(iso);
          }
        }
        const uniqueDates = Array.from(new Set(logDates));
        let hCount = 0;
        let earliestIso = "";
        for (const iso of uniqueDates) {
          noteYear(iso);
          if (!iso.startsWith(yearPrefix)) continue;
          hCount += 1;
          if (!earliestIso || iso < earliestIso) earliestIso = iso;
          addDaySignal(iso, "habits", 1);
        }
        habitCheckInsYear += hCount;
        const targetWeek = Math.max(1, Math.min(7, Number(h.targetPerWeek || (h.cadence === "weekdays" ? 5 : 7)) || 7));
        const spanDays = earliestIso ? Math.max(7, (diffUtcDays(earliestIso, yearEndIso) || 0) + 1) : 30;
        const expected = Math.max(1, Math.round((targetWeek / 7) * Math.min(365, spanDays)));
        const pct = hCount > 0 ? Math.min(100, Math.round((hCount / expected) * 100)) : 0;
        rateSum += pct;
        if (hCount > 0 && (!topHabit || hCount > topHabit.checkIns)) {
          topHabit = { name: String(h.title || h.name || "Habit").trim(), checkIns: hCount };
        }
      }
      habitConsistencyPct = Math.round(rateSum / rawHabitsList.length);
    }

    // -------------------------------------------------------------------------
    // 3. MIND & LIBRARY (Books, Pages, Highlights, Bookmarks)
    // -------------------------------------------------------------------------
    let booksFinishedYear = 0;
    let booksTouchedYear = 0;
    let pagesReadYear = 0;
    let pagesEstimated = false;
    let readingMinutesYear = 0;
    let highlightsYear = 0;
    let topBook = null;
    let featuredQuote = null;
    const finishedBookTitles = [];

    if (readingOn) {
      const unifiedBooks = gatherUnifiedBooks(safeData);
      const readingState = safeData.readingState && typeof safeData.readingState === "object" ? safeData.readingState : {};
      const rsBooks = readingState.books && typeof readingState.books === "object" ? readingState.books : {};
      const rLog = readingState.readingLog && typeof readingState.readingLog === "object" ? readingState.readingLog : {};

      for (const [dk, mins] of Object.entries(rLog)) {
        const m = Math.max(0, Math.round(Number(mins) || 0));
        const iso = extractIsoDate(dk);
        if (!iso || m <= 0) continue;
        noteYear(iso);
        if (iso.startsWith(yearPrefix)) {
          readingMinutesYear += m;
          addDaySignal(iso, "reading", 1);
        }
      }

      for (const b of unifiedBooks) {
        const slug = String(b.slug || b.id || "");
        const prog = Math.max(0, Math.min(100, Number(b.progress) || 0));
        const st = normalizeBookStatusFallback(
          b.status || b.shelf || (prog >= 100 ? "finished" : prog > 0 ? "reading" : "unread")
        );
        const rawFin = b.finished_at || b.finishedAt || b.completed_at || b.completedAt || rsBooks[slug]?.finished_at || "";
        const rawLast = b.last_opened || b.lastOpened || rsBooks[slug]?.last_opened || "";
        const finIso = extractIsoDate(rawFin);
        const lastIso = extractIsoDate(rawLast);
        if (finIso) noteYear(finIso);
        if (lastIso) noteYear(lastIso);

        const explicitFinYear = Number(b.finishedYear || b.yearRead || 0);
        const isFinishedInYear =
          st === "finished" &&
          (finIso.startsWith(yearPrefix) ||
            explicitFinYear === targetYear ||
            (!finIso && lastIso.startsWith(yearPrefix)) ||
            (!finIso && !lastIso && !explicitFinYear && targetYear === currentYear));

        const pages = Math.max(0, Math.round(Number(b.pages ?? b.page_count ?? b.pageCount ?? b.fm?.pages) || 0));
        const rating = parseBookRating(b.rating ?? b.fm?.rating);
        const title = String(b.title || "").trim();
        const author = String(b.author || "").trim();

        if (isFinishedInYear) {
          booksFinishedYear += 1;
          booksTouchedYear += 1;
          if (pages > 0) pagesReadYear += pages;
          if (title) finishedBookTitles.push(title);
          if (finIso) addDaySignal(finIso, "reading", 1);
          if (!topBook || rating > topBook.rating || (rating === topBook.rating && pages > topBook.pages)) {
            topBook = { title: title || "Untitled Book", author, rating, pages };
          }
        } else if (lastIso.startsWith(yearPrefix) || (st === "reading" && !lastIso && targetYear === currentYear)) {
          booksTouchedYear += 1;
          if (pages > 0 && prog > 0) pagesReadYear += Math.round((pages * prog) / 100);
          if (!topBook && title) {
            topBook = { title, author, rating, pages };
          }
        }
      }

      if (pagesReadYear === 0 && readingMinutesYear > 0) {
        pagesReadYear = Math.max(1, Math.round(readingMinutesYear * 0.65));
        pagesEstimated = true;
      }

      const rawHlPool =
        Array.isArray(safeData.allHighlights) && safeData.allHighlights.length > 0
          ? safeData.allHighlights
          : Array.isArray(safeData.echoQuotes)
            ? safeData.echoQuotes
            : [];
      const hlCandidates = [];
      for (const h of rawHlPool) {
        if (!h || typeof h !== "object") continue;
        const txt = String(h.text || "").replace(/\s+/g, " ").trim();
        if (!txt) continue;
        const rawTs = h.created || h.created_at || h.date || "";
        const iso = extractIsoDate(rawTs);
        if (iso) noteYear(iso);
        const inYear = iso ? iso.startsWith(yearPrefix) : targetYear === currentYear;
        if (!inYear) continue;
        highlightsYear += 1;
        if (iso) {
          recordClock(rawTs, iso);
          addDaySignal(iso, "reading", 1);
        }
        if (txt.length >= 18) {
          const idealScore = txt.length >= 36 && txt.length <= 150 ? 2 : 1;
          hlCandidates.push({
            text: txt.length > 148 ? `${txt.slice(0, 144).replace(/\s+\S*$/, "")}…` : txt,
            bookTitle: String(h.bookTitle || h.title || "").trim(),
            author: String(h.author || "").trim(),
            score: idealScore,
            iso,
          });
        }
      }
      if (hlCandidates.length > 0) {
        hlCandidates.sort((a, b) => b.score - a.score || String(b.iso).localeCompare(String(a.iso)));
        featuredQuote = {
          text: hlCandidates[0].text,
          bookTitle: hlCandidates[0].bookTitle,
          author: hlCandidates[0].author,
        };
      }
    }

    let bookmarksSavedYear = 0;
    const bmThemeCounts = new Map();
    const bmKindCounts = new Map();
    const bmDomainCounts = new Map();
    if (bookmarksOn) {
      const rawBookmarks = Array.isArray(safeData.bookmarks)
        ? safeData.bookmarks.filter((b) => b && typeof b === "object" && (b.url || b.title))
        : [];
      const { byUrl: settingsColByUrl } = buildCollectionUrlLookup(safeSettings);

      for (const bm of rawBookmarks) {
        const rawTs = String(bm.created || bm.created_at || bm.added_at || bm.updated || "").trim();
        const iso = extractIsoDate(rawTs);
        if (iso) noteYear(iso);
        const inYear = iso ? iso.startsWith(yearPrefix) : targetYear === currentYear;
        if (!inYear) continue;
        bookmarksSavedYear += 1;
        if (iso) {
          recordClock(rawTs, iso);
          addDaySignal(iso, "bookmarks", 1);
        }
        const dom = resolveDomain(bm);
        if (dom) bmDomainCounts.set(dom, (bmDomainCounts.get(dom) || 0) + 1);

        const urlKey = resolveUrlKey(bm.url || "");
        const cols = new Set();
        for (const c of Array.isArray(bm.collections) ? bm.collections : []) {
          const clean = String(c || "").trim();
          if (clean) cols.add(clean);
        }
        for (const c of Array.isArray(bm.channels) ? bm.channels : []) {
          const clean = String(c || "").trim();
          if (clean) cols.add(clean);
        }
        if (urlKey && settingsColByUrl.has(urlKey)) {
          for (const c of settingsColByUrl.get(urlKey)) cols.add(c);
        }
        const cat = String(bm.category || "").trim();
        if (cat && !/^(?:general|uncategorized)$/i.test(cat)) cols.add(cat);
        for (const theme of cols) {
          bmThemeCounts.set(theme, (bmThemeCounts.get(theme) || 0) + 1);
        }

        const rawKind = String(bm.kind || "").trim().toLowerCase();
        const kind = KIND_LABELS[rawKind]
          ? rawKind
          : typeof CORE.classifyBookmarkKind === "function"
            ? CORE.classifyBookmarkKind(bm.url || "", bm.title || "", bm.tags || [])
            : "article";
        const kindLbl = KIND_LABELS[kind] || "Articles";
        bmKindCounts.set(kindLbl, (bmKindCounts.get(kindLbl) || 0) + 1);
      }
    }

    const topBookmarkThemes = Array.from(bmThemeCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4)
      .map(([name, count]) => ({ name, count }));
    const topBookmarkKinds = Array.from(bmKindCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4)
      .map(([name, count]) => ({ name, count }));
    const topBookmarkDomains = Array.from(bmDomainCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4)
      .map(([domain, count]) => ({ domain, count }));

    // -------------------------------------------------------------------------
    // 4. CREATIVE OUTPUT (Scripts, Jots, Gallery — adapts if Creative spaces off)
    // -------------------------------------------------------------------------
    let scriptsShippedYear = 0;
    let scriptsWorkedYear = 0;
    let topScriptTitle = "";
    if (studioOn) {
      const contentItems = Array.isArray(safeData.contentItems) ? safeData.contentItems : [];
      for (const sc of contentItems) {
        if (!sc || typeof sc !== "object" || sc.isNonScriptDoc) continue;
        const st = String(sc.status || "").toLowerCase();
        if (st === "archived") continue;
        const rawTs = sc.publishedAt || sc.published_at || sc.updated || sc.created || sc.date || sc.mtime || "";
        const iso = extractIsoDate(rawTs);
        if (iso) noteYear(iso);
        const inYear = iso ? iso.startsWith(yearPrefix) : targetYear === currentYear;
        if (!inYear) continue;
        scriptsWorkedYear += 1;
        if (st === "published") {
          scriptsShippedYear += 1;
          if (!topScriptTitle && sc.title) topScriptTitle = String(sc.title).trim();
        } else if (!topScriptTitle && sc.title) {
          topScriptTitle = String(sc.title).trim();
        }
        if (iso) {
          recordClock(rawTs, iso);
          addDaySignal(iso, "creative", st === "published" ? 2 : 1);
        }
      }
    }

    let jotsCapturedYear = 0;
    const jotTagCounts = new Map();
    if (jotSpaceEnabled) {
      const rawJots =
        Array.isArray(safeData.nativeJots) && safeData.nativeJots.length > 0
          ? safeData.nativeJots
          : Array.isArray(safeData.jots)
            ? safeData.jots
            : [];
      for (const m of rawJots) {
        if (!m || typeof m !== "object" || m.archived) continue;
        const rawTs = m.timestamp || m.ts || m.created || m.date || "";
        const iso = extractIsoDate(rawTs);
        if (iso) noteYear(iso);
        const inYear = iso ? iso.startsWith(yearPrefix) : targetYear === currentYear;
        if (!inYear) continue;
        jotsCapturedYear += 1;
        if (iso) {
          recordClock(rawTs, iso);
          addDaySignal(iso, "creative", 1);
        }
        for (const tg of Array.isArray(m.tags) ? m.tags : []) {
          const clean = String(tg || "").replace(/^#+/, "").trim().toLowerCase();
          if (clean) jotTagCounts.set(clean, (jotTagCounts.get(clean) || 0) + 1);
        }
      }
    }
    const topJotTags = Array.from(jotTagCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4)
      .map(([tag, count]) => ({ tag, count }));

    let galleryArtifactsYear = 0;
    let galleryBoardsCount = 0;
    if (galleryOn) {
      const galleryArr = Array.isArray(safeData.galleryMedia)
        ? safeData.galleryMedia
        : Array.isArray(safeData.galleryItems)
          ? safeData.galleryItems
          : [];
      for (const item of galleryArr) {
        if (!item || typeof item !== "object") continue;
        const rawTs = item.date || item.created || item.mtime || "";
        const iso = extractIsoDate(rawTs);
        if (iso) noteYear(iso);
        const inYear = iso ? iso.startsWith(yearPrefix) : targetYear === currentYear;
        if (!inYear) continue;
        galleryArtifactsYear += 1;
        if (iso) addDaySignal(iso, "creative", 1);
      }
      const boardsObj =
        safeSettings.galleryBoards && typeof safeSettings.galleryBoards === "object" ? safeSettings.galleryBoards : {};
      galleryBoardsCount = Object.keys(boardsObj).filter((k) => k && !k.startsWith("__")).length;
    }

    // -------------------------------------------------------------------------
    // 5. RHYTHM, 12-MONTH SILHOUETTE, STREAK, WEEKDAY & TIME SIGNATURE
    // -------------------------------------------------------------------------
    const months = FULL_MONTHS.map((fullLabel, idx) => ({
      monthIndex: idx,
      key: `${targetYear}-${String(idx + 1).padStart(2, "0")}`,
      label: SHORT_MONTHS[idx],
      fullLabel,
      signals: 0,
      activeDays: 0,
      pctOfPeak: 0,
    }));
    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    let totalDatedSignals = 0;

    const sortedActiveDates = Array.from(daySignals.keys()).sort();
    for (const iso of sortedActiveDates) {
      const rec = daySignals.get(iso);
      const dt = parseUtcIso(iso);
      if (!dt || !rec) continue;
      const mo = dt.getUTCMonth();
      const dow = dt.getUTCDay();
      months[mo].signals += rec.count;
      months[mo].activeDays += 1;
      weekdayTotals[dow] += rec.count;
      totalDatedSignals += rec.count;
    }

    const peakMonthSignals = Math.max(0, ...months.map((m) => m.signals));
    let peakMonth = null;
    for (const m of months) {
      m.pctOfPeak = peakMonthSignals > 0 ? Math.round((m.signals / peakMonthSignals) * 100) : 0;
      if (
        m.signals > 0 &&
        (!peakMonth || m.signals > peakMonth.signals || (m.signals === peakMonth.signals && m.activeDays > peakMonth.activeDays))
      ) {
        peakMonth = m;
      }
    }

    let longestStreak = 0;
    let streakStart = "";
    let streakEnd = "";
    if (sortedActiveDates.length > 0) {
      let runLen = 1;
      let runStart = sortedActiveDates[0];
      longestStreak = 1;
      streakStart = runStart;
      streakEnd = runStart;
      for (let i = 1; i < sortedActiveDates.length; i++) {
        const diff = diffUtcDays(sortedActiveDates[i - 1], sortedActiveDates[i]);
        if (diff === 1) {
          runLen += 1;
        } else {
          runLen = 1;
          runStart = sortedActiveDates[i];
        }
        if (runLen > longestStreak) {
          longestStreak = runLen;
          streakStart = runStart;
          streakEnd = sortedActiveDates[i];
        }
      }
    }

    let peakWeekdayIdx = -1;
    let peakWeekdayVal = 0;
    for (let i = 0; i < 7; i++) {
      if (weekdayTotals[i] > peakWeekdayVal) {
        peakWeekdayVal = weekdayTotals[i];
        peakWeekdayIdx = i;
      }
    }
    const peakWeekday = peakWeekdayIdx >= 0 ? FULL_WEEKDAYS[peakWeekdayIdx] : "";

    let timeSignature = Object.assign({ hasClockData: false, sharePct: 0 }, TIME_SIGNATURES.steady);
    if (clockSampleCount > 0) {
      let bestBucket = "morning";
      let bestCnt = -1;
      for (const [bk, cnt] of Object.entries(hourBucketCounts)) {
        if (cnt > bestCnt) {
          bestCnt = cnt;
          bestBucket = bk;
        }
      }
      timeSignature = Object.assign(
        {
          hasClockData: true,
          sharePct: Math.round((bestCnt / clockSampleCount) * 100),
        },
        TIME_SIGNATURES[bestBucket] || TIME_SIGNATURES.steady
      );
    }

    const totalActiveDays = sortedActiveDates.length;
    const undatedBonusSignals =
      (readingOn ? booksFinishedYear : 0) +
      (studioOn ? scriptsWorkedYear : 0) +
      (galleryOn ? galleryArtifactsYear : 0) +
      (bookmarksOn && totalDatedSignals === 0 ? bookmarksSavedYear : 0);
    const totalSignals = Math.max(
      totalDatedSignals,
      notesWrittenYear +
        focusSessionsYear +
        tasksCompletedYear +
        habitCheckInsYear +
        booksFinishedYear +
        highlightsYear +
        bookmarksSavedYear +
        scriptsWorkedYear +
        jotsCapturedYear +
        galleryArtifactsYear,
      undatedBonusSignals
    );

    const enabledSpacesCount =
      1 + // Universal Vault Notes / Home
      (tasksOn ? 1 : 0) +
      (readingOn ? 1 : 0) +
      (studioOn ? 1 : 0) +
      (jotSpaceEnabled ? 1 : 0) +
      (galleryOn ? 1 : 0) +
      (bookmarksOn ? 1 : 0);

    const isDayOneEmpty = totalSignals === 0 && totalActiveDays === 0 && focusMinutesYear === 0 && readingMinutesYear === 0;

    // -------------------------------------------------------------------------
    // 6. EDITORIAL CRAFT ARCHETYPE (Warm, Non-Cringe, Earned)
    // -------------------------------------------------------------------------
    const readingScore =
      (readingOn ? booksFinishedYear * 14 + Math.round(readingMinutesYear / 20) + highlightsYear * 2 : 0) +
      (bookmarksOn ? Math.round(bookmarksSavedYear * 0.8) : 0);
    const builderScore =
      (tasksOn ? tasksCompletedYear * 2 + activeProjectsCount * 4 : 0) +
      (studioOn ? scriptsShippedYear * 16 + scriptsWorkedYear * 5 : 0);
    const focusScore = Math.round(focusMinutesYear / 12) + focusSessionsYear * 2;
    const creativeScore =
      (studioOn ? scriptsShippedYear * 15 + scriptsWorkedYear * 5 : 0) +
      (jotSpaceEnabled ? jotsCapturedYear * 2 : 0) +
      (galleryOn ? galleryArtifactsYear * 2 + galleryBoardsCount * 4 : 0);

    let archetype;
    if (isDayOneEmpty || (totalSignals < 4 && totalActiveDays <= 2 && focusMinutesYear < 30)) {
      archetype = {
        id: "first-chapter",
        title: "The First-Chapter Starter",
        badge: "CHAPTER ONE",
        tagline: "Every enduring body of work begins with a quiet first page.",
        description:
          vaultTotalNotes > 0
            ? `${vaultTotalNotes.toLocaleString()} vault ${vaultTotalNotes === 1 ? "note" : "notes"} sit ready on your desk — your ${targetYear} story starts here.`
            : `A clean table, open margins, and room to build ${targetYear} at your own pace.`,
      };
    } else if (
      timeSignature.hasClockData &&
      clockSampleCount >= 5 &&
      timeSignature.id === "late-night" &&
      timeSignature.sharePct >= 38 &&
      totalSignals >= 6
    ) {
      archetype = {
        id: "night-editor",
        title: "The Night Editor",
        badge: "AFTER HOURS",
        tagline: "Your sharpest thoughts arrive when the rest of the world goes quiet.",
        description: `With ${timeSignature.sharePct}% of your timestamped craft arriving after 9 PM, you do your deepest thinking by lamplight.`,
      };
    } else if (readingOn && readingScore >= 16 && readingScore >= builderScore && readingScore >= creativeScore && readingScore >= focusScore) {
      archetype = {
        id: "polymath-reader",
        title: "The Polymath Reader",
        badge: "CURATOR OF IDEAS",
        tagline: "You gather wisdom across shelves and margins, turning curiosity into craft.",
        description: `Books, highlights, and saved references anchored your ${targetYear} — building a personal library that pays dividends.`,
      };
    } else if ((tasksOn || studioOn) && builderScore >= 16 && builderScore >= readingScore && builderScore >= focusScore && (tasksCompletedYear >= 8 || scriptsShippedYear >= 2)) {
      archetype = {
        id: "relentless-builder",
        title: "The Relentless Builder",
        badge: "SHIPPED & STEADY",
        tagline: "Steady momentum, finished work, and plans turned cleanly into reality.",
        description: `You showed up and moved projects across the finish line across ${totalActiveDays} active ${totalActiveDays === 1 ? "day" : "days"} in ${targetYear}.`,
      };
    } else if (focusMinutesYear >= 300 && focusScore >= readingScore && focusScore >= builderScore && focusScore >= creativeScore) {
      archetype = {
        id: "deep-focus",
        title: "The Deep Focus Craftsperson",
        badge: "PROTECTED TIME",
        tagline: "Protected hours, unhurried sessions, and attention spent where it matters.",
        description: `${formatWrappedHours(focusMinutesYear)} of deep focus across ${focusSessionsYear} ${focusSessionsYear === 1 ? "session" : "sessions"} defined your quiet standard.`,
      };
    } else if (creativeOn && creativeScore >= 14 && creativeScore > readingScore && creativeScore > builderScore) {
      archetype = {
        id: "visual-storyteller",
        title: "The Visual Storyteller",
        badge: "STUDIO EYE",
        tagline: "You think in frames, jots, and drafts — shaping raw observations into work.",
        description: `Your creative spaces carried the heartbeat of ${targetYear}, turning fleeting thoughts into tangible pieces.`,
      };
    } else {
      archetype = {
        id: "quiet-architect",
        title: "The Quiet Architect",
        badge: "CALM CRAFT",
        tagline: "Thoughtful systems, calm consistency, and a studio built to last.",
        description: `Across ${totalActiveDays} active ${totalActiveDays === 1 ? "day" : "days"} in ${targetYear}, you balanced reflection and steady craft without rush.`,
      };
    }

    // -------------------------------------------------------------------------
    // 7. TOP 4 HEADLINE STATS (Space-Aware, Never Empty / NaN)
    // -------------------------------------------------------------------------
    const candidateHeadlines = [];
    if (totalActiveDays > 0) {
      candidateHeadlines.push({
        id: "active-days",
        label: "Active Days",
        value: String(totalActiveDays),
        sub: longestStreak >= 2 ? `${longestStreak}d longest rhythm` : `in ${targetYear}`,
        icon: "calendar",
        weight: totalActiveDays * 4 + 40,
      });
    }
    if (focusMinutesYear > 0) {
      candidateHeadlines.push({
        id: "focus",
        label: "Deep Focus",
        value: formatWrappedHours(focusMinutesYear),
        sub: `${focusSessionsYear} ${focusSessionsYear === 1 ? "session" : "sessions"}`,
        icon: "clock",
        weight: focusMinutesYear * 0.5 + 35,
      });
    }
    if (tasksOn && tasksCompletedYear > 0) {
      candidateHeadlines.push({
        id: "tasks",
        label: "Tasks Done",
        value: tasksCompletedYear.toLocaleString(),
        sub: activeProjectsCount > 0 ? `${activeProjectsCount} active ${activeProjectsCount === 1 ? "project" : "projects"}` : "completed",
        icon: "select-check",
        weight: tasksCompletedYear * 2 + 28,
      });
    }
    if (readingOn && (booksFinishedYear > 0 || readingMinutesYear > 0 || highlightsYear > 0)) {
      candidateHeadlines.push({
        id: "reading",
        label: booksFinishedYear > 0 ? "Books Read" : "Reading Time",
        value: booksFinishedYear > 0 ? String(booksFinishedYear) : formatWrappedHours(readingMinutesYear),
        sub:
          highlightsYear > 0
            ? `${highlightsYear} ${highlightsYear === 1 ? "highlight" : "highlights"}`
            : pagesReadYear > 0
              ? `${pagesEstimated ? "~" : ""}${pagesReadYear.toLocaleString()} pages`
              : `${booksTouchedYear} ${booksTouchedYear === 1 ? "book" : "books"}`,
        icon: "book",
        weight: booksFinishedYear * 20 + readingMinutesYear * 0.3 + highlightsYear * 2 + 25,
      });
    }
    if (studioOn && scriptsShippedYear > 0) {
      candidateHeadlines.push({
        id: "scripts",
        label: "Scripts Shipped",
        value: String(scriptsShippedYear),
        sub: `${scriptsWorkedYear} total in studio`,
        icon: "script",
        weight: scriptsShippedYear * 24 + 24,
      });
    }
    if (jotSpaceEnabled && jotsCapturedYear > 0) {
      candidateHeadlines.push({
        id: "jots",
        label: "Jots Captured",
        value: jotsCapturedYear.toLocaleString(),
        sub: "quick thoughts",
        icon: "jot",
        weight: jotsCapturedYear * 2 + 18,
      });
    }
    if (notesWrittenYear > 0 || vaultTotalNotes > 0) {
      candidateHeadlines.push({
        id: "notes",
        label: notesWrittenYear > 0 ? "Notes Shaped" : "Vault Notes",
        value: (notesWrittenYear > 0 ? notesWrittenYear : vaultTotalNotes).toLocaleString(),
        sub: estimatedWords > 0 ? `~${estimatedWords.toLocaleString()} words` : "in your vault",
        icon: "note",
        weight: notesWrittenYear * 2 + (vaultTotalNotes > 0 ? 12 : 0),
      });
    }
    if (bookmarksOn && bookmarksSavedYear > 0) {
      candidateHeadlines.push({
        id: "bookmarks",
        label: "Saved Links",
        value: bookmarksSavedYear.toLocaleString(),
        sub: `${bmDomainCounts.size} ${bmDomainCounts.size === 1 ? "source" : "sources"}`,
        icon: "bookmark",
        weight: bookmarksSavedYear * 1.5 + 14,
      });
    }
    if (habitsOn && habitCheckInsYear > 0) {
      candidateHeadlines.push({
        id: "habits",
        label: "Habits",
        value: `${habitConsistencyPct}%`,
        sub: `${habitCheckInsYear} check-ins`,
        icon: "check",
        weight: habitCheckInsYear * 1.2 + 15,
      });
    }
    if (galleryOn && galleryArtifactsYear > 0) {
      candidateHeadlines.push({
        id: "gallery",
        label: "Visuals",
        value: galleryArtifactsYear.toLocaleString(),
        sub: galleryBoardsCount > 0 ? `${galleryBoardsCount} ${galleryBoardsCount === 1 ? "board" : "boards"}` : "collected",
        icon: "image",
        weight: galleryArtifactsYear * 1.4 + 12,
      });
    }

    candidateHeadlines.sort((a, b) => b.weight - a.weight);
    const headlineStats = candidateHeadlines.slice(0, 4).map(({ weight, ...rest }) => rest);

    // Ensure Day-1 empty vaults still have 4 clean, warm summary poster stats
    const fallbackHeadlines = [
      { id: "notes-ready", label: "Vault Notes", value: String(vaultTotalNotes), sub: "ready on desk", icon: "note" },
      { id: "spaces-ready", label: "Active Spaces", value: String(enabledSpacesCount), sub: "tailored studio", icon: "layers" },
      { id: "active-days-0", label: "Active Days", value: String(totalActiveDays), sub: `in ${targetYear}`, icon: "calendar" },
      { id: "signals-0", label: "Craft Signals", value: String(totalSignals), sub: "chapter one", icon: "award" },
    ];
    for (const fb of fallbackHeadlines) {
      if (headlineStats.length >= 4) break;
      if (!headlineStats.some((h) => h.label === fb.label)) headlineStats.push(fb);
    }

    // -------------------------------------------------------------------------
    // 8. BUILD ALL 6 EDITORIAL SLIDES
    // -------------------------------------------------------------------------
    // Slide 3 metrics (Deep Focus & Momentum) — strictly enabled spaces!
    const focusMetrics = [];
    if (tasksOn) {
      focusMetrics.push({
        id: "tasks-done",
        label: "Tasks Completed",
        value: tasksCompletedYear.toLocaleString(),
        sub: activeProjectsCount > 0 ? `${activeProjectsCount} active ${activeProjectsCount === 1 ? "project" : "projects"}` : "checked off calmly",
        icon: "select-check",
      });
    }
    if (habitsOn) {
      focusMetrics.push({
        id: "habits-consistency",
        label: "Habit Consistency",
        value: `${habitConsistencyPct}%`,
        sub: habitCheckInsYear > 0 ? `${habitCheckInsYear} check-ins` : `${rawHabitsList.length} tracked`,
        personalSub: topHabit ? `Top: ${topHabit.name} (${topHabit.checkIns}×)` : "",
        icon: "check",
      });
    }
    if (focusMetrics.length < 2) {
      focusMetrics.push({
        id: "focus-sessions",
        label: "Focus Sessions",
        value: String(focusSessionsYear),
        sub: focusByDay.size > 0 ? `across ${focusByDay.size} ${focusByDay.size === 1 ? "day" : "days"}` : "deep work blocks",
        icon: "clock",
      });
    }
    if (focusMetrics.length < 2) {
      focusMetrics.push({
        id: "notes-cadence",
        label: "Notes Shaped",
        value: (notesWrittenYear > 0 ? notesWrittenYear : vaultTotalNotes).toLocaleString(),
        sub: dailyNotesYearSet.size > 0 ? `${dailyNotesYearSet.size} daily notes` : "in your vault",
        icon: "note",
      });
    }

    // Slide 4 metrics (Mind & Library) — adapts gracefully if Books/Bookmarks off
    const libraryMetrics = [];
    if (readingOn) {
      libraryMetrics.push({
        id: "books-read",
        label: booksFinishedYear > 0 ? "Books Finished" : "Books on Desk",
        value: String(booksFinishedYear > 0 ? booksFinishedYear : booksTouchedYear),
        sub: readingMinutesYear > 0 ? `${formatWrappedHours(readingMinutesYear)} reading` : `${booksTouchedYear} touched`,
        icon: "book",
      });
      libraryMetrics.push({
        id: "pages-highlights",
        label: highlightsYear > 0 ? "Highlights Saved" : "Pages Read",
        value: highlightsYear > 0 ? highlightsYear.toLocaleString() : `${pagesEstimated ? "~" : ""}${pagesReadYear.toLocaleString()}`,
        sub:
          highlightsYear > 0
            ? pagesReadYear > 0
              ? `${pagesEstimated ? "~" : ""}${pagesReadYear.toLocaleString()} pages`
              : "ideas kept close"
            : pagesReadYear > 0
              ? pagesEstimated
                ? "estimated from reading time"
                : "pages turned"
              : "logged from Books",
        icon: "bookmark",
      });
    }
    if (bookmarksOn) {
      libraryMetrics.push({
        id: "bookmarks-saved",
        label: "Bookmarks Saved",
        value: bookmarksSavedYear.toLocaleString(),
        sub: topBookmarkKinds[0] ? `Mostly ${topBookmarkKinds[0].name}` : `${bmDomainCounts.size} domains`,
        personalSub: topBookmarkThemes[0] ? `Top theme: ${topBookmarkThemes[0].name}` : "",
        icon: "layers",
      });
    }
    libraryMetrics.push({
      id: "vault-notes",
      label: notesWrittenYear > 0 ? "Notes Written" : "Vault Notes",
      value: (notesWrittenYear > 0 ? notesWrittenYear : vaultTotalNotes).toLocaleString(),
      sub: estimatedWords > 0 ? `~${estimatedWords.toLocaleString()} words` : `${dailyNotesYearSet.size} daily notes`,
      icon: "note",
    });

    // Slide 5 metrics (Creative Output — adapts automatically to Notes/Tasks if Creative spaces off!)
    const creativeMetrics = [];
    let slide5Mode = "creative";
    let slide5Eyebrow = "CREATIVE OUTPUT";
    let slide5Title = "";
    let slide5HeroValue = "";
    let slide5HeroLabel = "";

    if (creativeOn) {
      if (studioOn) {
        creativeMetrics.push({
          id: "scripts-shipped",
          label: "Scripts Shipped",
          value: String(scriptsShippedYear),
          sub: `${scriptsWorkedYear} drafted in ${targetYear}`,
          icon: "script",
        });
      }
      if (jotSpaceEnabled) {
        creativeMetrics.push({
          id: "jots-captured",
          label: "Jots Captured",
          value: jotsCapturedYear.toLocaleString(),
          sub: "fleeting thoughts kept",
          icon: "jot",
        });
      }
      if (galleryOn) {
        creativeMetrics.push({
          id: "gallery-artifacts",
          label: "Visual Artifacts",
          value: galleryArtifactsYear.toLocaleString(),
          sub: galleryBoardsCount > 0 ? `${galleryBoardsCount} curated ${galleryBoardsCount === 1 ? "board" : "boards"}` : "saved in Gallery",
          icon: "image",
        });
      }
      const creTotal = scriptsWorkedYear + jotsCapturedYear + galleryArtifactsYear;
      if (studioOn && scriptsShippedYear > 0) {
        slide5HeroValue = String(scriptsShippedYear);
        slide5HeroLabel = scriptsShippedYear === 1 ? "Script Shipped" : "Scripts Shipped";
        slide5Title = "Ideas shaped all the way to release";
      } else if (jotSpaceEnabled && jotsCapturedYear > 0) {
        slide5HeroValue = jotsCapturedYear.toLocaleString();
        slide5HeroLabel = jotsCapturedYear === 1 ? "Jot Captured" : "Jots Captured";
        slide5Title = "Small thoughts caught before they faded";
      } else if (galleryOn && galleryArtifactsYear > 0) {
        slide5HeroValue = galleryArtifactsYear.toLocaleString();
        slide5HeroLabel = galleryArtifactsYear === 1 ? "Visual Artifact" : "Visual Artifacts";
        slide5Title = "A visual archive shaped by your eye";
      } else {
        slide5HeroValue = String(creTotal);
        slide5HeroLabel = "Creative Pieces";
        slide5Title = "Your creative studio awaits its next spark";
      }
    } else {
      slide5Mode = tasksOn ? "tasks-notes" : "notes";
      slide5Eyebrow = "CRAFT & OUTPUT";
      slide5Title =
        notesWrittenYear > 0
          ? "Quiet thinking captured in your own words"
          : tasksOn && tasksCompletedYear > 0
            ? "Consistent follow-through across your plans"
            : "A focused workspace free of noise";
      if (notesWrittenYear > 0 || !tasksOn) {
        slide5HeroValue = (notesWrittenYear > 0 ? notesWrittenYear : vaultTotalNotes).toLocaleString();
        slide5HeroLabel = notesWrittenYear > 0 ? "Notes Shaped" : "Notes in Vault";
      } else {
        slide5HeroValue = tasksCompletedYear.toLocaleString();
        slide5HeroLabel = "Tasks Completed";
      }
      creativeMetrics.push({
        id: "adapted-notes",
        label: "Vault Notes",
        value: vaultTotalNotes.toLocaleString(),
        sub: estimatedWords > 0 ? `~${estimatedWords.toLocaleString()} words` : "plain Markdown",
        icon: "note",
      });
      if (tasksOn) {
        creativeMetrics.push({
          id: "adapted-tasks",
          label: "Tasks Shipped",
          value: tasksCompletedYear.toLocaleString(),
          sub: activeProjectsCount > 0 ? `${activeProjectsCount} active ${activeProjectsCount === 1 ? "project" : "projects"}` : `in ${targetYear}`,
          icon: "select-check",
        });
      } else {
        creativeMetrics.push({
          id: "adapted-daily",
          label: "Daily Entries",
          value: String(dailyNotesYearSet.size),
          sub: totalActiveDays > 0 ? `${totalActiveDays} active days` : "ready anytime",
          icon: "calendar",
        });
      }
    }

    const slides = [
      {
        index: 0,
        id: "cover",
        eyebrow: "ATELIER WRAPPED",
        title: `Your ${targetYear} in The Atelier`,
        subtitle: isDayOneEmpty
          ? "Your studio is freshly set — open a note, finish a chapter, and watch your year take form."
          : `A calm look back at the craft, curiosity, and quiet consistency of ${targetYear}.`,
        heroValue: String(totalActiveDays),
        heroLabel: totalActiveDays === 1 ? "Active Day" : "Active Days",
        secondaryValue: totalSignals.toLocaleString(),
        secondaryLabel: totalSignals === 1 ? "Craft Signal" : "Craft Signals",
        metaPills: [
          `${enabledSpacesCount} ${enabledSpacesCount === 1 ? "Space" : "Spaces"}`,
          peakMonth ? `Peak: ${peakMonth.label}` : `Chapter ${targetYear}`,
        ],
      },
      {
        index: 1,
        id: "rhythm",
        eyebrow: "RHYTHM & PEAK MONTH",
        title: peakMonth ? `${peakMonth.fullLabel} was your brightest month` : `Your ${targetYear} rhythm is ready`,
        heroValue: peakMonth ? peakMonth.fullLabel : String(targetYear),
        heroLabel: peakMonth
          ? `${peakMonth.signals.toLocaleString()} signals across ${peakMonth.activeDays} active ${peakMonth.activeDays === 1 ? "day" : "days"}`
          : "Every calm rhythm begins with a single day",
        months,
        metrics: [
          {
            id: "longest-streak",
            label: "Longest Rhythm",
            value: longestStreak > 0 ? `${longestStreak}d` : "—",
            sub: longestStreak >= 2 && streakStart ? `${formatShortMonthDay(streakStart)} – ${formatShortMonthDay(streakEnd)}` : "calm streak",
            icon: "flame",
          },
          {
            id: "peak-weekday",
            label: "Peak Weekday",
            value: peakWeekday || "—",
            sub: peakWeekday ? "most active day" : "steady across the week",
            icon: "calendar",
          },
          {
            id: "time-signature",
            label: "Signature Hour",
            value: timeSignature.label,
            sub: timeSignature.hasClockData ? `${timeSignature.eyebrow} · ${timeSignature.sharePct}%` : timeSignature.eyebrow,
            icon: timeSignature.id === "late-night" ? "moon" : "sun-horizon",
          },
        ],
      },
      {
        index: 2,
        id: "focus",
        eyebrow: "DEEP FOCUS & MOMENTUM",
        title:
          focusMinutesYear >= 60
            ? `${formatWrappedHours(focusMinutesYear)} of protected attention`
            : tasksOn && tasksCompletedYear > 0
              ? `${tasksCompletedYear.toLocaleString()} tasks carried across the line`
              : "Unhurried focus, one block at a time",
        heroValue: focusMinutesYear > 0 ? formatWrappedHours(focusMinutesYear) : tasksOn && tasksCompletedYear > 0 ? tasksCompletedYear.toLocaleString() : `${totalActiveDays}d`,
        heroLabel:
          focusMinutesYear > 0
            ? `across ${focusSessionsYear} focus ${focusSessionsYear === 1 ? "session" : "sessions"}`
            : tasksOn && tasksCompletedYear > 0
              ? "tasks completed"
              : "active studio days",
        metrics: focusMetrics.slice(0, 3),
      },
      {
        index: 3,
        id: "library",
        eyebrow: readingOn || bookmarksOn ? "MIND & LIBRARY" : "MIND & VAULT",
        title:
          readingOn && booksFinishedYear > 0
            ? `${booksFinishedYear} ${booksFinishedYear === 1 ? "book" : "books"} lived with you in ${targetYear}`
            : readingOn && highlightsYear > 0
              ? `${highlightsYear.toLocaleString()} passages worth keeping`
              : bookmarksOn && bookmarksSavedYear > 0
                ? `${bookmarksSavedYear.toLocaleString()} references curated for later`
                : `${(notesWrittenYear > 0 ? notesWrittenYear : vaultTotalNotes).toLocaleString()} notes shaping your thinking`,
        heroValue:
          readingOn && booksFinishedYear > 0
            ? String(booksFinishedYear)
            : readingOn && readingMinutesYear > 0
              ? formatWrappedHours(readingMinutesYear)
              : bookmarksOn && bookmarksSavedYear > 0
                ? bookmarksSavedYear.toLocaleString()
                : (notesWrittenYear > 0 ? notesWrittenYear : vaultTotalNotes).toLocaleString(),
        heroLabel:
          readingOn && booksFinishedYear > 0
            ? `${pagesReadYear > 0 ? `${pagesEstimated ? "~" : ""}${pagesReadYear.toLocaleString()} pages` : `${booksFinishedYear} finished`} · ${highlightsYear} ${highlightsYear === 1 ? "highlight" : "highlights"}`
            : readingOn && readingMinutesYear > 0
              ? `${highlightsYear} ${highlightsYear === 1 ? "highlight" : "highlights"} captured`
              : bookmarksOn && bookmarksSavedYear > 0
                ? "saved across the web"
                : estimatedWords > 0
                  ? `~${estimatedWords.toLocaleString()} words in vault`
                  : "notes on your desk",
        metrics: libraryMetrics.slice(0, 4),
        topBook,
        featuredQuote,
        topThemes: topBookmarkThemes,
        genericThemes: topBookmarkKinds,
        topFolders,
      },
      {
        index: 4,
        id: "creative",
        adaptedTo: slide5Mode,
        eyebrow: slide5Eyebrow,
        title: slide5Title,
        heroValue: slide5HeroValue,
        heroLabel: slide5HeroLabel,
        metrics: creativeMetrics.slice(0, 3),
        featuredWorkTitle: topScriptTitle || recentNoteTitlesYear[0] || "",
        topTags: topJotTags,
      },
      {
        index: 5,
        id: "summary",
        eyebrow: `YOUR ${targetYear} ARCHETYPE`,
        title: archetype.title,
        subtitle: archetype.tagline,
        archetype,
        headlineStats,
        months,
      },
    ];

    const availableYears = Array.from(availableYearSet).sort((a, b) => b - a);

    return {
      year: targetYear,
      currentYear,
      availableYears,
      todayIso: today,
      isDayOneEmpty,
      identity: {
        displayName,
        rawName: rawProfileName,
        initials,
      },
      spaces: {
        tasks: tasksOn,
        reading: readingOn,
        studio: studioOn,
        jots: jotSpaceEnabled,
        gallery: galleryOn,
        bookmarks: bookmarksOn,
        habits: habitsOn,
        creative: creativeOn,
        enabledCount: enabledSpacesCount,
      },
      totals: {
        activeDays: totalActiveDays,
        signals: totalSignals,
        focusMinutes: focusMinutesYear,
        focusHours: focusHoursYear,
        focusSessions: focusSessionsYear,
        tasksCompleted: tasksCompletedYear,
        habitCheckIns: habitCheckInsYear,
        habitConsistencyPct,
        booksFinished: booksFinishedYear,
        booksTouched: booksTouchedYear,
        pagesRead: pagesReadYear,
        pagesEstimated,
        readingMinutes: readingMinutesYear,
        highlights: highlightsYear,
        bookmarksSaved: bookmarksSavedYear,
        notesWritten: notesWrittenYear,
        vaultTotalNotes,
        estimatedWords,
        dailyNotes: dailyNotesYearSet.size,
        scriptsShipped: scriptsShippedYear,
        scriptsWorked: scriptsWorkedYear,
        jotsCaptured: jotsCapturedYear,
        galleryArtifacts: galleryArtifactsYear,
        galleryBoards: galleryBoardsCount,
      },
      rhythm: {
        months,
        peakMonth,
        longestStreak,
        streakStart,
        streakEnd,
        peakWeekday,
        timeSignature,
      },
      personal: {
        topBook,
        finishedBookTitles,
        featuredQuote,
        topBookmarkThemes,
        topBookmarkKinds,
        topBookmarkDomains,
        topFolders,
        recentNoteTitles: recentNoteTitlesYear,
        topScriptTitle,
        topJotTags,
        topHabit,
      },
      archetype,
      headlineStats,
      slides,
    };
  }

  function applyWrappedPrivacy(wrapped = {}, opts = {}) {
    const w = wrapped && typeof wrapped === "object" ? wrapped : {};
    const hideTitles = Boolean(opts.hideTitles);
    const showIdentity = opts.showIdentity !== false;
    const includeYearBadge = opts.includeYearBadge !== false;
    const year = Number(w.year) || new Date().getUTCFullYear();
    const rawName = String(w.identity?.rawName || "").trim();
    const displayName = showIdentity && rawName ? rawName : "The Atelier";
    const coverTitle = showIdentity && rawName ? `${rawName}’s ${year} in The Atelier` : `Your ${year} in The Atelier`;

    const slides = (Array.isArray(w.slides) ? w.slides : []).map((sl) => {
      const clone = Object.assign({}, sl);
      if (clone.id === "cover") {
        clone.title = includeYearBadge ? `Your ${year} in The Atelier` : "Your Year in The Atelier";
      }
      if (clone.id === "summary") {
        clone.eyebrow = includeYearBadge ? `YOUR ${year} ARCHETYPE` : "YOUR CRAFT ARCHETYPE";
      }
      if (Array.isArray(sl.metrics)) {
        clone.metrics = sl.metrics.map((m) => {
          const mc = Object.assign({}, m);
          if (hideTitles) {
            mc.personalSub = "";
          } else if (mc.personalSub) {
            mc.sub = mc.personalSub;
          }
          return mc;
        });
      }
      if (hideTitles) {
        if ("topBook" in clone) clone.topBook = null;
        if ("featuredQuote" in clone) clone.featuredQuote = null;
        if ("topThemes" in clone) clone.topThemes = [];
        if ("topFolders" in clone) clone.topFolders = [];
        if ("featuredWorkTitle" in clone) clone.featuredWorkTitle = "";
        if ("topTags" in clone) clone.topTags = [];
      }
      return clone;
    });

    return {
      year,
      displayName,
      initials: showIdentity ? w.identity?.initials || "AT" : "AT",
      coverTitle,
      showIdentity,
      hideTitles,
      includeYearBadge,
      archetype: w.archetype || { title: "The Quiet Architect", badge: "CALM CRAFT", tagline: "" },
      headlineStats: Array.isArray(w.headlineStats) ? w.headlineStats : [],
      rhythm: w.rhythm || { months: [], peakMonth: null, longestStreak: 0, peakWeekday: "", timeSignature: TIME_SIGNATURES.steady },
      totals: w.totals || {},
      spaces: w.spaces || {},
      personal: hideTitles
        ? {
            topBook: null,
            finishedBookTitles: [],
            featuredQuote: null,
            topBookmarkThemes: [],
            topBookmarkKinds: w.personal?.topBookmarkKinds || [],
            topBookmarkDomains: [],
            topFolders: [],
            recentNoteTitles: [],
            topScriptTitle: "",
            topJotTags: [],
            topHabit: null,
          }
        : w.personal || {},
      slides,
    };
  }

  function buildWrappedShareMarkdown(wrapped = {}, opts = {}) {
    const view = applyWrappedPrivacy(wrapped, opts);
    const { year, displayName, hideTitles, showIdentity, includeYearBadge, archetype, headlineStats, rhythm, totals, spaces, personal } = view;
    const titlePrefix = showIdentity && displayName !== "The Atelier" ? `${displayName}’s ` : "";
    const heading = includeYearBadge ? `${titlePrefix}${year} Atelier Wrapped` : `${titlePrefix}Atelier Wrapped`;

    const lines = [
      "---",
      "type: atelier-wrapped",
      `year: ${year}`,
      `archetype: "${String(archetype.title || "The Quiet Architect").replace(/"/g, "'")}"`,
      `privacy_redacted: ${hideTitles ? "true" : "false"}`,
      "---",
      "",
      `# ${heading}`,
      "",
      `> **${archetype.title}** — ${archetype.tagline}`,
      "",
      "## Headline Highlights",
      "",
    ];

    for (const st of headlineStats) {
      lines.push(`- **${st.label}:** ${st.value}${st.sub ? ` (${st.sub})` : ""}`);
    }

    lines.push("", "## Rhythm & Cadence", "");
    if (rhythm.peakMonth) {
      lines.push(`- **Peak Month:** ${rhythm.peakMonth.fullLabel} (${rhythm.peakMonth.signals} craft signals across ${rhythm.peakMonth.activeDays} active days)`);
    } else {
      lines.push(`- **Peak Month:** Ready for chapter one`);
    }
    if (rhythm.longestStreak > 0) {
      lines.push(`- **Longest Calm Rhythm:** ${rhythm.longestStreak} ${rhythm.longestStreak === 1 ? "day" : "days"}`);
    }
    if (rhythm.peakWeekday) {
      lines.push(`- **Peak Weekday:** ${rhythm.peakWeekday}`);
    }
    if (rhythm.timeSignature?.label) {
      lines.push(`- **Signature Cadence:** ${rhythm.timeSignature.label} (${rhythm.timeSignature.eyebrow})`);
    }

    lines.push("", "## Focus, Mind & Output", "");
    if (totals.focusMinutes > 0) {
      lines.push(`- **Deep Focus:** ${formatWrappedHours(totals.focusMinutes)} across ${totals.focusSessions} ${totals.focusSessions === 1 ? "session" : "sessions"}`);
    }
    if (spaces.tasks && totals.tasksCompleted > 0) {
      lines.push(`- **Tasks Completed:** ${totals.tasksCompleted.toLocaleString()}`);
    }
    if (spaces.habits && totals.habitCheckIns > 0) {
      const habitSuffix = !hideTitles && personal.topHabit?.name ? ` · top habit: ${personal.topHabit.name}` : "";
      lines.push(`- **Habits:** ${totals.habitConsistencyPct}% consistency (${totals.habitCheckIns} check-ins${habitSuffix})`);
    }
    if (spaces.reading && (totals.booksFinished > 0 || totals.readingMinutes > 0 || totals.highlights > 0)) {
      const bookBits = [];
      if (totals.booksFinished > 0) bookBits.push(`${totals.booksFinished} ${totals.booksFinished === 1 ? "book" : "books"} finished`);
      if (totals.pagesRead > 0) bookBits.push(`${totals.pagesEstimated ? "~" : ""}${totals.pagesRead.toLocaleString()} pages`);
      if (totals.highlights > 0) bookBits.push(`${totals.highlights} ${totals.highlights === 1 ? "highlight" : "highlights"}`);
      lines.push(`- **Reading & Library:** ${bookBits.join(" · ") || `${formatWrappedHours(totals.readingMinutes)} reading`}`);
      if (!hideTitles && personal.topBook?.title) {
        lines.push(`- **Standout Book:** *${personal.topBook.title}*${personal.topBook.author ? ` by ${personal.topBook.author}` : ""}`);
      }
    }
    if (spaces.bookmarks && totals.bookmarksSaved > 0) {
      const themeNames = !hideTitles
        ? (personal.topBookmarkThemes || []).slice(0, 3).map((t) => t.name)
        : (personal.topBookmarkKinds || []).slice(0, 2).map((t) => t.name);
      lines.push(
        `- **Bookmarks Saved:** ${totals.bookmarksSaved.toLocaleString()}${themeNames.length > 0 ? ` (${themeNames.join(", ")})` : ""}`
      );
    }
    if (totals.notesWritten > 0 || totals.vaultTotalNotes > 0) {
      const folderNote = !hideTitles && personal.topFolders?.[0]?.name ? ` · top folder: ${personal.topFolders[0].name}` : "";
      lines.push(
        `- **Vault Notes:** ${(totals.notesWritten > 0 ? totals.notesWritten : totals.vaultTotalNotes).toLocaleString()}${totals.estimatedWords > 0 ? ` (~${totals.estimatedWords.toLocaleString()} words)` : ""}${folderNote}`
      );
    }
    if (spaces.studio && (totals.scriptsShipped > 0 || totals.scriptsWorked > 0)) {
      const scriptNote = !hideTitles && personal.topScriptTitle ? ` · featured: ${personal.topScriptTitle}` : "";
      lines.push(`- **Scripts:** ${totals.scriptsShipped} shipped (${totals.scriptsWorked} total${scriptNote})`);
    }
    if (spaces.jots && totals.jotsCaptured > 0) {
      lines.push(`- **Jots Captured:** ${totals.jotsCaptured.toLocaleString()}`);
    }
    if (spaces.gallery && totals.galleryArtifacts > 0) {
      lines.push(`- **Gallery Artifacts:** ${totals.galleryArtifacts.toLocaleString()}`);
    }

    if (!hideTitles && personal.featuredQuote?.text) {
      lines.push("", "## Highlight Echo", "", `> “${personal.featuredQuote.text}”`);
      if (personal.featuredQuote.bookTitle) {
        lines.push(`> — *${personal.featuredQuote.bookTitle}*`);
      }
    }

    lines.push("", "---", `*Crafted in The Atelier${includeYearBadge ? ` · ${year}` : ""}*`, "");
    return lines.join("\n");
  }

  Object.assign(CORE, {
    getProfileInitials,
    buildAtelierProfileStats,
    buildProfileTimelineSvg,
    buildProfileOverviewTimelineSvg,
    buildProfileReviewCardData,
    buildProfileReviewMarkdown,
    buildAtelierWrappedData,
    applyWrappedPrivacy,
    buildWrappedShareMarkdown,
  });
})();
