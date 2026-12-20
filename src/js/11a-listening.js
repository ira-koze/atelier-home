// One playback session per vault. Only references and listening state live on this device.
function openAtelierListening(plugin, book) {
  if (!plugin._listening) plugin._listening = createAtelierListening(plugin);
  plugin._listening.open(book);
}

function mountAtelierAudioImport(view, pane, close) {
  const plugin = view.plugin;
  const vault = plugin.app.vault;
  const accept = ".mp3,.m4b,.m4a,.wav,.ogg,.opus,.flac,.aac";
  const supported = path => accept.split(",").some(ext => path.toLowerCase().endsWith(ext));
  const compare = (a,b) => a.localeCompare(b, undefined, { numeric: true });
  const base = view.getNativeBooksPath(view._cachedData) + "/audiobooks";
  const source = pane.createDiv();
  const review = pane.createDiv({ cls: "al-review" });
  review.hidden = true;
  const status = pane.createDiv({ cls: "at-panel-meta", attr: { role: "status" } });
  const upload = view._mountGuidedBookUploadZone(source, {
    title: "Drop an audiobook here",
    subText: "Choose one file or multiple numbered tracks. Originals stay on your device.",
    buttonText: "Choose audio files…", multiple: true, showDeleteOriginal: false, accept,
    onFiles(files) {
      if (files.some(f => !supported(f.name) || !f.size || /[\\/]/.test(f.name))) {
        status.textContent = "Choose non-empty audio files (" + accept.replaceAll(",", ", ") + ").";
        return;
      }
      files.sort((a,b) => compare(a.name,b.name));
      preview(files.map(f => f.name), files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") : "", files);
    },
  });
  const paths = vault.getFiles().map(f => f.path).filter(supported).sort(compare);
  const groups = new Map();
  for (const p of paths) {
    const dir = p.slice(0, p.lastIndexOf("/") + 1);
    if (!dir) continue;
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push(p);
  }
  if (paths.length) {
    source.createEl("h4", { text: "Already in your vault" });
    const search = source.createEl("input", { cls: "at-lib-dlg-inp", attr: { type: "search", placeholder: "Find a file or folder…", "aria-label": "Find vault audio" } });
    const results = source.createDiv();
    const entries = [...Array.from(groups).filter(([,tracks]) => tracks.length > 1), ...paths.map(path => [path,[path]])];
    const list = () => {
      results.empty();
      const q = search.value.trim().toLowerCase();
      const hits = entries.filter(([path]) => path.toLowerCase().includes(q));
      if (!hits.length) results.createDiv({ cls: "at-panel-meta", text: "No matching audio" });
      let offset = 0;
      function more() {
        for (const [path,tracks] of hits.slice(offset,offset+20)) {
          const label = tracks.length > 1 ? path.split("/").at(-2) : path.split("/").pop().replace(/\.[^.]+$/, "");
          const row = results.createEl("button", { cls: "al-choice", attr: { type:"button" } });
          row.createEl("strong", { text: label + (tracks.length > 1 ? " · " + tracks.length + " tracks" : "") });
          row.createEl("small", { text: path });
          row.onclick = () => preview(tracks, label);
        }
        offset += 20;
        if (offset < hits.length) {
          const next = results.createEl("button", { text: "Show more", attr: { type:"button" } });
          next.onclick = () => { next.remove(); more(); };
        }
      }
      more();
    };
    search.oninput = list;
    list();
  }
  function preview(tracks, fallback, files) {
    status.textContent = "";
    source.hidden = true;
    review.hidden = false;
    review.empty();
    const field = review.createEl("label", { text: "Audiobook title" });
    const title = field.createEl("input", { cls: "at-lib-dlg-inp", attr: { placeholder: "Enter a title", maxlength: "120" } });
    title.value = fallback;
    const trackList = review.createEl("ol");
    for (const track of tracks) trackList.createEl("li", { text: track.split("/").pop() });
    review.createDiv({ cls:"at-panel-meta", text: files ? "A copy will be saved in " + base + "/" : "Uses existing vault files. No copies needed." });
    const actions = review.createDiv({ cls: "al-actions" });
    const change = actions.createEl("button", { text:"Change files", attr:{ type:"button" } });
    const add = actions.createEl("button", { cls:"mod-cta", text:"Add audiobook", attr:{ type:"button" } });
    const inspection = atelierInspectAudio(view,review,tracks,files,title,add,status);
    const progress = review.createEl("progress",{attr:{"aria-label":"Import progress"}});
    progress.hidden=true;
    review.append(trackList,actions);
    change.onclick = () => {
      inspection.cancel();
      source.hidden = false;
      review.hidden = true;
      status.textContent = "";
      upload.triggerBtn.focus();
    };
    title.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) add.click(); };
    const imported = [];
    let folder;
    add.onclick = async () => {
      if(add.disabled) return;
      add.disabled=true;
      await inspection.ready;
      add.disabled=false;
      if (!add.isConnected || review.hidden || pane.style.display==="none") return;
      const label = title.value.trim();
      if (!label) { title.focus(); status.textContent = "Enter a title to continue."; return; }
      add.disabled = change.disabled = title.disabled = true;
      review.querySelectorAll("input,select,button").forEach(el=>el.disabled=true);
      try {
        const details = inspection.details();
        if (files && !inspection.matches) {
          if (!folder) {
            const slug = label.replace(/[^\p{L}\p{N} _-]+/gu," ").trim().slice(0,70) || "Audio";
            await view._ensureVaultDir(base);
            let dir = base + "/" + slug;
            for (let n=2; await vault.adapter.exists(dir); n++) dir = base + "/" + slug + " " + n;
            await vault.createFolder(dir);
            folder = dir;
          }
          progress.hidden=false;
          progress.max=files.reduce((s,f)=>s+f.size,0);
          let done=files.slice(0,imported.length).reduce((s,f)=>s+f.size,0);
          for (let i=imported.length; i<files.length; i++) {
            status.textContent = "Copying track " + (i+1) + " of " + files.length + "…";
            const filename = (files.length > 1 ? String(i+1).padStart(3,"0") + " - " : "") + files[i].name;
            imported.push(await atelierCopyTrack(vault,folder,filename,files[i],bytes=>{
              progress.value=done+bytes;
            }));
            done+=files[i].size;
            progress.value=done;
          }
        }
        plugin._listening ??= createAtelierListening(plugin);
        const show = pane.isConnected && pane.style.display !== "none";
        if (show) close();
        plugin._listening.add(label, inspection.matches?.paths || (files ? imported : tracks), show, details);
        if (!show) {
          new Notice("Added " + label + " to Audiobooks.");
          review.hidden = true;
          source.hidden = false;
          status.textContent = "";
        }
      } catch (err) {
        status.textContent = "Could not add audio. " + err.message + (imported.length ? " Retry to continue from the last copied track." : "");
      } finally { review.querySelectorAll("input,select,button").forEach(el=>el.disabled=false); }
    };
    title.focus();
    title.select();
  }
}
function mountAtelierListeningShelf(parent, plugin) {
  plugin._listening ??= createAtelierListening(plugin);
  const strip = parent.createEl("button", { cls: "al-shelf-strip", attr: { type: "button" } });
  strip.onclick = () => plugin._listening.open();
  plugin._listening.refresh(strip);
}

