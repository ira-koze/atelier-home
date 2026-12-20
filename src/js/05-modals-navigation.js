function _navSpaceEnabled(settings, tabId) {
  const s = settings && typeof settings === "object" ? settings : {};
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
    case "overview":
      return s.showHomeTab !== false;
    case "calendar":
      return s.showAgendaTab !== false;
    case "studio":
      return s.showContentTab !== false;
    case "library":
      return s.showLibraryTab !== false;
    case "memos":
      return s.showMemosTab !== false;
    case "gallery":
      return Boolean(s.showGalleryTab);
    case "bookmarks":
      return Boolean(s.showBookmarksTab);
    case "ecosystem":
      return Boolean(s.showServerTab);
    case "profile":
      return s.showProfileButton !== false;
    default:
      return true;
  }
}

function _navEnabledTabs(settings) {
  const s = settings && typeof settings === "object" ? settings : {};
  if (typeof CORE !== "undefined" && CORE) {
    if (typeof CORE.getEnabledStudioTabs === "function") {
      try {
        const t = CORE.getEnabledStudioTabs(s);
        if (Array.isArray(t) && t.length > 0) return t;
      } catch (_) {}
    }
    if (typeof CORE.canvasEnabledTabs === "function") {
      try {
        const t = CORE.canvasEnabledTabs(s);
        if (Array.isArray(t) && t.length > 0) return t;
      } catch (_) {}
    }
  }
  const defs = [
    ["overview", "Home"],
    ["calendar", "Agenda"],
    ["studio", s.workspaceArchetype === "builder" ? "Studio" : s.workspaceArchetype === "writer" ? "Writing" : "Content"],
    ["library", "Books"],
    ["gallery", "Gallery"],
    ["bookmarks", "Bookmarks"],
    ["memos", "Jots"],
    ["ecosystem", "Homelab"],
  ];
  const tabs = defs.filter(([id]) => _navSpaceEnabled(s, id));
  for (const ct of Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs : []) {
    if (ct && typeof ct.id === "string" && ct.id.startsWith("canvas-") && ct.name) tabs.push([ct.id, String(ct.name)]);
  }
  return tabs.length > 0 ? tabs : [["overview", "Home"]];
}

function _navSpaceLabel(settings, id) {
  if (typeof CORE !== "undefined" && CORE) {
    if (typeof CORE.getSpaceLabel === "function") {
      try {
        return String(CORE.getSpaceLabel(settings, id) || id);
      } catch (_) {}
    }
    if (typeof CORE.canvasSpaceLabel === "function") {
      try {
        return String(CORE.canvasSpaceLabel(id, settings) || id);
      } catch (_) {}
    }
  }
  return id;
}

function _navGo(view, tabId, opts = {}) {
  if (!view) return;
  if (typeof view.navigateToTab === "function") {
    view.navigateToTab(tabId, opts);
    return;
  }
  if (typeof view._lpNavigate === "function") {
    view._lpNavigate(tabId, opts);
    return;
  }
  if (typeof opts.beforeRender === "function") opts.beforeRender(view);
  if (opts.calendarView) view.calMode = opts.calendarView;
  view.activeTab = tabId;
  view.render({ preserveScroll: false });
}

class AtelierCommandModal extends Modal {
  constructor(app, view, initialQuery = "") {
    super(app);
    this.view = view;
    this.initialQuery = String(initialQuery || "");
    this.selIdx = 0;
    this.results = [];
  }

  renderHighlighted(parent, text, indices = []) {
    const str = String(text || "");
    if (!indices || indices.length === 0) {
      parent.setText(str);
      return;
    }
    const set = new Set(indices);
    let buf = "";
    let inHit = false;
    const flush = () => {
      if (!buf) return;
      if (inHit) parent.createEl("b", { cls: "at-fuzzy-hit", text: buf });
      else parent.appendChild(document.createTextNode(buf));
      buf = "";
    };
    for (let i = 0; i < str.length; i++) {
      const hit = set.has(i);
      if (hit !== inHit) {
        flush();
        inHit = hit;
      }
      buf += str.charAt(i);
    }
    flush();
  }

  buildCommands(data, todayStr) {
    const v = this.view;
    const s = v.plugin?.settings || {};
    const df = s.dateFormat || "MMM D";
    const vp =
      data.vp ||
      data.vaultPaths ||
      (typeof CORE.getVaultPaths === "function"
        ? CORE.getVaultPaths(this.app, s)
        : CORE.detectVaultPaths((this.app.vault.getMarkdownFiles?.() || []).map((f) => f.path), s.vaultPaths));
    const dailyDir = vp.dailyDir || "0-planning/1-daily";
    const dailyPath = `${dailyDir}/${todayStr}.md`;
    const spaceOn = (id) => _navSpaceEnabled(s, id);
    const enabledTabs = _navEnabledTabs(s);
    const activeTabIds = enabledTabs.map(([id]) => id);
    const tabHint = (id) => {
      if (activeTabIds.length < 2) return "";
      const idx = activeTabIds.indexOf(id);
      return idx >= 0 && idx < 9 ? ` · ${idx + 1}` : "";
    };

    const agendaOn = spaceOn("calendar");
    const studioOn = spaceOn("studio");
    const libraryOn = spaceOn("library");
    const memosOn = spaceOn("memos");
    const galleryOn = spaceOn("gallery");
    const bookmarksOn = spaceOn("bookmarks");
    const homelabOn = spaceOn("ecosystem");
    const emailSpaceOn = spaceOn("email");
    const emailOn = Boolean(s.enableEmail || emailSpaceOn);
    const hasConnectors = Array.isArray(s.homelabConnectors) && s.homelabConnectors.length > 0;
    const homeOn = spaceOn("overview");
    const profileOn = spaceOn("profile");
    const hasCapture =
      typeof CORE.hasQuickCaptureSpace === "function"
        ? CORE.hasQuickCaptureSpace(s)
        : agendaOn || studioOn || memosOn || bookmarksOn;

    const overdue = agendaOn ? (data.openTasks || []).filter((t) => !t.isEmail && t.due && t.due < todayStr) : [];
    const cmds = [];

    if (hasCapture) {
      cmds.push({
        id: "cmd:capture",
        kind: "cmd",
        group: "Actions",
        icon: "plus",
        title: "Quick Capture",
        sub: "Capture to an active space · n",
        run: () => v.openQuickCapture(),
      });
    }

    cmds.push(
      {
        id: "cmd:daily",
        kind: "cmd",
        group: "Actions",
        icon: "calendar",
        title: "Open Today's Daily Note",
        sub: dailyPath,
        run: () => v.openPath(dailyPath, true),
      },
      {
        id: "cmd:focus",
        kind: "cmd",
        group: "Actions",
        icon: v.plugin.focusRunning ? "pause" : "timer",
        title: v.plugin.focusRunning ? "Pause Focus Timer" : "Start Focus Timer",
        sub: `${v.plugin.formatFocusText()} · f`,
        run: () => v.plugin.toggleFocusTimer(),
      },
      {
        id: "cmd:sync",
        kind: "cmd",
        group: "Actions",
        icon: "sync",
        title: "Sync Now",
        sub: "Homelab, Planify & snapshots",
        run: () => {
          v.invalidateCache(false, "", true);
          v.runSyncNow();
        },
      }
    );

    if (agendaOn) {
      cmds.push({
        id: "cmd:new-project",
        kind: "cmd",
        group: "Actions",
        icon: "folder",
        title: "New Project (Guided)",
        sub: "Structured Project note",
        run: () => v.openProjectModal(),
      });
    }

    cmds.push(
      {
        id: "cmd:template-studio",
        kind: "cmd",
        group: "Actions",
        icon: "layers",
        title: "Open Note Templates Studio",
        sub: "Project, Goal, Area, Daily, Weekly & Script templates",
        run: () => v.openTemplateStudio("project"),
      },
      {
        id: "cmd:upgrade-obsibrain",
        kind: "cmd",
        group: "Actions",
        icon: "upgrade",
        title: "Upgrade legacy vault blocks → Plain Markdown",
        sub: "Dry-run scan & safe backup",
        run: () => v.openObsiBrainMigratorModal(),
      }
    );

    if (libraryOn) {
      cmds.push({
        id: "cmd:upload-book",
        kind: "cmd",
        group: "Actions",
        icon: "book",
        title: "Add Book (Upload EPUB / PDF)",
        sub: "Extract cover, shelf & Smart Book Note",
        run: () => v.openBookUploadModal(),
      });
    }

    if (agendaOn) {
      cmds.push(
        {
          id: "cmd:connect-calendar",
          kind: "cmd",
          group: "Actions",
          icon: "link-2",
          title: "Connect External Calendar",
          sub: "Google, Apple iCloud, Outlook (ICS / Webcal)",
          run: () => v.openCalendarConnectDialog?.(),
        },
        {
          id: "cmd:full-calendar",
          kind: "cmd",
          group: "Navigate",
          icon: "expand",
          title: "Open Atelier Full Calendar",
          sub: `Edge-to-edge native calendar${tabHint("calendar")}`,
          run: () =>
            _navGo(v, "calendar", {
              beforeRender: () => {
                if (v.calMode === "tasks") v.calMode = "month";
                v.calendarFullScreen = true;
              },
            }),
        },
        {
          id: "cmd:daily-wrap",
          kind: "cmd",
          group: "Actions",
          icon: "check",
          title: "Daily Wrap & Today's Wins",
          sub: "Completed wins, reflection & rollover",
          run: () => v.openDailyWrapModal(),
        },
        {
          id: "cmd:new-goal",
          kind: "cmd",
          group: "Actions",
          icon: "target",
          title: "New North Star Goal (Guided)",
          sub: "North Star Goal note",
          run: () => v.openGoalModal(),
        }
      );
    }

    cmds.push({
      id: "cmd:new-area",
      kind: "cmd",
      group: "Actions",
      icon: "compass",
      title: "New Life Area (Guided)",
      sub: "Life Area note",
      run: () => v.openAreaModal(),
    });

    if (bookmarksOn) {
      cmds.push({
        id: "cmd:new-bookmark",
        kind: "cmd",
        group: "Actions",
        icon: "bookmark",
        title: "Save Bookmark",
        sub: "Clip a URL into native Markdown",
        run: () => v.openBookmarkModal(),
      });
    }

    if (studioOn) {
      cmds.push({
        id: "cmd:organize",
        kind: "cmd",
        group: "Actions",
        icon: "triage",
        title: "Organize Scripts",
        sub: `${(data.triageItems || []).length} items queued`,
        run: () => v.openScriptReorgModal(),
      });
    }

    if (homelabOn || hasConnectors) {
      cmds.push(
        {
          id: "cmd:add-homelab-connector",
          kind: "cmd",
          group: "Actions",
          icon: "server",
          title: "Add Homelab Connector",
          sub: "Uptime Kuma, Jellyfin, Immich, Proxmox, AdGuard & 14 more",
          run: () => {
            if (typeof v.openHomelabConnectorModal === "function") {
              v.openHomelabConnectorModal();
            } else if (typeof HomelabConnectorModal === "function") {
              new HomelabConnectorModal(v.app, v, {}).open();
            } else {
              _navGo(v, "ecosystem");
            }
          },
        },
        {
          id: "cmd:refresh-homelab-connectors",
          kind: "cmd",
          group: "Actions",
          icon: "sync",
          title: "Refresh Homelab Connectors",
          sub: hasConnectors
            ? `${s.homelabConnectors.length} configured service${s.homelabConnectors.length === 1 ? "" : "s"}`
            : "Poll live homelab services",
          run: async () => {
            if (typeof v.plugin.refreshHomelabConnectors === "function") {
              await v.plugin.refreshHomelabConnectors(true);
              new Notice("Homelab connectors refreshed.");
            } else {
              v.invalidateCache(false, "", true);
              v.render({ preserveScroll: true });
            }
          },
        }
      );
    }

    if (emailOn) {
      cmds.push({
        id: "cmd:open-email-triage",
        kind: "cmd",
        group: "Navigate",
        icon: "mail",
        title: "Open Email Triage",
        sub: emailSpaceOn ? `Inbox Space${tabHint("email")}` : "Homelab → Email Triage",
        run: () => {
          if (emailSpaceOn) {
            _navGo(v, "email");
          } else {
            _navGo(v, "ecosystem", {
              beforeRender: () => {
                v.homelabSection = "email";
              },
            });
          }
        },
      });
    }

    cmds.push(
      {
        id: "cmd:onboarding",
        kind: "cmd",
        group: "Actions",
        icon: "compass",
        title: "Setup Wizard & Guided Tour",
        sub: "Personalize spaces & templates",
        run: () => v.plugin.openOnboardingModal(v),
      },
      {
        id: "cmd:tour",
        kind: "cmd",
        group: "Actions",
        icon: "arrow-right",
        title: "Replay Guided Tour",
        sub: "Interactive Atelier walkthrough",
        run: () => v.plugin.startGuidedTour(v),
      },
      {
        id: "cmd:shortcuts",
        kind: "cmd",
        group: "Actions",
        icon: "keyboard",
        title: "Keyboard Shortcuts",
        sub: "Grouped keymap · ?",
        run: () =>
          v.plugin.openShortcutsModal(
            v.activeTab === "studio" ? "studio" : v.activeTab === "calendar" ? "calendar" : "global"
          ),
      },
      {
        id: "cmd:settings",
        kind: "cmd",
        group: "Actions",
        icon: "settings",
        title: "Open Atelier Settings",
        sub: "Spaces, appearance & vault",
        run: () => {
          this.app.setting.open();
          this.app.setting.openTabById("atelier-home");
        },
      },
      {
        id: "cmd:updates-changelog",
        kind: "cmd",
        group: "Actions",
        icon: "upgrade",
        title: "What's New & Check for Updates",
        sub: `Changelog & safe OTA check · v${v.plugin?.manifest?.version || "1.0.0"}`,
        run: () => v.plugin.openUpdatesModal?.(),
      },
      {
        id: "cmd:toggle-dictation",
        kind: "cmd",
        group: "Actions",
        icon: "mic",
        title: s.enableGlobalDictation ? "Toggle Voice Dictation" : "Enable Global Voice Dictation",
        sub: "Dictate into any focused Obsidian or Atelier input",
        run: () => v.plugin.toggleGlobalDictation?.(),
      },
      {
        id: "cmd:toggle-mouse-gestures",
        kind: "cmd",
        group: "Actions",
        icon: "spark",
        title: s.enableMouseGestures ? "Disable Mouse Stroke Gestures" : "Enable Mouse Stroke Gestures",
        sub: "Right/middle-drag navigation & dwell-click",
        run: () => v.plugin.toggleMouseGestures?.(),
      },
      {
        id: "cmd:toggle-camera-gestures",
        kind: "cmd",
        group: "Actions",
        icon: "camera",
        title: s.enableCameraGestures ? "Disable Camera Gestures" : "Enable Camera Gestures",
        sub: "On-device hand & head gesture control",
        run: () => v.plugin.toggleCameraGestures?.(),
      },
      {
        id: "cmd:start-voice-sidecar",
        kind: "cmd",
        group: "Actions",
        icon: "audio",
        title: "Start Local Voice Engine",
        sub: `Launch ${String(s.dictationSidecarEngine || "moonshine")} local speech sidecar`,
        run: () => v.plugin.startVoiceSidecar?.(),
      },
      {
        id: "cmd:install-voice-model",
        kind: "cmd",
        group: "Actions",
        icon: "download",
        title: "Install / Download Local Speech Model",
        sub: "Download Moonshine, Parakeet, Whisper, or custom HF model",
        run: () => v.plugin.openVoiceInstallModal?.(),
      },
      {
        id: "cmd:how-it-works",
        kind: "cmd",
        group: "Actions",
        icon: "info",
        title: "How Atelier Works & Privacy",
        sub: "Local speech, camera privacy & link to shop.irakozehornet.com",
        run: () => v.plugin.openHowItWorksModal?.(),
      }
    );

    if (memosOn || typeof v.plugin?.toggleStickyJotOverlay === "function") {
      cmds.push({
        id: "cmd:sticky-jot",
        kind: "cmd",
        group: "Actions",
        icon: "memo",
        title: "Toggle Sticky Jot Overlay",
        sub: "Floating quick-jot note anywhere",
        run: () => v.plugin.toggleStickyJotOverlay?.(),
      });
    }

    if (v.plugin.settings.showAgendaTab !== false) cmds.push({
      id: "cmd:mini-calendar", kind: "cmd", group: "Actions", icon: "calendar",
      title: "Toggle Mini Calendar", sub: "Floating month and daily schedule",
      run: () => v.toggleMiniCalendar(),
    });
    // Navigate commands derived strictly from enabled tabs
    const navMeta = {
      overview: { icon: "home", sub: "Overview" },
      calendar: { icon: "calendar", sub: "Tasks & Calendar" },
      studio: { icon: "script", sub: "Scripts & Storyboards" },
      library: { icon: "book", sub: "Reading Now & Highlights" },
      memos: { icon: "edit", sub: "Quick thoughts & tags" },
      gallery: { icon: "image", sub: "Moodboard & media" },
      bookmarks: { icon: "bookmark", sub: "Saved links & flows" },
      ecosystem: { icon: "server", sub: "Homelab & services" },
    };

    for (const [id, label] of enabledTabs) {
      const m = navMeta[id] || { icon: "layout-bento", sub: "Custom Studio" };
      const cmdId =
        id === "memos"
          ? "cmd:memos-stream"
          : id === "overview"
          ? "cmd:tab-home"
          : id === "studio"
          ? "cmd:tab-studio"
          : id === "library"
          ? "cmd:tab-books"
          : id === "ecosystem"
          ? "cmd:tab-homelab"
          : `cmd:tab-${id}`;
      cmds.push({
        id: cmdId,
        kind: "cmd",
        group: "Navigate",
        icon: m.icon,
        title: id === "memos" ? "Open Jots" : `Go to ${label}`,
        sub: `${m.sub}${tabHint(id)}`,
        run: () => _navGo(v, id),
      });
    }

    if (agendaOn) {
      cmds.push(
        {
          id: "cmd:tab-day",
          kind: "cmd",
          group: "Navigate",
          icon: "calendar",
          title: "Go to Day Timeline",
          sub: `Agenda · Day${tabHint("calendar")}`,
          run: () => _navGo(v, "calendar", { calendarView: "day" }),
        },
        {
          id: "cmd:tab-week",
          kind: "cmd",
          group: "Navigate",
          icon: "calendar",
          title: "Go to Week Time-Grid",
          sub: `Agenda · Week${tabHint("calendar")}`,
          run: () => _navGo(v, "calendar", { calendarView: "week" }),
        }
      );
    }

    if (profileOn) {
      cmds.push({
        id: "cmd:tab-profile",
        kind: "cmd",
        group: "Navigate",
        icon: "target",
        title: "Go to Studio Profile",
        sub: "Cross-studio insights · g p",
        run: () => _navGo(v, "profile"),
      });
    }

    if (overdue.length > 0) {
      cmds.unshift({
        id: "cmd:rollover",
        kind: "cmd",
        group: "Actions",
        icon: "restore",
        title: `Roll Over Overdue (${overdue.length}) → Today`,
        sub: `Reschedule to ${CORE.formatDateDisplay(todayStr, df, "", { relative: false })} with Undo`,
        run: () => v.rolloverOverdueTasks(overdue, todayStr),
      });
    }

    for (const [presetKey, label] of [
      ["copper", "Warm Copper"],
      ["gold", "Champagne Gold"],
      ["sage", "Studio Sage"],
      ["obsidian", "Obsidian Monochrome"],
      ["crimson", "Cinema Crimson"],
    ]) {
      cmds.push({
        id: `cmd:theme:${presetKey}`,
        kind: "cmd",
        group: "Theme",
        icon: "palette",
        title: `Switch Theme: ${label}`,
        sub: v.plugin.settings.accentPreset === presetKey ? "Active accent" : "Accent preset",
        run: async () => {
          v.plugin.settings.accentPreset = presetKey;
          await v.plugin.saveSettings();
          v.plugin.refreshOpenViews(false);
        },
      });
    }

    // Quiet `> Enable space: <Name>` opt-in discovery commands for disabled spaces
    const allBuiltIn = Array.isArray(CORE.ATELIER_SPACES)
      ? CORE.ATELIER_SPACES
      : [
          { id: "overview", flag: "showHomeTab", icon: "home" },
          { id: "calendar", flag: "showAgendaTab", icon: "calendar" },
          { id: "studio", flag: "showContentTab", icon: "script" },
          { id: "library", flag: "showLibraryTab", icon: "book" },
          { id: "memos", flag: "showMemosTab", icon: "memo" },
          { id: "gallery", flag: "showGalleryTab", icon: "image" },
          { id: "bookmarks", flag: "showBookmarksTab", icon: "bookmark" },
          { id: "ecosystem", flag: "showServerTab", icon: "server" },
        ];
    for (const sp of allBuiltIn) {
      if (!sp || !sp.id || spaceOn(sp.id)) continue;
      const lbl = _navSpaceLabel(s, sp.id);
      cmds.push({
        id: `cmd:enable-space:${sp.id}`,
        kind: "cmd",
        group: "Spaces",
        commandOnly: true,
        icon: sp.icon || "plus",
        title: `Enable space: ${lbl}`,
        sub: "Turn on in Atelier Spaces",
        run: async () => {
          if (typeof v._lpEnableSpace === "function") {
            await v._lpEnableSpace(sp.id);
          } else if (sp.flag) {
            s[sp.flag] = true;
            await v.plugin.saveSettings();
          }
          _navGo(v, sp.id);
        },
      });
    }

    return cmds;
  }

