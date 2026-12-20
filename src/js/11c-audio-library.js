function atelierAudioStamp(seconds) {
  const t = Math.max(0, Math.floor(seconds || 0));
  const pad = n => String(n).padStart(2,"0");
  return (t >= 3600 ? Math.floor(t / 3600) + ":" : "") + pad(Math.floor(t / 60) % 60) + ":" + pad(t % 60);
}

function atelierAudioProgress(item) {
  const durations = item.durations || [];
  const total = durations.reduce((a,b) => a + (b || 0),0);
  const position = durations.slice(0,item.index).reduce((a,b) => a + (b || 0),0) + item.time;
  return item.done ? 100 : durations.filter(Boolean).length === item.paths.length && total
    ? Math.min(99, Math.floor(100 * position / total)) : 0;
}

function atelierBookFormat(book, filter) {
  if (!filter || filter === "all") return true;
  if (filter === "audiobook") return !!book.audioId;
  if (filter === "ebook") return !book.audioOnly && !!(book.local_path || book.local_epub_path || book.remote_path ||
    /^(epub|pdf|txt|html|cbz|fb2|md|ebook)$/i.test(book.format));
  return String(book.format || "").toLowerCase() === filter.toLowerCase();
}

// Project local recordings onto catalog entries without changing reader state or catalog storage.
function atelierAudioCatalog(books, shelf) {
  const result = books.slice();
  for (const b of shelf) {
    const slug = b.id || "audio-" + b.linkId;
    const idx = result.findIndex(k => k.slug === slug || (b.notePath && k.vault_note_path === b.notePath));
    const existing = result[idx];
    if (existing?.hidden) continue;
    const standalone = !(existing?.local_path || existing?.remote_path || existing?.local_epub_path || existing?.epub_path);
    const row = { ...existing, slug: existing?.slug || slug, title: standalone ? b.title : existing.title || b.title,
      author: standalone ? b.author || existing?.author || "" : existing.author || b.author || "", vault_note_path: existing?.vault_note_path || b.notePath || "",
      audioId: b.linkId, audioOnly: standalone, audioActive: !b.done && !!(b.lastPlayed || b.time || b.index),
      audioProgress: atelierAudioProgress(b), audioTime: b.time, audioTrack: b.index + 1, narrator: b.narrator,
      last_opened_ms: Math.max(existing ? CORE.parseBookLastOpenedMs(existing) : 0, b.lastPlayed || 0) };
    if (row.vault_note_path) b.notePath = row.vault_note_path;
    if (standalone) Object.assign(row, { format:"Audiobook", category:existing?.category || "Audiobooks",
      downloaded:true, progress:row.audioProgress, status:b.done ? "finished" : row.audioActive ? "reading" : "unread" });
    if (idx < 0) result.push(row);
    else result[idx] = row;
  }
  return result;
}

function atelierAudioHighlights(shelf) {
  return shelf.flatMap(b => b.marks.map(m => ({
    audioLink:{ id:b.linkId, track:m.index, time:m.time },
    id:"audio-" + b.linkId + "-" + m.index + "-" + m.time, slug:b.id || "audio-" + b.linkId,
    bookTitle:b.title, author:b.author || "", chapterTitle:"Track " + (m.index + 1) + " · " + atelierAudioStamp(m.time),
    text:m.label || m.note || "Listening bookmark", note:m.label ? m.note || "" : "",
    created:m.created || "", color:"blue"
  })));
}

function atelierAudioDay() {
  const d = new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}

function atelierCombinedReadingLog(readingLog, seconds) {
  const combined = { ...readingLog };
  for (const [day, value] of Object.entries(seconds)) {
    const minutes = Math.floor(value / 60);
    if (minutes > 0) combined[day] = Number(combined[day] || 0) + minutes;
  }
  return combined;
}

async function atelierAudioProbe(url, signal) {
  return new Promise(resolve => {
    const el = new Audio();
    const finish = () => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", finish);
      el.onloadedmetadata = el.onerror = null;
      resolve(Number.isFinite(el.duration) ? el.duration : 0);
      el.removeAttribute("src");
      el.load();
    };
    const timeout = setTimeout(finish, 6000);
    signal.addEventListener("abort",finish,{once:true});
    el.preload = "metadata";
    el.onloadedmetadata = el.onerror = finish;
    el.src = url;
  });
}

async function atelierCoverThumbnail(blob) {
  const image = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 240 / Math.max(image.width,image.height));
  canvas.width = Math.max(1, Math.round(image.width*scale));
  canvas.height = Math.max(1, Math.round(image.height*scale));
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg",0.76);
}

