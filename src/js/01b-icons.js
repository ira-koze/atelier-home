/* ==========================================================================
   THE ATELIER — Bespoke Architectural Noir Icon System (01b-icons.js)
   16x16 viewBox · 1.45px hairline geometry · chamfered architectural drafting
   Zero innerHTML · Pure SVG namespace DOM construction via createElementNS
   ========================================================================== */

const AT_SVG_NS = "http://www.w3.org/2000/svg";

// Each icon is an array of [tag, attrs] primitives on a crisp 16x16 optical grid.
// Primitives with `accent: true` receive `.at-ico-accent` for subtle copper highlights.
const AT_ICONS = {
  // --- Navigation & Chrome ---
  settings: [
    ["circle", { cx: 8, cy: 8, r: 2.35, accent: true }],
    ["path", { d: "M6.5 2.1h3l.5 1.7a4.6 4.6 0 0 1 1.25.72l1.7-.42 1.5 2.6-1.2 1.3c.06.42.06.86 0 1.28l1.2 1.3-1.5 2.6-1.7-.42a4.6 4.6 0 0 1-1.25.72l-.5 1.7h-3l-.5-1.7a4.6 4.6 0 0 1-1.25-.72l-1.7.42-1.5-2.6 1.2-1.3a4.7 4.7 0 0 1 0-1.28l-1.2-1.3 1.5-2.6 1.7.42A4.6 4.6 0 0 1 6 3.8l.5-1.7Z" }],
  ],
  sync: [
    ["path", { d: "M13.2 6.8A5.3 5.3 0 0 0 3.7 4.9" }],
    ["path", { d: "M2.8 9.2a5.3 5.3 0 0 0 9.5 1.9" }],
    ["path", { d: "M11.1 6.8h2.4V4.4", accent: true }],
    ["path", { d: "M4.9 9.2H2.5v2.4", accent: true }],
  ],
  expand: [
    ["path", { d: "M9.6 2.5h3.9v3.9" }],
    ["path", { d: "M13.3 2.7 9.1 6.9", accent: true }],
    ["path", { d: "M6.4 13.5H2.5V9.6" }],
    ["path", { d: "M2.7 13.3 6.9 9.1", accent: true }],
  ],
  collapse: [
    ["path", { d: "M13.5 6.4H9.6V2.5" }],
    ["path", { d: "M9.8 6.2 13.5 2.5", accent: true }],
    ["path", { d: "M2.5 9.6h3.9v3.9" }],
    ["path", { d: "M6.2 9.8 2.5 13.5", accent: true }],
  ],
  close: [
    ["path", { d: "M3.8 3.8 12.2 12.2" }],
    ["path", { d: "M12.2 3.8 3.8 12.2" }],
  ],
  search: [
    ["circle", { cx: 7.2, cy: 7.2, r: 4.4 }],
    ["path", { d: "M10.5 10.5 13.6 13.6", accent: true }],
  ],
  "chevron-up": [
    ["path", { d: "M4.2 9.8 8 6l3.8 3.8" }],
  ],
  "chevron-down": [
    ["path", { d: "M4.2 6.2 8 10l3.8-3.8" }],
  ],
  "chevron-right": [
    ["path", { d: "M6.2 4.2 10 8l-3.8 3.8" }],
  ],
  "chevron-left": [
    ["path", { d: "M9.8 4.2 6 8l3.8 3.8" }],
  ],
  "arrow-left": [
    ["path", { d: "M12.8 8H3.4" }],
    ["path", { d: "M7 4.4 3.4 8 7 11.6" }],
  ],
  "arrow-right": [
    ["path", { d: "M3.2 8h9.4" }],
    ["path", { d: "M9 4.4 12.6 8 9 11.6" }],
  ],
  "arrow-up-right": [
    ["path", { d: "M5.2 4.5h6.3v6.3" }],
    ["path", { d: "M11.3 4.7 4.5 11.5" }],
  ],
  "arrow-up-left": [
    ["path", { d: "M10.8 4.5H4.5v6.3" }],
    ["path", { d: "M4.7 4.7 11.5 11.5" }],
  ],
  "arrow-down": [
    ["path", { d: "M8 2.8v7.6" }],
    ["path", { d: "M5 7.6 8 10.6l3-3" }],
    ["path", { d: "M3.2 13.2h9.6", accent: true }],
  ],
  plus: [
    ["path", { d: "M8 3.3v9.4" }],
    ["path", { d: "M3.3 8h9.4" }],
  ],
  more: [
    ["circle", { cx: 3.6, cy: 8, r: 1.05, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 8, cy: 8, r: 1.05, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 12.4, cy: 8, r: 1.05, fill: "currentColor", stroke: "none" }],
  ],

  // --- Layouts, Density & Controls ---
  "layout-cards": [
    ["rect", { x: 2.1, y: 3, width: 11.8, height: 10, rx: 1.8 }],
    ["path", { d: "M6.1 3v10", accent: true }],
    ["path", { d: "M8.3 6.3h3.4" }],
    ["path", { d: "M8.3 9.4h2.5" }],
  ],
  "layout-grid": [
    ["rect", { x: 2.3, y: 2.3, width: 4.7, height: 4.7, rx: 1.1 }],
    ["rect", { x: 9, y: 2.3, width: 4.7, height: 4.7, rx: 1.1, accent: true }],
    ["rect", { x: 2.3, y: 9, width: 4.7, height: 4.7, rx: 1.1 }],
    ["rect", { x: 9, y: 9, width: 4.7, height: 4.7, rx: 1.1 }],
  ],
  "layout-list": [
    ["path", { d: "M5.8 4.2h7.6" }],
    ["path", { d: "M5.8 8h7.6" }],
    ["path", { d: "M5.8 11.8h7.6" }],
    ["circle", { cx: 3.1, cy: 4.2, r: 0.9, fill: "currentColor", stroke: "none", accent: true }],
    ["circle", { cx: 3.1, cy: 8, r: 0.9, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 3.1, cy: 11.8, r: 0.9, fill: "currentColor", stroke: "none" }],
  ],
  "format-filter": [
    ["path", { d: "M8 2.1 13.7 8 8 13.9 2.3 8 8 2.1Z" }],
    ["path", { d: "M8 5.2 10.7 8 8 10.8 5.3 8 8 5.2Z", accent: true }],
  ],
  sort: [
    ["path", { d: "M2.8 4.5h6.4" }],
    ["path", { d: "M2.8 8h4.6" }],
    ["path", { d: "M2.8 11.5h3" }],
    ["path", { d: "M11.6 3.8v8.4", accent: true }],
    ["path", { d: "M9.6 10.2 11.6 12.2l2-2", accent: true }],
  ],
  "density-cozy": [
    ["rect", { x: 2.4, y: 3, width: 11.2, height: 4.1, rx: 1.1 }],
    ["rect", { x: 2.4, y: 9, width: 11.2, height: 4.1, rx: 1.1 }],
  ],
  "density-compact": [
    ["path", { d: "M2.6 4h10.8" }],
    ["path", { d: "M2.6 6.7h10.8" }],
    ["path", { d: "M2.6 9.4h10.8" }],
    ["path", { d: "M2.6 12.1h10.8" }],
  ],
  group: [
    ["path", { d: "M2.6 3.7h4.6", accent: true }],
    ["path", { d: "M4.4 6.8h8.8" }],
    ["path", { d: "M2.6 10.1h4.6", accent: true }],
    ["path", { d: "M4.4 13h8.8" }],
  ],
  "select-check": [
    ["rect", { x: 2.5, y: 2.5, width: 11, height: 11, rx: 2.2 }],
    ["path", { d: "M5.3 8.2 7.2 10.1 10.9 6.1", accent: true }],
  ],
  triage: [
    ["path", { d: "M2.6 3.3h10.8l-4 4.8v4.2l-2.8 1.2V8.1l-4-4.8Z" }],
  ],
  sliders: [
    ["path", { d: "M2.6 4.8h10.8" }],
    ["path", { d: "M2.6 11.2h10.8" }],
    ["circle", { cx: 6, cy: 4.8, r: 1.5, fill: "var(--at-surface, #131317)", accent: true }],
    ["circle", { cx: 10.4, cy: 11.2, r: 1.5, fill: "var(--at-surface, #131317)", accent: true }],
  ],

  // --- Objects, Actions & Domain ---
  star: [
    ["path", { d: "M8 2.2 9.75 5.85 13.75 6.4 10.85 9.2 11.55 13.15 8 11.25 4.45 13.15 5.15 9.2 2.25 6.4 6.25 5.85 8 2.2Z" }],
  ],
  "star-filled": [
    ["path", { d: "M8 2.2 9.75 5.85 13.75 6.4 10.85 9.2 11.55 13.15 8 11.25 4.45 13.15 5.15 9.2 2.25 6.4 6.25 5.85 8 2.2Z", fill: "currentColor" }],
  ],
  pin: [
    ["path", { d: "M9.8 2.6 13.4 6.2 11.8 7.8l-.8-.2-2.6 2.6.2 1.4-1.2 1.2L5 10.4 2.6 13.4 5.6 11 3.2 8.6l1.2-1.2 1.4.2L8.4 5l-.2-.8 1.6-1.6Z" }],
  ],
  edit: [
    ["path", { d: "M10.8 2.7 13.3 5.2 6.2 12.3 3 13l.7-3.2 7.1-7.1Z" }],
    ["path", { d: "M9.4 4.1 11.9 6.6", accent: true }],
  ],
  play: [
    ["path", { d: "M4.8 3.2 12.6 8 4.8 12.8V3.2Z" }],
  ],
  pause: [
    ["path", { d: "M5.3 3.3v9.4" }],
    ["path", { d: "M10.7 3.3v9.4", accent: true }],
  ],
  stop: [
    ["rect", { x: 3.8, y: 3.8, width: 8.4, height: 8.4, rx: 1.5 }],
  ],
  menu: [
    ["path", { d: "M2.6 4.2h10.8" }],
    ["path", { d: "M2.6 8h10.8", accent: true }],
    ["path", { d: "M2.6 11.8h10.8" }],
  ],
  "arrow-up": [
    ["path", { d: "M8 13.2V5.6" }],
    ["path", { d: "M5 8.4 8 5.4l3 3" }],
    ["path", { d: "M3.2 2.8h9.6", accent: true }],
  ],
  volume: [
    ["path", { d: "M2.6 6.2h2.6l3.2-2.7v9l-3.2-2.7H2.6V6.2Z" }],
    ["path", { d: "M10.8 5.8a3.1 3.1 0 0 1 0 4.4", accent: true }],
    ["path", { d: "M12.6 4.1a5.4 5.4 0 0 1 0 7.8", accent: true }],
  ],
  keyboard: [
    ["rect", { x: 1.8, y: 3.8, width: 12.4, height: 8.4, rx: 1.6 }],
    ["path", { d: "M4.4 6.6h1M7.5 6.6h1M10.6 6.6h1M5.2 9.4h5.6", accent: true }],
  ],
  lightbulb: [
    ["path", { d: "M5.8 10.6c-.9-.7-1.6-1.9-1.6-3.2a3.8 3.8 0 1 1 7.6 0c0 1.3-.7 2.5-1.6 3.2-.4.3-.6.8-.6 1.3H6.4c0-.5-.2-1-.6-1.3Z" }],
    ["path", { d: "M6.4 13.7h3.2", accent: true }],
  ],
  check: [
    ["path", { d: "M3.2 8.4 6.5 11.6 12.9 4.7" }],
  ],
  hygiene: [
    ["path", { d: "M13.2 8.2a5.2 5.2 0 1 1-1.75-4.1" }],
    ["path", { d: "M6.1 8.1 7.7 9.7 13.1 4.2", accent: true }],
  ],
  restore: [
    ["path", { d: "M3.4 7.8A4.8 4.8 0 1 0 5 4.2" }],
    ["path", { d: "M3.1 4.4v3.1h3.1", accent: true }],
  ],
  repeat: [
    ["path", { d: "M11.6 3.1 13.4 4.9 11.6 6.7" }],
    ["path", { d: "M3 7.7V6.4a1.5 1.5 0 0 1 1.5-1.5h8.7" }],
    ["path", { d: "M4.4 12.9 2.6 11.1 4.4 9.3" }],
    ["path", { d: "M13 8.3v1.3a1.5 1.5 0 0 1-1.5 1.5H2.8" }],
  ],
  trash: [
    ["path", { d: "M3 4.5h10" }],
    ["path", { d: "M6.1 4.5V3.1a.8.8 0 0 1 .8-.8h2.2a.8.8 0 0 1 .8.8v1.4" }],
    ["path", { d: "M4.4 4.5l.6 8.3a1.1 1.1 0 0 0 1.1 1h3.8a1.1 1.1 0 0 0 1.1-1l.6-8.3" }],
  ],
  spark: [
    ["path", { d: "M8 2.1c.4 3.3 2.6 5.5 5.9 5.9-3.3.4-5.5 2.6-5.9 5.9-.4-3.3-2.6-5.5-5.9-5.9 3.3-.4 5.5-2.6 5.9-5.9Z", accent: true }],
  ],
  diamond: [
    ["path", { d: "M8 2.4 13.6 8 8 13.6 2.4 8 8 2.4Z" }],
  ],
  "card-export": [
    ["rect", { x: 2.3, y: 2.8, width: 11.4, height: 10.4, rx: 1.8 }],
    ["path", { d: "M5 6.3h6", accent: true }],
    ["path", { d: "M5 9.5h4" }],
  ],
  audio: [
    ["path", { d: "M3.2 6.8v2.4" }],
    ["path", { d: "M6.4 4.2v7.6", accent: true }],
    ["path", { d: "M9.6 5.5v5" }],
    ["path", { d: "M12.8 6.8v2.4" }],
  ],
  copy: [
    ["rect", { x: 5.4, y: 5.4, width: 7.9, height: 7.9, rx: 1.4 }],
    ["path", { d: "M10.6 5.4V3.9a1.2 1.2 0 0 0-1.2-1.2H3.9a1.2 1.2 0 0 0-1.2 1.2v5.5a1.2 1.2 0 0 0 1.2 1.2h1.5" }],
  ],
  "zoom-in": [
    ["circle", { cx: 7.2, cy: 7.2, r: 4.4 }],
    ["path", { d: "M10.5 10.5 13.6 13.6" }],
    ["path", { d: "M7.2 5.4v3.6M5.4 7.2h3.6", accent: true }],
  ],
  "zoom-out": [
    ["circle", { cx: 7.2, cy: 7.2, r: 4.4 }],
    ["path", { d: "M10.5 10.5 13.6 13.6" }],
    ["path", { d: "M5.4 7.2h3.6", accent: true }],
  ],
  image: [
    ["rect", { x: 2.2, y: 2.8, width: 11.6, height: 10.4, rx: 1.8 }],
    ["circle", { cx: 5.7, cy: 6.1, r: 1.1, accent: true }],
    ["path", { d: "M2.8 11.4 6.2 8.4l2.3 2 2.1-1.9 2.7 2.5" }],
  ],
  bookmark: [
    ["path", { d: "M4.2 2.5h7.6a.9.9 0 0 1 .9.9v10.2L8 10.8 3.3 13.6V3.4a.9.9 0 0 1 .9-.9Z" }],
  ],
  "bookmark-filled": [
    ["path", { d: "M4.2 2.5h7.6a.9.9 0 0 1 .9.9v10.2L8 10.8 3.3 13.6V3.4a.9.9 0 0 1 .9-.9Z", fill: "currentColor" }],
  ],
  book: [
    ["path", { d: "M2.5 3.6h4.1A1.6 1.6 0 0 1 8 5.2v8.1a1.3 1.3 0 0 0-1.3-1H2.5V3.6Z" }],
    ["path", { d: "M13.5 3.6H9.4A1.6 1.6 0 0 0 8 5.2v8.1a1.3 1.3 0 0 1 1.3-1h4.2V3.6Z" }],
  ],
  script: [
    ["path", { d: "M4 2.4h5.6L12.6 5.4v8.2H4V2.4Z" }],
    ["path", { d: "M9.4 2.4v3h3.2", accent: true }],
    ["path", { d: "M6.1 8.1h4.3M6.1 10.6h3" }],
  ],
  canvas: [
    ["rect", { x: 2.2, y: 2.8, width: 5, height: 4.2, rx: 1 }],
    ["rect", { x: 8.8, y: 9, width: 5, height: 4.2, rx: 1 }],
    ["path", { d: "M7.2 4.9h2.2a1.4 1.4 0 0 1 1.4 1.4V9", accent: true }],
  ],
  calendar: [
    ["rect", { x: 2.3, y: 3.4, width: 11.4, height: 10.2, rx: 1.8 }],
    ["path", { d: "M5.3 2.1v2.4M10.7 2.1v2.4M2.5 6.7h11" }],
    ["circle", { cx: 8, cy: 10.2, r: 1.05, fill: "currentColor", stroke: "none", accent: true }],
  ],
  "calendar-next": [
    ["path", { d: "M13.2 7.2V5.2a1.8 1.8 0 0 0-1.8-1.8H3.8A1.8 1.8 0 0 0 2 5.2v6.4a1.8 1.8 0 0 0 1.8 1.8h3.2" }],
    ["path", { d: "M5 2.1v2.4M10.2 2.1v2.4M2.1 6.6h11" }],
    ["path", { d: "M8.8 11.4h5", accent: true }],
    ["path", { d: "M11.8 9.3 14 11.4l-2.2 2.1", accent: true }],
  ],
  target: [
    ["circle", { cx: 8, cy: 8, r: 5.5 }],
    ["circle", { cx: 8, cy: 8, r: 2.6 }],
    ["circle", { cx: 8, cy: 8, r: 0.9, fill: "currentColor", stroke: "none", accent: true }],
  ],
  compass: [
    ["circle", { cx: 8, cy: 8, r: 5.6 }],
    ["path", { d: "M10.4 5.6 9 9l-3.4 1.4L7 7l3.4-1.4Z", accent: true }],
  ],
  folder: [
    ["path", { d: "M2.3 4.2a1.2 1.2 0 0 1 1.2-1.2h2.9l1.3 1.5h4.8a1.2 1.2 0 0 1 1.2 1.2v6.1a1.2 1.2 0 0 1-1.2 1.2H3.5a1.2 1.2 0 0 1-1.2-1.2V4.2Z" }],
  ],
  clock: [
    ["circle", { cx: 8, cy: 8, r: 5.5 }],
    ["path", { d: "M8 4.8V8l2.3 1.4", accent: true }],
  ],
  timer: [
    ["path", { d: "M8 5.6c1.2-.75 2.85-.65 3.95.25 1.2 1 1.55 2.65 1.35 4.15-.3 2.35-2.05 4-5.3 4s-5-1.65-5.3-4c-.2-1.5.15-3.15 1.35-4.15 1.1-.9 2.75-1 3.95-.25Z" }],
    ["path", { d: "M8 4.2V2", accent: true }],
    ["path", { d: "M5.5 3.2 8 4.3l2.5-1.1", accent: true }],
    ["path", { d: "M8 9.8 9.75 8.05", accent: true, cls: "at-timer-hand" }],
    ["circle", { cx: 8, cy: 9.8, r: 0.78, fill: "currentColor", stroke: "none", accent: true }],
  ],
  warning: [
    ["path", { d: "M8 2.4 13.8 12.9a.7.7 0 0 1-.62 1.05H2.82a.7.7 0 0 1-.62-1.05L8 2.4Z" }],
    ["path", { d: "M8 6.4v3.2", accent: true }],
    ["circle", { cx: 8, cy: 11.7, r: 0.75, fill: "currentColor", stroke: "none", accent: true }],
  ],
  upgrade: [
    ["path", { d: "M8 12.8V3.6", accent: true }],
    ["path", { d: "M4.5 7 8 3.5 11.5 7", accent: true }],
    ["path", { d: "M3.2 13.2h9.6" }],
  ],
  layers: [
    ["path", { d: "M8 2.6 13.6 5.7 8 8.8 2.4 5.7 8 2.6Z" }],
    ["path", { d: "M2.4 8.7 8 11.8l5.6-3.1" }],
    ["path", { d: "M2.4 11.3 8 14.1l5.6-2.8", accent: true }],
  ],
  archive: [
    ["rect", { x: 2.2, y: 2.8, width: 11.6, height: 3, rx: 0.9 }],
    ["path", { d: "M3.3 5.8v6.5a1.2 1.2 0 0 0 1.2 1.2h7a1.2 1.2 0 0 0 1.2-1.2V5.8" }],
    ["path", { d: "M6.5 8.8h3", accent: true }],
  ],

  // --- Gallery Morph, Bookmarks & Homelab Services ---
  "gallery-all": [
    ["rect", { x: 2.2, y: 2.4, width: 5.0, height: 11.2, rx: 1.25 }],
    ["rect", { x: 8.8, y: 2.4, width: 5.0, height: 5.0, rx: 1.25, accent: true }],
    ["rect", { x: 8.8, y: 9.0, width: 5.0, height: 4.6, rx: 1.25 }],
  ],
  "gallery-motion": [
    ["rect", { x: 2.0, y: 2.5, width: 12.0, height: 11.0, rx: 2.0 }],
    ["path", { d: "M2.2 5.7h11.6" }],
    ["path", { d: "M5.8 2.6 4.8 5.6M10.4 2.6 9.4 5.6" }],
    ["path", { d: "M6.8 7.75 10.45 9.65 6.8 11.55Z", accent: true }],
  ],
  "gallery-stills": [
    ["rect", { x: 2.6, y: 2.2, width: 10.8, height: 11.6, rx: 1.8 }],
    ["circle", { cx: 6.1, cy: 5.7, r: 1.05, accent: true }],
    ["path", { d: "M3.1 11.4 6.2 8.5l2.0 1.7 1.9-1.6 2.8 2.5" }],
  ],
  "gallery-captures": [
    ["path", { d: "M2.3 5.4V3.5a1.2 1.2 0 0 1 1.2-1.2h1.9" }],
    ["path", { d: "M10.6 2.3h1.9a1.2 1.2 0 0 1 1.2 1.2v1.9" }],
    ["path", { d: "M13.7 10.6v1.9a1.2 1.2 0 0 1-1.2 1.2h-1.9" }],
    ["path", { d: "M5.4 13.7H3.5a1.2 1.2 0 0 1-1.2-1.2v-1.9" }],
    ["rect", { x: 5.5, y: 5.5, width: 5.0, height: 5.0, rx: 1.25, accent: true }],
  ],
  "gallery-quotes": [
    ["path", { d: "M2.5 8.5c0-2.65 1.3-4.35 3.6-4.95" }],
    ["path", { d: "M2.5 8.5h2.9a1.35 1.35 0 0 1 1.35 1.35v1.3a1.35 1.35 0 0 1-1.35 1.35H3.85A1.35 1.35 0 0 1 2.5 11.15V8.5Z" }],
    ["path", { d: "M9.25 8.5c0-2.65 1.3-4.35 3.6-4.95", accent: true }],
    ["path", { d: "M9.25 8.5h2.9a1.35 1.35 0 0 1 1.35 1.35v1.3a1.35 1.35 0 0 1-1.35 1.35H10.6a1.35 1.35 0 0 1-1.35-1.35V8.5Z", accent: true }],
  ],
  quote: [
    ["path", { d: "M2.5 8.5c0-2.65 1.3-4.35 3.6-4.95" }],
    ["path", { d: "M2.5 8.5h2.9a1.35 1.35 0 0 1 1.35 1.35v1.3a1.35 1.35 0 0 1-1.35 1.35H3.85A1.35 1.35 0 0 1 2.5 11.15V8.5Z" }],
    ["path", { d: "M9.25 8.5c0-2.65 1.3-4.35 3.6-4.95", accent: true }],
    ["path", { d: "M9.25 8.5h2.9a1.35 1.35 0 0 1 1.35 1.35v1.3a1.35 1.35 0 0 1-1.35 1.35H10.6a1.35 1.35 0 0 1-1.35-1.35V8.5Z", accent: true }],
  ],
  "gallery-banners": [
    ["rect", { x: 1.5, y: 4.3, width: 13.0, height: 7.4, rx: 1.7 }],
    ["path", { d: "M2.1 9.6c2.0-1.65 3.8-1.65 5.65-.2 1.85 1.4 3.6 1.25 6.15-1.15", accent: true }],
    ["circle", { cx: 11.1, cy: 6.45, r: 0.85, fill: "currentColor", stroke: "none", accent: true }],
  ],
  "gallery-audio": [
    ["path", { d: "M2.4 6.8v2.4" }],
    ["path", { d: "M5.2 4.8v6.4" }],
    ["path", { d: "M8 2.8v10.4", accent: true }],
    ["path", { d: "M10.8 4.8v6.4" }],
    ["path", { d: "M13.6 6.8v2.4" }],
  ],
  "cols-3": [
    ["path", { d: "M3.8 2.9v10.2" }],
    ["path", { d: "M8 2.9v10.2", accent: true }],
    ["path", { d: "M12.2 2.9v10.2" }],
  ],
  "cols-4": [
    ["path", { d: "M3.1 2.9v10.2" }],
    ["path", { d: "M6.4 2.9v10.2", accent: true }],
    ["path", { d: "M9.6 2.9v10.2" }],
    ["path", { d: "M12.9 2.9v10.2" }],
  ],
  "cols-5": [
    ["path", { d: "M2.6 2.9v10.2" }],
    ["path", { d: "M5.3 2.9v10.2" }],
    ["path", { d: "M8 2.9v10.2", accent: true }],
    ["path", { d: "M10.7 2.9v10.2" }],
    ["path", { d: "M13.4 2.9v10.2" }],
  ],
  "spacing-cozy": [
    ["rect", { x: 2.2, y: 2.2, width: 4.4, height: 4.4, rx: 1 }],
    ["rect", { x: 9.4, y: 2.2, width: 4.4, height: 4.4, rx: 1, accent: true }],
    ["rect", { x: 2.2, y: 9.4, width: 4.4, height: 4.4, rx: 1 }],
    ["rect", { x: 9.4, y: 9.4, width: 4.4, height: 4.4, rx: 1 }],
  ],
  "spacing-edge": [
    ["rect", { x: 2.1, y: 2.1, width: 11.8, height: 11.8, rx: 1.5 }],
    ["path", { d: "M8 2.1v11.8", accent: true }],
    ["path", { d: "M2.1 8h11.8", accent: true }],
  ],
  eye: [
    ["path", { d: "M1.9 8s2.3-4.1 6.1-4.1S14.1 8 14.1 8s-2.3 4.1-6.1 4.1S1.9 8 1.9 8Z" }],
    ["circle", { cx: 8, cy: 8, r: 1.85, accent: true }],
  ],
  flag: [
    ["path", { d: "M3.7 13.6V2.6" }],
    ["path", { d: "M3.7 3.1h8.6l-1.9 2.9 1.9 2.9H3.7", accent: true }],
  ],
  tag: [
    ["path", { d: "M2.5 8.1V3.2a.7.7 0 0 1 .7-.7h4.9l5.4 5.4a1 1 0 0 1 0 1.4l-4.2 4.2a1 1 0 0 1-1.4 0L2.5 8.1Z" }],
    ["circle", { cx: 5.6, cy: 5.6, r: 0.9, fill: "currentColor", stroke: "none", accent: true }],
  ],
  globe: [
    ["circle", { cx: 8, cy: 8, r: 5.6 }],
    ["path", { d: "M8 2.4c1.6 1.5 2.5 3.5 2.5 5.6S9.6 12.1 8 13.6c-1.6-1.5-2.5-3.5-2.5-5.6S6.4 3.9 8 2.4Z", accent: true }],
    ["path", { d: "M2.6 8h10.8" }],
  ],
  server: [
    ["rect", { x: 2.3, y: 2.6, width: 11.4, height: 4.4, rx: 1.1 }],
    ["rect", { x: 2.3, y: 9, width: 11.4, height: 4.4, rx: 1.1 }],
    ["circle", { cx: 4.8, cy: 4.8, r: 0.8, fill: "currentColor", stroke: "none", accent: true }],
    ["circle", { cx: 4.8, cy: 11.2, r: 0.8, fill: "currentColor", stroke: "none", accent: true }],
    ["path", { d: "M8.1 4.8h3.4M8.1 11.2h3.4" }],
  ],
  activity: [
    ["path", { d: "M2 8.2h2.5l1.7-4.4 2.8 8.4 1.9-4H14", accent: true }],
  ],
  rss: [
    ["circle", { cx: 3.7, cy: 12.3, r: 1.05, fill: "currentColor", stroke: "none", accent: true }],
    ["path", { d: "M2.8 7.6a5.6 5.6 0 0 1 5.6 5.6" }],
    ["path", { d: "M2.8 3.2a10 10 0 0 1 10 10" }],
  ],
  shield: [
    ["path", { d: "M8 2.2 13 4.1v3.7c0 3.1-2.1 5.2-5 6.1-2.9-.9-5-3-5-6.1V4.1L8 2.2Z" }],
    ["path", { d: "M5.8 8.1 7.3 9.6 10.4 6.4", accent: true }],
  ],
  cpu: [
    ["rect", { x: 4.4, y: 4.4, width: 7.2, height: 7.2, rx: 1.2 }],
    ["rect", { x: 6.6, y: 6.6, width: 2.8, height: 2.8, rx: 0.5, accent: true }],
    ["path", { d: "M6.5 2.2v2.2M9.5 2.2v2.2M6.5 11.6v2.2M9.5 11.6v2.2M2.2 6.5h2.2M2.2 9.5h2.2M11.6 6.5h2.2M11.6 9.5h2.2" }],
  ],
  headphones: [
    ["path", { d: "M2.8 9.2V8a5.2 5.2 0 0 1 10.4 0v1.2" }],
    ["rect", { x: 2.2, y: 9, width: 2.5, height: 4, rx: 1, accent: true }],
    ["rect", { x: 11.3, y: 9, width: 2.5, height: 4, rx: 1, accent: true }],
  ],
  wallet: [
    ["rect", { x: 2.2, y: 3.6, width: 11.6, height: 9, rx: 1.6 }],
    ["path", { d: "M10.4 8.1h3.4" }],
    ["circle", { cx: 10.8, cy: 8.1, r: 0.85, fill: "currentColor", stroke: "none", accent: true }],
  ],
  home: [
    ["path", { d: "M2.5 7.6 8 2.8l5.5 4.8" }],
    ["path", { d: "M4 6.5v6.6h8V6.5" }],
    ["path", { d: "M6.8 13.1V9.5h2.4v3.6", accent: true }],
  ],
  music: [
    ["path", { d: "M6.2 11.8V4.2l6.8-1.3v7.6" }],
    ["circle", { cx: 4.6, cy: 12.1, r: 1.55, accent: true }],
    ["circle", { cx: 11.4, cy: 10.8, r: 1.55, accent: true }],
  ],
  bell: [
    ["path", { d: "M12.2 10.4H3.8c.7-.8 1.2-1.9 1.2-3.3a3 3 0 1 1 6 0c0 1.4.5 2.5 1.2 3.3z" }],
    ["path", { d: "M6.7 12.4a1.4 1.4 0 0 0 2.6 0", accent: true }],
  ],
  paperclip: [
    ["path", { d: "M11.6 6.4 7.1 10.9a1.8 1.8 0 0 1-2.55-2.55l5.1-5.1a3 3 0 0 1 4.25 4.25l-5.3 5.3a4.2 4.2 0 0 1-5.95-5.95l4.4-4.4" }],
  ],
  moon: [
    ["path", { d: "M12.6 10.1A5.2 5.2 0 0 1 5.9 3.4a5.4 5.4 0 1 0 6.7 6.7z", accent: true }],
  ],
  note: [
    ["rect", { x: 2.8, y: 2.2, width: 10.4, height: 11.6, rx: 1.6 }],
    ["path", { d: "M5.4 6h5.2M5.4 8.6h5.2M5.4 11.2h3.2", accent: true }],
  ],
  task: [
    ["path", { d: "M13.2 8.2a5.2 5.2 0 1 1-3.1-4.75" }],
    ["path", { d: "M5.7 8.1 7.5 9.9 13.3 4.1", accent: true }],
  ],
  memo: [
    ["path", { d: "M3 3.2h10a1.2 1.2 0 0 1 1.2 1.2v6.1L10.7 13.8H3A1.2 1.2 0 0 1 1.8 12.6V4.4A1.2 1.2 0 0 1 3 3.2Z" }],
    ["path", { d: "M10.5 13.8v-3.2h3.5", accent: true }],
    ["path", { d: "M4.8 6.6h6.2M4.8 9.2h3.8" }],
  ],
  "calendar-off": [
    ["rect", { x: 2.2, y: 3.6, width: 11.6, height: 10.2, rx: 1.8 }],
    ["path", { d: "M5.2 2.1v2.6M10.8 2.1v2.6M2.2 6.8h11.6" }],
    ["path", { d: "M6.1 9.2 9.9 12.4M9.9 9.2 6.1 12.4", accent: true }],
  ],
  palette: [
    ["path", { d: "M8 2.2a5.8 5.8 0 1 0 0 11.6c.9 0 1.4-.5 1.4-1.2 0-.4-.15-.7-.15-1 0-.6.45-1 1.1-1h1.25A2.2 2.2 0 0 0 13.8 8.4 5.8 5.8 0 0 0 8 2.2Z" }],
    ["circle", { cx: 5.5, cy: 6.5, r: 0.75, fill: "currentColor", stroke: "none", accent: true }],
    ["circle", { cx: 8, cy: 5.2, r: 0.75, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 10.4, cy: 6.7, r: 0.75, fill: "currentColor", stroke: "none" }],
  ],

  // --- Bento Canvas Studio & Split Controls ---
  grip: [
    ["circle", { cx: 5.6, cy: 3.8, r: 0.95, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 10.4, cy: 3.8, r: 0.95, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 5.6, cy: 8, r: 0.95, fill: "currentColor", stroke: "none", accent: true }],
    ["circle", { cx: 10.4, cy: 8, r: 0.95, fill: "currentColor", stroke: "none", accent: true }],
    ["circle", { cx: 5.6, cy: 12.2, r: 0.95, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 10.4, cy: 12.2, r: 0.95, fill: "currentColor", stroke: "none" }],
  ],
  columns: [
    ["rect", { x: 2.2, y: 2.6, width: 11.6, height: 10.8, rx: 1.6 }],
    ["path", { d: "M8 2.6v10.8", accent: true }],
  ],
  duplicate: [
    ["rect", { x: 5.4, y: 5.4, width: 8.1, height: 8.1, rx: 1.4 }],
    ["path", { d: "M10.6 5.4V3.9a1.3 1.3 0 0 0-1.3-1.3H3.9a1.3 1.3 0 0 0-1.3 1.3v5.4a1.3 1.3 0 0 0 1.3 1.3h1.5" }],
    ["path", { d: "M9.45 7.9v3.1M7.9 9.45h3.1", accent: true }],
  ],
  undo: [
    ["path", { d: "M5.4 3.4 2.6 6.2 5.4 9", accent: true }],
    ["path", { d: "M2.9 6.2h6.6a3.4 3.4 0 1 1 0 6.8H6.2" }],
  ],
  redo: [
    ["path", { d: "M10.6 3.4 13.4 6.2 10.6 9", accent: true }],
    ["path", { d: "M13.1 6.2H6.5a3.4 3.4 0 1 0 0 6.8h3.3" }],
  ],
  download: [
    ["path", { d: "M8 2.6v7.4", accent: true }],
    ["path", { d: "M5.2 7.3 8 10.1l2.8-2.8", accent: true }],
    ["path", { d: "M2.6 10.8v1.5a1.2 1.2 0 0 0 1.2 1.2h8.4a1.2 1.2 0 0 0 1.2-1.2v-1.5" }],
  ],
  upload: [
    ["path", { d: "M8 10V2.6", accent: true }],
    ["path", { d: "M5.2 5.3 8 2.5l2.8 2.8", accent: true }],
    ["path", { d: "M2.6 10.8v1.5a1.2 1.2 0 0 0 1.2 1.2h8.4a1.2 1.2 0 0 0 1.2-1.2v-1.5" }],
  ],
  "layout-bento": [
    ["rect", { x: 2.1, y: 2.3, width: 5.5, height: 11.4, rx: 1.3 }],
    ["rect", { x: 9.2, y: 2.3, width: 4.7, height: 5.4, rx: 1.3, accent: true }],
    ["rect", { x: 9.2, y: 9.3, width: 4.7, height: 4.4, rx: 1.3 }],
  ],
  maximize: [
    ["path", { d: "M2.6 6V3.6a1 1 0 0 1 1-1H6" }],
    ["path", { d: "M10 2.6h2.4a1 1 0 0 1 1 1V6", accent: true }],
    ["path", { d: "M13.4 10v2.4a1 1 0 0 1-1 1H10" }],
    ["path", { d: "M6 13.4H3.6a1 1 0 0 1-1-1V10", accent: true }],
  ],
  "resize-corner": [
    ["path", { d: "M13.2 5.4 5.4 13.2" }],
    ["path", { d: "M13.2 9.4 9.4 13.2", accent: true }],
  ],
  minus: [
    ["path", { d: "M3.3 8h9.4" }],
  ],
  wand: [
    ["path", { d: "M2.6 13.4 10.6 5.4" }],
    ["path", { d: "M8.4 5.6l2 2" }],
    ["path", { d: "M12.6 2v2.4M11.4 3.2h2.4", accent: true }],
    ["path", { d: "M4.8 3.5v1.8M3.9 4.4h1.8", accent: true }],
    ["path", { d: "M12.8 8.7v1.8M11.9 9.6h1.8", accent: true }],
  ],
  "panel-left": [
    ["rect", { x: 2.1, y: 2.6, width: 11.8, height: 10.8, rx: 1.7 }],
    ["path", { d: "M6.3 2.6v10.8", accent: true }],
    ["path", { d: "M3.7 5.6h1M3.7 8h1M3.7 10.4h1" }],
  ],
  "type-live": [
    ["path", { d: "M2.6 4.4h7.4" }],
    ["path", { d: "M2.6 8h5.8" }],
    ["path", { d: "M2.6 11.6h8.2" }],
    ["path", { d: "M12.6 3.1v9.8", accent: true }],
    ["path", { d: "M11.3 3.1h2.6M11.3 12.9h2.6", accent: true }],
  ],
  "code-md": [
    ["path", { d: "M5.4 4.6 2.2 8l3.2 3.4" }],
    ["path", { d: "M10.6 4.6 13.8 8l-3.2 3.4" }],
    ["path", { d: "M9.1 3.4 6.9 12.6", accent: true }],
  ],
  "schedule-plan": [
    ["path", { d: "M2.8 3v10" }],
    ["rect", { x: 5, y: 3.1, width: 6.4, height: 2.5, rx: 0.9 }],
    ["rect", { x: 6.6, y: 6.8, width: 7.1, height: 2.5, rx: 0.9, accent: true }],
    ["rect", { x: 5, y: 10.5, width: 5.2, height: 2.5, rx: 0.9 }],
  ],
  "calendar-plus": [
    ["path", { d: "M13.2 7.2V5.2a1.8 1.8 0 0 0-1.8-1.8H3.8A1.8 1.8 0 0 0 2 5.2v6.4a1.8 1.8 0 0 0 1.8 1.8h3.4" }],
    ["path", { d: "M5 2.1v2.4M10.2 2.1v2.4M2.1 6.6h11" }],
    ["path", { d: "M11.4 9.1v4.4M9.2 11.3h4.4", accent: true }],
  ],
  "link-2": [
    ["path", { d: "M6.5 5.2H4.8a2.8 2.8 0 1 0 0 5.6h1.7" }],
    ["path", { d: "M9.5 5.2h1.7a2.8 2.8 0 1 1 0 5.6H9.5" }],
    ["path", { d: "M5.8 8h4.4", accent: true }],
  ],
  "sun-horizon": [
    ["path", { d: "M2.2 11.4h11.6" }],
    ["path", { d: "M4.5 11.4a3.5 3.5 0 0 1 7 0", accent: true }],
    ["path", { d: "M8 3.2v2.1M4.1 5.3l1.4 1.4M11.9 5.3l-1.4 1.4", accent: true }],
    ["path", { d: "M4.8 13.7h6.4" }],
  ],
  history: [
    ["path", { d: "M2.8 8a5.2 5.2 0 1 0 1.4-3.6" }],
    ["path", { d: "M2.7 2.8v2.8h2.8", accent: true }],
    ["path", { d: "M8 5.2V8l2.1 1.3", accent: true }],
  ],
  flame: [
    ["path", { d: "M8.3 2.1c.2 2.3-1.4 3.4-2.4 4.6a4.4 4.4 0 0 0 2.1 7.2 4.4 4.4 0 0 0 4.4-4.5c0-2.5-1.7-4.8-4.1-7.3Z" }],
    ["path", { d: "M8 9.2c-.8.7-1.2 1.4-1.2 2.2a1.6 1.6 0 0 0 3.2 0c0-.9-.6-1.6-2-2.2Z", accent: true }],
  ],
  trophy: [
    ["path", { d: "M4.8 2.8h6.4v3.4a3.2 3.2 0 0 1-6.4 0V2.8Z" }],
    ["path", { d: "M4.8 4H2.7v1.1a2.1 2.1 0 0 0 2.1 2.1" }],
    ["path", { d: "M11.2 4h2.1v1.1a2.1 2.1 0 0 1-2.1 2.1" }],
    ["path", { d: "M8 9.4v3.2M5.4 13.2h5.2", accent: true }],
  ],
  terminal: [
    ["path", { d: "M3.2 4.6 6.8 8l-3.6 3.4", accent: true }],
    ["path", { d: "M8.2 11.4h4.6" }],
  ],
  mail: [
    ["rect", { x: 2.1, y: 3.4, width: 11.8, height: 9.2, rx: 1.7 }],
    ["path", { d: "M2.8 4.4 8 8.4l5.2-4", accent: true }],
  ],
  inbox: [
    ["path", { d: "M2.5 9.2 3.8 3.6a1.1 1.1 0 0 1 1.1-.9h6.2a1.1 1.1 0 0 1 1.1.9l1.3 5.6v3.1a1.2 1.2 0 0 1-1.2 1.2H3.7a1.2 1.2 0 0 1-1.2-1.2V9.2Z" }],
    ["path", { d: "M2.6 9.2h3.1l1 1.6h2.6l1-1.6h3.1", accent: true }],
  ],
  "hard-drive": [
    ["rect", { x: 2.2, y: 3, width: 11.6, height: 10, rx: 1.8 }],
    ["path", { d: "M2.4 9.6h11.2" }],
    ["circle", { cx: 10.9, cy: 11.3, r: 0.75, fill: "currentColor", stroke: "none", accent: true }],
    ["path", { d: "M4.8 11.3h2.8" }],
  ],
  radio: [
    ["circle", { cx: 8, cy: 8, r: 1.35, fill: "currentColor", stroke: "none", accent: true }],
    ["path", { d: "M5.3 5.3a3.8 3.8 0 0 0 0 5.4M10.7 5.3a3.8 3.8 0 0 1 0 5.4", accent: true }],
    ["path", { d: "M3.2 3.2a6.8 6.8 0 0 0 0 9.6M12.8 3.2a6.8 6.8 0 0 1 0 9.6" }],
  ],
  "bell-off": [
    ["path", { d: "M6 3.5a3.7 3.7 0 0 1 5.7 3.1v2.2l1.1 1.4" }],
    ["path", { d: "M10.8 11.8H3.4l1.1-1.5V7.1c0-.6.1-1.1.3-1.6" }],
    ["path", { d: "M6.8 13.4a1.3 1.3 0 0 0 2.4 0" }],
    ["path", { d: "M2.4 2.4 13.6 13.6", accent: true }],
  ],
  plug: [
    ["path", { d: "M6 2.5v3.1M10 2.5v3.1", accent: true }],
    ["path", { d: "M4.1 5.6h7.8v2.2a3.9 3.9 0 0 1-7.8 0V5.6Z" }],
    ["path", { d: "M8 11.7v2.1" }],
  ],
  film: [
    ["rect", { x: 2.2, y: 3, width: 11.6, height: 10, rx: 1.6 }],
    ["path", { d: "M5 3v10M11 3v10M2.2 6.3H5M2.2 9.7H5M11 6.3h2.8M11 9.7h2.8" }],
    ["path", { d: "M7.2 6.4 9.5 8 7.2 9.6V6.4Z", accent: true }],
  ],
  tv: [
    ["rect", { x: 2.1, y: 3.2, width: 11.8, height: 8.2, rx: 1.6 }],
    ["path", { d: "M5.4 13.4h5.2M8 11.4v2", accent: true }],
  ],
  camera: [
    ["path", { d: "M2.2 5.6a1.4 1.4 0 0 1 1.4-1.4h1.6l1-1.5h3.6l1 1.5h1.6a1.4 1.4 0 0 1 1.4 1.4v6.2a1.4 1.4 0 0 1-1.4 1.4H3.6a1.4 1.4 0 0 1-1.4-1.4V5.6Z" }],
    ["circle", { cx: 8, cy: 8.6, r: 2.2, accent: true }],
  ],
  aperture: [
    ["circle", { cx: 8, cy: 8, r: 5.8 }],
    ["path", { d: "M9.6 2.5 6.8 7.3M13.2 5.2H7.6M12.6 11.4 9.8 6.6M6.4 13.5 9.2 8.7M2.8 10.8h5.6M3.4 4.6 6.2 9.4", accent: true }],
  ],
  stethoscope: [
    ["path", { d: "M4 2.4v3.4a3 3 0 0 0 6 0V2.4" }],
    ["path", { d: "M3 2.4h2M9 2.4h2" }],
    ["path", { d: "M7 8.8v1.7a3 3 0 0 0 6 0V8.2", accent: true }],
    ["circle", { cx: 13, cy: 6.9, r: 1.3, accent: true }],
  ],
  scale: [
    ["path", { d: "M8 2.4v10.8M5.2 13.2h5.6" }],
    ["path", { d: "M3.2 5.2h9.6", accent: true }],
    ["path", { d: "M3.2 5.2 1.9 9.2a2 2 0 0 0 3.6 0L4.2 5.2M12.8 5.2l-1.3 4a2 2 0 0 0 3.6 0l-1.3-4" }],
  ],
  "graduation-cap": [
    ["path", { d: "M1.8 6.4 8 3.4l6.2 3L8 9.4 1.8 6.4Z" }],
    ["path", { d: "M4.2 7.8v3.1c0 1 1.7 1.9 3.8 1.9s3.8-.9 3.8-1.9V7.8" }],
    ["path", { d: "M13.4 6.8v3.8", accent: true }],
  ],
  clapperboard: [
    ["rect", { x: 2.2, y: 5.6, width: 11.6, height: 7.8, rx: 1.5 }],
    ["path", { d: "M2.3 5.6 13.5 3.1l.4 2.3-11.6.2Z" }],
    ["path", { d: "M5.4 5 4.6 3.5M9.2 4.1 8.4 2.7", accent: true }],
  ],
  "rotate-cw": [
    ["path", { d: "M13.1 8a5.1 5.1 0 1 1-1.4-3.5" }],
    ["path", { d: "M13.3 2.8v2.8h-2.8", accent: true }],
  ],
  power: [
    ["path", { d: "M8 2.3v5.2", accent: true }],
    ["path", { d: "M4.5 4.4a5.2 5.2 0 1 0 7 0" }],
  ],
  "panel-bottom-close": [
    ["rect", { x: 2.1, y: 2.4, width: 11.8, height: 11.2, rx: 1.7 }],
    ["path", { d: "M2.2 10.2h11.6" }],
    ["path", { d: "M6.1 5.4 8 7.3l1.9-1.9", accent: true }],
  ],
  "eye-off": [
    ["path", { d: "M6.6 4.4A5.7 5.7 0 0 1 8 4.2c3.2 0 5.4 2.8 5.9 3.8a8.8 8.8 0 0 1-1.7 2.2" }],
    ["path", { d: "M9.6 11.4A5.7 5.7 0 0 1 8 11.8c-3.2 0-5.4-2.8-5.9-3.8a8.8 8.8 0 0 1 2.2-2.6" }],
    ["path", { d: "M2.4 2.4 13.6 13.6", accent: true }],
  ],

  // --- Wave 24 Architectural Hairline Icons ---
  "bookmark-plus": [
    ["path", { d: "M4.2 2.5h7.6a.9.9 0 0 1 .9.9v10.2L8 10.8 3.3 13.6V3.4a.9.9 0 0 1 .9-.9Z" }],
    ["path", { d: "M8 4.5v3.8M6.1 6.4h3.8", accent: true }],
  ],
  anchor: [
    ["circle", { cx: 8, cy: 3.7, r: 1.5, accent: true }],
    ["path", { d: "M8 5.2v8.4" }],
    ["path", { d: "M5.5 7.2h5", accent: true }],
    ["path", { d: "M2.9 8.5a5.1 5.1 0 0 0 10.2 0" }],
    ["path", { d: "M2.1 8.5h1.6M12.3 8.5h1.6" }],
  ],
  "list-ordered": [
    ["path", { d: "M6.6 4.1h6.8M6.6 8h6.8M6.6 11.9h6.8" }],
    ["path", { d: "M3.2 2.9v2.4M2.5 3.4l.7-.5", accent: true }],
    ["path", { d: "M2.5 7.2a.85.85 0 0 1 1.6.35c0 .65-1.6 1.15-1.6 1.65h1.7", accent: true }],
    ["path", { d: "M2.5 10.9h1.5l-.8.9h.3a.75.75 0 0 1 0 1.5H2.5", accent: true }],
  ],
  "sliders-horizontal": [
    ["path", { d: "M2.2 3.8h5.3M11.5 3.8h2.3" }],
    ["path", { d: "M9.5 2.3v3", accent: true }],
    ["path", { d: "M2.2 8h1.8M8 8h5.8" }],
    ["path", { d: "M6 6.5v3", accent: true }],
    ["path", { d: "M2.2 12.2h6.3M12.5 12.2h1.3" }],
    ["path", { d: "M10.5 10.7v3", accent: true }],
  ],
  mic: [
    ["rect", { x: 5.8, y: 2.1, width: 4.4, height: 7.2, rx: 2.2 }],
    ["path", { d: "M3.7 7.6a4.3 4.3 0 0 0 8.6 0", accent: true }],
    ["path", { d: "M8 11.9v2M5.6 13.9h4.8" }],
  ],
  "cloud-sun": [
    ["path", { d: "M9.1 5.8a2.2 2.2 0 0 1 3.5 1.8", accent: true }],
    ["path", { d: "M10.6 2.4v1.1M13.8 3.7l-.8.8M14.7 6.9h-1.1", accent: true }],
    ["path", { d: "M4.4 13.6h6.2a2.2 2.2 0 0 0 .2-4.35A3.1 3.1 0 0 0 4.8 8.8a2.5 2.5 0 0 0-.4 4.8Z" }],
  ],
  "cloud-rain": [
    ["path", { d: "M4.3 9.8h7.1a2.1 2.1 0 0 0 .2-4.18A3.2 3.2 0 0 0 5.4 5.4a2.3 2.3 0 0 0-1.1 4.4Z" }],
    ["path", { d: "M5.5 11.7 4.7 13.7M8.5 11.7 7.7 13.7M11.5 11.7 10.7 13.7", accent: true }],
  ],
  wind: [
    ["path", { d: "M2.2 5.4h7.4a1.6 1.6 0 1 0-1.5-2.1" }],
    ["path", { d: "M2.2 8.2h10a1.7 1.7 0 1 0-1.6-2.2", accent: true }],
    ["path", { d: "M2.2 11h6.6a1.5 1.5 0 1 1-1.4 2" }],
  ],
  droplets: [
    ["path", { d: "M5 2.5 3.1 5.4a2.2 2.2 0 1 0 3.8 0L5 2.5Z", accent: true }],
    ["path", { d: "M10.2 6.2 7.5 10.1a3.2 3.2 0 1 0 5.4 0L10.2 6.2Z" }],
  ],
  sunrise: [
    ["path", { d: "M2.2 12.2h11.6" }],
    ["path", { d: "M4.5 12.2a3.5 3.5 0 0 1 7 0", accent: true }],
    ["path", { d: "M8 6.8V2.5M6 4.5 8 2.5l2 2", accent: true }],
    ["path", { d: "M3.4 7.8l1.1 1.1M12.6 7.8l-1.1 1.1" }],
    ["path", { d: "M4.8 14h6.4" }],
  ],
  sunset: [
    ["path", { d: "M2.2 12.2h11.6" }],
    ["path", { d: "M4.5 12.2a3.5 3.5 0 0 1 7 0", accent: true }],
    ["path", { d: "M8 2.5v4.3M6 4.8 8 6.8l2-2", accent: true }],
    ["path", { d: "M3.4 7.8l1.1 1.1M12.6 7.8l-1.1 1.1" }],
    ["path", { d: "M4.8 14h6.4" }],
  ],
  "folder-plus": [
    ["path", { d: "M2.3 4.2a1.2 1.2 0 0 1 1.2-1.2h2.9l1.3 1.5h4.8a1.2 1.2 0 0 1 1.2 1.2v6.1a1.2 1.2 0 0 1-1.2 1.2H3.5a1.2 1.2 0 0 1-1.2-1.2V4.2Z" }],
    ["path", { d: "M8 6.9v3.6M6.2 8.7h3.6", accent: true }],
  ],
  award: [
    ["circle", { cx: 8, cy: 6.1, r: 3.7 }],
    ["circle", { cx: 8, cy: 6.1, r: 1.4, accent: true }],
    ["path", { d: "M5.7 9 4.7 13.8 8 12.3l3.3 1.5-1-4.8", accent: true }],
  ],
  "external-link": [
    ["path", { d: "M11.6 8.8v3.1a1.4 1.4 0 0 1-1.4 1.4H4.1a1.4 1.4 0 0 1-1.4-1.4V5.8a1.4 1.4 0 0 1 1.4-1.4h3.1" }],
    ["path", { d: "M9.5 2.7h3.8v3.8", accent: true }],
    ["path", { d: "M13.1 2.9 7.6 8.4", accent: true }],
  ],

  // --- Wave 25: Sections, Pagers, Weather Cities & Timer Studio ---
  "list-plus": [
    ["path", { d: "M2.6 4h8.2M2.6 8h8.2M2.6 12h4.6" }],
    ["path", { d: "M11.6 9.6v4.4M9.4 11.8h4.4", accent: true }],
  ],
  "grip-vertical": [
    ["circle", { cx: 6, cy: 3.6, r: 0.9, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 10, cy: 3.6, r: 0.9, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 6, cy: 8, r: 0.9, fill: "currentColor", stroke: "none", accent: true }],
    ["circle", { cx: 10, cy: 8, r: 0.9, fill: "currentColor", stroke: "none", accent: true }],
    ["circle", { cx: 6, cy: 12.4, r: 0.9, fill: "currentColor", stroke: "none" }],
    ["circle", { cx: 10, cy: 12.4, r: 0.9, fill: "currentColor", stroke: "none" }],
  ],
  "circle-dot": [
    ["circle", { cx: 8, cy: 8, r: 5.6 }],
    ["circle", { cx: 8, cy: 8, r: 1.6, fill: "currentColor", stroke: "none", accent: true }],
  ],
  grid: [
    ["rect", { x: 2.4, y: 2.4, width: 4.4, height: 4.4, rx: 0.8 }],
    ["rect", { x: 9.2, y: 2.4, width: 4.4, height: 4.4, rx: 0.8, accent: true }],
    ["rect", { x: 2.4, y: 9.2, width: 4.4, height: 4.4, rx: 0.8 }],
    ["rect", { x: 9.2, y: 9.2, width: 4.4, height: 4.4, rx: 0.8 }],
  ],
  list: [
    ["path", { d: "M5.8 4h7.6M5.8 8h7.6M5.8 12h7.6" }],
    ["path", { d: "M2.6 4h.01M2.6 8h.01M2.6 12h.01", accent: true }],
  ],
  "volume-2": [
    ["path", { d: "M2.6 6.2h2.6l3.2-2.7v9l-3.2-2.7H2.6V6.2Z" }],
    ["path", { d: "M10.6 6a2.8 2.8 0 0 1 0 4", accent: true }],
    ["path", { d: "M12.4 4.2a5.3 5.3 0 0 1 0 7.6", accent: true }],
  ],
  "volume-x": [
    ["path", { d: "M2.6 6.2h2.6l3.2-2.7v9l-3.2-2.7H2.6V6.2Z" }],
    ["path", { d: "M10.4 6.2l3.6 3.6M14 6.2l-3.6 3.6", accent: true }],
  ],
  "map-pin": [
    ["path", { d: "M8 14.2s4.6-4.1 4.6-7.6a4.6 4.6 0 0 0-9.2 0c0 3.5 4.6 7.6 4.6 7.6Z" }],
    ["circle", { cx: 8, cy: 6.6, r: 1.6, accent: true }],
  ],
  "edit-3": [
    ["path", { d: "M8 13.4h5.4", accent: true }],
    ["path", { d: "M10.6 2.8a1.5 1.5 0 0 1 2.1 2.1L5.4 12.2l-2.8.7.7-2.8 7.3-7.3Z" }],
  ],
  "check-square": [
    ["path", { d: "M13.4 8v4a1.4 1.4 0 0 1-1.4 1.4H4A1.4 1.4 0 0 1 2.6 12V4A1.4 1.4 0 0 1 4 2.6h6.2" }],
    ["path", { d: "M5.6 7.6 8 10l5.6-5.8", accent: true }],
  ],
  // --- Wave 30: Adaptive Hero Weather & Time-of-Day Slot Hairline Icons ---
  sun: [
    ["circle", { cx: 8, cy: 8, r: 2.8, accent: true }],
    ["path", { d: "M8 2.1v1.4M8 12.5v1.4M2.1 8h1.4M12.5 8h1.4M3.8 3.8l1 1M11.2 11.2l1 1M12.2 3.8l-1 1M4.8 11.2l-1 1" }],
  ],
  cloud: [
    ["path", { d: "M4.5 12.1h7.1a2.35 2.35 0 0 0 .35-4.67A3.6 3.6 0 0 0 5.3 6.6a2.7 2.7 0 0 0-.8 5.5Z" }],
  ],
  "cloud-lightning": [
    ["path", { d: "M4.3 9.7h7.3a2.1 2.1 0 0 0 .25-4.18A3.2 3.2 0 0 0 5.5 5.1a2.35 2.35 0 0 0-1.2 4.6Z" }],
    ["path", { d: "M8.6 9.5 6.8 12.2h2.1l-1.3 2.2", accent: true }],
  ],
  snowflake: [
    ["path", { d: "M8 2.2v11.6M2.9 5.1l10.2 5.8M13.1 5.1 2.9 10.9" }],
    ["path", { d: "M6.5 3.3 8 4.4l1.5-1.1M6.5 12.7 8 11.6l1.5 1.1", accent: true }],
  ],
};

