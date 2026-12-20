function atelierInspectAudio(view, review, tracks, files, title, add, status) {
  const {app:{vault}} = view.plugin;
  const player = view.plugin._listening ??= createAtelierListening(view.plugin);
  const books = view.getMergedLibraryBooks(view._cachedData || {}).filter(b=>!b.hidden && b.slug);
  const aborter = new AbortController();
  const signal = aborter.signal;
  const info = {durations:[], signature:files ? JSON.stringify(files.map(f=>[f.name,f.size,f.lastModified])) : ""};
  const preview = review.createDiv({cls:"al-preview"});
  review.prepend(preview);
  const art = preview.createEl("img",{attr:{alt:""}});
  art.hidden=true;
  const summary=preview.createDiv({cls:"at-panel-meta",text:"Checking audio…"});
  const fields=review.createDiv({cls:"al-credits"});
  const input=label=>{
    const field=fields.createEl("label",{text:label});
    return field.createEl("input",{cls:"at-lib-dlg-inp",attr:{placeholder:"Optional",maxlength:"160"}});
  };
  const author=input("Author"), narrator=input("Narrator");
  const linkField=review.createEl("label",{text:"Library book"});
  const link=linkField.createEl("select",{cls:"at-lib-dlg-sel"});
  link.createEl("option",{text:"Create a separate audiobook"}).value="";
  const normalize=s=>String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
  const matches=player.items().find(b=>files ? info.signature===b.signature : tracks.length===b.paths.length && tracks.every((p,i)=>p===b.paths[i]));
  const choices=books.filter(k=>!player.items().some(b=>b!==matches && b.id===k.slug));
  for (const k of choices) link.createEl("option",{text:[k.title,k.author].filter(Boolean).join(" · ")}).value=k.slug;
  linkField.hidden=!choices.length;
  let chosen=false;
  const hint=review.createDiv({cls:"at-panel-meta"});
  function suggest(){
    const same=choices.filter(k=>normalize(k.title)===normalize(title.value));
    if (!chosen) link.value=matches?.id || "";
    hint.empty();
    if(matches) {
      hint.textContent="Already on your shelf. Your progress and bookmarks will be kept.";
      add.textContent=link.value && !matches.id ? "Link recording" : "Open existing";
      linkField.hidden=!!matches.id || !choices.length;
    } else if (!link.value && same.length===1) {
      const suggest=hint.createEl("button",{cls:"at-mini-btn",text:"Link to “"+same[0].title+"”",attr:{type:"button"}});
      suggest.onclick=()=>{ chosen=true; link.value=same[0].slug; suggest.remove(); };
    } else if(!link.value && player.items().some(b=>normalize(b.title)===normalize(title.value))) {
      hint.textContent="Another recording has this title. Adding it will keep both editions.";
    }
  }
  link.onchange=()=>{chosen=true;suggest();};
  title.addEventListener("input",()=>{ title.dataset.edited="1"; suggest(); });
  suggest();
  const scan = async i=>{
    const f=files?.[i] || vault.getAbstractFileByPath(tracks[i]);
    if(!f) return;
    const url=files ? URL.createObjectURL(f) : vault.getResourcePath(f);
    try {
      const duration=atelierAudioProbe(url,signal);
      if(i===0){
        try {
          const tags=/\.mp3$/i.test(tracks[i]) ? await atelierMp3Info(url,signal)
            : /\.m4[ab]$/i.test(tracks[i]) ? await atelierAudioMetadata(url,f.size || f.stat?.size,signal) : null;
          if(tags && !signal.aborted) {
            const detected=tags.album || (tracks.length===1 || /\.m4/i.test(tracks[i]) ? tags.title : "");
            if(detected && !title.dataset.edited) title.value=detected;
            if(!author.value) author.value=tags.author || "";
            if(!narrator.value) narrator.value=tags.narrator || "";
            suggest();
            if(tags.cover){
              info.art=await atelierCoverThumbnail(tags.cover);
              art.src=info.art;
              art.hidden=false;
            }
          }
        } catch { /* Files without readable tags keep editable defaults. */ }
      }
      info.durations[i]=await duration;
    } finally { if(files) URL.revokeObjectURL(url); }
  };
  let next=0, scanned=0;
  async function worker(){
    while(next<tracks.length && !signal.aborted){
      const i=next++;
      try { await scan(i); } catch { info.durations[i]=0; }
      scanned++;
      const total=info.durations.reduce((s,d)=>s+d,0);
      summary.textContent=scanned<tracks.length ? "Checking tracks · "+scanned+" / "+tracks.length :
        tracks.length+" track"+(tracks.length===1?"":"s")+" · "+(info.durations.filter(Boolean).length===tracks.length ? atelierAudioStamp(Math.round(total))+" total" : "Duration unavailable");
    }
  }
  const ready=Promise.all(Array.from({length:Math.min(4,tracks.length)},worker));
  const cancel=()=>aborter.abort();
  review.closest("dialog")?.addEventListener("close",cancel,{once:true});
  return {cancel,ready, matches, details(){
    const selected=choices.find(k=>k.slug===link.value);
    return {...info,author:author.value.trim(),narrator:narrator.value.trim(),id:selected?.slug || "",notePath:selected?.vault_note_path || ""};
  }};
}

async function atelierCopyTrack(vault, folder, filename, file, progress) {
  const path=folder+"/"+filename;
  // Stream large tracks in bounded chunks when the vault supports binary append.
  if(file.size>8388608 && vault.adapter.appendBinary && vault.rename){
    const tmp=folder+"/import-"+crypto.randomUUID()+".partial";
    const step=4194304;
    let partial;
    try {
      partial=await vault.createBinary(tmp,await file.slice(0,step).arrayBuffer());
      for(let pos=step;pos<file.size;pos+=step){
        progress(pos);
        await vault.adapter.appendBinary(tmp,await file.slice(pos,pos+step).arrayBuffer());
      }
      if((await vault.adapter.stat(tmp))?.size!==file.size) throw Error("Incomplete audio copy");
      await vault.rename(partial,path);
      return path;
    } catch(error) {
      if(partial?.path===tmp) await vault.delete(partial).catch(()=>{});
      throw error;
    }
  }
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onprogress=e=>progress(e.loaded);
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
  return (await vault.createBinary(path,data)).path;
}
