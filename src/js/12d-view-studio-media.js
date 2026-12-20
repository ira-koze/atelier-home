/* ==========================================================================
   THE ATELIER — Clean Media Manager (12d-view-studio-media.js)
   Lives cleanly inside Gallery → Manage (secondary utility, zero topbar bloat).
   - Full-bleed editorial layout (no bulky sidebar)
   - Excludes auto-generated book/bookmark covers by default
   - Live note backlink & frontmatter/canvas usage graph (zero metadataCache lag)
   - Click-to-rename, instant folder move, replace, & auto-organize with live note sync
   - 1-click insert into active note or any vault note (embed / cover / banner)
   - Progressive-disclosure caption/size sync & safe unlink-before-trash
   ========================================================================== */

(function registerStudioMediaManagerMethods() {
  const MEDIA_PAGE_SIZE = 48;

  function normPath(p = "") {
    return String(p || "").replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/{2,}/g, "/").trim();
  }

  function dirOf(p = "") {
    const clean = normPath(p);
    const idx = clean.lastIndexOf("/");
    return idx >= 0 ? clean.slice(0, idx) : "";
  }

  function baseOf(p = "") {
    const clean = normPath(p);
    const idx = clean.lastIndexOf("/");
    return idx >= 0 ? clean.slice(idx + 1) : clean;
  }

  function formatShortDate(ms = 0) {
    if (!ms || !Number.isFinite(Number(ms))) return "";
    const d = new Date(Number(ms));
    if (Number.isNaN(d.getTime())) return "";
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const now = new Date();
    const yr = d.getFullYear() === now.getFullYear() ? "" : ` ${d.getFullYear()}`;
    return `${months[d.getMonth()]} ${d.getDate()}${yr}`;
  }

  function kindIconName(kind = "") {
    if (kind === "image") return "image";
    if (kind === "video") return "gallery-motion";
    if (kind === "audio") return "audio";
    if (kind === "pdf") return "book";
    return "paperclip";
  }

  function isSystemCoverPath(vp = "") {
    return (
      vp.includes("/covers/") ||
      vp.includes("book-covers/") ||
      vp.includes("bookmark-covers/") ||
      vp.startsWith("4-archives/")
    );
  }

  Object.assign(AtelierStudioView.prototype, {
    _ensureMediaState() {
      if (!this.mediaScope) this.mediaScope = "all"; // all | linked | unused | large | duplicates
      if (!this.mediaKind) this.mediaKind = "all"; // all | image | video | audio | pdf | document
      if (!this.mediaFolder) this.mediaFolder = "all";
      if (!this.mediaSort) this.mediaSort = this.plugin.settings.mediaSort || "recent";
      if (!this.mediaViewMode) this.mediaViewMode = this.plugin.settings.mediaViewMode || "grid";
      if (typeof this.mediaQuery !== "string") this.mediaQuery = "";
      if (typeof this.mediaPageLimit !== "number" || this.mediaPageLimit < MEDIA_PAGE_SIZE) {
        this.mediaPageLimit = MEDIA_PAGE_SIZE;
      }
      if (!(this._selectedMediaPaths instanceof Set)) this._selectedMediaPaths = new Set();
      if (typeof this.mediaSelectMode !== "boolean") this.mediaSelectMode = false;
      if (typeof this._mediaInspectorPath !== "string") this._mediaInspectorPath = "";
      if (typeof this._mediaConfirmTrashPath !== "string") this._mediaConfirmTrashPath = "";
    },

    async _ensureFolderExists(folderPath = "") {
      if (typeof this.plugin?.ensureVaultFolder === "function") {
        return this.plugin.ensureVaultFolder(folderPath);
      }
      const clean = normPath(folderPath).replace(/\/+$/, "");
      if (!clean || clean === "(Vault Root)") return;
      const parts = clean.split("/").filter(Boolean);
      let acc = "";
      for (const seg of parts) {
        acc = acc ? `${acc}/${seg}` : seg;
        const existing = this.app.vault.getAbstractFileByPath(acc);
        if (!existing) {
          try { await this.app.vault.createFolder(acc); } catch (_) {}
        }
        try {
          if (typeof this.app.vault.adapter?.exists === "function") {
            const onDisk = await this.app.vault.adapter.exists(acc).catch(() => false);
            if (!onDisk && typeof this.app.vault.adapter?.mkdir === "function") {
              await this.app.vault.adapter.mkdir(acc);
            }
          }
        } catch (_) {}
      }
    },

    _getActiveTargetNote() {
      const lastPath = this.plugin?._lastActiveMarkdownPath || "";
      if (lastPath) {
        const tf = this.app.vault.getAbstractFileByPath(lastPath);
        if (tf && tf.extension === "md") return tf;
      }
      const af = this.app.workspace?.getActiveFile?.();
      if (af && af.extension === "md") return af;
      const mdLeaves = this.app.workspace?.getLeavesOfType?.("markdown") || [];
      for (const leaf of mdLeaves) {
        if (leaf?.view?.file && leaf.view.file.extension === "md") return leaf.view.file;
      }
      return null;
    },

    _collectMediaAssetsSync(opts = {}) {
      const includeCovers = opts.includeCovers !== undefined
        ? Boolean(opts.includeCovers)
        : Boolean(this.plugin.settings.mediaIncludeCovers);
      const allFiles = this.app.vault.getFiles?.() || [];
      const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
      const canvasFiles = allFiles.filter((f) => String(f.extension || "").toLowerCase() === "canvas");
      const mediaMeta = this.plugin.settings.mediaMeta && typeof this.plugin.settings.mediaMeta === "object"
        ? this.plugin.settings.mediaMeta
        : {};
      const galleryMeta = this.plugin.settings.galleryMeta && typeof this.plugin.settings.galleryMeta === "object"
        ? this.plugin.settings.galleryMeta
        : {};

      const mediaMap = new Map();
      const byBasename = new Map();

      const dataCtx = opts.data || this._cachedData || null;
      let bookCoverIndex = dataCtx?.bookCoverIndex || null;
      if (!bookCoverIndex && !includeCovers && typeof CORE.buildGalleryBookCoverIndex === "function") {
        const nativeBooksDir =
          String(this.plugin?.settings?.nativeBooksPath || dataCtx?.vp?.booksDir || "3-resources/Books")
            .trim()
            .replace(/^\/+|\/+$/g, "") || "3-resources/Books";
        const bookNotes = [];
        for (const mf of mdFiles) {
          const mp = normPath(mf.path || "");
          const fm = this.app.metadataCache?.getFileCache?.(mf)?.frontmatter || {};
          if (
            mp.startsWith("3-resources/Books/") ||
            mp.startsWith(`${nativeBooksDir}/`) ||
            String(fm.type || "").toLowerCase() === "book"
          ) {
            bookNotes.push({
              title: fm.title ? String(fm.title) : mf.basename,
              basename: mf.basename,
              cover: fm.cover ? String(fm.cover) : "",
              localCoverImage: fm.localCoverImage ? String(fm.localCoverImage) : "",
              banner: fm.banner ? String(fm.banner) : "",
              path: mp,
            });
          }
        }
        bookCoverIndex = CORE.buildGalleryBookCoverIndex({
          books: Array.isArray(dataCtx?.books) && dataCtx.books.length > 0 ? dataCtx.books : bookNotes,
          catalogBooks: dataCtx?.booksCatalog?.books || [],
          bookOverrides: dataCtx?.bookOverrides || null,
          extraBookDirs: ["3-resources/Books", nativeBooksDir],
        });
      }

      for (const vf of allFiles) {
        const vp = normPath(vf.path || "");
        if (!vp) continue;
        if (typeof CORE.shouldExcludeFromGallery === "function") {
          if (CORE.shouldExcludeFromGallery(vp, { includeCovers, bookCoverIndex })) continue;
        } else {
          if (vp.startsWith(".obsidian/") || vp.startsWith("3-resources/Integrations/")) continue;
          if (!includeCovers && isSystemCoverPath(vp)) continue;
        }
        const ext = String(vf.extension || "").toLowerCase();
        const kind = CORE.classifyMediaAssetExtension(ext);
        if (!kind) continue;

        const dir = dirOf(vp);
        const mMeta = mediaMeta[vp] && typeof mediaMeta[vp] === "object" ? mediaMeta[vp] : {};
        const gMeta = galleryMeta[vp] && typeof galleryMeta[vp] === "object" ? galleryMeta[vp] : {};
        const mergedTags = Array.from(
          new Set(
            [
              ...(Array.isArray(mMeta.tags) ? mMeta.tags : []),
              ...(Array.isArray(gMeta.tags) ? gMeta.tags : []),
            ]
              .map((t) => String(t || "").trim().replace(/^#/, ""))
              .filter(Boolean)
          )
        );

        const item = {
          path: vp,
          name: vf.basename || baseOf(vp),
          filename: baseOf(vp),
          ext,
          kind,
          folder: dir || "(Vault Root)",
          mtime: vf.stat?.mtime || 0,
          ctime: vf.stat?.ctime || 0,
          size: vf.stat?.size || 0,
          alt: String(mMeta.alt || gMeta.title || "").trim(),
          width: mMeta.width ? String(mMeta.width) : "",
          tags: mergedTags,
          usedBy: [],
          usageCount: 0,
        };
        mediaMap.set(vp, item);
        const baseLow = item.filename.toLowerCase();
        if (!byBasename.has(baseLow)) byBasename.set(baseLow, []);
        byBasename.get(baseLow).push(vp);
      }

      const addUsage = (mediaPath, sourcePath, sourceTitle, role = "embed") => {
        const item = mediaMap.get(mediaPath);
        if (!item) return;
        const existing = item.usedBy.find((u) => u.path === sourcePath);
        if (existing) {
          if (role && !existing.roles.includes(role)) existing.roles.push(role);
          existing.count++;
        } else {
          item.usedBy.push({
            path: sourcePath,
            title: sourceTitle || baseOf(sourcePath).replace(/\.(md|canvas)$/i, ""),
            roles: [role || "embed"],
            count: 1,
          });
        }
      };

      const resolveRefPath = (rawTarget) => {
        const t = normPath(rawTarget || "");
        if (!t) return null;
        if (mediaMap.has(t)) return t;
        const low = t.toLowerCase();
        for (const key of mediaMap.keys()) {
          if (key.toLowerCase() === low) return key;
        }
        const bLow = baseOf(low);
        const cands = byBasename.get(bLow);
        if (cands && cands.length > 0) {
          if (cands.length === 1) return cands[0];
          const suffixMatch = cands.find((c) => c.toLowerCase().endsWith(`/${low}`));
          return suffixMatch || cands[0];
        }
        return null;
      };

      // 1. Obsidian metadataCache.resolvedLinks
      const resolvedLinks = this.app.metadataCache?.resolvedLinks || {};
      for (const [srcPath, destObj] of Object.entries(resolvedLinks)) {
        if (!destObj || typeof destObj !== "object") continue;
        const srcTitle = baseOf(srcPath).replace(/\.md$/i, "");
        for (const [destPath, count] of Object.entries(destObj)) {
          const cleanDest = normPath(destPath);
          if (!mediaMap.has(cleanDest)) continue;
          addUsage(cleanDest, srcPath, srcTitle, "embed");
          if (Number(count) > 1) {
            const u = mediaMap.get(cleanDest).usedBy.find((x) => x.path === srcPath);
            if (u) u.count = Math.max(u.count, Number(count));
          }
        }
      }

      // 2. Frontmatter cover/banner/image/thumbnail & embeds
      const FM_KEYS = ["cover", "banner", "image", "thumbnail", "thumb", "localCoverImage", "avatar", "media", "poster", "hero"];
      for (const mf of mdFiles) {
        const cache = this.app.metadataCache?.getFileCache?.(mf);
        const fm = cache?.frontmatter;
        if (fm && typeof fm === "object") {
          for (const k of FM_KEYS) {
            const val = fm[k];
            if (typeof val !== "string" || !val.trim()) continue;
            const cleaned = val
              .trim()
              .replace(/^!?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/, "$1")
              .replace(/^["']|["']$/g, "");
            const resolved = resolveRefPath(cleaned);
            if (resolved) {
              const role = k.toLowerCase() === "cover" || k.toLowerCase() === "localcoverimage"
                ? "cover"
                : k.toLowerCase() === "banner"
                ? "banner"
                : "frontmatter";
              addUsage(resolved, mf.path, mf.basename, role);
            }
          }
        }
        if (Array.isArray(cache?.embeds)) {
          for (const emb of cache.embeds) {
            const link = emb?.link || "";
            if (!link) continue;
            const resolved = resolveRefPath(link);
            if (resolved) addUsage(resolved, mf.path, mf.basename, "embed");
          }
        }
      }

      // 3. Cached canvas links
      if (this.plugin?._canvasLinkCache instanceof Map) {
        for (const cv of canvasFiles) {
          const info = this.plugin._canvasLinkCache.get(cv.path);
          if (info && Array.isArray(info.linkedFiles)) {
            for (const lf of info.linkedFiles) {
              const resolved = resolveRefPath(lf);
              if (resolved) addUsage(resolved, cv.path, cv.basename, "canvas");
            }
          }
        }
      }

      const items = Array.from(mediaMap.values());
      const nowMs = Date.now();
      const overrides = this._mediaUsageOverrides instanceof Map ? this._mediaUsageOverrides : null;
      for (const item of items) {
        if (item.usedBy.length === 0 && overrides && overrides.has(item.path)) {
          const ov = overrides.get(item.path);
          if (ov && nowMs - ov.ts < 8000 && Array.isArray(ov.usedBy)) {
            for (const u of ov.usedBy) {
              item.usedBy.push({
                path: u.path,
                title: u.title,
                roles: Array.isArray(u.roles) ? u.roles.slice() : ["embed"],
                count: u.count || 1,
              });
            }
          } else {
            overrides.delete(item.path);
          }
        }
        item.usedBy.sort((a, b) => a.title.localeCompare(b.title));
        item.usageCount = item.usedBy.length;
      }
      items.sort((a, b) => b.mtime - a.mtime);
      return items;
    },

    async _renameOrMoveMediaAsset(oldPath, newPath, opts = {}) {
      const cleanOld = normPath(oldPath);
      const cleanNew = normPath(newPath);
      if (!cleanOld || !cleanNew || cleanOld === cleanNew) return { ok: false, notesUpdated: 0 };

      const tf = this.app.vault.getAbstractFileByPath(cleanOld);
      if (!tf) {
        new Notice("Media file not found.");
        return { ok: false, notesUpdated: 0 };
      }
      if (this.app.vault.getAbstractFileByPath(cleanNew)) {
        new Notice(`A file already exists at ${cleanNew}`);
        return { ok: false, notesUpdated: 0 };
      }

      await this._ensureFolderExists(dirOf(cleanNew));

      const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
      const canvasFiles = (this.app.vault.getFiles?.() || []).filter(
        (f) => String(f.extension || "").toLowerCase() === "canvas"
      );

      this.plugin.recordSelfWrite(cleanOld);
      this.plugin.recordSelfWrite(cleanNew);

      if (this.app.fileManager && typeof this.app.fileManager.renameFile === "function") {
        await this.app.fileManager.renameFile(tf, cleanNew);
      } else {
        await this.app.vault.rename(tf, cleanNew);
      }

      // Sweep Markdown frontmatter & body embeds + Canvas nodes in fast parallel batches
      let notesUpdated = 0;
      const undoSnapshots = [];
      const updatedUsedBy = [];
      const oldBase = baseOf(cleanOld);
      const BATCH = 24;

      for (let i = 0; i < mdFiles.length; i += BATCH) {
        const slice = mdFiles.slice(i, i + BATCH);
        await Promise.all(
          slice.map(async (mf) => {
            try {
              const raw = await this.app.vault.cachedRead(mf);
              if (!raw.includes(oldBase) && !raw.includes(cleanOld)) return;
              const res = CORE.rewriteMediaLinksInMarkdown(raw, cleanOld, cleanNew);
              if (res.replacements > 0 && res.content !== raw) {
                undoSnapshots.push({ file: mf, prev: raw });
                updatedUsedBy.push({ path: mf.path, title: mf.basename, roles: ["embed"], count: res.replacements });
                this.plugin.recordSelfWrite(mf.path);
                await this.app.vault.modify(mf, res.content);
                notesUpdated++;
              }
            } catch (_) {}
          })
        );
      }

      if (updatedUsedBy.length > 0) {
        if (!(this._mediaUsageOverrides instanceof Map)) this._mediaUsageOverrides = new Map();
        this._mediaUsageOverrides.set(cleanNew, { ts: Date.now(), usedBy: updatedUsedBy });
      }

      for (let i = 0; i < canvasFiles.length; i += BATCH) {
        const slice = canvasFiles.slice(i, i + BATCH);
        await Promise.all(
          slice.map(async (cv) => {
            try {
              const raw = await this.app.vault.cachedRead(cv);
              if (!raw.includes(oldBase) && !raw.includes(cleanOld)) return;
              const res = CORE.renameMediaInCanvasJson(raw, cleanOld, cleanNew);
              if (res.changed) {
                undoSnapshots.push({ file: cv, prev: raw });
                this.plugin.recordSelfWrite(cv.path);
                await this.app.vault.modify(cv, res.jsonText);
                this.plugin._canvasLinkCache?.delete(cv.path);
                notesUpdated++;
              }
            } catch (_) {}
          })
        );
      }

      if (CORE.migrateMediaSettingsOnRename(this.plugin.settings, cleanOld, cleanNew)) {
        await this.plugin.saveSettings();
      }

      if (this._mediaInspectorPath === cleanOld) this._mediaInspectorPath = cleanNew;
      if (this._selectedMediaPaths?.has(cleanOld)) {
        this._selectedMediaPaths.delete(cleanOld);
        this._selectedMediaPaths.add(cleanNew);
      }

      this.invalidateCache?.(false, "", true);
      this.plugin.syncAllMarkdownLeaves?.();
      this.plugin.syncAllCanvasLeaves?.();

      if (!opts.silent) {
        const noteSuffix = notesUpdated > 0 ? ` · ${notesUpdated} ${notesUpdated === 1 ? "note" : "notes"} updated` : "";
        this.showUndoToast(`Updated ${baseOf(cleanNew)}${noteSuffix}`, async () => {
          const movedTf = this.app.vault.getAbstractFileByPath(cleanNew);
          if (movedTf) {
            await this._ensureFolderExists(dirOf(cleanOld));
            this.plugin.recordSelfWrite(cleanNew);
            this.plugin.recordSelfWrite(cleanOld);
            if (this.app.fileManager?.renameFile) {
              await this.app.fileManager.renameFile(movedTf, cleanOld);
            } else {
              await this.app.vault.rename(movedTf, cleanOld);
            }
          }
          for (const snap of undoSnapshots) {
            try {
              this.plugin.recordSelfWrite(snap.file.path);
              await this.app.vault.modify(snap.file, snap.prev);
            } catch (_) {}
          }
          if (CORE.migrateMediaSettingsOnRename(this.plugin.settings, cleanNew, cleanOld)) {
            await this.plugin.saveSettings();
          }
          if (this._mediaInspectorPath === cleanNew) this._mediaInspectorPath = cleanOld;
          this.invalidateCache?.(false, "", true);
          await this.render({ preserveScroll: true });
        });
      }

      return { ok: true, notesUpdated, newPath: cleanNew };
    },

    async _syncMediaAliasToLinkedNotes(item, alt, width) {
      if (!item || !item.path) return 0;
      const targets = Array.isArray(item.usedBy) ? item.usedBy : [];
      let updatedCount = 0;
      const undoSnapshots = [];

      for (const u of targets) {
        if (!u.path.endsWith(".md")) continue;
        const mf = this.app.vault.getAbstractFileByPath(u.path);
        if (!mf) continue;
        try {
          const raw = await this.app.vault.cachedRead(mf);
          const res = CORE.updateMediaEmbedAliasInMarkdown(raw, item.path, { alt, width });
          if (res.replacements > 0 && res.content !== raw) {
            undoSnapshots.push({ file: mf, prev: raw });
            this.plugin.recordSelfWrite(mf.path);
            await this.app.vault.modify(mf, res.content);
            updatedCount++;
          }
        } catch (_) {}
      }

      if (updatedCount > 0) {
        this.plugin.syncAllMarkdownLeaves?.();
        this.showUndoToast(
          `Synced caption/size to ${updatedCount} ${updatedCount === 1 ? "note" : "notes"}`,
          async () => {
            for (const snap of undoSnapshots) {
              try {
                this.plugin.recordSelfWrite(snap.file.path);
                await this.app.vault.modify(snap.file, snap.prev);
              } catch (_) {}
            }
            this.invalidateCache?.(false, "", true);
            await this.render({ preserveScroll: true });
          }
        );
      }
      return updatedCount;
    },

    async _insertMediaIntoNote(mediaItem, targetNoteFile, mode = "embed") {
      if (!mediaItem || !targetNoteFile) {
        new Notice("Open a Markdown note first.");
        return false;
      }
      const prevRaw = await this.app.vault.cachedRead(targetNoteFile);
      this.plugin.recordSelfWrite(targetNoteFile.path);

      if (mode === "cover" || mode === "banner") {
        if (this.app.fileManager && typeof this.app.fileManager.processFrontMatter === "function") {
          await this.app.fileManager.processFrontMatter(targetNoteFile, (fm) => {
            fm[mode] = `[[${mediaItem.path}]]`;
          });
        } else {
          const hasFm = prevRaw.startsWith("---\n") || prevRaw.startsWith("---\r\n");
          const next = hasFm
            ? prevRaw.replace(/^---(\r?\n)/, `---$1${mode}: "[[${mediaItem.path}]]"$1`)
            : `---\n${mode}: "[[${mediaItem.path}]]"\n---\n\n${prevRaw}`;
          await this.app.vault.modify(targetNoteFile, next);
        }
      } else {
        const snippet = CORE.buildMediaEmbedSnippet(mediaItem.path, {
          alt: mediaItem.alt || "",
          width: mediaItem.width || "",
          embed: true,
        });
        const sep = prevRaw.endsWith("\n\n") ? "" : prevRaw.endsWith("\n") ? "\n" : "\n\n";
        await this.app.vault.modify(targetNoteFile, `${prevRaw}${sep}${snippet}\n`);
      }

      // Optimistic usage update
      if (!(this._mediaUsageOverrides instanceof Map)) this._mediaUsageOverrides = new Map();
      const prevUsed = Array.isArray(mediaItem.usedBy) ? mediaItem.usedBy.slice() : [];
      if (!prevUsed.some((u) => u.path === targetNoteFile.path)) {
        prevUsed.push({ path: targetNoteFile.path, title: targetNoteFile.basename, roles: [mode], count: 1 });
      }
      this._mediaUsageOverrides.set(mediaItem.path, { ts: Date.now(), usedBy: prevUsed });

      this.invalidateCache?.(false, "", true);
      this.plugin.syncAllMarkdownLeaves?.(targetNoteFile.path);
      const label = mode === "cover" ? "Set as cover on" : mode === "banner" ? "Set as banner on" : "Inserted into";
      this.showUndoToast(`${label} ${targetNoteFile.basename}`, async () => {
        this.plugin.recordSelfWrite(targetNoteFile.path);
        await this.app.vault.modify(targetNoteFile, prevRaw);
        this.invalidateCache?.(false, "", true);
        await this.render({ preserveScroll: true });
      });
      await this.render({ preserveScroll: true });
      return true;
    },

    async _unlinkMediaFromNote(mediaPath, notePath) {
      const mf = this.app.vault.getAbstractFileByPath(notePath);
      if (!mf) return false;
      const prevRaw = await this.app.vault.cachedRead(mf);
      const res = CORE.unlinkMediaFromMarkdown(prevRaw, mediaPath);
      if (res.removals === 0 || res.content === prevRaw) {
        new Notice("No direct link found to remove in this note.");
        return false;
      }
      this.plugin.recordSelfWrite(mf.path);
      await this.app.vault.modify(mf, res.content);
      this._mediaUsageOverrides?.delete(mediaPath);
      this.invalidateCache?.(false, "", true);
      this.plugin.syncAllMarkdownLeaves?.(mf.path);
      this.showUndoToast(`Unlinked from ${mf.basename}`, async () => {
        this.plugin.recordSelfWrite(mf.path);
        await this.app.vault.modify(mf, prevRaw);
        this.invalidateCache?.(false, "", true);
        await this.render({ preserveScroll: true });
      });
      await this.render({ preserveScroll: true });
      return true;
    },

    async _trashMediaAsset(item, unlinkNotes = false) {
      if (!item || !item.path) return false;
      const tf = this.app.vault.getAbstractFileByPath(item.path);
      if (!tf) return false;

      let unlinkedCount = 0;
      if (unlinkNotes && Array.isArray(item.usedBy) && item.usedBy.length > 0) {
        for (const u of item.usedBy) {
          if (!u.path.endsWith(".md")) continue;
          const mf = this.app.vault.getAbstractFileByPath(u.path);
          if (!mf) continue;
          try {
            const raw = await this.app.vault.cachedRead(mf);
            const res = CORE.unlinkMediaFromMarkdown(raw, item.path);
            if (res.removals > 0 && res.content !== raw) {
              this.plugin.recordSelfWrite(mf.path);
              await this.app.vault.modify(mf, res.content);
              unlinkedCount++;
            }
          } catch (_) {}
        }
      }

      this.plugin.recordSelfWrite(item.path);
      if (typeof this.app.vault.trash === "function") {
        await this.app.vault.trash(tf, true);
      } else {
        await this.app.vault.delete(tf);
      }

      let settingsChanged = false;
      if (this.plugin.settings.mediaMeta?.[item.path]) {
        delete this.plugin.settings.mediaMeta[item.path];
        settingsChanged = true;
      }
      if (this.plugin.settings.galleryMeta?.[item.path]) {
        delete this.plugin.settings.galleryMeta[item.path];
        settingsChanged = true;
      }
      if (settingsChanged) await this.plugin.saveSettings();

      if (this._mediaInspectorPath === item.path) this._mediaInspectorPath = "";
      this._selectedMediaPaths?.delete(item.path);
      this._mediaConfirmTrashPath = "";
      this.invalidateCache?.(false, "", true);
      this.plugin.syncAllMarkdownLeaves?.();

      const extra = unlinkedCount > 0 ? ` & unlinked from ${unlinkedCount} ${unlinkedCount === 1 ? "note" : "notes"}` : "";
      new Notice(`Moved ${item.filename} to Trash${extra}`);
      await this.render({ preserveScroll: true });
      return true;
    },

    async _uploadMediaFiles(fileList, opts = {}) {
      const files = Array.from(fileList || []).filter(Boolean);
      if (files.length === 0) return [];
      const rootFolder = this.plugin.settings.mediaRootFolder || "assets";
      const uploadedPaths = [];
      let failed = 0;

      for (const f of files) {
        try {
          const ext = String(f.name || "").split(".").pop()?.toLowerCase() || "";
          const targetFolder =
            opts.folder && opts.folder !== "all" && opts.folder !== "(Vault Root)"
              ? opts.folder
              : CORE.computeSmartMediaFolder(ext, rootFolder);

          if (typeof this.plugin?.saveAttachedFileToVault === "function") {
            const saved = await this.plugin.saveAttachedFileToVault(f, targetFolder, { fallbackName: "media" });
            if (saved?.path) uploadedPaths.push(saved.path);
          } else {
            const safeName = CORE.sanitizeMediaFilename(f.name || "media", ext);
            await this._ensureFolderExists(targetFolder);
            let destPath = normPath(`${targetFolder}/${safeName}`);
            let counter = 2;
            while (
              this.app.vault.getAbstractFileByPath(destPath) ||
              (await this.app.vault.adapter?.exists?.(destPath).catch(() => false))
            ) {
              const dot = safeName.lastIndexOf(".");
              const stem = dot > 0 ? safeName.slice(0, dot) : safeName;
              const sExt = dot > 0 ? safeName.slice(dot) : "";
              destPath = normPath(`${targetFolder}/${stem}-${counter}${sExt}`);
              counter++;
            }
            const buf = await f.arrayBuffer();
            this.plugin.recordSelfWrite(destPath);
            await this.app.vault.createBinary(destPath, buf);
            uploadedPaths.push(destPath);
          }
        } catch (_) {
          failed += 1;
        }
      }

      if (uploadedPaths.length === 0) {
        new Notice("Could not add media file.");
        return [];
      }
      this.invalidateCache?.(false, "", true);
      if (uploadedPaths.length === 1) this._mediaInspectorPath = uploadedPaths[0];
      new Notice(
        `Added ${uploadedPaths.length} media ${uploadedPaths.length === 1 ? "file" : "files"}${failed > 0 ? ` (${failed} failed)` : ""}`
      );
      await this.render({ preserveScroll: true });
      return uploadedPaths;
    },

    async _replaceMediaFile(item, newFile) {
      if (!item || !item.path || !newFile) return false;
      const tf = this.app.vault.getAbstractFileByPath(item.path);
      if (!tf) return false;
      try {
        const newExt = String(newFile.name || "").split(".").pop()?.toLowerCase() || item.ext;
        const buf =
          typeof this.plugin?._readFileAsArrayBuffer === "function"
            ? await this.plugin._readFileAsArrayBuffer(newFile)
            : await newFile.arrayBuffer();

        if (newExt === item.ext && typeof this.app.vault.modifyBinary === "function") {
          this.plugin.recordSelfWrite(item.path);
          await this.app.vault.modifyBinary(tf, buf);
          this.invalidateCache?.(false, "", true);
          this.plugin.syncAllMarkdownLeaves?.();
          new Notice(`Replaced ${item.filename} in place`);
          await this.render({ preserveScroll: true });
          return true;
        }

        const dir = dirOf(item.path);
        await this._ensureFolderExists(dir);
        const nextName = CORE.sanitizeMediaFilename(`${item.name}.${newExt}`, newExt);
        let nextPath = normPath(dir ? `${dir}/${nextName}` : nextName);
        let n = 2;
        while (
          this.app.vault.getAbstractFileByPath(nextPath) ||
          (await this.app.vault.adapter?.exists?.(nextPath).catch(() => false))
        ) {
          nextPath = normPath(dir ? `${dir}/${item.name}-${n}.${newExt}` : `${item.name}-${n}.${newExt}`);
          n++;
        }
        this.plugin.recordSelfWrite(nextPath);
        if (typeof this.app.vault.createBinary === "function") {
          await this.app.vault.createBinary(nextPath, buf);
        } else if (typeof this.app.vault.adapter?.writeBinary === "function") {
          await this.app.vault.adapter.writeBinary(nextPath, buf);
        }

        let notesUpdated = 0;
        for (const mf of this.app.vault.getMarkdownFiles?.() || []) {
          try {
            const raw = await this.app.vault.cachedRead(mf);
            if (!raw.includes(item.filename) && !raw.includes(item.path)) continue;
            const res = CORE.rewriteMediaLinksInMarkdown(raw, item.path, nextPath);
            if (res.replacements > 0 && res.content !== raw) {
              this.plugin.recordSelfWrite(mf.path);
              await this.app.vault.modify(mf, res.content);
              notesUpdated++;
            }
          } catch (_) {}
        }

        CORE.migrateMediaSettingsOnRename(this.plugin.settings, item.path, nextPath);
        await this.plugin.saveSettings();
        this.plugin.recordSelfWrite(item.path);
        if (typeof this.app.vault.trash === "function") await this.app.vault.trash(tf, true);
        else await this.app.vault.delete(tf);

        this._mediaInspectorPath = nextPath;
        this.invalidateCache?.(false, "", true);
        this.plugin.syncAllMarkdownLeaves?.();
        new Notice(`Replaced with ${baseOf(nextPath)}${notesUpdated ? ` · ${notesUpdated} notes updated` : ""}`);
        await this.render({ preserveScroll: true });
        return true;
      } catch (err) {
        new Notice(`Could not replace file: ${err?.message || "write failed"}`);
        return false;
      }
    },

    async _autoOrganizeLooseMedia(items = []) {
      const rootFolder = normPath(this.plugin.settings.mediaRootFolder || "assets").replace(/\/+$/, "") || "assets";
      const candidates = items.filter((it) => {
        const dir = dirOf(it.path);
        const smart = CORE.computeSmartMediaFolder(it.ext, rootFolder);
        return (dir === "" || dir === rootFolder) && dir !== smart;
      });
      if (candidates.length === 0) {
        new Notice("All root media files are already organized into folders.");
        return;
      }
      let moved = 0;
      let totalNotes = 0;
      for (const it of candidates) {
        const targetDir = CORE.computeSmartMediaFolder(it.ext, rootFolder);
        const destPath = normPath(`${targetDir}/${it.filename}`);
        if (this.app.vault.getAbstractFileByPath(destPath)) continue;
        const res = await this._renameOrMoveMediaAsset(it.path, destPath, { silent: true });
        if (res.ok) {
          moved++;
          totalNotes += res.notesUpdated || 0;
        }
      }
      const noteInfo = totalNotes > 0 ? ` · ${totalNotes} note links updated` : "";
      new Notice(`Organized ${moved} ${moved === 1 ? "file" : "files"}${noteInfo}`);
      await this.render({ preserveScroll: true });
    },

    renderMediaManager(shell, data) {
      this._ensureMediaState();
      const allItems = this._collectMediaAssetsSync({ data });
      const stats = CORE.computeMediaStorageStats(allItems);
      const { duplicatePaths } = CORE.detectMediaDuplicates(allItems);
      const folderTree = CORE.buildMediaFolderTree(allItems);
      const filtered = CORE.filterAndSortMediaItems(allItems, {
        scope: this.mediaScope,
        kind: this.mediaKind,
        folder: this.mediaFolder,
        query: this.mediaQuery,
        sort: this.mediaSort,
        duplicatePaths,
      });

      const activeNote = this._getActiveTargetNote();
      const root = shell.createDiv({ cls: "at-media-root" });

      // Drag-and-drop external files onto the full surface
      root.addEventListener("dragover", (ev) => {
        if (ev.dataTransfer?.types?.includes("Files")) {
          ev.preventDefault();
          root.addClass("is-drag-upload");
        }
      });
      root.addEventListener("dragleave", (ev) => {
        if (!root.contains(ev.relatedTarget)) root.removeClass("is-drag-upload");
      });
      root.addEventListener("drop", async (ev) => {
        root.removeClass("is-drag-upload");
        if (ev.dataTransfer?.files && ev.dataTransfer.files.length > 0) {
          ev.preventDefault();
          await this._uploadMediaFiles(ev.dataTransfer.files, { folder: this.mediaFolder });
        }
      });

      // Hidden file input kept mounted for automated tests; user click uses body-mounted Windows/Electron-safe picker
      const mediaAccept = "image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.rtf,.zip";
      const uploadInput = root.createEl("input", {
        type: "file",
        cls: "at-media-hidden-input",
        attr: { multiple: "multiple", accept: mediaAccept },
      });
      uploadInput.addEventListener("change", async (e) => {
        const files = Array.from(e.target?.files || []);
        uploadInput.value = "";
        if (files.length > 0) {
          await this._uploadMediaFiles(files, { folder: this.mediaFolder });
        }
      });
      const triggerMediaUploadPicker = async () => {
        if (typeof this.plugin?.pickLocalFiles === "function") {
          const picked = await this.plugin.pickLocalFiles({ multiple: true, accept: mediaAccept });
          if (picked.length > 0) await this._uploadMediaFiles(picked, { folder: this.mediaFolder });
        } else {
          uploadInput.click();
        }
      };

      // --- 1. Quiet Editorial Header — Media Manager is the "Manage" face of the Gallery space ---
      const s = this.plugin.settings;
      const inGallery = this.activeTab === "gallery";
      const galleryOn =
        typeof CORE.isSpaceEnabled === "function" ? CORE.isSpaceEnabled(s, "gallery") : Boolean(s.showGalleryTab);
      const header = root.createDiv({ cls: "at-media-header" });
      const headLeft = header.createDiv({ cls: "at-media-head-left" });
      headLeft.createEl("h2", { cls: "at-sec-title at-media-title", text: inGallery || galleryOn ? "Gallery" : "Media" });
      if (inGallery || galleryOn) {
        this._galleryModeSwitch(headLeft, "manage", { moodboardCls: "at-media-back-btn" });
      }
      headLeft.createSpan({
        cls: "at-media-summary-line",
        text: `${stats.totalCount} files · ${CORE.formatMediaBytes(stats.totalBytes)} · ${stats.linkedCount} linked`,
      });

      const headActions = header.createDiv({ cls: "at-media-head-actions" });

      if (activeNote) {
        const noteChip = headActions.createEl("button", {
          cls: "at-media-note-target",
          attr: { type: "button", title: `Quick-insert target: ${activeNote.path}` },
        });
        mountAtIcon(noteChip, "note", { size: 12.5 });
        noteChip.createSpan({ text: activeNote.basename });
        noteChip.addEventListener("click", () => this.app.workspace.openLinkText(activeNote.path, "", false));
      }

      // Quiet ⋯ — Organize + Select (one primary action stays visible)
      this._mountAtPopover(headActions, {
        key: "media-tools",
        icon: "more",
        ariaLabel: "Media tools",
        wrapCls: "at-media-tools-wrap",
        btnCls: "at-media-tools-btn",
        accent: Boolean(this.mediaSelectMode),
        build: (menu, close) => {
          this._dgMenuItem(menu, "hygiene", "Organize Loose Files", () => {
            close();
            this._autoOrganizeLooseMedia(allItems);
          }, { cls: "at-media-act-btn", attr: { "data-action": "media-organize" } });
          this._dgMenuItem(menu, "select-check", this.mediaSelectMode ? "Done Selecting" : "Select", () => {
            close();
            this.mediaSelectMode = !this.mediaSelectMode;
            if (!this.mediaSelectMode) this._selectedMediaPaths.clear();
            this.render({ preserveScroll: true });
          }, { cls: "at-media-act-btn", active: Boolean(this.mediaSelectMode), attr: { "data-action": "media-select" } });
        },
      });

      const addBtn = headActions.createEl("button", {
        cls: "at-action-btn accent at-media-add-btn",
        attr: { type: "button", "data-at-primary-capture": "1" },
      });
      setAtButtonContent(addBtn, "plus", "Add", { size: 13 });
      addBtn.addEventListener("click", () => triggerMediaUploadPicker());

      // --- 2. Single Calm Control Row (Scopes + Search + Display ⋯) ---
      const controlRow = root.createDiv({ cls: "at-media-controls" });

      const scopeBar = controlRow.createDiv({ cls: "at-media-scope-tabs", attr: { role: "tablist" } });
      const scopes = [
        ["all", "All", stats.totalCount],
        ["linked", "Linked", stats.linkedCount],
        ["unused", "Unused", stats.unusedCount],
      ];
      if (stats.largeCount > 0 || this.mediaScope === "large") {
        scopes.push(["large", "Large", stats.largeCount]);
      }
      if (stats.duplicateCount > 0 || this.mediaScope === "duplicates") {
        scopes.push(["duplicates", "Duplicates", stats.duplicateCount]);
      }
      for (const [id, lbl, cnt] of scopes) {
        const active = this.mediaScope === id;
        const tab = scopeBar.createEl("button", {
          cls: `at-media-scope-tab${active ? " is-active" : ""}`,
          attr: { type: "button", role: "tab", "aria-selected": active ? "true" : "false", "data-media-scope": id },
        });
        tab.createSpan({ text: lbl });
        tab.createSpan({ cls: "at-media-scope-n", text: String(cnt) });
        tab.addEventListener("click", () => {
          this.mediaScope = id;
          this.mediaPageLimit = MEDIA_PAGE_SIZE;
          this.render({ preserveScroll: true });
        });
      }

      const rightControls = controlRow.createDiv({ cls: "at-media-controls-right" });

      // Search
      const searchWrap = rightControls.createDiv({ cls: "at-media-search-wrap" });
      mountAtIcon(searchWrap, "search", { size: 13, cls: "at-media-search-ico" });
      const searchInput = searchWrap.createEl("input", {
        type: "search",
        cls: "at-media-search-input",
        attr: { placeholder: "Search files or linked notes…", "aria-label": "Search media" },
      });
      searchInput.value = this.mediaQuery;
      let searchTimer = null;
      searchInput.addEventListener("input", () => {
        this.mediaQuery = searchInput.value;
        this.mediaPageLimit = MEDIA_PAGE_SIZE;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => this.render({ preserveScroll: true }), 140);
      });

      // Display ⋯ — View, Sort, Type & Folder in one calm popover
      const hasMediaFilter = this.mediaKind !== "all" || this.mediaFolder !== "all";
      this._mountAtPopover(rightControls, {
        key: "media-display",
        label: "Display",
        icon: "sliders",
        ariaLabel: "Media display options",
        wrapCls: "at-media-display-wrap",
        btnCls: "at-media-display-btn",
        accent: hasMediaFilter,
        badge: hasMediaFilter,
        btnAttr: { "data-media-view": this.mediaViewMode, "data-media-sort": this.mediaSort },
        build: (menu, close, keepOpen) => {
          this._dgSegRow(
            menu,
            "VIEW",
            [
              { id: "grid", label: "Grid" },
              { id: "list", label: "List" },
            ],
            this.mediaViewMode,
            (vId) => {
              keepOpen();
              this.mediaViewMode = vId;
              this.plugin.settings.mediaViewMode = vId;
              this.plugin.saveSettings().catch(() => {});
              this.render({ preserveScroll: true });
            },
            { dataAttr: "data-media-view" }
          );
          this._dgSegRow(
            menu,
            "SORT",
            [
              { id: "recent", label: "Recent" },
              { id: "largest", label: "Largest" },
              { id: "name", label: "A–Z" },
              { id: "most-used", label: "Linked" },
            ],
            this.mediaSort === "smallest" ? "largest" : this.mediaSort,
            (val) => {
              keepOpen();
              this.mediaSort = val;
              this.plugin.settings.mediaSort = val;
              this.plugin.saveSettings().catch(() => {});
              this.render({ preserveScroll: true });
            },
            { dataAttr: "data-media-sort" }
          );
          const kinds = [
            ["all", "All", stats.totalCount],
            ["image", "Images", stats.byKind.image],
            ["video", "Video", stats.byKind.video],
            ["audio", "Audio", stats.byKind.audio],
            ["pdf", "PDF", stats.byKind.pdf],
            ["document", "Docs", stats.byKind.document],
          ].filter(([kId, , kCnt]) => kId === "all" || kCnt > 0 || this.mediaKind === kId);
          if (kinds.length > 2) {
            this._dgSegRow(
              menu,
              "TYPE",
              kinds.slice(0, 4).map(([id, label]) => ({ id, label })),
              this.mediaKind,
              (kId) => {
                keepOpen();
                this.mediaKind = kId;
                this.mediaPageLimit = MEDIA_PAGE_SIZE;
                this.render({ preserveScroll: true });
              },
              { dataAttr: "data-media-kind" }
            );
          }
          if (folderTree.length > 1 || this.mediaFolder !== "all") {
            const fSec = menu.createDiv({ cls: "at-display-sec at-dg-sec" });
            fSec.createDiv({ cls: "at-display-sec-lbl", text: "FOLDER" });
            const folderSel = fSec.createEl("select", { cls: "at-media-select at-dg-select", attr: { "aria-label": "Filter by folder" } });
            folderSel.createEl("option", { value: "all", text: "All Folders" });
            for (const f of folderTree) {
              const opt = folderSel.createEl("option", {
                value: f.folder,
                text: `${f.folder === "(Vault Root)" ? "Vault Root" : f.folder} (${f.count})`,
              });
              if (this.mediaFolder === f.folder) opt.selected = true;
            }
            folderSel.addEventListener("change", () => {
              keepOpen();
              this.mediaFolder = folderSel.value;
              this.mediaPageLimit = MEDIA_PAGE_SIZE;
              this.render({ preserveScroll: true });
            });
          }
        },
      });

      // --- 3. Contextual Hygiene Banner (only in Unused scope) ---
      if (this.mediaScope === "unused" && filtered.length > 0) {
        const unusedBytes = filtered.reduce((acc, it) => acc + (Number(it.size) || 0), 0);
        const hygieneBar = root.createDiv({ cls: "at-media-hygiene-bar" });
        hygieneBar.createSpan({
          cls: "at-media-hygiene-text",
          text: `${CORE.formatMediaBytes(unusedBytes)} reclaimable across ${filtered.length} unlinked ${filtered.length === 1 ? "file" : "files"}`,
        });
        const cleanBtn = hygieneBar.createEl("button", { cls: "at-media-danger-pill", attr: { type: "button" } });
        setAtButtonContent(cleanBtn, "trash", `Trash ${filtered.length} Unused`, { size: 12 });
        cleanBtn.addEventListener("click", async () => {
          if (!cleanBtn.dataset.armed) {
            cleanBtn.dataset.armed = "1";
            setAtButtonContent(cleanBtn, "warning", `Confirm Trash (${filtered.length})`, { size: 12 });
            setTimeout(() => {
              if (cleanBtn.isConnected) {
                delete cleanBtn.dataset.armed;
                setAtButtonContent(cleanBtn, "trash", `Trash ${filtered.length} Unused`, { size: 12 });
              }
            }, 4000);
            return;
          }
          let trashed = 0;
          for (const it of filtered) {
            if (it.usageCount > 0) continue;
            const tf = this.app.vault.getAbstractFileByPath(it.path);
            if (!tf) continue;
            this.plugin.recordSelfWrite(it.path);
            if (typeof this.app.vault.trash === "function") await this.app.vault.trash(tf, true);
            else await this.app.vault.delete(tf);
            trashed++;
          }
          this.invalidateCache?.(false, "", true);
          new Notice(`Moved ${trashed} unused files to Trash`);
          await this.render({ preserveScroll: true });
        });
      }

      // --- 4. Bulk Selection Bar (only when items selected) ---
      if (this.mediaSelectMode && this._selectedMediaPaths.size > 0) {
        const selCount = this._selectedMediaPaths.size;
        const bulkBar = root.createDiv({ cls: "at-media-bulk-bar" });
        bulkBar.createSpan({ cls: "at-media-bulk-count", text: `${selCount} selected` });
        const bulkActs = bulkBar.createDiv({ cls: "at-media-bulk-actions" });

        const moveSel = bulkActs.createEl("select", { cls: "at-media-select" });
        moveSel.createEl("option", { value: "", text: "Move to folder…" });
        for (const f of folderTree) {
          if (f.folder === "(Vault Root)") continue;
          moveSel.createEl("option", { value: f.folder, text: f.folder });
        }
        moveSel.addEventListener("change", async () => {
          const destFolder = moveSel.value;
          if (!destFolder) return;
          let moved = 0;
          let notes = 0;
          for (const p of Array.from(this._selectedMediaPaths)) {
            const nextP = normPath(`${destFolder}/${baseOf(p)}`);
            if (nextP === normPath(p)) continue;
            const res = await this._renameOrMoveMediaAsset(p, nextP, { silent: true });
            if (res.ok) {
              moved++;
              notes += res.notesUpdated || 0;
            }
          }
          this._selectedMediaPaths.clear();
          new Notice(`Moved ${moved} files${notes ? ` · ${notes} notes updated` : ""}`);
          await this.render({ preserveScroll: true });
        });

        if (activeNote) {
          const insBtn = bulkActs.createEl("button", { cls: "at-action-btn at-media-act-btn", attr: { type: "button" } });
          setAtButtonContent(insBtn, "plus", `Insert into ${activeNote.basename}`, { size: 12 });
          insBtn.addEventListener("click", async () => {
            const paths = Array.from(this._selectedMediaPaths);
            const prevRaw = await this.app.vault.cachedRead(activeNote);
            const embeds = paths.map((p) => CORE.buildMediaEmbedSnippet(p, { embed: true })).join("\n");
            const sep = prevRaw.endsWith("\n\n") ? "" : prevRaw.endsWith("\n") ? "\n" : "\n\n";
            this.plugin.recordSelfWrite(activeNote.path);
            await this.app.vault.modify(activeNote, `${prevRaw}${sep}${embeds}\n`);
            this._selectedMediaPaths.clear();
            this.mediaSelectMode = false;
            this.invalidateCache?.(false, "", true);
            this.showUndoToast(`Inserted ${paths.length} embeds into ${activeNote.basename}`, async () => {
              this.plugin.recordSelfWrite(activeNote.path);
              await this.app.vault.modify(activeNote, prevRaw);
              await this.render({ preserveScroll: true });
            });
            await this.render({ preserveScroll: true });
          });
        }

        const trashBtn = bulkActs.createEl("button", { cls: "at-media-danger-pill", attr: { type: "button" } });
        setAtButtonContent(trashBtn, "trash", "Trash", { size: 12 });
        trashBtn.addEventListener("click", async () => {
          const toTrash = allItems.filter((it) => this._selectedMediaPaths.has(it.path));
          for (const it of toTrash) await this._trashMediaAsset(it, true);
          this._selectedMediaPaths.clear();
          this.mediaSelectMode = false;
          await this.render({ preserveScroll: true });
        });
      }

      // --- 5. Full-Bleed Asset Grid / List ---
      if (filtered.length === 0) {
        const empty = root.createDiv({ cls: "at-media-empty" });
        mountAtIcon(empty, "image", { size: 26, cls: "at-media-empty-ico" });
        empty.createDiv({
          cls: "at-media-empty-title",
          text: allItems.length === 0 ? "Drop media files here to add them to your vault" : "No matching media",
        });
        const emptyBtn = empty.createEl("button", { cls: "at-action-btn accent", attr: { type: "button" } });
        if (allItems.length === 0) {
          setAtButtonContent(emptyBtn, "plus", "Add Media", { size: 13 });
          emptyBtn.addEventListener("click", () => triggerMediaUploadPicker());
        } else {
          setAtButtonContent(emptyBtn, "restore", "Reset Filters", { size: 13 });
          emptyBtn.addEventListener("click", () => {
            this.mediaScope = "all";
            this.mediaKind = "all";
            this.mediaFolder = "all";
            this.mediaQuery = "";
            this.render({ preserveScroll: true });
          });
        }
      } else {
        const visible = filtered.slice(0, this.mediaPageLimit);
        if (this.mediaViewMode === "list") {
          this._renderMediaList(root, visible, activeNote);
        } else {
          this._renderMediaGrid(root, visible, activeNote);
        }

        if (filtered.length > visible.length) {
          const moreWrap = root.createDiv({ cls: "at-media-load-more-wrap" });
          const moreBtn = moreWrap.createEl("button", {
            cls: "at-action-btn at-media-act-btn",
            text: `Load more (${filtered.length - visible.length} remaining)`,
          });
          moreBtn.addEventListener("click", () => {
            this.mediaPageLimit += MEDIA_PAGE_SIZE;
            this.render({ preserveScroll: true });
          });
        }
      }

      // --- 6. Streamlined Visual-First Inspector Drawer ---
      if (this._mediaInspectorPath) {
        const inspected = allItems.find((it) => it.path === this._mediaInspectorPath);
        if (inspected) {
          this._renderMediaInspectorDrawer(root, inspected, folderTree, activeNote);
        } else {
          this._mediaInspectorPath = "";
        }
      }
    },

    _renderMediaThumb(container, item) {
      const tf = this.app.vault.getAbstractFileByPath(item.path);
      const src = tf && typeof this.app.vault.getResourcePath === "function" ? this.app.vault.getResourcePath(tf) : "";

      if (item.kind === "image" && src) {
        const img = container.createEl("img", {
          cls: "at-media-thumb-img",
          attr: { src, alt: item.alt || item.name, loading: "lazy", decoding: "async" },
        });
        img.addEventListener("error", () => {
          img.remove();
          const fb = container.createDiv({ cls: "at-media-thumb-fallback" });
          mountAtIcon(fb, "image", { size: 22 });
          fb.createSpan({ text: item.ext.toUpperCase() });
        });
        return;
      }

      if (item.kind === "video" && src) {
        const vid = container.createEl("video", {
          cls: "at-media-thumb-video",
          attr: { src, preload: "metadata", muted: "muted", playsinline: "playsinline" },
        });
        vid.muted = true;
        const badge = container.createDiv({ cls: "at-media-kind-badge" });
        mountAtIcon(badge, "play", { size: 10.5 });
        badge.createSpan({ text: item.ext.toUpperCase() });
        return;
      }

      const fb = container.createDiv({ cls: `at-media-thumb-fallback is-${item.kind}` });
      mountAtIcon(fb, kindIconName(item.kind), { size: 22 });
      fb.createSpan({ text: item.ext.toUpperCase() });
    },

    _renderMediaGrid(stage, items, activeNote) {
      const grid = stage.createDiv({ cls: "at-media-grid" });
      for (const item of items) {
        const isSelected = this._selectedMediaPaths.has(item.path);
        const isInspected = this._mediaInspectorPath === item.path;
        const card = grid.createDiv({
          cls: `at-media-card${isSelected ? " is-selected" : ""}${isInspected ? " is-inspected" : ""}`,
          attr: { "data-media-path": item.path },
        });

        const preview = card.createDiv({ cls: "at-media-card-preview" });
        this._renderMediaThumb(preview, item);

        // Quiet visual hierarchy: only linked items show the warm copper badge (no noisy "Unused" stamp on every card)
        if (item.usageCount > 0) {
          preview.createSpan({
            cls: "at-media-usage-pill is-linked",
            text: `${item.usageCount} ${item.usageCount === 1 ? "note" : "notes"}`,
            attr: { title: item.usedBy.map((u) => u.title).join(", ") },
          });
        }

        if (this.mediaSelectMode || isSelected) {
          const chk = preview.createEl("button", {
            cls: `at-media-select-check${isSelected ? " is-checked" : ""}`,
            attr: { type: "button", "aria-label": `Select ${item.filename}` },
          });
          if (isSelected) mountAtIcon(chk, "check", { size: 11 });
          chk.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (this._selectedMediaPaths.has(item.path)) this._selectedMediaPaths.delete(item.path);
            else this._selectedMediaPaths.add(item.path);
            this.render({ preserveScroll: true });
          });
        }

        // Floating glass quick-action bar on hover
        const hoverBar = preview.createDiv({ cls: "at-media-card-hover-actions" });
        if (activeNote) {
          const insBtn = hoverBar.createEl("button", {
            cls: "at-media-mini-btn is-primary",
            attr: { type: "button", title: `Insert into ${activeNote.basename}` },
          });
          setAtButtonContent(insBtn, "plus", "Insert", { size: 11.5 });
          insBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this._insertMediaIntoNote(item, activeNote, "embed");
          });
        }
        const copyBtn = hoverBar.createEl("button", {
          cls: "at-media-mini-btn",
          attr: { type: "button", title: "Copy embed ![[...]]", "aria-label": "Copy embed" },
        });
        mountAtIcon(copyBtn, "copy", { size: 12 });
        copyBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const snip = CORE.buildMediaEmbedSnippet(item.path, { alt: item.alt, width: item.width });
          navigator.clipboard?.writeText?.(snip).catch(() => {});
          new Notice(`Copied ${snip}`);
        });

        const foot = card.createDiv({ cls: "at-media-card-foot" });
        const nameEl = foot.createDiv({ cls: "at-media-card-name", text: item.filename, attr: { title: "Double-click to rename" } });
        nameEl.addEventListener("dblclick", (ev) => {
          ev.stopPropagation();
          const inp = document.createElement("input");
          inp.type = "text";
          inp.className = "at-media-inline-rename";
          inp.value = item.filename;
          nameEl.replaceWith(inp);
          inp.focus();
          inp.select();
          const commit = async () => {
            const clean = CORE.sanitizeMediaFilename(inp.value, item.ext);
            const nextPath = normPath(dirOf(item.path) ? `${dirOf(item.path)}/${clean}` : clean);
            if (nextPath !== item.path) {
              await this._renameOrMoveMediaAsset(item.path, nextPath);
            }
            await this.render({ preserveScroll: true });
          };
          inp.addEventListener("keydown", (ke) => {
            if (ke.key === "Enter") {
              ke.preventDefault();
              commit();
            } else if (ke.key === "Escape") {
              this.render({ preserveScroll: true });
            }
          });
          inp.addEventListener("blur", commit);
        });

        const sub = foot.createDiv({ cls: "at-media-card-meta" });
        sub.createSpan({ text: `${item.ext.toUpperCase()} · ${CORE.formatMediaBytes(item.size)}` });
        sub.createSpan({ cls: "at-media-card-folder", text: item.folder === "(Vault Root)" ? "Root" : item.folder.split("/").pop() });

        card.addEventListener("click", (ev) => {
          if (this.mediaSelectMode || ev.metaKey || ev.ctrlKey) {
            if (this._selectedMediaPaths.has(item.path)) this._selectedMediaPaths.delete(item.path);
            else this._selectedMediaPaths.add(item.path);
            this.render({ preserveScroll: true });
            return;
          }
          this._mediaInspectorPath = item.path;
          this._mediaConfirmTrashPath = "";
          this.render({ preserveScroll: true });
        });
      }
    },

    _renderMediaList(stage, items, activeNote) {
      const list = stage.createDiv({ cls: "at-media-list" });
      for (const item of items) {
        const isSelected = this._selectedMediaPaths.has(item.path);
        const isInspected = this._mediaInspectorPath === item.path;
        const row = list.createDiv({
          cls: `at-media-row${isSelected ? " is-selected" : ""}${isInspected ? " is-inspected" : ""}`,
          attr: { "data-media-path": item.path },
        });

        if (this.mediaSelectMode) {
          const chk = row.createEl("button", {
            cls: `at-media-row-check${isSelected ? " is-checked" : ""}`,
            attr: { type: "button", "aria-label": `Select ${item.filename}` },
          });
          if (isSelected) mountAtIcon(chk, "check", { size: 11 });
          chk.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (this._selectedMediaPaths.has(item.path)) this._selectedMediaPaths.delete(item.path);
            else this._selectedMediaPaths.add(item.path);
            this.render({ preserveScroll: true });
          });
        }

        const thumb = row.createDiv({ cls: "at-media-row-thumb" });
        this._renderMediaThumb(thumb, item);

        const info = row.createDiv({ cls: "at-media-row-info" });
        info.createDiv({ cls: "at-media-row-name", text: item.filename });
        info.createDiv({ cls: "at-media-row-path", text: item.folder });

        if (item.usageCount > 0) {
          row.createSpan({
            cls: "at-media-usage-pill is-linked",
            text: `${item.usageCount} ${item.usageCount === 1 ? "note" : "notes"}`,
          });
        }

        row.createSpan({ cls: "at-media-row-size", text: CORE.formatMediaBytes(item.size) });
        row.createSpan({ cls: "at-media-row-date", text: formatShortDate(item.mtime) });

        const rowActs = row.createDiv({ cls: "at-media-row-actions" });
        if (activeNote) {
          const insBtn = rowActs.createEl("button", {
            cls: "at-media-mini-btn is-primary",
            attr: { type: "button", title: `Insert into ${activeNote.basename}` },
          });
          setAtButtonContent(insBtn, "plus", "Insert", { size: 11.5 });
          insBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this._insertMediaIntoNote(item, activeNote, "embed");
          });
        }
        const copyBtn = rowActs.createEl("button", {
          cls: "at-media-mini-btn",
          attr: { type: "button", title: "Copy embed", "aria-label": "Copy embed" },
        });
        mountAtIcon(copyBtn, "copy", { size: 12 });
        copyBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const snip = CORE.buildMediaEmbedSnippet(item.path, { alt: item.alt, width: item.width });
          navigator.clipboard?.writeText?.(snip).catch(() => {});
          new Notice(`Copied ${snip}`);
        });

        row.addEventListener("click", () => {
          if (this.mediaSelectMode) {
            if (this._selectedMediaPaths.has(item.path)) this._selectedMediaPaths.delete(item.path);
            else this._selectedMediaPaths.add(item.path);
            this.render({ preserveScroll: true });
            return;
          }
          this._mediaInspectorPath = item.path;
          this._mediaConfirmTrashPath = "";
          this.render({ preserveScroll: true });
        });
      }
    },

    _renderMediaInspectorDrawer(root, item, folderTree, activeNote) {
      const backdrop = root.createDiv({ cls: "at-media-drawer-backdrop" });
      backdrop.addEventListener("click", () => {
        this._mediaInspectorPath = "";
        this._mediaConfirmTrashPath = "";
        this.render({ preserveScroll: true });
      });

      const drawer = root.createDiv({ cls: "at-media-drawer", attr: { role: "dialog", "aria-label": item.filename } });

      // Visual-first Preview Stage at the top with floating close & metadata pill
      const previewBox = drawer.createDiv({ cls: "at-media-drawer-hero" });
      const closeBtn = previewBox.createEl("button", {
        cls: "at-media-drawer-close",
        attr: { type: "button", "aria-label": "Close inspector" },
      });
      mountAtIcon(closeBtn, "close", { size: 14.5 });
      closeBtn.addEventListener("click", () => {
        this._mediaInspectorPath = "";
        this._mediaConfirmTrashPath = "";
        this.render({ preserveScroll: true });
      });

      const dimPill = previewBox.createSpan({
        cls: "at-media-drawer-dim-pill",
        text: `${item.ext.toUpperCase()} · ${CORE.formatMediaBytes(item.size)}`,
      });

      const tf = this.app.vault.getAbstractFileByPath(item.path);
      const src = tf && typeof this.app.vault.getResourcePath === "function" ? this.app.vault.getResourcePath(tf) : "";
      if (item.kind === "image" && src) {
        const img = previewBox.createEl("img", { cls: "at-media-drawer-img", attr: { src, alt: item.alt || item.name } });
        img.addEventListener("load", () => {
          if (img.naturalWidth && img.naturalHeight) {
            dimPill.setText(`${img.naturalWidth}×${img.naturalHeight} · ${CORE.formatMediaBytes(item.size)}`);
          }
        });
      } else if (item.kind === "video" && src) {
        previewBox.createEl("video", { cls: "at-media-drawer-video", attr: { src, controls: "controls", playsinline: "playsinline" } });
      } else if (item.kind === "audio" && src) {
        const audioWrap = previewBox.createDiv({ cls: "at-media-drawer-audio-wrap" });
        mountAtIcon(audioWrap, "audio", { size: 28 });
        audioWrap.createEl("audio", { cls: "at-media-drawer-audio", attr: { src, controls: "controls" } });
      } else {
        const docWrap = previewBox.createDiv({ cls: "at-media-drawer-doc-wrap" });
        mountAtIcon(docWrap, kindIconName(item.kind), { size: 30 });
        docWrap.createSpan({ text: item.filename });
      }

      const body = drawer.createDiv({ cls: "at-media-drawer-body" });

      // Inline Editable Title (Enter to rename + auto-update all notes!)
      const titleRow = body.createDiv({ cls: "at-media-drawer-title-row" });
      const nameInput = titleRow.createEl("input", {
        type: "text",
        cls: "at-media-drawer-title-input",
        attr: { "aria-label": "Filename", title: "Edit filename and press Enter to rename across all notes" },
      });
      nameInput.value = item.filename;
      const doRename = async () => {
        const cleanFile = CORE.sanitizeMediaFilename(nameInput.value, item.ext);
        const dir = dirOf(item.path);
        const nextPath = normPath(dir ? `${dir}/${cleanFile}` : cleanFile);
        if (nextPath === item.path) return;
        await this._renameOrMoveMediaAsset(item.path, nextPath);
        await this.render({ preserveScroll: true });
      };
      nameInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          doRename();
        }
      });
      const renameIconBtn = titleRow.createEl("button", {
        cls: "at-media-drawer-rename-btn",
        attr: { type: "button", title: "Rename & update linked notes" },
        text: "Rename",
      });
      renameIconBtn.addEventListener("click", doRename);

      // Clean 1-Row Action Bar (Insert / Copy / Instant Move / Replace)
      const quickRow = body.createDiv({ cls: "at-media-drawer-quick" });
      if (activeNote) {
        const insBtn = quickRow.createEl("button", {
          cls: "at-action-btn accent at-media-drawer-primary",
          attr: { type: "button" },
        });
        setAtButtonContent(insBtn, "plus", `Insert into ${activeNote.basename}`, { size: 13 });
        insBtn.addEventListener("click", () => this._insertMediaIntoNote(item, activeNote, "embed"));
      }

      const copyWiki = quickRow.createEl("button", { cls: "at-action-btn at-media-act-btn", attr: { type: "button" } });
      setAtButtonContent(copyWiki, "copy", "Copy Embed", { size: 12.5 });
      copyWiki.addEventListener("click", () => {
        const snip = CORE.buildMediaEmbedSnippet(item.path, { alt: item.alt, width: item.width });
        navigator.clipboard?.writeText?.(snip).catch(() => {});
        new Notice(`Copied ${snip}`);
      });

      // Instant Folder Move dropdown (moves immediately on change & updates notes)
      const folderSelect = quickRow.createEl("select", {
        cls: "at-media-select at-media-drawer-folder-sel",
        attr: { "aria-label": "Move to folder", title: "Move file to folder (updates all notes)" },
      });
      const knownFolders = new Set(folderTree.map((f) => f.folder).filter((f) => f !== "(Vault Root)"));
      const rootFolder = this.plugin.settings.mediaRootFolder || "assets";
      knownFolders.add(`${rootFolder}/images`);
      knownFolders.add(`${rootFolder}/video`);
      knownFolders.add(`${rootFolder}/audio`);
      knownFolders.add(`${rootFolder}/documents`);
      if (item.folder !== "(Vault Root)") knownFolders.add(item.folder);
      for (const fPath of Array.from(knownFolders).sort()) {
        const o = folderSelect.createEl("option", { value: fPath, text: fPath });
        if (fPath === item.folder) o.selected = true;
      }
      folderSelect.addEventListener("change", async () => {
        const targetDir = folderSelect.value;
        if (!targetDir || targetDir === item.folder) return;
        const nextPath = normPath(`${targetDir}/${item.filename}`);
        await this._renameOrMoveMediaAsset(item.path, nextPath);
        await this.render({ preserveScroll: true });
      });

      // Replace File
      const replaceAccept = "image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.rtf,.zip";
      const replaceInput = body.createEl("input", {
        type: "file",
        cls: "at-media-hidden-input",
        attr: { accept: replaceAccept },
      });
      replaceInput.addEventListener("change", async (e) => {
        const f = e.target?.files?.[0];
        replaceInput.value = "";
        if (f) {
          await this._replaceMediaFile(item, f);
        }
      });
      const replaceBtn = quickRow.createEl("button", {
        cls: "at-action-btn at-media-act-btn",
        attr: { type: "button", title: "Replace file in place" },
      });
      setAtButtonContent(replaceBtn, "sync", "Replace", { size: 12.5 });
      replaceBtn.addEventListener("click", async () => {
        if (typeof this.plugin?.pickLocalFiles === "function") {
          const picked = await this.plugin.pickLocalFiles({ multiple: false, accept: replaceAccept });
          if (picked[0]) await this._replaceMediaFile(item, picked[0]);
        } else {
          replaceInput.click();
        }
      });

      // --- Linked Notes (front & center!) ---
      const linkSec = body.createDiv({ cls: "at-media-drawer-sec" });
      linkSec.createDiv({
        cls: "at-media-drawer-sec-label",
        text: item.usageCount > 0 ? `LINKED IN ${item.usageCount} ${item.usageCount === 1 ? "NOTE" : "NOTES"}` : "NOT LINKED YET",
      });

      if (item.usedBy.length > 0) {
        const noteList = linkSec.createDiv({ cls: "at-media-linked-list" });
        for (const u of item.usedBy) {
          const nRow = noteList.createDiv({ cls: "at-media-linked-row" });
          const openBtn = nRow.createEl("button", { cls: "at-media-linked-open", attr: { type: "button" } });
          mountAtIcon(openBtn, u.path.endsWith(".canvas") ? "canvas" : "note", { size: 13 });
          openBtn.createSpan({ cls: "at-media-linked-title", text: u.title });
          openBtn.createSpan({ cls: "at-media-linked-role", text: u.roles.join(" · ") });
          openBtn.addEventListener("click", (ev) => {
            this.app.workspace.openLinkText(u.path, "", Boolean(ev.metaKey || ev.ctrlKey));
          });
          if (u.path.endsWith(".md")) {
            const unlinkBtn = nRow.createEl("button", {
              cls: "at-media-linked-unlink",
              attr: { type: "button", title: `Unlink from ${u.title}`, "aria-label": `Unlink from ${u.title}` },
            });
            mountAtIcon(unlinkBtn, "close", { size: 11.5 });
            unlinkBtn.addEventListener("click", () => this._unlinkMediaFromNote(item.path, u.path));
          }
        }
      }

      // Link to any note
      const linkForm = linkSec.createDiv({ cls: "at-media-link-to-note" });
      const noteSelect = linkForm.createEl("select", { cls: "at-media-field-input", attr: { "aria-label": "Target note" } });
      noteSelect.createEl("option", { value: "", text: "Link to a note…" });
      const recentNotes = (this.app.vault.getMarkdownFiles?.() || [])
        .filter((f) => !f.path.startsWith("4-archives/") && !f.path.startsWith("3-resources/Integrations/"))
        .sort((a, b) => (b.stat?.mtime || 0) - (a.stat?.mtime || 0))
        .slice(0, 60);
      for (const nf of recentNotes) {
        const opt = noteSelect.createEl("option", { value: nf.path, text: nf.basename });
        if (activeNote && nf.path === activeNote.path) opt.selected = true;
      }
      const modeSelect = linkForm.createEl("select", { cls: "at-media-select", attr: { "aria-label": "Link mode" } });
      modeSelect.createEl("option", { value: "embed", text: "Embed" });
      modeSelect.createEl("option", { value: "cover", text: "Cover" });
      modeSelect.createEl("option", { value: "banner", text: "Banner" });
      const linkGoBtn = linkForm.createEl("button", { cls: "at-action-btn at-media-act-btn", attr: { type: "button" }, text: "Link" });
      linkGoBtn.addEventListener("click", async () => {
        const targetPath = noteSelect.value;
        if (!targetPath) return;
        const targetFile = this.app.vault.getAbstractFileByPath(targetPath);
        if (!targetFile) return;
        await this._insertMediaIntoNote(item, targetFile, modeSelect.value);
      });

      // --- Progressive Disclosure: Caption, Display Size & Tags ---
      const metaDetails = body.createEl("details", { cls: "at-media-details" });
      if (item.alt || item.width || (item.tags && item.tags.length > 0)) metaDetails.open = true;
      metaDetails.createEl("summary", { cls: "at-media-details-sum", text: "Caption, Display Size & Tags" });
      const metaInner = metaDetails.createDiv({ cls: "at-media-details-body" });

      const altRow = metaInner.createDiv({ cls: "at-media-field-row" });
      const altInput = altRow.createEl("input", {
        type: "text",
        cls: "at-media-field-input",
        attr: { placeholder: "Alt text / caption", "aria-label": "Alt text" },
      });
      altInput.value = item.alt || "";
      const widthInput = altRow.createEl("input", {
        type: "number",
        cls: "at-media-field-input at-media-width-input",
        attr: { placeholder: "Width px", min: "40", max: "4000", "aria-label": "Display width" },
      });
      widthInput.value = item.width || "";

      const tagInput = metaInner.createEl("input", {
        type: "text",
        cls: "at-media-field-input",
        attr: { placeholder: "Tags (comma-separated)", "aria-label": "Tags" },
      });
      tagInput.value = (item.tags || []).join(", ");

      const saveRow = metaInner.createDiv({ cls: "at-media-meta-save-row" });
      const persistMeta = async () => {
        const nextAlt = altInput.value.trim();
        const nextWidth = widthInput.value.trim();
        const nextTags = tagInput.value.split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean);
        if (!this.plugin.settings.mediaMeta || typeof this.plugin.settings.mediaMeta !== "object") {
          this.plugin.settings.mediaMeta = {};
        }
        this.plugin.settings.mediaMeta[item.path] = {
          alt: nextAlt,
          width: nextWidth,
          tags: nextTags,
          updatedAt: new Date().toISOString(),
        };
        await this.plugin.saveSettings();
        return { nextAlt, nextWidth, nextTags };
      };

      const saveBtn = saveRow.createEl("button", { cls: "at-action-btn at-media-act-btn", attr: { type: "button" }, text: "Save" });
      saveBtn.addEventListener("click", async () => {
        await persistMeta();
        new Notice("Saved metadata");
        await this.render({ preserveScroll: true });
      });

      if (item.usageCount > 0) {
        const syncBtn = saveRow.createEl("button", {
          cls: "at-action-btn accent",
          attr: { type: "button" },
          text: `Sync to ${item.usageCount} ${item.usageCount === 1 ? "Note" : "Notes"}`,
        });
        syncBtn.addEventListener("click", async () => {
          const { nextAlt, nextWidth } = await persistMeta();
          const n = await this._syncMediaAliasToLinkedNotes(item, nextAlt, nextWidth);
          if (n === 0) new Notice("Metadata saved (notes already match)");
          await this.render({ preserveScroll: true });
        });
      }

      // Quiet Footer: Date + Safe Trash
      const foot = drawer.createDiv({ cls: "at-media-drawer-foot" });
      foot.createSpan({ cls: "at-media-drawer-date", text: `${item.folder} · ${formatShortDate(item.mtime)}` });

      const isConfirming = this._mediaConfirmTrashPath === item.path;
      if (isConfirming && item.usageCount > 0) {
        const unlinkTrashBtn = foot.createEl("button", { cls: "at-media-danger-pill is-solid", attr: { type: "button" } });
        setAtButtonContent(unlinkTrashBtn, "trash", `Unlink (${item.usageCount}) & Trash`, { size: 12 });
        unlinkTrashBtn.addEventListener("click", () => this._trashMediaAsset(item, true));
      } else {
        const trashBtn = foot.createEl("button", { cls: "at-media-danger-pill", attr: { type: "button" } });
        setAtButtonContent(trashBtn, "trash", isConfirming ? "Confirm Trash" : "Trash", { size: 12 });
        trashBtn.addEventListener("click", () => {
          if (!isConfirming) {
            this._mediaConfirmTrashPath = item.path;
            this.render({ preserveScroll: true });
            return;
          }
          this._trashMediaAsset(item, false);
        });
      }
    },
  });
})();
