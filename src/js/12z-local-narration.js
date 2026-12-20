// On-device narration. Only binary audio crosses back from the isolated worker.
// Keep downloaded modules out of the Obsidian origin and vault.
const AT_KOKORO_WORKER = `
let ort, session, vocab, voices, phonemize;
async function load(buffer) {
  const url = URL.createObjectURL(new Blob([buffer], {type:"text/javascript"}));
  try { return await import(url); } finally { URL.revokeObjectURL(url); }
}
async function init(files) {
  ort = await load(files.runtime);
  ({phonemize} = await load(files.speech));
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmBinary = files.wasm;
  vocab = JSON.parse(new TextDecoder().decode(files.tokens)).model.vocab;
  voices = files.voices;
  session = await ort.InferenceSession.create(new Uint8Array(files.model), {executionProviders:["wasm"], enableCpuMemArena:false, enableMemPattern:false});
}
async function read(text,id) {
  const result = await phonemize(text, id[0] === "b" ? "en-gb" : "en-us");
  const ipa = (Array.isArray(result) ? result.join(" ") : result).replace(/r/g,"ɹ").replace(/ʲ/g,"j").replace(/ɬ/g,"l").replace(/x/g,"k").replace(/ɐ/g,"ə").replace(/tʃ/g,"ʧ").replace(/dʒ/g,"ʤ");
  const ids = Array.from(ipa, c => vocab[c]).filter(Number.isInteger);
  if (!ids.length) throw Error("Could not pronounce this passage.");
  if (ids.length > 510) throw Error("Passage too long.");
  const style = new Float32Array(voices[id], Math.min(ids.length,voices[id].byteLength/1024-1)*1024,256);
  const output = await session.run({
    input_ids:new ort.Tensor("int64", BigInt64Array.from([0,...ids,0], BigInt), [1,ids.length+2]),
    style:new ort.Tensor("float32",style,[1,256]),
    speed:new ort.Tensor("float32",new Float32Array([1]),[1])
  });
  const waveform = output[session.outputNames[0]];
  const samples = waveform.data.slice();
  for (const t of Object.values(output)) t.dispose?.();
  return samples;
}
onmessage = async ({data}) => {
  try {
    if (data.files) await init(data.files);
    const samples = await read(data.text,data.voice);
    postMessage({samples},[samples.buffer]);
  } catch(e) { postMessage({error:String(e.message || e).slice(0,180)}); }
};
`;

class AtelierLocalNarration {
  constructor() {
    this.key = "atelier.kokoro.q8.v1";
    this.ready = window.localStorage.getItem(this.key) === "1";
  }

  async storage() {
    if (this.db) return this.db;
    return new Promise((resolve,reject) => {
      const req = indexedDB.open(this.key,1);
      req.onupgradeneeded = () => req.result.createObjectStore("assets");
      req.onsuccess = () => { this.db = req.result; resolve(this.db); };
      req.onerror = () => reject(req.error);
    });
  }

  async asset(name,value) {
    const db = await this.storage();
    return new Promise((resolve,reject) => {
      const tx = db.transaction("assets",value === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore("assets");
      const req = name === null ? store.clear() : value === undefined ? store.get(name) : store.put(value,name);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error || Error("Device storage unavailable."));
    });
  }