// ID3v2.3/2.4 text and picture frames. Read only the tag, even for long books.
async function atelierMp3Info(url, signal) {
  const response = await fetch(url,{headers:{Range:"bytes=0-5242879"},signal});
  const reader = response.body.getReader();
  const bytes = new Uint8Array(5242880);
  const size = i => bytes[i]*2097152 + bytes[i+1]*16384 + bytes[i+2]*128 + bytes[i+3];
  let n=0, limit=10;
  try {
    while (n<limit) {
      const {done,value}=await reader.read();
      if (done) break;
      const part=value.subarray(0,bytes.length-n);
      bytes.set(part,n);
      n+=part.length;
      if (n>=10) {
        if (String.fromCharCode(...bytes.slice(0,3))!=="ID3" || ![3,4].includes(bytes[3])) return {};
        limit=Math.min(bytes.length,10+size(6));
      }
    }
  } finally { await reader.cancel(); }
  const info={};
  const view=new DataView(bytes.buffer);
  for(let i=10;i+10<=Math.min(n,limit);) {
    const key=String.fromCharCode(...bytes.slice(i,i+4));
    const length=bytes[3]===4 ? size(i+4) : view.getUint32(i+4);
    i+=10;
    const end=i+length;
    if(!length || end>n) break;
    const enc=bytes[i];
    if(key==="APIC") {
      let pos=bytes.indexOf(0,i+1)+2;
      const width=enc===1 || enc===2 ? 2 : 1;
      while(pos<end && (bytes[pos] || (width===2 && bytes[pos+1]))) pos+=width;
      pos+=width;
      if(pos<end && [137,255].includes(bytes[pos])) info.cover=new Blob([bytes.slice(pos,end)],{type:bytes[pos]===137?"image/png":"image/jpeg"});
    } else if(key.startsWith("T") && length<4096) {
      const codec=["windows-1252",bytes[i+1]===254?"utf-16be":"utf-16le","utf-16be","utf-8"][enc];
      const val=new TextDecoder(codec).decode(bytes.slice(i+1,end)).replace(/\0+$/,"").trim();
      if(key==="TALB") info.album=val;
      if(key==="TIT2") info.title=val;
      if(key==="TPE1") info.author=val;
      if(key==="TXXX" && /^narrator\0/i.test(val)) info.narrator=val.split("\0")[1];
    }
    i=end;
  }
  return info;
}

function mountAtelierAudioDetails(dialog, item, listening, close) {
  const stamp = atelierAudioStamp;
  const button = (parent, text, onclick, cls = "at-mini-btn") => {
    const el = parent.createEl("button", { text, cls, attr: { type: "button" } });
    el.onclick = onclick;
    return el;
  };
  const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
  const head = frame.createDiv({ cls: "at-lib-dlg-head" });
  head.createEl("h2", { cls: "at-lib-dlg-title", text: "Audiobook details" });
  button(head, "×", close, "at-lib-dlg-close").setAttribute("aria-label", "Close audiobook details");
  const body = frame.createDiv({ cls: "at-lib-dlg-body" });
  const intro = body.createDiv({ cls: "al-detail-intro" });
  const art = intro.createDiv({ cls: "al-detail-art" });
  if (item.art) art.createEl("img", { attr: { src: item.art, alt: "" } });
  else mountAtIcon(art, "headphones", { size: 34, accent: true });
  const credits = intro.createDiv();
  credits.createEl("h3", { text: item.title });
  if (item.author) credits.createDiv({ text: item.author });
  if (item.narrator) credits.createDiv({ cls: "at-panel-meta", text: "Read by " + item.narrator });

  const durations = item.durations || [];
  const count = item.paths.length;
  const known = durations.filter(d => d > 0).length === count;
  const total = durations.reduce((sum,d) => sum + (d || 0), 0);
  const formats = [...new Set(item.paths.map(p => p.split(".").pop().toUpperCase()))];
  const rate = item.rate || 1;
  credits.createDiv({ cls: "at-panel-meta", text: [...formats, known && stamp(total), rate + "×"].filter(Boolean).join(" · ") });
  const progress = body.createDiv({ cls: "al-position" });
  const line = progress.createDiv({ cls: "al-detail-row" });
  const at = line.createEl("strong");
  const left = line.createSpan({ cls: "at-panel-meta" });
  const bar = progress.createEl("progress", { attr: { max: "100", "aria-label": "Listening progress" } });
  function syncPosition() {
    const elapsed = durations.slice(0, item.index).reduce((sum,d) => sum + (d || 0), 0) + item.time;
    at.textContent = item.done ? "Finished" : "Track " + (item.index + 1) + " of " + count + " · " + stamp(item.time);
    bar.hidden = !known;
    bar.value = atelierAudioProgress(item);
    left.textContent = item.done ? "100%" : known ? stamp((total - elapsed) / rate) + " left" : "";
  }
  syncPosition();
  const timer = setInterval(syncPosition, 1000);
  dialog.addEventListener("close", () => clearInterval(timer), { once: true });
  button(progress, "Open player", () => { close(); listening.listen(item.linkId); }, "mod-cta");
  const jump = (index, time) => {
    close();
    listening.openLink({ id: item.linkId, track: index, time });
  };
  const section = text => {
    const el = body.createEl("details");
    el.createEl("summary", { text });
    return el;
  };
  const tracks = section("Tracks (" + count + ")");
  item.paths.forEach((path,i) => {
    const row = button(tracks, "", () => jump(i, 0), "al-detail-row");
    row.title = path;
    row.createSpan({ text: (i + 1) + ". " + path.split("/").pop() });
    if (durations[i]) row.createSpan({ cls: "at-panel-meta", text: stamp(durations[i]) });
    if (item.index === i) row.classList.add("is-current");
  });
  if (item.marks.length) {
    const marks = section("Bookmarks and thoughts (" + item.marks.length + ")");
    for (const mark of item.marks) {
      const row = button(marks, "", () => jump(mark.index, mark.time), "al-detail-row");
      row.createSpan({ text: mark.label || mark.note || "Bookmark" });
      row.createSpan({ cls: "at-panel-meta", text: "Track " + (mark.index + 1) + " · " + stamp(mark.time) });
    }
  }
  const edit = section("Edit recording details");
  const inputs = {};
  for (const key of ["title", "author", "narrator"]) {
    const label = edit.createEl("label", { text: key[0].toUpperCase() + key.slice(1) });
    const input = label.createEl("input", { cls: "at-lib-dlg-inp", attr: { type: "text", maxlength: "160" } });
    input.value = item[key] || "";
    inputs[key] = input;
  }
  button(edit, "Save changes", () => {
    if (!inputs.title.value.trim()) return inputs.title.focus();
    const fields = Object.fromEntries(Object.entries(inputs).map(([key, el]) => [key, el.value]));
    if (listening.editRecording(item.linkId, fields)) close();
  }, "mod-cta");
}