  buildIndex(data, todayStr) {
    const v = this.view;
    const s = v.plugin?.settings || {};
    const spaceOn = (id) => _navSpaceEnabled(s, id);
    const tf = s.timeFormat || "12h";
    const df = s.dateFormat || "MMM D";
    const items = [...this.buildCommands(data, todayStr)];

    if (spaceOn("studio")) {
      for (const sc of data.contentItems || []) {
        const title = normalizeTitle(sc.isUntitled && sc.firstHeading ? sc.firstHeading : sc.name);
        const dur = CORE.estimateSpeakDuration(sc.wordCount, sc.format);
        items.push({
          id: `script:${sc.path}`,
          kind: "script",
          group: "Scripts",
          icon: "script",
          title,
          sub: `${sc.channel.replace(/_/g, " ").toUpperCase()} · ${sc.status.replace(/-/g, " ")}${sc.format === "short" ? " · Short" : ""}${dur.label ? ` · ${dur.label}` : ""}`,
          secondaryHint: "Teleprompter",
          run: () => v.openPath(sc.path, true),
          runSecondary: () => v.openTeleprompterModal(sc, "teleprompter"),
        });
      }
    }

    if (spaceOn("library")) {
      for (const b of data.booksCatalog?.books || []) {
        items.push({
          id: `book:${b.slug || b.title}`,
          kind: "book",
          group: "Books",
          icon: "book",
          title: b.title,
          sub: `${b.author || b.category || "Book"} · ${b.format || "EPUB"}`,
          secondaryHint: "Book Note",
          run: () => v.plugin.openEpubBook(b),
          runSecondary: async () => {
            const f = await v.plugin.ensureSmartBookNote(b);
            if (f) await this.app.workspace.getLeaf("tab").openFile(f);
          },
        });
      }

      for (const eq of (data.echoQuotes || []).slice(0, 60)) {
        items.push({
          id: `quote:${eq.bookTitle}:${eq.text.slice(0, 24)}`,
          kind: "quote",
          group: "Highlights",
          icon: "quote",
          title: `“${eq.text.slice(0, 68)}${eq.text.length > 68 ? "…" : ""}”`,
          sub: eq.bookTitle,
          secondaryHint: "Task",
          run: () => {
            if (eq.epubPath) {
              v.plugin.openEpubBook({ slug: eq.slug, title: eq.bookTitle, local_epub_path: eq.epubPath, vault_note_path: eq.bookPath });
            } else if (eq.bookPath) {
              v.openPath(eq.bookPath, true);
            }
          },
          runSecondary: () => v.plugin.createTaskFromQuote(eq.text, eq.bookTitle),
        });
      }
    }

    if (spaceOn("calendar")) {
      const listNames = Array.from(
        new Set([...(data.planifyLists || []), ...(data.openTasks || []).map((t) => t.listName).filter(Boolean)])
      );
      for (const ln of listNames) {
        items.push({
          id: `list:${ln}`,
          kind: "list",
          group: "Projects",
          icon: "folder",
          title: ln,
          sub: "Project task list",
          run: () =>
            _navGo(v, "calendar", {
              beforeRender: () => {
                v.calMode = "tasks";
                v.taskListFilter = `list:${ln}`;
              },
            }),
        });
      }

      for (const t of data.openTasks || []) {
        if (t.isEmail) continue;
        const dueDisp = t.due ? CORE.formatDateDisplay(t.due, df, todayStr) : "";
        const timeDisp = t.startTime
          ? CORE.formatTimeRangeDisplay(t.startTime, t.endTime || "", tf)
          : t.timeLabel
          ? CORE.formatTimeRangeDisplay(t.timeLabel, "", tf)
          : "";
        items.push({
          id: `task:${t.path}:${t.line}:${t.text}`,
          kind: "task",
          group: "Tasks",
          icon: "select-check",
          title: t.text,
          sub: `${t.listName || t.source}${dueDisp ? ` · ${dueDisp}` : ""}${timeDisp ? ` · ${timeDisp}` : ""}`,
          secondaryHint: "Focus",
          run: () => v.openTaskInspector(t),
          runSecondary: () => v.plugin.startFocusOnTask(t.text, t, v),
        });
      }
    }

    if (spaceOn("bookmarks")) {
      for (const bm of (data.bookmarks || []).slice(0, 120)) {
        if (!bm || !bm.url) continue;
        const cols = Array.isArray(bm.collections) && bm.collections.length > 0 ? bm.collections.slice(0, 2).join(", ") : "";
        const subBits = [bm.domain || "", cols, ...(Array.isArray(bm.tags) ? bm.tags.slice(0, 2).map((tg) => `#${tg}`) : [])].filter(Boolean);
        items.push({
          id: `bookmark:${bm.url}`,
          kind: "bookmark",
          group: "Bookmarks",
          icon: "bookmark",
          title: bm.title || bm.domain || bm.url,
          sub: subBits.join(" · ") || bm.url,
          secondaryHint: "Quick Peek",
          run: () => {
            if (typeof v.openBookmarkLink === "function") v.openBookmarkLink(bm);
            else window.open(bm.url, "_blank", "noopener,noreferrer");
          },
          runSecondary: () => {
            if (typeof v.openBookmarkQuickPeek === "function") v.openBookmarkQuickPeek(bm, []);
            else _navGo(v, "bookmarks");
          },
        });
      }
    }

    if (spaceOn("memos")) {
      const cleanMemoSnip = (raw) =>
        typeof CORE.extractCleanSnippet === "function"
          ? CORE.extractCleanSnippet(raw, 80)
          : String(raw || "").replace(/\s+/g, " ").trim().slice(0, 80);
      for (const m of (data.nativeMemos || []).filter((x) => x && !x.archived && x.body).slice(0, 80)) {
        const title = cleanMemoSnip(m.body);
        if (!title) continue;
        const subBits = [m.date || "", ...(Array.isArray(m.tags) ? m.tags.slice(0, 3).map((tg) => `#${tg}`) : [])].filter(Boolean);
        items.push({
          id: `memo:${m.id || `${m.date}:${title.slice(0, 20)}`}`,
          kind: "memo",
          group: "Jots",
          icon: "memo",
          title,
          sub: subBits.join(" · ") || "Jot",
          run: () =>
            _navGo(v, "memos", {
              beforeRender: () => {
                v.memoDate = m.date || "";
                v.memoFilter = "all";
              },
            }),
        });
      }
    }

    // Native Obsidian `.base` files (exclude archives, plugin dir, and legacy assets/ duplicates)
    for (const f of this.app.vault.getFiles?.() || []) {
      if (!f || String(f.extension || "").toLowerCase() !== "base") continue;
      if (f.path.startsWith("4-archives/") || f.path.startsWith(".obsidian/") || f.path.startsWith("assets/")) continue;
      items.push({
        id: `base:${f.path}`,
        kind: "base",
        group: "Bases",
        icon: "layers",
        title: f.basename,
        sub: f.path,
        run: () => this.app.workspace.openLinkText(f.path, "", true),
      });
    }

    const scriptPaths = new Set(spaceOn("studio") ? (data.contentItems || []).map((c) => c.path) : []);
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (f.path.startsWith("4-archives/") || scriptPaths.has(f.path)) continue;
      const isInternal =
        f.path.startsWith("assets/templates/") ||
        f.path.startsWith("assets/documents/") ||
        f.path.startsWith("scripts/dataview/") ||
        f.path.startsWith("3-resources/Integrations/Synced/");
      items.push({
        id: `file:${f.path}`,
        kind: "file",
        group: "Vault Notes",
        icon: "arrow-up-right",
        title: f.basename,
        sub: f.path,
        isInternal,
        run: () => v.openPath(f.path, true),
      });
    }

