const obsidianMod = require("obsidian");
const { Plugin, ItemView, Modal, Notice, PluginSettingTab, Setting } = obsidianMod;
const BaseFileView = obsidianMod.FileView || ItemView;

// Public Hub release flag (injected as `const ATELIER_PUBLIC_RELEASE = true;` by `build.mjs --release`)
const IS_PUBLIC_RELEASE = typeof ATELIER_PUBLIC_RELEASE !== "undefined" && Boolean(ATELIER_PUBLIC_RELEASE);

// Cross-platform OS & shortcut label helpers
const AT_IS_MAC = (() => {
  try {
    if (obsidianMod?.Platform && typeof obsidianMod.Platform.isMacOS === "boolean") {
      return obsidianMod.Platform.isMacOS;
    }
  } catch (_) {}
  try {
    if (typeof navigator !== "undefined" && navigator.platform) {
      return /mac|iphone|ipad|ipod/i.test(String(navigator.platform));
    }
  } catch (_) {}
  try {
    if (typeof process !== "undefined" && process.platform) {
      return process.platform === "darwin";
    }
  } catch (_) {}
  return false;
})();

const AT_IS_WIN = (() => {
  if (obsidianMod?.Platform?.isMobile || obsidianMod?.Platform?.isMacOS || obsidianMod?.Platform?.isLinux) return false;
  try {
    if (obsidianMod?.Platform && typeof obsidianMod.Platform.isWin === "boolean") {
      return obsidianMod.Platform.isWin;
    }
  } catch (_) {}
  try {
    if (typeof process !== "undefined" && process.platform) {
      return process.platform === "win32";
    }
  } catch (_) {}
  try {
    if (typeof navigator !== "undefined" && navigator.platform) {
      return /^win(?:32|64|dows)?$/i.test(String(navigator.platform));
    }
  } catch (_) {}
  return false;
})();

const AT_MOD = AT_IS_MAC ? "⌘" : "Ctrl";
const AT_MOD_PLUS = AT_IS_MAC ? "⌘" : "Ctrl+";
const AT_SHIFT_ENTER = AT_IS_MAC ? "⇧↵" : "Shift+Enter";
const AT_RELOAD_KEY = AT_IS_MAC ? "Cmd+R" : "Ctrl+R";

// Cross-platform filesystem path join (safe on Windows backslashes & POSIX slashes)
function joinVaultFsPath(basePath, ...segments) {
  const cleanSegs = segments
    .flatMap((s) => String(s || "").split(/[\\/]+/))
    .filter(Boolean);
  try {
    const nodePath = require("path");
    if (nodePath && typeof nodePath.join === "function") {
      return nodePath.join(String(basePath || ""), ...cleanSegs);
    }
  } catch (_) {}
  const base = String(basePath || "").replace(/[\\/]+$/, "");
  return [base, ...cleanSegs].filter(Boolean).join("/");
}

// Cross-platform Python 3 resolver that avoids the Windows 11 MS Store alias stub
let _atCachedPythonCmd = null;
function resolvePythonCmd(forceRefresh = false) {
  if (IS_PUBLIC_RELEASE) return null;
  

  return null;
}

function runPythonScript(scriptPath, args = [], opts = {}) {
  if (IS_PUBLIC_RELEASE) {
    return Promise.reject(new Error("Local desktop script execution is disabled in public release builds."));
  }
  

  return Promise.reject(new Error("Local desktop script execution is disabled in public release builds."));
}

const VIEW_TYPE_ATELIER = "atelier-studio";
const VIEW_TYPE_READER = "atelier-reader";
const HOME_MD_PATH = "00-Home.md";
const SCRATCHPAD_PATH = "0-planning/Dump/Scratchpad.md";
const READING_STATE_PATH = "3-resources/Integrations/Synced/reading-state.json";
const BOOKS_CATALOG_PATH = "3-resources/Integrations/Synced/books-catalog.json";
const BOOKS_OVERRIDES_PATH = "3-resources/Integrations/Synced/books-overrides.json";
const SYNC_STATE_PATH = "3-resources/Integrations/Synced/sync-state.json";
const HOMELAB_VITALS_PATH = "3-resources/Integrations/Synced/homelab-vitals.json";
const HOMEASSISTANT_STATE_PATH = "3-resources/Integrations/Synced/homeassistant-state.json";
const AUDIOBOOKS_STATE_PATH = "3-resources/Integrations/Synced/audiobooks-state.json";

