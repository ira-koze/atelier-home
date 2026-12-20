/* ==========================================================================
   THE ATELIER — Wave 11 Flagship 100% Obsidian-Native Memos App
   (12b-view-studio-memos.js — auto-globbed after 12-view-studio-spaces.js)
   usememos/memos x Flomo ergonomics backed purely by Markdown in
   <nativeMemosPath>/YYYY-MM.md with zero external server dependency.
   ========================================================================== */

class AtelierJotsSettingsModal extends Modal {
  constructor(app, plugin, view, data) {
    super(app);
    this.plugin = plugin;
    this.view = view;
    this.data = data || {};
    this.activeSection = "smart"; // "smart" | "autodelete" | "defaults"
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass("atelier-modal", "at-modal-shell", "at-jots-ctrl-modal");
    contentEl.empty();
    this._render();
  }

  _getAutoDeleteConfig() {
    const s = this.plugin.settings || {};
    return {
      days: Math.max(1, Math.min(3650, Number(s.memosAutoDeleteDays) || 30)),
      warnDays: Math.max(0, Math.min(30, Number(s.memosAutoDeleteWarnDays ?? 3) || 0)),
      protectPinned: s.memosAutoDeleteProtectPinned !== false,
      protectMedia: s.memosAutoDeleteProtectMedia !== false,
      protectChecklists: Boolean(s.memosAutoDeleteProtectChecklists),
      protectTags: Array.isArray(s.memosAutoDeleteProtectTags) ? s.memosAutoDeleteProtectTags : ["keep", "evergreen"],
      onlyTags: Array.isArray(s.memosAutoDeleteOnlyTags) ? s.memosAutoDeleteOnlyTags : [],
      includeArchived: s.memosAutoDeleteIncludeArchived !== false,
    };
  }