    // Homelab Connectors & Live Actions (for `h:` scoped Spotlight prefix and cross-search)
    const hlConnectors = Array.isArray(s.homelabConnectors)
      ? s.homelabConnectors.filter((c) => c && c.enabled !== false)
      : [];
    const seenHlNames = new Set();
    for (const c of hlConnectors) {
      const cname = String(c.name || c.kind || c.type || "Homelab Service").trim();
      const ckind = String(c.kind || c.type || "").trim();
      seenHlNames.add(cname.toLowerCase());
      const actions =
        typeof CORE.getHomelabConnectorActions === "function" ? CORE.getHomelabConnectorActions(c) || [] : [];
      const primaryAct = actions.find((a) => a && a.id) || null;
      const runAct = (act) => {
        if (typeof v.plugin?.runHomelabConnectorAction === "function") {
          v.plugin.runHomelabConnectorAction(c.id, act.id);
        } else {
          _navGo(v, "ecosystem");
        }
      };
      items.push({
        id: `homelab:${c.id || cname}`,
        kind: "homelab",
        isConnectorRow: true,
        group: "Homelab",
        icon: "server",
        title: cname,
        sub: [ckind, c.url || ""].filter(Boolean).join(" · ") || "Homelab service",
        tags: [ckind, "homelab", "server", "service"].filter(Boolean),
        primaryAction: primaryAct
          ? {
              label: String(primaryAct.label || primaryAct.id).trim(),
              run: () => runAct(primaryAct),
            }
          : null,
        secondaryHint: primaryAct ? String(primaryAct.label || primaryAct.id).trim() : "",
        runSecondary: primaryAct ? () => runAct(primaryAct) : undefined,
        run: () => _navGo(v, "ecosystem"),
      });
      for (const act of actions) {
        if (!act || !act.id) continue;
        const aLabel = String(act.label || act.id).trim();
        items.push({
          id: `homelab-act:${c.id}:${act.id}`,
          kind: "homelab",
          isHomelabAction: true,
          group: "Homelab",
          icon: act.icon || "server",
          title: `${cname}: ${aLabel}`,
          sub: `${ckind || "Homelab"} action`,
          tags: [cname, ckind, aLabel, "homelab", "action"].filter(Boolean),
          run: () => runAct(act),
        });
      }
    }
    const legacyHlEntries = [
      ["Syncthing", s.syncthingUrl, "sync"],
      ["Pi-hole", s.piholeUrl, "shield"],
      ["Home Assistant", s.homeAssistantUrl, "home"],
      ["Audiobookshelf", s.audiobookshelfUrl, "headphones"],
      ["Storefront", s.storeUrl, "globe"],
    ];
    for (const [lname, lurl, lico] of legacyHlEntries) {
      if (!String(lurl || "").trim() || seenHlNames.has(lname.toLowerCase())) continue;
      seenHlNames.add(lname.toLowerCase());
      items.push({
        id: `homelab:legacy:${lname.toLowerCase()}`,
        kind: "homelab",
        isConnectorRow: true,
        group: "Homelab",
        icon: lico,
        title: lname,
        sub: String(lurl).trim(),
        tags: [lname, "homelab", "server", "service"],
        primaryAction: { label: "Open", run: () => _navGo(v, "ecosystem") },
        run: () => _navGo(v, "ecosystem"),
      });
    }
    if (seenHlNames.size === 0) {
      items.push({
        id: "homelab:connect-first",
        kind: "homelab",
        isConnectorRow: true,
        group: "Homelab",
        icon: "server",
        title: "Open Homelab & Connect a Service",
        sub: "Add Syncthing, Pi-hole, Docker, Home Assistant, or Tailscale",
        tags: ["homelab", "server", "connect", "service"],
        run: () => _navGo(v, "ecosystem"),
      });
    }

    return items;
  }

  _buildEmptyEntries(data, index) {
    const v = this.view;
    const grouped = [];
    const seenPaths = new Set();

    // 1. Pinned notes / folders / bases
    const pins = typeof v._lpPins === "function" ? v._lpPins().slice(0, 5) : [];
    if (pins.length > 0) {
      const pinEntries = pins.map((pin) => {
        seenPaths.add(pin.path);
        return {
          item: {
            id: `pin:${pin.path}`,
            kind: pin.kind,
            group: "Pinned",
            icon: pin.kind === "folder" ? "folder" : pin.kind === "base" ? "layers" : "pin",
            title: pin.label,
            sub: pin.path,
            run: () => (typeof v._lpOpenPinned === "function" ? v._lpOpenPinned(pin) : v.openPath(pin.path, true)),
          },
          indices: [],
        };
      });
      grouped.push(["Pinned", pinEntries]);
    }

    // 2. Recently Modified notes (from view.data.recentNotes or cheap fallback)
    const recentRaw =
      Array.isArray(data?.recentNotes) && data.recentNotes.length > 0
        ? data.recentNotes
        : typeof v._lpRecentNotes === "function"
        ? v._lpRecentNotes(data)
        : [];
    const recentNotes = recentRaw.filter((n) => n && n.path && !seenPaths.has(n.path)).slice(0, 5);
    if (recentNotes.length > 0) {
      grouped.push([
        "Recent Notes",
        recentNotes.map((n) => ({
          item: {
            id: `recent:${n.path}`,
            kind: "file",
            group: "Recent",
            icon: "note",
            title: n.basename || n.path,
            sub: n.snippet || n.folder || n.path,
            run: () => v.openPath(n.path, true),
          },
          indices: [],
        })),
      ]);
    }

    // 3. Quick Actions
    const topActions = index.filter((x) => x.kind === "cmd" && x.group === "Actions" && !x.commandOnly).slice(0, 4);
    if (topActions.length > 0) {
      grouped.push(["Quick Actions", topActions.map((item) => ({ item, indices: [] }))]);
    }

    return grouped;
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    contentEl.empty();
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    if (modalEl) modalEl.addClass("at-cmd-modal");

    const data = this.view._cachedData || {
      openTasks: [],
      contentItems: [],
      booksCatalog: { books: [] },
      echoQuotes: [],
      planifyLists: [],
      triageItems: [],
      bookmarks: [],
      nativeMemos: [],
      recentNotes: [],
    };
    const todayStr = window.moment().format("YYYY-MM-DD");
    const index = this.buildIndex(data, todayStr);

    const searchRow = contentEl.createDiv({ cls: "at-cmd-input-row" });
    const searchIco = searchRow.createSpan({ cls: "at-cmd-icon" });
    searchIco.style.display = "inline-flex";
    searchIco.style.alignItems = "center";
    searchIco.style.justifyContent = "center";
    if (!mountModalIcon(searchIco, "search", { size: 15, accent: true })) searchIco.setText(getAtModKey());
    const inp = searchRow.createEl("input", {
      cls: "at-cmd-input",
      type: "text",
      placeholder: "Jump to notes, bases, spaces, or type > for commands...",
      attr: { "aria-label": "Command Palette" },
    });
    inp.value = this.initialQuery;
    const escBadge = searchRow.createEl("kbd", { cls: "at-cmd-kbd", text: "ESC" });
    escBadge.addEventListener("click", () => this.close());

    const listEl = contentEl.createDiv({ cls: "at-cmd-list" });
    const footEl = contentEl.createDiv({ cls: "at-cmd-foot" });
    const footLeft = footEl.createDiv({ cls: "at-cmd-foot-hints" });
    const addHint = (k, lbl) => {
      const s = footLeft.createSpan({ cls: "at-cmd-hint" });
      s.createEl("kbd", { text: k });
      s.createSpan({ text: lbl });
    };
    addHint("↑↓", "Navigate");
    addHint("↵", "Open");
    const secHintEl = footLeft.createSpan({ cls: "at-cmd-hint at-cmd-sec-hint" });
    secHintEl.createEl("kbd", { text: getAtShiftEnter() });
    const secHintLbl = secHintEl.createSpan({ text: "Secondary" });
    footEl.createSpan({
      cls: "at-panel-meta at-cmd-prefix-hints",
      text: "> Commands · t: Tasks · b: Books · h: Homelab",
    });

    const syncActiveRow = () => {
      const rows = Array.from(listEl.querySelectorAll(".at-cmd-item"));
      rows.forEach((r, i) => {
        const act = i === this.selIdx;
        r.toggleClass("active", act);
        if (act) r.scrollIntoView({ block: "nearest" });
      });
      const cur = this.results[this.selIdx];
      if (cur && cur.runSecondary) {
        secHintEl.style.display = "inline-flex";
        secHintLbl.setText(cur.secondaryHint || "Secondary");
      } else {
        secHintEl.style.display = "none";
      }
    };

    const FRECENCY_KEY = "atelier.spotlight.frecency.v1";
    const FRECENCY_MAX = 150;
    const HALF_LIFE_MS = 7 * 24 * 60 * 60 * 1000;
    const loadFrecency = () => {
      try {
        const raw = window.localStorage?.getItem?.(FRECENCY_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch (_) {
        return {};
      }
    };
    const recordFrecency = (itemId) => {
      if (!itemId) return;
      try {
        const map = loadFrecency();
        const nowMs = Date.now();
        const cur = map[itemId];
        const prevScore = cur && Number.isFinite(cur.score) ? cur.score * Math.pow(0.5, Math.max(0, nowMs - (cur.ts || nowMs)) / HALF_LIFE_MS) : 0;
        map[itemId] = { score: Math.min(200, prevScore + 12), ts: nowMs };
        const keys = Object.keys(map);
        if (keys.length > FRECENCY_MAX) {
          keys
            .sort((a, b) => (map[b]?.score || 0) - (map[a]?.score || 0))
            .slice(FRECENCY_MAX)
            .forEach((k) => delete map[k]);
        }
        window.localStorage?.setItem?.(FRECENCY_KEY, JSON.stringify(map));
      } catch (_) {}
    };
    const frecencyMap = loadFrecency();
    const frecencyBoost = (itemId) => {
      const rec = frecencyMap[itemId];
      if (!rec || !Number.isFinite(rec.score)) return 0;
      const decayed = rec.score * Math.pow(0.5, Math.max(0, Date.now() - (rec.ts || Date.now())) / HALF_LIFE_MS);
      return Math.min(65, Math.round(decayed * 100) / 100);
    };

    const executeItem = (item, secondary = false) => {
      if (!item) return;
      recordFrecency(item.id);
      this.view.plugin.recordPaletteRecent(item.id);
      this.close();
      if (secondary && typeof item.runSecondary === "function") item.runSecondary();
      else if (typeof item.run === "function") item.run();
    };

    const renderList = () => {
      const raw = inp.value.trim();
      const prefixMatch = raw.match(/^(>|t:|b:|m:|k:|h:)\s*(.*)$/i);
      const prefix = prefixMatch ? prefixMatch[1].toLowerCase() : "";
      const cmdOnly = prefix === ">";
      const q = (prefixMatch ? prefixMatch[2] : raw).trim();
      listEl.empty();
      this.results = [];
      this.selIdx = 0;

      const PREFIX_LABELS = {
        ">": "Commands",
        "t:": "Tasks",
        "b:": "Books",
        "m:": "Jots",
        "k:": "Bookmarks",
        "h:": "Homelab",
      };

      const filterByPrefix = (arr) => {
        if (prefix === ">") return arr.filter((x) => x.kind === "cmd");
        if (prefix === "t:") return arr.filter((x) => x.kind === "task" || x.kind === "list");
        if (prefix === "b:") return arr.filter((x) => x.kind === "book");
        if (prefix === "m:") return arr.filter((x) => x.kind === "memo");
        if (prefix === "k:") return arr.filter((x) => x.kind === "bookmark");
        if (prefix === "h:") return arr.filter((x) => x.kind === "homelab");
        return arr.filter((x) => !x.commandOnly);
      };

      let grouped = [];
      if (!raw) {
        grouped = this._buildEmptyEntries(data, index);
      } else {
        const pool = filterByPrefix(index);
        if (prefix && !q) {
          if (cmdOnly) {
            const coreCmds = pool.filter((x) => !x.commandOnly).slice(0, 12);
            const enableCmds = pool.filter((x) => x.commandOnly);
            if (coreCmds.length > 0) grouped.push(["Commands", coreCmds.map((item) => ({ item, indices: [] }))]);
            if (enableCmds.length > 0) grouped.push(["More Spaces", enableCmds.map((item) => ({ item, indices: [] }))]);
          } else {
            const scopedPool =
              prefix === "h:" ? pool.filter((x) => x.isConnectorRow || !x.isHomelabAction) : pool;
            const topScoped = scopedPool
              .slice()
              .sort((a, b) => frecencyBoost(b.id) - frecencyBoost(a.id) || String(a.title || "").localeCompare(String(b.title || "")))
              .slice(0, 14)
              .map((item) => ({ item, indices: [] }));
            if (topScoped.length > 0) grouped.push([PREFIX_LABELS[prefix] || "Results", topScoped]);
          }
        } else {
          const scored = [];
          const tokens = q.split(/\s+/).filter(Boolean);
          const wantsInternal = /\b(template|templates|asset|assets|synced|dataview)\b/i.test(q);
          for (const item of pool) {
            if (item.isInternal && !wantsInternal) continue;
            const titleStr = String(item.title || "");
            const tagsStr = Array.isArray(item.tags) ? item.tags.join(" ") : String(item.alias || "");
            const subStr = String(item.sub || "");
            const grpStr = String(item.group || "");

            let totalScore = 0;
            let matchedAll = true;
            const titleIdxSet = new Set();

            if (tokens.length <= 1) {
              const mT = CORE.fuzzyScore(q, titleStr);
              const mTag = tagsStr ? CORE.fuzzyScore(q, tagsStr) : null;
              const mS = subStr ? CORE.fuzzyScore(q, subStr) : null;
              const mG = grpStr ? CORE.fuzzyScore(q, grpStr) : null;
              const best = Math.max(
                mT ? mT.score : -1,
                mTag ? mTag.score * 0.8 : -1,
                mS ? mS.score * 0.55 : -1,
                mG ? mG.score * 0.35 : -1
              );
              if (best < 0) matchedAll = false;
              else {
                totalScore = best;
                if (mT) for (const ix of mT.indices) titleIdxSet.add(ix);
              }
            } else {
              for (const tok of tokens) {
                const mT = CORE.fuzzyScore(tok, titleStr);
                const mTag = tagsStr ? CORE.fuzzyScore(tok, tagsStr) : null;
                const mS = subStr ? CORE.fuzzyScore(tok, subStr) : null;
                const mG = grpStr ? CORE.fuzzyScore(tok, grpStr) : null;
                const best = Math.max(
                  mT ? mT.score : -1,
                  mTag ? mTag.score * 0.8 : -1,
                  mS ? mS.score * 0.55 : -1,
                  mG ? mG.score * 0.35 : -1
                );
                if (best < 0) {
                  matchedAll = false;
                  break;
                }
                totalScore += best;
                if (mT) for (const ix of mT.indices) titleIdxSet.add(ix);
              }
              if (matchedAll) {
                totalScore /= tokens.length;
                const fullTitle = CORE.fuzzyScore(q, titleStr);
                if (fullTitle) totalScore += fullTitle.score * 0.18;
              }
            }
            if (!matchedAll) continue;

            const kindBoost =
              item.kind === "cmd"
                ? item.commandOnly
                  ? 8
                  : 24
                : item.kind === "base" ||
                  item.kind === "script" ||
                  item.kind === "task" ||
                  item.kind === "book" ||
                  item.kind === "list" ||
                  item.kind === "bookmark" ||
                  item.kind === "memo" ||
                  item.kind === "homelab"
                ? 14
                : item.isInternal
                ? -18
                : 0;
            const score = totalScore + kindBoost + frecencyBoost(item.id);
            const indices = Array.from(titleIdxSet).sort((a, b) => a - b);
            scored.push({ item, score, indices });
          }
          scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
          const top = scored.slice(0, 14);
          if (top.length > 0) grouped.push([PREFIX_LABELS[prefix] || "Best Matches", top]);
        }
      }

      if (grouped.length === 0) {
        const emptyMsg =
          prefix && !q
            ? `No ${(PREFIX_LABELS[prefix] || "items").toLowerCase()} available yet`
            : `No matches for “${q || raw}”`;
        listEl.createDiv({ cls: "at-cmd-empty", text: emptyMsg });
        syncActiveRow();
        return;
      }

      for (const [secTitle, entries] of grouped) {
        listEl.createDiv({ cls: "at-cmd-group-label", text: secTitle });
        for (const entry of entries) {
          const idx = this.results.length;
          this.results.push(entry.item);
          const row = listEl.createDiv({ cls: `at-cmd-item${idx === 0 ? " active" : ""}` });
          const glyphEl = row.createSpan({ cls: "at-cmd-glyph" });
          glyphEl.style.display = "inline-flex";
          glyphEl.style.alignItems = "center";
          glyphEl.style.justifyContent = "center";
          if (!mountModalIcon(glyphEl, entry.item.icon || "diamond", { size: 13.5 })) {
            glyphEl.setText("•");
          }
          const body = row.createDiv({ cls: "at-cmd-item-body" });
          const titleEl = body.createDiv({ cls: "at-cmd-item-title" });
          this.renderHighlighted(titleEl, entry.item.title, entry.indices);
          if (entry.item.sub) body.createDiv({ cls: "at-cmd-item-sub", text: entry.item.sub });
          if (entry.item.primaryAction && typeof entry.item.primaryAction.run === "function") {
            const actBtn = row.createEl("button", {
              cls: "at-cmd-inline-act",
              text: entry.item.primaryAction.label || "Run",
              attr: { type: "button" },
            });
            actBtn.addEventListener("mousedown", (e) => {
              e.preventDefault();
              e.stopPropagation();
              recordFrecency(entry.item.id);
              this.close();
              entry.item.primaryAction.run();
            });
          }
          row.createSpan({ cls: "at-cmd-item-tag", text: entry.item.group });
          row.addEventListener("mouseenter", () => {
            this.selIdx = idx;
            syncActiveRow();
          });
          row.addEventListener("mousedown", (e) => {
            e.preventDefault();
            executeItem(entry.item, Boolean(e.shiftKey));
          });
        }
      }
      syncActiveRow();
    };

    inp.addEventListener("input", renderList);
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || (e.ctrlKey && e.key.toLowerCase() === "n")) {
        e.preventDefault();
        if (this.results.length > 0) {
          this.selIdx = (this.selIdx + 1) % this.results.length;
          syncActiveRow();
        }
      } else if (e.key === "ArrowUp" || (e.ctrlKey && e.key.toLowerCase() === "p")) {
        e.preventDefault();
        if (this.results.length > 0) {
          this.selIdx = (this.selIdx - 1 + this.results.length) % this.results.length;
          syncActiveRow();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        executeItem(this.results[this.selIdx], Boolean(e.shiftKey));
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.close();
      }
    });

    renderList();
    setTimeout(() => inp.focus(), 30);
  }
}