function createAtIcon(name, opts = {}) {
  const prims = AT_ICONS[name] || AT_ICONS.diamond;
  const size = Number(opts.size) > 0 ? Number(opts.size) : 14;
  const sw = Number(opts.strokeWidth) > 0 ? Number(opts.strokeWidth) : 1.45;
  const svg = document.createElementNS(AT_SVG_NS, "svg");
  svg.setAttribute("xmlns", AT_SVG_NS);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", opts.filled ? "currentColor" : "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", String(sw));
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const clsParts = ["at-ico", `at-ico-${name}`];
  if (opts.accent) clsParts.push("is-accent");
  if (opts.filled) clsParts.push("is-filled");
  if (opts.cls) clsParts.push(String(opts.cls));
  svg.setAttribute("class", clsParts.join(" "));
  if (opts.title) {
    const titleEl = document.createElementNS(AT_SVG_NS, "title");
    titleEl.textContent = String(opts.title);
    svg.appendChild(titleEl);
  }
  for (const [tag, attrs] of prims) {
    const el = document.createElementNS(AT_SVG_NS, tag);
    const primCls = [];
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "accent") {
        if (v) primCls.push("at-ico-accent");
      } else if (k === "cls") {
        if (v) primCls.push(String(v));
      } else {
        el.setAttribute(k, String(v));
      }
    }
    if (primCls.length > 0) el.setAttribute("class", primCls.join(" "));
    svg.appendChild(el);
  }
  return svg;
}