function createAtelierListening(plugin) {
  const { vault } = plugin.app;
  const key = "atelier.audio.v1:" + (vault.adapter.getBasePath?.() || vault.getName());
  let shelf = [];
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(stored)) shelf = stored.filter(b => Array.isArray(b?.paths) && b.paths.length &&
      b.paths.every(p => typeof p === "string") && b.paths[b.index] && Array.isArray(b.marks));
  } catch { new Notice("Could not read local listening history."); }
  let current, audio, dialog, mini, deadline, timer, update, warned, lastSave = 0;
  let sleepMinutes = 0;

  let metadata, metadataRequest, coverUrl, renderMetadata;
  function refresh(strip) {
    strip.hidden = !shelf.length;
    if (!shelf.length) return;
    strip.empty();
    mountAtIcon(strip.createSpan(), "headphones", { size: 16, accent: true });
    strip.createEl("strong", { text: "Audiobooks" });
    strip.createSpan({ text: shelf[0].title });
    strip.createSpan({ text: "View shelf ›" });
  }
  function refreshShelves() {
    document.querySelectorAll(".al-shelf-strip").forEach(refresh);
  }
  const logKey=key+":seconds";
  let seconds={};
  try { seconds=JSON.parse(localStorage.getItem(logKey)) || {}; } catch {}
  const save = () => {
    try { localStorage.setItem(key, JSON.stringify(shelf)); localStorage.setItem(logKey, JSON.stringify(seconds)); }
    catch {
      try {
        // Keep positions and notes even if cached thumbnails exhaust the storage quota.
        localStorage.setItem(key,JSON.stringify(shelf,(field,value)=>field==="art"?undefined:value));
        localStorage.setItem(logKey,JSON.stringify(seconds));
        return;
      } catch {}
      if (!warned) new Notice("Listening progress could not be saved on this device.");
      warned = true;
    }
  };
  const stamp=atelierAudioStamp;
  function items(){
    let changed=false;
    for (const b of shelf) if(!b.linkId){ b.linkId=crypto.randomUUID(); changed=true; }
    if(changed) save();
    return shelf;
  }
  function listen(id){
    const b=items().find(item=>item.linkId===id);
    if(!b) return;
    open();
    if(current===b) player();
    else load(b,b.index,b.time,false);
  }
  const refreshLibrary=()=>plugin.dispatchMutation?.({force:true});
  const name = path => path.split("/").pop().replace(/\.[^.]+$/, "");
  function button(parent, text, action, cls = "") {
    const el = parent.createEl("button", { text, cls, attr: { type: "button" } });
    el.onclick = action;
    return el;
  }
  let sampledAt=0, previousPosition=0, sleepBoundary=0, exactResume=false;
  function samplePlayback(source){
    const now=performance.now();
    const delta=source.currentTime-previousPosition;
    const elapsed=(now-sampledAt)/1000;
    if(sampledAt && !source.seeking && delta>0 && delta<=elapsed*source.playbackRate+0.4){
      const day=atelierAudioDay();
      seconds[day]=(seconds[day] || 0)+Math.min(elapsed,delta/source.playbackRate);
      current.lastPlayed=Date.now();
    }
    previousPosition=source.currentTime;
    sampledAt=source.paused || source.seeking ? 0 : now;
  }
  function checkpoint(force = false) {
    if (!current || !audio || !audio.readyState || audio.error || current.done) return;
    current.time = audio.currentTime;
    if (force || Date.now() - lastSave > 4000) {
      save();
      lastSave = Date.now();
    }
  }
  function sleep(minutes) {
    sleepMinutes = minutes;
    clearTimeout(timer);
    deadline = 0;
    sleepBoundary=0;
    if (minutes === -1) {
      sleepBoundary=metadata?.chapters?.find(ch=>ch.time>audio.currentTime+0.05)?.time || Infinity;
    } else if (minutes) {
      deadline = Date.now() + minutes * 60000;
      timer = setTimeout(() => { sleepMinutes = deadline = 0; audio?.pause(); update?.(); }, minutes * 60000);
    }
    update?.();
  }
  function release() {
    metadataRequest?.abort();
    if (coverUrl) URL.revokeObjectURL(coverUrl);
    metadata = coverUrl = renderMetadata = null;
    update = null;
    checkpoint(true);
    if (!audio) return;
    samplePlayback(audio);
    sampledAt=0;
    if(!audio.paused) { current.pausedAt=Date.now(); save(); }
    const old = audio;
    audio = null;
    old.pause();
    old.removeAttribute("src");
    old.load();
  }
  function play() {
    const source = audio;
    if(!exactResume && current.pausedAt && Date.now()-current.pausedAt>=600000){
      const position=source.readyState ? source.currentTime : current.time;
      current.time=Math.max(0,position-10);
      if(source.readyState) source.currentTime=current.time;
    }
    current.pausedAt=0;
    exactResume=false;
    source.play().catch(err => {
      if (source === audio && err.name !== "AbortError") new Notice("Playback unavailable. Check the file and audio format.");
    });
  }
  function load(item, index, time, autoplay) {

    release();
    if (current !== item) sleep(0);
    current = item;
    exactResume=false;
    Object.assign(item, { index, time, done: !!item.done && !autoplay && time === item.time });
    shelf = [item, ...shelf.filter(b => b !== item)];
    refreshShelves();
    save();
    const source = audio = new Audio();
    const file = vault.getAbstractFileByPath(item.paths[index]);
    if (!file) new Notice("Missing audio file: " + item.paths[index]);
    source.preload = "metadata";
    source.onloadedmetadata = () => {
      if (source !== audio) return;
      source.playbackRate = item.rate;
      if(Number.isFinite(source.duration)){
        item.durations ??= [];
        item.durations[index]=source.duration;
      }
      source.currentTime = Math.min(item.time, source.duration || item.time);
      update?.();
    };
    source.ontimeupdate = () => {
      if (source !== audio) return;
      samplePlayback(source);
      if(sleepBoundary && source.currentTime>=sleepBoundary){
        const end=sleepBoundary;
        sleep(0);
        source.pause();
        source.currentTime=end;
      }
      checkpoint();
      update?.();
    };
    source.onplaying = () => {
      if(source!==audio) return;
      previousPosition=source.currentTime;
      sampledAt=performance.now();
      item.lastPlayed=Date.now();
      if(!dialog?.open) refreshLibrary();
      update?.();
    };
    source.onseeking=()=>{ if(source===audio) sampledAt=0; };
    source.onseeked=()=>{ if(source===audio) samplePlayback(source); };
    source.onpause = () => {
      if (source !== audio) return;
      samplePlayback(source);
      item.pausedAt=Date.now();
      exactResume=false;
      checkpoint(true);
      update?.();
    };
    source.onended = () => {
      if (source !== audio) return;
      const stop=sleepMinutes===-1;
      if(stop) sleep(0);
      if (index + 1 < item.paths.length) {
        load(item, index + 1, 0, !stop);
        if(stop && !dialog?.open) minimized();
      }
      else {
        item.done = true;
        sleep(0);
        save();
        update?.();
      }
    };
    source.onerror = () => { if (source === audio) update?.(); };
    if (file) source.src = vault.getResourcePath(file);
    if (file && /\.m4[ab]$/i.test(item.paths[index])) {
      metadataRequest = new AbortController();
      atelierAudioMetadata(source.src, file.stat?.size, metadataRequest.signal).then(info => {
        if (source !== audio || !info) return;
        metadata = info;
        if (info.cover) coverUrl = URL.createObjectURL(info.cover);
        if (info.narrator && item.narrator == null) item.narrator=info.narrator;
        if (info.cover && !item.art) atelierCoverThumbnail(info.cover).then(art=>{ item.art=art; save(); }).catch(()=>{});
        if (item.autoTitle && info.title) item.title = info.title;
        if (!item.author && info.author) item.author = info.author;
        save();
        refreshShelves();
        renderMetadata?.();
      }).catch(() => { /* Optional metadata must never interrupt playback. */ });
    }
    if (dialog?.open) {
      if (!autoplay || !dialog.querySelector(".al-picker")) player();
    } else if (autoplay) minimized();
    if (autoplay && file) play();
  }
  function toggle() {
    if (current.done) load(current, 0, 0, true);
    else if (audio.paused) play();
    else audio.pause();
  }
  function minimized() {
    mini?.remove();
    update = null;
    if (!audio || !audio.src) return;
    mini = document.body.createDiv({ cls: "at-listen-mini" });
    const control = button(mini, "", toggle, "is-primary");
    button(mini, current.title, () => open(null, true), "is-title");
    button(mini, "×", () => { audio.pause(); sleep(0); mini.remove(); update = null; plugin.syncReaderAudioPill?.(); }).title = "Pause and dismiss";
    update = () => { control.textContent = current.done ? "Replay" : audio.paused ? "Play" : "Pause"; };
    update();
    plugin.syncReaderAudioPill?.();
  }
  function page(title, back) {
    renderMetadata = null;
    update = null;
    dialog.empty();
    const head = dialog.createDiv({ cls: "al-row" });
    if (back) button(head, "‹ Shelf", library);
    head.createEl("strong", { text: title, cls: "al-grow" });
    button(head, "×", () => dialog.close()).setAttribute("aria-label", "Close player");
    return dialog.createDiv({ cls: "al-body" });
  }
  function library() {
    const body = page("Audiobooks");
    const row = body.createDiv({ cls: "al-row" });
    row.createSpan({ cls: "al-grow al-muted", text: "Your vault · Progress on this device" });
    button(row, "＋ Add audio", () => picker(), "is-primary");
    if (!shelf.length) {
      const hero = body.createDiv({ cls: "al-hero" });
      mountAtIcon(hero.createDiv(), "headphones", { size: 32, accent: true });
      hero.createEl("h2", { text: "Start listening" });
      hero.createDiv({ text: "Choose a recording or a folder of numbered tracks from your vault. You can also link audio from a book’s details." });
    }
    for (const b of shelf) {
      const line = body.createDiv({ cls: "al-row al-item" });
      const info = button(line, "", () => b === current ? player() : load(b, b.index, b.time, false), "al-grow al-info");
      info.createEl("strong", { text: b.title });
      info.createDiv({ cls: "al-muted", text: (b.author ? b.author + " · " : "") +
        (b.done ? "Finished" : "Track " + (b.index + 1) + " of " + b.paths.length + " · " + stamp(b.time)) });
      button(line, b === current && !audio.paused ? "Pause" : b.done ? "Replay" : b.time || b.index ? "Resume" : "Play", () => {
        if (b === current) { toggle(); player(); }
        else load(b, b.done ? 0 : b.index, b.done ? 0 : b.time, true);
      });
    }
  }
  function picker(book, repair) {
    const body = page(repair ? "Relink track" : book ? "Link audio" : "Add audiobook", true);
    body.classList.add("al-picker");
    if (repair) {
      body.createEl("p", { text: "Choose a replacement for " + repair.paths[repair.index] + ". Your position and bookmarks will stay with this track." });
      button(body, "Cancel", player);
    }
    const available = book ? shelf.filter(item => !item.id) : [];
    if (available.length) {
      body.createEl("h4", { text: "Link from your shelf" });
      for (const item of available) {
        button(body, item.title + " · " + stamp(item.time), () => {
          item.id = identity(book);
          item.autoTitle = false;
          item.title = book.title || item.title;
          item.author = book.author || item.author;
          save();
          if (current === item) player();
          else load(item, item.index, item.time, false);
        }, "al-info");
      }
      body.createEl("h4", { text: "Or choose new audio" });
    }
    const title = body.createEl("input", { attr: { placeholder: "Title (defaults to file or folder)", "aria-label": "Audiobook title" } });
    title.value = book?.title || "";
    if (repair) title.remove();
    const query = body.createEl("input", { attr: { type: "search", placeholder: "Search vault audio…", "aria-label": "Search vault audio" } });
    const results = body.createDiv();
    const files = vault.getFiles().map(f => f.path).filter(p => /\.(mp3|m4b|m4a|wav|ogg|opus|flac|aac)$/i.test(p))
      .sort((a,b) => a.localeCompare(b, undefined, { numeric: true }));
    if (!files.length) {
      title.remove();
      query.remove();
      const empty = results.createDiv({ cls: "al-hero" });
      mountAtIcon(empty.createDiv(), "headphones", { size: 30, accent: true });
      empty.createEl("h2", { text: "No audio in this vault yet" });
      empty.createDiv({ text: "Copy an MP3, M4B or other audio file into your vault. For a multi-track book, put the numbered files in one folder." });
      button(empty, "Check again", () => picker(book, repair), "is-primary").focus();
      return;
    }
    const folders = new Map();
    for (const path of files) {
      const dir = path.slice(0, path.lastIndexOf("/") + 1);
      if (!dir) continue;
      if (!folders.has(dir)) folders.set(dir, []);
      folders.get(dir).push(path);
    }
    const entries = [...Array.from(folders).filter(([,paths]) => paths.length > 1), ...files.map(p => [p, [p]])];
    function list() {
      results.empty();
      const hits = entries.filter(([label, paths]) => (!repair || paths.length === 1 && !repair.paths.includes(label)) &&
        label.toLowerCase().includes(query.value.toLowerCase().trim()));
      results.createDiv({ cls: "al-muted", text: hits.length ? repair ? "Select the matching track." : "Choose a file or a folder. Numbered tracks play in order." : "No matching audio." });
      let offset = 0;
      function more() {
        for (const [label, paths] of hits.slice(offset, offset + 50)) {
          const fallback = paths.length > 1 ? label.split("/").at(-2) : name(label);
          const row = button(results, "", () => {
            if (repair) {
              repair.paths[repair.index] = label;
              load(repair, repair.index, repair.time, false);
              return;
            }
            const existing = shelf.find(b => b.paths.length === paths.length && paths.every((p,i) => p === b.paths[i]));
            if (existing) {
              if (book && existing.id && existing.id !== identity(book)) {
                new Notice("Already linked to " + existing.title);
                return;
              }
              if (book) {
                existing.id = identity(book);
                existing.autoTitle = false;
                existing.title = book.title || existing.title;
                existing.author = book.author || existing.author;
                save();
              }

              if (existing === current) player();
              else load(existing, existing.index, existing.time, false);
              return;
            }
            const item = { id: book ? identity(book) : "", title: title.value.trim() || fallback, author: book?.author || "",
              autoTitle: !title.value.trim(), paths, marks: [], rate: 1, index: 0, time: 0 };
            load(item, 0, 0, false);
          }, "al-info al-item");
          row.createEl("strong", { text: fallback + (paths.length > 1 ? " · " + paths.length + " tracks" : "") });
          row.createDiv({ cls: "al-muted", text: label });
        }
        offset += 50;
        if (offset < hits.length) {
          const next = button(results, "Show more", () => { next.remove(); more(); });
        }
      }
      more();
    }
    query.oninput = list;
    list();
    query.focus();
  }
  function player() {
    const b = current;
    const body = page("Listening", true);
    const hero = body.createDiv({ cls: "al-hero" });
    hero.createDiv({ cls: "al-kicker", text: "TRACK " + (b.index + 1) + " / " + b.paths.length });
    const artwork = hero.createEl("img", { cls: "al-artwork", attr: { alt: "" } });
    const heading = hero.createEl("h2", { text: b.title });
    const credits = hero.createDiv();
    const now = hero.createDiv({ cls: "al-muted" });
    const timeline=hero.createDiv({cls:"al-timeline"});
    const ticks=timeline.createDiv({cls:"al-ticks"});
    const seek = timeline.createEl("input", { attr: { type: "range", min: "0", step: "0.1", "aria-label": "Track position" } });
    seek.oninput = () => { exactResume=true; b.done = false; audio.currentTime = Number(seek.value); checkpoint(true); };
    const time = hero.createDiv({ cls: "al-muted" });
    const relink = button(hero, "Relink track", () => picker(null, b));
    const controls = hero.createDiv({ cls: "al-row al-center" });
    button(controls, "−15s", () => { if (audio.readyState) audio.currentTime = Math.max(0, audio.currentTime - 15); });
    const control = button(controls, "Play", toggle, "is-primary");
    button(controls, "+30s", () => { if (audio.readyState) audio.currentTime = Math.min(audio.duration, audio.currentTime + 30); });
    const tools = body.createDiv({ cls: "al-row al-center" });
    const speed = button(tools, b.rate + "×", () => {
      const rates = [0.75, 1, 1.25, 1.5, 1.75, 2];
      b.rate = rates[(rates.indexOf(b.rate) + 1) % rates.length];
      audio.playbackRate = b.rate;
      speed.textContent = b.rate + "×";
      update?.();
      save();
    });
    speed.title = "Change playback speed";
    const clock = button(tools, "", () => {
      const minutes = [0, 15, 30, 45, 60, -1];
      const next = minutes[(minutes.indexOf(sleepMinutes) + 1) % minutes.length];
      sleep(next);
    });
    const endSleep=button(tools,"Sleep at chapter end",()=>sleep(sleepMinutes===-1?0:-1));
    const bookmark = button(tools, "Bookmark", () => {
      const t = Math.floor(audio.currentTime);
      if (!b.marks.some(m => m.index === b.index && m.time === t && !m.note)) {
        b.marks.push({ index: b.index, time: t, created:new Date().toISOString() });
        save();
        marks();
      }
    });
    const capture=button(tools,"Add thought",()=>{
      b.draft ??= {index:b.index,time:Math.floor(audio.currentTime),text:""};
      showDraft();
      thought.focus();
    });
    const composer=body.createDiv({cls:"al-thought"});
    const anchor=composer.createDiv({cls:"al-muted"});
    const thought=composer.createEl("textarea",{attr:{placeholder:"What stood out?",rows:3,"aria-label":"Listening thought"}});
    const noteActions=composer.createDiv({cls:"al-row"});
    const noteStatus=composer.createDiv({cls:"al-muted",attr:{role:"status"}});
    function showDraft(){
      composer.hidden=!b.draft;
      if(!b.draft) return;
      anchor.textContent="Track "+(b.draft.index+1)+" · "+stamp(b.draft.time);
      thought.value=b.draft.text;
    }
    thought.oninput=()=>{if(b.draft) b.draft.text=thought.value;};
    const commit=button(noteActions,"Save to book note",async()=>{
      const draft=b.draft;
      if(!draft?.text.trim() || commit.dataset.busy) return;
      const text=draft.text.trim();
      commit.dataset.busy="true";
      commit.disabled=thought.disabled=discard.disabled=true;
      try{
        b.linkId ??= crypto.randomUUID();
        save();
        const slug=b.id || "audio-"+b.linkId;
        const existing=b.notePath && vault.getAbstractFileByPath(b.notePath);
        const file=existing || await plugin.ensureSmartBookNote({title:b.title,author:b.author,slug,vault_note_path:b.notePath || "",format:"Audiobook"});
        if(!file || !/\.md$/i.test(file.path)) throw Error("Book note unavailable");
        b.notePath=file.path;
        const params=new URLSearchParams({vault:vault.getName(),id:b.linkId,track:draft.index,time:draft.time});
        const link="[Track "+(draft.index+1)+" · "+stamp(draft.time)+"](obsidian://atelier-listen?"+params+")";
        await vault.append(file,"\n- "+link+" "+text.replace(/\n/g,"\n  ")+"\n");
        b.marks.push({index:draft.index,time:draft.time,note:text,created:new Date().toISOString()});
        delete b.draft;
        showDraft();
        marks();
        new Notice("Saved to "+file.path);
        plugin.dispatchMutation?.({paths:[file.path]});
      } catch(err){
        noteStatus.textContent="Could not save. "+err.message;
      } finally {
        delete commit.dataset.busy;
        commit.disabled=thought.disabled=discard.disabled=false;
        save();
      }
    },"is-primary");
    const discard=button(noteActions,"Cancel",()=>{delete b.draft; showDraft(); save();});
    showDraft();
    const chapterList = body.createDiv();
    let chapterButtons = [], activeChapter = -1;
    renderMetadata = () => {
      artwork.hidden = !(coverUrl || b.art);
      if (!artwork.hidden) {
        artwork.onload=()=>{
          try{
            const c=document.createElement("canvas").getContext("2d");
            c.drawImage(artwork,0,0,1,1);
            const rgb=c.getImageData(0,0,1,1).data;
            hero.style.setProperty("--al-wash","rgb("+rgb[0]+","+rgb[1]+","+rgb[2]+")");
          } catch {}
        };
        artwork.src=coverUrl || b.art;
      }
      heading.textContent = b.title;
      credits.textContent = [b.author, b.narrator && "Read by " + b.narrator].filter(Boolean).join(" · ");
      chapterList.empty();
      activeChapter = -1;
      now.textContent = b.title === name(b.paths[b.index]) ? "" : name(b.paths[b.index]);
      if (metadata?.chapters.length) {
        const chapters = chapterList.createEl("details");
        chapters.createEl("summary", { text: "Chapters (" + metadata.chapters.length + ")" });
        chapterButtons = metadata.chapters.map(ch => button(chapters, stamp(ch.time) + " · " + ch.title, () => {
          if (!audio.readyState) return;
          b.done = false;
          exactResume=true;
          audio.currentTime = ch.time;
          checkpoint(true);
          update?.();
        }, "al-info"));
      }
      update?.();
    };
    renderMetadata();
    const saved = body.createDiv();
    function marks() {
      saved.empty();
      if (b.marks.length) saved.createEl("h4", { text: "Bookmarks" });
      for (const m of b.marks) {
        const row = saved.createDiv({ cls: "al-row" });
        const label = m.label || m.note || name(b.paths[m.index]);
        const jump = button(row, stamp(m.time) + " · " + label, () => load(b, m.index, m.time, true), "al-grow is-title");
        jump.title = label;
        button(row, "Edit", () => {
          const field = row.createEl("input", { cls: "al-grow", attr: { "aria-label": "Bookmark name", maxlength: "100" } });
          field.value = m.label || "";
          row.replaceChildren(field);
          const commit = () => {
            m.label = field.value.trim();
            save();
            marks();
          };
          button(row, "Save", commit);
          button(row, "Cancel", marks);
          field.onkeydown = e => {
            if (e.isComposing) return;
            if (e.key === "Enter") commit();
            if (e.key === "Escape") { e.preventDefault(); marks(); }
          };
          field.focus();
        });
        button(row, "Copy", async () => {
          b.linkId ??= crypto.randomUUID();
          save();
          const query = new URLSearchParams({ vault: vault.getName(), id: b.linkId, track: m.index, time: m.time });
          const text = (b.title + " · " + label).replace(/[\[\]\\\r\n]/g, " ");
          try {
            await navigator.clipboard.writeText("[" + text + " · " + stamp(m.time) + "](obsidian://atelier-listen?" + query + ")");
            new Notice("Copied listening link for your note.");
          } catch { new Notice("Could not copy the listening link."); }
        }).title = "Copy Markdown link to this position";
        button(row, "Remove", () => { b.marks.splice(b.marks.indexOf(m), 1); save(); marks(); });
      }
    }
    marks();
    if (b.paths.length > 1) {
      body.createEl("h4", { text: "Tracks" });
      b.paths.forEach((p,i) => button(body, (i + 1) + "   " + name(p), () => load(b, i, 0, true),
        "al-info" + (i === b.index ? " is-current" : "")));
    }
    button(body, "Remove from audiobooks", () => {
      if (!window.confirm("Remove this link, progress and bookmarks? Audio files will stay in your vault.")) return;
      release();
      sleep(0);
      shelf = shelf.filter(item => item !== b);
      refreshLibrary();
      refreshShelves();
      current = null;
      save();
      library();
    }, "al-remove");
    update = () => {
      if (chapterButtons.length) {
        const index = metadata.chapters.findLastIndex(ch => ch.time <= audio.currentTime);
        if (index !== activeChapter) {
          chapterButtons[activeChapter]?.classList.remove("is-current");
          chapterButtons[index]?.classList.add("is-current");
          activeChapter = index;
          now.textContent = metadata.chapters[index]?.title || "";
        }
      }
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      if(duration && chapterButtons.length && !ticks.childElementCount){
        metadata.chapters.forEach((ch,i)=>{
          if(!i || ch.time>=duration) return;
          const tick=button(ticks,"",()=>chapterButtons[i].click());
          tick.title=ch.title+" · "+stamp(ch.time);
          tick.setAttribute("aria-label",tick.title);
          tick.style.left=(100*ch.time/duration)+"%";
        });
      }
      seek.disabled = !duration;
      seek.max = String(duration);
      seek.value = String(audio.currentTime);
      control.textContent = b.done ? "Replay" : audio.paused ? "Play" : "Pause";
      control.disabled = !audio.src || !!audio.error;
      relink.hidden = !control.disabled;
      capture.disabled = bookmark.disabled = !duration || control.disabled;
      time.textContent = control.disabled ? "File missing or unsupported" : b.done ? "Finished" :
        stamp(audio.currentTime) + " / " + stamp(duration) + (duration ? " · " + stamp((duration - audio.currentTime) / b.rate) + " left" : "");
      const later=b.durations?.slice(b.index+1) || [];
      if(duration && !b.done && later.length && later.filter(Boolean).length===b.paths.length-b.index-1){
        const left=(duration-audio.currentTime+later.reduce((sum,d)=>sum+d,0))/b.rate;
        time.textContent=stamp(audio.currentTime)+" / "+stamp(duration)+" · "+stamp(left)+" left in book";
      }
      endSleep.textContent=sleepMinutes===-1 ? "Cancel sleep" : chapterButtons.length ? "Sleep at chapter end" : "Sleep at track end";
      clock.textContent = sleepMinutes===-1 ? (Number.isFinite(sleepBoundary) ? "Until chapter end" : "Until track end") : deadline ? "Sleep · " + Math.max(0, Math.ceil((deadline - Date.now()) / 60000)) + "m" : "Sleep off";
    };
    update();
  }
  const identity = book => String(book.slug || JSON.stringify([book.title, book.author]));
  function open(book, resume) {
    mini?.remove();
    plugin.syncReaderAudioPill?.();
    if (!dialog?.open) {
      dialog = document.body.createEl("dialog", { cls: "at-listen", attr: { "aria-label": "Audiobooks" } });
      dialog.onkeydown = e => e.stopPropagation();
      dialog.onclose = event => {
        event.target.remove();
        if (event.target !== dialog) return;

        renderMetadata = null;

        update = null;
        if (audio && !audio.paused) minimized();
        refreshLibrary();

      };
      dialog.showModal();
    }
    const b = book && items().find(item => item.id === identity(book) || item.linkId === book.audioId);
    if (book && !b) picker(book);
    else if (b && b !== current) load(b, b.index, b.time, false);
    else if (b || resume) player();
    else library();
  }
  const flush = () => checkpoint(true);
  window.addEventListener("pagehide", flush);
  function rename(from, to) {
    const oldTrack = current?.paths[current.index];
    let changed = false;
    for (const b of shelf) {
      if(b.notePath && (b.notePath===from || b.notePath.startsWith(from+"/"))){
        b.notePath=to+b.notePath.slice(from.length);
        changed=true;
      }
      b.paths = b.paths.map(path => {
        if (path !== from && !path.startsWith(from + "/")) return path;
        changed = true;
        return to + path.slice(from.length);
      });
    }
    if (!changed) return;
    save();
    if (current && oldTrack !== current.paths[current.index]) {
      checkpoint(true);
      const playing = !audio.paused;
      load(current, current.index, current.time, playing);
    }
  }
  function openLink(params) {
    const item = params.id && shelf.find(b => b.linkId === params.id);
    const index = Number(params.track);
    const time = Number(params.time);
    if (!item || !Number.isSafeInteger(index) || !item.paths[index] || !Number.isSafeInteger(time) || time < 0) {
      new Notice("Listening position unavailable on this device.");
      return;
    }
    open();
    load(item, index, time, false);
    exactResume=true;
  }
  function add(title, paths, show, details={}) {
    const existing = shelf.find(b => b.paths.length === paths.length && paths.every((p,i) => b.paths[i] === p));
    const item = existing || { title, paths, marks: [], index: 0, time: 0, rate: 1, id: "" };
    if (!existing) {
      Object.assign(item,details,{linkId:crypto.randomUUID()});
      shelf.unshift(item);
    } else if(details.id && !item.id){
      item.id=details.id;
      item.notePath=details.notePath;
    }
    refreshLibrary();
    save();
    refreshShelves();
    if (!show) return;
    open();
    if (current === item) player();
    else load(item, item.index, item.time, false);
  }
  function editRecording(id, fields) {
    const item = items().find(b => b.linkId === id);
    if (!item || !fields.title.trim()) return false;
    item.title = fields.title.trim();
    item.author = fields.author.trim();
    item.narrator = fields.narrator.trim();
    item.autoTitle = false;
    save();
    refreshShelves();
    if (item === current && mini?.isConnected) mini.querySelector(".is-title").textContent = item.title;
    refreshLibrary();
    return true;
  }
  return { open, add, refresh, rename, openLink, items, listen, seconds, editRecording, destroy() {
    window.removeEventListener("pagehide", flush);
    clearTimeout(timer);
    release();
    mini?.remove();
    plugin.syncReaderAudioPill?.();
    dialog?.remove();
  } };
}