/* ==========================================================================
   GROUPED KEYBOARD SHORTCUTS MODAL (?) — Studio & Reader Context Cheat Sheet
   ========================================================================== */
class AtelierShortcutsModal extends Modal {
  constructor(app, plugin, activeContext = "global") {
    super(app);
    this.plugin = plugin;
    this.activeContext = activeContext;
    this._closed = false;
    this._onKey = (e) => {
      if (e.key === "?" || e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    contentEl.empty();
    styleAtelierModal(this, this.plugin?.settings?.accentPreset || "copper");
    if (modalEl) modalEl.addClass("at-kbd-modal");

    const head = contentEl.createDiv({ cls: "at-panel-head at-modal-head" });
    head.createEl("h2", { text: "Keyboard Shortcuts" });
    head.createSpan({ cls: "at-panel-meta", text: "ESC OR ? TO CLOSE" });

    const s = this.plugin?.settings || {};
    const spaceOn = (id) => _navSpaceEnabled(s, id);
    const tabs = _navEnabledTabs(s);
    const activeTabCount = tabs.length;
    const modK = `${getAtModPlus()}K`;
    const shiftEnter = getAtShiftEnter();

    // Derive live g-chord summary from EXPERIENCE_CORE when present
    const expCore =
      (typeof AtelierHomePlugin !== "undefined" && AtelierHomePlugin?.experienceCore) ||
      (typeof EXPERIENCE_CORE !== "undefined" ? EXPERIENCE_CORE : null);
    let chordSummary = "";
    if (expCore && typeof expCore.chordTargets === "function") {
      try {
        const targets = expCore.chordTargets(tabs, { includeProfile: spaceOn("profile") }) || [];
        chordSummary = targets
          .filter((t) => t && t.key && !String(t.id || "").startsWith("@"))
          .map((t) => `${t.key} ${t.label}`)
          .join(" · ");
      } catch (_) {}
    }
    if (!chordSummary) {
      const fallbackKeys = {
        overview: "h",
        calendar: "a",
        studio: "c",
        library: "b",
        memos: "j",
        gallery: "g",
        bookmarks: "m",
        ecosystem: "l",
      };
      chordSummary = tabs
        .filter(([id]) => fallbackKeys[id])
        .map(([id, lbl]) => `${fallbackKeys[id]} ${lbl}`)
        .join(" · ");
    }

    const globalRows = [
      [modK, "Spotlight Command Palette"],
      ["/", "Inline Omni-Jump"],
    ];
    if (activeTabCount >= 2) {
      globalRows.push([`1 – ${Math.min(9, activeTabCount)}`, "Switch Studio tabs"]);
    }
    if (chordSummary) {
      globalRows.push(["g", `Go to… ${chordSummary}`]);
    }
    globalRows.push(
      ["n / c", "Quick Capture"],
      ["f", "Start or pause Focus Timer"],
      ["?", "Open / close shortcuts"]
    );

    const groups = [["global", "Global", globalRows]];

    if (spaceOn("calendar") || this.activeContext === "calendar") {
      groups.push([
        "calendar",
        "Agenda",
        [
          ["j / k", "Move task selection"],
          ["x", "Complete focused task"],
          ["e / ↵", "Open Task Inspector"],
          ["t", "Jump to Today"],
          ["[", "Hide / show Tasks side panel"],
          ["← / →", "Step Day / Week / Month / Year"],
        ],
      ]);
    }

    if (spaceOn("studio") || this.activeContext === "studio") {
      groups.push([
        "studio",
        _navSpaceLabel(s, "studio"),
        [
          ["j / k", "Move script selection"],
          ["e", "Open Script Inspector"],
          ["↵", "Open selected script"],
          [shiftEnter, "Script Peek / Teleprompter"],
        ],
      ]);
    }

    if (spaceOn("library") || this.activeContext === "reader") {
      groups.push([
        "reader",
        "EPUB Reader",
        [
          ["← / →", "Turn page / chapter"],
          ["Space", "Next 2-column spread"],
          ["a", "Typography & themes (Aa)"],
          ["t / c", "Contents / Chapter Note"],
          ["/", "Find in book"],
          ["b / l / q", "Bookmark / Listen / Quiet"],
        ],
      ]);
    }

    const grid = contentEl.createDiv({ cls: "at-kbd-grid" });
    for (const [key, title, rows] of groups) {
      const card = grid.createDiv({ cls: `at-kbd-group${this.activeContext === key ? " is-active" : ""}` });
      card.createDiv({ cls: "at-kbd-group-title", text: title });
      for (const [keys, desc] of rows) {
        const row = card.createDiv({ cls: "at-kbd-row" });
        row.createSpan({ cls: "at-kbd-desc", text: desc });
        const keyWrap = row.createSpan({ cls: "at-kbd-keys" });
        for (const part of keys.split(" / ")) {
          keyWrap.createEl("kbd", { text: part });
        }
      }
    }

    this._closed = false;
    setTimeout(() => {
      if (!this._closed) window.addEventListener("keydown", this._onKey);
    }, 0);
  }

  onClose() {
    this._closed = true;
    window.removeEventListener("keydown", this._onKey);
  }
}

class AtelierOnboardingModal extends Modal {
  constructor(app, plugin, view) {
    super(app);
    this.plugin = plugin;
    this.view = view;
    this.step = 0;
    this.draft = {
      greetingName: plugin.settings.greetingName || "",
      accentPreset: plugin.settings.accentPreset || "copper",
      workspaceArchetype: plugin.settings.workspaceArchetype || "creator",
    };
    // A layout can hide Homelab. Keep the integration choice shown in the last step.
    this.services = { showServerTab: Boolean(plugin.settings.showServerTab) };
    this.tour = false;
  }

  onOpen() {
    this.modalEl.addClass("at-onboard-shell");
    this.vaultChoice = this.app.vault.getMarkdownFiles().length ? "adopt" : "scaffold";
    this._onKey = (e) => {
      if (this._saving || e.altKey || e.ctrlKey || e.metaKey || e.target?.matches?.("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "ArrowLeft" && this.step > 0) this.step--;
      else if (e.key === "ArrowRight" && this.step < 2) this.step++;
      else return;
      e.preventDefault();
      e.stopPropagation();
      this.renderStep();
    };
    this.modalEl.addEventListener("keydown", this._onKey);
    this.renderStep();
  }

  _markDone() {
    const s = this.plugin.settings;
    s.onboardingCompleted = true;
    CORE.markSpaceGuidedSetupSeen(s, "overview");
  }

  async _finish() {
    if (this._saving) return;
    this._saving = true;
    const s = this.plugin.settings;
    const applyStyle = !s.onboardingCompleted || this.draft.workspaceArchetype !== s.workspaceArchetype;
    const before = { ...s };
    try {
      if (this.vaultChoice === "scaffold") await this.plugin.scaffoldStarterVault();
      if (applyStyle) {
        CORE.applyWorkspaceStyle(s, this.draft.workspaceArchetype, { scope: "full", recordUndo: true });
      }
      Object.assign(s, this.draft, this.services);
      this._markDone();
      await this.plugin.saveSettings();
    } catch (error) {
      Object.assign(s, before);
      this._saving = false;
      new Notice("Setup couldn’t finish. Check the vault and try again.");
      console.error("[atelier] Setup", error);
      return;
    }
    this._completedHandled = true;
    this.close();
    this.plugin.applyAtelierAppearance?.();
    if (applyStyle) {
      const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER);
      await Promise.all(leaves.map(leaf => leaf.view?.syncWorkspaceStyleState?.()));
    } else {
      await this.plugin.refreshOpenViews?.();
    }
    if (this.tour) this.plugin.startGuidedTour(this.view);
  }

  renderStep() {
    const s = this.draft;
    styleAtelierModal(this, s.accentPreset);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-onboard-modal");

    const prog = contentEl.createDiv({ cls: "at-ob-progress", attr: { "aria-hidden": "true" } });
    for (let i = 0; i < 3; i++) {
      prog.createDiv({ cls: `at-ob-pip${i <= this.step ? " filled" : ""}${i === this.step ? " current" : ""}` });
    }

    const body = contentEl.createDiv({ cls: "at-ob-body" });

    if (this.step === 0) {
      body.createSpan({ cls: "at-ob-kicker", text: "STEP 1 OF 3" });
      body.createEl("h2", { cls: "at-ob-title", text: "Welcome to Atelier" });
      const livePrev = body.createDiv({ cls: "at-ob-live-preview", attr: { "aria-hidden": "true" } });
      const prevTop = livePrev.createDiv({ cls: "at-ob-prev-bar" });
      const prevBrand = prevTop.createDiv({ cls: "at-ob-prev-brand" });
      prevBrand.createSpan({ cls: "at-ob-prev-dot" });
      prevBrand.createSpan({ cls: "at-ob-prev-word", text: "THE ATELIER" });
      const prevTabs = prevTop.createDiv({ cls: "at-ob-prev-tabs" });
      prevTabs.createSpan({ cls: "at-ob-prev-pill active", text: "Home" });
      prevTabs.createSpan({ cls: "at-ob-prev-pill", text: "Agenda" });
      prevTabs.createSpan({ cls: "at-ob-prev-pill", text: "Books" });
      prevTop.createSpan({ cls: "at-ob-prev-cta", text: "+ Capture" });
      const prevGreet = livePrev.createDiv({
        cls: "at-ob-prev-greet",
        text: s.greetingName ? `Good morning, ${s.greetingName}.` : "Good morning, Studio.",
      });

      const form = body.createDiv({ cls: "at-modal-form" });
      const nameLabel = form.createEl("label", { text: "Your name (optional)" });
      const nameInp = form.createEl("input", {
        type: "text",
        placeholder: "e.g., Alex",
        attr: { "aria-label": "Your name", autocomplete: "given-name" },
      });
      nameInp.value = s.greetingName;
      nameLabel.addEventListener("click", () => nameInp.focus());
      nameInp.addEventListener("input", () => {
        s.greetingName = nameInp.value.trim();
        prevGreet.setText(s.greetingName ? `Good morning, ${s.greetingName}.` : "Good morning, Studio.");
      });

      const accentLabel = form.createEl("label", { text: "Accent" });
      const swatches = form.createDiv({ cls: "at-ob-swatches" });
      const orderedPresets = [
        ["copper", "Copper"],
        ["gold", "Gold"],
        ["sage", "Sage"],
        ["mono", "Mono"],
        ["crimson", "Crimson"],
        ["cobalt", "Cobalt"],
        ["plum", "Plum"],
      ];
      const curAccentId = s.accentPreset === "obsidian" ? "mono" : String(s.accentPreset || "copper").toLowerCase();
      for (const [id, label] of orderedPresets) {
        const preset = ACCENT_PRESETS[id] || ACCENT_PRESETS.copper;
        const sw = swatches.createEl("button", {
          cls: `at-ob-swatch${curAccentId === id ? " active" : ""}`,
          attr: { type: "button", title: label, "data-accent-id": id, "aria-label": label, "aria-pressed": String(curAccentId === id) },
        });
        const dot = sw.createSpan({ cls: "at-ob-swatch-dot" });
        dot.style.background = preset.accent;
        sw.createSpan({ cls: "at-sr-only", text: label });
        if (curAccentId === id) accentLabel.setText("Accent · " + label);
        sw.addEventListener("click", () => {
          s.accentPreset = id;
          styleAtelierModal(this, id);
          accentLabel.setText("Accent · " + label);
          for (const option of swatches.children) {
            option.toggleClass("active", option === sw);
            option.setAttribute("aria-pressed", String(option === sw));
          }
        });
      }
      if (!window.matchMedia("(pointer: coarse)").matches) nameInp.focus();
    } else if (this.step === 1) {
      body.createSpan({ cls: "at-ob-kicker", text: "STEP 2 OF 3" });
      body.createEl("h2", { cls: "at-ob-title", text: "Choose a starting layout" });
      body.createDiv({ cls: "at-ob-sub", text: "You can switch layouts in Settings." });
      const cards = body.createDiv({ cls: "at-ob-grid at-ob-styles" });
      const archetypes = CORE.WORKSPACE_STYLES;
      const descriptions = {
        creator: "Scripts, boards and media",
        builder: "Weekly schedule and tasks",
        writer: "Drafts and reading",
        scholar: "Books and saved links",
        focus: "Day plan and habits",
        minimal: "Home, Agenda and Jots",
      };
      const curArch = String(s.workspaceArchetype || "creator").toLowerCase();
      for (const ar of archetypes) {
        const styleId = String(ar.id || "creator").toLowerCase();
        const active = curArch === styleId;
        const card = cards.createDiv({
          cls: `at-ob-card${active ? " active" : ""}`,
          attr: {
            role: "button",
            tabindex: "0",
            "aria-pressed": String(active),
            "data-style-id": styleId,
          },
        });

        const preview = card.createDiv({ cls: "at-ob-card-preview", attr: { "aria-hidden": "true" } });
        mountSvgMarkup(preview, CORE.buildWorkspaceStylePreviewSvg(styleId));
        const copy = card.createDiv({ cls: "at-ob-style-copy" });
        copy.createSpan({ cls: "at-ob-card-title", text: ar.name });
        copy.createDiv({ cls: "at-ob-card-desc", text: descriptions[styleId] || ar.role });
        const selectStyle = () => {
          s.workspaceArchetype = styleId;
          for (const option of cards.children) {
            option.toggleClass("active", option === card);
            option.setAttribute("aria-pressed", String(option === card));
          }
        };
        card.addEventListener("click", selectStyle);
        card.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            selectStyle();
          }
        });
      }
    } else {
      body.createSpan({ cls: "at-ob-kicker", text: "STEP 3 OF 3" });
      body.createEl("h2", { cls: "at-ob-title", text: "Set up your vault" });
      const choices = body.createDiv({ cls: "at-ob-grid single" });
      for (const [id, label, hint] of [
        ["adopt", "Use existing folders", "Read notes where they are."],
        ["scaffold", "Add starter folders and templates", "Add missing templates and a sample project if needed. Existing notes stay in place."],
      ]) {
        const selected = this.vaultChoice === id;
        const option = choices.createEl("label", { cls: "at-ob-card at-ob-folder" + (selected ? " active" : "") });
        const radio = option.createEl("input", { type: "radio", attr: { name: "atelier-folders", value: id } });
        radio.checked = selected;
        const copy = option.createSpan();
        copy.createSpan({ cls: "at-ob-card-title", text: label });
        copy.createSpan({ cls: "at-ob-card-desc", text: hint });
        radio.addEventListener("change", () => {
          this.vaultChoice = id;
          for (const row of choices.children) row.toggleClass("active", row === option);
          setFinishLabel();
        });
      }
      const integrations = body.createEl("details", { cls: "at-ob-integrations" });
      integrations.createEl("summary", { text: "Optional integrations" });
      for (const [key, title] of [
        ["enableNextcloudCalendar", "Calendar sync and reminders"],
        ["enableEmail", "Email triage"],
        ["showServerTab", "Homelab"],
      ]) {
        const row = integrations.createEl("label", { cls: "at-ob-check" });
        const checkbox = row.createEl("input", { type: "checkbox", attr: { "data-integration": key } });
        checkbox.checked = this.services[key] ?? Boolean(this.plugin.settings[key]);
        row.createSpan({ text: title });
        checkbox.addEventListener("change", () => { this.services[key] = checkbox.checked; });
      }
      const tour = body.createEl("label", { cls: "at-ob-check" });
      const check = tour.createEl("input", { type: "checkbox", attr: { "data-action": "tour-after-setup" } });
      check.checked = this.tour;
      check.addEventListener("change", () => { this.tour = check.checked; });
      tour.createSpan({ text: "Start a guided tour when I finish" });
    }

    const foot = contentEl.createDiv({ cls: "at-ob-foot" });
    const back = foot.createEl("button", {
      cls: this.step ? "at-action-btn" : "at-sec-link",
      text: this.step ? "← Back" : "Skip setup", attr: { type: "button" },
    });
    back.addEventListener("click", () => {
      if (this._saving) return;
      if (!this.step) return this.close();
      this.step--;
      this.renderStep();
    });
    const next = foot.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
    const setFinishLabel = () => next.setText(this.step < 2 ? "Continue →" :
      this.vaultChoice === "scaffold" ? "Create and open" : "Open Atelier");
    setFinishLabel();
    next.addEventListener("click", async () => {
      if (this.step < 2) {
        this.step++;
        this.renderStep();
      } else {
        next.disabled = back.disabled = true;
        await this._finish();
        next.disabled = back.disabled = false;
      }
    });
    if (this.step > 0 || window.matchMedia("(pointer: coarse)").matches) {
      const heading = body.querySelector("h2");
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  onClose() {
    this.modalEl.removeEventListener("keydown", this._onKey);
    if (this._completedHandled || this._saving) return;
    this._markDone();
    this.plugin.saveSettings().catch(err => console.error("[atelier] Setup", err));
    this.plugin.refreshOpenViews?.();
  }
}

class AtelierGuidedTour {
  constructor(view) {
    this.view = view;
    this.stepIdx = 0;
    this.overlayEl = null;
    this._onKey = (e) => {
      if (!this.overlayEl) return;
      const t = e.target;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.stop();
      } else if (!typing && e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        this.next();
      } else if (!typing && e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        this.prev();
      } else if (!typing && e.key === "Enter") {
        if (t && this.overlayEl.contains(t) && (t.tagName === "BUTTON" || t.tagName === "A")) return;
        e.preventDefault();
        e.stopPropagation();
        this.next();
      }
    };
    this._onResize = () => this.renderStep();
  }

  _resolveVisible(selector) {
    if (!selector) return null;
    const el = this.view.contentEl?.querySelector(selector) || document.querySelector(selector);
    if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return null;
    const cs = window.getComputedStyle?.(el);
    if (cs && (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05)) return null;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 ? el : null;
  }

  getSteps() {
    const s = this.view.plugin.settings;
    const raw = [
      {
        id: "spotlight",
        selector: ".at-search-wrap",
        title: `Jump anywhere with ${getAtModPlus()}K`,
        desc: "Search tasks, notes, scripts, books, or run any action from one quick command bar.",
      },
    ];
    if (s.showHomeTab !== false) {
      raw.push({
        id: "overview",
        selector: '.at-tab-btn[data-tour-tab="overview"]',
        title: "Bento Home & Adaptive Cover",
        desc: "Arrange resizable widgets with Customize, and let your Hero cover adapt by visit, schedule, time of day, or weather.",
      });
    }
    if (s.showAgendaTab !== false) {
      raw.push({
        id: "calendar",
        selector: '.at-tab-btn[data-tour-tab="calendar"]',
        title: "Agenda, Tasks & Habits",
        desc: "Switch Tasks, Day, Week, Month, and Habits — manage Sections inside Display or drag tasks straight onto your timeline.",
      });
    }
    if (s.showContentTab !== false) {
      raw.push({
        id: "studio",
        selector: '.at-tab-btn[data-tour-tab="studio"]',
        title: "Content Studio & Teleprompter",
        desc: "Track scripts from idea to publish, link storyboards, and read hands-free in the full-window Teleprompter stage.",
      });
    }
    if (s.showLibraryTab !== false) {
      raw.push({
        id: "library",
        selector: '.at-tab-btn[data-tour-tab="library"]',
        title: "Books, Reader & Highlights",
        desc: "Read EPUBs in calm spreads, filter or export highlights, and jot any quote by hand with + Quote.",
      });
    }
    raw.push({
      id: "settings",
      selector: ".at-cfg-btn",
      title: "Spaces, Covers & Settings",
      desc: "Everything stays local in plain Markdown. Toggle Spaces, tune cover modes, workday hours, and connectors anytime here.",
    });
    const filtered = raw.filter((st) => this._resolveVisible(st.selector) || st.id === "settings" || st.id === "spotlight");
    return filtered.length > 0 ? filtered : raw;
  }

  start() {
    this.stop();
    this.stepIdx = 0;
    this.overlayEl = document.body.createDiv({
      cls: "at-tour-overlay",
      attr: { role: "dialog", "aria-modal": "true", "aria-label": "Atelier Guided Tour" },
    });
    this.overlayEl.addEventListener("click", (e) => {
      if (e.target === this.overlayEl) this.stop();
    });
    window.addEventListener("keydown", this._onKey, true);
    window.addEventListener("resize", this._onResize);
    this.renderStep();
  }

  next() {
    const steps = this.getSteps();
    if (this.stepIdx + 1 >= steps.length) this.stop();
    else {
      this.stepIdx += 1;
      this.renderStep();
    }
  }

  prev() {
    if (this.stepIdx > 0) {
      this.stepIdx -= 1;
      this.renderStep();
    }
  }

  renderStep() {
    if (!this.overlayEl) return;
    const steps = this.getSteps();
    if (this.stepIdx >= steps.length) this.stepIdx = Math.max(0, steps.length - 1);
    const cur = steps[this.stepIdx];
    if (!cur) {
      this.stop();
      return;
    }
    this.overlayEl.empty();

    const target = this._resolveVisible(cur.selector);
    if (target) {
      const r0 = target.getBoundingClientRect();
      const vh0 = window.innerHeight || 800;
      const vw0 = window.innerWidth || 1280;
      if (r0.top < 8 || r0.bottom > vh0 - 8 || r0.left < 8 || r0.right > vw0 - 8) {
        try {
          target.scrollIntoView({ block: "nearest", inline: "nearest" });
        } catch (_) {}
      }
    }
    const rect = target ? target.getBoundingClientRect() : null;

    if (rect && rect.width > 0 && rect.height > 0) {
      const pad = 6;
      const ring = this.overlayEl.createDiv({ cls: "at-tour-ring" });
      ring.style.left = `${Math.max(4, rect.left - pad)}px`;
      ring.style.top = `${Math.max(4, rect.top - pad)}px`;
      ring.style.width = `${rect.width + pad * 2}px`;
      ring.style.height = `${rect.height + pad * 2}px`;
    }

    const card = this.overlayEl.createDiv({ cls: "at-tour-card", attr: { tabindex: "-1" } });
    const head = card.createDiv({ cls: "at-tour-head" });
    head.createSpan({ cls: "at-tour-step", text: `TOUR · ${this.stepIdx + 1} of ${steps.length}` });
    const skipB = head.createEl("button", { cls: "at-sec-link", text: "Skip", attr: { type: "button", "aria-label": "Skip tour" } });
    skipB.addEventListener("click", () => this.stop());

    card.createEl("h3", { cls: "at-tour-title", text: cur.title });
    card.createDiv({ cls: "at-tour-desc", text: cur.desc });

    const foot = card.createDiv({ cls: "at-tour-foot" });
    const dots = foot.createDiv({ cls: "at-tour-dots" });
    steps.forEach((_, i) => dots.createSpan({ cls: `at-tour-dot${i === this.stepIdx ? " active" : ""}` }));

    const btns = foot.createDiv({ cls: "at-top-actions" });
    if (this.stepIdx > 0) {
      const backB = btns.createEl("button", { cls: "at-action-btn", text: "Back", attr: { type: "button" } });
      backB.addEventListener("click", () => this.prev());
    }
    const nextB = btns.createEl("button", {
      cls: "at-action-btn accent",
      text: this.stepIdx + 1 >= steps.length ? "Done" : "Next →",
      attr: { type: "button" },
    });
    nextB.addEventListener("click", () => this.next());

    // Measure actual card dimensions and auto-flip cleanly (bottom/top/right/left) clamped inside viewport
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const cardW = Math.min(340, vw - 24);
    card.style.width = `${cardW}px`;
    const cardH = Math.min(card.offsetHeight || 210, vh - 24);
    let pos;
    if (typeof CORE !== "undefined" && typeof CORE.computeTourPopoverRect === "function") {
      pos = CORE.computeTourPopoverRect({
        targetRect: rect,
        cardW,
        cardH,
        vw,
        vh,
        prefer: "bottom",
        gap: 14,
        margin: 12,
        ringPad: 6,
      });
    } else {
      const left = rect ? Math.max(12, Math.min(vw - cardW - 12, rect.left + rect.width / 2 - cardW / 2)) : Math.round((vw - cardW) / 2);
      const top = rect ? Math.max(12, Math.min(vh - cardH - 12, rect.bottom + 14)) : Math.round(vh * 0.35);
      pos = { left, top, placement: "bottom" };
    }
    card.style.left = `${pos.left}px`;
    card.style.top = `${pos.top}px`;
    card.setAttribute("data-tour-placement", pos.placement || "bottom");
  }

  stop() {
    window.removeEventListener("keydown", this._onKey, true);
    window.removeEventListener("resize", this._onResize);
    if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
    }
    if (this.view?._activeTour === this) this.view._activeTour = null;
  }
}

