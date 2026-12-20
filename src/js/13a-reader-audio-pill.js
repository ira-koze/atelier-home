/* ==========================================================================
   ATELIER READER AUDIO PILL — global floating narration controls
   Keeps pause / resume / return / stop reachable while listening away from
   the reader tab. Anchored bottom-right above the status bar, matching the
   audiobook mini-player and undo-toast corner.
   ========================================================================== */

function atelierFindReaderNarrationView(plugin, opts = {}) {
  const leaves = plugin?.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_READER) || [];
  let best = null;
  for (const leaf of leaves) {
    const view = leaf?.view;
    if (!view || !view.ttsActive) continue;
    if (opts.slug && view.bookSlug !== opts.slug) continue;
    const score = (view.ttsPaused ? 0 : 2) + (view.listenState?.updated_ms ? 1 : 0);
    const bestScore = best
      ? (best.view.ttsPaused ? 0 : 2) + (best.view.listenState?.updated_ms ? 1 : 0)
      : -1;
    if (
      !best ||
      score > bestScore ||
      (score === bestScore && (view.listenState?.updated_ms || 0) > (best.view.listenState?.updated_ms || 0))
    ) {
      best = { leaf, view };
    }
  }
  return best;
}

function atelierReaderAudioPillLabel(view) {
  const title = view?.bookMeta?.title || view?.epub?.title || "Book";
  const chapter =
    view?.currentChapterLabel?.() ||
    (Number.isInteger(view?.chapterIndex) ? `Chapter ${view.chapterIndex + 1}` : "");
  const total = view?.ttsNodes?.length || 0;
  const count = total ? ` · ${Math.min((view?.ttsIdx || 0) + 1, total)}/${total}` : "";
  const status = view?.ttsPaused ? "Paused" : "Listening";
  return { title, meta: `${status}${chapter ? ` · ${chapter}` : ""}${count}` };
}

function atelierReaderVoiceLabel(view) {
  const voice = String(view?.ttsVoice || "");
  if (voice.startsWith("kokoro:")) {
    const id = voice.slice(7);
    const match = (view?.narratorChoices || []).find(([cid]) => cid === id);
    return match ? match[1] : "Kokoro";
  }
  if (voice.startsWith("local:")) return "On-device voice";
  if (voice.startsWith("saved:")) return "Saved audio";
  if (voice.startsWith("device:")) {
    const voices = view?.readerVoices?.() || [];
    const match = voices.find((v) => "device:" + v.voiceURI === voice);
    return match?.name || "Device voice";
  }
  const voices = view?.readerVoices?.() || [];
  const auto = typeof view?.autoReaderVoice === "function" ? view.autoReaderVoice(voices) : voices[0];
  return auto?.name || "Device voice";
}

function atelierReaderLiveSentence(view) {
  const nodes = Array.isArray(view?.ttsNodes) ? view.ttsNodes : [];
  const idx = nodes.length
    ? Math.max(0, Math.min(nodes.length - 1, Number(view?.ttsIdx) || 0))
    : 0;
  const block = String(nodes[idx]?.text || "");
  const sentences = Array.isArray(view?.ttsSentences) ? view.ttsSentences : [];
  const sIdx = sentences.length
    ? Math.max(0, Math.min(sentences.length - 1, Number(view?.ttsSentenceIndex) || 0))
    : 0;
  const sentence = sentences.length ? String(sentences[sIdx]?.text || "") : "";
  return String(sentence || block).replace(/\s+/g, " ").trim();
}