function mountAtIcon(parent, name, opts = {}) {
  if (!parent) return null;
  const svg = createAtIcon(name, opts);
  parent.appendChild(svg);
  return svg;
}

function setAtButtonContent(btn, iconName, labelText = "", opts = {}) {
  if (!btn) return btn;
  if (typeof btn.empty === "function") btn.empty();
  else btn.textContent = "";
  const pos = opts.iconPos === "right" ? "right" : "left";
  const icoOpts = {
    size: opts.size || 13.5,
    strokeWidth: opts.strokeWidth || 1.45,
    filled: Boolean(opts.filled),
    accent: Boolean(opts.accent),
    cls: opts.iconCls || "",
  };
  if (iconName && pos === "left") mountAtIcon(btn, iconName, icoOpts);
  if (labelText !== "" && labelText !== null && labelText !== undefined) {
    const sp = document.createElement("span");
    sp.className = opts.labelCls ? `at-btn-lbl ${opts.labelCls}` : "at-btn-lbl";
    sp.textContent = String(labelText);
    btn.appendChild(sp);
  }
  if (iconName && pos === "right") mountAtIcon(btn, iconName, icoOpts);
  if (opts.srLegacyText) {
    const sr = document.createElement("span");
    sr.className = "at-sr-only";
    sr.setAttribute("aria-hidden", "true");
    sr.textContent = String(opts.srLegacyText);
    btn.appendChild(sr);
  }
  return btn;
}