class AtelierFocusOverlay {
  constructor(plugin) {
    this.plugin = plugin;
    this.overlayEl = null;
    this.showAdjust = false;
    this._onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      } else if (e.key === " " && !["INPUT", "TEXTAREA", "SELECT"].includes((e.target?.tagName || "").toUpperCase()) && !e.target?.isContentEditable) {
        e.preventDefault();
        e.stopPropagation();
        if (document.activeElement && this.overlayEl?.contains(document.activeElement) && document.activeElement.tagName === "BUTTON") {
          document.activeElement.blur();
        }
        this.plugin.toggleFocusTimer();
        this.sync();
      }
    };
  }

  open() {
    if (this.overlayEl) {
      this.sync();
      return;
    }
    this.showAdjust = false;
    const preset = ACCENT_PRESETS[this.plugin.settings.accentPreset] || ACCENT_PRESETS.copper;
    const ov = document.body.createDiv({ cls: "at-focus-overlay" });
    ov.style.setProperty("--at-accent", preset.accent);
    ov.style.setProperty("--at-accent-soft", preset.soft);
    ov.addEventListener("click", (e) => {
      if (e.target === ov) this.close();
    });
    this.overlayEl = ov;
    window.addEventListener("keydown", this._onKey, true);
    this.render();
    this.plugin.updateTimerDom();
  }

  render() {
    if (!this.overlayEl) return;
    const p = this.plugin;
    const ov = this.overlayEl;
    ov.empty();

    // Quiet corner minimize trigger — keeps the stage pure Zen without a boxed header bar
    const minBtn = ov.createEl("button", {
      cls: "at-focus-min-corner",
      text: "Minimize · Esc",
      attr: { type: "button" },
    });
    minBtn.addEventListener("click", () => this.close());

    const stage = ov.createDiv({ cls: "at-focus-stage at-focus-zen" });
    stage.createSpan({ cls: "at-focus-kicker", text: p.focusRunning ? "DEEP FOCUS" : "FOCUS PAUSED" });

    // Borderless Luminous SVG Countdown Ring (click to toggle duration picker)
    const ringWrap = stage.createDiv({
      cls: "at-focus-ring-wrap",
      attr: { title: "Click to adjust duration" },
    });
    const totalSec = Math.max(60, (p.focusTotalMinutes || p.settings.focusMinutes || 25) * 60);
    const pct = Math.max(0, Math.min(100, (p.focusSecondsLeft / totalSec) * 100));
    const m = String(Math.floor(p.focusSecondsLeft / 60)).padStart(2, "0");
    const s = String(p.focusSecondsLeft % 60).padStart(2, "0");
    mountSvgMarkup(ringWrap, CORE.buildSvgRing(pct, { size: 220, strokeWidth: 4.5, label: `${m}:${s}` }));
    ringWrap.addEventListener("click", () => {
      this.showAdjust = !this.showAdjust;
      this.render();
    });

    stage.createDiv({
      cls: "at-focus-stage-task",
      text: p.focusLabel || "Single-Task Focus",
    });

    const curMins = p.focusTotalMinutes || p.settings.focusMinutes || 25;
    const tf = p.settings?.timeFormat || "12h";
    const subLine = stage.createDiv({ cls: "at-focus-stage-sub-row" });
    if (p.focusTask?.startTime || p.focusTask?.timeLabel) {
      const slotDisp = p.focusTask.startTime
        ? CORE.formatTimeRangeDisplay(p.focusTask.startTime, p.focusTask.endTime || "", tf)
        : CORE.formatTimeRangeDisplay(p.focusTask.timeLabel, "", tf);
      subLine.createSpan({
        cls: "at-focus-stage-sub",
        text: `On Today's Calendar · ${slotDisp || p.focusTask.timeLabel || p.focusTask.startTime}`,
      });
    }
    const adjToggle = subLine.createEl("button", {
      cls: "at-focus-adj-toggle",
      attr: { type: "button", "aria-expanded": this.showAdjust ? "true" : "false" },
    });
    adjToggle.style.display = "inline-flex";
    adjToggle.style.alignItems = "center";
    adjToggle.style.gap = "5px";
    applyModalBtnIcon(
      adjToggle,
      "chevron-down",
      this.showAdjust ? "Hide duration" : `${curMins}m · Adjust`,
      { iconPos: "right", size: 11.5 }
    );
    if (this.showAdjust) {
      const ico = adjToggle.querySelector("svg");
      if (ico) ico.style.transform = "rotate(180deg)";
    }
    adjToggle.addEventListener("click", () => {
      adjToggle.blur();
      this.showAdjust = !this.showAdjust;
      this.render();
    });

    // Progressive disclosure duration row — hidden by default for a clean Zen stage
    if (this.showAdjust) {
      const durRow = stage.createDiv({ cls: "at-focus-dur-row" });
      for (const mins of [15, 25, 45, 60]) {
        const b = durRow.createEl("button", {
          cls: `at-mini-btn${curMins === mins ? " active" : " ghost"}`,
          text: `${mins}m`,
          attr: { type: "button" },
        });
        b.addEventListener("click", () => {
          p.setFocusDuration(mins);
          this.render();
        });
      }
      const plus5 = durRow.createEl("button", { cls: "at-mini-btn ghost", text: "+5m", attr: { type: "button" } });
      plus5.addEventListener("click", () => {
        p.extendFocusMinutes(5);
        this.render();
      });
      const customInp = durRow.createEl("input", {
        cls: "at-focus-custom-inp",
        type: "number",
        attr: { min: "1", max: "180", value: String(curMins), "aria-label": "Custom focus minutes" },
      });
      customInp.addEventListener("change", () => {
        const v = Math.max(1, Math.min(180, Math.round(Number(customInp.value) || 25)));
        p.setFocusDuration(v);
        this.render();
      });
    }

    // Minimal Primary Controls (only Start/Pause + optional Complete + quiet Reset)
    const ctrl = stage.createDiv({ cls: "at-focus-stage-controls" });
    const toggleB = ctrl.createEl("button", {
      cls: "at-btn primary",
      attr: { type: "button" },
    });
    applyModalBtnIcon(toggleB, p.focusRunning ? "pause" : "timer", p.focusRunning ? "Pause" : "Start", { size: p.focusRunning ? 13 : 14 });
    toggleB.addEventListener("click", () => {
      toggleB.blur();
      p.toggleFocusTimer();
      this.sync();
    });

    if (p.focusTask && p.focusView) {
      const doneB = ctrl.createEl("button", { cls: "at-btn", attr: { type: "button" } });
      applyModalBtnIcon(doneB, "check", "Complete", { size: 13 });
      doneB.addEventListener("click", async () => {
        const t = p.focusTask;
        const v = p.focusView;
        p.resetFocusTimer(true);
        this.close();
        await v.toggleTask(t);
      });
    }

    const resetB = ctrl.createEl("button", {
      cls: "at-focus-reset-link",
      text: "Reset",
      attr: { type: "button" },
    });
    resetB.addEventListener("click", () => {
      resetB.blur();
      p.resetFocusTimer();
      this.render();
    });
  }

  sync() {
    if (!this.overlayEl) return;
    const p = this.plugin;
    const ringWrap = this.overlayEl.querySelector(".at-focus-ring-wrap");
    if (ringWrap) {
      const totalSec = Math.max(60, (p.focusTotalMinutes || p.settings.focusMinutes || 25) * 60);
      const pct = Math.max(0, Math.min(100, (p.focusSecondsLeft / totalSec) * 100));
      const m = String(Math.floor(p.focusSecondsLeft / 60)).padStart(2, "0");
      const s = String(p.focusSecondsLeft % 60).padStart(2, "0");
      ringWrap.empty();
      mountSvgMarkup(ringWrap, CORE.buildSvgRing(pct, { size: 220, strokeWidth: 4.5, label: `${m}:${s}` }));
    }
    const kickerEl = this.overlayEl.querySelector(".at-focus-kicker");
    if (kickerEl) {
      kickerEl.setText(p.focusRunning ? "DEEP FOCUS" : "FOCUS PAUSED");
    }
    const toggleB = this.overlayEl.querySelector(".at-focus-stage-controls button.at-btn.primary");
    if (toggleB) {
      applyModalBtnIcon(toggleB, p.focusRunning ? "pause" : "timer", p.focusRunning ? "Pause" : "Start", { size: p.focusRunning ? 13 : 14 });
    }
  }

  close() {
    window.removeEventListener("keydown", this._onKey, true);
    if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
    }
    this.plugin.updateTimerDom();
  }
}