  async install(report, signal) {
    if (!globalThis.WebAssembly || !globalThis.indexedDB || !globalThis.BigInt64Array || !globalThis.Worker)
      throw Error("This device lacks required browser features.");
    const hf = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/";
    const ort = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
    const assets = [
      ["runtime",ort+"ort.wasm.bundle.min.mjs",10000],
      ["speech","https://cdn.jsdelivr.net/npm/phonemizer@1.2.1/dist/phonemizer.js",100000],
      ["wasm",ort+"ort-wasm-simd-threaded.wasm",1000000],
      ["tokens",hf+"tokenizer.json",500],
      ...["af_heart","am_michael","bf_emma","bm_george"].map(id=>[id,hf+"voices/"+id+".bin",256000]),
      ["model",hf+"onnx/model_quantized.onnx",90000000]
    ];
    for (const [name,url,min] of assets) {
      if (signal.aborted) return;
      report("Checking " + name + "...");
      if ((await this.asset(name))?.byteLength >= min) continue;
      if (signal.aborted) return;
      report("Downloading " + name + "...");
      const res = await fetch(url,{signal,credentials:"omit",referrerPolicy:"no-referrer"});
      if (!res.ok) throw Error("Download failed for " + name + " (" + res.status + ").");
      let buffer;
      if (name === "model" && res.body?.getReader) {
        const reader = res.body.getReader();
        const length = Number(res.headers.get("content-length")) || 0;
        const dest = new Uint8Array(length >= min && length <= 100000000 ? length : 100000000);
        let offset = 0, mb = 0;
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          if (signal.aborted) { await reader.cancel(); return; }
          if (offset + part.value.length > dest.length) {
            await reader.cancel();
            throw Error("Unexpected model size.");
          }
          dest.set(part.value,offset);
          offset += part.value.length;
          if (Math.floor(offset/1000000) > mb) {
            mb = Math.floor(offset/1000000);
            report("Downloading Kokoro... " + mb + " MB of about 92 MB");
          }
        }
        if (length && offset !== length) throw Error("Download interrupted.");
        buffer = offset === dest.length ? dest.buffer : dest.buffer.slice(0,offset);
      } else buffer = await res.arrayBuffer();
      if (signal.aborted) return;
      if (buffer.byteLength < min || new Uint8Array(buffer)[0] === 60) throw Error("Incomplete download for " + name + ".");
      await this.asset(name,buffer);
    }
    if (signal.aborted) return;
    report("Testing Heart on this device...");
    await this.render("Ready to read.", "af_heart", () => !signal.aborted);
    if (signal.aborted) return;
    window.localStorage.setItem(this.key,"1");
    this.ready = true;
  }

  async remove() {
    this.close();
    this.ready = false;
    window.localStorage.removeItem(this.key);
    await this.asset(null,true);
  }

  close() {
    this.rejectPending?.(Error("Narration stopped."));
    this.port?.close();
    this.frame?.remove();
    this.port = this.frame = null;
    this.loaded = false;
  }

  async open() {
    const frame = this.frame = document.createElement("iframe");
    frame.hidden = true;
    frame.setAttribute("sandbox","allow-scripts");
    frame.setAttribute("aria-hidden","true");
    // The opaque frame owns the worker. It cannot access app storage or the network.
    frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src 'none'">
<script>
addEventListener("message", e => {
  if (e.source !== parent || !e.ports[0]) return;
  const port = e.ports[0];
  try {
    const worker = new Worker(URL.createObjectURL(new Blob([e.data],{type:"text/javascript"})));
    worker.onerror = () => port.postMessage({error:"Voice worker unavailable."});
    worker.onmessage = ({data}) => port.postMessage(data,data.samples ? [data.samples.buffer] : []);
    port.onmessage = ({data}) => worker.postMessage(data,data.buffers || []);
    port.postMessage({ready:true});
  } catch(e) { port.postMessage({error:String(e)}); }
},{once:true});
</script>`;
    const channel = new MessageChannel();
    this.port = channel.port1;
    const ready = this.exchange(null,10000);
    frame.onload = () => {
      if (this.frame === frame) frame.contentWindow.postMessage(AT_KOKORO_WORKER,"*",[channel.port2]);
    };
    document.body.appendChild(frame);
    await ready;
  }

  exchange(payload,timeout = 120000) {
    return new Promise((resolve,reject) => {
      const done = (err,data) => {
        clearTimeout(timer);
        this.rejectPending = null;
        err ? reject(err) : resolve(data);
      };
      const timer = setTimeout(() => done(Error("Device took too long to respond.")),timeout);
      this.rejectPending = done;
      this.port.onmessage = ({data}) => done(data.error ? Error(data.error) : null,data);
      if (payload) this.port.postMessage(payload,payload.buffers || []);
    });
  }

  render(text,voice,current) {
    const run = async () => {
      if (!current()) throw Error("Cancelled");
      if (!this.port) await this.open();
      const samples = [];
      let length = 0;
      let rest = text.trim();
      while (rest && current()) {
        let end = Math.min(rest.length,155);
        if (rest.length > end) {
          const head = rest.slice(0,end);
          const pause = Math.max(head.lastIndexOf(". "),head.lastIndexOf("! "),head.lastIndexOf("? "));
          end = pause > 45 ? pause+1 : head.lastIndexOf(" ") || end;
          if (end < 1) end = 155;
        }
        const payload = {text:rest.slice(0,end),voice};
        rest = rest.slice(end).trimStart();
        if (!this.loaded) {
          const files = payload.files = {voices:{}};
          for (const key of ["runtime","speech","wasm","tokens","af_heart","am_michael","bf_emma","bm_george","model"]) {
            const bytes = await this.asset(key);
            if (!bytes) throw Error("Download missing. Reinstall the voice pack.");
            (key.includes("_") ? files.voices : files)[key] = bytes;
          }
          payload.buffers = [files.model,files.runtime,files.speech,files.wasm,files.tokens,...Object.values(files.voices)];
        }
        if (!current()) throw Error("Cancelled");
        const result = await this.exchange(payload);
        this.loaded = true;
        const part = result.samples;
        if (!(part instanceof Float32Array) || !part.length || part.length > 24000*120 ||
            !part.some(x=>Number.isFinite(x) && Math.abs(x)>0.0001)) throw Error("No audible speech generated.");
        samples.push(part);
        length += part.length;
      }
      if (!current()) throw Error("Cancelled");
      const buffer = new ArrayBuffer(44+length*2), view = new DataView(buffer);
      for (const [n,str] of [[0,"RIFF"],[8,"WAVEfmt "],[36,"data"]])
        for (let i=0;i<str.length;i++) view.setUint8(n+i,str.charCodeAt(i));
      for (const [n,v] of [[4,36+length*2],[16,16],[24,24000],[28,48000],[40,length*2]]) view.setUint32(n,v,true);
      for (const [n,v] of [[20,1],[22,1],[32,2],[34,16]]) view.setUint16(n,v,true);
      let at = 44;
      for (const part of samples) for (const x of part) {
        view.setInt16(at,Math.max(-1,Math.min(1,x))*32767,true);
        at += 2;
      }
      return {arrayBuffer:buffer};
    };
    const task = (this.queue || Promise.resolve()).then(run);
    this.queue = task.catch(()=>this.close());
    return task;
  }
}