function buildAtIconSvgMarkup(name, opts = {}) {
  const prims = AT_ICONS[name] || AT_ICONS.diamond;
  const size = Number(opts.size) > 0 ? Number(opts.size) : 14;
  const sw = Number(opts.strokeWidth) > 0 ? Number(opts.strokeWidth) : 1.45;
  const fill = opts.filled ? "currentColor" : "none";
  const clsParts = ["at-ico", `at-ico-${name}`];
  if (opts.accent) clsParts.push("is-accent");
  if (opts.cls) clsParts.push(String(opts.cls));
  const inner = prims
    .map(([tag, attrs]) => {
      const primCls = [];
      const a = Object.entries(attrs || {})
        .map(([k, v]) => {
          if (k === "accent") {
            if (v) primCls.push("at-ico-accent");
            return "";
          }
          if (k === "cls") {
            if (v) primCls.push(String(v));
            return "";
          }
          return `${k}="${String(v).replace(/"/g, "&quot;")}"`;
        })
        .filter(Boolean);
      if (primCls.length > 0) a.push(`class="${primCls.join(" ").replace(/"/g, "&quot;")}"`);
      return `<${tag} ${a.join(" ")}/>`;
    })
    .join("");
  return `<svg xmlns="${AT_SVG_NS}" viewBox="0 0 16 16" width="${size}" height="${size}" fill="${fill}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" class="${clsParts.join(" ")}">${inner}</svg>`;
}