let _atSupportsDisplayTransition;
function atCanTransitionDisplay() {
  if (_atSupportsDisplayTransition !== undefined) return _atSupportsDisplayTransition;
  if (typeof window === "undefined" || !window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = "none";
  _atSupportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return _atSupportsDisplayTransition;
}

function atSupportsTopLayerExit() {
  return Boolean(typeof window !== "undefined" && window.CSS?.supports?.("overlay", "auto") && atCanTransitionDisplay());
}

function atBuildReminderRingEl(progressPct = 100, isNow = false) {
  const ns = "http://www.w3.org/2000/svg";
  const size = 86;
  const cx = size / 2;
  const cy = size / 2;
  const r = 38;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, Number(progressPct) || 0));
  const dashOffset = circ * (1 - clamped / 100);

  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "at-rem-ring-svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");

  const track = document.createElementNS(ns, "circle");
  track.setAttribute("class", "at-rem-ring-track");
  track.setAttribute("cx", String(cx));
  track.setAttribute("cy", String(cy));
  track.setAttribute("r", String(r));
  svg.appendChild(track);

  const arc = document.createElementNS(ns, "circle");
  arc.setAttribute("class", isNow ? "at-rem-ring-arc is-now" : "at-rem-ring-arc");
  arc.setAttribute("cx", String(cx));
  arc.setAttribute("cy", String(cy));
  arc.setAttribute("r", String(r));
  arc.setAttribute("stroke-dasharray", circ.toFixed(2));
  arc.setAttribute("stroke-dashoffset", dashOffset.toFixed(2));
  arc.setAttribute("transform", `rotate(-90 ${cx} ${cy})`);
  svg.appendChild(arc);

  return svg;
}

