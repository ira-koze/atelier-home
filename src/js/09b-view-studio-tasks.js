/**
 * ============================================================================
 * THE ATELIER — Native Tasks Space (09b-view-studio-tasks.js)
 * ============================================================================
 *
 * Responsibility:
 *   Owns the full Native Tasks Space experience: Tasks sidebar & smart views,
 *   < Project > chevron pager, section organization (create, rename, reorder,
 *   color & Manage Sections popover), List & Kanban Board renderers, melting-in
 *   progressive hover capsule, Display & Filter popovers, Quick-Add, Batch
 *   Action Bar, and the granular user-controlled Task Color policy.
 *
 * Section Map & Key Prototype Methods (mounted onto AtelierStudioView.prototype):
 *   1. Granular Task Color Policy & Project Group Resolution
 *      - _getTaskColorPrefs, _syncTaskColorAttrs, _getTaskProjectGroups,
 *        _taskMatchesProjectGroup
 *   2. Native Tasks Space Renderer (Sidebar, Pager, Popovers & List View)
 *      - renderTaskFeedTasksView
 *   3. Kanban Board Renderer
 *      - renderTaskBoardView
 *   4. Native Section Organization (Create, Rename, Reorder & Color)
 *      - createNativeListSection, renameNativeListSection,
 *        reorderNativeListSections, setNativeSectionColor
 *
 * Dependencies & Sibling Modules:
 *   - Requires AtelierStudioView defined in 07-view-studio-shell.js
 *   - Concatenated immediately after 09-view-studio-calendar.js by build.mjs
 *   - Delegates inline task editing, composer card, task/project storage CRUD,
 *     and Smart Rollover nudges to 09c-view-studio-day-planning.js
 *   - Delegates shared visual helpers & Quick-Jot to 09-view-studio-calendar.js
 * ============================================================================
 */