  _render() {
    const { contentEl } = this;
    contentEl.empty();
    const s = this.plugin.settings || {};
    const allMemos = Array.isArray(this.data?.nativeMemos) ? this.data.nativeMemos : [];
    const todayStr = this.view?._getNowMemoStamp?.().date || new Date().toISOString().slice(0, 10);
    const evalRes =
      typeof CORE.evaluateMemoAutoDelete === "function"
        ? CORE.evaluateMemoAutoDelete(allMemos, this._getAutoDeleteConfig(), todayStr)
        : { expired: [], expiringSoon: [], protected: [], summary: { expiredCount: 0, expiringSoonCount: 0, protectedCount: 0 } };

    // Header
    const head = contentEl.createDiv({ cls: "at-jots-dlg-head" });
    const titleWrap = head.createDiv({ cls: "at-jots-dlg-title-wrap" });
    mountAtIcon(titleWrap, "sliders", { size: 15, accent: true });
    titleWrap.createEl("h3", { cls: "at-jots-dlg-title", text: "Jots Controls" });

    // Tabs
    const tabs = contentEl.createDiv({ cls: "at-jots-dlg-tabs", attr: { role: "tablist" } });
    for (const [id, label, badge] of [
      ["smart", "Smart Rules", ""],
      ["autodelete", "Auto-Delete", evalRes.summary.expiredCount > 0 ? String(evalRes.summary.expiredCount) : ""],
      ["defaults", "Feed & Layout", ""],
    ]) {
      const isAct = this.activeSection === id;
      const tb = tabs.createEl("button", {
        cls: `at-jots-dlg-tab${isAct ? " is-active" : ""}`,
        attr: { type: "button", role: "tab", "aria-selected": isAct ? "true" : "false", "data-jots-dlg-tab": id },
      });
      tb.createSpan({ text: label });
      if (badge) tb.createSpan({ cls: "at-jots-dlg-tab-badge", text: badge });
      tb.addEventListener("click", () => {
        this.activeSection = id;
        this._render();
      });
    }

    const body = contentEl.createDiv({ cls: "at-jots-dlg-body" });

    const saveAndSync = async (rerenderDialog = false) => {
      await this.plugin.saveSettings();
      if (this.view && typeof this.view.render === "function") {
        this.view.render({ preserveScroll: true });
      }
      if (rerenderDialog) this._render();
    };

    const addToggleRow = (parent, label, desc, value, onChange) => {
      const row = parent.createDiv({ cls: "at-jots-dlg-row" });
      const info = row.createDiv({ cls: "at-jots-dlg-row-info" });
      info.createDiv({ cls: "at-jots-dlg-row-lbl", text: label });
      if (desc) info.createDiv({ cls: "at-jots-dlg-row-desc", text: desc });
      const ctrl = row.createEl("input", {
        cls: "at-jots-dlg-switch",
        type: "checkbox",
        attr: { "aria-label": label },
      });
      ctrl.checked = Boolean(value);
      ctrl.addEventListener("change", () => onChange(ctrl.checked));
      return row;
    };

    const addSelectRow = (parent, label, desc, value, options, onChange) => {
      const row = parent.createDiv({ cls: "at-jots-dlg-row" });
      const info = row.createDiv({ cls: "at-jots-dlg-row-info" });
      info.createDiv({ cls: "at-jots-dlg-row-lbl", text: label });
      if (desc) info.createDiv({ cls: "at-jots-dlg-row-desc", text: desc });
      const sel = row.createEl("select", { cls: "at-jots-dlg-select", attr: { "aria-label": label } });
      for (const [val, text] of options) {
        const opt = sel.createEl("option", { value: String(val), text });
        if (String(value) === String(val)) opt.selected = true;
      }
      sel.addEventListener("change", () => onChange(sel.value));
      return row;
    };

    if (this.activeSection === "smart") {
      addToggleRow(
        body,
        "Live visual composer",
        "Render checkboxes, bullets, quotes, and #tags visually as you type",
        s.memosLiveComposer !== false,
        async (v) => {
          s.memosLiveComposer = v;
          await saveAndSync(false);
        }
      );
      addToggleRow(
        body,
        "Smart tag suggestions",
        "Suggest relevant #tags while typing from content & existing tags",
        s.memosSmartTagSuggestions !== false,
        async (v) => {
          s.memosSmartTagSuggestions = v;
          await saveAndSync(false);
        }
      );
      addToggleRow(
        body,
        "Auto-apply top tag on post",
        "Automatically append top suggested #tag when posting untagged jots",
        Boolean(s.memosSmartAutoTagOnPost),
        async (v) => {
          s.memosSmartAutoTagOnPost = v;
          await saveAndSync(false);
        }
      );
      addToggleRow(
        body,
        "Smart intent cues & Actionable view",
        "Detect task/note intent and enable the Actionable filter pill",
        s.memosSmartIntentCues !== false,
        async (v) => {
          s.memosSmartIntentCues = v;
          await saveAndSync(false);
        }
      );
      addToggleRow(
        body,
        "Duplicate & related jot detector",
        "Show a subtle match pill when a draft overlaps with a recent jot",
        s.memosSmartDuplicateCheck !== false,
        async (v) => {
          s.memosSmartDuplicateCheck = v;
          await saveAndSync(false);
        }
      );
      addToggleRow(
        body,
        "Quick-insert composer chips",
        "Show #idea, #todo, #keep, and checklist chips in the composer",
        s.memosShowComposerChips !== false,
        async (v) => {
          s.memosShowComposerChips = v;
          await saveAndSync(false);
        }
      );
      addSelectRow(
        body,
        "Checklist & task jot on post",
        "When posting a jot with a checklist or task intent, always ask or always promote to Tasks",
        String(s.memosTaskPromoteMode || "ask"),
        [
          ["ask", "Always ask"],
          ["auto", "Always promote (5s grace)"],
          ["manual", "Manual (only when clicked)"],
        ],
        async (v) => {
          s.memosTaskPromoteMode = v;
          await saveAndSync(false);
        }
      );
    } else if (this.activeSection === "autodelete") {
      addToggleRow(
        body,
        "Enable auto-delete system",
        "Automatically clean up jots older than your retention window",
        Boolean(s.memosAutoDeleteEnabled),
        async (v) => {
          s.memosAutoDeleteEnabled = v;
          await saveAndSync(true);
        }
      );

      // Retention Days + Presets
      const daysRow = body.createDiv({ cls: "at-jots-dlg-row is-stacked" });
      const daysHead = daysRow.createDiv({ cls: "at-jots-dlg-row-head" });
      const daysInfo = daysHead.createDiv({ cls: "at-jots-dlg-row-info" });
      daysInfo.createDiv({ cls: "at-jots-dlg-row-lbl", text: "Retention period (days)" });
      daysInfo.createDiv({ cls: "at-jots-dlg-row-desc", text: "Jots older than this many days become eligible" });
      const daysInp = daysHead.createEl("input", {
        cls: "at-jots-dlg-num",
        type: "number",
        attr: { min: "1", max: "3650", "aria-label": "Retention days" },
      });
      daysInp.value = String(Math.max(1, Number(s.memosAutoDeleteDays) || 30));
      daysInp.addEventListener("change", async () => {
        const val = Math.max(1, Math.min(3650, Math.round(Number(daysInp.value) || 30)));
        daysInp.value = String(val);
        s.memosAutoDeleteDays = val;
        await saveAndSync(true);
      });

      const presets = daysRow.createDiv({ cls: "at-jots-dlg-presets" });
      for (const pDays of [7, 14, 30, 60, 90, 180]) {
        const isAct = Number(s.memosAutoDeleteDays || 30) === pDays;
        const pb = presets.createEl("button", {
          cls: `at-jots-dlg-preset${isAct ? " is-active" : ""}`,
          text: `${pDays}d`,
          attr: { type: "button" },
        });
        pb.addEventListener("click", async () => {
          s.memosAutoDeleteDays = pDays;
          await saveAndSync(true);
        });
      }

      addSelectRow(
        body,
        "Expiration action",
        "What happens when a jot exceeds the retention period",
        s.memosAutoDeleteMode || "delete",
        [
          ["delete", "Delete permanently (with Undo)"],
          ["archive-file", "Move to 4-archives/Memos"],
          ["archive", "Mark as Archived in-place"],
        ],
        async (v) => {
          s.memosAutoDeleteMode = v;
          await saveAndSync(true);
        }
      );

      addSelectRow(
        body,
        "Auto-clean schedule",
        "Run automatically once per day or only when triggered manually",
        s.memosAutoDeleteSchedule || "daily",
        [
          ["daily", "Automatic (daily on open)"],
          ["manual", "Manual only"],
        ],
        async (v) => {
          s.memosAutoDeleteSchedule = v;
          await saveAndSync(false);
        }
      );

      addToggleRow(body, "Protect pinned jots", "Pinned jots are never auto-deleted", s.memosAutoDeleteProtectPinned !== false, async (v) => {
        s.memosAutoDeleteProtectPinned = v;
        await saveAndSync(true);
      });
      addToggleRow(body, "Protect jots with media", "Keep jots that contain images, video, or audio", s.memosAutoDeleteProtectMedia !== false, async (v) => {
        s.memosAutoDeleteProtectMedia = v;
        await saveAndSync(true);
      });
      addToggleRow(body, "Protect open checklists", "Keep jots with unchecked - [ ] items", Boolean(s.memosAutoDeleteProtectChecklists), async (v) => {
        s.memosAutoDeleteProtectChecklists = v;
        await saveAndSync(true);
      });
      addToggleRow(body, "Include archived jots", "Also apply retention rules to archived jots", s.memosAutoDeleteIncludeArchived !== false, async (v) => {
        s.memosAutoDeleteIncludeArchived = v;
        await saveAndSync(true);
      });

      const addTagListRow = (label, desc, arrVal, onSave) => {
        const row = body.createDiv({ cls: "at-jots-dlg-row is-stacked" });
        const info = row.createDiv({ cls: "at-jots-dlg-row-info" });
        info.createDiv({ cls: "at-jots-dlg-row-lbl", text: label });
        if (desc) info.createDiv({ cls: "at-jots-dlg-row-desc", text: desc });
        const inp = row.createEl("input", {
          cls: "at-jots-dlg-text",
          type: "text",
          placeholder: "tag1, tag2...",
          attr: { "aria-label": label },
        });
        inp.value = (Array.isArray(arrVal) ? arrVal : []).join(", ");
        inp.addEventListener("change", async () => {
          const next = inp.value
            .split(/[,\s]+/)
            .map((t) => t.trim().replace(/^#+/, "").toLowerCase())
            .filter(Boolean);
          await onSave(Array.from(new Set(next)));
        });
      };

      addTagListRow(
        "Protected #tags",
        "Comma-separated tags that never expire",
        s.memosAutoDeleteProtectTags ?? ["keep", "evergreen"],
        async (next) => {
          s.memosAutoDeleteProtectTags = next;
          await saveAndSync(true);
        }
      );
      addTagListRow(
        "Only target #tags (optional)",
        "Leave empty to target all non-protected jots",
        s.memosAutoDeleteOnlyTags ?? [],
        async (next) => {
          s.memosAutoDeleteOnlyTags = next;
          await saveAndSync(true);
        }
      );

      // Warning badge window
      const warnRow = body.createDiv({ cls: "at-jots-dlg-row" });
      const warnInfo = warnRow.createDiv({ cls: "at-jots-dlg-row-info" });
      warnInfo.createDiv({ cls: "at-jots-dlg-row-lbl", text: "Warning badge window (days)" });
      warnInfo.createDiv({ cls: "at-jots-dlg-row-desc", text: "Show countdown badge N days before expiry (0 = off)" });
      const warnInp = warnRow.createEl("input", {
        cls: "at-jots-dlg-num",
        type: "number",
        attr: { min: "0", max: "30", "aria-label": "Warning window days" },
      });
      warnInp.value = String(Math.max(0, Math.min(30, Number(s.memosAutoDeleteWarnDays ?? 3) || 0)));
      warnInp.addEventListener("change", async () => {
        const val = Math.max(0, Math.min(30, Math.round(Number(warnInp.value) || 0)));
        warnInp.value = String(val);
        s.memosAutoDeleteWarnDays = val;
        await saveAndSync(true);
      });

      // Live status & Run Now
      const previewBox = body.createDiv({ cls: "at-jots-dlg-preview" });
      previewBox.createSpan({
        cls: "at-jots-dlg-preview-stats",
        text: `${evalRes.summary.expiredCount} expired · ${evalRes.summary.expiringSoonCount} expiring soon · ${evalRes.summary.protectedCount} protected`,
      });
      const previewActs = previewBox.createDiv({ cls: "at-jots-dlg-preview-acts" });
      if (evalRes.summary.expiredCount > 0 || evalRes.summary.expiringSoonCount > 0) {
        const revBtn = previewActs.createEl("button", {
          cls: "at-mini-btn ghost",
          text: "Review in Feed",
          attr: { type: "button" },
        });
        revBtn.addEventListener("click", () => {
          if (this.view) {
            this.view.memoFilter = "expiring";
            this.view.render({ preserveScroll: false });
          }
          this.close();
        });
      }
      const runBtn = previewActs.createEl("button", {
        cls: `at-action-btn${evalRes.summary.expiredCount > 0 ? " accent" : ""}`,
        text: evalRes.summary.expiredCount > 0 ? `Clean ${evalRes.summary.expiredCount} Now` : "Clean Now",
        attr: { type: "button" },
      });
      runBtn.disabled = evalRes.summary.expiredCount === 0;
      runBtn.addEventListener("click", async () => {
        runBtn.disabled = true;
        if (this.view && typeof this.view.runJotsAutoDeleteSweep === "function") {
          const res = await this.view.runJotsAutoDeleteSweep({ manual: true, force: true });
          if (res && res.count > 0) {
            this.data = this.plugin.lastData || this.data;
            this._render();
          }
        }
      });
    } else if (this.activeSection === "defaults") {
      addSelectRow(
        body,
        "Default filter view",
        "Initial view when opening Jots",
        s.memosDefaultView || "all",
        [
          ["all", "All"],
          ["pinned", "Pinned"],
          ["actionable", "Actionable"],
          ["tasks", "Checklists"],
          ["media", "Media"],
        ],
        async (v) => {
          s.memosDefaultView = v;
          if (this.view) this.view.memoFilter = v;
          await saveAndSync(false);
        }
      );
      addSelectRow(
        body,
        "Default sort order",
        "How jots are ordered in the stream",
        s.memosDefaultSort || "newest",
        [
          ["newest", "Newest first"],
          ["oldest", "Oldest first"],
          ["smart", "Smart priority"],
        ],
        async (v) => {
          s.memosDefaultSort = v;
          if (this.view) this.view.memoSort = v;
          await saveAndSync(false);
        }
      );
      addSelectRow(
        body,
        "Default layout style",
        "Stream feed, multi-column cards, or editorial journal",
        ["stream", "cards", "journal"].includes(s.memosLayout) ? s.memosLayout : "stream",
        [
          ["stream", "Stream"],
          ["cards", "Cards"],
          ["journal", "Journal"],
        ],
        async (v) => {
          s.memosLayout = v;
          await saveAndSync(false);
        }
      );
      addSelectRow(
        body,
        "Default card density",
        "Editorial cozy spacing or compact stream",
        s.memosDefaultDensity || "cozy",
        [
          ["cozy", "Cozy"],
          ["compact", "Compact"],
        ],
        async (v) => {
          s.memosDefaultDensity = v;
          if (this.view) this.view.memoDensity = v;
          await saveAndSync(false);
        }
      );
      addSelectRow(
        body,
        "Jots per page",
        "Number of jots shown before Load more",
        String(s.memosPageSize || 40),
        [
          ["20", "20 jots"],
          ["40", "40 jots"],
          ["60", "60 jots"],
          ["100", "100 jots"],
        ],
        async (v) => {
          s.memosPageSize = Number(v) || 40;
          if (this.view) this.view._memoLimit = s.memosPageSize;
          await saveAndSync(false);
        }
      );
      addToggleRow(
        body,
        "Show Flashback card",
        "Surface a past jot in the right rail",
        s.memosShowFlashback !== false,
        async (v) => {
          s.memosShowFlashback = v;
          await saveAndSync(false);
        }
      );
    }

    const foot = contentEl.createDiv({ cls: "at-jots-dlg-foot" });
    const doneBtn = foot.createEl("button", { cls: "at-action-btn accent", text: "Done", attr: { type: "button" } });
    doneBtn.addEventListener("click", () => this.close());
  }

  onClose() {
    this.contentEl.empty();
  }
}

(function registerStudioMemosMethods() {
  class _StudioMemosMethods {
    _getNativeMemosDir() {
      return (
        String(this.plugin?.settings?.nativeMemosPath || "0-planning/Memos")
          .trim()
          .replace(/^\/+|\/+$/g, "") || "0-planning/Memos"
      );
    }

    _getNativeMemoMonthPath(dateOrTs = "") {
      const dir = this._getNativeMemosDir();
      const m = String(dateOrTs || "").match(/^(\d{4}-\d{2})/);
      const monthKey = m
        ? m[1]
        : typeof window !== "undefined" && typeof window.moment === "function"
        ? window.moment().format("YYYY-MM")
        : new Date().toISOString().slice(0, 7);
      return `${dir}/${monthKey}.md`;
    }

    _getNowMemoStamp() {
      if (typeof window !== "undefined" && typeof window.moment === "function") {
        const now = window.moment();
        return {
          date: now.format("YYYY-MM-DD"),
          time: now.format("HH:mm"),
          timestamp: now.format("YYYY-MM-DD HH:mm"),
        };
      }
      const d = new Date();
      const p2 = (n) => String(n).padStart(2, "0");
      const date = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      const time = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
      return { date, time, timestamp: `${date} ${time}` };
    }

    _resolveMemoPrimaryAction(memo, agendaEnabled = true) {
      const raw = String(memo?.body || "").replace(/\r\n/g, "\n").trim();
      const nonEmptyLines = raw
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const firstLine = nonEmptyLines[0] || "";
      const cleanFirst = firstLine
        .replace(/^[-*•]\s*(?:\[[ xX]\]\s*)?/, "")
        .replace(/^#+\s+/, "")
        .replace(/^(?:#[^\s#.,;:!?()[\]{}"'`]+\s+)+/, "")
        .trim();
      const cleanBody = raw
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/`[^`]*`/g, " ")
        .replace(/https?:\/\/\S+/gi, " ")
        .replace(/!\[\[[^\]]+\]\]/g, " ");

      if (agendaEnabled) {
        const hasCheckbox =
          Number(memo?.checklistTotal || 0) > 0 || /(?:^|\n)\s*[-*]\s*\[[ xX]\]\s+/.test(raw);
        const hasDeadline =
          /\b(?:due|deadline|by\s+(?:today|tomorrow|tonight|eod|end\s+of|next\s+week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}(?::\d{2})?\s*(?:am|pm)?|\d{4}-\d{2}-\d{2}))\b/i.test(
            cleanBody
          );
        const startsWithVerb =
          /^(?:fix|call|buy|send|todo|make|need\s+to|should|remember|email|text|reply|check|book|schedule|ship|finish|clean|update|review|pay|order|pick\s+up|cancel|renew|submit|write|ask|tell|find|grab|bring|move|set\s+up|follow\s+up|draft|prepare|plan|organize|return|drop\s+off|look\s+into|sort\s+out)\b/i.test(
            cleanFirst
          );
        const hasActionKeyword =
          /\b(?:fix|call|buy|send|todo|make|need\s+to|should|remember)\b/i.test(cleanBody);
        const smartActionable =
          typeof CORE !== "undefined" && typeof CORE.analyzeSmartJot === "function"
            ? Boolean(CORE.analyzeSmartJot(raw).isActionable)
            : false;

        if (hasCheckbox || hasDeadline || startsWithVerb || hasActionKeyword || smartActionable) {
          return {
            kind: "task",
            label: "→ Task",
            icon: "task",
            actionName: "to-task",
            title: "Convert to Task (5s grace)",
          };
        }
      }

      const hasHeading = /(?:^|\n)\s*#{1,6}\s+\S/.test(raw);
      const isLongOrMultiLine = raw.length > 140 || hasHeading || nonEmptyLines.length >= 2;
      if (isLongOrMultiLine) {
        return {
          kind: "note",
          label: "→ Note",
          icon: "script",
          actionName: "to-note",
          title: "Convert to vault note",
        };
      }

      return {
        kind: "edit",
        label: "Edit",
        icon: "edit",
        actionName: "edit",
        title: "Edit jot",
      };
    }

    _closeMemoCardMenu() {
      if (typeof this._memoMenuCleanup === "function") {
        try {
          this._memoMenuCleanup();
        } catch (_) {}
        this._memoMenuCleanup = null;
      }
      if (typeof document !== "undefined") {
        document.querySelectorAll(".at-memo-more-menu").forEach((el) => el.remove());
        document.querySelectorAll(".at-memo-card.is-menu-open").forEach((el) => el.classList.remove("is-menu-open"));
        document
          .querySelectorAll('.at-memo-act-btn.is-more[aria-expanded="true"]')
          .forEach((el) => el.setAttribute("aria-expanded", "false"));
      }
      this._openMemoMenuId = "";
    }

    _openMemoCardMenu(anchorBtn, card, memo, opts = {}) {
      if (typeof document === "undefined" || !anchorBtn || !memo) return;
      const wasSame = this._openMemoMenuId === memo.id;
      this._closeMemoCardMenu();
      if (wasSame) return;

      const agendaEnabled = opts.agendaEnabled !== false;
      const isEditing = Boolean(opts.isEditing);
      const primaryKind = String(opts.primaryKind || "");

      this._openMemoMenuId = memo.id;
      card?.classList?.add("is-menu-open");
      anchorBtn.setAttribute("aria-expanded", "true");

      const menu = document.body.createDiv({
        cls: "at-memo-more-menu",
        attr: {
          role: "menu",
          "aria-label": "Jot actions",
          "data-memo-id": memo.id,
        },
      });
      if (typeof this.plugin?.applyAtelierAppearance === "function") {
        this.plugin.applyAtelierAppearance(menu);
      } else {
        const preset = ACCENT_PRESETS[this.plugin?.settings?.accentPreset] || ACCENT_PRESETS.copper;
        menu.style.setProperty("--at-accent", preset.accent);
        menu.style.setProperty("--at-accent-soft", preset.soft);
      }

      const closeMenu = (refocusTrigger = false) => {
        this._closeMemoCardMenu();
        if (refocusTrigger && anchorBtn.isConnected) anchorBtn.focus();
      };

      const addItem = (label, iconName, actionId, onSelect, itemOpts = {}) => {
        const btn = menu.createEl("button", {
          cls: `at-memo-more-item${itemOpts.danger ? " is-danger" : ""}${itemOpts.accent ? " is-accent" : ""}`,
          attr: {
            type: "button",
            role: "menuitem",
            "data-memo-action": actionId,
          },
        });
        const ico = btn.createSpan({ cls: "at-memo-more-ico", attr: { "aria-hidden": "true" } });
        mountAtIcon(ico, iconName, { size: 13, accent: Boolean(itemOpts.accent) });
        btn.createSpan({ cls: "at-memo-more-lbl", text: label });
        if (itemOpts.hint) {
          btn.createSpan({ cls: "at-memo-more-hint", text: itemOpts.hint });
        }
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          closeMenu(false);
          await onSelect();
        });
        return btn;
      };

      const addSep = () => menu.createDiv({ cls: "at-memo-more-sep", attr: { role: "separator" } });

      addItem(
        isEditing ? "Finish editing" : "Edit",
        "edit",
        "edit",
        () => {
          this._editingMemoId = isEditing ? "" : memo.id;
          this.render({ preserveScroll: true });
        },
        { accent: isEditing || primaryKind === "edit" }
      );

      addItem("Copy", "copy", "copy", async () => {
        try {
          await navigator.clipboard.writeText(memo.body || "");
          new Notice("Jot copied");
        } catch (_) {}
      });

      addSep();

      if (agendaEnabled) {
        addItem(
          "Convert to Task",
          "task",
          "to-task",
          () => this.promoteMemoToNativeTask(memo),
          { accent: primaryKind === "task", hint: primaryKind === "task" ? "Smart" : "" }
        );
      }

      addItem(
        "Convert to Note",
        "script",
        "to-note",
        () => this.promoteMemoToVaultNote(memo),
        { accent: primaryKind === "note", hint: primaryKind === "note" ? "Smart" : "" }
      );

      addSep();

      addItem(
        memo.pinned ? "Unpin" : "Pin",
        "pin",
        "pin",
        () =>
          this.updateNativeMemo(
            memo,
            { pinned: !memo.pinned },
            { sound: "click", notice: memo.pinned ? "Unpinned" : "Pinned to top" }
          ),
        { accent: Boolean(memo.pinned) }
      );

      addItem(
        memo.archived ? "Restore" : "Archive",
        memo.archived ? "restore" : "archive",
        "archive",
        () =>
          this.updateNativeMemo(
            memo,
            { archived: !memo.archived },
            {
              sound: "click",
              undoLabel: memo.archived ? "Jot restored" : "Jot archived",
            }
          )
      );

      addItem("Delete", "trash", "delete", () => this.deleteNativeMemo(memo), { danger: true });

      // Position anchored cleanly to the ⋯ trigger with viewport clamping & flip
      const rect = anchorBtn.getBoundingClientRect();
      const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
      const vh = typeof window !== "undefined" ? window.innerHeight : 800;
      const menuRect = menu.getBoundingClientRect();
      const mW = Math.max(188, Math.ceil(menuRect.width || 196));
      const mH = Math.max(180, Math.ceil(menuRect.height || 260));
      let left = rect.right - mW;
      let top = rect.bottom + 6;
      if (top + mH > vh - 10) {
        top = Math.max(10, rect.top - mH - 6);
      }
      left = Math.max(10, Math.min(left, vw - mW - 10));
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;

      const onPointerDown = (ev) => {
        const target = ev.target;
        if (target && (menu.contains(target) || anchorBtn.contains(target))) return;
        closeMenu(false);
      };
      const onKeyDown = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeMenu(true);
          return;
        }
        const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
        if (items.length === 0) return;
        const idx = items.indexOf(document.activeElement);
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          items[(idx + 1 + items.length) % items.length]?.focus();
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          items[(idx - 1 + items.length) % items.length]?.focus();
        } else if (ev.key === "Home") {
          ev.preventDefault();
          items[0]?.focus();
        } else if (ev.key === "End") {
          ev.preventDefault();
          items[items.length - 1]?.focus();
        }
      };
      const onScroll = () => closeMenu(false);

      document.addEventListener("pointerdown", onPointerDown, true);
      document.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("resize", onScroll, { passive: true });
      const scrollHost = card?.closest?.(".atelier-studio-root") || null;
      if (scrollHost) scrollHost.addEventListener("scroll", onScroll, { passive: true });

      const cleanup = () => {
        document.removeEventListener("pointerdown", onPointerDown, true);
        document.removeEventListener("keydown", onKeyDown, true);
        window.removeEventListener("resize", onScroll);
        if (scrollHost) scrollHost.removeEventListener("scroll", onScroll);
      };
      this._memoMenuCleanup = cleanup;
      this._registerCleanup?.(() => this._closeMemoCardMenu());

      requestAnimationFrame(() => {
        const first = menu.querySelector('[role="menuitem"]');
        if (first && menu.isConnected) first.focus({ preventScroll: true });
      });
    }

    _formatMemoTimestamp(rawTs = "") {
      const clean = String(rawTs || "").trim();
      if (!clean) return "Recent";
      if (typeof this.formatHomelabTimestamp === "function") {
        return this.formatHomelabTimestamp(clean);
      }
      const s = this.plugin?.settings || {};
      const todayStr =
        typeof window !== "undefined" && typeof window.moment === "function"
          ? window.moment().format("YYYY-MM-DD")
          : new Date().toISOString().slice(0, 10);
      if (typeof CORE.formatTimestampDisplay === "function") {
        return CORE.formatTimestampDisplay(clean, s.timeFormat || "12h", {
          dateFormat: s.dateFormat || "MMM D",
          todayStr,
          relative: true,
        });
      }
      return clean;
    }

    _formatMemoJournalRailStamp(memo, todayStr = "") {
      const rawDate = String(memo?.date || "").trim();
      const rawTime = String(memo?.time || "").trim();
      let dateLbl = rawDate || "Recent";
      if (rawDate) {
        if (rawDate === todayStr) {
          dateLbl = "Today";
        } else if (typeof window !== "undefined" && typeof window.moment === "function") {
          const parsed = window.moment(rawDate, "YYYY-MM-DD", true);
          if (parsed.isValid()) {
            const yesterday = todayStr
              ? window.moment(todayStr, "YYYY-MM-DD", true).subtract(1, "day").format("YYYY-MM-DD")
              : "";
            dateLbl = rawDate === yesterday ? "Yesterday" : parsed.format("MMM D");
          }
        }
      }
      let timeLbl = rawTime;
      if (rawTime && this.plugin?.settings?.timeFormat !== "24h") {
        const m = rawTime.match(/^(\d{1,2}):(\d{2})/);
        if (m) {
          const h24 = Number(m[1]);
          const mins = m[2];
          if (Number.isFinite(h24)) {
            const h12 = h24 % 12 || 12;
            const mer = h24 >= 12 ? "PM" : "AM";
            timeLbl = `${h12}:${mins} ${mer}`;
          }
        }
      }
      return { dateLbl, timeLbl };
    }

    _resolveMemoAttachment(rawTarget = "") {
      const clean = String(rawTarget || "").split("|")[0].split("#")[0].trim();
      if (!clean) return null;
      const candidates = [
        clean,
        `3-resources/Media/Memos/${clean}`,
        `3-resources/Media/${clean}`,
        `Media/Memos/${clean}`,
        `Media/${clean}`,
        `assets/images/${clean}`,
      ];
      let file = null;
      for (const c of candidates) {
        const f = this.app.vault.getAbstractFileByPath(c);
        if (f && typeof f.extension === "string") {
          file = f;
          break;
        }
      }
      if (!file && typeof this.app.metadataCache?.getFirstLinkpathDest === "function") {
        const dest = this.app.metadataCache.getFirstLinkpathDest(clean, "");
        if (dest && typeof dest.extension === "string") file = dest;
      }
      if (!file) {
        const lowBase = clean.split("/").pop().toLowerCase();
        const allFiles = typeof this.app.vault.getFiles === "function" ? this.app.vault.getFiles() : [];
        file = allFiles.find((f) => String(f.name || "").toLowerCase() === lowBase) || null;
      }
      if (!file) {
        return {
          rawTarget: clean,
          path: clean,
          name: clean.split("/").pop() || clean,
          ext: clean.includes(".") ? clean.split(".").pop().toLowerCase() : "",
          kind: "",
          src: "",
          file: null,
        };
      }
      const ext = String(file.extension || "").toLowerCase();
      const kind =
        typeof CORE.classifyMediaAssetExtension === "function"
          ? CORE.classifyMediaAssetExtension(ext) || ""
          : typeof CORE.classifyMediaExtension === "function"
          ? CORE.classifyMediaExtension(ext)
          : /^(png|jpe?g|webp|gif|avif|svg|bmp)$/i.test(ext)
          ? "image"
          : /^(mp4|mov|webm|m4v|mkv)$/i.test(ext)
          ? "video"
          : /^(mp3|wav|m4a|ogg|flac|aac)$/i.test(ext)
          ? "audio"
          : ext === "pdf"
          ? "pdf"
          : "";
      const src = typeof this.app.vault.getResourcePath === "function" ? this.app.vault.getResourcePath(file) : "";
      return {
        rawTarget: clean,
        path: file.path,
        name: file.basename || file.name || clean,
        ext,
        kind,
        src,
        size: file.stat?.size || 0,
        folder: file.parent?.name || "Media",
        file,
      };
    }

    async _writeVaultMarkdown(filePath, content, dirToEnsure = "") {
      const cleanPath = String(filePath || "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
      const dir = dirToEnsure || (cleanPath.includes("/") ? cleanPath.slice(0, cleanPath.lastIndexOf("/")) : "");
      if (dir) {
        if (typeof this.plugin?.ensureVaultFolder === "function") {
          await this.plugin.ensureVaultFolder(dir);
        } else {
          await this.app.vault.adapter.mkdir(dir).catch(() => {});
        }
      }
      this.plugin.recordSelfWrite(cleanPath);
      this._dirtyPaths?.add(cleanPath);
      let file = this.app.vault.getAbstractFileByPath(cleanPath);
      if (!file) {
        file = await this.app.vault.create(cleanPath, content);
      } else {
        await this.app.vault.modify(file, content);
      }
      this.invalidateCache(true, cleanPath, false);
      return file;
    }

    openJotsSettingsModal(data = null) {
      const payload = data || this.plugin?.lastData || {};
      new AtelierJotsSettingsModal(this.app, this.plugin, this, payload).open();
    }

    async runJotsAutoDeleteSweep(opts = {}) {
      const s = this.plugin?.settings || {};
      const todayStr = this._getNowMemoStamp().date;
      if (!opts.manual) {
        if (!s.memosAutoDeleteEnabled || s.memosAutoDeleteSchedule === "manual") return { count: 0 };
        if (!opts.force && s.memosLastAutoSweepDate === todayStr) return { count: 0 };
      }
      if (this._jotsAutoSweepInFlight) return { count: 0 };
      this._jotsAutoSweepInFlight = true;
      try {
        const data = this.plugin?.lastData || (await this.collectVaultData?.()) || {};
        const allMemos = Array.isArray(data.nativeMemos) ? data.nativeMemos : [];
        const cfg = {
          days: Math.max(1, Math.min(3650, Number(s.memosAutoDeleteDays) || 30)),
          warnDays: Math.max(0, Math.min(30, Number(s.memosAutoDeleteWarnDays ?? 3) || 0)),
          protectPinned: s.memosAutoDeleteProtectPinned !== false,
          protectMedia: s.memosAutoDeleteProtectMedia !== false,
          protectChecklists: Boolean(s.memosAutoDeleteProtectChecklists),
          protectTags: Array.isArray(s.memosAutoDeleteProtectTags) ? s.memosAutoDeleteProtectTags : ["keep", "evergreen"],
          onlyTags: Array.isArray(s.memosAutoDeleteOnlyTags) ? s.memosAutoDeleteOnlyTags : [],
          includeArchived: s.memosAutoDeleteIncludeArchived !== false,
        };
        const evalRes =
          typeof CORE.evaluateMemoAutoDelete === "function"
            ? CORE.evaluateMemoAutoDelete(allMemos, cfg, todayStr)
            : { expired: [] };

        const expired = Array.isArray(evalRes.expired) ? evalRes.expired : [];
        if (expired.length === 0) {
          s.memosLastAutoSweepDate = todayStr;
          await this.plugin.saveSettings?.();
          if (opts.manual) new Notice("No expired jots to clean.");
          return { count: 0 };
        }

        const mode = String(s.memosAutoDeleteMode || "delete");
        const byFile = new Map();
        for (const item of expired) {
          const m = item.memo;
          const fp = m.filePath || this._getNativeMemoMonthPath(m.date);
          if (!byFile.has(fp)) byFile.set(fp, []);
          byFile.get(fp).push(m);
        }

        const snapshots = [];
        const touchedPaths = [];
        let totalCleaned = 0;

        for (const [fp, memoList] of byFile.entries()) {
          const file = this.app.vault.getAbstractFileByPath(fp);
          if (!file) continue;
          const prevRaw = await this.app.vault.read(file);
          const ids = memoList.map((m) => m.id);
          let nextRaw = prevRaw;
          let countHere = 0;

          if (mode === "archive") {
            const res = CORE.archiveMultipleNativeMemosInMarkdown(prevRaw, ids);
            nextRaw = res.markdown;
            countHere = res.archivedCount;
          } else {
            if (mode === "archive-file") {
              const monthKey = String(memoList[0]?.date || todayStr).slice(0, 7);
              const archPath = `4-archives/Memos/${monthKey}-expired.md`;
              const archFile = this.app.vault.getAbstractFileByPath(archPath);
              const prevArch = archFile ? await this.app.vault.read(archFile) : `---\ncssclasses:\n  - atelier-note\ntype: memos-archive\nmonth: "${monthKey}"\n---\n\n# Archived Jots · ${monthKey}\n\n`;
              const blocksStr = memoList.map((m) => CORE.formatNativeMemoBlock(m)).join("\n\n");
              await this._writeVaultMarkdown(archPath, `${prevArch.replace(/\n*$/, "")}\n\n${blocksStr}\n`, "4-archives/Memos");
              touchedPaths.push(archPath);
            }
            const res = CORE.deleteMultipleNativeMemosInMarkdown(prevRaw, ids);
            nextRaw = res.markdown;
            countHere = res.removedCount;
          }

          if (countHere > 0 && nextRaw !== prevRaw) {
            snapshots.push({ filePath: fp, prevRaw });
            await this._writeVaultMarkdown(fp, nextRaw);
            touchedPaths.push(fp);
            totalCleaned += countHere;
          }
        }

        s.memosLastAutoSweepDate = todayStr;
        await this.plugin.saveSettings?.();

        if (totalCleaned > 0) {
          const verb = mode === "archive" ? "archived" : mode === "archive-file" ? "moved to archive" : "auto-deleted";
          this.showUndoToast?.(`Cleaned ${totalCleaned} expired jot${totalCleaned === 1 ? "" : "s"} (${verb})`, async () => {
            for (const snap of snapshots) {
              const f = this.app.vault.getAbstractFileByPath(snap.filePath);
              if (!f) continue;
              this.plugin.recordSelfWrite(snap.filePath);
              this._dirtyPaths?.add(snap.filePath);
              await this.app.vault.modify(f, snap.prevRaw);
              this.invalidateCache(true, snap.filePath, false);
            }
            await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this, force: true });
          });
          await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this, force: true });
        }
        return { count: totalCleaned };
      } finally {
        this._jotsAutoSweepInFlight = false;
      }
    }

    async createNativeMemo(rawBody, opts = {}) {
      let body = String(rawBody || "").replace(/\r\n/g, "\n").trim();
      if (!body) return null;
      const s = this.plugin?.settings || {};
      if (s.memosSmartAutoTagOnPost && typeof CORE.analyzeSmartJot === "function") {
        const existingTags = typeof CORE.extractMemoTagsSummary === "function"
          ? CORE.extractMemoTagsSummary(this.plugin?.lastData?.nativeMemos || [])
          : [];
        const smart = CORE.analyzeSmartJot(body, existingTags);
        const hasAnyTag = /(?:^|[\s([{"'])#[^\s#.,;:!?()[\]{}"'`]+/.test(body);
        if (!hasAnyTag && smart.suggestedTags.length > 0) {
          body = `${body} #${smart.suggestedTags[0]}`;
        }
      }
      const now = this._getNowMemoStamp();
      const id = typeof CORE.generateNativeMemoId === "function" ? CORE.generateNativeMemoId() : `m_${Date.now().toString(36)}`;
      const memoObj = {
        id,
        timestamp: opts.timestamp || now.timestamp,
        date: opts.date || now.date,
        time: opts.time || now.time,
        body,
        pinned: Boolean(opts.pinned),
        archived: Boolean(opts.archived),
      };
      const filePath = this._getNativeMemoMonthPath(memoObj.date);
      memoObj.filePath = filePath;
      const existingFile = this.app.vault.getAbstractFileByPath(filePath);
      const prevRaw = existingFile ? await this.app.vault.read(existingFile) : null;
      const nextRaw = CORE.upsertNativeMemoInMarkdown(prevRaw || "", memoObj);

      await this._writeVaultMarkdown(filePath, nextRaw);
      this._memoComposerDraft = "";
      this._memoDraftPinned = false;
      this.plugin.playSound?.("create");

      const promoteMode = String(s.memosTaskPromoteMode || "ask");
      const smartCheck =
        typeof CORE.analyzeSmartJot === "function"
          ? CORE.analyzeSmartJot(body)
          : { isActionable: /(?:^|\n)\s*[-*]\s*\[ \]\s+/.test(body) };
      const agendaEnabled = typeof this._atSpaceOn === "function" ? this._atSpaceOn("calendar") : s.showAgendaTab !== false;
      const shouldOfferPromote = agendaEnabled && !opts.skipAutoPromote && !memoObj.archived && Boolean(smartCheck.isActionable);

      if (shouldOfferPromote && promoteMode === "auto") {
        await this.plugin.dispatchMutation({ paths: [filePath], originView: this, force: true });
        await this.promoteMemoToNativeTask(memoObj);
        return { id, filePath, memo: memoObj };
      }

      if (shouldOfferPromote && promoteMode === "ask") {
        if (!(this._pendingPromoAskIds instanceof Set)) {
          this._pendingPromoAskIds = new Set();
        }
        this._pendingPromoAskIds.add(id);
      } else {
        this.showUndoToast("Jot saved", async () => {
          const liveFile = this.app.vault.getAbstractFileByPath(filePath);
          if (!liveFile) return;
          this.plugin.recordSelfWrite(filePath);
          this._dirtyPaths?.add(filePath);
          if (prevRaw === null) {
            const curRaw = await this.app.vault.read(liveFile);
            const del = CORE.deleteNativeMemoInMarkdown(curRaw, id);
            await this.app.vault.modify(liveFile, del.markdown);
          } else {
            await this.app.vault.modify(liveFile, prevRaw);
          }
          this.invalidateCache(true, filePath, false);
          await this.plugin.dispatchMutation({ paths: [filePath], originView: this, force: true });
        });
      }

      await this.plugin.dispatchMutation({ paths: [filePath], originView: this, force: true });
      return { id, filePath, memo: memoObj };
    }

    async updateNativeMemo(memo, patch = {}, opts = {}) {
      if (!memo || !memo.id) return false;
      this._clearPendingMemoPromoTimer?.(memo.id);
      const filePath = memo.filePath || this._getNativeMemoMonthPath(memo.date);
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (!file) {
        new Notice("Could not locate jot file.");
        return false;
      }
      const prevRaw = await this.app.vault.read(file);
      const updatedMemo = Object.assign({}, memo, patch);
      const cleanBody = String(updatedMemo.body || "").trim();
      if (!cleanBody) {
        new Notice("Jot cannot be empty.");
        return false;
      }
      updatedMemo.body = cleanBody;
      const nextRaw = CORE.upsertNativeMemoInMarkdown(prevRaw, updatedMemo);
      if (nextRaw === prevRaw) return false;

      await this._writeVaultMarkdown(filePath, nextRaw);
      if (opts.closeEdit) this._editingMemoId = "";
      if (opts.sound) this.plugin.playSound?.(opts.sound);

      if (opts.undoLabel) {
        this.showUndoToast(opts.undoLabel, async () => {
          const liveFile = this.app.vault.getAbstractFileByPath(filePath);
          if (!liveFile) return;
          this.plugin.recordSelfWrite(filePath);
          this._dirtyPaths?.add(filePath);
          await this.app.vault.modify(liveFile, prevRaw);
          this.invalidateCache(true, filePath, false);
          await this.plugin.dispatchMutation({ paths: [filePath], originView: this, force: true });
        });
      } else if (opts.notice) {
        new Notice(opts.notice);
      }

      await this.plugin.dispatchMutation({ paths: [filePath], originView: this, force: true });
      return true;
    }

    async deleteNativeMemo(memo) {
      if (!memo || !memo.id) return false;
      this._clearPendingMemoPromoTimer?.(memo.id);
      const filePath = memo.filePath || this._getNativeMemoMonthPath(memo.date);
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (!file) return false;
      const prevRaw = await this.app.vault.read(file);
      const { markdown, removed } = CORE.deleteNativeMemoInMarkdown(prevRaw, memo.id);
      if (!removed) return false;

      await this._writeVaultMarkdown(filePath, markdown);
      if (this._editingMemoId === memo.id) this._editingMemoId = "";
      this.plugin.playSound?.("click");

      this.showUndoToast("Jot deleted", async () => {
        const liveFile = this.app.vault.getAbstractFileByPath(filePath);
        if (!liveFile) return;
        this.plugin.recordSelfWrite(filePath);
        this._dirtyPaths?.add(filePath);
        await this.app.vault.modify(liveFile, prevRaw);
        this.invalidateCache(true, filePath, false);
        await this.plugin.dispatchMutation({ paths: [filePath], originView: this, force: true });
      });

      await this.plugin.dispatchMutation({ paths: [filePath], originView: this, force: true });
      return true;
    }

    async toggleNativeMemoCheckbox(memo, checkboxIndex) {
      if (!memo || !memo.id) return false;
      const filePath = memo.filePath || this._getNativeMemoMonthPath(memo.date);
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (!file) return false;
      const prevRaw = await this.app.vault.read(file);
      const nextRaw = CORE.toggleMemoChecklistLine(prevRaw, memo.id, checkboxIndex);
      if (nextRaw === prevRaw) return false;

      await this._writeVaultMarkdown(filePath, nextRaw);
      this.plugin.playSound?.("complete");
      await this.plugin.dispatchMutation({ paths: [filePath], originView: this, force: true });
      return true;
    }

    _getPendingMemoPromosMap() {
      if (!this.plugin._pendingMemoPromos) this.plugin._pendingMemoPromos = new Map();
      return this.plugin._pendingMemoPromos;
    }

    _clearPendingMemoPromoTimer(memoId) {
      const map = this._getPendingMemoPromosMap();
      const entry = map.get(memoId);
      if (!entry) return null;
      if (entry.timer) clearTimeout(entry.timer);
      entry.timer = null;
      map.delete(memoId);
      return entry;
    }

    _removeExactTaskBlockFromDoc(rawDoc, blockLines) {
      const lines = String(rawDoc || "").replace(/\r\n/g, "\n").split("\n");
      const target = Array.isArray(blockLines) ? blockLines : [String(blockLines || "")];
      if (target.length === 0 || !target[0]) return { text: rawDoc, removed: false };
      for (let i = lines.length - target.length; i >= 0; i--) {
        let match = true;
        for (let j = 0; j < target.length; j++) {
          if (lines[i + j] !== target[j]) {
            match = false;
            break;
          }
        }
        if (match) {
          lines.splice(i, target.length);
          return { text: lines.join("\n"), removed: true };
        }
      }
      return { text: rawDoc, removed: false };
    }

    async promoteMemoToNativeTask(memo, opts = {}) {
      if (!memo || !memo.body) return false;
      this._pendingPromoAskIds?.delete(memo.id);
      const pendingMap = this._getPendingMemoPromosMap();
      if (pendingMap.has(memo.id)) return true;

      const lines = String(memo.body).replace(/\r\n/g, "\n").split("\n");
      let rawTitle = "";
      let titleLineIdx = -1;
      for (let i = 0; i < lines.length; i++) {
        const stripped = lines[i]
          .replace(/!\[\[[^\]]+\]\]/g, "")
          .replace(/^\s*[-*]\s*\[[ xX]\]\s+/, "")
          .replace(/^\s*#{1,6}\s+/, "")
          .replace(/^\s*>\s*/, "")
          .replace(/(?:^|\s)#[^\s#.,;:!?()[\]{}"'`]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (stripped) {
          rawTitle = stripped.slice(0, 140);
          titleLineIdx = i;
          break;
        }
      }
      if (!rawTitle) {
        rawTitle = String(memo.body)
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 140);
      }
      if (!rawTitle) return false;

      // Preserve remaining memo prose/embeds as indented `  > note` lines and checklists as subtasks!
      const extraNoteLines = [];
      const extraSubLines = [];
      for (let i = 0; i < lines.length; i++) {
        if (i === titleLineIdx) continue;
        const ln = lines[i].trim();
        if (!ln) continue;
        const chkM = ln.match(/^[-*]\s*\[([ xX])\]\s+(.+)$/);
        if (chkM) {
          const mark = chkM[1].toLowerCase() === "x" ? "x" : " ";
          extraSubLines.push(`  - [${mark}] ${chkM[2].trim()}`);
        } else {
          extraNoteLines.push(`  > ${ln.replace(/^>\s?/, "")}`);
        }
      }

      const nativeTasksDir =
        String(this.plugin?.settings?.nativeTasksPath || "0-planning/Tasks")
          .trim()
          .replace(/^\/+|\/+$/g, "") || "0-planning/Tasks";
      const inboxPath = `${nativeTasksDir}/Inbox.md`;
      const existingFile = this.app.vault.getAbstractFileByPath(inboxPath);
      const prevRaw = existingFile ? await this.app.vault.read(existingFile) : null;

      const todayIso = this._getNowMemoStamp().date;
      const taskLine =
        typeof CORE.buildNativeTaskLine === "function"
          ? CORE.buildNativeTaskLine({
              text: rawTitle,
              list: "Inbox",
              created: todayIso,
              tags: Array.isArray(memo.tags) ? memo.tags : [],
            })
          : `- [ ] ${rawTitle} [list::Inbox] [created::${todayIso}]`;
      if (!taskLine) return false;

      const insertedBlockLines = [taskLine, ...extraNoteLines, ...extraSubLines];
      const insertedBlockStr = insertedBlockLines.join("\n");

      const baseDoc =
        prevRaw !== null
          ? prevRaw
          : [
              "---",
              "cssclasses:",
              "  - atelier-note",
              "type: task-list",
              'list: "Inbox"',
              "---",
              "",
              "# Inbox",
              "",
            ].join("\n");

      const nextDoc =
        typeof CORE.insertTaskIntoNativeMarkdown === "function"
          ? CORE.insertTaskIntoNativeMarkdown(baseDoc, insertedBlockStr, "")
          : `${baseDoc.endsWith("\n") || !baseDoc ? "" : "\n"}${insertedBlockStr}\n`;

      await this._writeVaultMarkdown(inboxPath, nextDoc, nativeTasksDir);
      this._justAddedTexts?.add(rawTitle.toLowerCase());
      this.plugin.playSound?.("create");

      const memoFilePath = memo.filePath || this._getNativeMemoMonthPath(memo.date);
      const memoSnapshot = Object.assign({}, memo);
      const graceMs = Number.isFinite(Number(opts.graceMs)) ? Math.max(0, Number(opts.graceMs)) : 5000;

      const revertInboxTask = async () => {
        const liveInbox = this.app.vault.getAbstractFileByPath(inboxPath);
        if (!liveInbox) return;
        const curRaw = await this.app.vault.read(liveInbox);
        const { text: strippedDoc, removed } = this._removeExactTaskBlockFromDoc(curRaw, insertedBlockLines);
        this.plugin.recordSelfWrite(inboxPath);
        this._dirtyPaths?.add(inboxPath);
        if (prevRaw === null && (!removed || !/^\s*[-*]\s*\[[ xX]\]/m.test(strippedDoc))) {
          await this.app.vault.delete(liveInbox).catch(() => this.app.vault.modify(liveInbox, ""));
        } else if (removed) {
          await this.app.vault.modify(liveInbox, strippedDoc);
        } else if (prevRaw !== null) {
          await this.app.vault.modify(liveInbox, prevRaw);
        }
        this.invalidateCache(true, inboxPath, false);
      };

      const finalizePromo = async () => {
        const curEntry = pendingMap.get(memo.id);
        if (curEntry) {
          if (curEntry.cancelled || curEntry.finalized) return;
          curEntry.finalized = true;
          if (curEntry.timer) clearTimeout(curEntry.timer);
          curEntry.toastHandle?.close?.();
          pendingMap.delete(memo.id);
        }
        const memoFile = this.app.vault.getAbstractFileByPath(memoFilePath);
        if (memoFile) {
          const liveMemoRaw = await this.app.vault.read(memoFile);
          const { markdown: prunedRaw, removed } = CORE.deleteNativeMemoInMarkdown(liveMemoRaw, memo.id);
          if (removed) {
            await this._writeVaultMarkdown(memoFilePath, prunedRaw);
            if (this._editingMemoId === memo.id) this._editingMemoId = "";
          }
        }
        const activeView = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || this;
        await this.plugin.dispatchMutation({
          paths: [memoFilePath, inboxPath],
          originView: activeView,
        });
        activeView?.showUndoToast?.(
          `Moved to Inbox · ${rawTitle.slice(0, 24)}`,
          async () => {
            await revertInboxTask();
            const liveMemoFile = this.app.vault.getAbstractFileByPath(memoFilePath);
            const curMemoRaw = liveMemoFile ? await this.app.vault.read(liveMemoFile) : "";
            const restoredRaw = CORE.upsertNativeMemoInMarkdown(curMemoRaw, memoSnapshot);
            await this._writeVaultMarkdown(memoFilePath, restoredRaw);
            await this.plugin.dispatchMutation({
              paths: [memoFilePath, inboxPath],
              originView: activeView,
            });
          },
          {
            icon: "task",
            durationMs: 6500,
            ...(typeof activeView._atSpaceOn !== "function" || activeView._atSpaceOn("calendar") ? { secondaryLabel: "View" } : {}),
            onSecondary: () => {
              const prep = () => {
                activeView.calMode = "tasks";
                activeView.taskListFilter = "list:Inbox";
                activeView.taskSearchQuery = "";
                activeView.taskPriorityFilter = "all";
                activeView.taskTagFilter = "";
                activeView._justAddedTexts?.add(rawTitle.toLowerCase());
                activeView._pulseKey = `${inboxPath}|${rawTitle.toLowerCase()}||`;
                activeView.invalidateCache(true, inboxPath);
              };
              if (typeof activeView._atGoSpace === "function") activeView._atGoSpace("calendar", prep);
              else {
                prep();
                activeView.activeTab = "calendar";
                activeView.render({ preserveScroll: false });
              }
            },
          }
        );
      };

      const cancelPromo = async () => {
        const curEntry = pendingMap.get(memo.id);
        if (curEntry) {
          if (curEntry.finalized || curEntry.cancelled) return;
          curEntry.cancelled = true;
          if (curEntry.timer) clearTimeout(curEntry.timer);
          curEntry.toastHandle?.close?.();
          pendingMap.delete(memo.id);
        }
        await revertInboxTask();
        new Notice("Promotion cancelled");
        const activeView = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || this;
        await this.plugin.dispatchMutation({
          paths: [inboxPath, memoFilePath],
          originView: activeView,
        });
      };

      if (graceMs <= 0) {
        await finalizePromo();
        return true;
      }

      const nowMs = Date.now();
      const entry = {
        memoId: memo.id,
        memo: memoSnapshot,
        memoFilePath,
        inboxPath,
        rawTitle,
        insertedBlockLines,
        startedAt: nowMs,
        expiresAt: nowMs + graceMs,
        durationMs: graceMs,
        cancelled: false,
        finalized: false,
        timer: null,
        cancel: cancelPromo,
        commitNow: finalizePromo,
      };
      entry.timer = setTimeout(() => {
        finalizePromo().catch(() => {});
      }, graceMs);
      pendingMap.set(memo.id, entry);

      await this.plugin.dispatchMutation({ paths: [inboxPath], originView: this });
      return true;
    }

    async promoteMemoToVaultNote(memo) {
      if (!memo || !memo.body) return "";
      const vp =
        typeof this._getVaultPaths === "function"
          ? this._getVaultPaths()
          : { mode: "para" };
      const targetDir = vp.mode === "para" ? "0-planning/Dump" : "Notes";
      await this.app.vault.adapter.mkdir(targetDir).catch(() => {});

      const firstLine =
        String(memo.body)
          .split("\n")
          .map((l) =>
            l
              .replace(/!\[\[[^\]]+\]\]/g, "")
              .replace(/^\s*[-*]\s*\[[ xX]\]\s+/, "")
              .replace(/^\s*#{1,6}\s+/, "")
              .replace(/^\s*>\s*/, "")
              .replace(/(?:^|\s)#[^\s#.,;:!?()[\]{}"'`]+/g, " ")
              .replace(/[\\/:*?"<>|#^[\]]+/g, "")
              .replace(/\s+/g, " ")
              .trim()
          )
          .find(Boolean) || `Jot ${memo.date || ""}`.trim();

      const safeTitle = firstLine.slice(0, 60).trim() || `Jot-${memo.id}`;
      let outPath = `${targetDir}/${safeTitle}.md`;
      let suffix = 2;
      while (
        this.app.vault.getAbstractFileByPath(outPath) ||
        (await this.app.vault.adapter.exists(outPath).catch(() => false))
      ) {
        outPath = `${targetDir}/${safeTitle} ${suffix}.md`;
        suffix += 1;
      }

      const yamlTagLines =
        typeof CORE.formatYamlTagsLines === "function"
          ? CORE.formatYamlTagsLines(memo.tags || [], { lowercase: true })
          : [];
      const createdDate = memo.date || this._getNowMemoStamp().date;
      const mdLines = [
        "---",
        "cssclasses:",
        "  - atelier-note",
        `created: "${createdDate}"`,
        `source_memo: "${memo.id}"`,
        ...yamlTagLines,
        "---",
        "",
        `# ${safeTitle}`,
        "",
        String(memo.body).trim(),
        "",
      ];

      await this._writeVaultMarkdown(outPath, mdLines.join("\n"), targetDir);
      this.plugin.playSound?.("create");
      new Notice(`Created note → ${outPath}`);
      await this.plugin.dispatchMutation({ paths: [outPath], originView: this, force: true });
      try {
        await this.openPath(outPath, true);
      } catch (_) {}
      return outPath;
    }

    async attachMediaFilesToMemoComposer(rawFiles, taEl, syncPreview, renderLiveFn = null) {
      const files = Array.from(rawFiles || []).filter(Boolean);
      if (files.length === 0) return [];
      const vp = typeof this._getVaultPaths === "function" ? this._getVaultPaths() : { mode: "para" };
      const targetDir = vp.mode === "para" ? "3-resources/Media/Memos" : "Media/Memos";

      const embeds = [];
      let failed = 0;

      for (const fObj of files) {
        try {
          const saved = await this.plugin?.saveAttachedFileToVault?.(fObj, targetDir, { fallbackName: "memo-attachment" });
          if (saved?.path) embeds.push(`![[${saved.path}]]`);
          else failed += 1;
        } catch (_) {
          failed += 1;
        }
      }

      if (embeds.length > 0) {
        const liveTa = taEl && taEl.isConnected ? taEl : this.contentEl?.querySelector?.(".at-memo-ta") || null;
        const cur = liveTa ? liveTa.value || "" : this._memoComposerDraft || "";
        const sep = cur.trim() ? (cur.endsWith("\n") ? "" : "\n") : "";
        const nextVal = `${cur}${sep}${embeds.join("\n")}\n`;
        this._memoComposerDraft = nextVal;
        if (liveTa) {
          liveTa.value = nextVal;
          liveTa.style.height = "auto";
          liveTa.style.height = `${Math.min(280, Math.max(76, liveTa.scrollHeight))}px`;
          if (typeof renderLiveFn === "function" && liveTa === taEl) {
            renderLiveFn(nextVal);
          }
          if (typeof syncPreview === "function" && liveTa === taEl) {
            syncPreview();
          } else {
            liveTa.dispatchEvent(new Event("input", { bubbles: true }));
          }
          const liveEd = this.contentEl?.querySelector?.(".at-memo-live-editor:not(.is-hidden)");
          if (liveEd) liveEd.focus();
          else liveTa.focus();
        } else if (this.activeTab === "memos") {
          this.render({ preserveScroll: true });
        }
        new Notice(
          `Attached ${embeds.length} file${embeds.length === 1 ? "" : "s"}${failed > 0 ? ` (${failed} failed)` : ""}`
        );
      } else if (failed > 0) {
        new Notice("Could not attach file to jot.");
      }
      return embeds;
    }

    async importLegacyMemosSnapshot(data) {
      const plan =
        typeof CORE.planLegacyMemosMigration === "function"
          ? CORE.planLegacyMemosMigration(data?.legacyMemosRaw || "", data?.nativeMemos || [])
          : { newCount: 0, months: [], byMonth: {} };
      if (!plan || plan.newCount === 0) {
        new Notice("All legacy jots are already imported.");
        return 0;
      }

      const dir = this._getNativeMemosDir();
      if (typeof this.plugin?.ensureVaultFolder === "function") await this.plugin.ensureVaultFolder(dir);
      else await this.app.vault.adapter.mkdir(dir).catch(() => {});
      const touched = [];

      for (const monthKey of plan.months) {
        const monthPath = `${dir}/${monthKey}.md`;
        const file = this.app.vault.getAbstractFileByPath(monthPath);
        let raw = file ? await this.app.vault.read(file) : "";
        const monthMemos = Array.isArray(plan.byMonth[monthKey]) ? plan.byMonth[monthKey] : [];
        // Upsert oldest-to-newest so newest-first insertion preserves exact descending order
        for (const m of monthMemos.slice().reverse()) {
          raw = CORE.upsertNativeMemoInMarkdown(raw, m);
        }
        await this._writeVaultMarkdown(monthPath, raw, dir);
        touched.push(monthPath);
      }

      this.plugin.playSound?.("complete");
      new Notice(`Imported ${plan.newCount} jot${plan.newCount === 1 ? "" : "s"} into ${dir}/`);
      await this.plugin.dispatchMutation({ paths: touched, originView: this, force: true });
      return plan.newCount;
    }

    _appendInlineMemoTokens(parent, text = "") {
      const src = String(text || "");
      const tokenRe =
        /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\[\[([^\]\n]+)\]\]|(https?:\/\/[^\s<>()]+)|(?:^|[\s([{"'])#([^\s#.,;:!?()[\]{}"'`]+))/g;
      let lastIdx = 0;
      let m;

      while ((m = tokenRe.exec(src)) !== null) {
        const full = m[0];
        let matchStart = m.index;
        let tagLead = "";

        // Handle tag leading boundary character
        if (m[6]) {
          const hashPos = full.indexOf("#");
          if (hashPos > 0) {
            tagLead = full.slice(0, hashPos);
          }
          const rawTag = m[6];
          const cleanTag =
            typeof CORE.sanitizeObsidianTag === "function"
              ? CORE.sanitizeObsidianTag(rawTag, { lowercase: true })
              : rawTag.toLowerCase();
          if (!cleanTag || /^[0-9/]+$/.test(rawTag)) {
            continue;
          }
          const beforeText = src.slice(lastIdx, matchStart) + tagLead;
          if (beforeText) parent.appendChild(document.createTextNode(beforeText));
          const tb = parent.createEl("button", {
            cls: `at-memo-inline-tag${this.memoTag === cleanTag ? " active" : ""}`,
            text: `#${cleanTag}`,
            attr: {
              type: "button",
              "data-memo-tag": cleanTag,
              title: `Filter by #${cleanTag}`,
            },
          });
          tb.addEventListener("click", (e) => {
            e.stopPropagation();
            this.memoTag = this.memoTag === cleanTag ? "" : cleanTag;
            this.render({ preserveScroll: false });
          });
          lastIdx = m.index + full.length;
          continue;
        }

        if (matchStart > lastIdx) {
          parent.appendChild(document.createTextNode(src.slice(lastIdx, matchStart)));
        }

        if (full.startsWith("**") && full.endsWith("**") && full.length > 4) {
          parent.createEl("strong", { text: full.slice(2, -2) });
        } else if (full.startsWith("`") && full.endsWith("`") && full.length > 2) {
          parent.createEl("code", { cls: "at-memo-inline-code", text: full.slice(1, -1) });
        } else if (full.startsWith("*") && full.endsWith("*") && full.length > 2) {
          parent.createEl("em", { text: full.slice(1, -1) });
        } else if (m[2] && m[3]) {
          const a = parent.createEl("a", {
            cls: "at-memo-link",
            text: m[2],
            attr: { href: m[3], target: "_blank", rel: "noopener noreferrer" },
          });
          a.addEventListener("click", (e) => e.stopPropagation());
        } else if (m[4]) {
          const parts = m[4].split("|");
          const target = parts[0].trim();
          const label = (parts[1] || parts[0]).trim();
          const wl = parent.createEl("button", {
            cls: "at-memo-wikilink",
            text: label,
            attr: { type: "button", title: `Open ${target}` },
          });
          wl.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openPath(target, true);
          });
        } else if (m[5]) {
          const a = parent.createEl("a", {
            cls: "at-memo-link",
            text: m[5],
            attr: { href: m[5], target: "_blank", rel: "noopener noreferrer" },
          });
          a.addEventListener("click", (e) => e.stopPropagation());
        } else {
          parent.appendChild(document.createTextNode(full));
        }

        lastIdx = m.index + full.length;
      }

      if (lastIdx < src.length) {
        parent.appendChild(document.createTextNode(src.slice(lastIdx)));
      }
    }

    _renderMemoBodyDom(container, memo) {
      const lines = String(memo.body || "").replace(/\r\n/g, "\n").split("\n");
      let inFence = false;
      let fenceMark = "";
      let fenceLines = [];
      let checkboxIdx = 0;

      const flushFence = () => {
        if (fenceLines.length === 0) return;
        const pre = container.createEl("pre", { cls: "at-memo-codeblock" });
        pre.createEl("code", { text: fenceLines.join("\n") });
        fenceLines = [];
      };

      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i];
        const fenceM = ln.match(/^\s*(```|~~~)/);
        if (fenceM) {
          if (!inFence) {
            inFence = true;
            fenceMark = fenceM[1];
            fenceLines = [];
          } else if (ln.trim().startsWith(fenceMark)) {
            inFence = false;
            fenceMark = "";
            flushFence();
          } else {
            fenceLines.push(ln);
          }
          continue;
        }
        if (inFence) {
          fenceLines.push(ln);
          continue;
        }

        const trimmed = ln.trim();
        if (!trimmed) continue;

        // Lines containing ONLY ![[...]] embeds render in the visual media grid below
        if (/^(?:!\[\[[^\]]+\]\]\s*)+$/.test(trimmed)) {
          continue;
        }

        const cbM = ln.match(/^(\s*)[-*]\s*\[([ xX])\]\s+(.+)$/);
        if (cbM) {
          const curIdx = checkboxIdx++;
          const isChecked = cbM[2].toLowerCase() === "x";
          const row = container.createDiv({
            cls: `at-memo-check-row${isChecked ? " is-done" : ""}`,
          });
          const btn = row.createEl("button", {
            cls: `at-memo-check-box${isChecked ? " is-checked" : ""}`,
            attr: {
              type: "button",
              role: "checkbox",
              "aria-checked": isChecked ? "true" : "false",
              "aria-label": isChecked ? "Mark checklist item incomplete" : "Complete checklist item",
              "data-memo-checkbox-index": String(curIdx),
            },
          });
          if (isChecked) {
            mountAtIcon(btn, "check", { size: 11 });
          }
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.toggleNativeMemoCheckbox(memo, curIdx);
          });
          const lbl = row.createSpan({ cls: "at-memo-check-text" });
          this._appendInlineMemoTokens(lbl, cbM[3]);
          continue;
        }

        const bqM = ln.match(/^\s*>\s?(.*)$/);
        if (bqM) {
          const bq = container.createEl("blockquote", { cls: "at-memo-quote" });
          this._appendInlineMemoTokens(bq, bqM[1]);
          continue;
        }

        const hdM = ln.match(/^\s*#{1,6}\s+(.+)$/);
        if (hdM) {
          const hEl = container.createDiv({ cls: "at-memo-subhead" });
          this._appendInlineMemoTokens(hEl, hdM[1]);
          continue;
        }

        const ulM = ln.match(/^\s*[-*]\s+(.+)$/);
        if (ulM) {
          const row = container.createDiv({ cls: "at-memo-bullet-row" });
          row.createSpan({ cls: "at-memo-bullet-dot", attr: { "aria-hidden": "true" } });
          const txt = row.createSpan({ cls: "at-memo-bullet-text" });
          this._appendInlineMemoTokens(txt, ulM[1]);
          continue;
        }

        const cleanedPara = ln.replace(/!\[\[[^\]]+\]\]/g, "").trim();
        if (!cleanedPara) continue;
        const p = container.createEl("p", { cls: "at-memo-para" });
        this._appendInlineMemoTokens(p, cleanedPara);
      }

      if (inFence) flushFence();
    }

    _renderMemoMediaGrid(card, memo) {
      const embeds = Array.isArray(memo.attachments) ? memo.attachments : [];
      if (embeds.length === 0) return;

      const resolved = embeds.map((t) => this._resolveMemoAttachment(t)).filter(Boolean);
      if (resolved.length === 0) return;

      const lightboxPool = resolved.filter((r) => (r.kind === "image" || r.kind === "video") && r.file);
      const grid = card.createDiv({
        cls: `at-memo-media-grid${resolved.length === 1 ? " is-single" : ""}`,
      });

      for (const item of resolved) {
        if (item.kind === "image" && item.src) {
          const figBtn = grid.createEl("button", {
            cls: "at-memo-media-tile",
            attr: { type: "button", title: `Preview ${item.name}`, "aria-label": `Preview ${item.name}` },
          });
          const img = figBtn.createEl("img", {
            cls: "at-memo-media-img",
            attr: { src: item.src, alt: item.name, loading: "lazy", decoding: "async" },
          });
          img.addEventListener("error", () => {
            figBtn.empty();
            figBtn.addClass("is-fallback");
            mountAtIcon(figBtn, "image", { size: 13 });
            figBtn.createSpan({ text: item.name });
          });
          figBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const lbIdx = lightboxPool.findIndex((x) => x.path === item.path);
            if (typeof this.openGalleryLightbox === "function" && lightboxPool.length > 0 && lbIdx >= 0) {
              this.openGalleryLightbox(lightboxPool, lbIdx);
            } else {
              this.openPath(item.path, true);
            }
          });
        } else if (item.kind === "video" && item.src) {
          const vidBtn = grid.createEl("button", {
            cls: "at-memo-media-tile is-video",
            attr: { type: "button", title: `Play ${item.name}`, "aria-label": `Play ${item.name}` },
          });
          vidBtn.createEl("video", {
            cls: "at-memo-media-vid",
            attr: { src: item.src, muted: "true", playsinline: "true", preload: "metadata" },
          });
          const badge = vidBtn.createSpan({ cls: "at-memo-media-play" });
          mountAtIcon(badge, "play", { size: 12 });
          vidBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const lbIdx = lightboxPool.findIndex((x) => x.path === item.path);
            if (typeof this.openGalleryLightbox === "function" && lightboxPool.length > 0 && lbIdx >= 0) {
              this.openGalleryLightbox(lightboxPool, lbIdx);
            } else {
              this.openPath(item.path, true);
            }
          });
        } else {
          const chip = grid.createEl("button", {
            cls: "at-memo-media-chip",
            attr: { type: "button", title: `Open ${item.path}` },
          });
          mountAtIcon(chip, item.kind === "audio" ? "audio" : item.kind === "pdf" ? "book" : "paperclip", { size: 12.5, accent: true });
          chip.createSpan({ text: item.name });
          chip.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openPath(item.path, true);
          });
        }
      }
    }

    openMemoDateInCalendar(dateIso = "") {
      const target = String(dateIso || "").trim();
      if (!target) return;
      const prep = () => {
        this.calMode = "day";
        this.selectedDate = target;
        if (typeof window !== "undefined" && typeof window.moment === "function") {
          const m = window.moment(target, "YYYY-MM-DD", true);
          if (m.isValid()) this.calMonth = m.startOf("month");
        }
      };
      if (typeof this._atGoSpace === "function") {
        this._atGoSpace("calendar", prep);
        return;
      }
      prep();
      this.activeTab = "calendar";
      this.plugin.playSound?.("tab");
      this.render({ preserveScroll: false });
    }

    _formatDateScheduleSummary(data, dateIso = "") {
      const tasks = Array.isArray(data?.tasksByDate?.[dateIso]) ? data.tasksByDate[dateIso].length : 0;
      const events = Array.isArray(data?.eventsByDate?.[dateIso]) ? data.eventsByDate[dateIso].length : 0;
      const bits = [];
      if (tasks > 0) bits.push(`${tasks} task${tasks === 1 ? "" : "s"}`);
      if (events > 0) bits.push(`${events} event${events === 1 ? "" : "s"}`);
      return { tasks, events, total: tasks + events, label: bits.length > 0 ? bits.join(" · ") : "No tasks/events" };
    }

    renderMemos(shell, data) {
      const s = this.plugin?.settings || {};
      const todayStr = this._getNowMemoStamp().date;
      if (!this._memoFilterInit) {
        this._memoFilterInit = true;
        if (!this.memoFilter && s.memosDefaultView) this.memoFilter = s.memosDefaultView;
        if (!this.memoSort && s.memosDefaultSort) this.memoSort = s.memosDefaultSort;
        if (!this.memoDensity && s.memosDefaultDensity) this.memoDensity = s.memosDefaultDensity;
        if (!this._memoLimit && s.memosPageSize) this._memoLimit = Number(s.memosPageSize) || 40;
      }

      const allMemos = Array.isArray(data.nativeMemos) ? data.nativeMemos : [];
      const activeMemos = allMemos.filter((m) => !m.archived);
      const pinnedCount = activeMemos.filter((m) => m.pinned).length;
      const mediaCount = activeMemos.filter((m) => (m.attachments || []).length > 0).length;
      const checklistCount = activeMemos.filter((m) => (m.checklistTotal || 0) > 0).length;
      const archivedCount = allMemos.filter((m) => m.archived).length;

      const agendaEnabled = typeof this._atSpaceOn === "function" ? this._atSpaceOn("calendar") : s.showAgendaTab !== false;
      const showIntentCues = s.memosSmartIntentCues !== false;
      if (!agendaEnabled && this.memoFilter === "actionable") {
        this.memoFilter = "all";
      }
      const actionableCount = showIntentCues && typeof CORE.analyzeSmartJot === "function"
        ? activeMemos.filter((m) => {
            const openChk = Number(m.checklistTotal) > 0 && Number(m.checklistDone || 0) < Number(m.checklistTotal);
            return openChk || CORE.analyzeSmartJot(m.body || "").isActionable;
          }).length
        : 0;

      const autoDeleteEnabled = Boolean(s.memosAutoDeleteEnabled);
      const autoEval =
        autoDeleteEnabled && typeof CORE.evaluateMemoAutoDelete === "function"
          ? CORE.evaluateMemoAutoDelete(
              allMemos,
              {
                days: Math.max(1, Number(s.memosAutoDeleteDays) || 30),
                warnDays: Math.max(0, Number(s.memosAutoDeleteWarnDays ?? 3) || 0),
                protectPinned: s.memosAutoDeleteProtectPinned !== false,
                protectMedia: s.memosAutoDeleteProtectMedia !== false,
                protectChecklists: Boolean(s.memosAutoDeleteProtectChecklists),
                protectTags: Array.isArray(s.memosAutoDeleteProtectTags) ? s.memosAutoDeleteProtectTags : ["keep", "evergreen"],
                onlyTags: Array.isArray(s.memosAutoDeleteOnlyTags) ? s.memosAutoDeleteOnlyTags : [],
                includeArchived: s.memosAutoDeleteIncludeArchived !== false,
              },
              todayStr
            )
          : { expired: [], expiringSoon: [], byId: new Map(), summary: { expiredCount: 0, expiringSoonCount: 0 } };

      const expiringIds = new Set([
        ...autoEval.expired.map((x) => x.memo.id),
        ...autoEval.expiringSoon.map((x) => x.memo.id),
      ]);

      if (autoDeleteEnabled && s.memosAutoDeleteSchedule !== "manual" && s.memosLastAutoSweepDate !== todayStr && autoEval.expired.length > 0) {
        setTimeout(() => {
          this.runJotsAutoDeleteSweep({ manual: false }).catch(() => {});
        }, 180);
      }

      const activeSort = this.memoSort || s.memosDefaultSort || "newest";
      const filteredMemos = CORE.filterNativeMemos(allMemos, {
        query: this.memoQuery || "",
        tag: this.memoTag || "",
        date: this.memoDate || "",
        view: this.memoFilter || "all",
        sort: activeSort,
        expiringIds,
      });

      const heatmap = CORE.buildMemoActivityHeatmap(allMemos, todayStr, 12);
      const tagsSummary = CORE.extractMemoTagsSummary(allMemos);
      const legacyPlan =
        data.legacyMemosRaw && typeof CORE.planLegacyMemosMigration === "function"
          ? CORE.planLegacyMemosMigration(data.legacyMemosRaw, allMemos)
          : { newCount: 0, months: [], byMonth: {} };

      const activeMemoLayout = ["stream", "cards", "journal"].includes(s.memosLayout) ? s.memosLayout : "stream";
      const activeCardStyle = ["elevated", "hairline", "flat"].includes(String(s.bentoCardStyle || "").toLowerCase())
        ? String(s.bentoCardStyle).toLowerCase()
        : "elevated";
      const appWrap = shell.createDiv({
        cls: "at-memos-app",
        attr: {
          "data-at-memos-layout": activeMemoLayout,
          "data-at-card-style": activeCardStyle,
        },
      });

      // 1. TOP HEADER BAR
      const head = appWrap.createDiv({ cls: "at-memos-head" });
      const headLeft = head.createDiv({ cls: "at-memos-head-left" });
      headLeft.createEl("h2", { cls: "at-sec-title", text: "Jots" });
      const isFiltered = Boolean(
        (this.memoQuery || "").trim() ||
          this.memoTag ||
          this.memoDate ||
          (this.memoFilter && this.memoFilter !== "all")
      );
      headLeft.createSpan({
        cls: "at-memos-count",
        text: isFiltered ? `${filteredMemos.length} / ${activeMemos.length}` : String(activeMemos.length),
      });

      const headRight = head.createDiv({ cls: "at-memos-head-right" });
      const searchWrap = headRight.createDiv({ cls: "at-memos-search-wrap" });
      mountAtIcon(searchWrap, "search", { size: 13, cls: "at-memos-search-ico" });
      const searchInp = searchWrap.createEl("input", {
        cls: "at-memos-search",
        type: "text",
        placeholder: "Filter jots, #tags...",
        attr: { "aria-label": "Filter jots" },
      });
      searchInp.value = this.memoQuery || "";
      if ((this.memoQuery || "").trim()) {
        const clrSearchBtn = searchWrap.createEl("button", {
          cls: "at-memos-search-clear",
          attr: { type: "button", title: "Clear search", "aria-label": "Clear jot search" },
        });
        mountAtIcon(clrSearchBtn, "close", { size: 10.5 });
        clrSearchBtn.addEventListener("click", () => {
          this.memoQuery = "";
          this.render({ preserveScroll: false });
        });
      }
      let searchTimer = null;
      searchInp.addEventListener("input", () => {
        this.memoQuery = searchInp.value;
        const selStart = searchInp.selectionStart ?? searchInp.value.length;
        const selEnd = searchInp.selectionEnd ?? selStart;
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(async () => {
          if (this.activeTab !== "memos" || !this.contentEl?.isConnected) return;
          await this.render({ preserveScroll: true });
          if (this.activeTab !== "memos") return;
          const fresh = this.contentEl.querySelector(".at-memos-search");
          if (fresh) {
            fresh.focus();
            const ps = Math.min(selStart, fresh.value.length);
            const pe = Math.min(selEnd, fresh.value.length);
            fresh.setSelectionRange(ps, pe);
          }
        }, 160);
      });
      this._registerCleanup(() => {
        if (searchTimer) clearTimeout(searchTimer);
      });

      // Canonical Order: [Search Input] -> [Cycling Layout Icon] -> [Display ▾ (Sort · Density · Note · Controls — zero duplicated Layout!)]
      const isCompactMemos = this.memoDensity === "compact";
      const sortLabel = activeSort === "oldest" ? "Oldest" : activeSort === "smart" ? "Smart" : "Newest";
      const curMonthPath = this._getNativeMemoMonthPath(todayStr);
      const memoDispOpen = Boolean(this._memoDisplayOpen);
      const hasCustomMemoDisplay = activeSort !== "newest" || isCompactMemos;
      const autoDays = Math.max(1, Number(s.memosAutoDeleteDays) || 30);

      const stickyBtn = headRight.createEl("button", {
        cls: "at-action-btn at-memos-sticky-btn",
        attr: {
          type: "button",
          "data-memo-action": "sticky-jot",
          title: "Open floating Sticky Jot overlay",
          "aria-label": "Open floating Sticky Jot overlay",
        },
      });
      setAtButtonContent(stickyBtn, "memo", "Sticky", { size: 12.5, accent: true });
      stickyBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openStickyJotOverlay({ triggerEl: stickyBtn });
      });

      this._renderCyclingLayoutSwitch(
        headRight,
        [
          { id: "stream", label: "Stream", icon: "list" },
          { id: "cards", label: "Cards", icon: "layout-cards" },
          { id: "journal", label: "Journal", icon: "book" },
        ],
        activeMemoLayout,
        async (lid) => {
          if (this.plugin?.settings) {
            this.plugin.settings.memosLayout = lid;
            await this.plugin.saveSettings?.();
          }
          this.plugin.playSound?.("morph");
          await this.render({ preserveScroll: true });
          this.contentEl?.querySelector(".at-memos-layout-switch")?.focus({ preventScroll: true });
        },
        {
          cls: "at-memos-layout-switch",
          dataAttr: "data-memo-layout",
          ariaLabel: "Jots layout",
          morphKey: "memos",
        }
      );

      const dispWrap = headRight.createDiv({ cls: `at-display-wrap at-memos-display-wrap${memoDispOpen ? " is-open" : ""}` });
      const dispBtn = dispWrap.createEl("button", {
        cls: `at-action-btn at-display-btn at-memos-display-btn${memoDispOpen ? " is-active" : ""}${autoDeleteEnabled ? " has-auto" : ""}`,
        attr: {
          type: "button",
          "data-memo-action": "open-display",
          "data-memo-layout": activeMemoLayout,
          "data-memo-sort": activeSort,
          "data-memo-density": isCompactMemos ? "compact" : "cozy",
          "aria-haspopup": "dialog",
          "aria-expanded": memoDispOpen ? "true" : "false",
          "aria-label": "Jots display options",
          title: `Display · ${sortLabel} · ${isCompactMemos ? "Compact" : "Cozy"}${autoDeleteEnabled ? ` · Auto-clean ${autoDays}d` : ""}`,
        },
      });
      setAtButtonContent(dispBtn, "sliders", "Display", { size: 12.5, accent: memoDispOpen || hasCustomMemoDisplay });
      if (expiringIds.size > 0) {
        dispBtn.createSpan({ cls: "at-memos-ctrl-badge", text: String(expiringIds.size), attr: { title: `${expiringIds.size} expiring` } });
      }
      const dispMenu = dispWrap.createDiv({
        cls: "at-display-menu at-memos-display-menu",
        attr: { role: "dialog", "aria-label": "Jots display" },
      });

      let unbindMemoDoc = null;
      const closeMemoDisp = (restoreFocus = false) => {
        this._memoDisplayOpen = false;
        dispWrap.removeClass("is-open");
        dispBtn.removeClass("is-active");
        dispBtn.setAttribute("aria-expanded", "false");
        if (unbindMemoDoc) {
          unbindMemoDoc();
          unbindMemoDoc = null;
        }
        if (restoreFocus) dispBtn.focus({ preventScroll: true });
      };

      const dispMenuHead = dispMenu.createDiv({ cls: "at-dg-menu-head" });
      dispMenuHead.createSpan({ cls: "at-dg-menu-title", text: "Display" });
      const dispCloseBtn = dispMenuHead.createEl("button", {
        cls: "at-dg-menu-close",
        attr: { type: "button", "aria-label": "Close display menu", title: "Close" },
      });
      mountAtIcon(dispCloseBtn, "close", { size: 12 });
      dispCloseBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        closeMemoDisp(true);
      });
      const bindMemoDoc = () => {
        if (unbindMemoDoc) return;
        const onDown = (ev) => {
          if (!dispWrap.isConnected || !dispWrap.contains(ev.target)) closeMemoDisp();
        };
        const onKey = (ev) => {
          if (ev.key !== "Escape") return;
          ev.preventDefault();
          ev.stopPropagation();
          closeMemoDisp(true);
        };
        const t = setTimeout(() => {
          document.addEventListener("pointerdown", onDown, true);
          document.addEventListener("keydown", onKey, true);
        }, 0);
        const off = () => {
          clearTimeout(t);
          document.removeEventListener("pointerdown", onDown, true);
          document.removeEventListener("keydown", onKey, true);
        };
        const unreg = this._registerCleanup(off);
        unbindMemoDoc = () => {
          off();
          unreg();
        };
      };
      dispBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (dispWrap.hasClass("is-open")) {
          closeMemoDisp();
          return;
        }
        this._memoDisplayOpen = true;
        dispWrap.addClass("is-open");
        dispBtn.addClass("is-active");
        dispBtn.setAttribute("aria-expanded", "true");
        bindMemoDoc();
        dispMenu.querySelector(".at-display-seg-btn.is-active, button")?.focus({ preventScroll: true });
      });
      if (memoDispOpen) bindMemoDoc();

      const addMemoSeg = (label, items, activeId, dataAttr, onPick) => {
        const sec = dispMenu.createDiv({ cls: "at-display-sec" });
        sec.createDiv({ cls: "at-display-sec-lbl", text: label });
        const row = sec.createDiv({ cls: "at-display-seg-row", attr: { role: "radiogroup", "aria-label": label } });
        for (const [id, lbl] of items) {
          const on = activeId === id;
          const b = row.createEl("button", {
            cls: `at-display-seg-btn${on ? " is-active" : ""}`,
            text: lbl,
            attr: { type: "button", role: "radio", "aria-checked": on ? "true" : "false", [dataAttr]: id },
          });
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            if (on) return;
            onPick(id);
            this._memoDisplayOpen = true;
            this.plugin.playSound?.("morph");
            this.render({ preserveScroll: true });
          });
        }
      };
      addMemoSeg(
        "Sort",
        [
          ["newest", "Newest"],
          ["oldest", "Oldest"],
          ["smart", "Smart"],
        ],
        activeSort,
        "data-memo-sort",
        (id) => {
          this.memoSort = id;
        }
      );
      addMemoSeg(
        "Density",
        [
          ["cozy", "Cozy"],
          ["compact", "Compact"],
        ],
        isCompactMemos ? "compact" : "cozy",
        "data-memo-density",
        (id) => {
          this.memoDensity = id;
        }
      );
      dispMenu.createDiv({ cls: "at-display-divider" });

      const addMemoRow = (icon, label, meta, onClick, attrs = {}) => {
        const row = dispMenu.createEl("button", { cls: "at-display-row at-memos-display-row", attr: Object.assign({ type: "button" }, attrs) });
        const left = row.createSpan({ cls: "at-display-row-left" });
        mountAtIcon(left, icon, { size: 12.5 });
        left.createSpan({ cls: "at-display-row-lbl", text: label });
        if (meta) row.createSpan({ cls: `at-display-row-meta${meta.on ? " is-on" : ""}`, text: meta.text });
        row.addEventListener("click", (e) => {
          e.stopPropagation();
          closeMemoDisp();
          onClick();
        });
        return row;
      };
      addMemoRow(
        "arrow-up-right",
        `Open ${todayStr.slice(0, 7)} note`,
        null,
        async () => {
          if (!this.app.vault.getAbstractFileByPath(curMonthPath)) {
            const dir = this._getNativeMemosDir();
            const initial = `---\ncssclasses:\n  - atelier-note\ntype: memos\nmonth: "${todayStr.slice(0, 7)}"\n---\n\n# Memos · ${todayStr.slice(0, 7)}\n\n`;
            await this._writeVaultMarkdown(curMonthPath, initial, dir);
          }
          await this.openPath(curMonthPath, true);
        },
        { "data-memo-action": "open-month", title: curMonthPath }
      );
      addMemoRow(
        "settings",
        "Controls & auto-clean",
        expiringIds.size > 0
          ? { text: `${expiringIds.size} expiring`, on: true }
          : autoDeleteEnabled
          ? { text: `${autoDays}d`, on: true }
          : { text: "Off", on: false },
        () => this.openJotsSettingsModal(data),
        { "data-memo-action": "open-controls" }
      );

      // 2. TWO-COLUMN ARCHITECTURAL LAYOUT (Left Machined Dock + Right Open Editorial Canvas)
      // DOM keeps mainCol first so narrow/mobile single-column keeps Composer immediately on top.
      const grid = appWrap.createDiv({ cls: "at-memos-grid" });
      const mainCol = grid.createDiv({ cls: "at-memos-main" });

      // 2A. VIEW FILTER PILLS & ACTIVE FILTER CHIPS (anchored atop the open canvas)
      const filterBar = mainCol.createDiv({ cls: "at-memos-filters" });
      const viewPills = filterBar.createDiv({
        cls: "at-memos-view-pills",
        attr: { role: "tablist", "aria-label": "Jot views" },
      });
      const views = [
        { id: "all", label: "All", count: activeMemos.length },
        { id: "pinned", label: "Pinned", count: pinnedCount },
        ...(showIntentCues && agendaEnabled && (actionableCount > 0 || this.memoFilter === "actionable")
          ? [{ id: "actionable", label: "Actionable", count: actionableCount }]
          : []),
        { id: "media", label: "Media", count: mediaCount },
        { id: "tasks", label: "Checklists", count: checklistCount },
        ...(autoDeleteEnabled && (expiringIds.size > 0 || this.memoFilter === "expiring")
          ? [{ id: "expiring", label: "Expiring", count: expiringIds.size }]
          : []),
        { id: "archived", label: "Archived", count: archivedCount },
      ];
      for (const vw of views) {
        const isAct = (this.memoFilter || "all") === vw.id;
        if (vw.id !== "all" && !isAct && !(vw.count > 0)) continue;
        const b = viewPills.createEl("button", {
          cls: `at-memos-view-pill${isAct ? " active" : ""}`,
          attr: {
            type: "button",
            role: "tab",
            "aria-selected": isAct ? "true" : "false",
            "data-memo-view": vw.id,
          },
        });
        b.createSpan({ text: vw.label });
        if (vw.count > 0 || vw.id === "all") {
          b.createSpan({ cls: "at-memos-pill-cnt", text: String(vw.count) });
        }
        b.addEventListener("click", () => {
          if (this.memoFilter === vw.id) return;
          this.memoFilter = vw.id;
          this._memoLimit = 40;
          this.plugin.playSound?.("click");
          this.render({ preserveScroll: false });
        });
      }

      if (this.memoDate || this.memoTag || (this.memoQuery || "").trim()) {
        const activeChips = filterBar.createDiv({ cls: "at-memos-active-chips" });
        if (this.memoDate) {
          const activeDate = this.memoDate;
          const sched = this._formatDateScheduleSummary(data, activeDate);
          const dChip = activeChips.createEl("button", {
            cls: "at-memo-active-chip is-date",
            attr: { type: "button", "data-clear-filter": "date", title: "Clear date filter" },
          });
          mountAtIcon(dChip, "calendar", { size: 11, accent: true });
          dChip.createSpan({ text: activeDate });
          mountAtIcon(dChip, "close", { size: 10 });
          dChip.addEventListener("click", () => {
            this.memoDate = "";
            this.render({ preserveScroll: false });
          });

          if (agendaEnabled) activeChips.createSpan({
            cls: `at-memo-date-schedule-badge${sched.total > 0 ? " has-items" : ""}`,
            text: sched.label,
            attr: { "data-scheduled-count": String(sched.total) },
          });

          const calJump = (agendaEnabled ? activeChips : document.createElement("div")).createEl("button", {
            cls: "at-memo-cal-jump",
            attr: {
              type: "button",
              "data-action": "open-memo-date-calendar",
              "data-memo-date": activeDate,
              title: `Open ${activeDate} in Calendar Day View`,
            },
          });
          setAtButtonContent(calJump, "arrow-right", "Calendar", { iconPos: "right", size: 11 });
          calJump.addEventListener("click", () => this.openMemoDateInCalendar(activeDate));
        }
        if (this.memoTag) {
          const tChip = activeChips.createEl("button", {
            cls: "at-memo-active-chip is-tag",
            attr: { type: "button", "data-clear-filter": "tag", title: "Clear tag filter" },
          });
          mountAtIcon(tChip, "tag", { size: 11, accent: true });
          tChip.createSpan({ text: `#${this.memoTag}` });
          mountAtIcon(tChip, "close", { size: 10 });
          tChip.addEventListener("click", () => {
            this.memoTag = "";
            this.render({ preserveScroll: false });
          });
        }
        const resetBtn = activeChips.createEl("button", {
          cls: "at-mini-btn ghost at-memos-clear-all",
          text: "Reset",
          attr: { type: "button", "data-clear-filter": "all" },
        });
        resetBtn.addEventListener("click", () => {
          this.memoQuery = "";
          this.memoTag = "";
          this.memoDate = "";
          this.memoFilter = "all";
          this.render({ preserveScroll: false });
        });
      }

      // 3A. INSTANT NATIVE COMPOSER (with Live Visual Editor)
      const composer = mainCol.createDiv({ cls: "at-memo-composer" });
      const isLiveMode = s.memosLiveComposer !== false;
      const ta = composer.createEl("textarea", {
        cls: `at-ed-textarea at-memo-ta${isLiveMode ? " is-live-backed" : ""}`,
        attr: {
          rows: "3",
          placeholder: "Capture a thought, #tag, or - [ ] checklist...",
          "aria-label": "New jot",
          ...(isLiveMode ? {} : { "data-at-primary-capture": "memos" }),
        },
      });
      ta.value = this._memoComposerDraft || "";

      const liveEd = composer.createDiv({
        cls: `at-memo-live-editor${isLiveMode ? "" : " is-hidden"}`,
        attr: {
          contenteditable: "true",
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": "New jot visual editor",
          "data-placeholder": "Capture a thought, #tag, or - [ ] checklist...",
          "data-empty": (ta.value || "").length === 0 ? "true" : "false",
          ...(isLiveMode ? { "data-at-primary-capture": "memos" } : {}),
        },
      });

      const previewRow = composer.createDiv({ cls: "at-memo-composer-preview" });
      const compFoot = composer.createDiv({ cls: "at-memo-composer-foot" });
      const tools = compFoot.createDiv({ cls: "at-memo-composer-tools" });
      const submitWrap = compFoot.createDiv({ cls: "at-memo-composer-submit" });
      const charCountEl = submitWrap.createSpan({ cls: "at-memo-char-count", text: "" });

      let _syncingFromLive = false;

      const appendLiveInlineTokens = (container, rawText = "") => {
        const text = String(rawText || "");
        if (!text) return;
        const tokenRe = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[\[[^\]\n]+\]\]|(?:^|[\s([{"'])(#[^\s#.,;:!?()[\]{}"'`]+))/g;
        let lastIdx = 0;
        let m;
        while ((m = tokenRe.exec(text)) !== null) {
          const full = m[0];
          const matchStart = m.index;
          if (m[2]) {
            const hashOffset = full.indexOf("#");
            const prefix = full.slice(0, hashOffset);
            const tagToken = full.slice(hashOffset);
            if (matchStart > lastIdx || prefix) {
              container.appendChild(document.createTextNode(text.slice(lastIdx, matchStart) + prefix));
            }
            const tagSpan = document.createElement("span");
            tagSpan.className = "at-memo-live-tag";
            tagSpan.textContent = tagToken;
            container.appendChild(tagSpan);
          } else {
            if (matchStart > lastIdx) {
              container.appendChild(document.createTextNode(text.slice(lastIdx, matchStart)));
            }
            const span = document.createElement("span");
            if (full.startsWith("`")) {
              span.className = "at-memo-live-code";
              span.textContent = full;
            } else if (full.startsWith("**")) {
              span.className = "at-memo-live-bold";
              span.textContent = full;
            } else {
              span.className = "at-memo-live-link";
              span.textContent = full;
            }
            container.appendChild(span);
          }
          lastIdx = matchStart + full.length;
        }
        if (lastIdx < text.length) {
          container.appendChild(document.createTextNode(text.slice(lastIdx)));
        }
      };

      const setCaretInEl = (el, atStart = true) => {
        if (!el) return;
        const sel = window.getSelection();
        if (!sel) return;
        const range = document.createRange();
        if (atStart) {
          if (el.firstChild && el.firstChild.nodeType === 3) {
            range.setStart(el.firstChild, 0);
          } else {
            range.setStart(el, 0);
          }
        } else {
          range.selectNodeContents(el);
          range.collapse(false);
        }
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      };

      const createLiveLineEl = (type = "p", text = "", checked = false) => {
        const line = document.createElement("div");
        line.className = "at-memo-live-line";
        line.dataset.lineType = type;
        if (type === "check") {
          line.dataset.checked = checked ? "true" : "false";
          const chkBtn = document.createElement("button");
          chkBtn.type = "button";
          chkBtn.className = `at-memo-live-chk${checked ? " is-checked" : ""}`;
          chkBtn.setAttribute("contenteditable", "false");
          chkBtn.setAttribute("aria-label", checked ? "Uncheck item" : "Check item");
          if (checked) mountAtIcon(chkBtn, "check", { size: 11 });
          chkBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const next = line.dataset.checked !== "true";
            line.dataset.checked = next ? "true" : "false";
            chkBtn.classList.toggle("is-checked", next);
            chkBtn.setAttribute("aria-label", next ? "Uncheck item" : "Check item");
            chkBtn.innerHTML = "";
            if (next) mountAtIcon(chkBtn, "check", { size: 11 });
            serializeLiveToTa();
          });
          line.appendChild(chkBtn);
        } else if (type === "bullet") {
          const dot = document.createElement("span");
          dot.className = "at-memo-live-bullet";
          dot.setAttribute("contenteditable", "false");
          dot.textContent = "•";
          line.appendChild(dot);
        } else if (type === "quote") {
          const bar = document.createElement("span");
          bar.className = "at-memo-live-qbar";
          bar.setAttribute("contenteditable", "false");
          line.appendChild(bar);
        }
        const textSpan = document.createElement("span");
        textSpan.className = "at-memo-live-text";
        appendLiveInlineTokens(textSpan, text);
        line.appendChild(textSpan);
        return line;
      };

      const renderLiveFromMarkdown = (md = "") => {
        const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
        liveEd.innerHTML = "";
        for (const rawLine of lines) {
          let m;
          if ((m = rawLine.match(/^[-*]\s*\[([ xX])\]\s*(.*)$/))) {
            liveEd.appendChild(createLiveLineEl("check", m[2], m[1].toLowerCase() === "x"));
          } else if ((m = rawLine.match(/^[-*]\s+(.*)$/))) {
            liveEd.appendChild(createLiveLineEl("bullet", m[1]));
          } else if ((m = rawLine.match(/^>\s?(.*)$/))) {
            liveEd.appendChild(createLiveLineEl("quote", m[1]));
          } else if ((m = rawLine.match(/^(#{1,3})\s+(.*)$/))) {
            liveEd.appendChild(createLiveLineEl(`h${m[1].length}`, m[2]));
          } else {
            liveEd.appendChild(createLiveLineEl("p", rawLine));
          }
        }
        liveEd.dataset.empty = String(md || "").length === 0 ? "true" : "false";
      };

      const getLineEditableText = (lineEl) => {
        if (!lineEl) return "";
        if (!lineEl.classList?.contains("at-memo-live-line")) {
          return (lineEl.textContent || "").replace(/\u200B/g, "");
        }
        let out = "";
        for (const ch of Array.from(lineEl.childNodes)) {
          if (ch.nodeType === 1 && ch.getAttribute?.("contenteditable") === "false") continue;
          out += ch.textContent || "";
        }
        return out.replace(/\u200B/g, "");
      };

      const serializeLiveToTa = () => {
        const lineEls = Array.from(liveEd.children);
        const out = [];
        for (const el of lineEls) {
          if (!el.classList || !el.classList.contains("at-memo-live-line")) {
            out.push((el.textContent || "").replace(/\u200B/g, ""));
            continue;
          }
          const txt = getLineEditableText(el);
          const lt = el.dataset.lineType || "p";
          if (lt === "check") out.push(`- [${el.dataset.checked === "true" ? "x" : " "}] ${txt}`);
          else if (lt === "bullet") out.push(`- ${txt}`);
          else if (lt === "quote") out.push(`> ${txt}`);
          else if (lt === "h1") out.push(`# ${txt}`);
          else if (lt === "h2") out.push(`## ${txt}`);
          else if (lt === "h3") out.push(`### ${txt}`);
          else out.push(txt);
        }
        const md = out.join("\n");
        _syncingFromLive = true;
        ta.value = md;
        liveEd.dataset.empty = md.length === 0 ? "true" : "false";
        syncComposerPreview();
        _syncingFromLive = false;
      };

      renderLiveFromMarkdown(ta.value);

      const syncComposerPreview = () => {
        const val = ta.value || "";
        composer.toggleClass("is-blank", !val.length);
        this._memoComposerDraft = val;
        ta.style.height = "auto";
        ta.style.height = `${Math.min(280, Math.max(74, ta.scrollHeight))}px`;

        const len = val.trim().length;
        charCountEl.setText(len > 0 ? `${len}` : "");
        previewRow.empty();
        if (len === 0) {
          if (s.memosShowComposerChips !== false) {
            previewRow.hidden = false;
            for (const [chipLbl, snippet] of [
              ["#idea", "#idea "],
              ["#todo", "#todo "],
              ["#keep", "#keep "],
            ]) {
              const qChip = previewRow.createEl("button", {
                cls: "at-memo-smart-chip",
                text: chipLbl,
                attr: { type: "button", title: `Insert ${chipLbl}` },
              });
              qChip.addEventListener("click", () => insertAtCursor(snippet));
            }
          } else {
            previewRow.hidden = true;
          }
          return;
        }
        const liveTags =
          typeof CORE.parseNativeMemosMarkdown === "function"
            ? CORE.parseNativeMemosMarkdown(`## ${todayStr} 00:00 <!-- memo:tmp -->\n${val}`)[0]?.tags || []
            : [];
        const smart =
          typeof CORE.analyzeSmartJot === "function"
            ? CORE.analyzeSmartJot(
                val,
                s.memosSmartTagSuggestions !== false ? tagsSummary : [],
                s.memosSmartDuplicateCheck !== false ? activeMemos : []
              )
            : { suggestedTags: [], similarMemo: null };
        const showSugg = s.memosSmartTagSuggestions !== false ? smart.suggestedTags : [];
        const simMemo = s.memosSmartDuplicateCheck !== false ? smart.similarMemo : null;

        if (liveTags.length === 0 && showSugg.length === 0 && !simMemo) {
          previewRow.hidden = true;
          return;
        }
        previewRow.hidden = false;
        for (const tg of liveTags.slice(0, 8)) {
          previewRow.createSpan({ cls: "at-memo-preview-tag", text: `#${tg}` });
        }
        for (const sug of showSugg.slice(0, 3)) {
          const sBtn = previewRow.createEl("button", {
            cls: "at-memo-suggest-tag",
            text: `+ #${sug}`,
            attr: { type: "button", title: `Add suggested #${sug}` },
          });
          sBtn.addEventListener("click", () => {
            const cur = ta.value || "";
            const needsSpace = cur.length > 0 && !/\s$/.test(cur);
            insertAtCursor(`${needsSpace ? " " : ""}#${sug} `);
          });
        }
        if (simMemo) {
          const dupBtn = previewRow.createEl("button", {
            cls: "at-memo-dup-pill",
            text: `Similar (${simMemo.date})`,
            attr: { type: "button", title: `${simMemo.similarity}% match: ${simMemo.excerpt}` },
          });
          dupBtn.addEventListener("click", () => {
            this.memoDate = simMemo.date;
            this.memoFilter = "all";
            this.render({ preserveScroll: false });
          });
        }
      };

      const getActiveLiveLine = () => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;
        let node = sel.anchorNode;
        while (node && node !== liveEd) {
          if (node.nodeType === 1 && node.classList?.contains("at-memo-live-line")) return node;
          node = node.parentNode;
        }
        return null;
      };

      const styleInlineTokenAtCaret = (textSpan) => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        const node = range.startContainer;
        if (!node || node.nodeType !== 3 || !textSpan.contains(node)) return;
        const val = node.nodeValue || "";
        const off = range.startOffset;
        const before = val.slice(0, off);
        const after = val.slice(off);
        let m;
        let clsName = "";
        let prefix = "";
        let token = "";
        let trail = "";
        if ((m = before.match(/^(.*?)(^|[\s([{"'])(#[^\s#.,;:!?()[\]{}"'`]+)(\s)$/))) {
          prefix = m[1] + m[2];
          token = m[3];
          trail = m[4];
          clsName = "at-memo-live-tag";
        } else if ((m = before.match(/^(.*?)(\*\*[^*\n]+\*\*)$/))) {
          prefix = m[1];
          token = m[2];
          clsName = "at-memo-live-bold";
        } else if ((m = before.match(/^(.*?)(`[^`\n]+`)$/))) {
          prefix = m[1];
          token = m[2];
          clsName = "at-memo-live-code";
        } else if ((m = before.match(/^(.*?)(\[\[[^\]\n]+\]\])$/))) {
          prefix = m[1];
          token = m[2];
          clsName = "at-memo-live-link";
        }
        if (!clsName) return;

        const parent = node.parentNode;
        const frag = document.createDocumentFragment();
        if (prefix) frag.appendChild(document.createTextNode(prefix));
        const span = document.createElement("span");
        span.className = clsName;
        span.textContent = token;
        frag.appendChild(span);
        const afterNode = document.createTextNode(trail + after);
        frag.appendChild(afterNode);
        parent.replaceChild(frag, node);

        const nextRange = document.createRange();
        nextRange.setStart(afterNode, trail.length);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
      };

      liveEd.addEventListener("input", () => {
        // Normalize bare text/div nodes if user typed into empty editor
        for (const child of Array.from(liveEd.childNodes)) {
          if (child.nodeType === 3) {
            const txt = child.nodeValue || "";
            const lineEl = createLiveLineEl("p", txt);
            liveEd.replaceChild(lineEl, child);
            setCaretInEl(lineEl.querySelector(".at-memo-live-text"), false);
          } else if (child.nodeType === 1 && !child.classList.contains("at-memo-live-line")) {
            const txt = (child.textContent || "").replace(/\u200B/g, "");
            const lineEl = createLiveLineEl("p", txt);
            liveEd.replaceChild(lineEl, child);
            setCaretInEl(lineEl.querySelector(".at-memo-live-text"), false);
          }
        }
        if (liveEd.children.length === 0) {
          liveEd.appendChild(createLiveLineEl("p", ""));
        }

        const curLine = getActiveLiveLine();
        if (curLine) {
          let textSpan = curLine.querySelector(".at-memo-live-text");
          if (!textSpan) {
            textSpan = document.createElement("span");
            textSpan.className = "at-memo-live-text";
            curLine.appendChild(textSpan);
          }
          // Pull any stray text nodes typed directly into curLine into textSpan
          let movedStray = false;
          for (const ch of Array.from(curLine.childNodes)) {
            if (ch === textSpan) continue;
            if (ch.nodeType === 1 && ch.getAttribute?.("contenteditable") === "false") continue;
            if (ch.nodeType === 3 && (ch.nodeValue || "").length > 0) {
              textSpan.appendChild(ch);
              movedStray = true;
            }
          }
          if (movedStray) setCaretInEl(textSpan, false);

          const rawTxt = getLineEditableText(curLine);
          if ((curLine.dataset.lineType || "p") === "p") {
            let m;
            let nextLine = null;
            if ((m = rawTxt.match(/^(?:[-*]\s*\[([ xX]?)\]|\[([ xX]?)\])\s(.*)$/))) {
              nextLine = createLiveLineEl("check", m[3], (m[1] || m[2] || "").toLowerCase() === "x");
            } else if ((m = rawTxt.match(/^[-*]\s(.*)$/))) {
              nextLine = createLiveLineEl("bullet", m[1]);
            } else if ((m = rawTxt.match(/^>\s(.*)$/))) {
              nextLine = createLiveLineEl("quote", m[1]);
            } else if ((m = rawTxt.match(/^(#{1,3})\s(.*)$/))) {
              nextLine = createLiveLineEl(`h${m[1].length}`, m[2]);
            }
            if (nextLine) {
              liveEd.replaceChild(nextLine, curLine);
              setCaretInEl(nextLine.querySelector(".at-memo-live-text"), true);
            } else if (textSpan) {
              styleInlineTokenAtCaret(textSpan);
            }
          } else if (textSpan) {
            styleInlineTokenAtCaret(textSpan);
          }
        }
        serializeLiveToTa();
      });

      liveEd.addEventListener("keydown", (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          commitNewMemo();
          return;
        }
        const curLine = getActiveLiveLine();
        if (!curLine) return;
        const lt = curLine.dataset.lineType || "p";
        const textSpan = curLine.querySelector(".at-memo-live-text");
        const txt = getLineEditableText(curLine);

        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          if ((lt === "check" || lt === "bullet") && txt.trim() === "") {
            const pLine = createLiveLineEl("p", "");
            liveEd.replaceChild(pLine, curLine);
            setCaretInEl(pLine.querySelector(".at-memo-live-text"), true);
            serializeLiveToTa();
            return;
          }
          // Split text at caret if caret is inside textSpan
          let beforeTxt = txt;
          let afterTxt = "";
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && textSpan && textSpan.contains(sel.anchorNode)) {
            const range = sel.getRangeAt(0);
            const pre = document.createRange();
            pre.selectNodeContents(textSpan);
            pre.setEnd(range.startContainer, range.startOffset);
            const splitPos = pre.toString().replace(/\u200B/g, "").length;
            beforeTxt = txt.slice(0, splitPos);
            afterTxt = txt.slice(splitPos);
            if (afterTxt.length > 0) {
              textSpan.innerHTML = "";
              appendLiveInlineTokens(textSpan, beforeTxt);
            }
          }
          const nextType = lt === "check" || lt === "bullet" ? lt : "p";
          const newLine = createLiveLineEl(nextType, afterTxt, false);
          if (curLine.nextSibling) liveEd.insertBefore(newLine, curLine.nextSibling);
          else liveEd.appendChild(newLine);
          setCaretInEl(newLine.querySelector(".at-memo-live-text"), true);
          serializeLiveToTa();
          return;
        }

        if (e.key === "Backspace" && lt !== "p") {
          const sel = window.getSelection();
          if (sel && sel.isCollapsed && textSpan) {
            const range = sel.getRangeAt(0);
            const preRange = document.createRange();
            preRange.selectNodeContents(textSpan);
            preRange.setEnd(range.startContainer, range.startOffset);
            if (preRange.toString().length === 0) {
              e.preventDefault();
              const pLine = createLiveLineEl("p", txt);
              liveEd.replaceChild(pLine, curLine);
              setCaretInEl(pLine.querySelector(".at-memo-live-text"), true);
              serializeLiveToTa();
            }
          }
        }
      });

      const insertAtCursor = (snippet, ensureNewLine = false) => {
        if (s.memosLiveComposer !== false && !liveEd.classList.contains("is-hidden")) {
          if (snippet === "- [ ] ") {
            const curLine = getActiveLiveLine() || liveEd.lastElementChild;
            if (curLine && curLine.classList?.contains("at-memo-live-line")) {
              const tSpan = curLine.querySelector(".at-memo-live-text");
              const curTxt = ((tSpan ? tSpan.textContent : "") || "").replace(/\u200B/g, "");
              if ((curLine.dataset.lineType || "p") === "p" && curTxt.trim() === "") {
                const chkLine = createLiveLineEl("check", "", false);
                liveEd.replaceChild(chkLine, curLine);
                liveEd.focus();
                setCaretInEl(chkLine.querySelector(".at-memo-live-text"), true);
                serializeLiveToTa();
                return;
              }
              const chkLine = createLiveLineEl("check", "", false);
              if (curLine.nextSibling) liveEd.insertBefore(chkLine, curLine.nextSibling);
              else liveEd.appendChild(chkLine);
              liveEd.focus();
              setCaretInEl(chkLine.querySelector(".at-memo-live-text"), true);
              serializeLiveToTa();
              return;
            }
          }
          let curLine = getActiveLiveLine() || liveEd.lastElementChild;
          if (!curLine || !curLine.classList?.contains("at-memo-live-line")) {
            curLine = createLiveLineEl("p", "");
            liveEd.appendChild(curLine);
          }
          const tSpan = curLine.querySelector(".at-memo-live-text");
          if (tSpan) {
            const curTxt = (tSpan.textContent || "").replace(/\u200B/g, "");
            const nextTxt = `${curTxt}${snippet}`;
            tSpan.innerHTML = "";
            appendLiveInlineTokens(tSpan, nextTxt);
            liveEd.focus();
            setCaretInEl(tSpan, false);
            serializeLiveToTa();
            return;
          }
        }

        const start = ta.selectionStart ?? ta.value.length;
        const end = ta.selectionEnd ?? start;
        const before = ta.value.slice(0, start);
        const after = ta.value.slice(end);
        const prefix = ensureNewLine && before.length > 0 && !before.endsWith("\n") ? "\n" : "";
        const inserted = `${prefix}${snippet}`;
        ta.value = `${before}${inserted}${after}`;
        const caret = start + inserted.length;
        ta.focus();
        ta.setSelectionRange(caret, caret);
        syncComposerPreview();
      };

      const tagToolBtn = tools.createEl("button", {
        cls: "at-memo-tool-btn",
        attr: { type: "button", "data-composer-action": "tag", title: "Insert #tag" },
      });
      setAtButtonContent(tagToolBtn, "tag", "#Tag", { size: 12 });
      tagToolBtn.addEventListener("click", () => {
        const cur = ta.value || "";
        const start = ta.selectionStart ?? cur.length;
        const needsSpace = start > 0 && !/\s$/.test(cur.slice(0, start));
        insertAtCursor(needsSpace ? " #" : "#");
      });

      const chkToolBtn = tools.createEl("button", {
        cls: "at-memo-tool-btn",
        attr: { type: "button", "data-composer-action": "checklist", title: "Insert checklist item" },
      });
      setAtButtonContent(chkToolBtn, "select-check", "Checklist", { size: 12 });
      chkToolBtn.addEventListener("click", () => {
        insertAtCursor("- [ ] ", true);
      });

      const memoAccept = "image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.json,.zip,.epub";
      const fileInput = tools.createEl("input", {
        cls: "at-memo-file-input",
        type: "file",
        attr: {
          accept: memoAccept,
          multiple: "multiple",
          "aria-label": "Attach files to jot",
        },
      });
      fileInput.addEventListener("change", async () => {
        const picked = Array.from(fileInput.files || []);
        fileInput.value = "";
        if (picked.length > 0) {
          await this.attachMediaFilesToMemoComposer(picked, ta, syncComposerPreview, renderLiveFromMarkdown);
        }
      });

      const attachToolBtn = tools.createEl("button", {
        cls: "at-memo-tool-btn",
        attr: { type: "button", "data-composer-action": "attach", title: "Attach image, PDF, or file" },
      });
      setAtButtonContent(attachToolBtn, "paperclip", "Attach", { size: 12 });
      attachToolBtn.addEventListener("click", async () => {
        if (typeof this.plugin?.pickLocalFiles === "function") {
          const picked = await this.plugin.pickLocalFiles({ multiple: true });
          if (picked.length > 0) {
            await this.attachMediaFilesToMemoComposer(picked, ta, syncComposerPreview, renderLiveFromMarkdown);
          }
        } else {
          fileInput.click();
        }
      });

      // Drag-and-drop & clipboard file paste onto the Jots composer
      composer.addEventListener("dragover", (e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          composer.addClass("is-drag-attach");
        }
      });
      composer.addEventListener("dragleave", (e) => {
        if (!composer.contains(e.relatedTarget)) composer.removeClass("is-drag-attach");
      });
      composer.addEventListener("drop", async (e) => {
        composer.removeClass("is-drag-attach");
        const dropped = Array.from(e.dataTransfer?.files || []);
        if (dropped.length > 0) {
          e.preventDefault();
          await this.attachMediaFilesToMemoComposer(dropped, ta, syncComposerPreview, renderLiveFromMarkdown);
        }
      });
      composer.addEventListener("paste", async (e) => {
        const pastedFiles = Array.from(e.clipboardData?.files || []);
        if (pastedFiles.length > 0) {
          e.preventDefault();
          await this.attachMediaFilesToMemoComposer(pastedFiles, ta, syncComposerPreview, renderLiveFromMarkdown);
        }
      });

      const pinToolBtn = tools.createEl("button", {
        cls: `at-memo-tool-btn${this._memoDraftPinned ? " active" : ""}`,
        attr: {
          type: "button",
          "data-composer-action": "pin",
          "aria-pressed": this._memoDraftPinned ? "true" : "false",
          title: "Pin new jot",
        },
      });
      setAtButtonContent(pinToolBtn, "pin", "Pin", { size: 12, accent: Boolean(this._memoDraftPinned) });
      pinToolBtn.addEventListener("click", () => {
        this._memoDraftPinned = !this._memoDraftPinned;
        pinToolBtn.toggleClass("active", this._memoDraftPinned);
        pinToolBtn.setAttribute("aria-pressed", this._memoDraftPinned ? "true" : "false");
        setAtButtonContent(pinToolBtn, "pin", "Pin", { size: 12, accent: Boolean(this._memoDraftPinned) });
      });

      const liveToggleBtn = tools.createEl("button", {
        cls: `at-memo-tool-btn${isLiveMode ? " active" : ""}`,
        attr: {
          type: "button",
          "data-composer-action": "live-toggle",
          "aria-pressed": isLiveMode ? "true" : "false",
          title: isLiveMode ? "Live visual rendering (click for raw Markdown)" : "Raw Markdown (click for live visual rendering)",
        },
      });
      setAtButtonContent(liveToggleBtn, isLiveMode ? "type-live" : "code-md", isLiveMode ? "Live" : "MD", { size: 11.5, accent: isLiveMode });
      liveToggleBtn.addEventListener("click", async () => {
        const nextLive = !(s.memosLiveComposer !== false);
        s.memosLiveComposer = nextLive;
        await this.plugin.saveSettings?.();
        ta.classList.toggle("is-live-backed", nextLive);
        liveEd.classList.toggle("is-hidden", !nextLive);
        liveToggleBtn.classList.toggle("active", nextLive);
        liveToggleBtn.setAttribute("aria-pressed", nextLive ? "true" : "false");
        setAtButtonContent(liveToggleBtn, nextLive ? "type-live" : "code-md", nextLive ? "Live" : "MD", { size: 11.5, accent: nextLive });
        if (nextLive) {
          renderLiveFromMarkdown(ta.value);
          liveEd.focus();
          setCaretInEl(liveEd.lastElementChild?.querySelector(".at-memo-live-text"), false);
        } else {
          ta.focus();
        }
      });

      const modEnterLbl = typeof AT_MOD_PLUS !== "undefined" ? `${AT_MOD_PLUS}Enter` : "Ctrl+Enter";
      const postBtn = submitWrap.createEl("button", {
        cls: "at-action-btn accent at-memo-post-btn",
        attr: {
          type: "button",
          "data-memo-action": "post",
          title: `Post jot (${modEnterLbl})`,
        },
      });
      setAtButtonContent(postBtn, "plus", "Post Jot", { size: 12.5 });

      const commitNewMemo = async () => {
        const val = ta.value.trim();
        if (!val) {
          if (s.memosLiveComposer !== false) liveEd.focus();
          else ta.focus();
          return;
        }
        const pinned = Boolean(this._memoDraftPinned);
        ta.value = "";
        renderLiveFromMarkdown("");
        syncComposerPreview();
        await this.createNativeMemo(val, { pinned });
      };

      postBtn.addEventListener("click", commitNewMemo);
      ta.addEventListener("input", () => {
        if (!_syncingFromLive) renderLiveFromMarkdown(ta.value);
        syncComposerPreview();
      });
      ta.addEventListener("keydown", (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          commitNewMemo();
        }
      });
      syncComposerPreview();

      // 3B. RICH NATIVE MEMO FEED
      const feed = mainCol.createDiv({
        cls: `at-memo-feed${this.memoDensity === "compact" ? " is-compact" : ""}`,
        attr: {
          "data-at-memos-layout": activeMemoLayout,
          "data-at-card-style": activeCardStyle,
        },
      });

      if (filteredMemos.length === 0) {
        const emp = feed.createDiv({ cls: "at-panel at-memo-empty" });
        emp.createEl("h4", {
          cls: "at-panel-title",
          text: isFiltered ? "No matching jots" : "No jots yet",
        });
        const empActs = emp.createDiv({ cls: "at-top-actions" });
        if (isFiltered) {
          const clrB = empActs.createEl("button", {
            cls: "at-action-btn accent",
            text: "Clear Filters",
            attr: { type: "button" },
          });
          clrB.addEventListener("click", () => {
            this.memoQuery = "";
            this.memoTag = "";
            this.memoDate = "";
            this.memoFilter = "all";
            this.render({ preserveScroll: false });
          });
        } else {
          const startB = empActs.createEl("button", {
            cls: "at-action-btn accent",
            text: "Write First Jot",
            attr: { type: "button" },
          });
          startB.addEventListener("click", () => ta.focus());
        }
      } else {
        const visibleLimit = Math.max(40, Number(this._memoLimit) || 40);
        const visibleMemos = filteredMemos.slice(0, visibleLimit);

        for (const m of visibleMemos) {
          const isEditing = this._editingMemoId === m.id;
          const pendingPromo = this._getPendingMemoPromosMap().get(m.id) || null;
          const isPulsed = Boolean(this._pulseMemoId && this._pulseMemoId === m.id);
          if (isPulsed) this._pulseMemoId = "";
          const cardCls = [
            "at-memo-card",
            m.pinned ? "is-pinned" : "",
            m.archived ? "is-archived" : "",
            isEditing ? "is-editing" : "",
            pendingPromo ? "is-promoting" : "",
            isPulsed ? "at-pulse-copper" : "",
          ]
            .filter(Boolean)
            .join(" ");

          const card = feed.createDiv({
            cls: cardCls,
            attr: { "data-memo-id": m.id },
          });

          if (activeMemoLayout === "journal") {
            const railStamp = this._formatMemoJournalRailStamp(m, todayStr);
            const jRail = card.createDiv({ cls: "at-memo-journal-rail", attr: { "aria-hidden": "true" } });
            jRail.createSpan({ cls: "at-memo-journal-node" });
            const jStamp = jRail.createDiv({ cls: "at-memo-journal-stamp" });
            jStamp.createSpan({ cls: "at-memo-journal-date", text: railStamp.dateLbl });
            if (railStamp.timeLbl) {
              jStamp.createSpan({ cls: "at-memo-journal-time", text: railStamp.timeLbl });
            }
          }

          if (pendingPromo) {
            const remMs = Math.max(200, pendingPromo.expiresAt - Date.now());
            const banner = card.createDiv({
              cls: "at-memo-promo-banner",
              attr: { role: "status", "aria-live": "polite" },
            });
            const bLeft = banner.createDiv({ cls: "at-memo-promo-left" });
            mountAtIcon(bLeft, "task", { size: 13, accent: true });
            const cdSpan = bLeft.createSpan({
              cls: "at-memo-promo-cd",
              attr: { "data-memo-promo-countdown": "true" },
              text: `Moving to Tasks in ${Math.max(1, Math.ceil(remMs / 1000))}s…`,
            });
            const bRight = banner.createDiv({ cls: "at-memo-promo-acts" });
            const nowBtn = bRight.createEl("button", {
              cls: "at-sec-link at-memo-promo-now",
              text: "Move now",
              attr: { type: "button", "data-memo-action": "commit-promo" },
            });
            nowBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              pendingPromo.toastHandle?.close?.();
              pendingPromo.commitNow?.();
            });
            const cancelBtn = bRight.createEl("button", {
              cls: "at-mini-btn active at-memo-promo-cancel",
              text: "Cancel",
              attr: { type: "button", "data-memo-action": "cancel-promo" },
            });
            cancelBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              pendingPromo.toastHandle?.close?.();
              pendingPromo.cancel?.();
            });
            const progBar = banner.createDiv({ cls: "at-memo-promo-bar" });
            progBar.style.setProperty("--at-promo-ms", `${remMs}ms`);
            const tickId = setInterval(() => {
              if (!cdSpan.isConnected || pendingPromo.cancelled || pendingPromo.finalized) {
                clearInterval(tickId);
                return;
              }
              const leftS = Math.max(1, Math.ceil((pendingPromo.expiresAt - Date.now()) / 1000));
              cdSpan.textContent = `Moving to Tasks in ${leftS}s…`;
            }, 250);
            this._registerCleanup?.(() => clearInterval(tickId));
          } else if (agendaEnabled && this._pendingPromoAskIds?.has(m.id)) {
            const askBanner = card.createDiv({
              cls: "at-memo-promo-banner is-ask",
              attr: { role: "status", "aria-live": "polite" },
            });
            const aLeft = askBanner.createDiv({ cls: "at-memo-promo-left" });
            mountAtIcon(aLeft, "task", { size: 13, accent: true });
            aLeft.createSpan({
              cls: "at-memo-promo-cd",
              text: m.checklistTotal > 0 ? "Checklist detected — promote to Task?" : "Task detected — promote to Task?",
            });
            const aRight = askBanner.createDiv({ cls: "at-memo-promo-acts" });
            const promBtn = aRight.createEl("button", {
              cls: "at-sec-link at-memo-promo-now",
              text: "Promote",
              attr: { type: "button", "data-memo-action": "accept-promo-ask" },
            });
            promBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              this._pendingPromoAskIds?.delete(m.id);
              this.promoteMemoToNativeTask(m);
            });
            const keepBtn = aRight.createEl("button", {
              cls: "at-mini-btn at-memo-promo-cancel",
              text: "Keep as Jot",
              attr: { type: "button", "data-memo-action": "dismiss-promo-ask" },
            });
            keepBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              this._pendingPromoAskIds?.delete(m.id);
              askBanner.remove();
            });
          }

          // Card Header: ONE compact single line — quiet timestamp + pin dot on left, sleek animated action capsule on right
          const ch = card.createDiv({ cls: "at-memo-head" });
          const chLeft = ch.createDiv({ cls: "at-memo-head-left" });

          if (m.pinned) {
            chLeft.createSpan({
              cls: "at-memo-pin-dot",
              attr: { title: "Pinned", "aria-label": "Pinned" },
            });
          }

          const tsBtn = chLeft.createEl("button", {
            cls: "at-memo-ts",
            text: this._formatMemoTimestamp(m.timestamp),
            attr: {
              type: "button",
              title: `${m.timestamp} · Filter by ${m.date}`,
            },
          });
          tsBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.memoDate = this.memoDate === m.date ? "" : m.date;
            this.render({ preserveScroll: false });
          });

          if (m.checklistTotal > 0) {
            const allDone = m.checklistDone >= m.checklistTotal;
            const chkPill = chLeft.createSpan({
              cls: `at-memo-chk-pill${allDone ? " is-done" : ""}`,
              attr: { title: `${m.checklistDone} of ${m.checklistTotal} done` },
            });
            mountAtIcon(chkPill, "select-check", { size: 10.5, accent: allDone });
            chkPill.createSpan({ text: `${m.checklistDone}/${m.checklistTotal}` });
          }

          const expInfo = autoDeleteEnabled ? autoEval.byId?.get(m.id) : null;
          if (expInfo && !expInfo.protected && (expInfo.expired || expInfo.expiringSoon)) {
            const expBtn = chLeft.createEl("button", {
              cls: `at-memo-exp-pill${expInfo.expired ? " is-expired" : ""}`,
              text: expInfo.expired ? "Expired · Keep?" : `${expInfo.daysRemaining}d · Keep?`,
              attr: { type: "button", title: "Click to pin & protect from auto-delete" },
            });
            expBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              this.updateNativeMemo(m, { pinned: true }, { sound: "click", notice: "Pinned & protected from auto-delete" });
            });
          }

          const primaryAct = this._resolveMemoPrimaryAction(m, agendaEnabled);
          const acts = ch.createDiv({
            cls: "at-memo-card-actions",
            attr: { role: "toolbar", "aria-label": "Jot actions" },
          });

          const revealCapsule = acts.createDiv({ cls: "at-memo-reveal-capsule" });

          const runPrimary = () => {
            this._closeMemoCardMenu();
            if (primaryAct.kind === "task") {
              this.promoteMemoToNativeTask(m);
            } else if (primaryAct.kind === "note") {
              this.promoteMemoToVaultNote(m);
            } else {
              this._editingMemoId = isEditing ? "" : m.id;
              this.render({ preserveScroll: true });
            }
          };

          const primaryBtn = revealCapsule.createEl("button", {
            cls: `at-memo-act-btn is-smart-primary is-kind-${primaryAct.kind}${primaryAct.kind === "edit" && isEditing ? " active" : ""}`,
            attr: {
              type: "button",
              title: primaryAct.title,
              "aria-label": primaryAct.title,
              "data-memo-action": primaryAct.actionName,
            },
          });
          mountAtIcon(primaryBtn, primaryAct.icon, {
            size: 11.5,
            accent: primaryAct.kind === "task",
          });
          primaryBtn.createSpan({ cls: "at-memo-act-lbl", text: primaryAct.label });
          primaryBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            runPrimary();
          });

          const pinBtn = revealCapsule.createEl("button", {
            cls: `at-memo-act-btn is-icon-only is-pin${m.pinned ? " active" : ""}`,
            attr: {
              type: "button",
              title: m.pinned ? "Unpin jot" : "Pin jot",
              "aria-label": m.pinned ? "Unpin jot" : "Pin jot",
              "aria-pressed": m.pinned ? "true" : "false",
              "data-memo-action": "pin",
            },
          });
          mountAtIcon(pinBtn, "pin", { size: 12, accent: Boolean(m.pinned) });
          pinBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this._closeMemoCardMenu();
            this.updateNativeMemo(
              m,
              { pinned: !m.pinned },
              { sound: "click", notice: m.pinned ? "Unpinned" : "Pinned to top" }
            );
          });

          const moreBtn = acts.createEl("button", {
            cls: "at-memo-act-btn is-icon-only is-more",
            attr: {
              type: "button",
              title: "More actions",
              "aria-label": "More jot actions",
              "aria-haspopup": "menu",
              "aria-expanded": "false",
              "data-memo-action": "more",
            },
          });
          mountAtIcon(moreBtn, "more", { size: 13.5 });
          moreBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this._openMemoCardMenu(moreBtn, card, m, {
              agendaEnabled,
              isEditing,
              primaryKind: primaryAct.kind,
            });
          });

          // Card Body or Inline Editor
          if (isEditing) {
            const editWrap = card.createDiv({ cls: "at-memo-edit-wrap" });
            const editTa = editWrap.createEl("textarea", {
              cls: "at-ed-textarea at-memo-ta",
              attr: { rows: "4", "aria-label": "Edit jot" },
            });
            editTa.value = m.body || "";

            const editRow = editWrap.createDiv({ cls: "at-memo-edit-foot" });
            const cancelB = editRow.createEl("button", {
              cls: "at-mini-btn ghost",
              text: "Cancel",
              attr: { type: "button", "data-memo-action": "cancel-edit" },
            });
            const saveB = editRow.createEl("button", {
              cls: "at-action-btn accent at-memo-save-btn",
              attr: { type: "button", "data-memo-action": "save-edit" },
            });
            setAtButtonContent(saveB, "check", "Save", { size: 12 });

            const commitEdit = async () => {
              const nextVal = editTa.value.trim();
              if (!nextVal) {
                new Notice("Jot cannot be empty.");
                return;
              }
              await this.updateNativeMemo(
                m,
                { body: nextVal },
                { closeEdit: true, sound: "click", undoLabel: "Jot updated" }
              );
            };
            cancelB.addEventListener("click", () => {
              this._editingMemoId = "";
              this.render({ preserveScroll: true });
            });
            saveB.addEventListener("click", commitEdit);
            editTa.addEventListener("keydown", (e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                commitEdit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                this._editingMemoId = "";
                this.render({ preserveScroll: true });
              }
            });
            setTimeout(() => {
              if (editTa.isConnected) {
                editTa.focus();
                editTa.setSelectionRange(editTa.value.length, editTa.value.length);
              }
            }, 15);
          } else {
            const bodyEl = card.createDiv({ cls: "at-memo-body is-editable-body" });
            const isGrid = activeMemoLayout === "cards";
            const content = isGrid ? bodyEl.createDiv({ cls: "at-memo-preview" }) : bodyEl;
            this._renderMemoBodyDom(content, m);
            const edit = () => {
              this._closeMemoCardMenu();
              this._editingMemoId = m.id;
              this.render({ preserveScroll: true });
            };
            const read = () => {
              const dialog = new Modal(this.app);
              dialog.setTitle("Jot");
              const full = dialog.contentEl.createDiv({ cls: "at-memo-reader" });
              this._renderMemoBodyDom(full, m);
              dialog.contentEl.createEl("button", { text: "Edit jot" }).onclick = () => {
                dialog.close();
                edit();
              };
              dialog.open();
            };
            if (isGrid) {
              const more = card.createEl("button", { cls: "at-memo-read-more", text: "Continue reading" });
              more.hidden = true;
              more.onclick = read;
              const observer = new ResizeObserver(() => {
                const clipped = bodyEl.scrollHeight > bodyEl.clientHeight + 1;
                more.hidden = !clipped;
                bodyEl.classList.toggle("is-truncated", clipped);
              });
              observer.observe(content);
              observer.observe(bodyEl);
            }
            this._renderMemoMediaGrid(card, m);

            const interactiveBodySel =
              "button, a, input, textarea, select, label, pre, code, .at-memo-check-box, .at-memo-inline-tag, .at-memo-wikilink, .at-memo-link, .at-memo-media-tile";
            const openBody = (ev) => {
              if (ev.defaultPrevented || ev.button !== 0) return;
              if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
              const sel = typeof window !== "undefined" ? window.getSelection?.() : null;
              if (sel && !sel.isCollapsed && String(sel.toString() || "").trim().length > 0) return;
              const t = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;
              if (t && t.closest(interactiveBodySel)) return;
              if (bodyEl.classList.contains("is-truncated")) read();
              else edit();
            };
            bodyEl.addEventListener("click", openBody);
            card.addEventListener("dblclick", (ev) => {
              const t = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;
              if (t && t.closest(`.at-memo-head, .at-memo-foot, .at-memo-promo-banner, ${interactiveBodySel}`)) return;
              if (bodyEl.classList.contains("is-truncated")) read();
              else edit();
            });
          }

          // Card Footer: deduplicated #tag pills (omit tags already rendered inline in the body!) + Calendar → + file link
          const renderedInlineTags = new Set(
            Array.from(card.querySelectorAll(".at-memo-body .at-memo-inline-tag"))
              .map((el) => String(el.textContent || "").replace(/^#/, "").trim().toLowerCase())
              .filter(Boolean)
          );
          const footerTags = (Array.isArray(m.tags) ? m.tags : [])
            .filter((tg) => {
              const norm = String(tg || "").replace(/^#/, "").trim().toLowerCase();
              return norm && !renderedInlineTags.has(norm);
            })
            .slice(0, 8);
          const hasFooterRight = Boolean((agendaEnabled && m.date) || m.filePath);
          if (footerTags.length > 0 || hasFooterRight) {
            const foot = card.createDiv({ cls: "at-memo-foot" });
            const tagsWrap = foot.createDiv({ cls: "at-memo-tags" });
            for (const tg of footerTags) {
              const isTagAct = String(this.memoTag || "").toLowerCase() === String(tg).toLowerCase();
              const tb = tagsWrap.createEl("button", {
                cls: `at-memo-tag${isTagAct ? " active" : ""}`,
                text: `#${tg}`,
                attr: {
                  type: "button",
                  "data-memo-tag": tg,
                  title: `Filter by #${tg}`,
                },
              });
              tb.addEventListener("click", () => {
                this.memoTag = isTagAct ? "" : tg;
                this.render({ preserveScroll: false });
              });
            }
            const footRight = foot.createDiv({ cls: "at-memo-foot-right" });
            if (agendaEnabled && m.date) {
              const cardCalBtn = footRight.createEl("button", {
                cls: "at-memo-cal-jump is-card",
                attr: {
                  type: "button",
                  "data-action": "open-memo-date-calendar",
                  "data-memo-date": m.date,
                  title: `Open ${m.date} in Calendar`,
                },
              });
              setAtButtonContent(cardCalBtn, "arrow-right", "Calendar", { iconPos: "right", size: 10.5 });
              cardCalBtn.addEventListener("click", () => this.openMemoDateInCalendar(m.date));
            }
            if (m.filePath) {
              const fname = m.filePath.split("/").pop() || m.filePath;
              const fBtn = footRight.createEl("button", {
                cls: "at-memo-file-link",
                text: fname,
                attr: { type: "button", title: `Open ${m.filePath}` },
              });
              fBtn.addEventListener("click", () => this.openPath(m.filePath, true));
            }
          }
        }

        if (filteredMemos.length > visibleMemos.length) {
          const rem = filteredMemos.length - visibleMemos.length;
          const moreWrap = feed.createDiv({ cls: "at-memo-load-more-wrap" });
          const moreBtn = moreWrap.createEl("button", {
            cls: "at-action-btn",
            text: `Load more (${rem})`,
            attr: { type: "button" },
          });
          moreBtn.addEventListener("click", () => {
            this._memoLimit = visibleLimit + 40;
            this.render({ preserveScroll: true });
          });
        }
      }

      // 4. RIGHT SIDEBAR RAIL
      const rail = grid.createEl("aside", { cls: "at-memo-rail" });

      // 4A. STATS STRIP
      const statsStrip = rail.createDiv({ cls: "at-memo-stats" });
      const addStat = (val, label) => {
        const box = statsStrip.createDiv({ cls: "at-memo-stat" });
        box.createEl("strong", { cls: "at-memo-stat-val", text: String(val) });
        box.createSpan({ cls: "at-memo-stat-lbl", text: label });
      };
      addStat(heatmap.totalMemos, "Jots");
      addStat(heatmap.activeDays, "Days");
      addStat(`${heatmap.streakDays}d`, "Streak");

      // 4B. 12-WEEK ACTIVITY HEATMAP
      const hmPanel = rail.createDiv({ cls: "at-memo-rail-card at-memo-heatmap-panel" });
      const hmHead = hmPanel.createDiv({ cls: "at-memo-rail-head" });
      hmHead.createSpan({ cls: "at-panel-meta", text: "ACTIVITY" });
      if (this.memoDate) {
        const hmClear = hmHead.createEl("button", {
          cls: "at-memo-rail-clear",
          text: `${this.memoDate} ×`,
          attr: { type: "button", title: "Clear active day filter" },
        });
        hmClear.addEventListener("click", () => {
          this.memoDate = "";
          this.render({ preserveScroll: false });
        });
      } else {
        hmHead.createSpan({ cls: "at-panel-meta", text: `${heatmap.weeks}w` });
      }

      const hmGrid = hmPanel.createDiv({
        cls: "at-memo-heatmap",
        attr: { role: "grid", "aria-label": "12-week jot activity heatmap" },
      });
      for (const day of heatmap.days) {
        const isSel = this.memoDate === day.date;
        const isToday = day.date === todayStr;
        const cell = hmGrid.createEl("button", {
          cls: `at-memo-hm-cell${isSel ? " is-selected" : ""}${isToday ? " is-today" : ""}${day.count > 0 ? " has-memos" : ""}`,
          attr: {
            type: "button",
            "data-date": day.date,
            "data-count": String(day.count),
            "data-level": String(day.level),
            "aria-pressed": isSel ? "true" : "false",
            "aria-label": `${day.date}: ${day.count} jot${day.count === 1 ? "" : "s"}`,
            title: `${day.date} · ${day.count} jot${day.count === 1 ? "" : "s"}`,
          },
        });
        cell.addEventListener("click", () => {
          if (day.count === 0 && !isSel) return;
          this.memoDate = isSel ? "" : day.date;
          if (this.memoFilter === "archived") this.memoFilter = "all";
          this.plugin.playSound?.("click");
          this.render({ preserveScroll: false });
        });
      }

      const hmLegend = hmPanel.createDiv({ cls: "at-memo-hm-legend" });
      hmLegend.createSpan({ text: "Less" });
      const swWrap = hmLegend.createDiv({ cls: "at-memo-hm-swatches", attr: { "aria-hidden": "true" } });
      for (let lv = 0; lv <= 4; lv++) {
        swWrap.createSpan({ cls: "at-memo-hm-swatch", attr: { "data-level": String(lv) } });
      }
      hmLegend.createSpan({ text: "More" });

      if (agendaEnabled && this.memoDate) {
        const selDate = this.memoDate;
        const sched = this._formatDateScheduleSummary(data, selDate);
        const dayBar = hmPanel.createDiv({ cls: "at-memo-hm-day-bar" });
        dayBar.createSpan({
          cls: "at-memo-hm-day-meta",
          text: sched.label,
        });
        const railCalBtn = dayBar.createEl("button", {
          cls: "at-memo-cal-jump is-rail",
          attr: {
            type: "button",
            "data-action": "open-memo-date-calendar",
            "data-memo-date": selDate,
            title: `Open ${selDate} in Calendar`,
          },
        });
        setAtButtonContent(railCalBtn, "arrow-right", "Calendar", { iconPos: "right", size: 10.5 });
        railCalBtn.addEventListener("click", () => this.openMemoDateInCalendar(selDate));
      }

      // 4C. DAILY RESURFACE / FLASHBACK CARD (hidden when < 2 active memos or disabled)
      if (s.memosShowFlashback !== false && activeMemos.length >= 2) {
        const pastPool = activeMemos.filter((m) => m.date !== todayStr);
        const resurfacePool = pastPool.length > 0 ? pastPool : activeMemos;
        const daySeed = Number(todayStr.replace(/-/g, "")) || 1;
        const pickIdx = Math.abs(daySeed + (Number(this._memoReviewSeed) || 0)) % resurfacePool.length;
        const picked = resurfacePool[pickIdx];

        if (picked) {
          const resCard = rail.createDiv({ cls: "at-memo-rail-card at-memo-resurface" });
          const resHead = resCard.createDiv({ cls: "at-memo-rail-head" });
          const resTitle = resHead.createDiv({ cls: "at-memo-resurface-title" });
          mountAtIcon(resTitle, "history", { size: 11.5, accent: true });
          resTitle.createSpan({ cls: "at-panel-meta", text: "FLASHBACK" });

          const shufBtn = resHead.createEl("button", {
            cls: "at-memo-shuffle-btn",
            attr: {
              type: "button",
              "data-memo-action": "shuffle-resurface",
              title: "Show another past jot",
              "aria-label": "Shuffle flashback jot",
            },
          });
          mountAtIcon(shufBtn, "repeat", { size: 11.5 });
          shufBtn.addEventListener("click", () => {
            this._memoReviewSeed = (Number(this._memoReviewSeed) || 0) + 1;
            this.plugin.playSound?.("click");
            this.render({ preserveScroll: true });
          });

          const excerpt = String(picked.body || "")
            .replace(/!\[\[[^\]]+\]\]/g, "")
            .replace(/\s+/g, " ")
            .trim();
          const resBody = resCard.createEl("button", {
            cls: "at-memo-resurface-body",
            attr: { type: "button", title: `Jump to ${picked.date}` },
          });
          resBody.createSpan({
            cls: "at-memo-resurface-text",
            text: excerpt.slice(0, 180) + (excerpt.length > 180 ? "…" : ""),
          });
          resBody.addEventListener("click", () => {
            this.memoDate = picked.date;
            this.memoFilter = "all";
            this.render({ preserveScroll: false });
          });

          const resFoot = resCard.createDiv({ cls: "at-memo-resurface-foot" });
          resFoot.createSpan({ cls: "at-memo-ts", text: this._formatMemoTimestamp(picked.timestamp) });
          if (picked.tags && picked.tags.length > 0) {
            resFoot.createSpan({ cls: "at-memo-resurface-tag", text: `#${picked.tags[0]}` });
          }
        }
      }

      // 4D. TAGS EXPLORER
      const tagsPanel = rail.createDiv({ cls: "at-memo-rail-card at-memo-tags-panel" });
      const tagsHead = tagsPanel.createDiv({ cls: "at-memo-rail-head" });
      tagsHead.createSpan({ cls: "at-panel-meta", text: "TAGS" });
      if (this.memoTag) {
        const clrTag = tagsHead.createEl("button", {
          cls: "at-memo-rail-clear",
          text: "Reset",
          attr: { type: "button" },
        });
        clrTag.addEventListener("click", () => {
          this.memoTag = "";
          this.render({ preserveScroll: false });
        });
      } else {
        tagsHead.createSpan({ cls: "at-panel-meta", text: String(tagsSummary.length) });
      }

      if (tagsSummary.length === 0) {
        tagsPanel.createDiv({ cls: "at-memo-tags-empty", text: "Use #tags to organize" });
      } else {
        const tagList = tagsPanel.createDiv({ cls: "at-memo-tags-list" });
        for (const item of tagsSummary.slice(0, 28)) {
          const isAct = String(this.memoTag || "").toLowerCase() === item.tag;
          const tb = tagList.createEl("button", {
            cls: `at-memo-tag-item${isAct ? " active" : ""}`,
            attr: {
              type: "button",
              "data-memo-tag": item.tag,
              "aria-pressed": isAct ? "true" : "false",
              title: `Filter by #${item.tag} (${item.count})`,
            },
          });
          tb.createSpan({ cls: "at-memo-tag-name", text: `#${item.tag}` });
          tb.createSpan({ cls: "at-memo-tag-cnt", text: String(item.count) });
          tb.addEventListener("click", () => {
            this.memoTag = isAct ? "" : item.tag;
            if (this.memoFilter === "archived") this.memoFilter = "all";
            this.plugin.playSound?.("click");
            this.render({ preserveScroll: false });
          });
        }
      }

      // 4E. ONE-CLICK LEGACY SNAPSHOT IMPORT (shown ONLY when unmigrated legacy memos exist!)
      if (legacyPlan && legacyPlan.newCount > 0) {
        const legCard = rail.createDiv({ cls: "at-memo-rail-card at-memo-legacy-panel" });
        const legHead = legCard.createDiv({ cls: "at-memo-rail-head" });
        legHead.createSpan({ cls: "at-panel-meta", text: "LEGACY SNAPSHOT" });
        legHead.createSpan({ cls: "at-memo-legacy-cnt", text: String(legacyPlan.newCount) });

        const impBtn = legCard.createEl("button", {
          cls: "at-action-btn accent at-memo-import-legacy-btn",
          attr: { type: "button", "data-memo-action": "import-legacy" },
        });
        setAtButtonContent(
          impBtn,
          "arrow-down",
          `Import ${legacyPlan.newCount} Legacy Jot${legacyPlan.newCount === 1 ? "" : "s"}`,
          { size: 12.5 }
        );
        impBtn.addEventListener("click", async () => {
          impBtn.disabled = true;
          try {
            await this.importLegacyMemosSnapshot(data);
          } finally {
            if (impBtn.isConnected) impBtn.disabled = false;
          }
        });
      }
    }
    openStickyJotOverlay(opts = {}) {
      return openAtelierStickyJotOverlay(this.plugin, Object.assign({ view: this }, opts));
    }

    toggleStickyJotOverlay(opts = {}) {
      return toggleAtelierStickyJotOverlay(this.plugin, Object.assign({ view: this }, opts));
    }

    closeStickyJotOverlay() {
      return closeAtelierStickyJotOverlay(this.plugin);
    }
  }

  for (const k of Object.getOwnPropertyNames(_StudioMemosMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioMemosMethods.prototype[k];
  }
})();

function closeAtelierStickyJotOverlay(plugin) {
  if (plugin && typeof plugin._stickyJotCleanup === "function") {
    try { plugin._stickyJotCleanup(); } catch (_) {}
    plugin._stickyJotCleanup = null;
  }
  if (typeof document !== "undefined") {
    for (const el of Array.from(document.querySelectorAll(".at-sticky-jot"))) el.remove();
  }
}

function toggleAtelierStickyJotOverlay(plugin, opts = {}) {
  if (!plugin || typeof document === "undefined" || !document.body) return null;
  const existing = document.querySelector(".at-sticky-jot");
  if (existing) {
    if (existing.classList.contains("is-collapsed")) {
      existing.querySelector(".at-sj-min-btn")?.click();
      return existing;
    }
    closeAtelierStickyJotOverlay(plugin);
    return null;
  }
  return openAtelierStickyJotOverlay(plugin, opts);
}

function openAtelierStickyJotOverlay(plugin, opts = {}) {
  if (!plugin || !plugin.app || typeof document === "undefined" || !document.body) return null;
  if (!plugin._stickyJotState) {
    plugin._stickyJotState = { draft: "", pinned: false, collapsed: false, pos: null };
  }
  const state = plugin._stickyJotState;
  if (typeof opts.initialText === "string" && opts.initialText.trim()) {
    state.draft = state.draft ? `${state.draft}\n${opts.initialText.trim()}` : opts.initialText.trim();
  }

  const existing = document.querySelector(".at-sticky-jot");
  if (existing) {
    if (existing.classList.contains("is-collapsed")) existing.querySelector(".at-sj-min-btn")?.click();
    const taExist = existing.querySelector(".at-sj-ta");
    if (taExist) {
      if (typeof opts.initialText === "string" && opts.initialText.trim()) {
        taExist.value = state.draft;
        taExist.dispatchEvent(new Event("input", { bubbles: true }));
      }
      taExist.focus();
    }
    return existing;
  }

  const el = document.createElement("aside");
  el.className = `at-sticky-jot${state.collapsed ? " is-collapsed" : ""}`;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Sticky Jot");
  el.dataset.stickyJot = "true";
  if (typeof plugin.applyAtelierAppearance === "function") {
    plugin.applyAtelierAppearance(el);
  }

  const isMobile = () => (typeof window !== "undefined" ? window.innerWidth <= 640 : false);

  const clampPos = () => {
    if (isMobile()) {
      el.style.left = "";
      el.style.top = "";
      el.style.right = "";
      el.style.bottom = "";
      return;
    }
    if (!state.pos) return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const rect = el.getBoundingClientRect();
    const w = Math.max(240, rect.width || 336);
    const h = Math.max(44, rect.height || 220);
    const left = Math.max(12, Math.min(state.pos.left, vw - w - 12));
    const top = Math.max(12, Math.min(state.pos.top, vh - h - 12));
    state.pos = { left, top };
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.right = "auto";
    el.style.bottom = "auto";
  };

  // Header (draggable on desktop)
  const head = document.createElement("div");
  head.className = "at-sj-head";

  const headLeft = document.createElement("div");
  headLeft.className = "at-sj-head-left";
  const grip = document.createElement("span");
  grip.className = "at-sj-grip";
  grip.setAttribute("aria-hidden", "true");
  if (typeof mountAtIcon === "function") mountAtIcon(grip, "grip", { size: 12 });
  headLeft.appendChild(grip);

  const title = document.createElement("span");
  title.className = "at-sj-title";
  title.textContent = "Sticky Jot";
  headLeft.appendChild(title);

  const draftDot = document.createElement("span");
  draftDot.className = "at-sj-draft-dot";
  draftDot.hidden = !state.draft.trim();
  draftDot.title = "Unsaved draft";
  headLeft.appendChild(draftDot);
  head.appendChild(headLeft);

  const headActs = document.createElement("div");
  headActs.className = "at-sj-head-acts";

  const pinBtn = document.createElement("button");
  pinBtn.type = "button";
  pinBtn.className = `at-sj-ico-btn at-sj-pin-btn${state.pinned ? " is-active" : ""}`;
  pinBtn.setAttribute("aria-pressed", state.pinned ? "true" : "false");
  pinBtn.title = state.pinned ? "Pinned jot" : "Pin new jot";
  pinBtn.setAttribute("aria-label", "Pin new jot");
  const syncPinIcon = () => {
    pinBtn.classList.toggle("is-active", Boolean(state.pinned));
    pinBtn.setAttribute("aria-pressed", state.pinned ? "true" : "false");
    pinBtn.title = state.pinned ? "Unpin new jot" : "Pin new jot";
    pinBtn.replaceChildren();
    if (typeof mountAtIcon === "function") mountAtIcon(pinBtn, "pin", { size: 12, accent: Boolean(state.pinned) });
    else pinBtn.textContent = "Pin";
  };
  syncPinIcon();
  pinBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    state.pinned = !state.pinned;
    syncPinIcon();
  });
  headActs.appendChild(pinBtn);

  const minBtn = document.createElement("button");
  minBtn.type = "button";
  minBtn.className = "at-sj-ico-btn at-sj-min-btn";
  minBtn.setAttribute("aria-expanded", state.collapsed ? "false" : "true");
  const syncMinIcon = () => {
    const col = Boolean(state.collapsed);
    el.classList.toggle("is-collapsed", col);
    minBtn.setAttribute("aria-expanded", col ? "false" : "true");
    minBtn.title = col ? "Expand Sticky Jot" : "Minimize Sticky Jot";
    minBtn.setAttribute("aria-label", col ? "Expand Sticky Jot" : "Minimize Sticky Jot");
    minBtn.replaceChildren();
    if (typeof mountAtIcon === "function") mountAtIcon(minBtn, col ? "expand" : "minus", { size: 12 });
    else minBtn.textContent = col ? "+" : "−";
  };
  syncMinIcon();
  minBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    state.collapsed = !state.collapsed;
    syncMinIcon();
    requestAnimationFrame(() => {
      clampPos();
      if (!state.collapsed) ta.focus();
    });
  });
  headActs.appendChild(minBtn);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "at-sj-ico-btn at-sj-close-btn";
  closeBtn.title = "Close (Esc)";
  closeBtn.setAttribute("aria-label", "Close Sticky Jot");
  if (typeof mountAtIcon === "function") mountAtIcon(closeBtn, "close", { size: 12.5 });
  else closeBtn.textContent = "×";
  closeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAtelierStickyJotOverlay(plugin);
    if (opts.triggerEl?.isConnected) opts.triggerEl.focus?.();
  });
  headActs.appendChild(closeBtn);
  head.appendChild(headActs);
  el.appendChild(head);

  // Body
  const body = document.createElement("div");
  body.className = "at-sj-body";

  const ta = document.createElement("textarea");
  ta.className = "at-sj-ta";
  ta.rows = 3;
  ta.placeholder = "Quick jot… #tag or - [ ] task";
  ta.setAttribute("aria-label", "Quick sticky jot");
  ta.value = state.draft || "";
  body.appendChild(ta);

  const tagsRow = document.createElement("div");
  tagsRow.className = "at-sj-tags";
  tagsRow.hidden = true;
  body.appendChild(tagsRow);

  const foot = document.createElement("div");
  foot.className = "at-sj-foot";

  const tools = document.createElement("div");
  tools.className = "at-sj-tools";

  const insertSnippet = (snippet, ensureNewLine = false) => {
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? start;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    const prefix = ensureNewLine && before.length > 0 && !before.endsWith("\n") ? "\n" : "";
    const ins = `${prefix}${snippet}`;
    ta.value = `${before}${ins}${after}`;
    const pos = start + ins.length;
    ta.focus();
    ta.setSelectionRange(pos, pos);
    syncDraft();
  };

  const mkTool = (icon, label, titleTxt, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "at-sj-tool-btn";
    b.title = titleTxt;
    b.setAttribute("aria-label", titleTxt);
    if (typeof setAtButtonContent === "function") setAtButtonContent(b, icon, label, { size: 11.5 });
    else b.textContent = label || icon;
    b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    tools.appendChild(b);
    return b;
  };

  mkTool("tag", "", "Insert #tag", () => {
    const cur = ta.value || "";
    const pos = ta.selectionStart ?? cur.length;
    const sp = pos > 0 && !/\s$/.test(cur.slice(0, pos));
    insertSnippet(sp ? " #" : "#");
  });
  mkTool("select-check", "", "Insert checklist item", () => insertSnippet("- [ ] ", true));

  const attachFilesToSticky = async (rawFiles) => {
    const list = Array.from(rawFiles || []).filter(Boolean);
    if (list.length === 0) return;
    const vp = typeof CORE?.getVaultPaths === "function" ? CORE.getVaultPaths(plugin.app, plugin.settings) : { mode: "para" };
    const targetDir = vp.mode === "para" ? "3-resources/Media/Memos" : "Media/Memos";
    const embeds = [];
    for (const fObj of list) {
      try {
        if (typeof plugin.saveAttachedFileToVault === "function") {
          const saved = await plugin.saveAttachedFileToVault(fObj, targetDir, { fallbackName: "memo-attachment" });
          if (saved?.path) embeds.push(`![[${saved.path}]]`);
        }
      } catch (_) {}
    }
    if (embeds.length > 0) {
      insertSnippet(`${embeds.join("\n")}\n`, true);
      new Notice(`Attached ${embeds.length} file${embeds.length === 1 ? "" : "s"}`);
    } else {
      new Notice("Could not attach file.");
    }
  };

  mkTool("paperclip", "", "Attach file", async () => {
    if (typeof plugin.pickLocalFiles === "function") {
      const picked = await plugin.pickLocalFiles({ multiple: true });
      if (picked.length > 0) await attachFilesToSticky(picked);
    }
  });

  mkTool("arrow-up-right", "", "Open Jots stream", () => {
    plugin.activateStudioView?.("memos", true);
  });

  foot.appendChild(tools);

  const submitWrap = document.createElement("div");
  submitWrap.className = "at-sj-submit";

  const modLbl = typeof AT_MOD_PLUS !== "undefined" ? `${AT_MOD_PLUS}↵` : "Ctrl+↵";
  const hint = document.createElement("span");
  hint.className = "at-sj-hint";
  hint.textContent = modLbl;
  submitWrap.appendChild(hint);

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "at-sj-save-btn";
  saveBtn.dataset.action = "sticky-jot-save";
  const setSaveLabel = (savedFlash) => {
    saveBtn.classList.toggle("is-saved", savedFlash);
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(saveBtn, savedFlash ? "check" : "plus", savedFlash ? "Saved" : "Save", { size: 11.5 });
    } else {
      saveBtn.textContent = savedFlash ? "Saved" : "Save";
    }
  };
  setSaveLabel(false);
  submitWrap.appendChild(saveBtn);
  foot.appendChild(submitWrap);
  body.appendChild(foot);
  el.appendChild(body);

  const syncDraft = () => {
    const val = ta.value || "";
    state.draft = val;
    draftDot.hidden = !val.trim();
    ta.style.height = "auto";
    ta.style.height = `${Math.min(200, Math.max(72, ta.scrollHeight))}px`;

    const tags =
      typeof CORE?.extractMemoTagsFromBody === "function"
        ? CORE.extractMemoTagsFromBody(val)
        : [];
    tagsRow.replaceChildren();
    if (tags.length > 0) {
      tagsRow.hidden = false;
      for (const tg of tags.slice(0, 8)) {
        const sp = document.createElement("span");
        sp.className = "at-sj-tag-pill";
        sp.textContent = `#${tg}`;
        tagsRow.appendChild(sp);
      }
    } else {
      tagsRow.hidden = true;
    }
  };

  let saving = false;
  let flashTimer = null;
  const commitStickyJot = async () => {
    if (saving) return;
    const rawText = String(ta.value || "").replace(/\r\n/g, "\n").trim();
    if (!rawText) {
      ta.focus();
      return;
    }
    saving = true;
    saveBtn.disabled = true;
    try {
      const nowD = new Date();
      const p2 = (n) => String(n).padStart(2, "0");
      const dateStr =
        typeof window !== "undefined" && typeof window.moment === "function"
          ? window.moment().format("YYYY-MM-DD")
          : `${nowD.getFullYear()}-${p2(nowD.getMonth() + 1)}-${p2(nowD.getDate())}`;
      const timeStr =
        typeof window !== "undefined" && typeof window.moment === "function"
          ? window.moment().format("HH:mm")
          : `${p2(nowD.getHours())}:${p2(nowD.getMinutes())}`;
      const monthKey = dateStr.slice(0, 7);
      const memosDir =
        String(plugin.settings?.nativeMemosPath || "0-planning/Memos")
          .replace(/\\/g, "/")
          .replace(/^\/+|\/+$/g, "") || "0-planning/Memos";
      const monthPath = `${memosDir}/${monthKey}.md`;
      const id =
        typeof CORE?.generateNativeMemoId === "function"
          ? CORE.generateNativeMemoId()
          : `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const memoObj = {
        id,
        timestamp: `${dateStr} ${timeStr}`,
        date: dateStr,
        time: timeStr,
        body: rawText,
        pinned: Boolean(state.pinned),
        archived: false,
      };

      if (typeof plugin.ensureVaultFolder === "function") {
        await plugin.ensureVaultFolder(memosDir);
      } else {
        await plugin.app.vault.adapter.mkdir(memosDir).catch(() => {});
      }

      const existingFile = plugin.app.vault.getAbstractFileByPath(monthPath);
      const prevRaw = existingFile ? await plugin.app.vault.read(existingFile).catch(() => "") : "";
      const nextRaw =
        typeof CORE?.upsertNativeMemoInMarkdown === "function"
          ? CORE.upsertNativeMemoInMarkdown(prevRaw, memoObj)
          : `${prevRaw ? `${prevRaw.trimEnd()}\n\n` : ""}## ${memoObj.timestamp} <!-- memo:${id} pinned:${memoObj.pinned ? "true" : "false"} archived:false -->\n${rawText}\n`;

      plugin.recordSelfWrite?.(monthPath);
      if (!existingFile) {
        await plugin.app.vault.create(monthPath, nextRaw);
      } else {
        await plugin.app.vault.modify(existingFile, nextRaw);
      }

      ta.value = "";
      state.draft = "";
      state.pinned = false;
      syncPinIcon();
      syncDraft();
      plugin.playSound?.("create");
      await plugin.dispatchMutation?.({ paths: [monthPath], force: true }).catch(() => {});
      new Notice("Jot saved ✓");

      if (el.isConnected) {
        setSaveLabel(true);
        if (flashTimer) clearTimeout(flashTimer);
        flashTimer = setTimeout(() => {
          if (saveBtn.isConnected) setSaveLabel(false);
        }, 1200);
        if (opts.closeOnSave) {
          closeAtelierStickyJotOverlay(plugin);
        } else {
          ta.focus();
        }
      }
    } catch (err) {
      new Notice(`Could not save jot: ${err?.message || "write failed"}`);
    } finally {
      saving = false;
      if (saveBtn.isConnected) saveBtn.disabled = false;
    }
  };

  ta.addEventListener("input", syncDraft);
  ta.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      commitStickyJot();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeAtelierStickyJotOverlay(plugin);
      if (opts.triggerEl?.isConnected) opts.triggerEl.focus?.();
    }
  });
  saveBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    commitStickyJot();
  });

  // Drag-and-drop & paste files directly onto Sticky Jot
  el.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) {
      e.preventDefault();
      el.classList.add("is-drag-attach");
    }
  });
  el.addEventListener("dragleave", (e) => {
    if (!el.contains(e.relatedTarget)) el.classList.remove("is-drag-attach");
  });
  el.addEventListener("drop", async (e) => {
    el.classList.remove("is-drag-attach");
    const dropped = Array.from(e.dataTransfer?.files || []);
    if (dropped.length > 0) {
      e.preventDefault();
      await attachFilesToSticky(dropped);
    }
  });
  ta.addEventListener("paste", async (e) => {
    const pasted = Array.from(e.clipboardData?.files || []);
    if (pasted.length > 0) {
      e.preventDefault();
      await attachFilesToSticky(pasted);
    }
  });

  // Header drag on desktop
  let dragInfo = null;
  const onPointerMove = (e) => {
    if (!dragInfo) return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const left = Math.max(12, Math.min(dragInfo.origLeft + (e.clientX - dragInfo.startX), vw - dragInfo.w - 12));
    const top = Math.max(12, Math.min(dragInfo.origTop + (e.clientY - dragInfo.startY), vh - dragInfo.h - 12));
    state.pos = { left, top };
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.right = "auto";
    el.style.bottom = "auto";
  };
  const onPointerUp = () => {
    if (!dragInfo) return;
    el.classList.remove("is-dragging");
    dragInfo = null;
  };
  head.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || isMobile()) return;
    if (e.target && e.target.closest?.("button")) return;
    const rect = el.getBoundingClientRect();
    dragInfo = { startX: e.clientX, startY: e.clientY, origLeft: rect.left, origTop: rect.top, w: rect.width, h: rect.height };
    el.classList.add("is-dragging");
    try { head.setPointerCapture?.(e.pointerId); } catch (_) {}
  });
  head.addEventListener("pointermove", onPointerMove);
  head.addEventListener("pointerup", onPointerUp);
  head.addEventListener("pointercancel", onPointerUp);
  head.addEventListener("dblclick", (e) => {
    if (e.target && e.target.closest?.("button")) return;
    state.collapsed = !state.collapsed;
    syncMinIcon();
    requestAnimationFrame(clampPos);
  });

  const onKeyDown = (e) => {
    if (e.key === "Escape" && el.contains(document.activeElement)) {
      e.preventDefault();
      e.stopPropagation();
      closeAtelierStickyJotOverlay(plugin);
      if (opts.triggerEl?.isConnected) opts.triggerEl.focus?.();
    }
  };
  const onResize = () => clampPos();
  document.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("resize", onResize, { passive: true });

  const cleanupSticky = () => {
    if (flashTimer) clearTimeout(flashTimer);
    document.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("resize", onResize);
    if (el.isConnected) el.remove();
  };
  el._atCleanup = cleanupSticky;
  plugin._stickyJotCleanup = cleanupSticky;

  document.body.appendChild(el);
  syncDraft();
  clampPos();
  if (!state.collapsed) {
    requestAnimationFrame(() => {
      if (ta.isConnected) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    });
  }
  return el;
}