class AtelierReminderOverlay {
  constructor(plugin) {
    this.plugin = plugin;
    this.queue = [];
    this.activeIdx = 0;
    this.mode = "closed"; // "closed" | "zen" | "pill"
    this.showSnoozePresets = false;
    this.dialogEl = null;
    this.pillHostEl = null;
    this.liveRegionEl = null;
    this._tickInterval = null;
    this._closingZen = false;
    this._pillLeaveTimer = null;
    this._onZenKey = (e) => {
      if (!this.dialogEl || !this.dialogEl.open) return;
      const tag = (e.target?.tagName || "").toUpperCase();
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag) || e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key;
      if (key === "s" || key === "S") {
        e.preventDefault();
        e.stopPropagation();
        this._handleSnooze(5);
      } else if (key === "m" || key === "M") {
        e.preventDefault();
        e.stopPropagation();
        this.minimizeToPill();
      } else if (key === "f" || key === "F") {
        e.preventDefault();
        e.stopPropagation();
        this._handleStartFocus();
      } else if (key === "ArrowRight" && this.queue.length > 1) {
        e.preventDefault();
        this.activeIdx = (this.activeIdx + 1) % this.queue.length;
        this.showSnoozePresets = false;
        this._renderZenContent();
      } else if (key === "ArrowLeft" && this.queue.length > 1) {
        e.preventDefault();
        this.activeIdx = (this.activeIdx - 1 + this.queue.length) % this.queue.length;
        this.showSnoozePresets = false;
        this._renderZenContent();
      }
    };
  }

  getActiveAlert() {
    if (!this.queue.length) return null;
    if (this.activeIdx < 0 || this.activeIdx >= this.queue.length) this.activeIdx = 0;
    return this.queue[this.activeIdx] || null;
  }

  isOpen() {
    return this.mode !== "closed" && this.queue.length > 0;
  }

  _nowMin() {
    if (typeof window !== "undefined" && typeof window.moment === "function") {
      const m = window.moment();
      return m.hour() * 60 + m.minute();
    }
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }

  _resolveTint(alert) {
    const preset = ACCENT_PRESETS[this.plugin?.settings?.accentPreset] || ACCENT_PRESETS.copper;
    const itemColor =
      alert?.color && typeof CORE.normalizeTaskColor === "function"
        ? CORE.normalizeTaskColor(alert.color)
        : String(alert?.color || "").trim();
    return {
      accent: preset.accent,
      soft: preset.soft,
      tint: itemColor || preset.accent,
    };
  }

  _announce(alert, meta) {
    if (typeof document === "undefined" || !document.body || !alert) return;
    const text = `${meta.kicker}. ${alert.title}${meta.timeSummary ? `. ${meta.timeSummary}` : ""}. Actions available`;
    try {
      if (typeof document.ariaNotify === "function") {
        document.ariaNotify(text);
        return;
      }
    } catch (_) {}
    if (!this.liveRegionEl || !this.liveRegionEl.isConnected) {
      const lr = document.createElement("div");
      lr.className = "at-sr-only at-rem-live-region";
      lr.setAttribute("aria-live", "polite");
      lr.setAttribute("aria-atomic", "true");
      document.body.appendChild(lr);
      this.liveRegionEl = lr;
    }
    this.liveRegionEl.textContent = "";
    setTimeout(() => {
      if (this.liveRegionEl && this.liveRegionEl.isConnected) {
        this.liveRegionEl.textContent = text;
      }
    }, 30);
  }

  _ensureTick() {
    if (this._tickInterval) return;
    this._tickInterval = setInterval(() => {
      if (!this.isOpen()) {
        this._stopTick();
        return;
      }
      this.syncLiveClock();
    }, 15000);
  }

  _stopTick() {
    if (this._tickInterval) {
      clearInterval(this._tickInterval);
      this._tickInterval = null;
    }
  }

  enqueue(alert, opts = {}) {
    if (!alert || typeof document === "undefined" || !document.body) return;
    const incomingKey = alert.itemKey || alert.key || alert.title;
    const existingIdx = this.queue.findIndex((q) => (q.itemKey || q.key || q.title) === incomingKey);
    if (existingIdx >= 0) {
      this.queue[existingIdx] = Object.assign({}, this.queue[existingIdx], alert);
      this.activeIdx = existingIdx;
    } else {
      this.queue.unshift(alert);
      this.activeIdx = 0;
    }
    this.showSnoozePresets = false;

    const desiredMode = opts.forceMode || this._chooseArrivalMode();
    if (desiredMode === "pill") {
      this._openPill(alert);
    } else {
      this._openZen(alert);
    }
    this._ensureTick();
  }

  _chooseArrivalMode() {
    const pref = String(this.plugin?.settings?.reminderPresentation || "zen").toLowerCase();
    if (pref === "pill") return "pill";
    const otherModalOpen = Boolean(
      document.querySelector(".modal-container, dialog[open]:not(.at-reminder-overlay)")
    );
    if (otherModalOpen) return "pill";
    if (pref === "zen-always") return "zen";
    // Auto-soften to whisper capsule while actively focusing or mid-keystroke
    const inFocus = Boolean(
      this.plugin?.focusRunning ||
        this.plugin?._focusOverlay?.overlayEl ||
        document.querySelector(".at-focus-overlay")
    );
    if (inFocus) return "pill";
    const typedRecently =
      typeof this.plugin?._lastUserTypeAt === "number" && Date.now() - this.plugin._lastUserTypeAt < 2500;
    if (typedRecently) return "pill";
    if (document.querySelector(".at-chord-hud.is-on")) return "pill";
    return "zen";
  }

  _openZen(alert) {
    this._hidePillImmediate();
    try {
      window.dispatchEvent(new CustomEvent("atelier:dismiss-chord"));
    } catch (_) {}
    const cur = alert || this.getActiveAlert();
    if (!cur) return;
    this.mode = "zen";
    this._closingZen = false;
    const { accent, soft, tint } = this._resolveTint(cur);

    if (!this.dialogEl || !this.dialogEl.isConnected) {
      const dlg = document.createElement("dialog");
      dlg.className = "at-reminder-overlay";
      dlg.setAttribute("closedby", "any");
      dlg.setAttribute("aria-labelledby", "at-rem-title");
      dlg.style.setProperty("--at-accent", accent);
      dlg.style.setProperty("--at-accent-soft", soft);
      dlg.style.setProperty("--at-rem-tint", tint);

      // Route Esc & close requests through smooth exit transition
      dlg.addEventListener("cancel", (e) => {
        e.preventDefault();
        this._handleDismissCurrent();
      });

      // Fallback light-dismiss for engines without HTMLDialogElement.prototype.closedBy
      if (typeof HTMLDialogElement === "undefined" || !("closedBy" in HTMLDialogElement.prototype)) {
        const isOutside = (ev) => {
          const r = dlg.getBoundingClientRect();
          return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
        };
        let pressedOutside = false;
        dlg.addEventListener("pointerdown", (ev) => {
          pressedOutside = isOutside(ev);
        });
        dlg.addEventListener("pointerup", (ev) => {
          if (pressedOutside && isOutside(ev)) {
            pressedOutside = false;
            this._handleDismissCurrent();
          }
        });
      }

      dlg.addEventListener("close", () => {
        dlg.returnValue = "";
        if (this.mode === "zen" && !this._closingZen) {
          // Native closedby="any" backdrop dismiss fired close() directly
          this._finishDismissAfterNativeClose();
        }
      });

      document.body.appendChild(dlg);
      this.dialogEl = dlg;
    } else {
      this.dialogEl.removeAttribute("data-closing");
      this.dialogEl.style.setProperty("--at-accent", accent);
      this.dialogEl.style.setProperty("--at-accent-soft", soft);
      this.dialogEl.style.setProperty("--at-rem-tint", tint);
    }

    document.documentElement.style.setProperty("--at-rem-backdrop-tint", tint);
    this._renderZenContent();

    if (!this.dialogEl.open) {
      try {
        if (typeof this.dialogEl.showModal === "function") {
          this.dialogEl.showModal();
        } else {
          this.dialogEl.setAttribute("open", "");
        }
      } catch (_) {
        this.dialogEl.setAttribute("open", "");
      }
    }

    window.removeEventListener("keydown", this._onZenKey, true);
    window.addEventListener("keydown", this._onZenKey, true);
    this.plugin?.emitReminderBridgeEvent?.("open", cur);
  }

  _renderZenContent() {
    const dlg = this.dialogEl;
    const alert = this.getActiveAlert();
    if (!dlg || !alert) return;

    const tf = this.plugin?.settings?.timeFormat || "12h";
    const meta = CORE.buildReminderDisplayMeta(alert, this._nowMin(), tf);
    const { accent, soft, tint } = this._resolveTint(alert);
    dlg.style.setProperty("--at-accent", accent);
    dlg.style.setProperty("--at-accent-soft", soft);
    dlg.style.setProperty("--at-rem-tint", tint);
    document.documentElement.style.setProperty("--at-rem-backdrop-tint", tint);

    dlg.textContent = "";

    const stage = dlg.createDiv({ cls: "at-reminder-stage" });

    // Quiet icon-only corner controls (zero label noise; pager only when queued)
    const topBar = stage.createDiv({ cls: "at-rem-stage-top" });
    if (this.queue.length > 1) {
      const pager = topBar.createDiv({ cls: "at-rem-pager" });
      const prevB = pager.createEl("button", {
        cls: "at-rem-icon-btn",
        attr: { type: "button", "aria-label": "Previous reminder", title: "Previous" },
      });
      mountAtIcon(prevB, "chevron-left", { size: 12 });
      prevB.addEventListener("click", () => {
        this.activeIdx = (this.activeIdx - 1 + this.queue.length) % this.queue.length;
        this.showSnoozePresets = false;
        this._renderZenContent();
      });
      pager.createSpan({ cls: "at-rem-pager-count", text: `${this.activeIdx + 1}/${this.queue.length}` });
      const nextB = pager.createEl("button", {
        cls: "at-rem-icon-btn",
        attr: { type: "button", "aria-label": "Next reminder", title: "Next" },
      });
      mountAtIcon(nextB, "chevron-right", { size: 12 });
      nextB.addEventListener("click", () => {
        this.activeIdx = (this.activeIdx + 1) % this.queue.length;
        this.showSnoozePresets = false;
        this._renderZenContent();
      });
    } else {
      topBar.createSpan({ cls: "at-rem-spacer", attr: { "aria-hidden": "true" } });
    }

    const cornerActs = topBar.createDiv({ cls: "at-rem-corner-acts" });
    const minBtn = cornerActs.createEl("button", {
      cls: "at-rem-icon-btn",
      attr: { type: "button", "data-action": "minimize-reminder", "aria-label": "Minimize to pill", title: "Minimize (M)" },
    });
    mountAtIcon(minBtn, "collapse", { size: 12.5 });
    minBtn.addEventListener("click", () => this.minimizeToPill());

    const escBtn = cornerActs.createEl("button", {
      cls: "at-rem-icon-btn",
      attr: { type: "button", "data-action": "dismiss-reminder", "aria-label": "Dismiss reminder", title: "Dismiss (Esc)" },
    });
    mountAtIcon(escBtn, "close", { size: 12.5 });
    escBtn.addEventListener("click", () => this._handleDismissCurrent());

    // Luminous Architectural Temporal Emblem (hairline ring + bell/clock)
    const emblem = stage.createDiv({ cls: `at-rem-emblem${meta.isNow ? " is-now" : ""}` });
    emblem.appendChild(atBuildReminderRingEl(meta.progressPct, meta.isNow));
    const icoWrap = emblem.createSpan({ cls: "at-rem-emblem-ico", attr: { "aria-hidden": "true" } });
    mountAtIcon(icoWrap, meta.isNow ? "clock" : "bell", { size: 21, accent: true });

    // Single-phrase tabular kicker ("IN 10 MIN" / "STARTING NOW")
    stage.createDiv({ cls: `at-rem-kicker${meta.isNow ? " is-now" : ""}`, text: meta.kicker });

    // Level-1 Editorial Serif Title
    const titleEl = stage.createEl("h1", {
      cls: "at-rem-title",
      text: alert.title || "Reminder",
      attr: { id: "at-rem-title" },
    });
    if (alert.isPreview) {
      titleEl.dataset.preview = "1";
    }

    // Single Whisper Typographic Context Line (zero bordered pill clutter; click time to jump to Calendar)
    const metaRow = stage.createDiv({ cls: "at-rem-meta-line" });
    const metaPieces = [];
    if (meta.timeRange) {
      const timeBtn = metaRow.createEl("button", {
        cls: "at-rem-meta-time-btn",
        text: meta.timeRange,
        attr: { type: "button", "data-action": "reminder-open-calendar", title: "Open in Calendar" },
      });
      timeBtn.addEventListener("click", () => this._handleOpenCalendar());
      metaPieces.push(timeBtn);
    }
    if (meta.sourceLabel) {
      if (metaPieces.length > 0) metaRow.createSpan({ cls: "at-rem-meta-sep", text: "·", attr: { "aria-hidden": "true" } });
      const srcEl = metaRow.createSpan({ cls: "at-rem-meta-source" });
      const dot = srcEl.createSpan({ cls: "at-rem-source-dot", attr: { "aria-hidden": "true" } });
      dot.style.background = tint;
      srcEl.createSpan({ text: meta.sourceLabel });
      metaPieces.push(srcEl);
    }
    if (alert.priority === "high") {
      if (metaPieces.length > 0) metaRow.createSpan({ cls: "at-rem-meta-sep", text: "·", attr: { "aria-hidden": "true" } });
      metaRow.createSpan({ cls: "at-rem-meta-priority", text: "Priority" });
      metaPieces.push(true);
    }

    if (alert.note) {
      stage.createDiv({ cls: "at-rem-note", text: alert.note });
    }

    // Streamlined Single-Row Actions — Strictly ONE primary button + 2 calm controls
    const actions = stage.createDiv({ cls: "at-rem-actions" });

    if (alert.kind === "task") {
      const focusBtn = actions.createEl("button", {
        cls: "at-btn primary at-rem-primary-btn",
        attr: { type: "button", "data-action": "reminder-start-focus", autofocus: "" },
      });
      applyModalBtnIcon(focusBtn, "timer", "Focus", { size: 13.5 });
      focusBtn.addEventListener("click", () => this._handleStartFocus());

      if (alert.taskRef && !alert.isPreview) {
        const doneBtn = actions.createEl("button", {
          cls: "at-btn at-rem-sec-btn",
          attr: { type: "button", "data-action": "reminder-complete" },
        });
        applyModalBtnIcon(doneBtn, "check", "Done", { size: 13 });
        doneBtn.addEventListener("click", () => this._handleCompleteTask());
      }
    } else {
      const ackBtn = actions.createEl("button", {
        cls: "at-btn primary at-rem-primary-btn",
        attr: { type: "button", "data-action": "reminder-acknowledge", autofocus: "" },
      });
      const meeting = atelierInviteLinks(alert.eventRef).find(link => link.provider);
      applyModalBtnIcon(ackBtn, meeting ? "video" : "check", meeting ? "Join " + meeting.provider : "Got it", { size: 13.5 });
      ackBtn.addEventListener("click", () => {
        if (meeting) atelierOpenInvite(meeting);
        this._handleDismissCurrent();
      });

      const focusBtn = actions.createEl("button", {
        cls: "at-btn at-rem-sec-btn",
        attr: { type: "button", "data-action": "reminder-start-focus" },
      });
      applyModalBtnIcon(focusBtn, "timer", "Focus", { size: 13 });
      focusBtn.addEventListener("click", () => this._handleStartFocus());
    }

    // Clean single Snooze toggle (reveals 5m · 10m · 15m · 30m cleanly below; S key instant-snoozes 5m)
    const snzToggle = actions.createEl("button", {
      cls: `at-btn at-rem-sec-btn at-rem-snz-toggle${this.showSnoozePresets ? " is-open" : ""}`,
      attr: {
        type: "button",
        "data-action": "reminder-snooze-toggle",
        "aria-expanded": this.showSnoozePresets ? "true" : "false",
        title: "Snooze reminder (S for 5m)",
      },
    });
    applyModalBtnIcon(snzToggle, "chevron-down", "Snooze", { iconPos: "right", size: 11 });
    snzToggle.addEventListener("click", () => {
      this.showSnoozePresets = !this.showSnoozePresets;
      this._renderZenContent();
    });

    // Progressive disclosure Snooze preset tray directly beneath
    if (this.showSnoozePresets) {
      const snzRow = stage.createDiv({ cls: "at-rem-snooze-row" });
      for (const mins of [5, 10, 15, 30]) {
        const b = snzRow.createEl("button", {
          cls: "at-mini-btn ghost",
          text: `${mins}m`,
          attr: { type: "button", "data-snooze-min": String(mins) },
        });
        b.addEventListener("click", () => this._handleSnooze(mins));
      }
    }
  }

  _openPill(alert) {
    const cur = alert || this.getActiveAlert();
    if (!cur || typeof document === "undefined" || !document.body) return;
    if (this._pillLeaveTimer) {
      clearTimeout(this._pillLeaveTimer);
      this._pillLeaveTimer = null;
    }
    this.mode = "pill";

    if (!this.pillHostEl || !this.pillHostEl.isConnected) {
      const host = document.createElement("div");
      host.className = "at-reminder-pill-host";
      host.setAttribute("role", "region");
      host.setAttribute("aria-label", "Calendar Reminders");
      if (typeof HTMLElement !== "undefined" && Object.prototype.hasOwnProperty.call(HTMLElement.prototype, "popover")) {
        host.setAttribute("popover", "manual");
      }
      document.body.appendChild(host);
      this.pillHostEl = host;
    }

    this._renderPillContent();

    this.pillHostEl.classList.remove("is-leaving");
    if (typeof this.pillHostEl.showPopover === "function" && this.pillHostEl.hasAttribute("popover")) {
      try {
        if (!this.pillHostEl.matches(":popover-open")) {
          this.pillHostEl.showPopover();
        }
      } catch (_) {}
    }
    this.pillHostEl.classList.add("is-visible");
    document.body.classList.add("at-reminder-pill-open");
    const syncChord = () => {
      try {
        window.dispatchEvent(new CustomEvent("atelier:reposition-chord"));
      } catch (_) {}
    };
    syncChord();
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(syncChord);

    const tf = this.plugin?.settings?.timeFormat || "12h";
    const meta = CORE.buildReminderDisplayMeta(cur, this._nowMin(), tf);
    this._announce(cur, meta);
    this.plugin?.emitReminderBridgeEvent?.("pill", cur);
  }

  _renderPillContent() {
    const host = this.pillHostEl;
    const alert = this.getActiveAlert();
    if (!host || !alert) return;

    const tf = this.plugin?.settings?.timeFormat || "12h";
    const meta = CORE.buildReminderDisplayMeta(alert, this._nowMin(), tf);
    const { accent, soft, tint } = this._resolveTint(alert);

    host.style.setProperty("--at-accent", accent);
    host.style.setProperty("--at-accent-soft", soft);
    host.style.setProperty("--at-rem-tint", tint);
    host.textContent = "";

    const pill = host.createDiv({ cls: `at-reminder-pill${meta.isNow ? " is-now" : ""}` });

    const lead = pill.createDiv({
      cls: "at-rp-lead",
      attr: { "data-action": "pill-expand", title: meta.timeRange ? `${meta.timeRange} · Click to expand` : "Expand" },
    });
    const dot = lead.createSpan({ cls: "at-rp-dot", attr: { "aria-hidden": "true" } });
    dot.style.background = tint;
    lead.createSpan({ cls: "at-rp-kicker", text: meta.pillKicker });
    lead.createSpan({ cls: "at-rp-sep", text: "·", attr: { "aria-hidden": "true" } });
    lead.createSpan({ cls: "at-rp-title", text: alert.title || "Reminder" });
    if (this.queue.length > 1) {
      lead.createSpan({ cls: "at-rp-more-badge", text: `+${this.queue.length - 1}` });
    }
    lead.addEventListener("click", () => this.expandFromPill());

    const acts = pill.createDiv({ cls: "at-rp-actions" });
    const meeting = atelierInviteLinks(alert.eventRef).find(link => link.provider);
    if (meeting) {
      const join = acts.createEl("button", { cls: "at-rp-btn accent", text: "Join", attr: { type: "button", title: "Join " + meeting.provider } });
      join.onclick = e => { e.stopPropagation(); atelierOpenInvite(meeting); this._handleDismissCurrent(); };
    }
    const focusB = acts.createEl("button", {
      cls: "at-rp-btn accent",
      text: "Focus",
      attr: { type: "button", "data-action": "pill-focus", title: "Start Focus" },
    });
    if (meeting) focusB.remove();
    focusB.addEventListener("click", (e) => {
      e.stopPropagation();
      this._handleStartFocus();
    });

    const snzB = acts.createEl("button", {
      cls: "at-rp-btn",
      text: "+5m",
      attr: { type: "button", "data-action": "pill-snooze-5", title: "Snooze 5m" },
    });
    snzB.addEventListener("click", (e) => {
      e.stopPropagation();
      this._handleSnooze(5);
    });

    const closeB = acts.createEl("button", {
      cls: "at-rp-btn ghost",
      attr: { type: "button", "data-action": "pill-dismiss", "aria-label": "Dismiss reminder", title: "Dismiss" },
    });
    mountAtIcon(closeB, "close", { size: 11.5 });
    closeB.addEventListener("click", (e) => {
      e.stopPropagation();
      this._handleDismissCurrent();
    });
  }

  syncLiveClock() {
    const alert = this.getActiveAlert();
    if (!alert) return;
    const tf = this.plugin?.settings?.timeFormat || "12h";
    const meta = CORE.buildReminderDisplayMeta(alert, this._nowMin(), tf);
    if (this.mode === "zen" && this.dialogEl?.open) {
      const kickerEl = this.dialogEl.querySelector(".at-rem-kicker");
      if (kickerEl) {
        kickerEl.textContent = meta.kicker;
        kickerEl.classList.toggle("is-now", meta.isNow);
      }
      const emblemEl = this.dialogEl.querySelector(".at-rem-emblem");
      if (emblemEl) {
        emblemEl.classList.toggle("is-now", meta.isNow);
        const oldRing = emblemEl.querySelector(".at-rem-ring-svg");
        if (oldRing) oldRing.replaceWith(atBuildReminderRingEl(meta.progressPct, meta.isNow));
      }
    } else if (this.mode === "pill" && this.pillHostEl?.isConnected) {
      const kEl = this.pillHostEl.querySelector(".at-rp-kicker");
      if (kEl) kEl.textContent = meta.pillKicker;
      const pEl = this.pillHostEl.querySelector(".at-reminder-pill");
      if (pEl) pEl.classList.toggle("is-now", meta.isNow);
    }
  }

  async minimizeToPill() {
    const alert = this.getActiveAlert();
    if (!alert) return;
    await this._closeZenElement();
    this._openPill(alert);
    this.plugin?.emitReminderBridgeEvent?.("minimize", alert);
  }

  expandFromPill() {
    const alert = this.getActiveAlert();
    if (!alert) return;
    this._hidePillImmediate();
    this._openZen(alert);
  }

  async _closeZenElement() {
    window.removeEventListener("keydown", this._onZenKey, true);
    const dlg = this.dialogEl;
    if (!dlg) return;
    this._closingZen = true;
    try {
      if (dlg.open) {
        if (!atSupportsTopLayerExit()) {
          dlg.setAttribute("data-closing", "");
          const anims = typeof dlg.getAnimations === "function" ? dlg.getAnimations({ subtree: true }) : [];
          if (anims.length > 0) {
            await Promise.race([
              Promise.allSettled(anims.map((a) => a.finished)),
              new Promise((r) => setTimeout(r, 260)),
            ]);
          }
          dlg.removeAttribute("data-closing");
          if (dlg.open && typeof dlg.close === "function") dlg.close();
          else dlg.removeAttribute("open");
        } else {
          if (typeof dlg.close === "function") dlg.close();
          else dlg.removeAttribute("open");
          await new Promise((r) => setTimeout(r, 210));
        }
      }
    } catch (_) {}
    if (this.dialogEl === dlg) {
      dlg.remove();
      this.dialogEl = null;
    }
    this._closingZen = false;
  }

  _hidePillImmediate() {
    if (this._pillLeaveTimer) {
      clearTimeout(this._pillLeaveTimer);
      this._pillLeaveTimer = null;
    }
    if (this.pillHostEl) {
      try {
        if (typeof this.pillHostEl.hidePopover === "function" && this.pillHostEl.matches(":popover-open")) {
          this.pillHostEl.hidePopover();
        }
      } catch (_) {}
      this.pillHostEl.remove();
      this.pillHostEl = null;
    }
    if (typeof document !== "undefined") {
      document.body?.classList?.remove("at-reminder-pill-open");
      try {
        window.dispatchEvent(new CustomEvent("atelier:reposition-chord"));
      } catch (_) {}
    }
  }

  _hidePillSmooth() {
    const host = this.pillHostEl;
    if (!host) return;
    host.classList.remove("is-visible");
    host.classList.add("is-leaving");
    if (typeof document !== "undefined") {
      document.body?.classList?.remove("at-reminder-pill-open");
      try {
        window.dispatchEvent(new CustomEvent("atelier:reposition-chord"));
      } catch (_) {}
    }
    if (this._pillLeaveTimer) clearTimeout(this._pillLeaveTimer);
    this._pillLeaveTimer = setTimeout(() => {
      this._pillLeaveTimer = null;
      if (this.pillHostEl === host) {
        this._hidePillImmediate();
      }
    }, 200);
  }

  _finishDismissAfterNativeClose() {
    const cur = this.getActiveAlert();
    window.removeEventListener("keydown", this._onZenKey, true);
    if (cur) {
      this.queue.splice(this.activeIdx, 1);
      this.plugin?.emitReminderBridgeEvent?.("dismiss", cur);
    }
    if (this.dialogEl) {
      const dlg = this.dialogEl;
      this.dialogEl = null;
      setTimeout(() => dlg.remove(), 220);
    }
    if (this.queue.length > 0) {
      this.activeIdx = Math.min(this.activeIdx, this.queue.length - 1);
      this.showSnoozePresets = false;
      setTimeout(() => this._openZen(this.getActiveAlert()), 80);
    } else {
      this.mode = "closed";
      this._stopTick();
    }
  }

  async _advanceOrClose(reason = "dismiss", actedAlert = null) {
    const idx = actedAlert ? this.queue.indexOf(actedAlert) : this.activeIdx;
    if (idx >= 0) this.queue.splice(idx, 1);
    this.showSnoozePresets = false;

    if (this.queue.length > 0) {
      this.activeIdx = Math.min(Math.max(0, this.activeIdx), this.queue.length - 1);
      if (this.mode === "zen") {
        this._renderZenContent();
      } else if (this.mode === "pill") {
        this._renderPillContent();
      }
      return;
    }

    const prevMode = this.mode;
    this.mode = "closed";
    this._stopTick();
    if (prevMode === "zen") {
      await this._closeZenElement();
    } else if (prevMode === "pill") {
      this._hidePillSmooth();
    }
    if (actedAlert) {
      this.plugin?.emitReminderBridgeEvent?.(reason, actedAlert);
    }
  }

  async _handleDismissCurrent() {
    const cur = this.getActiveAlert();
    if (!cur) {
      await this.closeAll();
      return;
    }
    await this._advanceOrClose("dismiss", cur);
  }

  async _handleSnooze(mins = 5) {
    const cur = this.getActiveAlert();
    if (!cur) return;
    this.plugin?.snoozeCalendarReminder?.(cur, mins);
    await this._advanceOrClose("snooze", cur);
  }

  async _handleStartFocus() {
    const cur = this.getActiveAlert();
    if (!cur) return;
    await this._advanceOrClose("focus", cur);
    await this.plugin?.startFocusFromReminder?.(cur);
  }

  async _handleCompleteTask() {
    const cur = this.getActiveAlert();
    if (!cur) return;
    await this._advanceOrClose("complete", cur);
    await this.plugin?.completeReminderTask?.(cur);
  }

  async _handleOpenCalendar() {
    const cur = this.getActiveAlert();
    if (!cur) return;
    await this._advanceOrClose("open-calendar", cur);
    await this.plugin?.openReminderInCalendar?.(cur);
  }

  async closeAll() {
    this.queue = [];
    this.activeIdx = 0;
    this.showSnoozePresets = false;
    this.mode = "closed";
    this._stopTick();
    await this._closeZenElement();
    this._hidePillImmediate();
    if (this.liveRegionEl) {
      this.liveRegionEl.remove();
      this.liveRegionEl = null;
    }
    if (typeof document !== "undefined") {
      document.documentElement.style.removeProperty("--at-rem-backdrop-tint");
      document.body?.classList?.remove("at-reminder-pill-open");
    }
  }
}

