// Read the MP4 movie atom without loading the recording into memory.
async function atelierAudioMetadata(url, size, signal) {
  if (!Number.isSafeInteger(size) || size < 8) return null;
  async function range(start, count) {
    const response = await fetch(url, { headers: { Range: "bytes=" + start + "-" + (start + count - 1) }, signal });
    if ((response.status !== 206 && !(response.ok && !start)) ||
        (response.status === 206 && !response.headers.get("content-range")?.startsWith("bytes " + start + "-"))) {
      await response.body?.cancel();
      throw Error("Audio range unavailable");
    }
    const reader = response.body.getReader();
    const bytes = new Uint8Array(count);
    try {
      for (let i = 0; i < count;) {
        const { done, value } = await reader.read();
        if (done) throw Error("Incomplete audio metadata");
        const part = value.subarray(0, count - i);
        bytes.set(part, i);
        i += part.length;
      }
    } finally { await reader.cancel(); }
    return bytes;
  }
  function header(data, i, end) {
    if (i + 8 > data.length) return null;
    const view = new DataView(data.buffer, data.byteOffset + i, data.length - i);
    const type = String.fromCharCode(...data.subarray(i + 4, i + 8));
    const short = view.getUint32(0);
    const length = short === 1 ? Number(view.getBigUint64(8)) : short || end - i;
    const start = i + (short === 1 ? 16 : 8);
    if (i + length < start || i + length > end) return null;
    return { type, start, end: i + length };
  }
  let bytes;
  for (let offset = 0, n = 0; offset + 8 <= size && n < 64; n++) {
    const head = await range(offset, Math.min(16, size - offset));
    const atom = header(head, 0, size - offset);
    if (!atom) return null;
    if (atom.type === "moov") {
      if (atom.end - atom.start > 16 * 1024 * 1024) return null;
      bytes = await range(offset + atom.start, atom.end - atom.start);
      break;
    }
    offset += atom.end;
  }
  if (!bytes) return null;
  const view = new DataView(bytes.buffer);
  const result = { chapters: [] };
  const decoder = new TextDecoder();
  const text = (a,b) => decoder.decode(bytes.subarray(a,b)).replace(/\0/g,"").trim();
  function* boxes(start, end) {
    for (let i = start; i + 8 <= end;) {
      const atom = header(bytes, i, end);
      if (!atom) break;
      yield atom;
      i = atom.end;
    }
  }
  function scan(first, last, depth) {
    if (depth > 4) return;
    for (const { type, start, end } of boxes(first, last)) {
      if (type === "udta" || type === "meta") scan(start + (type === "meta" ? 4 : 0), end, depth + 1);
      if (type === "chpl") {
        let i = start + (bytes[start] ? 8 : 4);
        const count = bytes[i++];
        for (let j = 0; j < count && i + 9 <= end; j++) {
          const time = Number(view.getBigUint64(i)) / 1e7;
          const len = bytes[i + 8];
          i += 9;
          if (i + len > end) break;
          result.chapters.push({ time, title: text(i, i + len) || "Chapter " + (j + 1) });
          i += len;
        }
      }
      if (type !== "ilst") continue;
      for (const tag of boxes(start, end)) {
        let key = tag.type;
        for (const field of boxes(tag.start, tag.end)) {
          if (field.type === "name" && tag.type === "----") key = text(field.start + 4, field.end).toLowerCase();
          if (field.type !== "data" || field.start + 8 >= field.end) continue;
          const pos = field.start + 8;
          if (key === "covr" && field.end - pos <= 5e6) {
            const format = view.getUint32(field.start);
            if (format === 13 || format === 14) result.cover = new Blob([bytes.subarray(pos, field.end)], { type: format === 13 ? "image/jpeg" : "image/png" });
          }
          if (field.end - pos > 4096) continue;
          if (key === "narrator" || key === "narratedby") result.narrator = text(pos, field.end);
          if (key === "©ART") result.author = text(pos, field.end);
          if (key === "©alb") result.album = result.title = text(pos, field.end);
          if (key === "©nam" && !result.title) result.title = text(pos, field.end);
        }
      }
    }
  }
  scan(0, bytes.length, 0);
  return result;
}