const ACCENT_PRESETS = {
  copper: { accent: "#d9844e", soft: "rgba(217, 132, 78, 0.15)" },
  gold: { accent: "#c9a25e", soft: "rgba(201, 162, 94, 0.15)" },
  sage: { accent: "#6fa68a", soft: "rgba(111, 166, 138, 0.15)" },
  mono: { accent: "#a1a1aa", soft: "rgba(161, 161, 170, 0.15)" },
  obsidian: { accent: "#a1a1aa", soft: "rgba(161, 161, 170, 0.15)" },
  crimson: { accent: "#d15b6b", soft: "rgba(209, 91, 107, 0.15)" },
  cobalt: { accent: "#6b96d6", soft: "rgba(107, 150, 214, 0.15)" },
  plum: { accent: "#b382c8", soft: "rgba(179, 130, 200, 0.15)" },
};

// Canonical Unified Priority System (Wave 24 — Bookmarks, Agenda, Tasks, Home, Modals)
const AT_PRIORITIES = Object.freeze({
  urgent: Object.freeze({
    id: "urgent",
    rank: 1,
    code: "p1",
    label: "Urgent",
    bookmarkLabel: "Must Read",
    color: "#e05a5a",
    bg: "rgba(224, 90, 90, 0.15)",
    cssVar: "var(--at-prio-urgent)",
    bgCssVar: "var(--at-prio-urgent-bg)",
    aliases: Object.freeze(["urgent", "p1", "must", "must-read", "critical"]),
  }),
  high: Object.freeze({
    id: "high",
    rank: 2,
    code: "p2",
    label: "High",
    bookmarkLabel: "High",
    color: "#e0a444",
    bg: "rgba(224, 164, 68, 0.15)",
    cssVar: "var(--at-prio-high)",
    bgCssVar: "var(--at-prio-high-bg)",
    aliases: Object.freeze(["high", "p2"]),
  }),
  normal: Object.freeze({
    id: "normal",
    rank: 3,
    code: "p3",
    label: "Normal",
    bookmarkLabel: "Medium",
    color: "#5b9bd5",
    bg: "rgba(91, 155, 213, 0.15)",
    cssVar: "var(--at-prio-normal)",
    bgCssVar: "var(--at-prio-normal-bg)",
    aliases: Object.freeze(["normal", "p3", "medium", "med"]),
  }),
  low: Object.freeze({
    id: "low",
    rank: 4,
    code: "p4",
    label: "Low",
    bookmarkLabel: "Someday",
    color: "#6da88d",
    bg: "rgba(109, 168, 141, 0.15)",
    cssVar: "var(--at-prio-low)",
    bgCssVar: "var(--at-prio-low-bg)",
    aliases: Object.freeze(["low", "p4", "someday"]),
  }),
});

const AT_PRIORITY_COLORS = Object.freeze({
  urgent: "#e05a5a",
  p1: "#e05a5a",
  must: "#e05a5a",
  high: "#e0a444",
  p2: "#e0a444",
  normal: "#5b9bd5",
  p3: "#5b9bd5",
  medium: "#5b9bd5",
  low: "#6da88d",
  p4: "#6da88d",
  someday: "#6da88d",
});

function resolveAtPriority(raw) {
  const key = String(raw || "").trim().toLowerCase();
  if (!key) return null;
  if (AT_PRIORITIES[key]) return AT_PRIORITIES[key];
  if (key === "p1" || key === "must" || key === "must-read" || key === "critical") return AT_PRIORITIES.urgent;
  if (key === "p2") return AT_PRIORITIES.high;
  if (key === "p3" || key === "medium" || key === "med") return AT_PRIORITIES.normal;
  if (key === "p4" || key === "someday") return AT_PRIORITIES.low;
  return null;
}