(function registerStudioTasksMethods() {
  class _StudioTasksMethods {
  /* --------------------------------------------------------------------------
     SECTION 1 — GRANULAR TASK COLOR POLICY & PROJECT GROUP RESOLUTION
     -------------------------------------------------------------------------- */
  _getTaskColorPrefs() {
    const s = this.plugin?.settings || {};
    const priority = s.taskColorPriority !== false ? "on" : "off";
    const section = s.taskColorSectionHeader !== false ? "on" : "off";
    const rawProj = String(s.taskColorProjectCue || "hover").trim().toLowerCase();
    const project = ["hover", "rail", "board", "off"].includes(rawProj) ? rawProj : "hover";
    return { priority, section, project, board: s.taskBoardAccent ?? (project !== "off") };
  }

  _syncTaskColorAttrs(rootEl = null) {
    const { priority, section, project, board } = this._getTaskColorPrefs();
    const apply = (el) => {
      if (!el || typeof el.setAttribute !== "function") return;
      el.setAttribute("data-task-color-priority", priority);
      el.setAttribute("data-task-color-section", section);
      el.setAttribute("data-task-color-project", project);
      el.setAttribute("data-task-color-board", board ? "on" : "off");
    };
    if (rootEl) apply(rootEl);
    const scope = this.contentEl || document;
    scope.querySelectorAll?.(".at-cal-wrap, .at-tasks-view, .at-taskfeed-layout, .at-day-layout").forEach(apply);
    return { priority, section, project };
  }

  _getTaskProjectGroups() {
    const raw = this.plugin?.settings?.taskProjectGroups;
    return Array.isArray(raw) ? raw.filter((g) => g && g.id && g.name) : [];
  }

  _taskMatchesProjectGroup(task, grp) {
    if (!task || !grp) return false;
    const lists = Array.isArray(grp.lists) ? grp.lists.map((x) => String(x || "").trim().toLowerCase()) : [];
    const projects = Array.isArray(grp.projects) ? grp.projects.map((x) => String(x || "").trim()) : [];
    if (task.listName && lists.includes(String(task.listName).trim().toLowerCase())) return true;
    if (task.path && projects.includes(String(task.path).trim())) return true;
    return false;
  }

  /* --------------------------------------------------------------------------
     SECTION 2 — NATIVE TASKS SPACE (SIDEBAR, PAGER, DISPLAY/FILTER POPOVERS & LIST VIEW)
     -------------------------------------------------------------------------- */
  renderTaskFeedTasksView(shell, data, todayStr) {
    const s = this.plugin.settings;
    const allTasks = data.openTasks.filter((t) => !t.isEmail);
    const somedayTasks = allTasks.filter((t) => t.isSomeday || t.when === "someday");
    const activeTasks = allTasks.filter((t) => !(t.isSomeday || t.when === "someday"));
    const todayTasks = activeTasks.filter((t) => t.due === todayStr);
    const overdueTasks = activeTasks.filter((t) => t.due && t.due < todayStr);
    const upcomingTasks = activeTasks.filter((t) => t.due && t.due > todayStr);

    // Group individual project lists (native Markdown files + active TaskFeed headings/tasks; never stale 0-task sync-state.json ghosts)
    const nativeListLower = new Set(
      Object.keys(data.nativeListPaths || {}).map((k) => String(k || "").trim().toLowerCase()).filter(Boolean)
    );
    const taskfeedHeadingLower = new Set();
    const planSnapBody = String(data.snapshots?.["Imported-Tasks"]?.body || "");
    if (planSnapBody && (data.hasActiveTaskFeedTasks || 0) > 0) {
      for (const ln of planSnapBody.split(/\r?\n/)) {
        const hm = ln.match(/^##\s+(.+?)(?:\s*\(\d+\))?\s*$/);
        if (hm && hm[1].trim()) taskfeedHeadingLower.add(hm[1].trim().toLowerCase());
      }
    }
    const listCounts = new Map();
    for (const t of allTasks) {
      if (t.listName) listCounts.set(t.listName, (listCounts.get(t.listName) || 0) + 1);
    }
    for (const ln of data.taskfeedLists || []) {
      const cleanLn = String(ln || "").trim();
      if (!cleanLn || listCounts.has(cleanLn)) continue;
      const low = cleanLn.toLowerCase();
      if (nativeListLower.has(low) || taskfeedHeadingLower.has(low)) {
        listCounts.set(cleanLn, 0);
      }
    }
    const planLists = Array.from(listCounts.keys()).sort((a, b) => {
      const ga = CORE.isGenericTaskList(a) ? 1 : 0;
      const gb = CORE.isGenericTaskList(b) ? 1 : 0;
      if (ga !== gb) return ga - gb;
      const diff = (listCounts.get(b) || 0) - (listCounts.get(a) || 0);
      return diff !== 0 ? diff : a.localeCompare(b);
    });

    // Vault Projects with open tasks or active status (honoring shared s.projectOrder)
    const savedProjOrder = Array.isArray(s.projectOrder) ? s.projectOrder : [];
    const projOrderIdx = new Map(savedProjOrder.map((p, i) => [p, i]));
    const vaultProjects = (data.ongoingProjects || [])
      .map((pr) => {
        const openInProj = allTasks.filter((t) => t.path === pr.path);
        return { ...pr, openTasks: openInProj };
      })
      .sort((a, b) => {
        const ia = projOrderIdx.has(a.path) ? projOrderIdx.get(a.path) : 9999;
        const ib = projOrderIdx.has(b.path) ? projOrderIdx.get(b.path) : 9999;
        if (ia !== ib) return ia - ib;
        const compA = a.total > 0 && a.done >= a.total ? 1 : 0;
        const compB = b.total > 0 && b.done >= b.total ? 1 : 0;
        if (compA !== compB) return compA - compB;
        const oa = a.openTasks.length;
        const ob = b.openTasks.length;
        if ((ob > 0 ? 1 : 0) !== (oa > 0 ? 1 : 0)) return (ob > 0 ? 1 : 0) - (oa > 0 ? 1 : 0);
        return (b.mtime || 0) - (a.mtime || 0);
      });

    const layout = shell.createDiv({ cls: "at-taskfeed-layout at-tasks-view" });
    this._syncTaskColorAttrs(layout);

    // Left Sidebar (Things 3 × TaskFeed: Smart Views + Individual TaskFeed Projects + Vault Projects)
    const sideOuter = layout.createDiv({ cls: "at-taskfeed-sidebar at-sidebar-shell" });
    const { track: side } = createAtelierRail(sideOuter, {
      axis: "auto",
      size: "sidebar",
      shellCls: "at-sidebar-rail-shell",
      trackCls: "at-sidebar-track",
    });
    const addSideItem = (id, label, count, opts = {}) => {
      const btn = side.createEl("button", {
        cls: `at-taskfeed-nav${this.taskListFilter === id ? " active" : ""}`,
      });
      const lblWrap = btn.createSpan({ cls: "at-taskfeed-nav-left" });
      if (opts.pie) {
        this.makePieRing(lblWrap, opts.pie.done, opts.pie.total, opts.color || "var(--at-accent)");
      } else if (opts.color) {
        const dot = lblWrap.createSpan({ cls: "at-proj-dot" });
        dot.style.background = opts.color;
      }
      lblWrap.createSpan({ cls: "at-taskfeed-nav-label", text: label });
      btn.createSpan({ cls: "at-taskfeed-count", text: String(count) });
      btn.addEventListener("click", () => {
        this.taskListFilter = id;
        this.taskListLimit = 50;
        this.taskSearchQuery = "";
        this._viewMenuOpen = false;
        this._viewMenuPreserving = false;
        this.render({ preserveScroll: true });
      });
      if (opts.dropKind) {
        btn.dataset.taskDrop =
          opts.dropKind === "list"
            ? `list:${opts.dropList}`
            : opts.dropKind === "project"
            ? `proj:${opts.dropPath}`
            : opts.dropKind;
        btn.addEventListener("dragover", (e) => {
          if (!this._draggedTask && !this._draggedSubtask) return;
          e.preventDefault();
          btn.addClass("drag-over");
        });
        btn.addEventListener("dragleave", () => btn.removeClass("drag-over"));
        btn.addEventListener("drop", async (e) => {
          e.preventDefault();
          btn.removeClass("drag-over");
          const subDrag = this._draggedSubtask;
          const task = this._draggedTask;
          this._draggedSubtask = null;
          this._draggedTask = null;
          if (subDrag?.sub) {
            const dropDate =
              opts.dropKind === "upcoming"
                ? window.moment(todayStr).add(1, "days").format("YYYY-MM-DD")
                : todayStr;
            await this.promoteSubtaskToDestination(subDrag.sub, {
              kind: opts.dropKind === "upcoming" ? "today" : opts.dropKind,
              date: dropDate,
              listName: opts.dropList || "",
              path: opts.dropPath || "",
              name: opts.dropName || label,
            });
            return;
          }
          if (!task) return;
          if (opts.dropKind === "today") {
            await this.rescheduleTaskToDate(task, todayStr);
          } else if (opts.dropKind === "upcoming") {
            const tmrw = window.moment(todayStr).add(1, "days").format("YYYY-MM-DD");
            await this.rescheduleTaskToDate(task, tmrw);
          } else if (opts.dropKind === "someday") {
            await this.setTaskSomeday(task, true);
          } else if (opts.dropKind === "list" && opts.dropList) {
            await this.moveTaskToList(task, opts.dropList);
          } else if (opts.dropKind === "project" && opts.dropPath) {
            await this.moveTaskToVaultFile(task, opts.dropPath, opts.dropName || label);
          }
        });
      }
      return btn;
    };

    const inboxKey = Array.from(listCounts.keys()).find((k) => String(k || "").toLowerCase() === "inbox") || "Inbox";
    const inboxCount = listCounts.get(inboxKey) || 0;
    const projectPlanLists = planLists.filter((l) => String(l || "").toLowerCase() !== "inbox");

    addSideItem(`list:${inboxKey}`, "Inbox", inboxCount, { dropKind: "list", dropList: inboxKey });
    addSideItem("today", "Today", todayTasks.length + overdueTasks.length, { dropKind: "today" });
    addSideItem("upcoming", "Upcoming", upcomingTasks.length, { dropKind: "upcoming" });
    addSideItem("overdue", "Overdue", overdueTasks.length);
    addSideItem("someday", "Someday", somedayTasks.length, { dropKind: "someday" });
    addSideItem("projects", "Projects", projectPlanLists.length + vaultProjects.length);
    addSideItem("logbook", "Logbook", (data.completedLog || []).length);
    addSideItem("all", "All Tasks", allTasks.length);

    // Saved Filters in Sidebar (only rendered when user has saved filters)
    const savedFilters = Array.isArray(s.savedTaskFilters) ? s.savedTaskFilters : [];
    if (savedFilters.length > 0) {
      side.createSpan({ cls: "at-panel-meta at-side-section", text: "SAVED FILTERS" });
      for (const sf of savedFilters) {
        if (!sf || !sf.id || !sf.name) continue;
        const fCount =
          typeof CORE.evaluateSavedTaskFilter === "function"
            ? allTasks.filter((t) => CORE.evaluateSavedTaskFilter(t, sf, todayStr)).length
            : 0;
        const fWrap = side.createDiv({ cls: "at-saved-filter-row" });
        const fBtn = fWrap.createEl("button", {
          cls: `at-taskfeed-nav at-saved-filter-nav${this.taskListFilter === `filter:${sf.id}` ? " active" : ""}`,
          attr: { type: "button", "data-saved-filter-id": sf.id },
        });
        const fLeft = fBtn.createSpan({ cls: "at-taskfeed-nav-left" });
        mountAtIcon(fLeft, "triage", { size: 12, accent: this.taskListFilter === `filter:${sf.id}` });
        fLeft.createSpan({ cls: "at-taskfeed-nav-label", text: sf.name });
        fBtn.createSpan({ cls: "at-taskfeed-count", text: String(fCount) });
        fBtn.addEventListener("click", () => {
          this.taskListFilter = `filter:${sf.id}`;
          this.taskActiveSavedFilterId = sf.id;
          this.taskListLimit = 50;
          this.taskSearchQuery = "";
          this._viewMenuOpen = false;
          this._viewMenuPreserving = false;
          this.render({ preserveScroll: true });
        });
        const delSfBtn = fWrap.createEl("button", {
          cls: "at-saved-filter-del",
          attr: { type: "button", title: `Delete filter "${sf.name}"`, "aria-label": `Delete filter ${sf.name}` },
        });
        mountAtIcon(delSfBtn, "close", { size: 11 });
        delSfBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const prev = savedFilters.slice();
          s.savedTaskFilters = prev.filter((x) => x.id !== sf.id);
          if (this.taskListFilter === `filter:${sf.id}`) this.taskListFilter = "today";
          await this.plugin.saveSettings();
          this.showUndoToast(`Removed filter · ${sf.name}`, async () => {
            s.savedTaskFilters = prev;
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          });
          this.render({ preserveScroll: true });
        });
      }
    }

    // Linked Project Views (managed via sleek < Project > chevron pager instead of spawning extra sidebar tabs!)
    const projectGroups = this._getTaskProjectGroups();

    side.createSpan({ cls: "at-panel-meta at-side-section", text: "PROJECTS" });

    const progressSrc = { openTasks: allTasks, completedLog: data.completedLog || [] };
    for (const l of projectPlanLists) {
      const projColor = this._getProjectColor(l);
      const projDeadline = this._getProjectDeadline(l);
      const projDlBadge =
        projDeadline && typeof CORE.formatProjectDeadlineBadge === "function"
          ? CORE.formatProjectDeadlineBadge(projDeadline, todayStr)
          : null;
      const prog =
        typeof CORE.computeProjectProgress === "function"
          ? CORE.computeProjectProgress(progressSrc, l)
          : { total: listCounts.get(l) || 0, done: 0, open: listCounts.get(l) || 0, pct: 0 };
      const rowWrap = side.createDiv({ cls: "at-side-proj-row", attr: { "data-proj-row": l } });
      const rowMain = rowWrap.createDiv({ cls: "at-side-proj-row-main" });
      const btn = rowMain.createEl("button", {
        cls: `at-taskfeed-nav${this.taskListFilter === `list:${l}` ? " active" : ""}`,
        attr: { type: "button", "data-task-drop": `list:${l}` },
      });
      const lblWrap = btn.createSpan({ cls: "at-taskfeed-nav-left" });
      const pieEl = this.makePieRing(lblWrap, prog.done, prog.total, projColor, 15);
      pieEl.style.setProperty("--proj-ring-color", projColor);
      pieEl.addClass("at-proj-pie-ring");
      lblWrap.createSpan({ cls: "at-taskfeed-nav-label", text: l });
      if (projDlBadge) {
        btn.createSpan({
          cls: `at-proj-deadline-pill is-compact is-${projDlBadge.urgency}`,
          text: projDlBadge.compactLabel,
          attr: {
            "data-proj-deadline": projDeadline,
            title: `Project deadline · ${projDlBadge.label}`,
          },
        });
      }
      btn.createSpan({ cls: "at-taskfeed-count", text: String(listCounts.get(l) || 0) });
      btn.addEventListener("click", () => {
        this.taskListFilter = `list:${l}`;
        this.taskListLimit = 50;
        this.taskSearchQuery = "";
        this._viewMenuOpen = false;
        this._viewMenuPreserving = false;
        this.render({ preserveScroll: true });
      });
      btn.addEventListener("dragover", (e) => {
        if (!this._draggedTask && !this._draggedSubtask) return;
        e.preventDefault();
        btn.addClass("drag-over");
      });
      btn.addEventListener("dragleave", () => btn.removeClass("drag-over"));
      btn.addEventListener("drop", async (e) => {
        e.preventDefault();
        btn.removeClass("drag-over");
        const subDrag = this._draggedSubtask;
        const task = this._draggedTask;
        this._draggedSubtask = null;
        this._draggedTask = null;
        if (subDrag?.sub) {
          await this.promoteSubtaskToDestination(subDrag.sub, {
            kind: "list",
            date: todayStr,
            listName: l,
            name: l,
          });
          return;
        }
        if (task) await this.moveTaskToList(task, l);
      });

      const moreBtn = rowMain.createEl("button", {
        cls: `at-proj-more-btn${this._openProjMenu === l ? " is-open" : ""}`,
        attr: {
          type: "button",
          "data-proj-menu": l,
          "aria-haspopup": "menu",
          "aria-expanded": this._openProjMenu === l ? "true" : "false",
          title: `Manage "${l}" (Rename, Color, Deadline, Archive, Delete)`,
          "aria-label": `Manage project ${l}`,
        },
      });
      mountAtIcon(moreBtn, "more", { size: 13 });
      moreBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._openProjMenu = this._openProjMenu === l ? "" : l;
        this.render({ preserveScroll: true });
      });

      if (this._openProjMenu === l) {
        this.renderProjectContextPopover(rowWrap, l, data, projColor);
      }
    }

    const activeVaultProjects = vaultProjects
      .filter((pr) => pr.openTasks.length > 0)
      .sort((a, b) => b.openTasks.length - a.openTasks.length);
    if (activeVaultProjects.length > 0) {
      side.createSpan({ cls: "at-panel-meta at-side-section", text: "VAULT PROJECTS" });
      for (const pr of this._showAllVaultProjects ? activeVaultProjects : activeVaultProjects.slice(0, 8)) {
        addSideItem(`proj:${pr.path}`, pr.name, pr.openTasks.length, {
          color: CORE.projectColor(pr.name),
          pie: { done: pr.done, total: pr.total },
          dropKind: "project",
          dropPath: pr.path,
          dropName: pr.name,
        });
      }
      if (activeVaultProjects.length > 8) {
        const moreProjects = side.createEl("button", {
          cls: "at-sec-link at-projects-more",
          text: this._showAllVaultProjects ? "Show fewer" : "Show all " + activeVaultProjects.length + " projects",
          attr: { type: "button", "aria-expanded": String(Boolean(this._showAllVaultProjects)) },
        });
        moreProjects.addEventListener("click", () => {
          this._showAllVaultProjects = !this._showAllVaultProjects;
          this.render({ preserveScroll: true });
        });
      }
    }

    // Build unified Project Views list for the sleek < Project > chevron pager (persisting s.taskProjectViewIndex)
    const projectViewSlots = [
      { id: "projects", label: "All Projects", kind: "overview", count: projectPlanLists.length + vaultProjects.length },
      ...projectGroups.map((grp) => ({
        id: `group:${grp.id}`,
        label: grp.name,
        kind: "group",
        count: allTasks.filter((t) => this._taskMatchesProjectGroup(t, grp)).length,
      })),
      ...projectPlanLists.map((l) => ({
        id: `list:${l}`,
        label: l,
        kind: "list",
        color: this._getProjectColor(l),
        count: listCounts.get(l) || 0,
      })),
      ...activeVaultProjects.map((pr) => ({
        id: `proj:${pr.path}`,
        label: pr.name,
        kind: "vault",
        color: CORE.projectColor(pr.name),
        count: pr.openTasks.length,
      })),
    ];

    const matchedSlotIdx = projectViewSlots.findIndex((sl) => sl.id === this.taskListFilter);
    const savedProjIdx = Number.isInteger(s.taskProjectViewIndex) ? s.taskProjectViewIndex : 0;
    const activeProjViewIdx =
      matchedSlotIdx >= 0
        ? matchedSlotIdx
        : Math.max(0, Math.min(projectViewSlots.length - 1, savedProjIdx));

    const mountProjectViewPager = (hostEl, extraCls = "") => {
      if (projectViewSlots.length <= 1) return null;
      const curSlot = projectViewSlots[activeProjViewIdx] || projectViewSlots[0];
      const pager = hostEl.createDiv({
        cls: `at-proj-view-pager${extraCls ? ` ${extraCls}` : ""}`,
        attr: {
          role: "navigation",
          "aria-label": "Switch project views",
          "data-project-view-pager": "true",
          "data-project-view-index": String(activeProjViewIdx),
        },
      });
      const stepProjectView = async (delta) => {
        const nextIdx = (activeProjViewIdx + delta + projectViewSlots.length) % projectViewSlots.length;
        const target = projectViewSlots[nextIdx];
        if (!target) return;
        s.taskProjectViewIndex = nextIdx;
        this.taskListFilter = target.id;
        this.taskListLimit = 50;
        this.taskSearchQuery = "";
        this._viewMenuOpen = false;
        this._viewMenuPreserving = false;
        this.plugin.playSound?.("click");
        await this.plugin.saveSettings();
        this.render({ preserveScroll: true });
      };
      const prevBtn = pager.createEl("button", {
        cls: "at-proj-pager-btn",
        attr: { type: "button", "data-action": "project-view-prev", title: "Previous project view", "aria-label": "Previous project view" },
      });
      mountAtIcon(prevBtn, "chevron-left", { size: 13 });
      prevBtn.addEventListener("click", () => stepProjectView(-1));

      const midBtn = pager.createEl("button", {
        cls: `at-proj-pager-current${matchedSlotIdx >= 0 ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "project-view-current",
          title: `${curSlot.label} (${activeProjViewIdx + 1}/${projectViewSlots.length}) · Click to open`,
        },
      });
      if (curSlot.color) {
        const dot = midBtn.createSpan({ cls: "at-proj-pager-dot", attr: { "aria-hidden": "true" } });
        dot.style.background = curSlot.color;
      } else if (curSlot.kind === "group") {
        mountAtIcon(midBtn, "layers", { size: 11, accent: true });
      }
      midBtn.createSpan({ cls: "at-proj-pager-label", text: curSlot.label });
      midBtn.createSpan({
        cls: "at-proj-pager-pos",
        text: `${activeProjViewIdx + 1}/${projectViewSlots.length}`,
      });
      midBtn.addEventListener("click", async () => {
        const target = matchedSlotIdx >= 0 && curSlot.id !== "projects" ? projectViewSlots[0] : curSlot;
        const nextIdx = projectViewSlots.findIndex((x) => x.id === target.id);
        s.taskProjectViewIndex = nextIdx >= 0 ? nextIdx : 0;
        this.taskListFilter = target.id;
        this.taskListLimit = 50;
        this.taskSearchQuery = "";
        await this.plugin.saveSettings();
        this.render({ preserveScroll: true });
      });

      const nextBtn = pager.createEl("button", {
        cls: "at-proj-pager-btn",
        attr: { type: "button", "data-action": "project-view-next", title: "Next project view", "aria-label": "Next project view" },
      });
      mountAtIcon(nextBtn, "chevron-right", { size: 13 });
      nextBtn.addEventListener("click", () => stepProjectView(1));
      return pager;
    };

    // Footer at bottom of Tasks sidebar: sleek < Project > switcher + ONE clean "+ New List" button
    // (Creator opens as a zero-layout-shift upward-flipped viewport-clamped popover — never shifts sidebar height or clips on Windows!)
    const projectTools = sideOuter.createEl("button", {
      cls: "at-mini-btn at-project-tools",
      attr: { type: "button", title: "Project views and new lists", "aria-label": "Project views and new lists" },
    });
    mountAtIcon(projectTools, "folder-plus", { size: 15 });
    const showProjectTools = (open) => {
      sideOuter.toggleClass("has-project-tools", open);
      projectTools.setAttribute("aria-expanded", String(open));
    };
    showProjectTools(Boolean(this._creatingNativeList || this.taskListFilter === "projects"));
    projectTools.addEventListener("click", () => showProjectTools(!sideOuter.hasClass("has-project-tools")));
    const sideFooter = sideOuter.createDiv({ cls: "at-side-footer" });
    mountProjectViewPager(sideFooter, "is-sidebar-pager");

    const footerBtns = sideFooter.createDiv({ cls: "at-side-footer-btns is-single" });
    const newListBtn = footerBtns.createEl("button", {
      cls: `at-side-footer-new-list${this._creatingNativeList ? " is-active" : ""}`,
      attr: {
        type: "button",
        "data-action": "new-native-list",
        "aria-expanded": this._creatingNativeList ? "true" : "false",
        title: "Create a new Task List or Grouped Project View",
        "aria-label": "New List",
      },
    });
    setAtButtonContent(newListBtn, "folder-plus", "New List", { size: 12 });

    if (!this._newGroupLists) this._newGroupLists = new Set();
    if (!this._newGroupProjects) this._newGroupProjects = new Set();
    if (!this._newGroupViewMode) this._newGroupViewMode = "list";

    let newListPop = null;
    let newListAnchorEl = newListBtn;
    let unbindNewListDoc = null;

    const closeNewListPopover = (restoreFocus = false) => {
      this._creatingNativeList = false;
      if (unbindNewListDoc) {
        unbindNewListDoc();
        unbindNewListDoc = null;
      }
      if (newListPop && newListPop.isConnected) newListPop.remove();
      newListPop = null;
      if (newListBtn.isConnected) {
        newListBtn.classList.remove("is-active");
        newListBtn.setAttribute("aria-expanded", "false");
        if (restoreFocus) newListBtn.focus({ preventScroll: true });
      }
    };

    const positionNewListPopover = () => {
      if (!newListPop || !newListPop.isConnected) return;
      const anchor = newListAnchorEl && newListAnchorEl.isConnected ? newListAnchorEl : newListBtn;
      if (!anchor || !anchor.isConnected) return;
      const ar = anchor.getBoundingClientRect();
      const pw = Math.min(292, Math.max(240, window.innerWidth - 20));
      newListPop.style.width = `${pw}px`;
      const ph = newListPop.offsetHeight || 160;
      const left = Math.max(10, Math.min(window.innerWidth - pw - 10, ar.left));
      const winH = window.innerHeight;
      const bottomSafe = 38;
      const fitsAbove = ar.top - 8 - ph >= 10;
      const fitsBelow = ar.bottom + 8 + ph <= winH - bottomSafe;
      newListPop.style.left = `${Math.round(left)}px`;
      if (fitsAbove || !fitsBelow) {
        const bottomPx = Math.max(bottomSafe, winH - ar.top + 8);
        newListPop.style.top = "auto";
        newListPop.style.bottom = `${Math.round(bottomPx)}px`;
        newListPop.style.maxHeight = `${Math.max(150, Math.min(400, winH - bottomPx - 12))}px`;
      } else {
        const topPx = Math.max(10, Math.min(winH - ph - bottomSafe, ar.bottom + 8));
        newListPop.style.bottom = "auto";
        newListPop.style.top = `${Math.round(topPx)}px`;
        newListPop.style.maxHeight = `${Math.max(150, Math.min(400, winH - topPx - bottomSafe))}px`;
      }
    };

    const renderNewListPopoverBody = (focusInput = true) => {
      if (!newListPop || !newListPop.isConnected) return;
      const newListMode = this._creatingListMode === "group" ? "group" : "list";
      newListPop.className = `at-side-new-list-form is-popover${newListMode === "group" ? " is-group-mode" : ""}`;
      newListPop.empty();

      const modeTabs = newListPop.createDiv({
        cls: "at-side-new-mode-seg",
        attr: { role: "tablist", "aria-label": "Create list or project group" },
      });
      for (const [mId, mLbl] of [["list", "Task List"], ["group", "Project Group"]]) {
        const mBtn = modeTabs.createEl("button", {
          cls: `at-side-new-mode-btn${newListMode === mId ? " is-active" : ""}`,
          text: mLbl,
          attr: { type: "button", role: "tab", "aria-selected": newListMode === mId ? "true" : "false", "data-create-list-mode": mId },
        });
        mBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this._creatingListMode === mId) return;
          this._creatingListMode = mId;
          renderNewListPopoverBody(true);
        });
      }

      const newListRow = newListPop.createDiv({ cls: "at-side-new-list-row" });
      const newListInp = newListRow.createEl("input", {
        cls: "at-side-new-list-inp",
        type: "text",
        placeholder: newListMode === "group" ? "Group name (e.g. Client Work)…" : "New list name…",
        attr: { "aria-label": newListMode === "group" ? "New project group name" : "New native task list name" },
      });
      if (this._newListDraftName) newListInp.value = this._newListDraftName;
      newListInp.addEventListener("input", () => {
        this._newListDraftName = newListInp.value;
      });
      const newListOk = newListRow.createEl("button", {
        cls: "at-mini-btn active",
        text: newListMode === "group" ? "Create" : "Add",
        attr: { type: "button" },
      });

      if (newListMode === "group") {
        const pickWrap = newListPop.createDiv({ cls: "at-side-group-picker" });
        pickWrap.createSpan({ cls: "at-side-group-lbl", text: "Include lists & projects:" });
        const chipsWrap = pickWrap.createDiv({ cls: "at-side-group-chips" });
        for (const ln of planLists) {
          const picked = this._newGroupLists.has(ln);
          const chip = chipsWrap.createEl("button", {
            cls: `at-side-group-chip${picked ? " is-picked" : ""}`,
            text: ln,
            attr: { type: "button", "aria-pressed": picked ? "true" : "false" },
          });
          chip.addEventListener("click", () => {
            if (this._newGroupLists.has(ln)) this._newGroupLists.delete(ln);
            else this._newGroupLists.add(ln);
            chip.toggleClass("is-picked", this._newGroupLists.has(ln));
            chip.setAttribute("aria-pressed", this._newGroupLists.has(ln) ? "true" : "false");
          });
        }
        for (const pr of vaultProjects) {
          const picked = this._newGroupProjects.has(pr.path);
          const chip = chipsWrap.createEl("button", {
            cls: `at-side-group-chip${picked ? " is-picked" : ""}`,
            text: pr.name,
            attr: { type: "button", "aria-pressed": picked ? "true" : "false" },
          });
          chip.addEventListener("click", () => {
            if (this._newGroupProjects.has(pr.path)) this._newGroupProjects.delete(pr.path);
            else this._newGroupProjects.add(pr.path);
            chip.toggleClass("is-picked", this._newGroupProjects.has(pr.path));
            chip.setAttribute("aria-pressed", this._newGroupProjects.has(pr.path) ? "true" : "false");
          });
        }
        const viewRow = pickWrap.createDiv({ cls: "at-side-group-view-row" });
        viewRow.createSpan({ cls: "at-side-group-lbl", text: "Display as:" });
        const viewSeg = viewRow.createDiv({ cls: "at-side-group-view-seg" });
        for (const [vId, vLbl] of [["list", "List"], ["board", "Board"]]) {
          const vb = viewSeg.createEl("button", {
            cls: `at-side-new-mode-btn${this._newGroupViewMode === vId ? " is-active" : ""}`,
            text: vLbl,
            attr: { type: "button" },
          });
          vb.addEventListener("click", () => {
            this._newGroupViewMode = vId;
            viewSeg.querySelectorAll("button").forEach((b) => b.classList.remove("is-active"));
            vb.addClass("is-active");
          });
        }
      }

      const commitNewList = async () => {
        const name = newListInp.value.trim();
        if (!name) return;
        if (newListMode === "group") {
          const pickedLists = Array.from(this._newGroupLists || []);
          const pickedProjs = Array.from(this._newGroupProjects || []);
          if (pickedLists.length === 0 && pickedProjs.length === 0) {
            new Notice("Select at least one list or project to group.");
            return;
          }
          const id = `grp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
          const nextGrp = {
            id,
            name,
            lists: pickedLists,
            projects: pickedProjs,
            viewMode: this._newGroupViewMode === "board" ? "board" : "list",
          };
          const prevGroups = projectGroups.slice();
          s.taskProjectGroups = [...prevGroups, nextGrp];
          const nextModes = Object.assign({}, s.tasksViewModes && typeof s.tasksViewModes === "object" ? s.tasksViewModes : {});
          if (nextGrp.viewMode === "board") nextModes[`group:${id}`] = "board";
          else delete nextModes[`group:${id}`];
          s.tasksViewModes = nextModes;
          closeNewListPopover(false);
          this._creatingListMode = "list";
          this._newListDraftName = "";
          this._newGroupLists = new Set();
          this._newGroupProjects = new Set();
          this.taskListFilter = `group:${id}`;
          this.taskListLimit = 50;
          await this.plugin.saveSettings();
          this.plugin.playSound?.("create");
          this.showUndoToast(`Created group · ${name}`, async () => {
            s.taskProjectGroups = prevGroups;
            if (this.taskListFilter === `group:${id}`) this.taskListFilter = "today";
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          });
          this.render({ preserveScroll: true });
          return;
        }
        closeNewListPopover(false);
        this._newListDraftName = "";
        await this.createNativeTaskList(name);
      };

      newListOk.addEventListener("click", commitNewList);
      newListInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          commitNewList();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          this._newListDraftName = "";
          closeNewListPopover(true);
        }
      });

      positionNewListPopover();
      requestAnimationFrame(() => {
        positionNewListPopover();
        if (focusInput && newListInp.isConnected) newListInp.focus({ preventScroll: true });
      });
    };

    const openNewListPopover = (mode = this._creatingListMode || "list", anchorEl = newListBtn) => {
      this._creatingListMode = mode === "group" ? "group" : "list";
      this._creatingNativeList = true;
      newListAnchorEl = anchorEl && anchorEl.isConnected ? anchorEl : newListBtn;
      if (!newListPop || !newListPop.isConnected) {
        newListPop = document.createElement("div");
        newListPop.setAttribute("role", "dialog");
        newListPop.setAttribute("aria-label", "Create task list or project group");
        const studioRoot = sideOuter.closest?.(".atelier-studio-root");
        if (studioRoot) {
          const acc = getComputedStyle(studioRoot).getPropertyValue("--at-accent").trim();
          if (acc) newListPop.style.setProperty("--at-accent", acc);
        }
        document.body.appendChild(newListPop);
      }
      newListBtn.classList.add("is-active");
      newListBtn.setAttribute("aria-expanded", "true");
      renderNewListPopoverBody(true);

      if (!unbindNewListDoc) {
        const onOut = (ev) => {
          if (!newListPop || !newListPop.isConnected) return;
          if (newListPop.contains(ev.target) || newListBtn.contains(ev.target) || (newListAnchorEl && newListAnchorEl.contains(ev.target))) return;
          closeNewListPopover(false);
        };
        const onKey = (ev) => {
          if (ev.key === "Escape" && newListPop && newListPop.isConnected) {
            ev.preventDefault();
            ev.stopPropagation();
            closeNewListPopover(true);
          }
        };
        const onResize = () => positionNewListPopover();
        const t = setTimeout(() => {
          document.addEventListener("pointerdown", onOut, true);
          document.addEventListener("keydown", onKey, true);
          window.addEventListener("resize", onResize);
        }, 0);
        unbindNewListDoc = () => {
          clearTimeout(t);
          document.removeEventListener("pointerdown", onOut, true);
          document.removeEventListener("keydown", onKey, true);
          window.removeEventListener("resize", onResize);
        };
      }
    };

    newListBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (this._creatingNativeList && newListPop && newListPop.isConnected) {
        closeNewListPopover(false);
      } else {
        openNewListPopover(this._creatingListMode || "list", newListBtn);
      }
    });
    if (this._creatingNativeList) {
      requestAnimationFrame(() => {
        if (newListBtn.isConnected && this._creatingNativeList) {
          openNewListPopover(this._creatingListMode || "list", newListBtn);
        }
      });
    }
    this._registerCleanup?.(() => {
      if (unbindNewListDoc) {
        unbindNewListDoc();
        unbindNewListDoc = null;
      }
      if (newListPop && newListPop.isConnected) newListPop.remove();
      newListPop = null;
    });

    // Right Pane: Projects Overview Grid OR Focused Project/Smart List
    const main = layout.createDiv({ cls: "at-panel" });
    const top = main.createDiv({ cls: "at-panel-top" });

    if (this.taskListFilter === "projects") {
      const mh = top.createDiv({ cls: "at-panel-head" });
      mh.createEl("h3", { cls: "at-panel-title", text: "Projects" });
      const mActs = mh.createDiv({ cls: "at-top-actions" });
      mActs.createSpan({ cls: "at-panel-meta", text: `${planLists.length + vaultProjects.length} active` });
      const newGrpB = mActs.createEl("button", { cls: "at-action-btn at-tonal-cta", attr: { type: "button", title: "Create a Grouped Project View" } });
      setAtButtonContent(newGrpB, "folder-plus", "Group View", { size: 12 });
      newGrpB.addEventListener("click", (e) => {
        e.stopPropagation();
        openNewListPopover("group", newGrpB);
      });
      const newProjB = mActs.createEl("button", { cls: "at-action-btn accent", text: "+ New Project" });
      newProjB.addEventListener("click", () => this.openProjectModal());

      const pGrid = top.createDiv({
        cls: `at-projects-overview-grid${(s.tasksDensity || "cozy") === "compact" ? " at-tasks-compact" : ""}`,
      });
      for (const grp of projectGroups) {
        const gItems = allTasks.filter((t) => this._taskMatchesProjectGroup(t, grp));
        const gCard = pGrid.createDiv({ cls: "at-proj-card at-proj-card-group", attr: { "data-project-group-id": grp.id } });
        const gHead = gCard.createDiv({ cls: "at-proj-card-head" });
        const gLeft = gHead.createDiv({ cls: "at-proj-left" });
        mountAtIcon(gLeft, "layers", { size: 15, accent: true });
        gLeft.createSpan({ cls: "at-proj-card-title", text: grp.name });
        const gRight = gHead.createDiv({ cls: "at-top-actions", attr: { style: "gap:5px;" } });
        gRight.createSpan({ cls: "at-taskfeed-count", text: String(gItems.length) });
        const delGrpBtn = gRight.createEl("button", {
          cls: "at-proj-edit-btn",
          attr: { type: "button", title: `Delete group "${grp.name}"`, "aria-label": `Delete group ${grp.name}` },
        });
        mountAtIcon(delGrpBtn, "close", { size: 11.5 });
        delGrpBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const prev = projectGroups.slice();
          s.taskProjectGroups = prev.filter((x) => x.id !== grp.id);
          await this.plugin.saveSettings();
          this.showUndoToast(`Removed group · ${grp.name}`, async () => {
            s.taskProjectGroups = prev;
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          });
          this.render({ preserveScroll: true });
        });
        const memberNames = [
          ...(grp.lists || []),
          ...(grp.projects || []).map((pp) => vaultProjects.find((v) => v.path === pp)?.name || pp.split("/").pop().replace(/\.md$/, "")),
        ];
        if (memberNames.length > 0) {
          gCard.createDiv({ cls: "at-proj-group-members", text: memberNames.join(" · ") });
        }
        gCard.addEventListener("click", () => {
          this.taskListFilter = `group:${grp.id}`;
          const nextIdx = projectViewSlots.findIndex((sl) => sl.id === `group:${grp.id}`);
          if (nextIdx >= 0) {
            s.taskProjectViewIndex = nextIdx;
            this.plugin.saveSettings();
          }
          this.render({ preserveScroll: true });
        });
      }
      for (const l of planLists) {
        const items = allTasks.filter((t) => t.listName === l);
        const col = this._getProjectColor(l);
        const prog =
          typeof CORE.computeProjectProgress === "function"
            ? CORE.computeProjectProgress(progressSrc, l)
            : { total: items.length, done: 0 };
        const card = pGrid.createDiv({ cls: "at-proj-card" });
        card.style.setProperty("--proj-color", col);
        const ch = card.createDiv({ cls: "at-proj-card-head" });
        const chL = ch.createDiv({ cls: "at-proj-left" });
        const pieEl = this.makePieRing(chL, prog.done, prog.total, col, 18);
        pieEl.style.setProperty("--proj-ring-color", col);
        pieEl.addClass("at-proj-pie-ring");
        chL.createSpan({ cls: "at-proj-card-title", text: l });
        const cardDl = this._getProjectDeadline(l);
        const cardDlBadge =
          cardDl && typeof CORE.formatProjectDeadlineBadge === "function"
            ? CORE.formatProjectDeadlineBadge(cardDl, todayStr)
            : null;
        if (cardDlBadge) {
          chL.createSpan({
            cls: `at-proj-deadline-pill is-${cardDlBadge.urgency}`,
            text: cardDlBadge.label,
            attr: { "data-proj-deadline": cardDl, title: `Deadline: ${cardDl}` },
          });
        }
        ch.createSpan({ cls: "at-taskfeed-count", text: String(items.length) });
        const ul = card.createEl("ul", { cls: "at-proj-card-list" });
        for (const t of items.slice(0, 3)) {
          const li = ul.createEl("li", { text: t.text });
          li.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openTaskInspector(t);
          });
        }
        if (items.length === 0) {
          card.createSpan({ cls: "at-proj-empty", text: "All clear · No open tasks" });
        } else if (items.length > 3) {
          card.createSpan({ cls: "at-panel-meta", text: `+${items.length - 3} more` });
        }
        card.addEventListener("click", () => {
          this.taskListFilter = `list:${l}`;
          this.render({ preserveScroll: true });
        });
      }

      for (const pr of vaultProjects) {
        const col = CORE.projectColor(pr.name);
        const pct = pr.total > 0 ? Math.round((pr.done / pr.total) * 100) : 0;
        const card = pGrid.createDiv({
          cls: "at-proj-card at-proj-card-vault",
          attr: { draggable: "true", "data-proj-path": pr.path, title: "Click to open tasks · Drag to reorder projects" },
        });
        card.style.setProperty("--proj-color", col);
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
          const visibleOrder = vaultProjects.map((x) => x.path);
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
        const ch = card.createDiv({ cls: "at-proj-card-head" });
        const chL = ch.createDiv({ cls: "at-proj-left" });
        this.makePieRing(chL, pr.done, pr.total, col, 20);
        chL.createSpan({ cls: "at-proj-card-title", text: pr.name });
        const chR = ch.createDiv({ cls: "at-top-actions", attr: { style: "gap:6px;" } });
        chR.createSpan({ cls: "at-taskfeed-count", text: pr.total > 0 ? `${pr.done}/${pr.total} · ${pct}%` : String(pr.openTasks.length) });
        const edB = chR.createEl("button", {
          cls: "at-proj-edit-btn",
          attr: { type: "button", title: `Edit ${pr.name}`, "aria-label": `Edit ${pr.name}` },
        });
        mountAtIcon(edB, "edit", { size: 12.5 });
        edB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openProjectModal(pr);
        });
        if (pr.goal) {
          card.createDiv({ cls: "at-proj-goal", text: `→ ${pr.goal}` });
        }
        if (pr.openTasks.length > 0) {
          const ul = card.createEl("ul", { cls: "at-proj-card-list" });
          for (const t of pr.openTasks.slice(0, 3)) {
            const li = ul.createEl("li", { text: t.text });
            li.addEventListener("click", (e) => {
              e.stopPropagation();
              this.openTaskInspector(t);
            });
          }
        } else {
          const emptyEl = card.createSpan({ cls: "at-proj-empty" });
          if (pr.total > 0 && pr.done >= pr.total) {
            emptyEl.style.display = "inline-flex";
            emptyEl.style.alignItems = "center";
            emptyEl.style.gap = "5px";
            mountAtIcon(emptyEl, "check", { size: 11.5, strokeWidth: 1.9 });
            emptyEl.createSpan({ text: "All tasks completed" });
          } else {
            emptyEl.setText("Ready for first action");
          }
        }
        if (pr.total > 0) {
          const tr = card.createDiv({ cls: "at-thread", attr: { style: "margin-top:auto; padding-top:6px;" } });
          const fl = tr.createDiv({ cls: "at-thread-fill" });
          fl.style.width = `${pct}%`;
          fl.style.background = col;
        }
        card.addEventListener("click", () => {
          this.taskListFilter = `proj:${pr.path}`;
          const nextIdx = projectViewSlots.findIndex((sl) => sl.id === `proj:${pr.path}`);
          if (nextIdx >= 0) {
            s.taskProjectViewIndex = nextIdx;
            this.plugin.saveSettings();
          }
          this.render({ preserveScroll: true });
        });
      }
      mountProjectViewPager(top, "is-stage-pager");
      return;
    }

    // Things 3-inspired Logbook: completed history grouped by date with 1-click Restore
    if (this.taskListFilter === "logbook") {
      const df = s.dateFormat || "MMM D";
      const logItems = Array.isArray(data.completedLog) ? data.completedLog : [];
      const mh = top.createDiv({ cls: "at-panel-head" });
      mh.createEl("h3", { cls: "at-panel-title", text: "Logbook" });
      const mhR = mh.createDiv({ cls: "at-top-actions" });
      if (logItems.length > 8 || this.taskSearchQuery) {
        const fInp = mhR.createEl("input", {
          cls: "at-task-filter-inp",
          type: "text",
          placeholder: "Search logbook...",
        });
        fInp.value = this.taskSearchQuery;
        fInp.addEventListener("input", () => {
          this.taskSearchQuery = fInp.value;
          const selStart = fInp.selectionStart ?? fInp.value.length;
          const selEnd = fInp.selectionEnd ?? selStart;
          const expectedTab = this.activeTab;
          const expectedCalMode = this.calMode;
          const expectedFilter = this.taskListFilter;
          if (this._taskFilterTimer) clearTimeout(this._taskFilterTimer);
          this._taskFilterTimer = setTimeout(async () => {
            this._taskFilterTimer = null;
            if (
              this.activeTab !== expectedTab ||
              this.calMode !== expectedCalMode ||
              this.taskListFilter !== expectedFilter
            ) {
              return;
            }
            await this.render({ preserveScroll: true });
            const fresh = this.contentEl.querySelector(".at-task-filter-inp");
            if (fresh) {
              fresh.focus();
              try {
                fresh.setSelectionRange(selStart, selEnd);
              } catch (_) {}
            }
          }, 160);
        });
      }
      const lq = (this.taskSearchQuery || "").trim().toLowerCase();
      const filteredLog = lq
        ? logItems.filter((it) => `${it.text} ${it.source || ""} ${it.date || ""}`.toLowerCase().includes(lq))
        : logItems;
      mhR.createSpan({ cls: "at-panel-meta", text: `${filteredLog.length} completed` });

      if (filteredLog.length === 0) {
        const emp = top.createDiv({ cls: "at-panel at-home-empty-card", attr: { style: "margin-top:8px;" } });
        const empTxt = emp.createDiv({ attr: { style: "display:flex;flex-direction:column;gap:3px;" } });
        empTxt.createEl("strong", {
          text: lq ? "No matching entries" : "Your logbook starts here",
          attr: { style: "font-size:13.5px;color:var(--at-ink);" },
        });
        empTxt.createSpan({
          cls: "at-panel-meta",
          text: lq
            ? `No completed tasks match “${this.taskSearchQuery}”.`
            : "Completed tasks automatically collect here by day with 1-click Restore.",
        });
        if (lq) {
          const clrB = emp.createEl("button", { cls: "at-action-btn", text: "Clear Search", attr: { type: "button" } });
          clrB.addEventListener("click", () => {
            this.taskSearchQuery = "";
            this.render({ preserveScroll: true });
          });
        }
        return;
      }

      const logDateFmt = df === "MMM D" ? "ddd, MMM D" : df;
      const fmtLogDate = (d) => {
        if (!d || d === "Earlier") return "Earlier";
        return CORE.formatDateDisplay(d, logDateFmt, todayStr);
      };
      const byDate = new Map();
      for (const it of filteredLog) {
        const k = it.date || "Earlier";
        if (!byDate.has(k)) byDate.set(k, []);
        byDate.get(k).push(it);
      }

      const logDensCls = (s.tasksDensity || "cozy") === "compact" ? " at-tasks-compact" : "";
      top.toggleClass("is-tasks-compact", (s.tasksDensity || "cozy") === "compact");
      for (const [dKey, items] of byDate.entries()) {
        const grp = top.createDiv({ cls: "at-logbook-group" });
        const gh = grp.createDiv({ cls: "at-logbook-date" });
        gh.createSpan({ text: fmtLogDate(dKey) });
        gh.createSpan({ cls: "at-task-group-cnt", text: String(items.length) });
        const ul = grp.createEl("ul", { cls: `at-focus-list at-logbook-list${logDensCls}` });
        for (const it of items) {
          const li = ul.createEl("li", { cls: "at-focus-item is-logbook" });
          const left = li.createDiv({ cls: "at-focus-left" });
          const lChk = left.createSpan({ cls: "at-logbook-chk" });
          mountAtIcon(lChk, "check", { size: 12, strokeWidth: 1.8 });
          const txt = left.createSpan({ cls: "at-focus-text", text: it.text });
          txt.addEventListener("click", () => this.openPath(it.path, true));
          if (it.source) li.createSpan({ cls: "at-focus-tag", text: it.source });
          const resB = li.createEl("button", {
            cls: "at-mini-btn ghost at-logbook-restore",
            attr: { type: "button", title: "Move back to open tasks" },
          });
          setAtButtonContent(resB, "restore", "Restore", { size: 12 });
          resB.addEventListener("click", (e) => {
            e.stopPropagation();
            this.uncheckCompletedTask(it);
          });
        }
      }
      return;
    }

    let visible = [];
    let heading = "Today";
    let activeListName = "";
    let activeVaultProj = null;
    let activeSavedFilter = null;
    let activeProjectGroup = null;

    if (this.taskListFilter === "today") {
      visible = [...overdueTasks, ...todayTasks];
      heading = "Today";
    } else if (this.taskListFilter === "upcoming") {
      visible = upcomingTasks.slice().sort((a, b) => (a.due || "").localeCompare(b.due || ""));
      heading = "Upcoming";
    } else if (this.taskListFilter === "overdue") {
      visible = overdueTasks;
      heading = "Overdue";
    } else if (this.taskListFilter === "someday") {
      visible = somedayTasks;
      heading = "Someday";
    } else if (this.taskListFilter.startsWith("group:")) {
      const gId = this.taskListFilter.slice(6);
      activeProjectGroup = projectGroups.find((g) => g.id === gId) || null;
      visible = activeProjectGroup ? allTasks.filter((t) => this._taskMatchesProjectGroup(t, activeProjectGroup)) : allTasks;
      heading = activeProjectGroup ? activeProjectGroup.name : "Project Group";
    } else if (this.taskListFilter.startsWith("filter:")) {
      const fId = this.taskListFilter.slice(7);
      activeSavedFilter = savedFilters.find((x) => x && x.id === fId) || null;
      visible =
        activeSavedFilter && typeof CORE.evaluateSavedTaskFilter === "function"
          ? allTasks.filter((t) => CORE.evaluateSavedTaskFilter(t, activeSavedFilter, todayStr))
          : allTasks;
      heading = activeSavedFilter ? activeSavedFilter.name : "Saved Filter";
    } else if (this.taskListFilter.startsWith("list:")) {
      activeListName = this.taskListFilter.slice(5);
      const lowList = activeListName.toLowerCase();
      visible = allTasks.filter((t) => String(t.listName || "").toLowerCase() === lowList);
      heading = activeListName;
    } else if (this.taskListFilter.startsWith("proj:")) {
      const pPath = this.taskListFilter.slice(5);
      activeVaultProj = vaultProjects.find((p) => p.path === pPath) || null;
      visible = allTasks.filter((t) => t.path === pPath);
      heading = activeVaultProj ? activeVaultProj.name : pPath.split("/").pop().replace(/\.md$/, "");
    } else {
      visible = allTasks;
      heading = "All Tasks";
    }

    const lookupNativeListSections = (listNm) => {
      if (!listNm || !data.nativeListSections) return [];
      if (Array.isArray(data.nativeListSections[listNm])) return data.nativeListSections[listNm];
      const low = String(listNm).toLowerCase();
      const found = Object.entries(data.nativeListSections).find(([k]) => String(k || "").toLowerCase() === low);
      return found && Array.isArray(found[1]) ? found[1] : [];
    };
    const rawActiveListSections = activeListName
      ? Array.from(
          new Set([
            ...lookupNativeListSections(activeListName),
            ...visible.map((t) => t.section).filter(Boolean),
          ])
        )
      : [];
    const activeListSections =
      activeListName && typeof CORE.orderTaskSections === "function"
        ? CORE.orderTaskSections(rawActiveListSections, s.taskSectionOrder?.[activeListName])
        : rawActiveListSections;

    const tq = (this.taskSearchQuery || "").trim().toLowerCase();
    const activePriFilter = this.taskPriorityFilter || "all";
    const activeTagFilter = (this.taskTagFilter || "").trim().toLowerCase();
    const curSortBy = ["default", "due", "priority", "title"].includes(s.tasksSortBy) ? s.tasksSortBy : "default";
    const prioRank = (rawP) => {
      const r = this._resolveTaskPrio(rawP);
      if (!r) return 9;
      if (r.id === "urgent") return 0;
      if (r.id === "high") return 1;
      if (r.id === "normal") return 2;
      if (r.id === "low") return 3;
      return 9;
    };
    const filteredVisible = visible
      .filter((t) => {
        if (activePriFilter !== "all") {
          const resolvedTaskPri = this._resolveTaskPrio(t.priority);
          const resolvedFilterPri = this._resolveTaskPrio(activePriFilter);
          const taskId = resolvedTaskPri ? resolvedTaskPri.id : String(t.priority || "").toLowerCase();
          const filterId = resolvedFilterPri ? resolvedFilterPri.id : activePriFilter;
          if (taskId !== filterId) return false;
        }
        if (activeTagFilter) {
          const tags = Array.isArray(t.tags) ? t.tags.map((x) => String(x || "").toLowerCase()) : [];
          if (!tags.includes(activeTagFilter)) return false;
        }
        if (tq) {
          const hay = `${t.text} ${t.listName || ""} ${t.section || ""} ${t.due || ""} ${(t.tags || []).map((x) => `#${x}`).join(" ")}`.toLowerCase();
          if (!hay.includes(tq)) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => {
        const ja = this._justAddedTexts.has(a.text.toLowerCase()) ? 1 : 0;
        const jb = this._justAddedTexts.has(b.text.toLowerCase()) ? 1 : 0;
        if (jb !== ja) return jb - ja;
        if (curSortBy === "due") {
          const da = a.due || "9999-12-31";
          const db = b.due || "9999-12-31";
          if (da !== db) return da.localeCompare(db);
          return (a.startTime || "99:99").localeCompare(b.startTime || "99:99");
        }
        if (curSortBy === "priority") {
          const pa = prioRank(a.priority);
          const pb = prioRank(b.priority);
          if (pa !== pb) return pa - pb;
          return (a.due || "9999-12-31").localeCompare(b.due || "9999-12-31");
        }
        if (curSortBy === "title") {
          return String(a.text || "").localeCompare(String(b.text || ""), undefined, { sensitivity: "base" });
        }
        if (activeListName && activeListName.toLowerCase() === "inbox") {
          const ca = a.created || "";
          const cb = b.created || "";
          if (cb !== ca) return cb.localeCompare(ca);
          return (b.line || 0) - (a.line || 0);
        }
        return 0;
      });
    const activeFilterCount = (activePriFilter !== "all" ? 1 : 0) + (activeTagFilter ? 1 : 0);
    const mh = top.createDiv({ cls: "at-panel-head at-tasks-stage-head" });
    const mhLeft = mh.createDiv({ cls: "at-proj-left at-tasks-stage-title" });
    if (activeVaultProj) {
      this.makePieRing(mhLeft, activeVaultProj.done, activeVaultProj.total, this._getProjectColor(heading));
    } else if (activeListName) {
      const prog =
        typeof CORE.computeProjectProgress === "function"
          ? CORE.computeProjectProgress(progressSrc, activeListName)
          : { total: visible.length, done: 0 };
      this.makePieRing(mhLeft, prog.done, Math.max(1, prog.total), this._getProjectColor(activeListName), 18);
    }
    mhLeft.createEl("h3", { cls: "at-panel-title", text: heading });
    mhLeft.createSpan({
      cls: "at-stage-count at-tasks-stage-count",
      text: String(filteredVisible.length),
      attr: { title: `${filteredVisible.length} open`, "aria-label": `${filteredVisible.length} open tasks` },
    });
    if (activeListName) {
      const hdrDl = this._getProjectDeadline(activeListName);
      const hdrDlBadge =
        hdrDl && typeof CORE.formatProjectDeadlineBadge === "function"
          ? CORE.formatProjectDeadlineBadge(hdrDl, todayStr)
          : null;
      if (hdrDlBadge) {
        const dlPill = mhLeft.createSpan({
          cls: `at-proj-deadline-pill is-header is-${hdrDlBadge.urgency}`,
          attr: { "data-proj-deadline": hdrDl, title: `Project deadline: ${hdrDl}` },
        });
        mountAtIcon(dlPill, "flag", { size: 10 });
        dlPill.createSpan({ text: hdrDlBadge.label });
      }
    } else if (activeProjectGroup) {
      const grpMemberLabels = [
        ...(activeProjectGroup.lists || []),
        ...(activeProjectGroup.projects || []).map((pp) => vaultProjects.find((v) => v.path === pp)?.name || pp.split("/").pop().replace(/\.md$/, "")),
      ];
      if (grpMemberLabels.length > 0) {
        mhLeft.createSpan({
          cls: "at-proj-group-hdr-badge",
          text: grpMemberLabels.slice(0, 4).join(" · ") + (grpMemberLabels.length > 4 ? ` +${grpMemberLabels.length - 4}` : ""),
        });
      }
    }
    const mhRight = mh.createDiv({ cls: "at-top-actions at-tasks-stage-acts" });
    // The collapse-all control governs the sections below. It is created here with
    // the header state, then moved below the composer so it sits with the list.
    const sectionTools = top.createDiv({
      cls: "at-tasks-section-tools",
      attr: { role: "group", "aria-label": "Task section controls" },
    });
    sectionTools.hidden = true;
    mh.toggleClass("has-search", visible.length > 12 || Boolean(this.taskSearchQuery));
    if (visible.length > 12 || this.taskSearchQuery) {
      const fInp = mhRight.createEl("input", {
        cls: "at-task-filter-inp",
        type: "search",
        placeholder: "Search…",
        attr: { "aria-label": "Search tasks", autocomplete: "off", spellcheck: "false" },
      });
      fInp.value = this.taskSearchQuery;
      fInp.addEventListener("input", () => {
        this.taskSearchQuery = fInp.value;
        this.taskListLimit = 50;
        const selStart = fInp.selectionStart ?? fInp.value.length;
        const selEnd = fInp.selectionEnd ?? selStart;
        const expectedTab = this.activeTab;
        const expectedCalMode = this.calMode;
        const expectedFilter = this.taskListFilter;
        if (this._taskFilterTimer) clearTimeout(this._taskFilterTimer);
        this._taskFilterTimer = setTimeout(async () => {
          this._taskFilterTimer = null;
          if (
            this.activeTab !== expectedTab ||
            this.calMode !== expectedCalMode ||
            this.taskListFilter !== expectedFilter
          ) {
            return;
          }
          await this.render({ preserveScroll: true });
          const fresh = this.contentEl.querySelector(".at-task-filter-inp");
          if (fresh) {
            fresh.focus();
            try {
              fresh.setSelectionRange(selStart, selEnd);
            } catch (_) {}
          }
        }, 160);
      });
    }

    const { pinned: pinnedTasks, regular: regularTasks } =
      typeof CORE.partitionPinnedTasks === "function"
        ? CORE.partitionPinnedTasks(filteredVisible)
        : { pinned: filteredVisible.filter((t) => t.pinned), regular: filteredVisible.filter((t) => !t.pinned) };
    const shownTasks = regularTasks.slice(0, this.taskListLimit);

    const viewKey = this.taskListFilter || "today";
    const savedViewModes = s.tasksViewModes && typeof s.tasksViewModes === "object" ? s.tasksViewModes : {};
    const savedModeForView = savedViewModes[viewKey] === "board" ? "board" : "list";
    // A preference for hiding automatic date buckets must not hide named sections.
    const hasSections = Boolean(activeListName && activeListSections.length);
    const groupKey = hasSections ? "sections:" + viewKey : viewKey;
    const curGroupMode = s.tasksGroupModes?.[groupKey] || (hasSections ? "grouped" : s.tasksGroupMode || "grouped");
    const setGroupMode = (mode) => {
      s.tasksGroupModes = { ...s.tasksGroupModes, [groupKey]: mode };
    };
    const curTaskDens = s.tasksDensity || "cozy";
    const triagePool = filteredVisible.filter((t) => !t.due || t.due < todayStr);
    const viewPlan =
      typeof CORE.resolveTasksViewPlan === "function"
        ? CORE.resolveTasksViewPlan({
            filter: viewKey,
            activeListName,
            activeListSections,
            shownTasks,
            totalVisibleCount: filteredVisible.length,
            searchQuery: tq,
            todayStr,
            dateFormat: s.dateFormat || "MMM D",
          })
        : {
            canBoard: filteredVisible.length > 0 && !tq && !["today", "overdue", "someday"].includes(viewKey),
            boardKind: activeListName ? "sections" : "urgency",
            canGroup: filteredVisible.length > 0 && !tq && viewKey !== "overdue" && viewKey !== "upcoming",
            groupKind: "urgency",
            canDensity: filteredVisible.length > 0,
            isInbox: Boolean(activeListName && activeListName.toLowerCase() === "inbox"),
            urgencyGroups: [],
            upcomingDateGroups: [],
            crossViewSections: [],
          };
    const isBoardMode = (viewPlan.canBoard || Boolean(activeProjectGroup && !tq)) && savedModeForView === "board";
    this.taskViewMode = isBoardMode ? "board" : "list";
    top.toggleClass("is-tasks-compact", curTaskDens === "compact");

    // Contextual exit pills only while actively inside a transient mode
    if (this.taskTriageActive && triagePool.length > 0) {
      const exitTriB = mhRight.createEl("button", {
        cls: "at-mini-btn active",
        attr: { type: "button", "data-action": "exit-triage" },
      });
      setAtButtonContent(exitTriB, "check", "Done Triaging", { size: 12 });
      exitTriB.addEventListener("click", () => {
        this.taskTriageActive = false;
        this.render({ preserveScroll: true });
      });
    }
    if (this.taskSelectMode || this._selectedTaskKeys.size > 0) {
      const exitSelB = mhRight.createEl("button", {
        cls: "at-mini-btn active",
        attr: { type: "button", "data-action": "exit-select" },
      });
      setAtButtonContent(
        exitSelB,
        "select-check",
        this._selectedTaskKeys.size > 0 ? `Selected (${this._selectedTaskKeys.size})` : "Done",
        { size: 12 }
      );
      exitSelB.addEventListener("click", () => {
        this.taskSelectMode = false;
        this._selectedTaskKeys.clear();
        this.render({ preserveScroll: true });
      });
    }
    if ((this.taskListFilter === "today" || this.taskListFilter === "overdue") && overdueTasks.length > 0) {
      const rollBtn = mhRight.createEl("button", {
        cls: "at-rollover-btn",
        text: `Roll over (${overdueTasks.length})`,
        attr: { title: `Move ${overdueTasks.length} overdue tasks to ${todayStr}` },
      });
      rollBtn.addEventListener("click", () => this.rolloverOverdueTasks(overdueTasks, todayStr));
    }
    if (activeVaultProj) {
      const openNoteB = mhRight.createEl("button", { cls: "at-mini-btn", attr: { type: "button" } });
      setAtButtonContent(openNoteB, "arrow-up-right", "Open Note", { iconPos: "right", size: 12 });
      openNoteB.addEventListener("click", () => this.openPath(activeVaultProj.path, true));
    }

    if (!this._collapsedTaskGroups) this._collapsedTaskGroups = new Set();
    if (typeof this._allGroupsCollapsed !== "boolean") this._allGroupsCollapsed = false;

    // 1-Click Expand All / Collapse All toggle (only shown when collapsible sections/groups actually render)
    let expandAllBtn = null;
    if (!isBoardMode && filteredVisible.length > 0) {
      const allCollapsed = Boolean(this._allGroupsCollapsed);
      expandAllBtn = sectionTools.createEl("button", {
        cls: `at-mini-btn ghost at-expand-all-btn${allCollapsed ? " is-collapsed" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-expand-all",
          "data-collapsed": allCollapsed ? "true" : "false",
          "aria-expanded": allCollapsed ? "false" : "true",
          title: allCollapsed ? "Expand all sections & groups" : "Collapse all sections & groups",
        },
      });
      setAtButtonContent(
        expandAllBtn,
        allCollapsed ? "chevron-down" : "chevron-up",
        allCollapsed ? "Expand All" : "Collapse All",
        { size: 11.5 }
      );
      expandAllBtn.setAttribute("aria-label", expandAllBtn.title);
      expandAllBtn.style.display = "none";
    }

    // Manage Sections popover/drawer directly in Tasks header (organize, reorder, rename, color, or create sections)
    const sectionBarActive = Boolean(
      (activeListName && this._addingSectionForList === activeListName) ||
      (!activeListName && this._addingSectionOpen)
    );
    const manageSecOpen = Boolean(this._manageSectionsOpen);
    // Sections live in the Display menu now; this wrap only hosts the popover (no toolbar button).
    const manageSecWrap = mhRight.createDiv({ cls: `at-manage-sec-wrap is-headless${manageSecOpen ? " is-open" : ""}` });
    if (manageSecOpen) {
      const targetSecList = activeListName || this._manageSectionsList || planLists[0] || "Inbox";
      const rawTargetSecs = Array.from(
        new Set([
          ...lookupNativeListSections(targetSecList),
          ...allTasks
            .filter((t) => String(t.listName || "").toLowerCase() === String(targetSecList).toLowerCase())
            .map((t) => t.section)
            .filter(Boolean),
        ])
      );
      const orderedTargetSecs =
        typeof CORE.orderTaskSections === "function"
          ? CORE.orderTaskSections(rawTargetSecs, s.taskSectionOrder?.[targetSecList])
          : rawTargetSecs;
      const secPalette = [
        ["", "Default"],
        ["#d9844e", "Copper"],
        ["#d4a853", "Amber"],
        ["#52b788", "Sage"],
        ["#6c9bd2", "Cobalt"],
        ["#a78bfa", "Violet"],
        ["#e07a6a", "Rose"],
      ];

      const secPop = manageSecWrap.createDiv({
        cls: "at-manage-sec-popover",
        attr: { role: "dialog", "aria-label": "Manage sections", "data-manage-sections-popover": "true" },
      });
      const spHead = secPop.createDiv({ cls: "at-ms-head" });
      spHead.createSpan({ cls: "at-ms-title", text: "Manage Sections" });
      if (!activeListName) {
        const listSel = spHead.createEl("select", {
          cls: "at-ms-list-sel",
          attr: { "aria-label": "List for section management" },
        });
        const listChoices = Array.from(new Set(["Inbox", ...planLists, targetSecList].filter(Boolean)));
        for (const ln of listChoices) {
          const opt = listSel.createEl("option", { value: ln, text: ln });
          if (ln === targetSecList) opt.selected = true;
        }
        listSel.addEventListener("change", () => {
          this._manageSectionsList = listSel.value;
          this.render({ preserveScroll: true });
        });
      } else {
        spHead.createSpan({ cls: "at-ms-list-pill", text: targetSecList });
      }
      const spClose = spHead.createEl("button", {
        cls: "at-ms-icon-btn",
        attr: { type: "button", title: "Close", "aria-label": "Close Manage Sections" },
      });
      mountAtIcon(spClose, "close", { size: 12 });
      spClose.addEventListener("click", (e) => {
        e.stopPropagation();
        this._manageSectionsOpen = false;
        this._manageSecColorOpen = "";
        this._manageSecRenaming = "";
        this.render({ preserveScroll: true });
      });

      secPop.createDiv({ cls: "at-ms-help", text: "Drag the grip to reorder. Drop Add task on a section or use +." });
      const spList = secPop.createDiv({ cls: "at-ms-list" });
      if (orderedTargetSecs.length === 0) {
        spList.createDiv({ cls: "at-ms-empty", text: `No sections in ${targetSecList} yet.` });
      } else {
        orderedTargetSecs.forEach((secName, idx) => {
          const cKey = typeof CORE.getSectionColorKey === "function" ? CORE.getSectionColorKey(targetSecList, secName) : `${targetSecList}::${secName}`;
          const secCol = s.taskSectionColors?.[cKey] || "";
          const row = spList.createDiv({
            cls: "at-ms-row",
            attr: { "data-ms-section": secName, "data-ms-list": targetSecList },
          });
          if (secCol) row.style.setProperty("--sec-accent", secCol);
          row.addEventListener("dragstart", (ev) => {
            this._draggedSection = { listName: targetSecList, name: secName };
            row.addClass("is-dragging");
            ev.dataTransfer?.setData("text/plain", secName);
          });
          row.addEventListener("dragover", (ev) => {
            if (!this._draggedSection || this._draggedSection.listName !== targetSecList || this._draggedSection.name === secName) return;
            ev.preventDefault();
            row.addClass("is-drop-target");
          });
          row.addEventListener("dragleave", () => row.removeClass("is-drop-target"));
          row.addEventListener("drop", async (ev) => {
            ev.preventDefault();
            row.removeClass("is-drop-target");
            const dragged = this._draggedSection;
            this._draggedSection = null;
            if (!dragged || dragged.listName !== targetSecList || dragged.name === secName) return;
            const next = orderedTargetSecs.slice();
            const fromI = next.indexOf(dragged.name);
            const toI = next.indexOf(secName);
            if (fromI < 0 || toI < 0) return;
            next.splice(fromI, 1);
            next.splice(toI, 0, dragged.name);
            await this.reorderNativeListSections(targetSecList, next);
          });
          row.addEventListener("dragend", () => {
            row.removeClass("is-dragging");
            this._draggedSection = null;
          });

          const grip = row.createSpan({ cls: "at-ms-grip", attr: { draggable: "true", title: "Drag to reorder", "aria-hidden": "true" } });
          mountAtIcon(grip, "grip-vertical", { size: 12 });

          const dot = row.createSpan({ cls: `at-ms-color-dot${secCol ? " has-color" : ""}`, attr: { "aria-hidden": "true" } });
          if (secCol) dot.style.background = secCol;

          if (this._manageSecRenaming === cKey) {
            const renInp = row.createEl("input", {
              cls: "at-ms-rename-inp",
              type: "text",
              attr: { "aria-label": `Rename section ${secName}` },
            });
            renInp.value = secName;
            let finished = false;
            const commitRen = async (save) => {
              if (finished) return;
              finished = true;
              const nv = renInp.value.trim();
              this._manageSecRenaming = "";
              if (save && nv && nv !== secName) {
                await this.renameNativeListSection(targetSecList, secName, nv);
              } else {
                this.render({ preserveScroll: true });
              }
            };
            renInp.addEventListener("keydown", (ev) => {
              ev.stopPropagation();
              if (ev.key === "Enter") {
                ev.preventDefault();
                commitRen(true);
              } else if (ev.key === "Escape") {
                ev.preventDefault();
                commitRen(false);
              }
            });
            renInp.addEventListener("blur", () => commitRen(true));
            setTimeout(() => {
              renInp.focus();
              renInp.select();
            }, 15);
          } else {
            row.createSpan({ cls: "at-ms-name", text: secName, attr: { title: secName } });
          }

          const ctrls = row.createDiv({ cls: "at-ms-ctrls" });
          const addHere = ctrls.createEl("button", {
            cls: "at-ms-icon-btn",
            attr: { type: "button", title: "Add task here", "aria-label": "Add task to " + secName },
          });
          mountAtIcon(addHere, "plus", { size: 14 });
          addHere.onclick = () => this.renderDroppedInlineComposer(this._sectionManagerSlot(row, {
            todayStr, tomorrowStr, taskListFilter: this.taskListFilter,
          }), { todayStr, planLists });
          const upB = ctrls.createEl("button", {
            cls: "at-ms-icon-btn",
            attr: { type: "button", title: "Move up", "aria-label": `Move ${secName} up`, "data-action": "ms-sec-up" },
          });
          upB.disabled = idx === 0;
          mountAtIcon(upB, "arrow-up", { size: 11.5 });
          upB.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            if (idx <= 0) return;
            const next = orderedTargetSecs.slice();
            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
            await this.reorderNativeListSections(targetSecList, next);
          });

          const dnB = ctrls.createEl("button", {
            cls: "at-ms-icon-btn",
            attr: { type: "button", title: "Move down", "aria-label": `Move ${secName} down`, "data-action": "ms-sec-down" },
          });
          dnB.disabled = idx === orderedTargetSecs.length - 1;
          mountAtIcon(dnB, "arrow-down", { size: 11.5 });
          dnB.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            if (idx >= orderedTargetSecs.length - 1) return;
            const next = orderedTargetSecs.slice();
            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
            await this.reorderNativeListSections(targetSecList, next);
          });

          const renB = ctrls.createEl("button", {
            cls: "at-ms-icon-btn",
            attr: { type: "button", title: "Rename section", "aria-label": `Rename ${secName}`, "data-action": "ms-sec-rename" },
          });
          mountAtIcon(renB, "edit-3", { size: 11.5 });
          renB.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this._manageSecRenaming = cKey;
            this._manageSecColorOpen = "";
            this.render({ preserveScroll: true });
          });

          const colB = ctrls.createEl("button", {
            cls: `at-ms-icon-btn${this._manageSecColorOpen === cKey ? " is-active" : ""}`,
            attr: { type: "button", title: "Section color", "aria-label": `Color ${secName}`, "data-action": "ms-sec-color" },
          });
          mountAtIcon(colB, "palette", { size: 11.5, accent: Boolean(secCol) });
          colB.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this._manageSecColorOpen = this._manageSecColorOpen === cKey ? "" : cKey;
            this.render({ preserveScroll: true });
          });

          const remove = ctrls.createEl("button", {
            cls: "at-ms-icon-btn at-ms-delete",
            attr: { type: "button", title: "Delete section", "aria-label": "Delete section " + secName },
          });
          mountAtIcon(remove, "trash", { size: 13 });
          remove.onclick = () => {
            spList.querySelector(".at-ms-confirm")?.remove();
            const prompt = spList.createDiv({ cls: "at-ms-confirm" });
            row.after(prompt);
            prompt.createDiv({ text: "Delete “" + secName + "”? Its tasks and notes will move to General." });
            const cancel = prompt.createEl("button", { text: "Cancel" });
            const confirm = prompt.createEl("button", { text: "Delete section", cls: "mod-warning" });
            cancel.onclick = () => { prompt.remove(); remove.focus(); };
            prompt.onkeydown = ev => {
              if (ev.key === "Escape") { ev.stopPropagation(); cancel.click(); }
            };
            confirm.onclick = async () => {
              confirm.disabled = true;
              try {
                await this.deleteNativeListSection(targetSecList, secName);
              } catch (err) {
                new Notice("Could not delete section: " + err.message);
              } finally {
                confirm.disabled = false;
              }
            };
            cancel.focus();
            prompt.scrollIntoView({ block: "nearest" });
          };

          if (this._manageSecColorOpen === cKey) {
            const swRow = spList.createDiv({ cls: "at-ms-swatches" });
            for (const [hex, lbl] of secPalette) {
              const sw = swRow.createEl("button", {
                cls: `at-sec-color-swatch${!hex ? " is-none" : ""}${secCol === hex ? " is-active" : ""}`,
                attr: { type: "button", title: lbl, "aria-label": `Set ${secName} color to ${lbl}` },
              });
              if (hex) sw.style.background = hex;
              else sw.setText("×");
              sw.addEventListener("click", async (ev) => {
                ev.stopPropagation();
                this._manageSecColorOpen = "";
                await this.setNativeSectionColor(targetSecList, secName, hex);
              });
            }
          }
        });
      }

      const spAdd = secPop.createDiv({ cls: "at-ms-add-row" });
      const spInp = spAdd.createEl("input", {
        cls: "at-ms-add-inp",
        type: "text",
        placeholder: `New section in ${targetSecList}…`,
        attr: { "aria-label": "New section name" },
      });
      const spAddBtn = spAdd.createEl("button", {
        cls: "at-mini-btn active",
        text: "Add",
        attr: { type: "button", "data-action": "ms-sec-create" },
      });
      const doAddSec = async () => {
        const nm = spInp.value.trim();
        if (!nm) return;
        spInp.value = "";
        await this.createNativeListSection(targetSecList, nm);
      };
      spAddBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        doAddSec();
      });
      spInp.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "Enter") {
          ev.preventDefault();
          doAddSec();
        } else if (ev.key === "Escape") {
          this._manageSectionsOpen = false;
          this.render({ preserveScroll: true });
        }
      });

      const onOutsideManageSec = (ev) => {
        if (!this._manageSectionsOpen || !manageSecWrap.isConnected) return;
        if (manageSecWrap.contains(ev.target) || ev.target.closest?.("[data-drag-insert-handle]")) return;
        this._manageSectionsOpen = false;
        this._manageSecColorOpen = "";
        this._manageSecRenaming = "";
        manageSecWrap.remove();
      };
      const onEscManageSec = (ev) => {
        if (ev.target.closest?.(".at-drop-inline-composer, .at-ms-rename-inp, .at-ms-confirm")) return;
        if (ev.key === "Escape" && this._manageSectionsOpen) {
          this._manageSectionsOpen = false;
          this._manageSecColorOpen = "";
          this._manageSecRenaming = "";
          this.render({ preserveScroll: true });
        }
      };
      // Use viewport coordinates even inside a scrolled or transformed Agenda pane.
      const placeSections = () => {
        if (!secPop.isConnected) return;
        const anchor = (viewMenuBtn || mhRight).getBoundingClientRect();
        const gap = 10;
        const w = window.innerWidth, h = window.innerHeight;
        const below = h - anchor.bottom - gap * 2;
        const above = anchor.top - gap * 2;
        const up = below < 320 && above > below;
        const available = Math.min(h - gap * 2, Math.max(240, up ? above : below));
        secPop.style.maxHeight = available + "px";
        secPop.style.left = Math.max(gap, Math.min(anchor.right - secPop.offsetWidth, w - gap - secPop.offsetWidth)) + "px";
        const y = up ? anchor.top - gap - secPop.offsetHeight : anchor.bottom + gap;
        secPop.style.top = Math.max(gap, Math.min(y, h - gap - secPop.offsetHeight)) + "px";
      };
      const tMs = setTimeout(() => {
        if (!secPop.isConnected) return;
        if (secPop.showPopover) {
          secPop.setAttribute("popover", "manual");
          secPop.showPopover();
        }
        placeSections();
        secPop.style.visibility = "visible";
        if (this._manageSecScroll?.list === targetSecList) spList.scrollTop = this._manageSecScroll.top;
        spList.addEventListener("scroll", () => {
          this._manageSecScroll = { list: targetSecList, top: spList.scrollTop };
        });
        if (!this._manageSecRenaming) spClose.focus({ preventScroll: true });
        window.addEventListener("resize", placeSections);
        document.addEventListener("scroll", placeSections, true);
        const observer = new ResizeObserver(placeSections);
        observer.observe(secPop);
        this._registerCleanup?.(() => {
          observer.disconnect();
          window.removeEventListener("resize", placeSections);
          document.removeEventListener("scroll", placeSections, true);
        });
        document.addEventListener("pointerdown", onOutsideManageSec, true);
        document.addEventListener("keydown", onEscManageSec, true);
      }, 0);
      this._registerCleanup?.(() => {
        clearTimeout(tMs);
        document.removeEventListener("pointerdown", onOutsideManageSec, true);
        document.removeEventListener("keydown", onEscManageSec, true);
      });
    }

    // Progressive Filter toggle pill — distinct sliders-horizontal icon (separate from Display!)
    const filterToggleBtn = mhRight.createEl("button", {
      cls: `at-mini-btn ghost at-tasks-filter-toggle${activeFilterCount > 0 ? " has-active-filter" : ""}`,
      attr: {
        type: "button",
        "data-action": "toggle-task-filters",
        "aria-label": activeFilterCount ? "Filter tasks (" + activeFilterCount + " active)" : "Filter tasks",
        "aria-expanded": "false",
        title: "Filter by priority, label, or save filter",
      },
    });
    setAtButtonContent(filterToggleBtn, "sliders-horizontal", "Filter", { size: 12, accent: activeFilterCount > 0 });
    if (activeFilterCount > 0) {
      filterToggleBtn.createSpan({ cls: "at-filter-toggle-badge", text: String(activeFilterCount) });
    }
    const canBoardHere = Boolean(viewPlan.canBoard || (activeProjectGroup && !tq));
    const showLayoutCtrl = canBoardHere;
    const showGroupingCtrl = !isBoardMode && !tq && Boolean(viewPlan.canGroup || activeProjectGroup || activeVaultProj || activeListName);
    const groupLabel = activeProjectGroup ? "Source"
      : ["sections", "cross-sections"].includes(viewPlan.groupKind) ? "Sections" : "Due date";
    const showSectionColor = isBoardMode ? viewPlan.boardKind === "sections" && !activeProjectGroup
      : curGroupMode === "grouped" && groupLabel === "Sections";
    const showSortCtrl = filteredVisible.length > 1;
    const showDensityCtrl = viewPlan.canDensity;
    const showCompletedTasks = Boolean(s.tasksShowCompleted);
    const jotsOn = typeof this._atSpaceOn === "function" ? this._atSpaceOn("jots") : this.plugin.settings.showJotsTab !== false;
    const showTasksQuickJot = s.showTasksQuickJot !== false;
    const taskColorPrefs = this._getTaskColorPrefs();
    const hasCustomColorPrefs =
      taskColorPrefs.priority !== "on" ||
      (showSectionColor && taskColorPrefs.section !== "on") ||
      (isBoardMode ? !taskColorPrefs.board : taskColorPrefs.project !== "hover");
    const hasDisplayCtrls = showLayoutCtrl || showGroupingCtrl || showSortCtrl || showDensityCtrl || true;
    const hasNonColorDisplay =
      (canBoardHere && isBoardMode) ||
      (showGroupingCtrl && curGroupMode === "flat") ||
      curSortBy !== "default" ||
      showCompletedTasks ||
      (jotsOn && !showTasksQuickJot) ||
      (showDensityCtrl && curTaskDens === "compact");
    const hasCustomDisplay = hasNonColorDisplay || hasCustomColorPrefs;
    const hasCustomView = hasCustomDisplay || this.taskTriageActive || this.taskSelectMode;

    const hasAnyVpAction =
      (triagePool.length > 0 && this.taskListFilter !== "upcoming") ||
      filteredVisible.length > 0;
    const hasViewMenu = hasDisplayCtrls || hasAnyVpAction;

    const viewMenuUid = (AtelierStudioView._viewMenuSeq = (AtelierStudioView._viewMenuSeq || 0) + 1);
    const viewPopoverId = `at-tasks-view-popover-${viewMenuUid}`;
    const viewPopoverLabelId = `at-tasks-view-label-${viewMenuUid}`;
    const viewAnchorName = `--at-tasks-view-anchor-${viewMenuUid}`;
    const supportsNativePopover = typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;
    const supportsInvokerCmd = typeof HTMLButtonElement !== "undefined" && "commandForElement" in HTMLButtonElement.prototype;
    const supportsAnchorPos =
      supportsNativePopover &&
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("anchor-name: --a") &&
      CSS.supports("position-area: block-end");

    let viewMenuWrap = null;
    let viewMenuBtn = null;
    let viewPopover = null;
    if (hasViewMenu) {
      viewMenuWrap = mhRight.createDiv({ cls: "at-tasks-view-menu-wrap" });
      const viewBtnAttr = {
        type: "button",
        "data-action": "tasks-view-menu",
        "aria-label": "Display options",
        "aria-controls": viewPopoverId,
        "aria-expanded": this._viewMenuOpen ? "true" : "false",
        title: "Display layout, grouping, sort, and completed tasks",
      };
      if (supportsNativePopover) {
        if (supportsInvokerCmd) {
          viewBtnAttr.commandfor = viewPopoverId;
          viewBtnAttr.command = "toggle-popover";
        } else {
          viewBtnAttr.popovertarget = viewPopoverId;
          viewBtnAttr.popovertargetaction = "toggle";
        }
      }
      viewMenuBtn = viewMenuWrap.createEl("button", {
        cls: `at-mini-btn ghost at-tasks-view-menu-btn${this._viewMenuOpen ? " active" : ""}${hasCustomView ? " has-active-mode" : ""}`,
        attr: viewBtnAttr,
      });
      setAtButtonContent(viewMenuBtn, "layout-grid", "Display", { size: 12 });
      if (hasCustomView) viewMenuBtn.createSpan({ cls: "at-view-menu-dot", attr: { "aria-hidden": "true" } });
      if (supportsAnchorPos) {
        viewMenuBtn.style.setProperty("anchor-name", viewAnchorName);
      }

      const viewPopoverAttr = {
        id: viewPopoverId,
        role: "dialog",
        "aria-labelledby": viewPopoverLabelId,
      };
      if (supportsNativePopover) {
        viewPopoverAttr.popover = "auto";
      }
      viewPopover = viewMenuWrap.createDiv({
        cls: `at-tasks-view-popover${this._viewMenuOpen ? " is-open" : ""}`,
        attr: viewPopoverAttr,
      });
      if (supportsAnchorPos) {
        viewPopover.style.setProperty("position-anchor", viewAnchorName);
      }
      // Screen-reader-only accessible label via aria-labelledby (never aria-label on container, which triggers Obsidian hover tooltips)
      viewPopover.createSpan({
        cls: "at-sr-only",
        text: "Display options",
        attr: { id: viewPopoverLabelId },
      });
    } else {
      this._viewMenuOpen = false;
      this._viewMenuPreserving = false;
    }

    const insertOptions = {
      stageEl: main,
      getCtx: () => ({
        todayStr,
        tomorrowStr,
        activeListName,
        activeVaultProj,
        planLists,
        nativeListPaths: data.nativeListPaths || {},
        taskListFilter: this.taskListFilter,
      }),
    };


    if (hasViewMenu && viewMenuBtn && viewPopover) {
    const positionViewPopoverFallback = () => {
      if (supportsAnchorPos) return;
      if (!viewMenuBtn.isConnected || !viewPopover.isConnected) return;
      const rect = viewMenuBtn.getBoundingClientRect();
      const popW = Math.min(viewPopover.offsetWidth || 256, Math.max(200, window.innerWidth - 20));
      const popH = viewPopover.offsetHeight || 220;
      const left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.right - popW));
      const fitsBelow = rect.bottom + 6 + popH <= window.innerHeight - 10;
      const fitsAbove = rect.top - popH - 6 >= 10;
      const flipAbove = !fitsBelow && fitsAbove;
      const top = flipAbove
        ? Math.max(10, rect.top - popH - 6)
        : Math.max(10, Math.min(window.innerHeight - popH - 10, rect.bottom + 6));
      viewPopover.style.position = "fixed";
      viewPopover.style.inset = "auto";
      viewPopover.style.margin = "0";
      viewPopover.style.left = `${Math.round(left)}px`;
      viewPopover.style.top = `${Math.round(top)}px`;
      viewPopover.style.transformOrigin = flipAbove ? "bottom right" : "top right";
    };

    const syncViewPopoverState = (isOpen) => {
      this._viewMenuOpen = Boolean(isOpen);
      viewPopover.classList.toggle("is-open", this._viewMenuOpen);
      viewMenuBtn.classList.toggle("active", this._viewMenuOpen);
      viewMenuBtn.setAttribute("aria-expanded", this._viewMenuOpen ? "true" : "false");
    };

    const closeViewPopover = ({ restoreFocus = false } = {}) => {
      this._viewMenuPreserving = false;
      this._viewMenuSilentReopen = false;
      this._viewMenuRestoreFocus = "";
      this._viewMenuEnterFocus = false;
      if (supportsNativePopover) {
        try {
          if (viewPopover.matches(":popover-open")) viewPopover.hidePopover();
        } catch (_) {}
      }
      syncViewPopoverState(false);
      if (restoreFocus && viewMenuBtn.isConnected) {
        viewMenuBtn.focus({ preventScroll: true });
      }
    };

    const focusFirstViewControl = () => {
      const target =
        viewPopover.querySelector(".at-vp-seg-btn.is-active") ||
        viewPopover.querySelector(".at-vp-row:not([disabled])") ||
        viewPopover.querySelector("button:not([disabled])");
      if (target) target.focus({ preventScroll: true });
    };

    const rerenderKeepingViewPopover = (focusSelector = "") => {
      this._viewMenuOpen = true;
      this._viewMenuSilentReopen = true;
      this._viewMenuRestoreFocus = focusSelector;
      this._viewMenuPreserving = true;
      this.render({ preserveScroll: true });
    };

    viewMenuBtn.addEventListener("pointerdown", () => {
      this._viewMenuEnterFocus = false;
    });

    viewMenuBtn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        this._viewMenuEnterFocus = true;
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (!this._viewMenuOpen) {
          this._viewMenuEnterFocus = true;
          viewMenuBtn.click();
        } else {
          focusFirstViewControl();
        }
      }
    });

    if (supportsNativePopover) {
      viewPopover.addEventListener("toggle", (e) => {
        if (!viewPopover.isConnected || this._viewMenuPreserving) return;
        const isOpen = e.newState === "open";
        syncViewPopoverState(isOpen);
        if (isOpen) {
          positionViewPopoverFallback();
          if (this._viewMenuEnterFocus) {
            this._viewMenuEnterFocus = false;
            focusFirstViewControl();
          }
        }
      });
    } else {
      viewMenuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const next = !this._viewMenuOpen;
        syncViewPopoverState(next);
        if (next) {
          positionViewPopoverFallback();
          if (this._viewMenuEnterFocus) {
            this._viewMenuEnterFocus = false;
            focusFirstViewControl();
          }
        }
      });
      const onOutsideViewMenu = (e) => {
        if (!this._viewMenuOpen) return;
        if (!viewMenuWrap.isConnected) return;
        if (viewMenuWrap.contains(e.target)) return;
        closeViewPopover();
      };
      document.addEventListener("pointerdown", onOutsideViewMenu);
      this._registerCleanup?.(() => {
        document.removeEventListener("pointerdown", onOutsideViewMenu);
      });
    }

    const onDocFocusIn = (e) => {
      if (!this._viewMenuOpen || this._viewMenuPreserving) return;
      if (!viewPopover.isConnected || !viewMenuWrap.isConnected) return;
      if (viewPopover.contains(e.target) || viewMenuBtn.contains(e.target)) return;
      closeViewPopover();
    };
    const onDocEscViewMenu = (e) => {
      if (e.key === "Escape" && this._viewMenuOpen && viewPopover.isConnected) {
        e.preventDefault();
        e.stopPropagation();
        closeViewPopover({ restoreFocus: true });
      }
    };
    const onWinResizeViewMenu = () => {
      if (this._viewMenuOpen && viewPopover.isConnected) {
        positionViewPopoverFallback();
      }
    };
    document.addEventListener("focusin", onDocFocusIn);
    document.addEventListener("keydown", onDocEscViewMenu);
    window.addEventListener("resize", onWinResizeViewMenu);
    this._registerCleanup?.(() => {
      document.removeEventListener("focusin", onDocFocusIn);
      document.removeEventListener("keydown", onDocEscViewMenu);
      window.removeEventListener("resize", onWinResizeViewMenu);
    });

    // Keyboard navigation inside popover: ArrowLeft/Right within radiogroups, ArrowUp/Down across rows, Home/End
    viewPopover.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeViewPopover({ restoreFocus: true });
        return;
      }
      const active = document.activeElement;
      if (!active || !viewPopover.contains(active)) return;
      const radioGroup = active.closest('[role="radiogroup"]');
      if (radioGroup && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const radios = Array.from(radioGroup.querySelectorAll('[role="radio"]:not([disabled])'));
        const idx = radios.indexOf(active);
        if (idx >= 0 && radios.length > 1) {
          e.preventDefault();
          const next = (idx + (e.key === "ArrowRight" ? 1 : -1) + radios.length) % radios.length;
          radios[next].focus();
          radios[next].click();
        }
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        const rowStops = [];
        viewPopover.querySelectorAll('.at-vp-control-row, .at-vp-row, .at-vp-reset-btn').forEach((node) => {
          if (!node.getClientRects().length) return;
          if (node.classList.contains("at-vp-control-row")) {
            const stop = node.querySelector('[role="radio"].is-active') || node.querySelector('[role="radio"]');
            if (stop) rowStops.push(stop);
          } else if (!node.disabled) {
            rowStops.push(node);
          }
        });
        if (rowStops.length === 0) return;
        const curRow = active.closest(".at-vp-control-row") || active;
        let curIdx = rowStops.findIndex((sEl) => sEl === curRow || sEl.closest(".at-vp-control-row") === curRow);
        if (curIdx < 0) curIdx = 0;
        e.preventDefault();
        const nextIdx =
          e.key === "Home"
            ? 0
            : e.key === "End"
            ? rowStops.length - 1
            : (curIdx + (e.key === "ArrowDown" ? 1 : -1) + rowStops.length) % rowStops.length;
        rowStops[nextIdx].focus();
      }
    });

    // Section 1: Display (Context-aware segmented controls — only shows controls that actually apply to this view!)
    if (hasDisplayCtrls) {
      const dispHead = viewPopover.createDiv({ cls: "at-vp-sec-head" });
      dispHead.createDiv({ cls: "at-vp-section-lbl", text: "Display options" });
      {
        const resetViewBtn = dispHead.createEl("button", {
          cls: "at-vp-reset-btn",
          text: "Reset",
          attr: { type: "button", "data-action": "reset-task-view" },
        });
        resetViewBtn.hidden = !hasCustomDisplay;
        resetViewBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const isKb = e.detail === 0;
          if (showLayoutCtrl) {
            const nextModes = Object.assign({}, savedViewModes);
            delete nextModes[viewKey];
            s.tasksViewModes = nextModes;
            this.taskViewMode = "list";
          }
          if (showGroupingCtrl) setGroupMode("grouped");
          s.tasksSortBy = "default";
          s.tasksShowCompleted = false;
          s.showTasksQuickJot = true;
          s.tasksQuickJotCollapsed = false;
          this._quickJotManualExpand = false;
          s.taskColorPriority = true;
          if (showSectionColor) s.taskColorSectionHeader = true;
          if (isBoardMode) s.taskBoardAccent = true;
          else {
            s.taskBoardAccent = taskColorPrefs.board;
            s.taskColorProjectCue = "hover";
          }
          if (showDensityCtrl) s.tasksDensity = "cozy";
          this._syncTaskColorAttrs(layout);
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
          const focusTarget = showLayoutCtrl
            ? '[data-task-view="list"]'
            : showGroupingCtrl
            ? '[data-group-mode="grouped"]'
            : '[data-task-density="cozy"]';
          rerenderKeepingViewPopover(isKb ? focusTarget : "");
        });
      }
    }

    const addVpSegmentedControl = ({ key, label, items, activeId, dataAttr, onSelect, stacked = false, liveUpdate = false, parent = viewPopover }) => {
      const lblId = `at-vp-${key}-lbl-${viewMenuUid}`;
      const row = parent.createDiv({
        cls: `at-vp-control-row${stacked ? " is-stacked" : ""}`,
        attr: { "data-vp-control": key },
      });
      row.createSpan({ cls: "at-vp-control-lbl", text: label, attr: { id: lblId } });
      const seg = row.createDiv({
        cls: "at-vp-seg-group",
        attr: { role: "radiogroup", "aria-labelledby": lblId },
      });
      let currentActiveId = activeId;
      const segBtns = [];
      for (const item of items) {
        const active = currentActiveId === item.id;
        const btn = seg.createEl("button", {
          cls: `at-vp-seg-btn${active ? " is-active" : ""}`,
          attr: {
            type: "button",
            role: "radio",
            tabindex: active ? "0" : "-1",
            "aria-checked": active ? "true" : "false",
            [dataAttr]: item.id,
            ...(item.title ? { title: item.title } : {}),
          },
        });
        if (item.icon) mountAtIcon(btn, item.icon, { size: 12, accent: active });
        btn.createSpan({ text: item.label });
        segBtns.push({ id: item.id, btn });
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (currentActiveId === item.id) return;
          const isKb = e.detail === 0;
          currentActiveId = item.id;
          if (liveUpdate) {
            for (const entry of segBtns) {
              const isNow = entry.id === item.id;
              entry.btn.toggleClass("is-active", isNow);
              entry.btn.tabIndex = isNow ? 0 : -1;
              entry.btn.setAttribute("aria-checked", isNow ? "true" : "false");
            }
            await onSelect(item.id);
            return;
          }
          await onSelect(item.id);
          rerenderKeepingViewPopover(isKb ? `[${dataAttr}="${item.id}"]` : "");
        });
      }
      return row;
    };

    if (showLayoutCtrl) {
      addVpSegmentedControl({
        key: "layout",
        label: "Layout",
        activeId: isBoardMode ? "board" : "list",
        dataAttr: "data-task-view",
        items: [
          { id: "list", label: "List", icon: "layout-list" },
          { id: "board", label: "Board", icon: "layout-cards" },
        ],
        onSelect: async (val) => {
          const nextModes = Object.assign({}, savedViewModes);
          if (val === "board") nextModes[viewKey] = "board";
          else delete nextModes[viewKey];
          s.tasksViewModes = nextModes;
          if (activeProjectGroup) {
            activeProjectGroup.viewMode = val === "board" ? "board" : "list";
          }
          this.taskViewMode = val;
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
        },
      });
    }

    // Context-aware Grouping: only shown in List mode when grouping genuinely produces distinct groups/sections
    if (showGroupingCtrl) {
      addVpSegmentedControl({
        key: "grouping",
        label: "Group by",
        activeId: curGroupMode === "flat" ? "flat" : "grouped",
        dataAttr: "data-group-mode",
        items: [
          { id: "grouped", label: groupLabel, title: "Group tasks in this view only" },
          { id: "flat", label: "None", title: "Hide group headings in this view" },
        ],
        onSelect: async (val) => {
          setGroupMode(val);
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
        },
      });
    }

    if (showDensityCtrl) {
      addVpSegmentedControl({
        key: "density",
        label: "Density",
        activeId: curTaskDens === "compact" ? "compact" : "cozy",
        dataAttr: "data-task-density",
        items: [
          { id: "cozy", label: "Cozy" },
          { id: "compact", label: "Compact" },
        ],
        onSelect: async (val) => {
          s.tasksDensity = val;
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
        },
      });
    }

    if (showSortCtrl) {
      addVpSegmentedControl({
        key: "sort",
        label: "Sort by",
        activeId: curSortBy,
        dataAttr: "data-task-sort",
        stacked: true,
        items: [
          { id: "default", label: "Manual" },
          { id: "due", label: "Due" },
          { id: "priority", label: "Priority" },
          { id: "title", label: "Title" },
        ],
        onSelect: async (val) => {
          s.tasksSortBy = val;
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
        },
      });
    }

    viewPopover.createEl("hr", { cls: "at-vp-divider" });
    const addSwitch = (row) => {
      row.createSpan({ cls: "at-vp-switch", attr: { "aria-hidden": "true" } });
    };

    // Show completed tasks toggle directly inside Display
    {
      const compRow = viewPopover.createEl("button", {
        cls: `at-vp-row${showCompletedTasks ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-show-completed",
          "aria-pressed": showCompletedTasks ? "true" : "false",
        },
      });
      const compLeft = compRow.createSpan({ cls: "at-vp-row-left" });
      mountAtIcon(compLeft, "check-square", { size: 13, accent: showCompletedTasks });
      compLeft.createSpan({ text: "Show completed" });
      addSwitch(compRow);
      compRow.addEventListener("click", async (e) => {
        e.stopPropagation();
        const isKb = e.detail === 0;
        s.tasksShowCompleted = !showCompletedTasks;
        this.plugin.playSound?.("morph");
        await this.plugin.saveSettings();
        rerenderKeepingViewPopover(isKb ? '[data-action="toggle-show-completed"]' : "");
      });
    }

    // Quick Jot strip toggle directly inside Display (show or hide in 1 click)
    if (jotsOn) {
      const qjRow = viewPopover.createEl("button", {
        cls: `at-vp-row${showTasksQuickJot ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-tasks-quickjot",
          "aria-pressed": showTasksQuickJot ? "true" : "false",
        },
      });
      const qjLeft = qjRow.createSpan({ cls: "at-vp-row-left" });
      mountAtIcon(qjLeft, "note", { size: 13, accent: showTasksQuickJot });
      qjLeft.createSpan({ text: "Quick Jot" });
      addSwitch(qjRow);
      qjRow.addEventListener("click", async (e) => {
        e.stopPropagation();
        const isKb = e.detail === 0;
        const nextShow = !showTasksQuickJot;
        s.showTasksQuickJot = nextShow;
        if (nextShow) {
          s.tasksQuickJotCollapsed = false;
          this._quickJotManualExpand = true;
        }
        this.plugin.playSound?.("morph");
        await this.plugin.saveSettings();
        rerenderKeepingViewPopover(isKb ? '[data-action="toggle-tasks-quickjot"]' : "");
      });
    }

    // Calendar events inside Today / Upcoming (native rows; off = tasks only)
    if (!activeListName && (this.taskListFilter === "today" || this.taskListFilter === "upcoming")) {
      const evOn = s.showTaskListEvents !== false;
      const evRow = viewPopover.createEl("button", {
        cls: `at-vp-row${evOn ? " is-active" : ""}`,
        attr: { type: "button", "data-action": "toggle-list-events", "aria-pressed": evOn ? "true" : "false" },
      });
      const evLeft = evRow.createSpan({ cls: "at-vp-row-left" });
      mountAtIcon(evLeft, "calendar", { size: 13, accent: evOn });
      evLeft.createSpan({ text: "Calendar events" });
      addSwitch(evRow);
      evRow.addEventListener("click", async (e) => {
        e.stopPropagation();
        const isKb = e.detail === 0;
        s.showTaskListEvents = !evOn;
        this.plugin.playSound?.("morph");
        await this.plugin.saveSettings();
        rerenderKeepingViewPopover(isKb ? '[data-action="toggle-list-events"]' : "");
      });
    }

    // Section 1b: Granular User-Controlled Task Color Preferences (instant live DOM updates, zero re-render jank!)
    {
      const colors = viewPopover.createEl("details", { cls: "at-vp-colors" });
      colors.open = Boolean(this._viewColorsExpanded);
      const summary = colors.createEl("summary", { cls: "at-vp-row" });
      const colorLabel = summary.createSpan({ cls: "at-vp-row-left" });
      mountAtIcon(colorLabel, "palette", { size: 13 });
      colorLabel.createSpan({ text: "Colors & accents" });
      summary.createSpan({ cls: "at-vp-arrow", attr: { "aria-hidden": "true" }, text: "›" });
      colors.addEventListener("toggle", () => {
        if (!colors.isConnected) return;
        this._viewColorsExpanded = colors.open;
        positionViewPopoverFallback();
        if (colors.open && this._viewMenuOpen) colors.scrollIntoView({ block: "nearest" });
      });
      const colorBody = colors.createDiv({ cls: "at-vp-color-body" });

      const syncColorIndicators = () => {
        const prefs = this._getTaskColorPrefs();
        const custom = hasNonColorDisplay || prefs.priority !== "on" ||
          (showSectionColor && prefs.section !== "on") ||
          (isBoardMode ? !prefs.board : prefs.project !== "hover");
        viewPopover.querySelector(".at-vp-reset-btn").hidden = !custom;
        viewMenuBtn.toggleClass("has-active-mode", Boolean(custom || this.taskTriageActive || this.taskSelectMode));
      };
      const addLiveColorToggle = ({ action, icon, label, settingKey, initialOn }) => {
        let isOn = Boolean(initialOn);
        const row = colorBody.createEl("button", {
          cls: `at-vp-row${isOn ? " is-active" : ""}`,
          attr: {
            type: "button",
            "data-action": action,
            "aria-pressed": isOn ? "true" : "false",
          },
        });
        const left = row.createSpan({ cls: "at-vp-row-left" });
        const icoWrap = left.createSpan({ cls: "at-vp-ico-slot" });
        mountAtIcon(icoWrap, icon, { size: 13, accent: isOn });
        left.createSpan({ text: label });
        addSwitch(row);
        row.addEventListener("click", async (e) => {
          e.stopPropagation();
          isOn = !isOn;
          s[settingKey] = isOn;
          row.toggleClass("is-active", isOn);
          row.setAttribute("aria-pressed", isOn ? "true" : "false");
          syncColorIndicators();
          icoWrap.empty();
          mountAtIcon(icoWrap, icon, { size: 13, accent: isOn });
          this._syncTaskColorAttrs(layout);
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
        });
      };

      addLiveColorToggle({
        action: "toggle-task-color-priority",
        icon: "circle-dot",
        label: "Priority colors",
        settingKey: "taskColorPriority",
        initialOn: taskColorPrefs.priority === "on",
      });

      if (showSectionColor) addLiveColorToggle({
        action: "toggle-task-color-section",
        icon: "palette",
        label: "Section header colors",
        settingKey: "taskColorSectionHeader",
        initialOn: taskColorPrefs.section === "on",
      });

      if (isBoardMode) addLiveColorToggle({
        action: "toggle-board-accent",
        icon: "palette",
        label: "Scheduled card accents",
        settingKey: "taskBoardAccent",
        initialOn: taskColorPrefs.board,
      });
      else addVpSegmentedControl({
        key: "project-color",
        parent: colorBody,
        label: "Project & schedule accent",
        activeId: taskColorPrefs.project === "board" ? "off" : taskColorPrefs.project,
        dataAttr: "data-task-color-project-opt",
        stacked: true,
        liveUpdate: true,
        items: [
          { id: "hover", label: "Hover", title: "Hover only — calm monochrome at rest, right-edge tint on hover" },
          { id: "rail", label: "Left rail", title: "Subtle 3px left accent rail on list rows too" },
          { id: "off", label: "Off", title: "Hide list accents" },
        ],
        onSelect: async (val) => {
          s.taskBoardAccent = taskColorPrefs.board;
          s.taskColorProjectCue = val;
          syncColorIndicators();
          this._syncTaskColorAttrs(layout);
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
        },
      });
    }

    // Section 2: Actions (only rendered when >= 1 action applies — zero orphaned headers or dividers!)
    const vpActions = [];
    if (triagePool.length > 0 && this.taskListFilter !== "upcoming") {
      vpActions.push({
        cls: `at-vp-row${this.taskTriageActive ? " is-active" : ""}`,
        action: "toggle-triage",
        icon: this.taskTriageActive ? "check" : "triage",
        accent: this.taskTriageActive,
        label: this.taskTriageActive ? "Done Triaging" : "Triage Queue",
        val: String(triagePool.length),
        onClick: () => {
          this.taskTriageActive = !this.taskTriageActive;
          this.taskTriageIdx = 0;
          closeViewPopover();
          this.render({ preserveScroll: true });
        },
      });
    }
    {
      const secListName = activeListName || this._manageSectionsList || planLists[0] || "Inbox";
      const secCount = Array.from(
        new Set([
          ...(data.nativeListSections?.[secListName] || []),
          ...allTasks
            .filter((t) => String(t.listName || "").toLowerCase() === String(secListName).toLowerCase())
            .map((t) => t.section)
            .filter(Boolean),
        ])
      ).length;
      vpActions.unshift({
        cls: `at-vp-row${this._manageSectionsOpen ? " is-active" : ""}`,
        action: "manage-sections",
        icon: "layers",
        accent: Boolean(this._manageSectionsOpen),
        label: "Manage sections",
        val: activeListName ? String(secCount) : "",
        onClick: () => {
          closeViewPopover();
          this._manageSecScroll = null;
          this._manageSectionsOpen = true;
          if (activeListName) this._manageSectionsList = activeListName;
          this.render({ preserveScroll: true });
        },
      });
    }
    if (filteredVisible.length > 0) {
      const selActive = Boolean(this.taskSelectMode || this._selectedTaskKeys.size > 0);
      vpActions.push({
        cls: `at-vp-row${selActive ? " is-active" : ""}`,
        action: "toggle-select",
        icon: "select-check",
        accent: selActive,
        label: selActive ? "Exit Multi-Select" : "Multi-Select",
        val: this._selectedTaskKeys.size > 0 ? String(this._selectedTaskKeys.size) : selActive ? "On" : "",
        onClick: () => {
          if (this.taskSelectMode || this._selectedTaskKeys.size > 0) {
            this.taskSelectMode = false;
            this._selectedTaskKeys.clear();
          } else {
            this.taskSelectMode = true;
          }
          closeViewPopover();
          this.render({ preserveScroll: true });
        },
      });
    }

    if (vpActions.length > 0) {
      if (hasDisplayCtrls) viewPopover.createEl("hr", { cls: "at-vp-divider" });
      viewPopover.createDiv({ cls: "at-vp-section-lbl", text: "ACTIONS" });
      for (const act of vpActions) {
        const row = viewPopover.createEl("button", {
          cls: act.cls,
          attr: { type: "button", "data-action": act.action },
        });
        const left = row.createSpan({ cls: "at-vp-row-left" });
        mountAtIcon(left, act.icon, { size: 13, accent: Boolean(act.accent) });
        left.createSpan({ text: act.label });
        if (act.val) row.createSpan({ cls: "at-vp-val", text: act.val });
        if (act.action === "manage-sections") {
          row.title = "Click to manage sections · Drag into the view to create a section";
          row.style.touchAction = "none";
          row.style.cursor = "grab";
          this._bindDragInsertHandle(row, {
            ...insertOptions,
            onLift: () => closeViewPopover(),
            onSectionDrop: (slot) => {
              const list = slot.listName || activeListName || this._manageSectionsList || planLists[0] || "Inbox";
              const anchor = slot.mountAnchor;
              if (!anchor?.isConnected) return;
              main.querySelector("[data-section-draft]")?.remove();
              const form = document.createElement(anchor.matches("li, ul") ? "li" : "div");
              form.className = "at-new-section-bar";
              form.dataset.sectionDraft = "true";
              const input = form.createEl("input", {
                cls: "at-new-section-inp",
                placeholder: `New section in ${list}…`,
                attr: { "aria-label": "New section name" },
              });
              const create = form.createEl("button", { cls: "at-mini-btn active", text: "Create section", attr: { type: "button" } });
              const cancel = form.createEl("button", { cls: "at-sec-link", text: "Cancel", attr: { type: "button" } });
              const submit = async () => {
                if (!input.value.trim() || create.disabled) return;
                create.disabled = true;
                try {
                  if (await this.createNativeListSection(list, input.value, slot)) form.remove();
                  else input.focus();
                } finally {
                  create.disabled = false;
                }
              };
              create.onclick = submit;
              cancel.onclick = () => form.remove();
              input.onkeydown = (ev) => {
                ev.stopPropagation();
                if (ev.isComposing) return;
                if (ev.key === "Enter") { ev.preventDefault(); submit(); }
                if (ev.key === "Escape") form.remove();
              };
              const group = anchor.closest("details");
              if (group) group.open = true;
              anchor[slot.mountPlacement](form);
              input.focus();
            },
          });
          row.setAttribute("aria-haspopup", "dialog");
          row.createSpan({ cls: "at-vp-arrow", attr: { "aria-hidden": "true" }, text: "›" });
        }
        row.addEventListener("click", (e) => {
          e.stopPropagation();
          act.onClick();
        });
      }
    }

    // Re-open silently in top layer when re-rendering while user adjusts Display options
    if (this._viewMenuOpen) {
      const wasSilent = Boolean(this._viewMenuSilentReopen);
      const restoreSel = this._viewMenuRestoreFocus || "";
      this._viewMenuSilentReopen = false;
      this._viewMenuRestoreFocus = "";
      this._viewMenuPreserving = false;
      if (wasSilent) viewPopover.classList.add("no-anim");
      if (supportsNativePopover) {
        try {
          if (!viewPopover.matches(":popover-open")) viewPopover.showPopover();
        } catch (_) {}
      }
      syncViewPopoverState(true);
      positionViewPopoverFallback();
      if (restoreSel) {
        const target = viewPopover.querySelector(restoreSel);
        if (target) target.focus();
      }
      if (wasSilent) {
        requestAnimationFrame(() => {
          if (viewPopover.isConnected) viewPopover.classList.remove("no-anim");
        });
      }
    } else {
      this._viewMenuPreserving = false;
    }
    }

    const tomorrowStr = window.moment(todayStr).add(1, "days").format("YYYY-MM-DD");
    const nextWeekStr = window.moment(todayStr).add(7, "days").format("YYYY-MM-DD");

    // 1-by-1 Calm Task Triage Spotlight (only visible when user clicks Triage)
    const dfTriage = s.dateFormat || "MMM D";
    if (this.taskTriageActive && triagePool.length > 0) {
      const idx = (this.taskTriageIdx || 0) % triagePool.length;
      const curT = triagePool[idx];
      const tCard = top.createDiv({ cls: "at-task-triage-card" });
      const tHead = tCard.createDiv({ cls: "at-task-triage-head" });
      tHead.createSpan({ cls: "at-ob-kicker", text: `TRIAGE · ${idx + 1} OF ${triagePool.length}` });
      tHead.createSpan({
        cls: "at-panel-meta",
        text: curT.due ? `Overdue · ${CORE.formatDateDisplay(curT.due, dfTriage, todayStr)}` : curT.listName || curT.source || "Unscheduled",
      });
      const tTitle = tCard.createDiv({ cls: "at-task-triage-title", text: curT.text });
      tTitle.addEventListener("click", () => this.openTaskInspector(curT));
      const tActs = tCard.createDiv({ cls: "at-task-triage-acts" });
      const addTriBtn = (lbl, cls, fn, icon = "", iconPos = "left") => {
        const b = tActs.createEl("button", { cls, attr: { type: "button" } });
        if (icon) setAtButtonContent(b, icon, lbl, { size: icon === "timer" ? 13 : 12, iconPos, accent: icon === "timer" });
        else b.setText(lbl);
        b.addEventListener("click", fn);
      };
      addTriBtn("Today", "at-action-btn accent", () => this.rescheduleTaskToDate(curT, todayStr));
      addTriBtn("Tomorrow", "at-action-btn", () => this.rescheduleTaskToDate(curT, tomorrowStr));
      addTriBtn("Next Week", "at-action-btn", () => this.rescheduleTaskToDate(curT, nextWeekStr));
      addTriBtn(`${s.focusMinutes || 25}m`, "at-mini-btn ghost", () => this.plugin.startFocusOnTask(curT.text, curT, this), "timer");
      addTriBtn("Done", "at-mini-btn ghost", () => this.toggleTask(curT), "check");
      if (triagePool.length > 1) {
        addTriBtn("Skip", "at-sec-link", () => {
          this.taskTriageIdx = (idx + 1) % triagePool.length;
          this.render({ preserveScroll: true });
        }, "arrow-right", "right");
      }
    }

    // Inline + New Section bar (works inside any list OR from any Agenda/Tasks view with a target list selector)
    if (sectionBarActive) {
      const secForm = top.createDiv({ cls: "at-new-section-bar" });
      let targetListForSec = activeListName || this._addingSectionForList || planLists[0] || "Inbox";
      if (!activeListName) {
        const listPick = secForm.createEl("select", {
          cls: "at-new-section-list-sel",
          attr: { "aria-label": "Target list for new section" },
        });
        const listOpts = Array.from(new Set(["Inbox", ...planLists, targetListForSec].filter(Boolean)));
        for (const ln of listOpts) {
          const opt = listPick.createEl("option", { value: ln, text: ln });
          if (ln === targetListForSec) opt.selected = true;
        }
        listPick.addEventListener("change", () => {
          targetListForSec = listPick.value;
          this._addingSectionForList = targetListForSec;
        });
      }
      const secInp = secForm.createEl("input", {
        cls: "at-new-section-inp",
        type: "text",
        placeholder: `New section heading in ${targetListForSec} (e.g. In Progress, Backlog)...`,
        attr: { "aria-label": "New section name" },
      });
      const secOk = secForm.createEl("button", { cls: "at-mini-btn active", text: "Create Section", attr: { type: "button" } });
      const secCancel = secForm.createEl("button", { cls: "at-sec-link", text: "Cancel", attr: { type: "button" } });
      const commitSec = async () => {
        const sName = secInp.value.trim();
        if (!sName) return;
        this._addingSectionForList = "";
        this._addingSectionOpen = false;
        await this.createNativeListSection(targetListForSec, sName);
      };
      secOk.addEventListener("click", commitSec);
      secCancel.addEventListener("click", () => {
        this._addingSectionForList = "";
        this._addingSectionOpen = false;
        this.render({ preserveScroll: true });
      });
      secInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitSec();
        } else if (e.key === "Escape") {
          this._addingSectionForList = "";
          this._addingSectionOpen = false;
          this.render({ preserveScroll: true });
        }
      });
    }

    // Smart Interactive Unfinished-Task Rollover Nudge (calm, dismissible, 1-click actions)
    if (this.taskListFilter === "today" || this.taskListFilter === "all" || Boolean(activeListName) || Boolean(activeProjectGroup)) {
      this._renderSmartRolloverNudge(top, data, todayStr, s.timeFormat || "12h");
    }

    // One draft per task view. Opening Details expands the current entry in place.
    const scope = this.taskListFilter;
    const draft = this._taskDrafts.get(scope) || { title: "", list: "", details: null };
    this._taskDrafts.set(scope, draft);
    const defaultQaList = activeListName || activeProjectGroup?.lists?.[0] || (scope === "someday" ? "Inbox" : "");
    const project = activeVaultProj || (!defaultQaList && vaultProjects.find(p => p.path === activeProjectGroup?.projects?.[0]));
    const defaultDue = scope === "upcoming" ? tomorrowStr : defaultQaList || project ? "" : todayStr;
    // Quick entry and Details must use the same destination, including explicit @list tokens.
    const saveTask = async (title, parsed, { note = "", tags = [] } = {}) => {
      if (!parsed.text) throw new Error("Missing task title");
      if (!parsed.list && project) {
        await this.addTaskToProjectNote(project.path, title, { parsed, note, tags });
      } else if (!parsed.list && parsed.due && !parsed.section) {
        await this.addQuickTaskForDate(parsed.due, title, { parsed, note, tags });
      } else {
        await this.addNativeQuickTask(title, {
          parsed, overrideTags: tags, overrideNote: note,
          overrideWhen: scope === "someday" ? "someday" : "",
        });
      }
    };
    if (draft.details) {
      this.renderTaskFeedComposerCard(top, {
        todayStr, tomorrowStr, nextWeekStr, project, saveTask,
        planLists, nativeListSections: data.nativeListSections || {}, draft,
      });
    } else {
      const qaWrap = top.createDiv({ cls: "at-quickadd-wrap" });
      const addRow = qaWrap.createDiv({ cls: "at-inline-add at-inline-add-top at-qa-quiet-row" });
      const leadIco = addRow.createEl("button", {
        cls: "at-qa-lead-ico",
        attr: {
          type: "button",
          "data-drag-insert-handle": "true",
          "aria-label": "Add task or drag onto list to insert at a specific position",
          title: "Click to type · Drag onto any task, section, or column to insert right there",
        },
      });
      mountAtIcon(leadIco, "plus", { size: 13 });
      const inp = addRow.createEl("input", {
        cls: "at-inline-input",
        type: "text",
        placeholder: activeListName
          ? `Add a task to ${activeListName}…`
          : activeVaultProj
          ? `Add a task to ${activeVaultProj.name}…`
          : this.taskListFilter === "upcoming"
          ? "Add an upcoming task…"
          : this.taskListFilter === "someday"
          ? "Add a someday task…"
          : "Add a task…",
        attr: {
          "aria-label": activeListName ? `Add a task to ${activeListName}` : "Quick add task",
          enterkeyhint: "done",
        },
      });
      leadIco.addEventListener("click", () => inp.focus({ preventScroll: true }));
      this._bindDragInsertHandle(leadIco, insertOptions);
      if (draft.title) inp.value = draft.title;

      // Quick List selector pill & @-typeahead popover (eliminates clunky quoted @list typing)
      const qaListChoices = Array.from(new Set(["Inbox", ...(planLists || [])])).filter(Boolean);
      let qaListBtn = null;
      let qaListPop = null;
      let qaListItems = [];
      let qaListActiveIdx = 0;
      let qaAtRange = null;

      const closeQaListPop = () => {
        if (qaListPop && qaListPop.isConnected) qaListPop.remove();
        qaListPop = null;
        qaListItems = [];
        qaListActiveIdx = 0;
        qaAtRange = null;
        if (qaListBtn && qaListBtn.isConnected) qaListBtn.setAttribute("aria-expanded", "false");
      };
      const syncQaListBtn = () => {
        if (!qaListBtn) return;
        const chosen = draft.list || defaultQaList;
        qaListBtn.empty();
        mountAtIcon(qaListBtn, "folder", { size: 10.5 });
        qaListBtn.createSpan({ cls: "at-qa-list-lbl", text: chosen || "List" });
        qaListBtn.setAttribute("aria-label", chosen ? "Task list: " + chosen : "Choose task list");
        qaListBtn.classList.toggle("is-custom", Boolean(draft.list));
      };
      const selectQaList = (listName) => {
        draft.list = listName === defaultQaList ? "" : listName;
        if (qaAtRange) {
          const cur = inp.value;
          const nextVal = `${cur.slice(0, qaAtRange.start)}${cur.slice(qaAtRange.end)}`.replace(/\s{2,}/g, " ").trimStart();
          inp.value = nextVal;
          try {
            const pos = Math.min(nextVal.length, qaAtRange.start);
            inp.setSelectionRange(pos, pos);
          } catch (_) {}
        }
        closeQaListPop();
        syncQaListBtn();
        syncQuickAddChips();
        inp.focus({ preventScroll: true });
      };
      const openQaListPop = (query = "", anchorEl = qaListBtn || inp, atRange = null) => {
        if (activeVaultProj || qaListChoices.length === 0) return;
        const q = String(query || "").trim().toLowerCase();
        const filtered = q ? qaListChoices.filter((l) => l.toLowerCase().includes(q)) : [...qaListChoices];
        if (!atRange && !defaultQaList && draft.list) filtered.unshift("");
        if (filtered.length === 0) {
          closeQaListPop();
          return;
        }
        qaAtRange = atRange;
        qaListItems = filtered;
        const curSelected = draft.list || defaultQaList;
        qaListActiveIdx = Math.max(0, filtered.findIndex((l) => l.toLowerCase() === curSelected.toLowerCase()));
        if (!qaListPop || !qaListPop.isConnected) {
          qaListPop = document.createElement("div");
          qaListPop.className = "at-qa-list-popover";
          qaListPop.setAttribute("role", "dialog");
          qaListPop.setAttribute("aria-label", "Choose task list");
          document.body.appendChild(qaListPop);
        }
        qaListPop.empty();
        filtered.forEach((ln, idx) => {
          const opt = qaListPop.createEl("button", {
            cls: `at-qa-list-opt${idx === qaListActiveIdx ? " is-active" : ""}${ln.toLowerCase() === curSelected.toLowerCase() ? " is-selected" : ""}`,
            attr: { type: "button", "data-qa-list": ln },
          });
          const dot = opt.createSpan({ cls: "at-proj-dot" });
          dot.style.background = this._getProjectColor(ln);
          opt.createSpan({ cls: "at-qa-list-opt-lbl", text: ln || "Clear list" });
          opt.addEventListener("mousedown", (e) => e.preventDefault());
          opt.addEventListener("click", (e) => {
            e.stopPropagation();
            selectQaList(ln);
          });
        });
        if (qaListBtn) qaListBtn.setAttribute("aria-expanded", "true");
        const ar = (anchorEl || inp).getBoundingClientRect();
        const pw = Math.min(230, Math.max(170, window.innerWidth - 20));
        qaListPop.style.width = `${pw}px`;
        const ph = qaListPop.offsetHeight || 180;
        const left = Math.max(10, Math.min(window.innerWidth - pw - 10, ar.right - pw));
        const fitsBelow = ar.bottom + 5 + ph <= window.innerHeight - 30;
        const top = fitsBelow ? ar.bottom + 5 : Math.max(10, ar.top - ph - 5);
        qaListPop.style.left = `${Math.round(left)}px`;
        qaListPop.style.top = `${Math.round(top)}px`;
      };
      const refreshQaActive = () => {
        if (!qaListPop) return;
        qaListPop.querySelectorAll(".at-qa-list-opt").forEach((el, i) => {
          el.classList.toggle("is-active", i === qaListActiveIdx);
          if (i === qaListActiveIdx) el.scrollIntoView?.({ block: "nearest" });
        });
      };

      if (!activeVaultProj && qaListChoices.length > 0) {
        qaListBtn = addRow.createEl("button", {
          cls: "at-qa-list-btn",
          attr: {
            type: "button",
            "data-action": "quickadd-pick-list",
            "aria-expanded": "false",
            title: "Choose target list (or type @)",
          },
        });
        syncQaListBtn();
        qaListBtn.addEventListener("mousedown", (e) => e.preventDefault());
        qaListBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (qaListPop && qaListPop.isConnected) closeQaListPop();
          else openQaListPop("", qaListBtn, null);
        });
      }

      const onQaDocDown = (e) => {
        if (!qaListPop || !qaListPop.isConnected) return;
        if (qaListPop.contains(e.target) || addRow.contains(e.target)) return;
        closeQaListPop();
      };
      document.addEventListener("pointerdown", onQaDocDown, true);
      this._registerCleanup?.(() => {
        document.removeEventListener("pointerdown", onQaDocDown, true);
        closeQaListPop();
      });

      const detailsBtn = addRow.createEl("button", {
        cls: "at-qa-list-btn at-add-task-cta at-tonal-cta",
        attr: {
          type: "button", "data-action": "open-task-composer", "aria-label": "Task details",
          "data-drag-insert-handle": "true", title: "Add notes, priority, dates or tags",
        },
      });
      setAtButtonContent(detailsBtn, "sliders", "Details", { size: 12 });
      this._bindDragInsertHandle(detailsBtn, insertOptions);
      detailsBtn.addEventListener("click", async () => {
        closeQaListPop();
        const defaults = {
          due: defaultDue,
          list: draft.list || defaultQaList,
        };
        draft.details = {
          defaults, ...defaults, title: inp.value, note: "",
          priority: "", repeat: "", section: "", tags: "",
          keepAdding: Boolean(this._keepAddingTasks),
        };
        this._viewMenuOpen = this._viewMenuPreserving = this._manageSectionsOpen = false;
        await this.render({ preserveScroll: true });
        const title = this.contentEl.querySelector(".at-composer-title");
        title?.focus({ preventScroll: true });
        title?.closest(".at-task-composer-card")?.scrollIntoView({ block: "nearest" });
      });

      const addB = addRow.createEl("button", {
        cls: "at-action-btn accent at-qa-submit-btn",
        text: "Add",
        attr: { type: "button", title: "Add task (Enter)" },
      });
      addB.addEventListener("mousedown", (e) => e.preventDefault());
      const chipsBar = qaWrap.createDiv({ cls: "at-qa-chips", attr: { "aria-live": "polite" } });
      chipsBar.style.display = "none";

      const syncQuickAddChips = () => {
        const rawV = inp.value;
        draft.title = rawV;
        const hasDraft = rawV.trim().length > 0;
        addRow.classList.toggle("has-draft", hasDraft);
        addB.classList.toggle("is-ready", hasDraft);
        addB.hidden = !hasDraft;
        chipsBar.empty();
        if (!hasDraft || typeof CORE.parseQuickAddTask !== "function") {
          chipsBar.style.display = "none";
          return;
        }
        const parsed = CORE.parseQuickAddTask(rawV, todayStr, planLists);
        if (!parsed.tokens || parsed.tokens.length === 0) {
          chipsBar.style.display = "none";
          return;
        }
        chipsBar.style.display = "flex";
        chipsBar.dataset.parsedTitle = parsed.text || "";
        const iconMap = {
          due: "calendar",
          time: "clock",
          priority: "flag",
          repeat: "repeat",
          tag: "tag",
          list: "folder",
          section: "layers",
        };
        for (const tok of parsed.tokens) {
          const chip = chipsBar.createSpan({
            cls: `at-qa-chip is-${tok.kind}`,
            attr: { "data-token-kind": tok.kind, "data-token-value": tok.value },
          });
          if (iconMap[tok.kind]) mountAtIcon(chip, iconMap[tok.kind], { size: 10.5 });
          chip.createSpan({ text: tok.label });
        }
      };
      inp.addEventListener("input", () => {
        syncQuickAddChips();
        if (!activeVaultProj) {
          const cur = inp.value;
          const pos = inp.selectionStart ?? cur.length;
          const before = cur.slice(0, pos);
          const atM = before.match(/(?:^|\s)@([^\s/@#"]*)$/);
          if (atM) {
            const start = pos - atM[1].length - 1;
            openQaListPop(atM[1], qaListBtn || inp, { start, end: pos });
          } else if (qaAtRange) {
            closeQaListPop();
          }
        }
      });
      syncQuickAddChips();

      let qaSubmitting = false;
      const doAdd = async () => {
        if (qaSubmitting) return;
        const val = inp.value.trim();
        if (!val) return;
        qaSubmitting = true;
        closeQaListPop();
        inp.value = "";
        draft.title = "";
        this._refocusQuickAdd = "tasks";
        addRow.classList.remove("has-draft");
        addB.classList.remove("is-ready");
        addB.hidden = true;
        chipsBar.empty();
        chipsBar.style.display = "none";
        try {
          const parsed =
            typeof CORE.parseQuickAddTask === "function"
              ? CORE.parseQuickAddTask(val, todayStr, planLists)
              : CORE.parseQuickTaskInput(val, todayStr);
          await saveTask(val, {
            ...parsed,
            due: parsed.due || defaultDue,
            list: parsed.list || draft.list || defaultQaList,
          });
        } catch (error) {
          if (!draft.title) draft.title = val;
          if (inp.isConnected) { inp.value = draft.title; syncQuickAddChips(); }
          new Notice("Could not save the task. Your draft is still here.");
          console.error("[atelier] Quick add", error);
        } finally {
          qaSubmitting = false;
        }
      };
      addB.addEventListener("click", doAdd);
      inp.addEventListener("keydown", (e) => {
        if (qaListPop && qaListPop.isConnected && qaListItems.length > 0) {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            qaListActiveIdx = (qaListActiveIdx + 1) % qaListItems.length;
            refreshQaActive();
            return;
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            const len = qaListItems.length;
            qaListActiveIdx = (qaListActiveIdx - 1 + len) % len;
            refreshQaActive();
            return;
          }
          if ((e.key === "Enter" || e.key === "Tab") && !e.isComposing) {
            e.preventDefault();
            selectQaList(qaListItems[qaListActiveIdx]);
            return;
          }
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            closeQaListPop();
            return;
          }
        }
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          doAdd();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (inp.value) {
            inp.value = "";
            syncQuickAddChips();
          } else {
            inp.blur();
          }
        }
      });
      if (this._refocusQuickAdd === "tasks") {
        this._refocusQuickAdd = "";
        requestAnimationFrame(() => {
          if (inp.isConnected) inp.focus({ preventScroll: true });
        });
      }

    }

    // Keep section-level controls directly above the sections/tasks they govern,
    // after the task composer and before the rendered list or board.
    top.appendChild(sectionTools);

    // Progressive-Disclosure Priority (P1–P3), Labels (#tags) & Saved Filter Drawer
    const allTags = Array.isArray(data.allTaskTags) ? data.allTaskTags : [];
    if (activeFilterCount) {
      const chips = mh.createDiv({ cls: "at-selected-filters" });
      const addChip = (label, reset) => {
        const chip = chips.createEl("button", {
          cls: "at-filter-pill active", text: label + " ×",
          attr: { type: "button", "aria-label": "Remove filter " + label },
        });
        chip.addEventListener("click", () => {
          reset();
          this.taskListLimit = 50;
          this.render({ preserveScroll: true });
        });
      };
      if (activePriFilter !== "all") {
        const priority = activePriFilter === "medium" ? "normal" : activePriFilter;
        addChip(priority[0].toUpperCase() + priority.slice(1), () => { this.taskPriorityFilter = "all"; });
      }
      if (activeTagFilter) addChip("#" + this.taskTagFilter, () => { this.taskTagFilter = ""; });
    }

    const filterStrip = top.createDiv({
      cls: "at-task-filter-strip is-revealed at-filter-dropdown",
      attr: { popover: "auto", role: "dialog", "aria-label": "Task filters" },
    });
    filterToggleBtn.setAttribute("aria-haspopup", "dialog");
    filterToggleBtn.popoverTargetElement = filterStrip;
    filterStrip.addEventListener("beforetoggle", (event) => {
      const open = event.newState === "open";
      filterToggleBtn.setAttribute("aria-expanded", String(open));
      filterToggleBtn.toggleClass("active", open);
      filterStrip.empty();
      if (!open) return;
      if (this._viewMenuOpen) closeViewPopover();
      const priLblId = `at-task-pri-lbl-${viewMenuUid}`;
      filterStrip.createSpan({ cls: "at-sr-only", text: "Priority filter", attr: { id: priLblId } });
      const priGroup = filterStrip.createDiv({ cls: "at-task-pri-pills", attr: { role: "group", "aria-labelledby": priLblId } });
      for (const [pVal, pLbl, pTier] of [
        ["all", "All", "all"],
        ["urgent", "Urgent", "urgent"],
        ["high", "High", "high"],
        ["normal", "Normal", "normal"],
        ["low", "Low", "low"],
      ]) {
        const isActP = activePriFilter === pVal || (pVal === "normal" && activePriFilter === "medium");
        const pb = priGroup.createEl("button", {
          cls: `at-filter-pill at-pri-pill is-${pTier}${isActP ? " active" : ""}`,
          attr: { type: "button", "data-priority-filter": pVal, "aria-pressed": isActP ? "true" : "false" },
        });
        if (pTier !== "all") {
          pb.createSpan({ cls: `at-prio-dot is-${pTier}`, attr: { "aria-hidden": "true" } });
        }
        pb.createSpan({ text: pLbl });
        pb.addEventListener("click", () => {
          this.taskPriorityFilter = isActP && pVal !== "all" ? "all" : pVal;
          this.taskListLimit = 50;
          this.render({ preserveScroll: true });
        });
      }

      if (allTags.length > 0) {
        const tagLblId = `at-task-tag-lbl-${viewMenuUid}`;
        filterStrip.createSpan({ cls: "at-sr-only", text: "Label filter", attr: { id: tagLblId } });
        const tagStrip = filterStrip.createDiv({ cls: "at-task-tag-strip", attr: { role: "group", "aria-labelledby": tagLblId } });
        for (const tg of allTags) {
          const isActTag = activeTagFilter === tg.toLowerCase();
          const tb = tagStrip.createEl("button", {
            cls: `at-filter-pill at-label-pill${isActTag ? " active" : ""}`,
            text: `#${tg}`,
            attr: { type: "button", "data-tag-filter": tg, "aria-pressed": isActTag ? "true" : "false" },
          });
          tb.addEventListener("click", () => {
            this.taskTagFilter = isActTag ? "" : tg;
            this.taskListLimit = 50;
            this.render({ preserveScroll: true });
          });
        }
      }

      const filterActions = filterStrip.createDiv({ cls: "at-task-filter-acts" });
      if (activePriFilter !== "all" || activeTagFilter || tq) {
        const clearF = filterActions.createEl("button", {
          cls: "at-sec-link",
          text: "Reset",
          attr: { type: "button" },
        });
        clearF.addEventListener("click", () => {
          this.taskPriorityFilter = "all";
          this.taskTagFilter = "";
          this.taskSearchQuery = "";
          this.render({ preserveScroll: true });
        });
      }
      const saveFilterBtn = filterActions.createEl("button", {
        cls: "at-mini-btn ghost at-save-filter-btn",
        attr: { type: "button", "data-action": "save-task-filter", title: "Save current filter criteria to sidebar" },
      });
      setAtButtonContent(saveFilterBtn, "plus", "Save Filter", { size: 11 });
      saveFilterBtn.addEventListener("click", () => {
        filterStrip.hidePopover();
        this.openSaveTaskFilterDialog(data, {
          priorities: activePriFilter !== "all" ? [activePriFilter] : [],
          tags: activeTagFilter ? [this.taskTagFilter] : [],
          lists: activeListName ? [activeListName] : [],
          dueMode: ["today", "overdue", "upcoming"].includes(this.taskListFilter) ? this.taskListFilter : "any",
          query: this.taskSearchQuery || "",
        });
      });
    });
    filterStrip.addEventListener("toggle", (event) => {
      if (event.newState !== "open") return;
      const rect = filterToggleBtn.getBoundingClientRect();
      const win = filterToggleBtn.ownerDocument.defaultView;
      const below = win.innerHeight - rect.bottom - 14;
      const above = rect.top - 14;
      const flip = below < filterStrip.offsetHeight && above > below;
      filterStrip.style.maxHeight = Math.max(0, flip ? above : below) + "px";
      filterStrip.style.left = Math.max(8, Math.min(rect.right, win.innerWidth - 8) - filterStrip.offsetWidth) + "px";
      filterStrip.style.top = (flip ? rect.top - 6 - filterStrip.offsetHeight : rect.bottom + 6) + "px";
      filterStrip.querySelector("button")?.focus({ preventScroll: true });
    });

    const hasActiveSubFilters = Boolean(tq || activePriFilter !== "all" || activeTagFilter);

    if (isBoardMode) {
      this._visibleTaskRows = [...pinnedTasks, ...shownTasks];
      if (pinnedTasks.length > 0) {
        const pinBoardLblId = `at-pinned-board-lbl-${viewMenuUid}`;
        const pinBand = top.createDiv({
          cls: "at-pinned-tasks-band is-board-band",
          attr: { "data-pinned-band": "true", role: "region", "aria-labelledby": pinBoardLblId },
        });
        const pinHead = pinBand.createDiv({ cls: "at-pinned-band-head" });
        const pinTitle = pinHead.createSpan({ cls: "at-pinned-band-title", attr: { id: pinBoardLblId } });
        mountAtIcon(pinTitle, "pin", { size: 11, accent: true });
        pinTitle.createSpan({ text: "PINNED" });
        pinHead.createSpan({ cls: "at-task-group-cnt", text: String(pinnedTasks.length) });
        const pinRow = pinBand.createDiv({ cls: "at-pinned-board-strip" });
        for (const pt of pinnedTasks) {
          const pChip = pinRow.createEl("button", {
            cls: "at-pinned-board-chip",
            attr: { type: "button", "data-task-title": pt.text },
          });
          mountAtIcon(pChip, "pin", { size: 10, accent: true });
          pChip.createSpan({ text: pt.text });
          pChip.addEventListener("click", () => this.openTaskInspector(pt));
        }
      }
      this.renderTaskBoardView(top, regularTasks, {
        activeListName,
        activeProjectGroup,
        vaultProjects,
        sections: activeListSections,
        nativeListPaths: data.nativeListPaths || {},
        boardKind: activeProjectGroup ? "project-group" : viewPlan.boardKind,
        upcomingDateGroups: viewPlan.upcomingDateGroups,
        todayStr,
        tf: s.timeFormat || "12h",
        df: s.dateFormat || "MMM D",
        density: curTaskDens,
        s,
      });
    } else if (filteredVisible.length === 0 && !(viewPlan.groupKind === "sections" && curGroupMode === "grouped" && !hasActiveSubFilters)) {
      this._visibleTaskRows = [];
      this.taskKbIdx = -1;
      if (!tq && !activeListName && !activeProjectGroup && !hasActiveSubFilters) {
        if (this.taskListFilter === "today") this._renderTodayEventsBand?.(top, data, todayStr);
        else if (this.taskListFilter === "upcoming") this._renderUpcomingEventsBand?.(top, data, todayStr);
      }
      const emp = top.createDiv({ cls: "at-panel at-home-empty-card", attr: { style: "margin-top:8px;" } });
      const empInfo = emp.createDiv({ attr: { style: "display:flex;flex-direction:column;gap:3px;" } });
      const empTitle = hasActiveSubFilters
        ? "No matching tasks"
        : this.taskListFilter === "overdue"
        ? "Zero overdue tasks"
        : this.taskListFilter === "upcoming"
        ? "Horizon is open"
        : activeVaultProj
        ? `${activeVaultProj.name} is clear`
        : "All clear";
      const empSub = hasActiveSubFilters
        ? "No open tasks match your active filter criteria."
        : this.taskListFilter === "overdue"
        ? "Everything on your plate is current."
        : "";
      empInfo.createEl("strong", { text: empTitle, attr: { style: "font-size:13.5px;color:var(--at-ink);" } });
      if (empSub) empInfo.createSpan({ cls: "at-panel-meta", text: empSub });
      const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "gap:6px;" } });
      if (hasActiveSubFilters) {
        const clrB = empActs.createEl("button", { cls: "at-action-btn", text: "Clear Filter", attr: { type: "button" } });
        clrB.addEventListener("click", () => {
          this.taskSearchQuery = "";
          this.taskPriorityFilter = "all";
          this.taskTagFilter = "";
          this.render({ preserveScroll: true });
        });
      } else if (this.taskListFilter === "overdue") {
        const goToday = empActs.createEl("button", { cls: "at-action-btn accent", text: "View Today", attr: { type: "button" } });
        goToday.addEventListener("click", () => {
          this.taskListFilter = "today";
          this.render({ preserveScroll: true });
        });
      }
    } else {
      this._visibleTaskRows = [...pinnedTasks, ...shownTasks];
      if (this.taskKbIdx >= this._visibleTaskRows.length) this.taskKbIdx = this._visibleTaskRows.length - 1;
      const tf = s.timeFormat || "12h";
      const df = s.dateFormat || "MMM D";
      const formatCalmDue = (dueStr) => (dueStr ? CORE.formatDateDisplay(dueStr, df, todayStr) : "");
      let globalRowIdx = 0;
      const renderTaskRow = (ul, t, siblingList = null, idxInSiblings = -1) => {
        const rowIdx = globalRowIdx++;
        const isFocusedRow = Boolean(this.plugin.focusRunning && this.plugin.focusLabel && t.text === this.plugin.focusLabel);
        const subKey = CORE.getTaskStableKey(t);
        const subs = Array.isArray(t.subtasks) ? t.subtasks : [];
        const isInlineExpanded = this._expandedTaskKey === subKey;
        const isExpanded = !isInlineExpanded && (this._expandedSubtasks.has(subKey) || this._addingSubtaskKey === subKey);
        const isSelected = this._selectedTaskKeys.has(subKey);
        const toggleRowSelection = () => {
          if (this._selectedTaskKeys.has(subKey)) this._selectedTaskKeys.delete(subKey);
          else this._selectedTaskKeys.add(subKey);
          this.render({ preserveScroll: true });
        };
        const pendingDemote = this.plugin._pendingTaskDemotes?.get(subKey) || null;
        const isScheduledTask = Boolean(t.startTime);
        const prioInfo = this._resolveTaskPrio(t.priority);
        const listForSecColor = activeListName || t.listName || "";
        const secColKey =
          listForSecColor && t.section && typeof CORE.getSectionColorKey === "function"
            ? CORE.getSectionColorKey(listForSecColor, t.section)
            : listForSecColor && t.section
            ? `${listForSecColor}::${t.section}`
            : "";
        const secHoverCol = secColKey ? s.taskSectionColors?.[secColKey] || "" : "";
        const projHoverCol = t.color || (t.listName && t.listName.toLowerCase() !== "inbox" ? this._getProjectColor(t.listName) : "");
        const hoverAccentCol = secHoverCol || projHoverCol || (isScheduledTask ? "var(--at-accent, #d9844e)" : "");
        const isRowMenuOpen = this._openTaskRowMenuKey === subKey;
        const li = ul.createEl("li", {
          cls: `at-focus-item at-task-card-row${isScheduledTask ? " is-scheduled-task" : " is-unscheduled-task"}${hoverAccentCol ? " has-hover-accent" : ""}${isRowMenuOpen ? " is-row-menu-open" : ""}${rowIdx === this.taskKbIdx ? " kb-active" : ""}${isFocusedRow ? " is-focusing" : ""}${isSelected ? " is-selected" : ""}${t.pinned ? " is-pinned" : ""}${isInlineExpanded ? " is-inline-expanded" : ""}${pendingDemote ? " is-demoting" : ""}`,
          attr: {
            tabindex: isInlineExpanded ? "-1" : "0",
            "data-task-key": subKey,
            "data-task-title": t.text,
            "data-task-path": t.path || "",
            ...(Number.isInteger(t.line) ? { "data-task-line": String(t.line) } : {}),
            ...(t.listName || activeListName ? { "data-task-list": t.listName || activeListName } : {}),
            ...(t.section ? { "data-task-section": t.section } : {}),
            ...(t.due ? { "data-task-due": t.due } : {}),
            ...(t.slot || t.isEvening ? { "data-task-slot": t.slot || "evening" } : {}),
            "data-task-scheduled": isScheduledTask ? "true" : "false",
            ...(hoverAccentCol ? { "data-has-hover-accent": "true" } : {}),
            ...(prioInfo ? { "data-task-prio": prioInfo.id } : {}),
            ...(t.pinned ? { "data-pinned": "true" } : {}),
            ...(isInlineExpanded ? { "data-inline-expanded": "true" } : {}),
            ...(pendingDemote ? { "data-task-demoting": "true" } : {}),
          },
        });
        if (hoverAccentCol) {
          li.style.setProperty("--task-hover-accent", hoverAccentCol);
          li.style.setProperty("--task-rail-color", hoverAccentCol);
        }
        if (this._refocusTaskKey && this._refocusTaskKey === subKey) {
          this._refocusTaskKey = "";
          setTimeout(() => {
            if (li.isConnected) li.focus({ preventScroll: true });
          }, 15);
        }
        li.addEventListener("keydown", async (e) => {
          if (e.target && e.target !== li && e.target.closest?.("input, textarea, select")) return;
          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            const listArr = Array.isArray(siblingList) ? siblingList : this._visibleTaskRows || [];
            const myIdx = idxInSiblings >= 0 ? idxInSiblings : listArr.indexOf(t);
            const targetIdx = e.key === "ArrowUp" ? myIdx - 1 : myIdx + 1;
            if (myIdx >= 0 && targetIdx >= 0 && targetIdx < listArr.length) {
              const targetTask = listArr[targetIdx];
              if (targetTask && targetTask !== t && targetTask.path === t.path) {
                e.preventDefault();
                e.stopPropagation();
                this._refocusTaskKey = subKey;
                await this.reorderTaskRelative(t, targetTask, e.key === "ArrowUp" ? "before" : "after");
              }
            }
            return;
          }
          if (e.key === "Enter" && e.target === li) {
            e.preventDefault();
            expandThisRow();
          }
        });
        if (pendingDemote) {
          const remMs = Math.max(200, pendingDemote.expiresAt - Date.now());
          const dWrap = li.createDiv({
            cls: "at-task-demote-banner",
            attr: { role: "status", "aria-live": "polite" },
          });
          const dLeft = dWrap.createDiv({ cls: "at-jot-promo-left" });
          mountAtIcon(dLeft, "jot", { size: 13, accent: true });
          const dLbl = dLeft.createSpan({
            cls: "at-jot-promo-cd",
            attr: { "data-task-demote-countdown": "true" },
            text: `Moving "${t.text.slice(0, 32)}" to Jots in ${Math.max(1, Math.ceil(remMs / 1000))}s…`,
          });
          const dRight = dWrap.createDiv({ cls: "at-jot-promo-acts" });
          const nowB = dRight.createEl("button", {
            cls: "at-sec-link at-jot-promo-now",
            text: "Move now",
            attr: { type: "button", "data-action": "commit-task-demote" },
          });
          nowB.addEventListener("click", (e) => {
            e.stopPropagation();
            pendingDemote.toastHandle?.close?.();
            pendingDemote.commitNow?.();
          });
          const cancelB = dRight.createEl("button", {
            cls: "at-mini-btn active at-jot-promo-cancel",
            text: "Cancel",
            attr: { type: "button", "data-action": "cancel-task-demote" },
          });
          cancelB.addEventListener("click", (e) => {
            e.stopPropagation();
            pendingDemote.toastHandle?.close?.();
            pendingDemote.cancel?.();
          });
          const dBar = li.createDiv({ cls: "at-jot-promo-bar" });
          dBar.style.setProperty("--at-promo-ms", `${remMs}ms`);
          const tickId = setInterval(() => {
            if (!dLbl.isConnected || pendingDemote.cancelled || pendingDemote.finalized) {
              clearInterval(tickId);
              return;
            }
            const leftS = Math.max(1, Math.ceil((pendingDemote.expiresAt - Date.now()) / 1000));
            dLbl.textContent = `Moving "${t.text.slice(0, 32)}" to Jots in ${leftS}s…`;
          }, 250);
          this._registerCleanup?.(() => clearInterval(tickId));
          return;
        }
        if (isInlineExpanded) {
          this.renderInlineTaskAccordion(li, t, {
            subKey,
            todayStr,
            tomorrowStr,
            nextWeekStr,
            planLists,
            vaultProjects,
            nativeListSections: data.nativeListSections || {},
            tf,
            df,
            s,
          });
          return;
        }
        const expandThisRow = async () => {
          const prevKey = this._expandedTaskKey;
          if (prevKey && prevKey !== subKey) {
            this._inlineTaskDrafts?.delete(prevKey);
          }
          const pending = this._pendingInlineSave;
          this._pendingInlineSave = null;
          this._expandedTaskKey = subKey;
          if (pending && pending.subKey !== subKey) {
            await this.saveInlineTaskEdits(pending.task, { ...pending.state, keepExpanded: true });
          } else {
            this.render({ preserveScroll: true });
          }
          setTimeout(() => {
            const titleEl = this.contentEl.querySelector(".at-task-inline-editor .at-inline-ed-title");
            titleEl?.focus();
          }, 25);
        };
        li.addEventListener("click", (e) => {
          if (e.target && e.target.closest && e.target.closest("button, input, select, textarea, a")) return;
          if (e.shiftKey || this.taskSelectMode) {
            e.preventDefault();
            e.stopPropagation();
            toggleRowSelection();
            return;
          }
          expandThisRow();
        });
        this.bindTaskDrag(li, t);
        // 3-zone Things 3 / Linear drag-and-drop: top/bottom edge reorders (same file), middle nests as subtask (any file!)
        const resolveDropZone = (e) => {
          if (this._draggedSubtask?.sub) return "nest";
          const dragged = this._draggedTask;
          if (!dragged || dragged.path !== t.path) return "nest";
          const rect = li.getBoundingClientRect();
          if (!rect || rect.height <= 0) return "nest";
          const ratio = (e.clientY - rect.top) / rect.height;
          if (ratio < 0.22) return "before";
          if (ratio > 0.78) return "after";
          return "nest";
        };
        const clearDropClasses = () => {
          li.removeClass("is-subtask-drop");
          li.removeClass("is-drop-before");
          li.removeClass("is-drop-after");
        };
        li.addEventListener("dragover", (e) => {
          const dragged = this._draggedTask;
          const subDrag = this._draggedSubtask;
          if (!dragged && !subDrag?.sub) return;
          if (dragged && (dragged === t || (dragged.path === t.path && dragged.line === t.line))) return;
          if (subDrag?.parentTask && subDrag.parentTask === t) return;
          e.preventDefault();
          const zone = resolveDropZone(e);
          clearDropClasses();
          li.addClass(zone === "before" ? "is-drop-before" : zone === "after" ? "is-drop-after" : "is-subtask-drop");
        });
        li.addEventListener("dragleave", (e) => {
          if (!li.contains(e.relatedTarget)) clearDropClasses();
        });
        li.addEventListener("drop", async (e) => {
          e.preventDefault();
          const zone = resolveDropZone(e);
          clearDropClasses();
          const subDrag = this._draggedSubtask;
          const dragged = this._draggedTask;
          this._draggedSubtask = null;
          this._draggedTask = null;
          if (subDrag?.sub) {
            await this.reparentSubtask(subDrag.sub, t);
            return;
          }
          if (!dragged || dragged === t) return;
          if (zone === "before" || zone === "after") {
            await this.reorderTaskRelative(dragged, t, zone);
          } else {
            await this.nestTaskUnderParent(dragged, t);
          }
        });

        const openWikiLinkTarget = (rawTarget) => {
          const target = String(rawTarget || "").trim();
          if (!target) return;
          if (typeof this.app?.workspace?.openLinkText === "function") {
            this.app.workspace.openLinkText(target, t.path || "", true);
            return;
          }
          const base = target.split("#")[0].trim();
          if (!base) return;
          const dest = this.app.metadataCache?.getFirstLinkpathDest?.(base, t.path || "");
          if (dest?.path) this.openPath(dest.path, true);
          else this.openPath(`${base}.md`, true);
        };
        const appendFormattedInline = (host, rawStr, opts = {}) => {
          const str = String(rawStr || "");
          const tokenRe = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|`([^`\n]+)`/g;
          let lastIdx = 0;
          let m;
          while ((m = tokenRe.exec(str)) !== null) {
            if (m.index > lastIdx) {
              host.appendChild(document.createTextNode(str.slice(lastIdx, m.index)));
            }
            if (m[1]) {
              const rawLinkTarget = m[1].trim();
              const fallbackLbl = rawLinkTarget.split("#")[0].split("/").pop() || rawLinkTarget;
              const lbl = (m[2] || fallbackLbl).trim();
              if (opts.clickableLinks) {
                const lnkBtn = host.createEl("button", {
                  cls: "at-task-note-inline-link",
                  text: lbl,
                  attr: { type: "button", title: `Open ${rawLinkTarget}` },
                });
                lnkBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  openWikiLinkTarget(rawLinkTarget);
                });
              } else {
                host.appendChild(document.createTextNode(lbl));
              }
            } else if (m[3]) {
              host.createEl("code", { cls: "at-inline-code", text: m[3] });
            }
            lastIdx = tokenRe.lastIndex;
          }
          if (lastIdx < str.length) {
            host.appendChild(document.createTextNode(str.slice(lastIdx)));
          }
        };

        const left = li.createDiv({ cls: "at-focus-left at-task-card-inner" });
        const gutter = left.createDiv({ cls: "at-task-card-gutter" });
        const dragGrip = gutter.createSpan({
          cls: "at-task-drag-grip",
          attr: { title: "Drag to reorder · Alt+↑/↓", "aria-hidden": "true" },
        });
        mountAtIcon(dragGrip, "grip-vertical", { size: 12 });
        if (this.taskSelectMode || this._selectedTaskKeys.size > 0) {
          const selChk = gutter.createEl("button", {
            cls: `at-sel-box${isSelected ? " is-checked" : ""}`,
            attr: { type: "button", title: "Select for batch action", "aria-label": "Select task" },
          });
          if (isSelected) mountAtIcon(selChk, "check", { size: 10.5, strokeWidth: 2.1 });
          selChk.addEventListener("click", (e) => {
            e.stopPropagation();
            toggleRowSelection();
          });
        }
        const chk = gutter.createEl("button", {
          cls: `at-check-btn${prioInfo ? ` prio-${prioInfo.id}` : t.isOverdueOrToday ? " urgent" : ""}`,
          attr: { type: "button", "aria-label": `Complete ${t.text}` },
        });
        chk.addEventListener("click", (e) => {
          e.stopPropagation();
          this.toggleTask(t, li);
        });

        const body = left.createDiv({ cls: "at-task-card-body" });
        const head = body.createDiv({ cls: "at-task-card-head" });
        const titleWrap = head.createDiv({ cls: "at-task-card-title-wrap" });
        if (t.pinned) {
          const pinBadge = titleWrap.createSpan({
            cls: "at-task-pin-badge",
            attr: { title: "Pinned task", "aria-label": "Pinned" },
          });
          mountAtIcon(pinBadge, "pin", { size: 10.5, accent: true });
        }
        const displayTitle = String(t.text || "").replace(/^[-•*]\s+/, "").trim() || t.text;
        const txt = titleWrap.createSpan({ cls: "at-focus-text" });
        appendFormattedInline(txt, displayTitle, { clickableLinks: false });
        txt.addEventListener("click", (e) => {
          e.stopPropagation();
          if (e.shiftKey || this.taskSelectMode) {
            e.preventDefault();
            toggleRowSelection();
            return;
          }
          expandThisRow();
        });

        // Quiet rest-state right metadata (time chip + calm due/project badge)
        const headRight = head.createDiv({ cls: "at-task-card-right" });
        const isOverdue = Boolean(t.due && t.due < todayStr);
        const fmtTimeTag = t.startTime
          ? CORE.formatTimeRangeDisplay(t.startTime, t.endTime || "", tf)
          : t.timeLabel
          ? CORE.formatTimeRangeDisplay(t.timeLabel, "", tf)
          : "";
        if (fmtTimeTag) {
          const timePill = headRight.createSpan({
            cls: "at-focus-tag at-focus-time-tag at-sched-time-badge",
            attr: { style: "display:inline-flex;align-items:center;gap:4px;" },
          });
          mountAtIcon(timePill, "clock", { size: 10.5 });
          timePill.createSpan({ text: fmtTimeTag });
        }
        const rawProjTag = !activeListName && !activeVaultProj ? t.listName || t.source : "";
        const projTagTxt = rawProjTag && rawProjTag.toLowerCase() === "inbox" && t.due ? "" : rawProjTag;
        if (!isScheduledTask && projTagTxt && t.due) {
          headRight.createSpan({ cls: "at-focus-tag at-unsched-proj-tag", text: projTagTxt });
        }
        const metaTag = t.due ? (ul.dataset.sharedDue === t.due ? "" : formatCalmDue(t.due)) : projTagTxt;
        if (metaTag) headRight.createSpan({ cls: `at-focus-tag${isOverdue ? " overdue" : !t.due ? " at-unsched-proj-tag" : ""}`, text: metaTag });

        // Jots-style melting-in progressive disclosure action capsule (zero height jump, zero clutter at rest)
        const hoverCapsule = head.createDiv({
          cls: `at-task-hover-capsule${isRowMenuOpen ? " is-open" : ""}`,
          attr: { role: "toolbar", "aria-label": `Actions for ${t.text}` },
        });

        const schedActBtn = hoverCapsule.createEl("button", {
          cls: "at-task-cap-btn",
          attr: {
            type: "button",
            "data-action": "task-slot-schedule",
            title: isOverdue ? "Move to Today" : isScheduledTask ? "Reschedule time slot" : "Schedule / Slot on calendar",
            "aria-label": isOverdue ? "Move to Today" : "Schedule task",
          },
        });
        setAtButtonContent(schedActBtn, isOverdue ? "arrow-right" : "calendar", isOverdue ? "Today" : isScheduledTask ? "Slot" : "Schedule", { size: 11.5 });
        schedActBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (isOverdue) {
            this.rescheduleTaskToDate(t, todayStr);
          } else {
            this.openScheduleModal({
              date: t.due || todayStr,
              startTime: t.startTime || "",
              endTime: t.endTime || "",
              task: t,
            });
          }
        });

        const focusActBtn = hoverCapsule.createEl("button", {
          cls: "at-task-cap-btn is-focus",
          attr: {
            type: "button",
            "data-action": "task-focus",
            title: `Start ${s.focusMinutes || 25}m focus`,
            "aria-label": `Start ${s.focusMinutes || 25}m focus`,
          },
        });
        setAtButtonContent(focusActBtn, "timer", `${s.focusMinutes || 25}m`, { size: 11.5, accent: true });
        focusActBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.plugin.startFocusOnTask(t.text, t, this);
        });

        const moreActWrap = hoverCapsule.createDiv({ cls: "at-task-row-more-wrap" });
        const moreActBtn = moreActWrap.createEl("button", {
          cls: `at-task-cap-btn is-icon${isRowMenuOpen ? " is-active" : ""}`,
          attr: {
            type: "button",
            "data-action": "task-row-more",
            "aria-haspopup": "menu",
            "aria-expanded": isRowMenuOpen ? "true" : "false",
            title: "More task actions",
            "aria-label": "More task actions",
          },
        });
        mountAtIcon(moreActBtn, "more", { size: 12.5 });
        moreActBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this._openTaskRowMenuKey = isRowMenuOpen ? "" : subKey;
          this.render({ preserveScroll: true });
        });

        if (isRowMenuOpen) {
          const menu = moreActWrap.createDiv({
            cls: "at-task-row-more-menu",
            attr: { role: "menu", "aria-label": `More actions for ${t.text}` },
          });
          const addMoreItem = (icon, label, onClick, cls = "") => {
            const it = menu.createEl("button", {
              cls: `at-task-more-item${cls ? ` ${cls}` : ""}`,
              attr: { type: "button", role: "menuitem" },
            });
            mountAtIcon(it, icon, { size: 12 });
            it.createSpan({ text: label });
            it.addEventListener("click", (ev) => {
              ev.stopPropagation();
              this._openTaskRowMenuKey = "";
              onClick();
            });
          };
          addMoreItem("plus", "Add subtask", () => {
            this._expandedSubtasks.add(subKey);
            this._addingSubtaskKey = subKey;
            this.render({ preserveScroll: true });
            setTimeout(() => {
              const sInp = this.contentEl.querySelector(`.at-subtask-inp[data-sub-key="${CSS.escape(subKey)}"]`);
              sInp?.focus();
            }, 30);
          });
          if (t.due !== todayStr) {
            addMoreItem("calendar", "Schedule Today", () => this.rescheduleTaskToDate(t, todayStr));
          }
          addMoreItem("calendar-next", "Move to Tomorrow", () => this.rescheduleTaskToDate(t, tomorrowStr));
          addMoreItem("pin", t.pinned ? "Unpin task" : "Pin to top", () => this.togglePinTask(t));
          addMoreItem("copy", "Duplicate", () => this.duplicateTask(t));
          addMoreItem("edit", "Full inspector…", () => this.openTaskInspector(t));
          addMoreItem("trash", "Delete task", () => this.deleteTask(t), "is-danger");

          const onOutsideRowMenu = (ev) => {
            if (this._openTaskRowMenuKey !== subKey || !moreActWrap.isConnected) return;
            if (moreActWrap.contains(ev.target)) return;
            this._openTaskRowMenuKey = "";
            this.render({ preserveScroll: true });
          };
          const onEscRowMenu = (ev) => {
            if (ev.key === "Escape" && this._openTaskRowMenuKey === subKey) {
              this._openTaskRowMenuKey = "";
              this.render({ preserveScroll: true });
            }
          };
          const tRm = setTimeout(() => {
            document.addEventListener("pointerdown", onOutsideRowMenu, true);
            document.addEventListener("keydown", onEscRowMenu, true);
          }, 0);
          this._registerCleanup?.(() => {
            clearTimeout(tRm);
            document.removeEventListener("pointerdown", onOutsideRowMenu, true);
            document.removeEventListener("keydown", onEscRowMenu, true);
          });
        }

        const cleanNotePreview = String(t.note || "")
          .replace(/!\[\[[^\]]+\]\]/g, "")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .replace(/(?:^|\n)\s*>\s*/g, " ")
          .replace(/[*_]{2,}/g, "")
          .replace(/\s+/g, " ")
          .trim();
        const details = document.createElement("div");
        details.className = "at-row-context";
        details.hidden = !isExpanded;
        details.addEventListener("click", e => e.stopPropagation());
        if (cleanNotePreview) {
          const noteEl = details.createDiv({ cls: "at-context-note" });
          appendFormattedInline(noteEl, cleanNotePreview, { clickableLinks: true });
        }

        const metaRow = document.createElement("div");
        metaRow.className = "at-task-meta-row";
        const wikiNoteM = !cleanNotePreview ? String(t.text || "").match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/) : null;
        if (wikiNoteM && wikiNoteM[1]) {
          const noteTarget = wikiNoteM[1].trim();
          const noteChip = metaRow.createEl("button", {
            cls: "at-task-note-link-chip",
            attr: { type: "button", "data-action": "open-linked-note", title: `Open linked note [[${noteTarget}]]` },
          });
          setAtButtonContent(noteChip, "arrow-up-right", "Note", { iconPos: "right", size: 10 });
          noteChip.addEventListener("click", (e) => {
            e.stopPropagation();
            openWikiLinkTarget(noteTarget);
          });
        }
        if (isFocusedRow) {
          metaRow.createSpan({ cls: "at-focus-live-chip", text: "Focusing" });
        }
        if (prioInfo) {
          const priBadge = (["high", "urgent"].includes(prioInfo.id) ? titleWrap : details).createSpan({
            cls: `at-task-pri-badge is-${prioInfo.id}`,
            attr: { title: `Priority: ${prioInfo.label}`, "data-prio-tier": prioInfo.id },
          });
          priBadge.createSpan({ cls: `at-prio-dot is-${prioInfo.id}`, attr: { "aria-hidden": "true" } });
          priBadge.createSpan({ text: prioInfo.label });
        }
        if (t.estimate) {
          const estEl = (fmtTimeTag ? details : headRight).createSpan({ cls: "at-est-badge", attr: { title: `Estimate: ${t.estimate}` } });
          mountAtIcon(estEl, "clock", { size: 10.5 });
          estEl.createSpan({ text: t.estimate });
        }
        if (t.recurrence) {
          const recBadge = details.createSpan({ cls: "at-rec-badge", attr: { title: `Repeats ${t.recurrence.label}` } });
          mountAtIcon(recBadge, "repeat", { size: 10.5 });
          recBadge.createSpan({ text: t.recurrence.label });
        }
        if (t.deadline && typeof CORE.formatDeadlineCountdown === "function") {
          const dlInfo = CORE.formatDeadlineCountdown(t.deadline, todayStr);
          if (dlInfo) {
            const dlEl = metaRow.createSpan({
              cls: `at-deadline-badge is-${dlInfo.urgency}`,
              attr: { title: `Deadline: ${t.deadline}` },
            });
            mountAtIcon(dlEl, "flag", { size: 9.5 });
            dlEl.createSpan({ text: dlInfo.label });
          }
        }
        if (t.isEvening && this.taskListFilter !== "today") {
          metaRow.createSpan({ cls: "at-evening-badge", text: "Evening", attr: { title: "Scheduled for This Evening" } });
        }
        if (
          t.section &&
          !activeListName &&
          t.section.toLowerCase() !== "general" &&
          t.section.toLowerCase() !== String(t.listName || "").toLowerCase()
        ) {
          details.createSpan({ cls: "at-task-section-pill", text: t.section, attr: { title: `Section: ${t.section}` } });
        }
        if (Array.isArray(t.tags) && t.tags.length > 0) {
          const activeListSlug = activeListName
            ? String(activeListName)
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-+|-+$/g, "")
            : "";
          const shownTags = t.tags
            .filter((tg) => {
              const lower = String(tg || "").toLowerCase();
              if (!lower) return false;
              if (activeListSlug && lower === activeListSlug && activeTagFilter !== lower) return false;
              return true;
            })
            .slice();
          for (const tg of shownTags) {
            const tgBtn = metaRow.createEl("button", {
              cls: `at-task-tag-pill${activeTagFilter === tg.toLowerCase() ? " active" : ""}`,
              text: `#${tg}`,
              attr: { type: "button", title: `Filter by #${tg}`, "aria-pressed": String(activeTagFilter === tg.toLowerCase()) },
            });
            tgBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              this.taskTagFilter = activeTagFilter === tg.toLowerCase() ? "" : tg;
              this.render({ preserveScroll: true });
            });
          }
        }
        if (metaRow.childElementCount > 0) {
          body.appendChild(metaRow);
        }
        if (details.childElementCount) body.appendChild(details);
        let toggle;
        if (subs.length > 0) {
          const doneSubs = subs.filter((x) => x.done).length;
          const pctSubs = Math.round((doneSubs / subs.length) * 100);
          const subPill = toggle = titleWrap.createEl("button", {
            cls: `at-subtask-pill${doneSubs === subs.length ? " is-done" : ""}`,
            attr: { type: "button", title: "Subtasks and details", "aria-expanded": String(isExpanded),
              "aria-label": `Subtasks and details for ${displayTitle}, ${doneSubs} of ${subs.length} complete` },
          });
          mountAtIcon(subPill, isExpanded ? "chevron-down" : "chevron-right", { size: 14 });
          const progTrack = subPill.createSpan({ cls: "at-sub-prog-track" });
          const progFill = progTrack.createSpan({ cls: "at-sub-prog-fill" });
          progFill.style.width = `${pctSubs}%`;
          subPill.createSpan({
            cls: "at-sub-prog-lbl",
            text: `${doneSubs}/${subs.length}`,
          });
        }
        else if (details.childElementCount || this._addingSubtaskKey === subKey) {
          toggle = titleWrap.createEl("button", {
            cls: "at-context-toggle",
            attr: { type: "button", "aria-expanded": String(isExpanded), title: "Task details",
              "aria-label": `Details for ${displayTitle}` },
          });
          mountAtIcon(toggle, isExpanded ? "chevron-down" : "chevron-right", { size: 14 });
        }
        if (toggle) {
          if (this._focusDisclosureKey === subKey) {
            this._focusDisclosureKey = null;
            requestAnimationFrame(() => toggle.isConnected && toggle.focus({ preventScroll: true }));
          }
          const changeExpansion = () => {
            if (isExpanded) {
              this._expandedSubtasks.delete(subKey);
              if (this._addingSubtaskKey === subKey) this._addingSubtaskKey = "";
            } else {
              this._expandedSubtasks.add(subKey);
            }
            this._focusDisclosureKey = subKey;
            this.render({ preserveScroll: true });
          };
          toggle.addEventListener("click", e => {
            e.stopPropagation();
            changeExpansion();
          });
          const close = e => {
            if (e.key !== "Escape" || !isExpanded) return;
            e.stopPropagation();
            changeExpansion();
          };
          toggle.addEventListener("keydown", close);
          details.addEventListener("keydown", close);
        }
        if (isExpanded && (subs.length > 0 || this._addingSubtaskKey === subKey)) {
          const subUl = ul.createEl("ul", { cls: "at-subtask-list" });
          for (const sub of subs) {
            const sLi = subUl.createEl("li", {
              cls: `at-subtask-item${sub.done ? " is-done" : ""}`,
              attr: { title: "Double-click to edit · Drag onto another task or project" },
            });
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
            const sTxt = sLi.createSpan({ cls: "at-subtask-txt" });
            appendFormattedInline(sTxt, sub.text, { clickableLinks: true });
            sTxt.addEventListener("dblclick", (e) => {
              e.stopPropagation();
              const ed = sLi.createEl("input", { cls: "at-inline-input at-subtask-edit-inp", type: "text" });
              ed.value = sub.text;
              sTxt.replaceWith(ed);
              ed.focus();
              ed.select();
              let committed = false;
              const finish = async (save) => {
                if (committed) return;
                committed = true;
                const val = ed.value.trim();
                if (save && val && val !== sub.text) await this.editSubtask(sub, val);
                else this.render({ preserveScroll: true });
              };
              ed.addEventListener("keydown", (ev) => {
                ev.stopPropagation();
                if (ev.key === "Enter") {
                  ev.preventDefault();
                  finish(true);
                } else if (ev.key === "Escape") {
                  finish(false);
                }
              });
              ed.addEventListener("blur", () => finish(true));
            });
            const promB = sLi.createEl("button", {
              cls: "at-sub-prom-btn",
              attr: { type: "button", title: "Promote to top-level task", "aria-label": "Promote to top-level task" },
            });
            mountAtIcon(promB, "arrow-up-left", { size: 11.5 });
            promB.addEventListener("click", (e) => {
              e.stopPropagation();
              this.promoteSubtask(sub);
            });
            const delSubB = sLi.createEl("button", {
              cls: "at-sub-prom-btn at-sub-del-btn",
              attr: { type: "button", title: "Remove subtask (with Undo)", "aria-label": "Remove subtask" },
            });
            mountAtIcon(delSubB, "close", { size: 11 });
            delSubB.addEventListener("click", (e) => {
              e.stopPropagation();
              this.deleteSubtask(sub);
            });
          }
          const addRow = subUl.createEl("li", { cls: "at-subtask-add-row" });
          const subInp = addRow.createEl("input", {
            cls: "at-inline-input at-subtask-inp",
            type: "text",
            placeholder: "+ Add subtask and press Enter...",
            attr: { "data-sub-key": subKey },
          });
          const commitSub = async () => {
            const v = subInp.value.trim();
            if (!v) return;
            subInp.value = "";
            this._addingSubtaskKey = subKey;
            await this.addSubtaskToTask(t, v);
          };
          subInp.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitSub();
            } else if (e.key === "Escape") {
              this._addingSubtaskKey = "";
              this.render({ preserveScroll: true });
            }
          });
        }
      };

      const densCls = curTaskDens === "compact" ? " at-tasks-compact" : "";

      // Calm floating PINNED band right at the top of whatever view you are currently in
      if (pinnedTasks.length > 0) {
        const pinListLblId = `at-pinned-list-lbl-${viewMenuUid}`;
        const pinBand = top.createDiv({
          cls: "at-pinned-tasks-band",
          attr: { "data-pinned-band": "true", role: "region", "aria-labelledby": pinListLblId },
        });
        const pinHead = pinBand.createDiv({ cls: "at-pinned-band-head" });
        const pinTitle = pinHead.createSpan({ cls: "at-pinned-band-title", attr: { id: pinListLblId } });
        mountAtIcon(pinTitle, "pin", { size: 11, accent: true });
        pinTitle.createSpan({ text: "PINNED" });
        pinHead.createSpan({ cls: "at-task-group-cnt", text: String(pinnedTasks.length) });
        const pinUl = pinBand.createEl("ul", {
          cls: `at-focus-list at-pinned-list${densCls}`,
          attr: { "data-drop-pinned": "true", "data-drop-label": "Pinned" },
        });
        for (const pt of pinnedTasks) renderTaskRow(pinUl, pt);
      }

      const renderedGroups = [];
      const bindGroupToggle = (det, gKey) => {
        const isClosed = Boolean(this._allGroupsCollapsed || this._collapsedTaskGroups.has(gKey));
        det.open = !isClosed;
        renderedGroups.push({ det, key: gKey });
        det.addEventListener("toggle", () => {
          if (det.open) this._collapsedTaskGroups.delete(gKey);
          else this._collapsedTaskGroups.add(gKey);
          syncExpandAllUi();
        });
      };

      const syncExpandAllUi = () => {
        if (!expandAllBtn) return;
        const allClosed =
          renderedGroups.length > 0
            ? renderedGroups.every((g) => !g.det.open)
            : Boolean(this._allGroupsCollapsed);
        this._allGroupsCollapsed = allClosed;
        expandAllBtn.dataset.collapsed = allClosed ? "true" : "false";
        expandAllBtn.setAttribute("aria-expanded", allClosed ? "false" : "true");
        expandAllBtn.classList.toggle("is-collapsed", allClosed);
        expandAllBtn.setAttribute("title", allClosed ? "Expand all sections & groups" : "Collapse all sections & groups");
        expandAllBtn.setAttribute("aria-label", expandAllBtn.title);
        setAtButtonContent(
          expandAllBtn,
          allClosed ? "chevron-down" : "chevron-up",
          allClosed ? "Expand All" : "Collapse All",
          { size: 11.5 }
        );
      };

      const useProjectGroupGrouping = curGroupMode === "grouped" && Boolean(activeProjectGroup) && !tq;
      const useTodayPlanGrouping =
        curGroupMode === "grouped" &&
        this.taskListFilter === "today" &&
        !tq &&
        shownTasks.some((t) => !(t.due && t.due < todayStr) && Boolean(t.startTime));
      const useListSectionGrouping = !useProjectGroupGrouping && curGroupMode === "grouped" && viewPlan.groupKind === "sections";
      const useUpcomingDateGrouping = !useProjectGroupGrouping && curGroupMode === "grouped" && viewPlan.groupKind === "upcoming-dates";
      const useCrossViewSections = !useProjectGroupGrouping && curGroupMode === "grouped" && viewPlan.groupKind === "cross-sections";
      const showGroupHeaders = !useProjectGroupGrouping && !useTodayPlanGrouping && curGroupMode === "grouped" && viewPlan.groupKind === "urgency";
      const groups = showGroupHeaders ? viewPlan.urgencyGroups : [];
      const crossViewSections = viewPlan.crossViewSections || [];

      // Native calendar events: interleaved where the list is chronological, otherwise a quiet band on top.
      const listEventsOn = !tq && !activeListName && !activeProjectGroup && typeof this._taskListEventDays === "function";
      const todayEventRows =
        listEventsOn && this.taskListFilter === "today" ? this._taskListEventDays(data, "today", todayStr)[0]?.events || [] : [];
      const upcomingEventDays = listEventsOn && this.taskListFilter === "upcoming" ? this._taskListEventDays(data, "upcoming", todayStr) : [];
      if (todayEventRows.length && !useTodayPlanGrouping) this._renderTodayEventsBand(top, data, todayStr);
      if (upcomingEventDays.length && !useUpcomingDateGrouping) this._renderUpcomingEventsBand(top, data, todayStr);

      if (useProjectGroupGrouping) {
        const orderedRows = [...pinnedTasks];
        const grpBuckets = [];
        for (const ln of activeProjectGroup.lists || []) {
          const items = shownTasks.filter((t) => String(t.listName || "").toLowerCase() === String(ln).toLowerCase());
          grpBuckets.push({ key: `list:${ln}`, label: ln, listName: ln, items });
        }
        for (const pp of activeProjectGroup.projects || []) {
          const prObj = vaultProjects.find((v) => v.path === pp);
          const lbl = prObj ? prObj.name : pp.split("/").pop().replace(/\.md$/, "");
          const items = shownTasks.filter((t) => t.path === pp);
          grpBuckets.push({ key: `proj:${pp}`, label: lbl, projPath: pp, items });
        }
        for (const gb of grpBuckets) {
          orderedRows.push(...gb.items);
          const gKey = `pgrp:${activeProjectGroup.id}:${gb.key}`;
          const det = top.createEl("details", {
            cls: "at-task-group at-section-group",
            attr: {
              "data-group": gb.key,
              "data-drop-group-key": gKey,
              "data-drop-label": gb.label,
              ...(gb.listName ? { "data-drop-list": gb.listName, "data-drop-file-path": data.nativeListPaths?.[gb.listName] || "" } : {}),
              ...(gb.projPath ? { "data-drop-proj-path": gb.projPath, "data-drop-file-path": gb.projPath } : {}),
            },
          });
          bindGroupToggle(det, gKey);
          const sum = det.createEl("summary", { cls: "at-task-group-head" });
          const dot = sum.createSpan({ cls: "at-proj-dot" });
          dot.style.background = gb.listName ? this._getProjectColor(gb.listName) : CORE.projectColor(gb.label);
          sum.createSpan({ cls: "at-task-group-lbl", text: gb.label });
          sum.createSpan({ cls: "at-task-group-cnt", text: String(gb.items.length) });
          const ul = det.createEl("ul", { cls: `at-focus-list${densCls}` });
          gb.items.forEach((t, ti) => renderTaskRow(ul, t, gb.items, ti));
          if (gb.items.length === 0) {
            ul.createEl("li", { cls: "at-section-empty-hint", text: "All clear in this project" });
          }
        }
        this._visibleTaskRows = orderedRows;
      } else if (useTodayPlanGrouping) {
        const orderedRows = [...pinnedTasks];
        const ovItems = shownTasks.filter((t) => t.due && t.due < todayStr);
        const schedItems = shownTasks
          .filter((t) => !(t.due && t.due < todayStr) && Boolean(t.startTime))
          .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
        const unschedItems = shownTasks.filter((t) => !(t.due && t.due < todayStr) && !t.startTime && !t.isEvening);
        const eveItems = shownTasks.filter((t) => !(t.due && t.due < todayStr) && !t.startTime && t.isEvening);
        const todayPlanBuckets = [];
        if (ovItems.length > 0) todayPlanBuckets.push({ key: "overdue", label: "Overdue", items: ovItems, cls: "is-urgent" });
        if (schedItems.length > 0) todayPlanBuckets.push({ key: "scheduled", label: "Scheduled", items: schedItems, cls: "at-agenda-plan-group is-scheduled", icon: "clock" });
        if (unschedItems.length > 0) todayPlanBuckets.push({ key: "unscheduled", label: "Unscheduled / Backlog", items: unschedItems, cls: "at-agenda-plan-group is-unscheduled", icon: "layout-list" });
        if (eveItems.length > 0) todayPlanBuckets.push({ key: "evening", label: "This Evening", items: eveItems, cls: "is-evening", icon: "moon" });
        for (const tb of todayPlanBuckets) {
          orderedRows.push(...tb.items);
          const gKey = `todayplan:${tb.key}`;
          const det = top.createEl("details", {
            cls: `at-task-group ${tb.cls}`,
            attr: {
              "data-group": tb.key,
              "data-drop-group-key": gKey,
              "data-drop-due": todayStr,
              ...(tb.key === "evening" ? { "data-drop-slot": "evening" } : {}),
              "data-drop-label": tb.label,
            },
          });
          bindGroupToggle(det, gKey);
          const sum = det.createEl("summary", { cls: "at-task-group-head" });
          if (tb.icon) mountAtIcon(sum, tb.icon, { size: 11.5, accent: tb.key === "scheduled" });
          sum.createSpan({ cls: "at-task-group-lbl", text: tb.label });
          sum.createSpan({ cls: "at-task-group-cnt", text: String(tb.items.length) });
          const ul = det.createEl("ul", { cls: `at-focus-list${densCls}` });
          const sharedDue = tb.items[0]?.due;
          if (sharedDue && tb.items.length > 1 && tb.items.every(item => item.due === sharedDue)
              && !(tb.key === "scheduled" && todayEventRows.length)) {
            ul.dataset.sharedDue = sharedDue;
            sum.createSpan({ cls: "at-group-date", text: formatCalmDue(sharedDue) });
          }
          if (tb.key === "scheduled" && todayEventRows.length) {
            this._renderTasksWithEvents(ul, tb.items, todayEventRows, renderTaskRow, { showCalendar: false });
            sum.createSpan({ cls: "at-task-group-evcnt", text: `+ ${todayEventRows.length} event${todayEventRows.length === 1 ? "" : "s"}` });
          } else {
            tb.items.forEach((t, ti) => renderTaskRow(ul, t, tb.items, ti));
          }
        }
        this._visibleTaskRows = orderedRows;
      } else if (useListSectionGrouping) {
        const orderedRows = [...pinnedTasks];
        const sectionBuckets = [];
        // Count the whole filtered section even when only one page is rendered.
        const sectionCounts = new Map();
        for (const task of regularTasks) {
          const key = String(task.section || "").toLowerCase();
          sectionCounts.set(key, (sectionCounts.get(key) || 0) + 1);
        }
        const generalItems = shownTasks.filter((t) => !t.section);
        if (generalItems.length > 0) {
          sectionBuckets.push({ name: "", label: "General", items: generalItems });
        }
        for (const secName of activeListSections) {
          const secItems = shownTasks.filter((t) => String(t.section || "").toLowerCase() === secName.toLowerCase());
          sectionBuckets.push({ name: secName, label: secName, items: secItems });
        }
        const secSwatchPalette = [
          ["", "None"],
          ["#d9844e", "Copper"],
          ["#d4a853", "Amber"],
          ["#52b788", "Sage"],
          ["#6c9bd2", "Cobalt"],
          ["#a78bfa", "Violet"],
          ["#e07a6a", "Rose"],
        ];
        for (const sb of sectionBuckets) {
          orderedRows.push(...sb.items);
          const secKey = `sec:${activeListName}:${sb.name || "__general__"}`;
          const namedIdx = sb.name ? activeListSections.indexOf(sb.name) : -1;
          const colorKey =
            sb.name && typeof CORE.getSectionColorKey === "function"
              ? CORE.getSectionColorKey(activeListName, sb.name)
              : sb.name
              ? `${activeListName}::${sb.name}`
              : "";
          const secColor = colorKey ? s.taskSectionColors?.[colorKey] || "" : "";
          const det = top.createEl("details", {
            cls: `at-task-group at-section-group${secColor ? " has-sec-color" : ""}`,
            attr: {
              "data-section": sb.name || "__general__",
              "data-drop-group-key": secKey,
              "data-drop-list": activeListName || "",
              "data-drop-section": sb.name || "",
              "data-drop-file-path": data.nativeListPaths?.[activeListName] || "",
              "data-drop-label": sb.label,
              ...(secColor ? { "data-section-color": secColor } : {}),
            },
          });
          if (secColor) det.style.setProperty("--sec-accent", secColor);
          bindGroupToggle(det, secKey);
          this._scrollToPendingSection(det, activeListName, sb.name);
          const sum = det.createEl("summary", {
            cls: `at-task-group-head${sb.name ? " is-manageable-section" : ""}`,
            attr: {
              ...(sb.name ? { draggable: "true", "data-section-header": sb.name } : {}),
            },
          });

          let moveSecBy = null;
          if (sb.name) {
            if (this._refocusSectionKey && this._refocusSectionKey === colorKey) {
              this._refocusSectionKey = "";
              setTimeout(() => {
                if (sum.isConnected) sum.focus({ preventScroll: true });
              }, 15);
            }
            moveSecBy = async (delta, opts = {}) => {
              const targetIdx = namedIdx + delta;
              if (namedIdx < 0 || targetIdx < 0 || targetIdx >= activeListSections.length) return;
              const nextOrder = activeListSections.slice();
              [nextOrder[namedIdx], nextOrder[targetIdx]] = [nextOrder[targetIdx], nextOrder[namedIdx]];
              if (opts.refocus) this._refocusSectionKey = colorKey;
              await this.reorderNativeListSections(activeListName, nextOrder);
            };
            sum.addEventListener("keydown", async (ev) => {
              if (ev.target && ev.target.closest?.("input")) return;
              if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
                ev.preventDefault();
                ev.stopPropagation();
                await moveSecBy(ev.key === "ArrowUp" ? -1 : 1, { refocus: true });
              }
            });
            sum.addEventListener("dragstart", (ev) => {
              if (ev.target && ev.target.closest?.("input, button")) {
                ev.preventDefault();
                return;
              }
              this._draggedSection = { listName: activeListName, name: sb.name };
              det.addClass("is-section-dragging");
              ev.dataTransfer?.setData("text/plain", `section:${sb.name}`);
            });
            sum.addEventListener("dragend", () => {
              det.removeClass("is-section-dragging");
              this._draggedSection = null;
              document.querySelectorAll(".is-sec-drop-before, .is-sec-drop-after").forEach((el) => {
                el.classList.remove("is-sec-drop-before", "is-sec-drop-after");
              });
            });
            det.addEventListener("dragover", (ev) => {
              if (this._draggedSection && this._draggedSection.listName === activeListName && this._draggedSection.name !== sb.name) {
                ev.preventDefault();
                const rect = sum.getBoundingClientRect();
                const after = ev.clientY > rect.top + rect.height / 2;
                det.toggleClass("is-sec-drop-before", !after);
                det.toggleClass("is-sec-drop-after", after);
              } else if (this._draggedTask) {
                ev.preventDefault();
                sum.addClass("is-task-drop-over");
              }
            });
            det.addEventListener("dragleave", (ev) => {
              if (!det.contains(ev.relatedTarget)) {
                det.removeClass("is-sec-drop-before", "is-sec-drop-after");
                sum.removeClass("is-task-drop-over");
              }
            });
            det.addEventListener("drop", async (ev) => {
              sum.removeClass("is-task-drop-over");
              const dropAfter = det.hasClass("is-sec-drop-after");
              det.removeClass("is-sec-drop-before", "is-sec-drop-after");
              if (this._draggedSection && this._draggedSection.listName === activeListName && this._draggedSection.name !== sb.name) {
                ev.preventDefault();
                ev.stopPropagation();
                const dragged = this._draggedSection;
                this._draggedSection = null;
                const next = activeListSections.slice();
                const fromI = next.indexOf(dragged.name);
                if (fromI < 0) return;
                next.splice(fromI, 1);
                let toI = next.indexOf(sb.name);
                if (toI < 0) return;
                if (dropAfter) toI += 1;
                next.splice(toI, 0, dragged.name);
                if (next.every((nm, i) => nm === activeListSections[i])) return;
                await this.reorderNativeListSections(activeListName, next);
                return;
              }
              if (this._draggedTask && !ev.target.closest?.(".at-task-card-row")) {
                ev.preventDefault();
                const dropped = this._draggedTask;
                this._draggedTask = null;
                await this.moveTaskToSection(dropped, sb.name);
              }
            });

            const secGrip = sum.createSpan({
              cls: "at-sec-drag-grip",
              attr: { title: "Drag to reorder section · Alt+↑/↓", "aria-hidden": "true" },
            });
            mountAtIcon(secGrip, "grip-vertical", { size: 12 });
            if (secColor) {
              const sDot = sum.createSpan({ cls: "at-sec-color-dot", attr: { "aria-hidden": "true" } });
              sDot.style.background = secColor;
            }
          }

          if (sb.name && this._renamingSectionKey === colorKey) {
            const renInp = sum.createEl("input", {
              cls: "at-sec-inline-rename-inp",
              type: "text",
              attr: { "aria-label": `Rename section ${sb.name}` },
            });
            renInp.value = sb.name;
            renInp.addEventListener("click", (ev) => {
              ev.stopPropagation();
              ev.preventDefault();
            });
            let doneRen = false;
            const finishRen = async (save) => {
              if (doneRen) return;
              doneRen = true;
              const nv = renInp.value.trim();
              this._renamingSectionKey = "";
              if (save && nv && nv !== sb.name) {
                await this.renameNativeListSection(activeListName, sb.name, nv);
              } else {
                this.render({ preserveScroll: true });
              }
            };
            renInp.addEventListener("keydown", (ev) => {
              ev.stopPropagation();
              if (ev.key === "Enter") {
                ev.preventDefault();
                finishRen(true);
              } else if (ev.key === "Escape") {
                ev.preventDefault();
                finishRen(false);
              }
            });
            renInp.addEventListener("blur", () => finishRen(true));
            setTimeout(() => {
              renInp.focus();
              renInp.select();
            }, 15);
          } else {
            sum.createSpan({ cls: "at-task-group-lbl", text: sb.label });
          }

          const sectionCount = sectionCounts.get(sb.name.toLowerCase()) || 0;
          sum.createSpan({ cls: "at-task-group-cnt", text: String(sectionCount) });

          if (sb.name) {
            const secCtrls = sum.createDiv({ cls: `at-sec-head-ctrls${this._secColorPickerKey === colorKey ? " is-open" : ""}` });
            const stopSummaryToggle = (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
            };
            const upBtn = secCtrls.createEl("button", {
              cls: "at-sec-ctrl-btn",
              attr: { type: "button", title: "Move section up (Alt+↑)", "aria-label": `Move ${sb.name} up`, "data-action": "section-move-up" },
            });
            upBtn.disabled = namedIdx <= 0;
            mountAtIcon(upBtn, "arrow-up", { size: 11.5 });
            upBtn.addEventListener("click", async (ev) => {
              stopSummaryToggle(ev);
              await moveSecBy(-1);
            });

            const dnBtn = secCtrls.createEl("button", {
              cls: "at-sec-ctrl-btn",
              attr: { type: "button", title: "Move section down (Alt+↓)", "aria-label": `Move ${sb.name} down`, "data-action": "section-move-down" },
            });
            dnBtn.disabled = namedIdx < 0 || namedIdx >= activeListSections.length - 1;
            mountAtIcon(dnBtn, "arrow-down", { size: 11.5 });
            dnBtn.addEventListener("click", async (ev) => {
              stopSummaryToggle(ev);
              await moveSecBy(1);
            });

            const renBtn = secCtrls.createEl("button", {
              cls: "at-sec-ctrl-btn",
              attr: { type: "button", title: "Rename section", "aria-label": `Rename ${sb.name}`, "data-action": "section-rename" },
            });
            mountAtIcon(renBtn, "edit-3", { size: 11.5 });
            renBtn.addEventListener("click", (ev) => {
              stopSummaryToggle(ev);
              this._renamingSectionKey = colorKey;
              this._secColorPickerKey = "";
              this.render({ preserveScroll: true });
            });

            const palWrap = secCtrls.createDiv({ cls: "at-sec-pal-wrap" });
            const palBtn = palWrap.createEl("button", {
              cls: `at-sec-ctrl-btn${this._secColorPickerKey === colorKey ? " is-active" : ""}`,
              attr: { type: "button", title: "Section accent color", "aria-label": `Color ${sb.name}`, "data-action": "section-color" },
            });
            mountAtIcon(palBtn, "palette", { size: 11.5, accent: Boolean(secColor) });
            palBtn.addEventListener("click", (ev) => {
              stopSummaryToggle(ev);
              this._secColorPickerKey = this._secColorPickerKey === colorKey ? "" : colorKey;
              this.render({ preserveScroll: true });
            });

            if (this._secColorPickerKey === colorKey) {
              const swPop = palWrap.createDiv({
                cls: "at-sec-color-popover",
                attr: { role: "dialog", "aria-label": `Choose color for ${sb.name}` },
              });
              swPop.addEventListener("click", stopSummaryToggle);
              for (const [hex, lbl] of secSwatchPalette) {
                const sw = swPop.createEl("button", {
                  cls: `at-sec-color-swatch${!hex ? " is-none" : ""}${secColor === hex ? " is-active" : ""}`,
                  attr: { type: "button", title: lbl, "aria-label": `${lbl} section color` },
                });
                if (hex) sw.style.background = hex;
                else sw.setText("×");
                sw.addEventListener("click", async (ev) => {
                  stopSummaryToggle(ev);
                  this._secColorPickerKey = "";
                  await this.setNativeSectionColor(activeListName, sb.name, hex);
                });
              }
            }

            const deleteBtn = secCtrls.createEl("button", {
              cls: "at-sec-ctrl-btn at-sec-delete-btn",
              attr: { type: "button", title: "Delete section", "aria-label": `Delete section ${sb.name}`, "data-action": "section-delete" },
            });
            mountAtIcon(deleteBtn, "trash", { size: 12 });
            deleteBtn.addEventListener("click", async (ev) => {
              stopSummaryToggle(ev);
              const confirmed = window.confirm(`Delete section “${sb.name}”? Its tasks and notes will move to General. You can undo this from the toast.`);
              if (!confirmed) return;
              deleteBtn.disabled = true;
              try {
                await this.deleteNativeListSection(activeListName, sb.name);
              } catch (err) {
                new Notice("Could not delete section: " + err.message);
                deleteBtn.disabled = false;
              }
            });
          }

          const ul = det.createEl("ul", { cls: `at-focus-list${densCls}` });
          sb.items.forEach((t, ti) => renderTaskRow(ul, t, sb.items, ti));
          if (sb.items.length === 0) {
            ul.createEl("li", { cls: "at-section-empty-hint", text: sectionCount ? "Load more tasks to see this section" : "No tasks in this section yet" });
          }
          const secAddRow = det.createDiv({ cls: "at-section-inline-add" });
          const secTaskInp = secAddRow.createEl("input", {
            cls: "at-section-task-inp",
            type: "text",
            placeholder: `+ Add task to ${sb.label}...`,
            attr: { "data-section-input": sb.name || "__general__" },
          });
          secTaskInp.addEventListener("keydown", async (e) => {
            if (e.key === "Enter" && !e.isComposing && secTaskInp.value.trim()) {
              e.preventDefault();
              const val = secTaskInp.value.trim();
              secTaskInp.value = "";
              this._refocusQuickAdd = `sec:${sb.name || "__general__"}`;
              await this.addNativeQuickTask(val, { defaultList: activeListName, defaultSection: sb.name });
            } else if (e.key === "Escape") {
              e.preventDefault();
              if (secTaskInp.value) secTaskInp.value = "";
              else secTaskInp.blur();
            }
          });
          if (this._refocusQuickAdd === `sec:${sb.name || "__general__"}`) {
            this._refocusQuickAdd = "";
            requestAnimationFrame(() => {
              if (secTaskInp.isConnected) secTaskInp.focus({ preventScroll: true });
            });
          }
        }
        this._visibleTaskRows = orderedRows;
      } else if (useUpcomingDateGrouping) {
        const upGroups = (viewPlan.upcomingDateGroups || []).slice();
        if (upcomingEventDays.length) {
          const known = new Set(upGroups.map((g) => g.key));
          const dfUp = s.dateFormat || "MMM D";
          for (const d of upcomingEventDays) {
            if (known.has(d.iso)) continue;
            upGroups.push({ key: d.iso, id: d.iso, dueTarget: d.iso, label: CORE.formatDateDisplay(d.iso, dfUp === "MMM D" ? "ddd, MMM D" : dfUp, todayStr), items: [] });
          }
          upGroups.sort((a, b) => (a.key === "__later__" ? 1 : b.key === "__later__" ? -1 : String(a.key).localeCompare(String(b.key))));
        }
        const upEventsByIso = new Map(upcomingEventDays.map((d) => [d.iso, d.events]));
        this._visibleTaskRows = [...pinnedTasks, ...upGroups.flatMap((g) => g.items)];
        for (const g of upGroups) {
          const gKey = `up:${g.key}`;
          const det = top.createEl("details", {
            cls: "at-task-group",
            attr: {
              "data-group": g.key,
              "data-drop-group-key": gKey,
              "data-drop-due": g.dueTarget || tomorrowStr,
              "data-drop-label": g.label,
            },
          });
          bindGroupToggle(det, gKey);
          const sum = det.createEl("summary", { cls: "at-task-group-head" });
          sum.createSpan({ cls: "at-task-group-lbl", text: g.label });
          const gEvents = upEventsByIso.get(g.key) || [];
          if (g.items.length) sum.createSpan({ cls: "at-task-group-cnt", text: String(g.items.length) });
          if (gEvents.length) sum.createSpan({ cls: "at-task-group-evcnt", text: `${gEvents.length} event${gEvents.length === 1 ? "" : "s"}` });
          const ul = det.createEl("ul", { cls: `at-focus-list${densCls}` });
          if (gEvents.length) this._renderTasksWithEvents(ul, g.items, gEvents, renderTaskRow);
          else g.items.forEach((t, ti) => renderTaskRow(ul, t, g.items, ti));
        }
      } else if (useCrossViewSections) {
        const orderedRows = [...pinnedTasks];
        const buckets = [];
        const gen = shownTasks.filter((t) => !t.section);
        if (gen.length > 0) buckets.push({ name: "", label: "General", items: gen });
        for (const secName of crossViewSections) {
          const secItems = shownTasks.filter((t) => String(t.section || "").toLowerCase() === secName.toLowerCase());
          if (secItems.length > 0) buckets.push({ name: secName, label: secName, items: secItems });
        }
        for (const sb of buckets) {
          orderedRows.push(...sb.items);
          const secKey = `xsec:${this.taskListFilter}:${sb.name || "__general__"}`;
          const det = top.createEl("details", {
            cls: "at-task-group at-section-group",
            attr: {
              "data-section": sb.name || "__general__",
              "data-drop-group-key": secKey,
              "data-drop-section": sb.name || "",
              "data-drop-label": sb.label,
              ...(this.taskListFilter === "today" ? { "data-drop-due": todayStr } : {}),
              ...(this.taskListFilter === "someday" ? { "data-drop-when": "someday" } : {}),
            },
          });
          bindGroupToggle(det, secKey);
          const sum = det.createEl("summary", { cls: "at-task-group-head" });
          sum.createSpan({ cls: "at-task-group-lbl", text: sb.label });
          sum.createSpan({ cls: "at-task-group-cnt", text: String(sb.items.length) });
          const ul = det.createEl("ul", { cls: `at-focus-list${densCls}` });
          sb.items.forEach((t, ti) => renderTaskRow(ul, t, sb.items, ti));
        }
        this._visibleTaskRows = orderedRows;
      } else if (showGroupHeaders) {
        this._visibleTaskRows = [...pinnedTasks, ...groups.flatMap((g) => g.items)];
        for (const g of groups) {
          const gKey = `grp:${this.taskListFilter}:${g.key || g.id || g.label}`;
          const grpDue = g.id === "today" || g.id === "overdue" || g.isEvening ? todayStr : g.id === "upcoming" ? tomorrowStr : "";
          const det = top.createEl("details", {
            cls: `at-task-group${g.urgent ? " is-urgent" : ""}${g.isEvening ? " is-evening" : ""}`,
            attr: {
              ...(g.isEvening ? { "data-group": "evening" } : { "data-group": g.key || g.id || g.label }),
              "data-drop-group-key": gKey,
              "data-drop-label": g.label,
              ...(grpDue ? { "data-drop-due": grpDue } : {}),
              ...(g.isEvening ? { "data-drop-slot": "evening" } : {}),
            },
          });
          bindGroupToggle(det, gKey);
          const sum = det.createEl("summary", { cls: "at-task-group-head" });
          sum.createSpan({ cls: "at-task-group-lbl", text: g.label });
          sum.createSpan({ cls: "at-task-group-cnt", text: String(g.items.length) });
          const ul = det.createEl("ul", { cls: `at-focus-list${densCls}` });
          g.items.forEach((t, ti) => renderTaskRow(ul, t, g.items, ti));
        }
      } else if (shownTasks.length > 0) {
        this._visibleTaskRows = [...pinnedTasks, ...shownTasks];
        const ul = top.createEl("ul", { cls: `at-focus-list${densCls}` });
        shownTasks.forEach((t, ti) => renderTaskRow(ul, t, shownTasks, ti));
      }

      // Optional Show Completed section (toggled from Display popover)
      if (showCompletedTasks && Array.isArray(data.completedLog) && data.completedLog.length > 0) {
        const matchedCompleted = data.completedLog
          .filter((it) => {
            if (!it) return false;
            if (activeListName) return String(it.source || it.listName || "").toLowerCase() === activeListName.toLowerCase();
            if (activeVaultProj) return it.path === activeVaultProj.path;
            if (this.taskListFilter === "today") return it.date === todayStr;
            return true;
          })
          .slice(0, 20);
        if (matchedCompleted.length > 0) {
          const cDet = top.createEl("details", {
            cls: "at-task-group at-completed-inline-group",
            attr: { open: "true", "data-group": "completed-inline" },
          });
          const cSum = cDet.createEl("summary", { cls: "at-task-group-head" });
          mountAtIcon(cSum, "check-square", { size: 11.5 });
          cSum.createSpan({ cls: "at-task-group-lbl", text: "Completed" });
          cSum.createSpan({ cls: "at-task-group-cnt", text: String(matchedCompleted.length) });
          const cUl = cDet.createEl("ul", { cls: `at-focus-list at-logbook-list${densCls}` });
          for (const it of matchedCompleted) {
            const cLi = cUl.createEl("li", { cls: "at-focus-item is-logbook" });
            const cLeft = cLi.createDiv({ cls: "at-focus-left" });
            const cChk = cLeft.createSpan({ cls: "at-logbook-chk" });
            mountAtIcon(cChk, "check", { size: 11.5, strokeWidth: 1.8 });
            cLeft.createSpan({ cls: "at-focus-text", text: it.text });
            const resB = cLi.createEl("button", {
              cls: "at-mini-btn ghost at-logbook-restore",
              attr: { type: "button", title: "Restore task" },
            });
            setAtButtonContent(resB, "restore", "Restore", { size: 11.5 });
            resB.addEventListener("click", (e) => {
              e.stopPropagation();
              this.uncheckCompletedTask(it);
            });
          }
        }
      }

      if (expandAllBtn) {
        if (renderedGroups.length < 2) {
          expandAllBtn.style.display = "none";
          sectionTools.hidden = true;
        } else {
          expandAllBtn.style.display = "";
          sectionTools.hidden = false;
          syncExpandAllUi();
          expandAllBtn.addEventListener("click", () => {
            const shouldExpand = renderedGroups.every((g) => !g.det.open);
            this._allGroupsCollapsed = !shouldExpand;
            for (const g of renderedGroups) {
              g.det.open = shouldExpand;
              if (shouldExpand) this._collapsedTaskGroups.delete(g.key);
              else this._collapsedTaskGroups.add(g.key);
            }
            syncExpandAllUi();
          });
        }
      }

      if (regularTasks.length > shownTasks.length) {
        const moreWrap = top.createDiv({ cls: "at-list-more-wrap" });
        const moreB = moreWrap.createEl("button", {
          cls: "at-action-btn",
          text: `Load more (${regularTasks.length - shownTasks.length} remaining)`,
        });
        moreB.addEventListener("click", () => {
          this.taskListLimit += 50;
          this.render({ preserveScroll: true });
        });
      }
    }

    // Closeable & Adaptive Quick-Jot strip connected two-way to Native Jots (0-planning/Jots/YYYY-MM.md)
    if (jotsOn && showTasksQuickJot) {
      const userCollapsed = Boolean(s.tasksQuickJotCollapsed);
      const isDenseTasks = shownTasks.length >= 10 || curTaskDens === "compact" || isBoardMode;
      const startCollapsed =
        !this._quickJotManualExpand && (userCollapsed || isDenseTasks);
      const tasksJotBar = main.createDiv({
        cls: `at-tasks-quickjot-bar${startCollapsed ? " is-collapsed" : " is-expanded"}${startCollapsed && !userCollapsed ? " is-adaptive-collapsed" : ""}`,
        attr: {
          "data-quickjot-state": startCollapsed ? "collapsed" : "expanded",
          "data-quickjot-date": todayStr,
        },
      });

      const pillBtn = tasksJotBar.createEl("button", {
        cls: "at-tasks-quickjot-pill-btn",
        attr: {
          type: "button",
          "data-action": "expand-tasks-quickjot",
          "aria-expanded": startCollapsed ? "false" : "true",
          title: "Expand Quick Jot",
        },
      });
      mountAtIcon(pillBtn, "note", { size: 12, accent: true });
      pillBtn.createSpan({ cls: "at-tasks-quickjot-pill-lbl", text: "Quick jot…" });

      const jotBody = tasksJotBar.createDiv({ cls: "at-tasks-quickjot-body" });
      const jotIco = jotBody.createSpan({ cls: "at-tasks-quickjot-ico" });
      mountAtIcon(jotIco, "note", { size: 12.5, accent: true });
      const tasksJotInp = jotBody.createEl("input", {
        cls: "at-tasks-quickjot-inp",
        type: "text",
        placeholder: "Quick jot to Jots…",
        attr: { "aria-label": "Quick jot to Jots", "data-quickjot-date": todayStr },
      });
      const tasksJotSend = jotBody.createEl("button", {
        cls: "at-mini-btn ghost at-tasks-quickjot-send",
        text: "Jot",
        attr: { type: "button", "data-action": "tasks-quickjot-submit" },
      });
      const tasksJotOpen = jotBody.createEl("button", {
        cls: "at-sec-link at-tasks-quickjot-link",
        text: "Jots →",
        attr: { type: "button", "data-action": "open-in-jots" },
      });
      const collapseJotBtn = jotBody.createEl("button", {
        cls: "at-tasks-quickjot-ctrl is-collapse",
        attr: {
          type: "button",
          "data-action": "collapse-tasks-quickjot",
          title: "Collapse Quick Jot into compact pill",
          "aria-label": "Collapse Quick Jot",
        },
      });
      mountAtIcon(collapseJotBtn, "chevron-down", { size: 12 });

      const hideJotBtn = tasksJotBar.createEl("button", {
        cls: "at-tasks-quickjot-ctrl is-close",
        attr: {
          type: "button",
          "data-action": "hide-tasks-quickjot",
          title: "Hide Quick Jot (bring back anytime in Display)",
          "aria-label": "Hide Quick Jot",
        },
      });
      mountAtIcon(hideJotBtn, "close", { size: 11.5 });

      const setQuickJotCollapsedUi = (collapsed, adaptive = false) => {
        tasksJotBar.classList.toggle("is-collapsed", collapsed);
        tasksJotBar.classList.toggle("is-expanded", !collapsed);
        tasksJotBar.classList.toggle("is-adaptive-collapsed", Boolean(collapsed && adaptive));
        tasksJotBar.setAttribute("data-quickjot-state", collapsed ? "collapsed" : "expanded");
        pillBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      };

      const expandQuickJot = async (persistOpen = false) => {
        this._quickJotManualExpand = true;
        setQuickJotCollapsedUi(false, false);
        if (persistOpen && s.tasksQuickJotCollapsed) {
          s.tasksQuickJotCollapsed = false;
          await this.plugin.saveSettings();
        }
        setTimeout(() => {
          if (tasksJotInp.isConnected) tasksJotInp.focus();
        }, 15);
      };

      pillBtn.addEventListener("click", () => {
        expandQuickJot(Boolean(s.tasksQuickJotCollapsed));
      });
      collapseJotBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        this._quickJotManualExpand = false;
        s.tasksQuickJotCollapsed = true;
        setQuickJotCollapsedUi(true, false);
        this.plugin.playSound?.("click");
        await this.plugin.saveSettings();
      });
      hideJotBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const prevShow = s.showTasksQuickJot !== false;
        s.showTasksQuickJot = false;
        this._quickJotManualExpand = false;
        this.plugin.playSound?.("click");
        await this.plugin.saveSettings();
        this.showUndoToast("Quick Jot hidden · Re-enable in Display", async () => {
          s.showTasksQuickJot = prevShow;
          await this.plugin.saveSettings();
          this.render({ preserveScroll: true });
        });
        this.render({ preserveScroll: true });
      });

      const commitTasksJot = async () => {
        const v = tasksJotInp.value.trim();
        if (!v) return;
        tasksJotInp.value = "";
        await this.quickJotToNativeJots(v, todayStr);
      };
      tasksJotSend.addEventListener("click", commitTasksJot);
      tasksJotInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          commitTasksJot();
        } else if (e.key === "Escape" && !tasksJotInp.value.trim()) {
          e.preventDefault();
          this._quickJotManualExpand = false;
          setQuickJotCollapsedUi(true, !s.tasksQuickJotCollapsed);
          tasksJotInp.blur();
        }
      });
      tasksJotOpen.addEventListener("click", () => {
        this._atGoSpace("jots", () => {
          this.jotDate = "";
        });
      });

      if (typeof ResizeObserver === "function") {
        const syncAdaptiveJot = (width) => {
          if (!tasksJotBar.isConnected) return;
          const isNarrow = width > 0 && width < 580;
          tasksJotBar.classList.toggle("is-narrow-stage", isNarrow);
          if (this._quickJotManualExpand) return;
          if (document.activeElement === tasksJotInp || tasksJotInp.value.trim()) return;
          if (s.tasksQuickJotCollapsed) {
            setQuickJotCollapsedUi(true, false);
          } else if (isNarrow || isDenseTasks) {
            setQuickJotCollapsedUi(true, true);
          } else {
            setQuickJotCollapsedUi(false, false);
          }
        };
        const jotRo = new ResizeObserver((entries) => {
          const w = entries[0]?.contentRect?.width || main.clientWidth || 0;
          syncAdaptiveJot(w);
        });
        jotRo.observe(main);
        this._registerCleanup?.(() => jotRo.disconnect());
      }
    }

    // Today's habits are a quiet check-in tail, after the task path.
    if (this.taskListFilter === "today" && this.plugin.settings.showHabits !== false) {
      this._renderAgendaTodayHabitsStrip?.(top, data, todayStr);
    }

    // Floating Things 3 Batch Action Bar (appears only when >= 1 task is selected)
    if (this._selectedTaskKeys.size > 0) {
      const selectedTasks = allTasks.filter((t) => this._selectedTaskKeys.has(CORE.getTaskStableKey(t)));
      if (selectedTasks.length > 0) {
        const bar = shell.createDiv({ cls: "at-batch-bar" });
        bar.createSpan({ cls: "at-batch-count", text: `${selectedTasks.length} selected` });
        const bActs = bar.createDiv({ cls: "at-batch-acts" });
        const addBatchBtn = (label, cls, fn, icon = "") => {
          const btn = bActs.createEl("button", { cls, attr: { type: "button" } });
          if (icon) setAtButtonContent(btn, icon, label, { size: 12.5 });
          else btn.setText(label);
          btn.addEventListener("click", fn);
        };
        addBatchBtn("Today", "at-action-btn accent", () => this.batchMutateTasks(selectedTasks, "schedule", todayStr), "arrow-right");
        addBatchBtn("Tomorrow", "at-action-btn", () => this.batchMutateTasks(selectedTasks, "schedule", tomorrowStr), "calendar-next");
        addBatchBtn("Complete", "at-action-btn", () => this.batchMutateTasks(selectedTasks, "complete"), "check");
        addBatchBtn("Delete", "at-mini-btn ghost at-batch-danger", () => this.batchMutateTasks(selectedTasks, "delete"), "trash");
        addBatchBtn("Clear", "at-sec-link", () => {
          this._selectedTaskKeys.clear();
          this.taskSelectMode = false;
          this.render({ preserveScroll: true });
        });
      }
    }
  }

  /* --------------------------------------------------------------------------
     SECTION 3 — KANBAN BOARD RENDERER
     -------------------------------------------------------------------------- */
  renderTaskBoardView(parent, tasks, ctx = {}) {
    const {
      activeListName = "",
      activeProjectGroup = null,
      vaultProjects = [],
      sections = [],
      nativeListPaths = {},
      boardKind = "",
      upcomingDateGroups = [],
      todayStr = "",
      tf = "12h",
      df = "MMM D",
      density = "cozy",
      s = {},
    } = ctx;
    const isCompactBoard = density === "compact";
    const tomorrowStr = window.moment(todayStr).add(1, "days").format("YYYY-MM-DD");
    const boardLblId = `at-task-board-lbl-${(AtelierStudioView._boardLblSeq = (AtelierStudioView._boardLblSeq || 0) + 1)}`;
    parent.createSpan({ cls: "at-sr-only", text: "Task Board", attr: { id: boardLblId } });
    const { track: board } = createAtelierRail(parent, {
      axis: "x",
      size: "rail",
      shellCls: "at-board-rail-shell",
      trackCls: `at-task-board${isCompactBoard ? " at-tasks-compact" : ""}`,
      trackAttr: { role: "region", "aria-labelledby": boardLblId, "data-board-density": isCompactBoard ? "compact" : "cozy" },
    });
    const cols = [];

    if (boardKind === "project-group" && activeProjectGroup) {
      for (const ln of activeProjectGroup.lists || []) {
        const items = tasks.filter((t) => String(t.listName || "").toLowerCase() === String(ln).toLowerCase());
        cols.push({ id: `list:${ln}`, label: ln, listTarget: ln, items, kind: "list" });
      }
      for (const pp of activeProjectGroup.projects || []) {
        const pr = vaultProjects.find((v) => v.path === pp);
        const lbl = pr ? pr.name : pp.split("/").pop().replace(/\.md$/, "");
        const items = tasks.filter((t) => t.path === pp);
        cols.push({ id: `proj:${pp}`, label: lbl, projTarget: pp, items, kind: "project" });
      }
    } else if (boardKind === "upcoming-dates" && Array.isArray(upcomingDateGroups) && upcomingDateGroups.length > 0) {
      for (const ug of upcomingDateGroups) {
        cols.push({
          id: ug.key,
          label: ug.label,
          dueTarget: ug.dueTarget || tomorrowStr,
          items: ug.items || [],
          kind: "urgency",
        });
      }
    } else if (activeListName) {
      const generalTasks = tasks.filter((t) => !t.section);
      cols.push({ id: "__general__", label: "General", sectionName: "", items: generalTasks, kind: "section" });
      for (const secName of sections) {
        const secTasks = tasks.filter((t) => String(t.section || "").toLowerCase() === secName.toLowerCase());
        cols.push({ id: secName, label: secName, sectionName: secName, items: secTasks, kind: "section" });
      }
    } else {
      const grouped = CORE.groupTasksByUrgency(tasks, todayStr);
      const mapById = new Map(grouped.map((g) => [g.id, g.items]));
      const overdueItems = mapById.get("overdue") || [];
      if (overdueItems.length > 0) {
        cols.push({ id: "overdue", label: "Overdue", dueTarget: todayStr, items: overdueItems, kind: "urgency", urgent: true });
      }
      cols.push({ id: "today", label: "Today", dueTarget: todayStr, items: mapById.get("today") || [], kind: "urgency" });
      cols.push({ id: "upcoming", label: "Upcoming", dueTarget: tomorrowStr, items: mapById.get("upcoming") || [], kind: "urgency" });
      cols.push({ id: "anytime", label: "Anytime", dueTarget: "", items: mapById.get("anytime") || [], kind: "urgency" });
    }

    const sectionChoices = activeListName ? ["", ...sections] : [];

    for (const col of cols) {
      const colListTarget = col.listTarget || (col.kind === "section" ? activeListName : "");
      const colFilePath =
        col.projTarget ||
        (colListTarget ? nativeListPaths?.[colListTarget] || "" : "");
      const colEl = board.createDiv({
        cls: `at-board-col${col.urgent ? " is-urgent" : ""}`,
        attr: {
          "data-board-col": col.id,
          "data-drop-col-kind": col.kind || "",
          "data-drop-label": col.label || "",
          ...(colListTarget ? { "data-drop-list": colListTarget } : {}),
          ...(col.projTarget ? { "data-drop-proj-path": col.projTarget } : {}),
          ...(col.sectionName !== undefined ? { "data-drop-section": col.sectionName } : {}),
          ...(col.dueTarget ? { "data-drop-due": col.dueTarget } : {}),
          ...(colFilePath ? { "data-drop-file-path": colFilePath } : {}),
        },
      });
      this._scrollToPendingSection(colEl, activeListName, col.sectionName);
      colEl.addEventListener("dragover", (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        colEl.addClass("drag-over");
      });
      colEl.addEventListener("dragleave", (e) => {
        if (!colEl.contains(e.relatedTarget)) colEl.removeClass("drag-over");
      });
      colEl.addEventListener("drop", async (e) => {
        if (!this._draggedTask) return;
        e.preventDefault();
        colEl.removeClass("drag-over");
        const dropped = this._draggedTask;
        this._draggedTask = null;
        if (col.kind === "section") {
          await this.moveTaskToSection(dropped, col.sectionName);
        } else if (col.kind === "list" && col.listTarget) {
          await this.moveTaskToList(dropped, col.listTarget);
        } else if (col.kind === "project" && col.projTarget) {
          await this.moveTaskToVaultFile(dropped, col.projTarget, col.label);
        } else if (col.kind === "urgency") {
          await this.rescheduleTaskToDate(dropped, col.dueTarget);
        }
      });

      const cHead = colEl.createDiv({ cls: "at-board-col-head" });
      if (col.kind === "section" && col.sectionName && activeListName) {
        const bColKey =
          typeof CORE.getSectionColorKey === "function"
            ? CORE.getSectionColorKey(activeListName, col.sectionName)
            : `${activeListName}::${col.sectionName}`;
        const bSecCol = s.taskSectionColors?.[bColKey] || "";
        if (bSecCol) {
          const bDot = cHead.createSpan({ cls: "at-sec-color-dot", attr: { "aria-hidden": "true" } });
          bDot.style.background = bSecCol;
        }
      }
      cHead.createSpan({ cls: "at-board-col-title", text: col.label });
      cHead.createSpan({ cls: "at-task-group-cnt", text: String(col.items.length) });

      const cBody = colEl.createDiv({ cls: "at-board-col-cards" });
      for (const t of col.items.slice(0, this.taskListLimit)) {
        const subKey = CORE.getTaskStableKey(t);
        const isSelected = this._selectedTaskKeys.has(subKey);
        const selectModeActive = Boolean(this.taskSelectMode || this._selectedTaskKeys.size > 0);
        const toggleCardSelection = () => {
          if (this._selectedTaskKeys.has(subKey)) this._selectedTaskKeys.delete(subKey);
          else this._selectedTaskKeys.add(subKey);
          this.render({ preserveScroll: true });
        };
        const isSchedCard = Boolean(t.startTime);
        const cardPrio = this._resolveTaskPrio(t.priority);
        const cardRailCol = t.color || (t.listName ? this._getProjectColor(t.listName) : "") || "var(--at-accent, #d9844e)";
        const card = cBody.createDiv({
          cls: `at-board-card${isSchedCard ? " is-scheduled-task" : " is-unscheduled-task"}${isSelected ? " is-selected" : ""}${selectModeActive ? " is-select-mode" : ""}`,
          attr: {
            "data-task-title": t.text,
            "data-task-path": t.path || "",
            ...(Number.isInteger(t.line) ? { "data-task-line": String(t.line) } : {}),
            ...(t.listName || activeListName ? { "data-task-list": t.listName || activeListName } : {}),
            ...(t.section ? { "data-task-section": t.section } : {}),
            "data-task-scheduled": isSchedCard ? "true" : "false",
          },
        });
        if (isSchedCard) card.style.setProperty("--task-rail-color", cardRailCol);
        this.bindTaskDrag(card, t);
        card.addEventListener("click", (e) => {
          if (e.target && e.target.closest && e.target.closest("button, input, select, textarea, a")) return;
          if (e.shiftKey || this.taskSelectMode) {
            e.preventDefault();
            e.stopPropagation();
            toggleCardSelection();
          }
        });
        const topR = card.createDiv({ cls: "at-board-card-top" });
        if (selectModeActive) {
          const selChk = topR.createEl("button", {
            cls: `at-sel-box${isSelected ? " is-checked" : ""}`,
            attr: { type: "button", title: "Select for batch action", "aria-label": "Select task" },
          });
          if (isSelected) mountAtIcon(selChk, "check", { size: 10.5, strokeWidth: 2.1 });
          selChk.addEventListener("click", (e) => {
            e.stopPropagation();
            toggleCardSelection();
          });
        }
        const chk = topR.createEl("button", {
          cls: `at-check-btn${cardPrio ? ` prio-${cardPrio.id}` : t.isOverdueOrToday ? " urgent" : ""}`,
          attr: { type: "button", "aria-label": `Complete ${t.text}` },
        });
        chk.addEventListener("click", (e) => {
          e.stopPropagation();
          this.toggleTask(t, card);
        });
        const titleEl = topR.createSpan({ cls: "at-board-card-title", text: t.text });
        titleEl.addEventListener("click", (e) => {
          e.stopPropagation();
          if (e.shiftKey || this.taskSelectMode) {
            e.preventDefault();
            toggleCardSelection();
            return;
          }
          this.openTaskInspector(t);
        });

        const metaR = card.createDiv({ cls: "at-board-card-meta" });
        if (cardPrio) {
          const pBadge = metaR.createSpan({ cls: `at-task-pri-badge is-${cardPrio.id}`, attr: { "data-prio-tier": cardPrio.id } });
          pBadge.createSpan({ cls: `at-prio-dot is-${cardPrio.id}`, attr: { "aria-hidden": "true" } });
          pBadge.createSpan({ text: cardPrio.label });
        }
        if (t.due) {
          const isOv = t.due < todayStr;
          metaR.createSpan({
            cls: `at-focus-tag${isOv ? " overdue" : ""}`,
            text: CORE.formatDateDisplay(t.due, df, todayStr),
          });
        }
        if (t.startTime) {
          metaR.createSpan({
            cls: "at-focus-tag at-focus-time-tag at-sched-time-badge",
            text: CORE.formatTimeRangeDisplay(t.startTime, t.endTime || "", tf),
          });
        }
        if (t.recurrence) {
          const rb = metaR.createSpan({ cls: "at-rec-badge", attr: { title: `Repeats ${t.recurrence.label}` } });
          mountAtIcon(rb, "repeat", { size: 10.5 });
          rb.createSpan({ text: t.recurrence.label });
        }
        if (Array.isArray(t.subtasks) && t.subtasks.length > 0) {
          const doneS = t.subtasks.filter((x) => x.done).length;
          metaR.createSpan({ cls: "at-board-sub-cnt", text: `${doneS}/${t.subtasks.length}` });
        }
        for (const tg of (t.tags || []).slice(0, 3)) {
          metaR.createSpan({ cls: "at-task-tag-pill is-static", text: `#${tg}` });
        }

        if (activeListName && sectionChoices.length > 1) {
          const footR = card.createDiv({ cls: "at-board-card-foot" });
          const mvSel = footR.createEl("select", {
            cls: "at-board-move-sec",
            attr: { "aria-label": `Move ${t.text} to section` },
          });
          for (const sc of sectionChoices) {
            const opt = mvSel.createEl("option", { value: sc, text: sc ? `→ ${sc}` : "→ General" });
            if (String(t.section || "").toLowerCase() === sc.toLowerCase()) opt.selected = true;
          }
          mvSel.addEventListener("change", async (e) => {
            e.stopPropagation();
            await this.moveTaskToSection(t, mvSel.value);
          });
        }
      }

      // Per-column inline "+ Add task"
      const colAdd = colEl.createDiv({ cls: "at-board-col-add" });
      const colInp = colAdd.createEl("input", {
        cls: "at-board-col-add-inp",
        type: "text",
        placeholder: `+ Add to ${col.label}...`,
        attr: { "aria-label": `Add task to ${col.label}` },
      });
      colInp.addEventListener("keydown", async (e) => {
        if (e.key === "Enter" && !e.isComposing && colInp.value.trim()) {
          e.preventDefault();
          const val = colInp.value.trim();
          colInp.value = "";
          this._refocusQuickAdd = `board:${col.id}`;
          if (col.kind === "list" && col.listTarget) {
            await this.addNativeQuickTask(val, { defaultList: col.listTarget });
          } else if (col.kind === "project" && col.projTarget) {
            try {
              await this.addTaskToProjectNote(col.projTarget, val);
            } catch (err) {
              colInp.value = val;
              new Notice("Could not add the task to this project.");
              console.error("[atelier] Project task", err);
            }
          } else if (activeListName) {
            await this.addNativeQuickTask(val, { defaultList: activeListName, defaultSection: col.sectionName });
          } else {
            await this.addQuickTaskForDate(col.dueTarget || todayStr, val);
          }
        } else if (e.key === "Escape") {
          e.preventDefault();
          if (colInp.value) colInp.value = "";
          else colInp.blur();
        }
      });
      if (this._refocusQuickAdd === `board:${col.id}`) {
        this._refocusQuickAdd = "";
        requestAnimationFrame(() => {
          if (colInp.isConnected) colInp.focus({ preventScroll: true });
        });
      }
    }

    if (activeListName) {
      const addCol = board.createDiv({ cls: "at-board-col at-board-add-col" });
      addCol.createSpan({ cls: "at-board-col-title", text: "+ Add Section" });
      const newSecInp = addCol.createEl("input", {
        cls: "at-board-col-add-inp",
        type: "text",
        placeholder: "Section title...",
        attr: { "aria-label": "New board section name" },
      });
      const newSecBtn = addCol.createEl("button", {
        cls: "at-mini-btn active",
        text: "Create Section",
        attr: { type: "button" },
      });
      const commitColSec = async () => {
        const sName = newSecInp.value.trim();
        if (!sName) return;
        newSecInp.value = "";
        await this.createNativeListSection(activeListName, sName);
      };
      newSecBtn.addEventListener("click", commitColSec);
      newSecInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitColSec();
        }
      });
    }
  }

  /* --------------------------------------------------------------------------
     SECTION 4 — NATIVE SECTION ORGANIZATION (CREATE, RENAME, REORDER & COLOR)
     -------------------------------------------------------------------------- */
  async _revealNativeSection(listName, name) {
    const view = "list:" + listName;
    const key = "sections:" + view;
    const settings = this.plugin.settings;
    this.taskListFilter = view;
    this.taskSearchQuery = "";
    this._allGroupsCollapsed = false;
    this._collapsedTaskGroups?.delete("sec:" + listName + ":" + name);
    this._pendingSectionReveal = { listName, name };
    if (settings.tasksGroupModes?.[key] === "flat") {
      settings.tasksGroupModes = { ...settings.tasksGroupModes, [key]: "grouped" };
      await this.plugin.saveSettings();
    }
  }

  _scrollToPendingSection(el, listName, name) {
    const pending = this._pendingSectionReveal;
    if (!pending || pending.listName !== listName || pending.name !== name) return;
    requestAnimationFrame(() => {
      if (!el.isConnected || this._pendingSectionReveal !== pending) return;
      this._pendingSectionReveal = null;
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  async createNativeListSection(listName, rawSectionName, slot = null) {
    const cleanSec = String(rawSectionName || "").replace(/^#+\s*/, "").trim();
    if (!listName || !cleanSec) return;
    const { file, path } = await this.ensureNativeTaskListFile(listName);
    const prevContent = await this.app.vault.read(file);
    const existingSections =
      typeof CORE.parseNativeTaskFileSections === "function" ? CORE.parseNativeTaskFileSections(prevContent) : [];
    if (existingSections.some((s) => s.toLowerCase() === cleanSec.toLowerCase())) {
      new Notice(`Section "${cleanSec}" already exists in ${listName}.`);
      return;
    }
    if (slot?.filePath && slot.filePath !== path) {
      new Notice("Drop on a task in a native list.");
      return;
    }
    const settings = this.plugin.settings;
    const previousOrder = settings.taskSectionOrder?.[listName];
    this.plugin.recordSelfWrite(path);
    this._dirtyPaths.add(path);
    const updated = await this.app.vault.process(file, (data) => {
      const trimmed = String(data || "").trimEnd();
      const hPrefix =
        typeof CORE.detectNativeSectionHeadingLevel === "function"
          ? CORE.detectNativeSectionHeadingLevel(trimmed)
          : "###";
      if (slot) return CORE.insertTaskLineAtPosition(data, `${hPrefix} ${cleanSec}`, slot);
      return `${trimmed}\n\n${hPrefix} ${cleanSec}\n`;
    });
    if (slot && Array.isArray(previousOrder)) {
      const sections = CORE.parseNativeTaskFileSections(updated);
      const index = sections.indexOf(cleanSec);
      const order = CORE.orderTaskSections(existingSections, previousOrder);
      order.splice(index > 0 ? order.indexOf(sections[index - 1]) + 1 : 0, 0, cleanSec);
      settings.taskSectionOrder[listName] = order;
      await this.plugin.saveSettings();
    }
    this.invalidateCache(true, path);
    this.plugin.playSound?.("create");
    await this._revealNativeSection(listName, cleanSec);
    this.showUndoToast(`Added section · ${cleanSec}`, async () => {
      if (slot && Array.isArray(previousOrder)) {
        settings.taskSectionOrder[listName] = previousOrder;
        await this.plugin.saveSettings();
      }
      this.plugin.recordSelfWrite(path);
      this._dirtyPaths.add(path);
      await this.app.vault.modify(file, prevContent);
      this.invalidateCache(true, path);
      await this.plugin.dispatchMutation({ paths: [path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [path], originView: this });
    return true;
  }

  async deleteNativeListSection(listName, name) {
    const paths = this._cachedData?.nativeListPaths || {};
    const path = paths[listName] || Object.entries(paths).find(([key]) =>
      key.toLowerCase() === listName.toLowerCase())?.[1] || this.getNativeTaskListPath?.(listName);
    const file = path && this.app.vault.getAbstractFileByPath(path);
    if (!file) throw new Error("List file not found.");
    const settings = this.plugin.settings;
    const renames = new Map();
    const order = settings.taskSectionOrder?.[listName];
    const write = async transform => {
      this.plugin.recordSelfWrite(path);
      this._dirtyPaths.add(path);
      await this.app.vault.process(file, transform);
      this.invalidateCache(true, path);
    };
    let before, after;
    await write(text => {
      before = text;
      after = CORE.removeNativeSection(text, name, renames);
      if (after === null) throw new Error("Section missing or duplicated. Check the list first.");
      return after;
    });
    const state = n => ({
      colorKey: CORE.getSectionColorKey(listName, n),
      groupKey: "sec:" + listName + ":" + n,
    });
    const changed = [name, ...renames.keys()].map(n => {
      const old = state(n);
      return { old, next: renames.has(n) ? state(renames.get(n)) : null,
        color: settings.taskSectionColors?.[old.colorKey],
        collapsed: this._collapsedTaskGroups?.has(old.groupKey) };
    });
    const applyState = undo => {
      for (const item of changed) {
        const from = undo ? item.next : item.old;
        if (!from) continue;
        delete settings.taskSectionColors?.[from.colorKey];
        this._collapsedTaskGroups?.delete(from.groupKey);
      }
      for (const item of changed) {
        const to = undo ? item.old : item.next;
        if (!to) continue;
        if (item.color) settings.taskSectionColors[to.colorKey] = item.color;
        if (item.collapsed) this._collapsedTaskGroups?.add(to.groupKey);
      }
    };
    applyState(false);
    if (order) settings.taskSectionOrder[listName] = order.filter(n => n.toLowerCase() !== name.toLowerCase())
      .map(n => renames.get(n) || n);
    const refresh = async () => {
      await this.plugin.saveSettings();
      await this.plugin.dispatchMutation({ paths: [path], originView: this });
    };
    this.showUndoToast("Deleted section · " + name, async () => {
      let restored = false;
      await write(text => {
        if (text !== after) return text;
        restored = true;
        return before;
      });
      if (!restored) return new Notice("The list has changed. Undo skipped to protect newer edits.");
      if (order) settings.taskSectionOrder[listName] = order;
      applyState(true);
      await refresh();
    });
    await refresh();
  }

  async renameNativeListSection(listName, oldName, rawNewName) {
    const cleanOld = String(oldName || "").trim();
    const cleanNew = String(rawNewName || "").replace(/^#+\s*/, "").trim();
    if (!listName || !cleanOld || !cleanNew || cleanOld === cleanNew) return;
    const s = this.plugin.settings;
    const { file, path } = await this.ensureNativeTaskListFile(listName);
    const prevContent = await this.app.vault.read(file);
    const res =
      typeof CORE.renameSectionInNativeMarkdown === "function"
        ? CORE.renameSectionInNativeMarkdown(prevContent, cleanOld, cleanNew)
        : { markdown: prevContent, renamed: false };

    const prevOrder = Array.isArray(s.taskSectionOrder?.[listName]) ? s.taskSectionOrder[listName].slice() : null;
    const prevColors = Object.assign({}, s.taskSectionColors && typeof s.taskSectionColors === "object" ? s.taskSectionColors : {});
    const prevCollapsed = this._collapsedTaskGroups instanceof Set ? new Set(this._collapsedTaskGroups) : null;
    if (res.renamed) {
      this.plugin.recordSelfWrite(path);
      this._dirtyPaths.add(path);
      await this.app.vault.modify(file, res.markdown);
      this.invalidateCache(true, path);
    }

    if (!s.taskSectionOrder || typeof s.taskSectionOrder !== "object") s.taskSectionOrder = {};
    if (Array.isArray(s.taskSectionOrder[listName])) {
      s.taskSectionOrder[listName] = s.taskSectionOrder[listName].map((n) =>
        String(n || "").toLowerCase() === cleanOld.toLowerCase() ? cleanNew : n
      );
    }
    if (!s.taskSectionColors || typeof s.taskSectionColors !== "object") s.taskSectionColors = {};
    const oldKey = typeof CORE.getSectionColorKey === "function" ? CORE.getSectionColorKey(listName, cleanOld) : `${listName}::${cleanOld}`;
    const newKey = typeof CORE.getSectionColorKey === "function" ? CORE.getSectionColorKey(listName, cleanNew) : `${listName}::${cleanNew}`;
    if (s.taskSectionColors[oldKey]) {
      s.taskSectionColors[newKey] = s.taskSectionColors[oldKey];
      delete s.taskSectionColors[oldKey];
    }
    if (this._collapsedTaskGroups instanceof Set) {
      const oldSecKey = `sec:${listName}:${cleanOld}`;
      const newSecKey = `sec:${listName}:${cleanNew}`;
      if (this._collapsedTaskGroups.has(oldSecKey)) {
        this._collapsedTaskGroups.delete(oldSecKey);
        this._collapsedTaskGroups.add(newSecKey);
      }
    }
    await this.plugin.saveSettings();
    this.plugin.playSound?.("click");
    this.showUndoToast(`Renamed section → ${cleanNew}`, async () => {
      if (res.renamed) {
        this.plugin.recordSelfWrite(path);
        this._dirtyPaths.add(path);
        await this.app.vault.modify(file, prevContent);
        this.invalidateCache(true, path);
      }
      if (prevOrder) s.taskSectionOrder[listName] = prevOrder;
      s.taskSectionColors = prevColors;
      if (prevCollapsed) this._collapsedTaskGroups = prevCollapsed;
      await this.plugin.saveSettings();
      await this.plugin.dispatchMutation({ paths: [path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [path], originView: this });
  }

  async reorderNativeListSections(listName, orderedNames = []) {
    if (!listName || !Array.isArray(orderedNames) || orderedNames.length === 0) return;
    if (this._reorderingSections) return;
    this._reorderingSections = true;
    try {
      const cleanOrder = orderedNames.map((n) => String(n || "").trim()).filter(Boolean);
      const s = this.plugin.settings;
      if (!s.taskSectionOrder || typeof s.taskSectionOrder !== "object") s.taskSectionOrder = {};
      if (!s.taskSectionColors || typeof s.taskSectionColors !== "object") s.taskSectionColors = {};

      const prevOrder = Array.isArray(s.taskSectionOrder[listName]) ? s.taskSectionOrder[listName].slice() : null;
      const prevColors = Object.assign({}, s.taskSectionColors);
      const prevCollapsed = this._collapsedTaskGroups instanceof Set ? new Set(this._collapsedTaskGroups) : null;

      const cachedPaths = this._cachedData?.nativeListPaths || {};
      let nativePath =
        cachedPaths[listName] ||
        Object.entries(cachedPaths).find(([k]) => String(k || "").toLowerCase() === String(listName).toLowerCase())?.[1] ||
        "";
      if (!nativePath && typeof this.getNativeTaskListPath === "function") {
        nativePath = this.getNativeTaskListPath(listName) || "";
      }
      if (!nativePath) {
        const baseDir = String(s.nativeTasksPath || "0-planning/Tasks").replace(/^\/+|\/+$/g, "") || "0-planning/Tasks";
        const safeName =
          typeof CORE.sanitizeTaskListFileName === "function" ? CORE.sanitizeTaskListFileName(listName) : String(listName).trim();
        const candidate = `${baseDir}/${safeName}.md`;
        if (this.app.vault.getAbstractFileByPath(candidate)) nativePath = candidate;
      }
      const file = nativePath ? this.app.vault.getAbstractFileByPath(nativePath) : null;
      let prevContent = null;
      let reorderedFile = false;
      let renameMap = {};
      let finalOrder = cleanOrder.slice();

      if (file && typeof CORE.reorderSectionsInNativeMarkdown === "function") {
        prevContent = await this.app.vault.read(file);
        const res = CORE.reorderSectionsInNativeMarkdown(prevContent, cleanOrder, { autoRenumber: true });
        if (res.reordered) {
          reorderedFile = true;
          renameMap = res.renameMap && typeof res.renameMap === "object" ? res.renameMap : {};
          const renameLower = new Map(Object.entries(renameMap).map(([k, v]) => [k.toLowerCase(), v]));
          finalOrder = cleanOrder.map((nm) => renameMap[nm] || renameLower.get(nm.toLowerCase()) || nm);
          this.plugin.recordSelfWrite(file.path);
          this._dirtyPaths.add(file.path);
          await this.app.vault.modify(file, res.content || res.markdown);
          this.invalidateCache(true, file.path);
        }
      }

      const renameEntries = Object.entries(renameMap);
      const didRenumber = renameEntries.length > 0;
      s.taskSectionOrder[listName] = finalOrder;

      if (didRenumber) {
        // Phase 1: snapshot & clear old keys so swapping 1 <-> 2 never collides
        const movedColors = [];
        for (const [oldNm, newNm] of renameEntries) {
          const oldKey =
            typeof CORE.getSectionColorKey === "function"
              ? CORE.getSectionColorKey(listName, oldNm)
              : `${listName}::${oldNm}`;
          const newKey =
            typeof CORE.getSectionColorKey === "function"
              ? CORE.getSectionColorKey(listName, newNm)
              : `${listName}::${newNm}`;
          if (Object.prototype.hasOwnProperty.call(s.taskSectionColors, oldKey)) {
            movedColors.push([newKey, s.taskSectionColors[oldKey]]);
            delete s.taskSectionColors[oldKey];
          }
        }
        // Phase 2: write migrated color keys
        for (const [newKey, col] of movedColors) {
          s.taskSectionColors[newKey] = col;
        }

        // Migrate collapsed section UI state cleanly (2-phase swap-safe)
        if (this._collapsedTaskGroups instanceof Set) {
          const nextCollapsedAdds = [];
          for (const [oldNm, newNm] of renameEntries) {
            const oldSecKey = `sec:${listName}:${oldNm}`;
            const newSecKey = `sec:${listName}:${newNm}`;
            if (this._collapsedTaskGroups.has(oldSecKey)) {
              this._collapsedTaskGroups.delete(oldSecKey);
              nextCollapsedAdds.push(newSecKey);
            }
          }
          for (const nk of nextCollapsedAdds) this._collapsedTaskGroups.add(nk);
        }

        // Migrate transient UI focus/picker keys if targeting a renumbered section
        const migrateKey = (curKey) => {
          if (!curKey) return curKey;
          const curLow = String(curKey).toLowerCase();
          for (const [oldNm, newNm] of renameEntries) {
            const oldKey =
              typeof CORE.getSectionColorKey === "function"
                ? CORE.getSectionColorKey(listName, oldNm)
                : `${listName}::${oldNm}`;
            if (curKey === oldKey || curLow === oldKey.toLowerCase()) {
              return typeof CORE.getSectionColorKey === "function"
                ? CORE.getSectionColorKey(listName, newNm)
                : `${listName}::${newNm}`;
            }
          }
          return curKey;
        };
        this._refocusSectionKey = migrateKey(this._refocusSectionKey);
        this._secColorPickerKey = migrateKey(this._secColorPickerKey);
        this._renamingSectionKey = migrateKey(this._renamingSectionKey);
        this._manageSecColorOpen = migrateKey(this._manageSecColorOpen);
        this._manageSecRenaming = migrateKey(this._manageSecRenaming);
      }

      await this.plugin.saveSettings();
      this.plugin.playSound?.("click");
      this.showUndoToast(
        didRenumber ? "Reordered & renumbered sections" : "Section order updated",
        async () => {
          if (prevOrder) s.taskSectionOrder[listName] = prevOrder;
          else delete s.taskSectionOrder[listName];
          s.taskSectionColors = prevColors;
          if (prevCollapsed) this._collapsedTaskGroups = prevCollapsed;
          await this.plugin.saveSettings();
          if (reorderedFile && file && prevContent !== null) {
            this.plugin.recordSelfWrite(file.path);
            this._dirtyPaths.add(file.path);
            await this.app.vault.modify(file, prevContent);
            this.invalidateCache(true, file.path);
            await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
          } else {
            this.render({ preserveScroll: true });
          }
        }
      );
      if (reorderedFile && file) {
        await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
      } else {
        this.render({ preserveScroll: true });
      }
    } finally {
      this._reorderingSections = false;
    }
  }

  async setNativeSectionColor(listName, sectionName, colorHex = "") {
    if (!listName || !sectionName) return;
    const s = this.plugin.settings;
    if (!s.taskSectionColors || typeof s.taskSectionColors !== "object") s.taskSectionColors = {};
    const key =
      typeof CORE.getSectionColorKey === "function"
        ? CORE.getSectionColorKey(listName, sectionName)
        : `${listName}::${sectionName}`;
    const cleanCol = String(colorHex || "").trim();
    if (cleanCol) s.taskSectionColors[key] = cleanCol;
    else delete s.taskSectionColors[key];
    await this.plugin.saveSettings();
    this.plugin.playSound?.("click");
    this.render({ preserveScroll: true });
  }

  /* --------------------------------------------------------------------------
     SECTION 5 — THINGS 3-STYLE POINTER DRAG-TO-INSERT ENGINE
     -------------------------------------------------------------------------- */
  _sectionManagerSlot(row, ctx) {
    const section = row.dataset.msSection;
    return {
      section, listName: row.dataset.msList, label: section,
      due: ctx.taskListFilter === "today" ? ctx.todayStr : ctx.taskListFilter === "upcoming" ? ctx.tomorrowStr : "",
      when: ctx.taskListFilter === "someday" ? "someday" : "",
      mountAnchor: row, mountPlacement: "after",
      highlightEl: row, highlightCls: "is-drop-target", inManager: true,
    };
  }

  _resolveDragInsertSlot(clientX, clientY, stageEl, ctx = {}) {
    if (!stageEl || !stageEl.isConnected) return null;
    const panel = stageEl.querySelector("[data-manage-sections-popover]");
    if (panel) {
      const hit = document.elementFromPoint(clientX, clientY);
      if (panel.contains(hit)) {
        const row = hit.closest("[data-ms-section]");
        return row ? this._sectionManagerSlot(row, ctx) : null;
      }
    }
    const stageRect = stageEl.getBoundingClientRect();
    if (
      clientX < stageRect.left - 24 ||
      clientX > stageRect.right + 24 ||
      clientY < stageRect.top - 16 ||
      clientY > stageRect.bottom + 24
    ) {
      return null;
    }

    const parseLine = (raw) => {
      if (raw === undefined || raw === null || raw === "") return null;
      const n = Number(raw);
      return Number.isInteger(n) && n >= 0 ? n : null;
    };

    const defaultList = String(ctx.activeListName || "").trim();
    const defaultProjPath = String(ctx.activeVaultProj?.path || "").trim();
    const defaultDue =
      ctx.taskListFilter === "today"
        ? ctx.todayStr || ""
        : ctx.taskListFilter === "upcoming"
        ? ctx.tomorrowStr || ""
        : "";
    const defaultWhen = ctx.taskListFilter === "someday" ? "someday" : "";
    const defaultFilePath =
      defaultProjPath || (defaultList ? ctx.nativeListPaths?.[defaultList] || "" : "");

    const stack =
      typeof document.elementsFromPoint === "function"
        ? document.elementsFromPoint(clientX, clientY).filter((el) => stageEl.contains(el))
        : [];

    // 1. Kanban Board columns & cards
    let colEl = stack.find((el) => el.matches?.(".at-board-col:not(.at-board-add-col)")) || null;
    if (!colEl && stageEl.querySelector(".at-task-board")) {
      const cols = Array.from(stageEl.querySelectorAll(".at-board-col:not(.at-board-add-col)"));
      let bestDist = Infinity;
      for (const c of cols) {
        const r = c.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (clientY < r.top - 14 || clientY > r.bottom + 14) continue;
        const dx = clientX < r.left ? r.left - clientX : clientX > r.right ? clientX - r.right : 0;
        if (dx <= 18 && dx < bestDist) {
          bestDist = dx;
          colEl = c;
        }
      }
    }

    if (colEl) {
      const ds = colEl.dataset || {};
      const colList = ds.dropList || defaultList;
      const colProj = ds.dropProjPath || "";
      const colSec = ds.dropSection || "";
      const colDue = ds.dropDue || "";
      const colFile = ds.dropFilePath || "";
      const colLbl = ds.dropLabel || colSec || colList || "";
      const cHead = colEl.querySelector(":scope > .at-board-col-head");
      const cBody = colEl.querySelector(":scope > .at-board-col-cards");
      const cards = cBody ? Array.from(cBody.querySelectorAll(":scope > .at-board-card")) : [];
      const headRect = cHead?.getBoundingClientRect();
      const bodyRect = (cBody || colEl).getBoundingClientRect();

      if (headRect && clientY <= headRect.bottom + 4) {
        const firstCard = cards[0] || null;
        const firstLine = parseLine(firstCard?.dataset?.taskLine);
        return {
          filePath: firstCard?.dataset?.taskPath || colFile,
          projPath: colProj,
          listName: colList,
          section: colSec,
          due: colDue,
          slot: "",
          when: "",
          pinned: false,
          beforeLine: firstLine,
          afterLine: null,
          position: firstLine === null ? "top" : "",
          label: colLbl,
          isBoard: true,
          mountAnchor: cBody || colEl,
          mountPlacement: "prepend",
          detailsEl: null,
          detailsKey: "",
          railY: headRect.bottom + 2,
          railLeft: bodyRect.left + 4,
          railWidth: Math.max(90, bodyRect.width - 8),
          highlightEl: colEl,
          highlightCls: "is-drag-insert-col",
        };
      }

      if (cards.length > 0) {
        let targetCard = stack.find((el) => el.matches?.(".at-board-card") && colEl.contains(el)) || null;
        if (!targetCard) {
          let bestD = Infinity;
          for (const card of cards) {
            const r = card.getBoundingClientRect();
            const d = Math.abs(clientY - (r.top + r.height / 2));
            if (d < bestD) {
              bestD = d;
              targetCard = card;
            }
          }
        }
        const r = targetCard.getBoundingClientRect();
        const isBefore = clientY < r.top + r.height / 2;
        const tLine = parseLine(targetCard.dataset.taskLine);
        return {
          filePath: targetCard.dataset.taskPath || colFile,
          projPath: colProj,
          listName: targetCard.dataset.taskList || colList,
          section: targetCard.dataset.taskSection !== undefined ? targetCard.dataset.taskSection : colSec,
          due: colDue,
          slot: "",
          when: "",
          pinned: false,
          beforeLine: isBefore ? tLine : null,
          afterLine: isBefore ? null : tLine,
          position: "",
          label: colLbl,
          isBoard: true,
          mountAnchor: targetCard,
          mountPlacement: isBefore ? "before" : "after",
          detailsEl: null,
          detailsKey: "",
          railY: isBefore ? r.top - 2 : r.bottom + 2,
          railLeft: r.left + 2,
          railWidth: Math.max(90, r.width - 4),
          highlightEl: colEl,
          highlightCls: "is-drag-insert-col",
        };
      }

      return {
        filePath: colFile,
        projPath: colProj,
        listName: colList,
        section: colSec,
        due: colDue,
        slot: "",
        when: "",
        pinned: false,
        beforeLine: null,
        afterLine: null,
        position: "",
        label: colLbl,
        isBoard: true,
        mountAnchor: cBody || colEl,
        mountPlacement: "append",
        detailsEl: null,
        detailsKey: "",
        railY: bodyRect.top + Math.min(18, Math.max(8, bodyRect.height / 2)),
        railLeft: bodyRect.left + 4,
        railWidth: Math.max(90, bodyRect.width - 8),
        highlightEl: colEl,
        highlightCls: "is-drag-insert-col",
      };
    }

    // 2. List View — individual rows, sections, empty section bodies, flat lists
    const buildRowSlot = (row, isBefore) => {
      const r = row.getBoundingClientRect();
      const enclosingDet = row.closest?.("details.at-task-group:not(.at-completed-inline-group)") || null;
      const inPinned = Boolean(row.closest?.("ul.at-pinned-list"));
      const dds = enclosingDet?.dataset || {};
      const rds = row.dataset || {};
      const tLine = parseLine(rds.taskLine);
      const listName = rds.taskList || dds.dropList || defaultList;
      const projPath = dds.dropProjPath || defaultProjPath;
      const section = rds.taskSection !== undefined ? rds.taskSection : dds.dropSection || "";
      const due = dds.dropDue || defaultDue;
      const slotAttr = dds.dropSlot || rds.taskSlot || "";
      const whenAttr = dds.dropWhen || defaultWhen;
      const filePath = rds.taskPath || dds.dropFilePath || defaultFilePath;
      const label = dds.dropLabel || section || listName || (inPinned ? "Pinned" : "");
      return {
        filePath,
        projPath,
        listName,
        section,
        due,
        slot: slotAttr,
        when: whenAttr,
        pinned: inPinned,
        beforeLine: isBefore ? tLine : null,
        afterLine: isBefore ? null : tLine,
        position: "",
        label,
        isBoard: false,
        mountAnchor: row,
        mountPlacement: isBefore ? "before" : "after",
        detailsEl: enclosingDet,
        detailsKey: dds.dropGroupKey || "",
        railY: isBefore ? r.top : r.bottom,
        railLeft: r.left + 4,
        railWidth: Math.max(100, r.width - 8),
        highlightEl: enclosingDet,
        highlightCls: enclosingDet ? "is-drag-insert-group" : "",
      };
    };

    let row = stack.find((el) => el.matches?.("li.at-task-card-row") && !el.closest?.(".at-completed-inline-group")) || null;
    let det = stack.find((el) => el.matches?.("details.at-task-group:not(.at-completed-inline-group)")) || null;

    if (!row && !det) {
      const allRows = Array.from(stageEl.querySelectorAll("li.at-task-card-row")).filter(
        (el) => !el.closest?.(".at-completed-inline-group")
      );
      let bestD = 32;
      for (const cand of allRows) {
        const r = cand.getBoundingClientRect();
        if (r.height <= 0) continue;
        const dy = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
        if (dy < bestD) {
          bestD = dy;
          row = cand;
        }
      }
      if (!row) {
        const allDets = Array.from(stageEl.querySelectorAll("details.at-task-group:not(.at-completed-inline-group)"));
        let bestGD = 28;
        for (const cand of allDets) {
          const r = cand.getBoundingClientRect();
          if (r.height <= 0) continue;
          const dy = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
          if (dy < bestGD) {
            bestGD = dy;
            det = cand;
          }
        }
      }
    }

    if (row) {
      const r = row.getBoundingClientRect();
      return buildRowSlot(row, clientY < r.top + r.height / 2);
    }

    if (det) {
      const dds = det.dataset || {};
      const grpUl = det.querySelector(":scope > ul.at-focus-list");
      const rows = grpUl ? Array.from(grpUl.querySelectorAll(":scope > li.at-task-card-row")) : [];
      const sum = det.querySelector(":scope > summary");
      const sumRect = sum?.getBoundingClientRect();
      const detRect = det.getBoundingClientRect();
      const listName = dds.dropList || defaultList;
      const projPath = dds.dropProjPath || defaultProjPath;
      const section = dds.dropSection || "";
      const due = dds.dropDue || defaultDue;
      const slotAttr = dds.dropSlot || "";
      const whenAttr = dds.dropWhen || defaultWhen;
      const filePath = dds.dropFilePath || defaultFilePath;
      const label = dds.dropLabel || section || listName || "";

      if (!det.open || (sumRect && clientY <= sumRect.bottom + 6)) {
        const firstRow = rows[0] || null;
        const firstLine = parseLine(firstRow?.dataset?.taskLine);
        return {
          filePath: firstRow?.dataset?.taskPath || filePath,
          projPath,
          listName,
          section,
          due,
          slot: slotAttr,
          when: whenAttr,
          pinned: false,
          beforeLine: firstLine,
          afterLine: null,
          position: firstLine === null ? "top" : "",
          label,
          isBoard: false,
          mountAnchor: grpUl || det,
          mountPlacement: "prepend",
          detailsEl: det,
          detailsKey: dds.dropGroupKey || "",
          railY: sumRect ? sumRect.bottom + 1 : detRect.top + 28,
          railLeft: detRect.left + 6,
          railWidth: Math.max(100, detRect.width - 12),
          highlightEl: det,
          highlightCls: "is-drag-insert-group",
        };
      }

      if (rows.length > 0) {
        let bestRow = rows[rows.length - 1];
        let bestD = Infinity;
        for (const rEl of rows) {
          const rr = rEl.getBoundingClientRect();
          const d = Math.abs(clientY - (rr.top + rr.height / 2));
          if (d < bestD) {
            bestD = d;
            bestRow = rEl;
          }
        }
        const br = bestRow.getBoundingClientRect();
        return buildRowSlot(bestRow, clientY < br.top + br.height / 2);
      }

      // Empty section body
      const emptyHint = grpUl?.querySelector(":scope > .at-section-empty-hint");
      const boxRect = (emptyHint || grpUl || det).getBoundingClientRect();
      return {
        filePath,
        projPath,
        listName,
        section,
        due,
        slot: slotAttr,
        when: whenAttr,
        pinned: false,
        beforeLine: null,
        afterLine: null,
        position: "",
        label,
        isBoard: false,
        mountAnchor: grpUl || det,
        mountPlacement: "append",
        detailsEl: det,
        detailsKey: dds.dropGroupKey || "",
        railY: emptyHint ? boxRect.top + boxRect.height / 2 : boxRect.top + 14,
        railLeft: boxRect.left + 6,
        railWidth: Math.max(100, boxRect.width - 12),
        highlightEl: det,
        highlightCls: "is-drag-insert-group",
      };
    }

    // 3. Empty stage fallback (no tasks yet in active view)
    const emptyCard = stageEl.querySelector(".at-home-empty-card");
    const qaAnchor = stageEl.querySelector(".at-quickadd-wrap");
    const fallbackAnchor = emptyCard || qaAnchor;
    if (fallbackAnchor) {
      const ar = fallbackAnchor.getBoundingClientRect();
      const isEmptyCard = Boolean(emptyCard);
      const lbl = defaultList || ctx.activeVaultProj?.name || (ctx.taskListFilter === "today" ? "Today" : ctx.taskListFilter === "upcoming" ? "Upcoming" : "Inbox");
      return {
        filePath: defaultFilePath,
        projPath: defaultProjPath,
        listName: defaultList,
        section: "",
        due: defaultDue,
        slot: "",
        when: defaultWhen,
        pinned: false,
        beforeLine: null,
        afterLine: null,
        position: "top",
        label: lbl,
        isBoard: false,
        mountAnchor: fallbackAnchor,
        mountPlacement: isEmptyCard ? "before" : "after",
        detailsEl: null,
        detailsKey: "",
        railY: isEmptyCard ? ar.top - 4 : ar.bottom + 6,
        railLeft: ar.left + 4,
        railWidth: Math.max(100, ar.width - 8),
        highlightEl: null,
        highlightCls: "",
      };
    }

    return null;
  }

  _bindDragInsertHandle(handleEl, { stageEl, getCtx, onLift, onSectionDrop } = {}) {
    if (!handleEl || !stageEl) return;
    let suppressNextClick = false;
    let suppressTimer = null;

    handleEl.addEventListener(
      "click",
      (e) => {
        if (suppressNextClick) {
          suppressNextClick = false;
          if (suppressTimer) {
            clearTimeout(suppressTimer);
            suppressTimer = null;
          }
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true
    );

    const onPointerDown = (startEv) => {
      if (startEv.pointerType === "mouse" && startEv.button !== 0) return;
      const startX = startEv.clientX;
      const startY = startEv.clientY;
      let dragging = false;
      let ghostEl = null;
      let ghostTargetEl = null;
      let railEl = null;
      let activeSlot = null;
      let prevHighlightEl = null;
      let prevHighlightCls = "";
      let lastClientX = startX;
      let lastClientY = startY;
      let autoScrollRaf = 0;

      const clearHighlight = () => {
        if (prevHighlightEl && prevHighlightCls) {
          prevHighlightEl.classList.remove(prevHighlightCls);
        }
        prevHighlightEl = null;
        prevHighlightCls = "";
      };

      const updateTargetAt = (cx, cy) => {
        const ctx = typeof getCtx === "function" ? getCtx() : {};
        let slot = this._resolveDragInsertSlot(cx, cy, stageEl, ctx);
        if (onSectionDrop && (slot?.projPath || slot?.inManager)) slot = null;
        activeSlot = slot;
        clearHighlight();
        if (slot) {
          if (slot.highlightEl && slot.highlightCls) {
            slot.highlightEl.classList.add(slot.highlightCls);
            prevHighlightEl = slot.highlightEl;
            prevHighlightCls = slot.highlightCls;
          }
          if (railEl && slot.inManager) railEl.style.display = "none";
          else if (railEl) {
            railEl.style.display = "flex";
            railEl.style.left = `${Math.round(slot.railLeft)}px`;
            railEl.style.top = `${Math.round(slot.railY)}px`;
            railEl.style.width = `${Math.round(slot.railWidth)}px`;
          }
          if (ghostTargetEl) {
            ghostTargetEl.textContent = slot.label ? `→ ${slot.label}` : "Drop to insert";
            ghostTargetEl.style.display = "inline";
          }
          if (ghostEl) ghostEl.classList.add("has-target");
        } else {
          if (railEl) railEl.style.display = "none";
          if (ghostTargetEl) {
            ghostTargetEl.textContent = "";
            ghostTargetEl.style.display = "none";
          }
          if (ghostEl) ghostEl.classList.remove("has-target");
        }
      };

      const stepAutoScroll = () => {
        autoScrollRaf = 0;
        if (!dragging || !stageEl.isConnected) return;
        const list = document.elementFromPoint(lastClientX, lastClientY)?.closest(".at-ms-list");
        if (list) {
          const bounds = list.getBoundingClientRect();
          const delta = lastClientY < bounds.top + 25 ? -6 : lastClientY > bounds.bottom - 25 ? 6 : 0;
          const old = list.scrollTop;
          list.scrollTop += delta;
          if (old !== list.scrollTop) {
            updateTargetAt(lastClientX, lastClientY);
            autoScrollRaf = requestAnimationFrame(stepAutoScroll);
          }
          return;
        }
        const r = stageEl.getBoundingClientRect();
        let scrolled = false;
        const edge = 46;
        if (lastClientY > r.top && lastClientY < r.top + edge && stageEl.scrollTop > 0) {
          stageEl.scrollTop -= Math.ceil(((edge - (lastClientY - r.top)) / edge) * 14);
          scrolled = true;
        } else if (lastClientY < r.bottom && lastClientY > r.bottom - edge) {
          const prev = stageEl.scrollTop;
          stageEl.scrollTop += Math.ceil(((edge - (r.bottom - lastClientY)) / edge) * 14);
          if (stageEl.scrollTop !== prev) scrolled = true;
        }
        const boardEl = stageEl.querySelector(".at-task-board");
        if (boardEl) {
          const br = boardEl.getBoundingClientRect();
          if (lastClientX > br.left && lastClientX < br.left + edge && boardEl.scrollLeft > 0) {
            boardEl.scrollLeft -= 12;
            scrolled = true;
          } else if (lastClientX < br.right && lastClientX > br.right - edge) {
            const prevL = boardEl.scrollLeft;
            boardEl.scrollLeft += 12;
            if (boardEl.scrollLeft !== prevL) scrolled = true;
          }
        }
        if (scrolled) {
          updateTargetAt(lastClientX, lastClientY);
          autoScrollRaf = requestAnimationFrame(stepAutoScroll);
        }
      };

      const teardown = () => {
        if (autoScrollRaf) {
          cancelAnimationFrame(autoScrollRaf);
          autoScrollRaf = 0;
        }
        window.removeEventListener("pointermove", onMove, true);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", onCancel, true);
        window.removeEventListener("keydown", onKey, true);
        clearHighlight();
        if (ghostEl) {
          ghostEl.remove();
          ghostEl = null;
          ghostTargetEl = null;
        }
        if (railEl) {
          railEl.remove();
          railEl = null;
        }
        document.body.classList.remove("at-drag-insert-active");
        stageEl.classList.remove("is-drag-inserting");
        handleEl.classList.remove("is-drag-lifted");
      };

      const onMove = (mv) => {
        lastClientX = mv.clientX;
        lastClientY = mv.clientY;
        const dist = Math.hypot(mv.clientX - startX, mv.clientY - startY);
        if (!dragging) {
          if (dist < 6) return;
          dragging = true;
          suppressNextClick = true;
          if (suppressTimer) clearTimeout(suppressTimer);
          suppressTimer = setTimeout(() => {
            suppressNextClick = false;
            suppressTimer = null;
          }, 300);
          document.body.classList.add("at-drag-insert-active");
          stageEl.classList.add("is-drag-inserting");
          handleEl.classList.add("is-drag-lifted");
          onLift?.();
          this.plugin.playSound?.("click");

          ghostEl = document.createElement("div");
          ghostEl.className = "at-drag-insert-ghost";
          ghostEl.setAttribute("role", "presentation");
          const icoSpan = document.createElement("span");
          icoSpan.className = "at-dig-ico";
          mountAtIcon(icoSpan, "plus", { size: 12.5, accent: true });
          const lblSpan = document.createElement("span");
          lblSpan.className = "at-dig-lbl";
          lblSpan.textContent = onSectionDrop ? "New section" : "New task";
          ghostTargetEl = document.createElement("span");
          ghostTargetEl.className = "at-dig-target";
          ghostTargetEl.style.display = "none";
          ghostEl.append(icoSpan, lblSpan, ghostTargetEl);
          document.body.appendChild(ghostEl);

          railEl = document.createElement("div");
          railEl.className = "at-drag-insert-rail";
          railEl.setAttribute("role", "presentation");
          railEl.style.display = "none";
          const dotEl = document.createElement("span");
          dotEl.className = "at-dir-dot";
          const lineEl = document.createElement("span");
          lineEl.className = "at-dir-line";
          const badgeEl = document.createElement("span");
          badgeEl.className = "at-dir-badge";
          badgeEl.textContent = "Drop to add here";
          railEl.append(dotEl, lineEl, badgeEl);
          document.body.appendChild(railEl);
        }

        mv.preventDefault();
        if (ghostEl) {
          ghostEl.style.transform = `translate3d(${Math.round(mv.clientX + 12)}px, ${Math.round(mv.clientY - 18)}px, 0)`;
        }
        updateTargetAt(mv.clientX, mv.clientY);
        if (!autoScrollRaf) autoScrollRaf = requestAnimationFrame(stepAutoScroll);
      };

      const onUp = (upEv) => {
        const wasDragging = dragging;
        if (wasDragging) {
          updateTargetAt(upEv.clientX, upEv.clientY);
        }
        const finalSlot = wasDragging ? activeSlot : null;
        teardown();
        if (wasDragging) {
          suppressNextClick = true;
          if (suppressTimer) clearTimeout(suppressTimer);
          suppressTimer = setTimeout(() => {
            suppressNextClick = false;
            suppressTimer = null;
          }, 250);
          if (finalSlot && onSectionDrop) {
            onSectionDrop(finalSlot);
          } else if (finalSlot && typeof this.renderDroppedInlineComposer === "function") {
            const ctx = typeof getCtx === "function" ? getCtx() : {};
            this.renderDroppedInlineComposer(finalSlot, ctx);
          }
        }
      };

      const onCancel = () => {
        teardown();
      };

      const onKey = (kev) => {
        if (kev.key === "Escape" && dragging) {
          kev.preventDefault();
          kev.stopPropagation();
          teardown();
        }
      };

      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerup", onUp, true);
      window.addEventListener("pointercancel", onCancel, true);
      window.addEventListener("keydown", onKey, true);
      this._registerCleanup?.(teardown);
    };

    handleEl.addEventListener("pointerdown", onPointerDown);
    this._registerCleanup?.(() => {
      handleEl.removeEventListener("pointerdown", onPointerDown);
      if (suppressTimer) clearTimeout(suppressTimer);
    });
  }
  }
  for (const k of Object.getOwnPropertyNames(_StudioTasksMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioTasksMethods.prototype[k];
  }
})();