function atelierSyncReaderLiveQuoteElement(plugin, el, slug) {
  if (!el) return;
  const active = atelierFindReaderNarrationView(plugin, { slug });
  if (!active?.view?.ttsActive) {
    el.hidden = true;
    return;
  }
  const { view } = active;
  el.hidden = false;
  const paused = Boolean(view.ttsPaused);
  const title = view.bookMeta?.title || view.epub?.title || "Book";
  const chapter =
    view.currentChapterLabel?.() ||
    (Number.isInteger(view.chapterIndex) ? `Chapter ${view.chapterIndex + 1}` : "");
  const total = view.ttsNodes?.length || 0;
  const count = total ? `${Math.min((view.ttsIdx || 0) + 1, total)}/${total}` : "";
  const voice = atelierReaderVoiceLabel(view);
  const sentence = atelierReaderLiveSentence(view);
  const textEl = el.querySelector(".at-book-live-quote-text");
  const statusEl = el.querySelector(".at-book-live-quote-status");
  const detailEl = el.querySelector(".at-book-live-quote-detail");
  if (textEl && textEl.textContent !== sentence) {
    textEl.textContent = sentence;
    try {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      if (!paused && !reduceMotion && typeof textEl.animate === "function") {
        textEl.animate(
          [
            { opacity: 0.35, transform: "translateY(2px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          { duration: 220, easing: "ease-out" }
        );
      }
    } catch (_) {}
  }
  if (statusEl) statusEl.textContent = paused ? "PAUSED" : "LIVE";
  if (detailEl) {
    const showChapter =
      chapter && String(chapter).trim().toLowerCase() !== String(sentence).trim().toLowerCase();
    detailEl.textContent = [showChapter ? chapter : "", count, voice].filter(Boolean).join(" · ");
  }
  el.classList.toggle("is-playing", !paused);
  el.classList.toggle("is-paused", paused);
  el.setAttribute("aria-label", `Return to ${title} narration${chapter ? `, ${chapter}` : ""}`);
}

function atelierSyncReaderLiveQuotes(plugin) {
  if (!plugin || typeof document === "undefined") return;
  document.querySelectorAll("[data-book-live-quote]").forEach((el) => {
    atelierSyncReaderLiveQuoteElement(plugin, el, el.getAttribute("data-book-live-quote") || "");
  });
}

function atelierSyncReaderBookControls(plugin) {
  if (!plugin || typeof document === "undefined") return;
  document.querySelectorAll("[data-book-listen-action]").forEach((btn) => {
    const slug = btn.getAttribute("data-book-listen-action") || "";
    const active = atelierFindReaderNarrationView(plugin, { slug });
    if (!active?.view?.ttsActive) return;
    const playing = !active.view.ttsPaused;
    const isLead = btn.hasAttribute("data-book-listen-lead");
    const label = isLead
      ? playing
        ? "Back to Listening"
        : "Continue Listening"
      : playing
        ? "Listening"
        : "Resume";
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(btn, "headphones", label, { size: isLead ? 13 : 12 });
    } else {
      btn.textContent = label;
    }
    btn.setAttribute("title", playing ? "Back to listening" : "Resume listening");
  });
}

function atelierEnsureReaderAudioPill(plugin) {
  if (plugin._readerAudioPillEl?.isConnected) return plugin._readerAudioPillEl;
  const pill = document.body.createDiv({
    cls: "at-reader-audio-pill",
    attr: { role: "region", "aria-label": "Narration controls" },
  });
  pill.hidden = true;
  const wave = pill.createSpan({ cls: "at-rap-wave", attr: { "aria-hidden": "true" } });
  for (let i = 0; i < 4; i++) wave.createSpan();
  const main = pill.createEl("button", {
    cls: "at-rap-main",
    attr: { type: "button", title: "Back to the book" },
  });
  const titleEl = main.createSpan({ cls: "at-rap-title" });
  const metaEl = main.createSpan({ cls: "at-rap-meta" });
  const toggle = pill.createEl("button", {
    cls: "at-rap-btn at-rap-toggle",
    attr: { type: "button" },
  });
  const stop = pill.createEl("button", {
    cls: "at-rap-btn at-rap-stop",
    attr: { type: "button", title: "Stop narration", "aria-label": "Stop narration" },
  });
  if (typeof setAtButtonContent === "function") setAtButtonContent(stop, "close", "", { size: 12 });
  else stop.setText("×");
  main.onclick = () => {
    const target = plugin._readerAudioPillTarget;
    if (!target?.leaf) return;
    try {
      plugin.app?.workspace?.revealLeaf?.(target.leaf);
      plugin.app?.workspace?.setActiveLeaf?.(target.leaf, { focus: true });
    } catch (_) {}
    atelierSyncReaderAudioPill(plugin);
  };
  toggle.onclick = (e) => {
    e.stopPropagation();
    const view = plugin._readerAudioPillTarget?.view;
    if (view && typeof view.toggleListen === "function") view.toggleListen();
    atelierSyncReaderAudioPill(plugin);
  };
  stop.onclick = (e) => {
    e.stopPropagation();
    const view = plugin._readerAudioPillTarget?.view;
    if (view && typeof view.stopListen === "function") view.stopListen();
    atelierSyncReaderAudioPill(plugin);
  };
  plugin._readerAudioPillEl = pill;
  plugin._readerAudioPillRefs = { main, titleEl, metaEl, toggle };
  return pill;
}

function atelierSyncReaderAudioPill(plugin) {
  if (!plugin || typeof document === "undefined" || !document.body) return;
  atelierSyncReaderLiveQuotes(plugin);
  atelierSyncReaderBookControls(plugin);
  const active = atelierFindReaderNarrationView(plugin);
  const existing = plugin._readerAudioPillEl;
  const activeLeaf = plugin.app?.workspace?.activeLeaf;
  const shouldShow = Boolean(active && active.leaf !== activeLeaf);
  if (!active || !shouldShow) {
    if (existing) existing.hidden = true;
    plugin._readerAudioPillTarget = active || null;
    return;
  }
  const pill = atelierEnsureReaderAudioPill(plugin);
  plugin._readerAudioPillTarget = active;
  const { view } = active;
  const refs = plugin._readerAudioPillRefs;
  const { title, meta } = atelierReaderAudioPillLabel(view);
  refs.titleEl.setText(title);
  refs.metaEl.setText(meta);
  refs.main.setAttribute("aria-label", `Return to ${title} narration`);
  refs.main.setAttribute("title", `Return to ${title}`);
  pill.classList.toggle("is-playing", !view.ttsPaused);
  pill.classList.toggle("is-paused", Boolean(view.ttsPaused));
  pill.classList.toggle("is-stacked", Boolean(document.querySelector(".at-listen-mini")));
  const label = view.ttsPaused ? "Resume narration" : "Pause narration";
  refs.toggle.setAttribute("aria-label", label);
  refs.toggle.setAttribute("title", label);
  if (typeof setAtButtonContent === "function") {
    setAtButtonContent(refs.toggle, view.ttsPaused ? "play" : "pause", "", { size: 13 });
  } else {
    refs.toggle.setText(view.ttsPaused ? "▶" : "Ⅱ");
  }
  pill.hidden = false;
}

function atelierInitReaderAudioPill(plugin) {
  if (!plugin || plugin._readerAudioPillInit) return;
  plugin._readerAudioPillInit = true;
  plugin.syncReaderAudioPill = () => atelierSyncReaderAudioPill(plugin);
  plugin.syncReaderLiveQuoteElement = (el, slug) => atelierSyncReaderLiveQuoteElement(plugin, el, slug);
  plugin.getReaderNarrationForSlug = (slug) => atelierFindReaderNarrationView(plugin, { slug });
  if (typeof plugin.registerEvent === "function" && plugin.app?.workspace?.on) {
    plugin.registerEvent(plugin.app.workspace.on("active-leaf-change", () => plugin.syncReaderAudioPill()));
    plugin.registerEvent(plugin.app.workspace.on("layout-change", () => plugin.syncReaderAudioPill()));
  }
  if (typeof plugin.register === "function") {
    plugin.register(() => {
      plugin._readerAudioPillEl?.remove();
      plugin._readerAudioPillEl = null;
      plugin._readerAudioPillRefs = null;
      plugin._readerAudioPillTarget = null;
    });
  }
}