/* ==========================================================================
   UPDATES, WHAT'S NEW (CHANGELOG) & SAFE OPT-IN OTA CHECK MODAL
   ========================================================================== */
class AtelierUpdatesModal extends Modal {
  constructor(app, plugin, initialState = null) {
    super(app);
    this.plugin = plugin;
    this._state = initialState;
    this._busy = false;
  }

  onOpen() {
    this._render();
    const curVer = String(this.plugin?.manifest?.version || "1.0.0");
    if (this.plugin?.settings && this.plugin.settings.lastSeenChangelogVersion !== curVer) {
      this.plugin.settings.lastSeenChangelogVersion = curVer;
      this.plugin.saveSettings?.().catch?.(() => {});
    }
  }

  _render() {
    const { contentEl, modalEl } = this;
    contentEl.empty();
    styleAtelierModal(this, this.plugin?.settings?.accentPreset || "copper");
    if (modalEl) modalEl.addClass("at-updates-modal");

    const curVer = String(this.plugin?.manifest?.version || "1.0.0");

    const head = contentEl.createDiv({ cls: "at-panel-head at-modal-head" });
    head.createEl("h2", { text: "Atelier Updates & What's New" });
    head.createSpan({ cls: "at-panel-meta", text: `v${curVer} · Community` });

    contentEl.createEl("a", { text:"View releases on GitHub", attr: {
      href:"https://github.com/ira-koze/atelier-home/releases", target:"_blank", rel:"noopener noreferrer"
    }});
    const clWrap = contentEl.createDiv({ cls: "at-upd-cl-list" });
    for (const rel of Array.isArray(ATELIER_CHANGELOG) ? ATELIER_CHANGELOG : []) {
      const card = clWrap.createDiv({ cls: "at-upd-cl-card" });
      const ch = card.createDiv({ cls: "at-upd-cl-head" });
      ch.createSpan({ cls: "at-upd-cl-ver", text: `v${rel.version}` });
      ch.createSpan({ cls: "at-upd-cl-title", text: rel.title });
      ch.createSpan({ cls: "at-upd-cl-date", text: rel.date });
      const ul = card.createEl("ul", { cls: "at-upd-cl-items" });
      for (const line of rel.items || []) ul.createEl("li", { text: line });
    }
  }
}