const DEFAULT_CHANNELS = [
  { id: "main", name: "Main Channel", basePath: "", avatar: "" },
  { id: "shorts", name: "Short Form", basePath: "", avatar: "" },
];

const DEFAULT_SETTINGS = {
  greetingName: "",
  accentPreset: "copper",
  customAccentHex: "",
  surfaceTone: "editorial", // "editorial" | "obsidian" | "slate" | "warm"
  uiRadius: "balanced", // "sharp" | "balanced" | "soft"
  uiDensity: "comfortable", // "compact" | "comfortable" | "spacious"
  bentoCardStyle: "elevated", // "elevated" | "hairline" | "flat"
  jotsLayout: "stream", // "stream" | "cards" | "journal"
  galleryLayout: "masonry", // "masonry" | "grid" | "cards" | "cinema"
  habitsStyle: "matrix", // "matrix" | "checklist" | "rings"
  profileStyle: "editorial", // "editorial" | "compact" | "focus"
  homelabStyle: "telemetry", // "telemetry" | "ledger"
  clockFormat: "auto", // "auto" | "12h" | "24h"
  clockStyle: "editorial", // "editorial" | "analog" | "minimal"
  clockSecondZone: "",
  clockSecondLabel: "",
  weatherLocation: "",
  weatherUnits: "auto", // "auto" | "C" | "F"
  weatherLat: null,
  weatherLon: null,
  weatherCache: null,
  heroImage: "",
  heroLayout: "editorial", // "editorial" | "split" | "minimal" | "focus"
  heroShowPhoto: true,
  heroShowClock: false,
  heroShowWeather: false,
  focusMinutes: 25,
  autoOpenOnStartup: false,
  defaultTab: "overview",
  tabOrder: null,
  // Modular Spaces: every built-in space can be switched off (at least one always stays on)
  showHomeTab: true,
  showAgendaTab: true,
  showProfileButton: true,
  pinnedNotes: [], // [{ path, label?, kind?: "note" | "folder" | "base" }]
  resurfaceSnoozed: {}, // { [path]: epochMs }
  defaultCalendarMode: "tasks", // "tasks" | "day" | "week" | "month" | "year"
  hideCalendarTasksPane: false,
  maxOverviewTasks: 5,
  showSmartBrief: true,
  showStudioDesk: true,
  showRhythmAndScratchpad: true,
  showHabits: true,
  nativeHabitsPath: "0-planning/Habits.md",
  showBookshelfFooter: true,
  showContentTab: true,
  showLibraryTab: true,
  mediaRootFolder: "assets",
  mediaSort: "recent",
  mediaViewMode: "grid",
  mediaIncludeCovers: false,
  mediaMeta: {},
  showGalleryTab: false,
  showBookmarksTab: false,
  showJotsTab: true,
  nativeJotsPath: "0-planning/Jots",
  jotsDefaultView: "all", // "all" | "pinned" | "media" | "tasks" | "actionable"
  jotsDefaultSort: "newest", // "newest" | "oldest" | "smart"
  jotsDefaultDensity: "cozy", // "cozy" | "compact"
  jotsPageSize: 40,
  jotsShowFlashback: true,
  jotsShowComposerChips: true,
  jotsLiveComposer: true,
  jotsSmartTagSuggestions: true,
  jotsSmartAutoTagOnPost: false,
  jotsSmartIntentCues: true,
  jotsSmartDuplicateCheck: true,
  jotsTaskPromoteMode: "ask", // "ask" | "auto" | "manual"
  jotsAutoDeleteEnabled: false,
  jotsAutoDeleteDays: 30,
  jotsAutoDeleteMode: "delete", // "delete" | "archive-file" | "archive"
  jotsAutoDeleteSchedule: "daily", // "daily" | "manual"
  jotsAutoDeleteProtectPinned: true,
  jotsAutoDeleteProtectMedia: true,
  jotsAutoDeleteProtectChecklists: false,
  jotsAutoDeleteProtectTags: ["keep", "evergreen"],
  jotsAutoDeleteOnlyTags: [],
  jotsAutoDeleteIncludeArchived: true,
  jotsAutoDeleteWarnDays: 3,
  jotsLastAutoSweepDate: "",
  galleryColumns: 4,
  galleryFavorites: [],
  galleryBoards: {},
  galleryMeta: {},
  galleryMotionAutoplay: false,
  projectOrder: [],
  showServerTab: false,
  showHomelabVitals: true,
  showPiholeView: false,
  showDockerApps: false,
  homelabConnectors: [], // [{ id, type, name, group, url, href?, enabled, pinnedToHome?, config: {} }]
  homelabConnectorCache: {}, // { [id]: { status, latencyMs, fetchedAt, lastOkAt, error, stats, alerts, rawMeta? } }
  homelabPollIntervalMin: 5,
  enableNextcloudCalendar: false,
  calendarFeeds: [], // [{ id, name, url, color, provider, enabled }]
  calendarFeedCache: {}, // { [id]: { fetchedAt, error, events } }
  calendarGuideDismissed: false,
  calendarReminderMinutes: 15,
  nativeTasksPath: "0-planning/Tasks",
  savedTaskFilters: [],
  enableStore: false,
  enableEmail: false,
  showEmailTab: false,
  emailInboxPath: "0-planning/Email-Triage.md",
  emailSaveNoteFolder: "0-planning/Dump",
  emailVipKeywords: "",
  emailTriageState: { dismissed: {}, snoozed: {}, triaged: {} },
  nativeBooksPath: "3-resources/Books",
  libraryMagicShelves: null,
  libraryCustomShelves: {},
  readingGoalYearly: 12,
  libraryOnlineMetadata: false,
  googleBooksApiKey: "",
  enableHomeAssistant: false,
  enableAudiobookshelf: false,
  homelabSshTarget: "",
  piholeUrl: "",
  syncthingUrl: "",
  storeUrl: "",
  homeAssistantUrl: "",
  audiobookshelfUrl: "",
  channels: DEFAULT_CHANNELS,
  vaultPaths: null,
  workspaceArchetype: "creator", // "creator" | "builder" | "writer" | "scholar" | "focus" | "minimal"
  workspaceStyleUndoSnapshot: null, // { capturedAt, fromArchetype, label, scope, values, missingKeys }
  contentViewMode: "cards", // "cards" | "list"
  homeSectionOrder: null, // Optional custom order array e.g. ["today","projects","content","books"]
  dismissedTips: [],
  onboardingCompleted: false,
  activeNorthStar: "",
  dailyIntention: "",
  dailyIntentionDate: "",
  readerTheme: "noir", // "noir" | "oled" | "paper" | "sepia" | "midnight"
  readerFont: "serif", // "serif" | "sans" | "readable" | "mono"
  readerFontSize: 18,
  readerLineHeight: 1.75,
  readerAlign: "left", // "left" | "justify"
  readerWidth: "classic", // "compact" | "classic" | "wide"
  readerLayout: "scroll", // "scroll" | "spread"
  readerFocusSpotlight: false,
  autoHideStatusBar: false,
  // Smart Status Bar (Wave 23)
  statusBarMode: "smart", // "smart" | "hover" | "show" | "hide" | "obsidian"
  statusBarOpacity: 0.78,
  statusBarYieldBehavior: "fade", // "fade" | "lift" | "off"
  statusBarHideInStudio: false,
  statusBarFloatStyle: false,
  // Universal Profile (Wave 23)
  profileRestMode: false,
  focusLog: {},
  // Craft Packs, Optical Covers & Homelab Secret Migration (Wave 23)
  activeCraftPack: "",
  activeLifeStage: "",
  opticalCoverStyle: "editorial", // "editorial" | "halation" | "minimal" | "clean"
  opticalAspectPreset: "auto", // "auto" | "book" | "cinema" | "square"
  homelabSecretMigrated: false,
  // Wave 24 — Smart Rollover, Progressive Discovery, Board Templates & Teleprompter
  enableSmartRollover: false,
  progressiveDiscovery: true,
  discoveredFeatures: [],
  customBoardTemplates: [],
  hiddenStarterTemplates: [],
  teleprompterVoiceFollow: false,
  teleprompterWpm: 145,
  styleAllVaultNotes: false,
  notePropertiesMode: "streamlined", // "streamlined" | "compact" | "native"
  hideSystemProperties: true,
  hideEmptyProperties: true,
  cloakMachineComments: true,
  showNoteActionBar: true,
  smartPluginCoexistence: true,
  pinnedContentPaths: [],
  pinnedBookSlugs: [],
  booksLayout: "cards", // "cards" | "grid" | "list"
  booksSort: "recent", // "recent" | "title" | "author" | "progress" | "notes"
  booksDensity: "cozy", // "compact" | "cozy" | "large"
  booksShelfStyle: "gallery", // "gallery" | "ledge"
  booksColorCue: "hover", // "hover" | "rail" | "off"
  tasksViewMode: "list", // legacy global fallback; per-view modes live in tasksViewModes
  tasksViewModes: {}, // { [taskListFilter]: "list" | "board" }
  tasksGroupModes: {}, // Per Agenda view, with tasksGroupMode as the default
  tasksGroupMode: "grouped", // "grouped" | "flat"
  tasksDensity: "cozy", // "cozy" | "compact"
  enableTaskNotifications: false,
  reminderPresentation: "zen", // "zen" | "zen-always" | "pill" | "notice"
  reminderChime: true,
  timeFormat: "12h", // "12h" | "24h"
  dateFormat: "MMM D", // "MMM D" | "ddd, MMM D" | "MM/DD/YYYY" | "DD/MM/YYYY" | "YYYY-MM-DD"
  weekStartsOn: "sunday", // "sunday" | "monday"
  enableSounds: true,
  soundProfile: "atelier", // "atelier" | "crisp" | "zen"
  soundVolume: 0.35,
  calendarFrames: null,
  projectMeta: {},
  bookmarkChannels: {},
  bookmarkCollections: {},
  bookmarkFlows: [],
  bookmarkCoverMissCache: {},
  bookmarkQuickSaveMode: "instant", // "instant" | "preview"
  bookmarkAutoFetchMetadata: false,
  bookmarkViewMode: "masonry",
  nativeBookmarksPath: "3-resources/Bookmarks",
  homeCanvasLayout: null,
  homeCanvasGap: "cozy", // "compact" | "cozy" | "airy"
  customCanvasTabs: [], // [{ id, name, icon, layout }]
  savedLayoutPresets: [], // [{ id, name, createdAt, layout }]
  studioPaneSplits: {}, // { [splitId]: numberPx }
  // --- Wave 25: Ambient Aurora Lights ---
  ambientAurora: "subtle", // "subtle" | "atmospheric" | "off"
  ambientAuroraPalette: "accent", // "accent" | "aurora"
  // --- Wave 25: Calendar Workday Hours & Adaptive Time Frames ---
  calendarStartHour: 6, // 0-23
  calendarEndHour: 22, // 1-24
  calendarHoursPreset: "standard", // "standard" | "early" | "night-owl" | "full-day" | "custom"
  calendarHoursConfigured: false,
  // --- Wave 25: Tasks Sections Reordering & Optional Section Colors ---
  taskSectionOrder: {}, // { [listId]: [sectionName, ...] }
  taskSectionColors: {}, // { ["listId::sectionName"]: hex | token }
  taskProjectViewIndex: 0, // active index for < Project > chevron pager
  // --- Wave 25: Multi-City Weather & Focus Timer Studio ---
  weatherCities: [], // [{ name, lat, lon, timezone }]
  timerSoundscape: "off", // "off" | "rain" | "brown" | "hum"
  // --- Interactive Time Studio Modal ---
  timeStudioZones: [], // [{ label, timeZone }]
  timeStudioShowSeconds: true,
  // --- Wave 25: Per-Space First-Visit Guided Setup Tours ---
  seenSpaceIntros: {}, // { [spaceId]: true }
  // --- Wave 26: Home Daily Log Style & Granular Task Color Preferences ---
  dailyLogHomeStyle: "classic", // "classic" | "editorial"
  taskColorPriority: true,
  taskColorSectionHeader: true,
  taskColorProjectCue: "hover", // "hover" | "rail" | "board" | "off"
  // --- Wave 29: Adaptive Hero Cover System & Quick Jot Preferences ---
  heroCoverPosition: "center", // "top" | "center" | "bottom" | "custom"
  heroCoverPositionY: 50, // 0-100 integer percentage for vertical focal framing
  heroCoverScrim: "adaptive", // "adaptive" | "soft" | "deep" | "clear"
  heroCoverHeight: "auto", // "auto" | "compact" | "editorial" | "cinema"
  heroCoverThemeAdapt: true,
  // --- Wave 30: Adaptive Hero Cover Rotation & Context Engine ---
  heroCoverMode: "single", // "single" | "every-visit" | "interval" | "time-of-day" | "weather"
  heroCoverPool: [], // array of vault image paths/URLs for "every-visit" & "interval"
  heroCoverPoolUseFavorites: false, // optional fallback with Gallery favorites when pool is empty
  heroCoverInterval: "daily", // "hourly" | "3h" | "6h" | "daily" | "weekly"
  heroCoverTimeSlots: { morning: "", afternoon: "", evening: "", night: "" },
  heroCoverWeatherSlots: { clear: "", cloudy: "", rain: "", storm: "", snow: "" },
  heroCoverCustomHeight: 0, // px override from draggable hero handle (0 = auto/preset)
  showTasksQuickJot: true,
  tasksQuickJotCollapsed: false,
  noteTagsPlacement: "bottom-card", // "bottom-card" | "hidden" | "inline"
  enableGlobalDictation: false,
  dictationEndpoint: "",
  dictationUseSidecar: false,
  dictationSidecarPort: 8178,
  dictationSidecarEngine: "moonshine", // "moonshine" | "parakeet" | "whisper"
  dictationModelStrength: 3, // 1 (Lightest) .. 5 (Maximum Power)
  dictationModel: "",
  dictationUseCustomModel: false,
  dictationCustomModel: "",
  dictationDeviceProfile: "",
  dictationSyncDeviceProfile: false,
  dictationRemoteHost: "",
  dictationRemoteToken: "",
  dictationAutoStartSidecar: false,
  dictationLanguage: "",
  enableVoiceCommands: false,
  customVoiceCommands: [], // [{ id, phrase, action, value }]
  customGestureBindings: {}, // { [gestureKey]: { action, value, label? } }
  teleprompterVoiceBackend: "auto", // "auto" | "sidecar" | "webspeech" | "endpoint" | "pace"
  enableMouseGestures: false,
  mouseGestureButton: "right", // "right" | "middle"
  enableDwellClick: false,
  dwellClickMs: 900,
  enableCameraGestures: false,
  cameraGestureMode: "both", // "both" | "hand" | "head"
  cameraShowPreview: false,
  cameraSmartGestures: false, // optional on-demand MediaPipe hand AI (downloaded, not bundled)
  cameraGestureStrength: 3, // 1 (weaker/strict) .. 5 (stronger/sensitive)
  otaUpdateEndpoint: "",
  otaAutoCheck: false,
  lastSeenChangelogVersion: "",
};

const ATELIER_PRIVACY_BLOG_URL = "https://shop.irakozehornet.com/blog/how-atelier-works-and-privacy";

const ATELIER_CHANGELOG = Object.freeze([{
  version:"1.0.4", title:"MITNC-1.0 license", date:"2026-12-20",
  items:["Atelier Home is released under the MIT + NO CLAUDE License (MITNC-1.0).", "Earlier releases keep their original terms."]
}, {
  version:"1.0.3", title:"Layout and theme compatibility", date:"2026-12-20",
  items:["Improved compact controls in Tasks and Jots.", "Reader and gallery layouts adapt to column support."]
}, {
  version:"1.0.2", title:"Community edition", date:"2026-12-20",
  items:["Open the dashboard from the command palette.", "Plan tasks, capture jots and read EPUBs without a Hub account."]
}]);

const normalizeTitle = (name) => {
  if (!name) return "";
  let s = name.charAt(0).toUpperCase() + name.slice(1);
  s = s.replace(/\biphone\b/gi, "iPhone").replace(/\byoutube\b/gi, "YouTube");
  return s;
};

const STAGE_RANK = { ongoing: 1, "ready-to-shoot": 2, script: 3, idea: 4, published: 5 };
