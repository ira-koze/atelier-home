/* ==========================================================================
   ATELIER CROSS-PLATFORM ADAPTER LAYER (01d-vault-adapter.js)
   Unified AtelierPlatformAdapter contract bridging Obsidian Desktop/Mobile,
   dedicated Tauri v2 Desktop/Mobile apps, and deterministic headless Node tests.
   Zero dependencies, zero relative require(), 100% mobile-safe.
   ========================================================================== */

const ATELIER_PLATFORM = (function createAtelierPlatformModule() {
  "use strict";

  const TAURI_COMMANDS = Object.freeze({
    VAULT_READ: "atelier_vault_read",
    VAULT_WRITE: "atelier_vault_write",
    VAULT_LIST: "atelier_vault_list",
    VAULT_MKDIR: "atelier_vault_mkdir",
    VAULT_REMOVE: "atelier_vault_remove",
    VAULT_STAT: "atelier_vault_stat",
    HTTP_FETCH: "atelier_http_fetch",
    SECRET_GET: "atelier_secret_get",
    SECRET_SET: "atelier_secret_set",
    SECRET_DELETE: "atelier_secret_delete",
    HUB_HANDSHAKE: "atelier_hub_handshake",
    SEARCH_FTS: "atelier_search_fts",
  });

  const DEFAULT_HUB_PORT = 47821;
  const DEFAULT_HTTP_TIMEOUT_MS = 15000;
  const SECRET_KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
  const HUB_COMMAND_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/;
  const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;
  const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
  const URL_SCHEME_PREFIX_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

  class AtelierPlatformError extends Error {
    constructor(code, message, cause) {
      super(message);
      this.name = "AtelierPlatformError";
      this.code = String(code || "PLATFORM_ERROR");
      if (cause !== undefined) {
        this.cause = cause;
      }
    }
  }

  function createPathMutex() {
    const tails = new Map();
    return function runExclusive(key, task) {
      const prev = tails.get(key) || Promise.resolve();
      const current = prev.then(
        () => task(),
        () => task()
      );
      const settled = current.then(
        () => {
          if (tails.get(key) === settled) tails.delete(key);
        },
        () => {
          if (tails.get(key) === settled) tails.delete(key);
        }
      );
      tails.set(key, settled);
      return current;
    };
  }

  function safeDecodePercentPass(str) {
    return str.replace(/%([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }

  function decodeCheckForEncodedTraversal(raw) {
    if (!/%/i.test(raw)) return;
    let cur = raw;
    for (let pass = 0; pass < 5; pass++) {
      const next = safeDecodePercentPass(cur);
      if (next === cur) break;
      cur = next;
      if (CONTROL_CHAR_RE.test(cur)) {
        throw new AtelierPlatformError("PATH_TRAVERSAL", "Decoded path contains forbidden control characters or null byte.");
      }
      const normDecoded = cur.replace(/\\/g, "/");
      if (
        normDecoded.startsWith("/") ||
        /^[a-zA-Z]:/.test(normDecoded) ||
        URL_SCHEME_PREFIX_RE.test(cur) ||
        normDecoded === "~" ||
        normDecoded.startsWith("~/")
      ) {
        throw new AtelierPlatformError("PATH_TRAVERSAL", "Encoded absolute or scheme-qualified path is forbidden.");
      }
      const segs = normDecoded.split("/");
      for (let i = 0; i < segs.length; i++) {
        const trimmedSeg = segs[i].trim();
        if (trimmedSeg === ".." || trimmedSeg === "." || /^\.+$/.test(trimmedSeg)) {
          throw new AtelierPlatformError("PATH_TRAVERSAL", "Encoded path traversal segment is forbidden.");
        }
      }
    }
  }

  function normalizeVaultPath(rawPath, opts) {
    const allowEmpty = Boolean(opts && opts.allowEmpty);
    if (rawPath === undefined || rawPath === null) {
      if (allowEmpty) return "";
      throw new AtelierPlatformError("INVALID_PATH", "Vault path must be a non-empty string.");
    }
    if (typeof rawPath !== "string") {
      throw new AtelierPlatformError("INVALID_PATH", "Vault path must be a string.");
    }
    const trimmed = rawPath.trim();
    if (!trimmed) {
      if (allowEmpty) return "";
      throw new AtelierPlatformError("INVALID_PATH", "Vault path cannot be empty.");
    }
    if (CONTROL_CHAR_RE.test(trimmed)) {
      throw new AtelierPlatformError("PATH_TRAVERSAL", "Vault path contains forbidden control characters or null byte.");
    }
    if (trimmed.startsWith("/") || trimmed.startsWith("\\")) {
      throw new AtelierPlatformError("PATH_TRAVERSAL", "Absolute vault paths are forbidden.");
    }
    if (/^[a-zA-Z]:/.test(trimmed)) {
      throw new AtelierPlatformError("PATH_TRAVERSAL", "Drive-qualified paths are forbidden.");
    }
    if (URL_SCHEME_PREFIX_RE.test(trimmed)) {
      throw new AtelierPlatformError("PATH_TRAVERSAL", "URI schemes are forbidden in vault paths.");
    }
    if (trimmed === "~" || trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
      throw new AtelierPlatformError("PATH_TRAVERSAL", "Home-relative paths are forbidden.");
    }
    decodeCheckForEncodedTraversal(trimmed);

    const posix = trimmed.replace(/\\/g, "/").replace(/\/+$/, "");
    if (!posix) {
      if (allowEmpty) return "";
      throw new AtelierPlatformError("INVALID_PATH", "Vault path cannot resolve to vault root.");
    }

    const rawSegments = posix.split("/");
    const cleanSegments = [];
    for (let i = 0; i < rawSegments.length; i++) {
      const seg = rawSegments[i];
      if (seg === "") continue;
      const trimmedSeg = seg.trim();
      if (trimmedSeg === "." || trimmedSeg === ".." || /^\.+$/.test(trimmedSeg)) {
        throw new AtelierPlatformError("PATH_TRAVERSAL", `Path traversal segment "${seg}" is forbidden.`);
      }
      if (WINDOWS_RESERVED_RE.test(trimmedSeg)) {
        throw new AtelierPlatformError("INVALID_PATH", `Reserved device filename "${seg}" is forbidden.`);
      }
      cleanSegments.push(seg);
    }

    if (cleanSegments.length === 0) {
      if (allowEmpty) return "";
      throw new AtelierPlatformError("INVALID_PATH", "Vault path cannot be empty.");
    }

    return cleanSegments.join("/");
  }

  function assertSafeVaultPath(rawPath, opts) {
    return normalizeVaultPath(rawPath, opts);
  }

  function parentVaultDir(safePath) {
    const idx = safePath.lastIndexOf("/");
    return idx > 0 ? safePath.slice(0, idx) : "";
  }

  function validateSecretKey(key) {
    if (typeof key !== "string" || !SECRET_KEY_RE.test(key)) {
      throw new AtelierPlatformError(
        "INVALID_SECRET_KEY",
        "Secret key must be 1-128 chars matching /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/."
      );
    }
    if (key.includes("..")) {
      throw new AtelierPlatformError("INVALID_SECRET_KEY", "Secret key cannot contain '..'.");
    }
    return key;
  }

  function validateHubCommand(command) {
    if (typeof command !== "string" || !HUB_COMMAND_RE.test(command)) {
      throw new AtelierPlatformError(
        "INVALID_HUB_COMMAND",
        "Hub command must be 1-64 chars matching /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/."
      );
    }
    if (command.includes("..")) {
      throw new AtelierPlatformError("INVALID_HUB_COMMAND", "Hub command cannot contain '..'.");
    }
    return command;
  }

  function validateHttpUrl(rawUrl) {
    if (typeof rawUrl !== "string" || !rawUrl.trim()) {
      throw new AtelierPlatformError("INVALID_URL", "HTTP URL must be a non-empty string.");
    }
    const trimmed = rawUrl.trim();
    if (CONTROL_CHAR_RE.test(trimmed)) {
      throw new AtelierPlatformError("INVALID_URL", "HTTP URL contains control characters.");
    }
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (err) {
      throw new AtelierPlatformError("INVALID_URL", `Malformed HTTP URL: ${trimmed}`, err);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new AtelierPlatformError("INVALID_URL", `Disallowed URL protocol "${parsed.protocol}" (only http/https allowed).`);
    }
    return parsed.toString();
  }

  function validateExternalUrl(rawUrl) {
    if (typeof rawUrl !== "string" || !rawUrl.trim()) {
      throw new AtelierPlatformError("UNSAFE_EXTERNAL_URL", "External URL must be a non-empty string.");
    }
    const trimmed = rawUrl.trim();
    if (CONTROL_CHAR_RE.test(trimmed)) {
      throw new AtelierPlatformError("UNSAFE_EXTERNAL_URL", "External URL contains control characters.");
    }
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (err) {
      throw new AtelierPlatformError("UNSAFE_EXTERNAL_URL", `Malformed external URL: ${trimmed}`, err);
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:" && parsed.protocol !== "mailto:") {
      throw new AtelierPlatformError(
        "UNSAFE_EXTERNAL_URL",
        `Disallowed external URL scheme "${parsed.protocol}".`
      );
    }
    return parsed.toString();
  }

  function normalizeHeaders(headersObj) {
    const out = {};
    if (!headersObj) return out;
    if (typeof headersObj.forEach === "function") {
      headersObj.forEach((value, key) => {
        out[String(key).toLowerCase()] = String(value);
      });
      return out;
    }
    if (typeof headersObj === "object") {
      const entries = Object.entries(headersObj);
      for (let i = 0; i < entries.length; i++) {
        const k = entries[i][0];
        const v = entries[i][1];
        if (k && v !== undefined && v !== null) {
          out[String(k).toLowerCase()] = String(v);
        }
      }
    }
    return out;
  }

  function buildHttpResponse(raw, fallbackUrl) {
    const status = Number(raw && raw.status) || 0;
    const ok = typeof (raw && raw.ok) === "boolean" ? raw.ok : status >= 200 && status < 300;
    const text = typeof (raw && raw.text) === "string" ? raw.text : "";
    const headers = normalizeHeaders(raw && raw.headers);
    const url = String((raw && raw.url) || fallbackUrl || "");
    return {
      status,
      ok,
      headers,
      text,
      url,
      json() {
        return JSON.parse(text);
      },
    };
  }

  function normalizeHttpOptions(opts) {
    const input = typeof opts === "string" ? { url: opts } : opts && typeof opts === "object" ? opts : {};
    const url = validateHttpUrl(input.url);
    const method = String(input.method || "GET").trim().toUpperCase() || "GET";
    const headers = {};
    if (input.headers && typeof input.headers === "object") {
      const entries = Object.entries(input.headers);
      for (let i = 0; i < entries.length; i++) {
        const k = entries[i][0];
        const v = entries[i][1];
        if (k && v !== undefined && v !== null) {
          headers[String(k)] = String(v);
        }
      }
    }
    let body = null;
    if (input.body !== undefined && input.body !== null) {
      body = typeof input.body === "string" ? input.body : JSON.stringify(input.body);
    }
    const rawTimeout = Number(input.timeoutMs);
    const timeoutMs =
      Number.isFinite(rawTimeout) && rawTimeout > 0
        ? Math.min(120000, Math.round(rawTimeout))
        : DEFAULT_HTTP_TIMEOUT_MS;
    return {
      url,
      method,
      headers,
      body,
      timeoutMs,
      throwOnHttpError: Boolean(input.throwOnHttpError),
    };
  }

  function byteLengthUtf8(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str).byteLength;
    }
    if (typeof Buffer !== "undefined" && typeof Buffer.byteLength === "function") {
      return Buffer.byteLength(str, "utf8");
    }
    return str.length;
  }

  function detectRuntimeOs(obsidianPlatform) {
    if (obsidianPlatform && typeof obsidianPlatform === "object") {
      if (obsidianPlatform.isIosApp) return "ios";
      if (obsidianPlatform.isAndroidApp) return "android";
      if (obsidianPlatform.isMacOS) return "macos";
      if (obsidianPlatform.isWin) return "windows";
      if (obsidianPlatform.isLinux) return "linux";
    }
    try {
      if (typeof navigator !== "undefined") {
        const ua = String(navigator.userAgent || "");
        const plat = String(navigator.platform || "");
        if (/iphone|ipad|ipod/i.test(ua) || /iphone|ipad|ipod/i.test(plat)) return "ios";
        if (/android/i.test(ua)) return "android";
        if (/mac/i.test(plat) || /mac os x/i.test(ua)) return "macos";
        if (/win/i.test(plat) || /windows/i.test(ua)) return "windows";
        if (/linux/i.test(plat) || /linux/i.test(ua)) return "linux";
      }
    } catch (_) {}
    try {
      if (typeof process !== "undefined" && process.platform) {
        if (process.platform === "darwin") return "macos";
        if (process.platform === "win32") return "windows";
        if (process.platform === "linux") return "linux";
      }
    } catch (_) {}
    return "unknown";
  }

  function getBundledObsidianModule() {
    try {
      if (typeof obsidianMod !== "undefined" && obsidianMod) {
        return obsidianMod;
      }
    } catch (_) {}
    return null;
  }

  function sanitizeHubPort(rawPort) {
    const candidate = rawPort === undefined || rawPort === null ? DEFAULT_HUB_PORT : rawPort;
    const port = Math.round(Number(candidate));
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      throw new AtelierPlatformError("INVALID_HUB_PORT", `Invalid local Hub loopback port: ${rawPort}`);
    }
    return port;
  }

  async function standardFetchFallback(req) {
    const fetchFn = typeof globalThis !== "undefined" && typeof globalThis.fetch === "function" ? globalThis.fetch : null;
    if (!fetchFn) {
      throw new AtelierPlatformError("HTTP_UNAVAILABLE", "No HTTP transport available in this runtime.");
    }
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timer = null;
    if (controller) {
      timer = setTimeout(() => {
        try {
          controller.abort();
        } catch (_) {}
      }, req.timeoutMs);
    }
    try {
      const init = {
        method: req.method,
        headers: req.headers,
      };
      if (req.body !== null && req.method !== "GET" && req.method !== "HEAD") {
        init.body = req.body;
      }
      if (controller) {
        init.signal = controller.signal;
      }
      const res = await fetchFn(req.url, init);
      const text = await res.text();
      const wrapped = buildHttpResponse(
        {
          status: res.status,
          ok: res.ok,
          headers: res.headers,
          text,
          url: res.url || req.url,
        },
        req.url
      );
      if (req.throwOnHttpError && !wrapped.ok) {
        throw new AtelierPlatformError("HTTP_ERROR", `HTTP ${wrapped.status} for ${req.url}`);
      }
      return wrapped;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  function emitWatchEvent(subscribers, event) {
    if (!subscribers || subscribers.size === 0) return;
    const snapshot = Array.from(subscribers);
    for (let i = 0; i < snapshot.length; i++) {
      try {
        snapshot[i](event);
      } catch (_) {
        // Isolate subscriber exceptions so writes and sibling watchers stay healthy
      }
    }
  }

  // =========================================================================
  // 1. OBSIDIAN ADAPTER (Obsidian Desktop + Obsidian Mobile)
  // =========================================================================
  function createObsidianAdapter(app, plugin, opts) {
    if (!app || !app.vault) {
      throw new AtelierPlatformError("INVALID_ADAPTER_CONFIG", "createObsidianAdapter requires an Obsidian app with app.vault.");
    }
    const options = opts && typeof opts === "object" ? opts : {};
    const bundledObsidian = getBundledObsidianModule();
    const obsPlatform = options.Platform || (bundledObsidian && bundledObsidian.Platform) || null;
    const requestUrlFn =
      typeof options.requestUrl === "function"
        ? options.requestUrl
        : bundledObsidian && typeof bundledObsidian.requestUrl === "function"
          ? bundledObsidian.requestUrl
          : null;
    const NoticeCtor =
      typeof options.Notice === "function"
        ? options.Notice
        : bundledObsidian && typeof bundledObsidian.Notice === "function"
          ? bundledObsidian.Notice
          : typeof Notice !== "undefined"
            ? Notice
            : null;

    const mutex = createPathMutex();
    const sessionSecretFallback = new Map();
    const secretNamespace = (() => {
      const vaultId =
        typeof app.vault.getName === "function"
          ? String(app.vault.getName() || "default").replace(/[^a-zA-Z0-9._-]/g, "_")
          : "default";
      return `atelier:secret:v1:${vaultId}:`;
    })();

    function getDeviceLocalStorage() {
      if (options.disableLocalStorage) return null;
      try {
        if (typeof globalThis !== "undefined" && globalThis.localStorage) {
          return globalThis.localStorage;
        }
      } catch (_) {}
      return null;
    }

    async function ensureParentDirs(safePath) {
      const dir = parentVaultDir(safePath);
      if (!dir) return;
      await mkdir(dir);
    }

    async function stat(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      if (app.vault.adapter && typeof app.vault.adapter.stat === "function") {
        const st = await app.vault.adapter.stat(safePath);
        if (!st) return null;
        return {
          path: safePath,
          size: Number(st.size) || 0,
          mtimeMs: Number(st.mtime) || 0,
          ctimeMs: Number(st.ctime) || 0,
          isFile: st.type === "file",
          isDir: st.type === "folder",
        };
      }
      if (typeof app.vault.getAbstractFileByPath === "function") {
        const af = app.vault.getAbstractFileByPath(safePath);
        if (!af) return null;
        const isDir = Array.isArray(af.children);
        return {
          path: safePath,
          size: Number(af.stat && af.stat.size) || 0,
          mtimeMs: Number(af.stat && af.stat.mtime) || 0,
          ctimeMs: Number(af.stat && af.stat.ctime) || 0,
          isFile: !isDir,
          isDir,
        };
      }
      return null;
    }

    async function exists(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      if (app.vault.adapter && typeof app.vault.adapter.exists === "function") {
        return Boolean(await app.vault.adapter.exists(safePath));
      }
      if (typeof app.vault.getAbstractFileByPath === "function") {
        return Boolean(app.vault.getAbstractFileByPath(safePath));
      }
      return (await stat(safePath)) !== null;
    }

    async function read(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      const af = typeof app.vault.getAbstractFileByPath === "function" ? app.vault.getAbstractFileByPath(safePath) : null;
      if (af && !Array.isArray(af.children) && typeof app.vault.read === "function") {
        return String(await app.vault.read(af));
      }
      if (app.vault.adapter && typeof app.vault.adapter.read === "function") {
        if (typeof app.vault.adapter.exists === "function") {
          const present = await app.vault.adapter.exists(safePath);
          if (!present) {
            throw new AtelierPlatformError("ENOENT", `Vault file not found: ${safePath}`);
          }
        }
        return String(await app.vault.adapter.read(safePath));
      }
      throw new AtelierPlatformError("ENOENT", `Vault file not found: ${safePath}`);
    }

    async function writeUnlocked(safePath, content) {
      await ensureParentDirs(safePath);
      if (plugin && typeof plugin.recordSelfWrite === "function") {
        try {
          plugin.recordSelfWrite(safePath);
        } catch (_) {}
      }
      const af = typeof app.vault.getAbstractFileByPath === "function" ? app.vault.getAbstractFileByPath(safePath) : null;
      if (af && !Array.isArray(af.children) && typeof app.vault.modify === "function") {
        await app.vault.modify(af, content);
        return;
      }
      if (!af && !safePath.startsWith(".") && typeof app.vault.create === "function") {
        try {
          await app.vault.create(safePath, content);
          return;
        } catch (_) {
          // Fall back to adapter.write on create race or hidden folder
        }
      }
      if (app.vault.adapter && typeof app.vault.adapter.write === "function") {
        await app.vault.adapter.write(safePath, content);
        return;
      }
      throw new AtelierPlatformError("WRITE_UNAVAILABLE", `Cannot write vault file: ${safePath}`);
    }

    async function write(rawPath, content) {
      const safePath = assertSafeVaultPath(rawPath);
      if (typeof content !== "string") {
        throw new AtelierPlatformError("INVALID_CONTENT", "Vault write content must be a UTF-8 string.");
      }
      return mutex(safePath, () => writeUnlocked(safePath, content));
    }

    async function processFile(rawPath, updater, procOpts) {
      const safePath = assertSafeVaultPath(rawPath);
      if (typeof updater !== "function") {
        throw new AtelierPlatformError("INVALID_UPDATER", "process(path, updater) requires an updater function.");
      }
      const createIfMissing = Boolean(procOpts && procOpts.createIfMissing);
      return mutex(safePath, async () => {
        const present = await exists(safePath);
        if (!present && !createIfMissing) {
          throw new AtelierPlatformError("ENOENT", `Vault file not found for process(): ${safePath}`);
        }
        const af =
          present && typeof app.vault.getAbstractFileByPath === "function"
            ? app.vault.getAbstractFileByPath(safePath)
            : null;
        if (af && !Array.isArray(af.children) && typeof app.vault.process === "function") {
          let deferredPromise = null;
          let finalContent = null;
          let syncCalled = false;
          if (plugin && typeof plugin.recordSelfWrite === "function") {
            try {
              plugin.recordSelfWrite(safePath);
            } catch (_) {}
          }
          await app.vault.process(af, (current) => {
            syncCalled = true;
            const out = updater(String(current));
            if (out && typeof out.then === "function") {
              deferredPromise = out;
              return current;
            }
            if (typeof out !== "string") {
              throw new AtelierPlatformError("INVALID_CONTENT", "process() updater must return a string.");
            }
            finalContent = out;
            return out;
          });
          if (deferredPromise) {
            const resolved = await deferredPromise;
            if (typeof resolved !== "string") {
              throw new AtelierPlatformError("INVALID_CONTENT", "Async process() updater must resolve to a string.");
            }
            await writeUnlocked(safePath, resolved);
            return resolved;
          }
          if (syncCalled && finalContent !== null) {
            return finalContent;
          }
        }
        const current = present ? await read(safePath) : "";
        const next = await updater(current);
        if (typeof next !== "string") {
          throw new AtelierPlatformError("INVALID_CONTENT", "process() updater must return a string.");
        }
        if (!present || next !== current) {
          await writeUnlocked(safePath, next);
        }
        return next;
      });
    }

    async function listFiles(prefix) {
      const safePrefix = normalizeVaultPath(prefix || "", { allowEmpty: true });
      const prefixSlash = safePrefix ? `${safePrefix}/` : "";
      if (typeof app.vault.getFiles === "function") {
        const files = app.vault.getFiles() || [];
        const out = [];
        for (let i = 0; i < files.length; i++) {
          const rawP = files[i] && files[i].path;
          if (typeof rawP !== "string") continue;
          const clean = rawP.replace(/\\/g, "/").replace(/^\/+/, "");
          if (!safePrefix || clean === safePrefix || clean.startsWith(prefixSlash)) {
            out.push(clean);
          }
        }
        out.sort();
        return out;
      }
      if (app.vault.adapter && typeof app.vault.adapter.list === "function") {
        const out = [];
        const walk = async (dir) => {
          const res = await app.vault.adapter.list(dir);
          const fList = Array.isArray(res && res.files) ? res.files : [];
          const dList = Array.isArray(res && res.folders) ? res.folders : [];
          for (let i = 0; i < fList.length; i++) {
            const clean = String(fList[i]).replace(/\\/g, "/").replace(/^\/+/, "");
            if (!safePrefix || clean === safePrefix || clean.startsWith(prefixSlash)) {
              out.push(clean);
            }
          }
          for (let i = 0; i < dList.length; i++) {
            await walk(String(dList[i]).replace(/\\/g, "/").replace(/^\/+/, ""));
          }
        };
        const startDir = safePrefix && (await exists(safePrefix)) ? safePrefix : "";
        await walk(startDir);
        out.sort();
        return out;
      }
      return [];
    }

    async function mkdir(rawDir) {
      const safeDir = assertSafeVaultPath(rawDir);
      const parts = safeDir.split("/");
      let acc = "";
      for (let i = 0; i < parts.length; i++) {
        acc = acc ? `${acc}/${parts[i]}` : parts[i];
        const present = await exists(acc);
        if (present) continue;
        if (app.vault.adapter && typeof app.vault.adapter.mkdir === "function") {
          try {
            await app.vault.adapter.mkdir(acc);
          } catch (_) {
            if (!(await exists(acc))) throw _;
          }
        } else if (typeof app.vault.createFolder === "function") {
          try {
            await app.vault.createFolder(acc);
          } catch (_) {
            if (!(await exists(acc))) throw _;
          }
        }
      }
    }

    async function remove(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      return mutex(safePath, async () => {
        const af = typeof app.vault.getAbstractFileByPath === "function" ? app.vault.getAbstractFileByPath(safePath) : null;
        if (af && typeof app.vault.delete === "function") {
          await app.vault.delete(af, true);
          return;
        }
        if (app.vault.adapter) {
          const st = await stat(safePath);
          if (!st) return;
          if (st.isDir && typeof app.vault.adapter.rmdir === "function") {
            await app.vault.adapter.rmdir(safePath, true);
            return;
          }
          if (typeof app.vault.adapter.remove === "function") {
            await app.vault.adapter.remove(safePath);
            return;
          }
        }
        throw new AtelierPlatformError("REMOVE_UNAVAILABLE", `Cannot remove vault path: ${safePath}`);
      });
    }

    function watch(cb) {
      if (typeof cb !== "function") {
        throw new AtelierPlatformError("INVALID_WATCHER", "watch(cb) requires a callback function.");
      }
      const refs = [];
      let disposed = false;
      const pushRef = (eventName, handler) => {
        if (typeof app.vault.on === "function") {
          const ref = app.vault.on(eventName, handler);
          if (ref !== undefined && ref !== null) refs.push(ref);
        }
      };

      pushRef("create", (file) => {
        if (disposed || !file || !file.path) return;
        cb({ type: "create", path: String(file.path).replace(/\\/g, "/"), timestamp: Date.now() });
      });
      pushRef("modify", (file) => {
        if (disposed || !file || !file.path) return;
        cb({ type: "modify", path: String(file.path).replace(/\\/g, "/"), timestamp: Date.now() });
      });
      pushRef("delete", (file) => {
        if (disposed || !file || !file.path) return;
        cb({ type: "delete", path: String(file.path).replace(/\\/g, "/"), timestamp: Date.now() });
      });
      pushRef("rename", (file, oldPath) => {
        if (disposed || !file || !file.path) return;
        cb({
          type: "rename",
          path: String(file.path).replace(/\\/g, "/"),
          oldPath: oldPath ? String(oldPath).replace(/\\/g, "/") : undefined,
          timestamp: Date.now(),
        });
      });

      const unsubscribe = () => {
        if (disposed) return;
        disposed = true;
        if (typeof app.vault.offref === "function") {
          for (let i = 0; i < refs.length; i++) {
            try {
              app.vault.offref(refs[i]);
            } catch (_) {}
          }
        }
        refs.length = 0;
      };

      if (plugin && typeof plugin.register === "function") {
        try {
          plugin.register(unsubscribe);
        } catch (_) {}
      }
      return unsubscribe;
    }

    async function fetchUrl(optsArg) {
      const req = normalizeHttpOptions(optsArg);
      if (requestUrlFn) {
        const res = await requestUrlFn({
          url: req.url,
          method: req.method,
          headers: req.headers,
          body: req.body !== null ? req.body : undefined,
          throw: false,
        });
        const text =
          typeof (res && res.text) === "string"
            ? res.text
            : res && res.json !== undefined
              ? JSON.stringify(res.json)
              : "";
        const wrapped = buildHttpResponse(
          {
            status: res && res.status,
            headers: res && res.headers,
            text,
            url: req.url,
          },
          req.url
        );
        if (req.throwOnHttpError && !wrapped.ok) {
          throw new AtelierPlatformError("HTTP_ERROR", `HTTP ${wrapped.status} for ${req.url}`);
        }
        return wrapped;
      }
      return standardFetchFallback(req);
    }

    // Secrets are STRICTLY isolated outside synced vault files (never in app.vault or data.json)
    async function getSecret(key) {
      const safeKey = validateSecretKey(key);
      if (options.secretStore && typeof options.secretStore.getSecret === "function") {
        const val = await options.secretStore.getSecret(safeKey);
        return val === undefined ? null : val;
      }
      if (app.secretStorage && typeof app.secretStorage.getSecret === "function") {
        const val = await app.secretStorage.getSecret(safeKey);
        return val === undefined ? null : val;
      }
      const ls = getDeviceLocalStorage();
      if (ls) {
        const val = ls.getItem(secretNamespace + safeKey);
        return val === null ? null : String(val);
      }
      return sessionSecretFallback.has(safeKey) ? sessionSecretFallback.get(safeKey) : null;
    }

    async function setSecret(key, val) {
      const safeKey = validateSecretKey(key);
      if (typeof val !== "string") {
        throw new AtelierPlatformError("INVALID_SECRET_VALUE", "Secret value must be a string.");
      }
      if (options.secretStore && typeof options.secretStore.setSecret === "function") {
        await options.secretStore.setSecret(safeKey, val);
        return;
      }
      if (app.secretStorage && typeof app.secretStorage.setSecret === "function") {
        await app.secretStorage.setSecret(safeKey, val);
        return;
      }
      const ls = getDeviceLocalStorage();
      if (ls) {
        ls.setItem(secretNamespace + safeKey, val);
        return;
      }
      sessionSecretFallback.set(safeKey, val);
    }

    async function deleteSecret(key) {
      const safeKey = validateSecretKey(key);
      if (options.secretStore && typeof options.secretStore.deleteSecret === "function") {
        await options.secretStore.deleteSecret(safeKey);
        return;
      }
      if (app.secretStorage && typeof app.secretStorage.deleteSecret === "function") {
        await app.secretStorage.deleteSecret(safeKey);
        return;
      }
      const ls = getDeviceLocalStorage();
      if (ls) {
        ls.removeItem(secretNamespace + safeKey);
        return;
      }
      sessionSecretFallback.delete(safeKey);
    }

    async function invokeHub(command, payload) {
      const safeCmd = validateHubCommand(command);
      const bodyPayload = payload && typeof payload === "object" ? payload : {};
      if (typeof options.hubInvoker === "function") {
        return await options.hubInvoker(safeCmd, bodyPayload);
      }
      const port = sanitizeHubPort(options.hubPort);
      const url = `http://127.0.0.1:${port}/v1/${encodeURIComponent(safeCmd)}`;
      const headers = { "Content-Type": "application/json" };
      const hubToken = options.hubToken || (await getSecret("hub.daemonToken"));
      if (hubToken) {
        headers["X-Atelier-Hub-Token"] = hubToken;
      }
      const res = await fetchUrl({
        url,
        method: "POST",
        headers,
        body: JSON.stringify(bodyPayload),
        timeoutMs: Number(options.hubTimeoutMs) || 5000,
      });
      let data = null;
      if (res.text) {
        try {
          data = res.json();
        } catch (_) {
          data = { raw: res.text };
        }
      }
      return {
        ok: res.ok,
        command: safeCmd,
        status: res.status,
        data,
        error: res.ok ? undefined : `Hub responded with HTTP ${res.status}`,
      };
    }

    function notify(msg, timeoutMs) {
      const text = String(msg === undefined || msg === null ? "" : msg);
      if (typeof options.onNotify === "function") {
        options.onNotify(text, timeoutMs);
        return;
      }
      if (NoticeCtor) {
        try {
          new NoticeCtor(text, typeof timeoutMs === "number" ? timeoutMs : undefined);
        } catch (_) {}
      }
    }

    function openExternal(rawUrl) {
      const safeUrl = validateExternalUrl(rawUrl);
      if (typeof options.openExternal === "function") {
        options.openExternal(safeUrl);
        return;
      }
      if (typeof globalThis !== "undefined" && globalThis.window && typeof globalThis.window.open === "function") {
        globalThis.window.open(safeUrl, "_blank", "noopener,noreferrer");
      }
    }

    function platformInfo() {
      const os = detectRuntimeOs(obsPlatform);
      const isMobile = Boolean(
        (obsPlatform && obsPlatform.isMobile) || os === "ios" || os === "android"
      );
      const basePath =
        app.vault.adapter && typeof app.vault.adapter.getBasePath === "function"
          ? String(app.vault.adapter.getBasePath() || "")
          : "";
      return {
        runtime: "obsidian",
        os,
        isDesktop: !isMobile,
        isMobile,
        capabilities: {
          fs: true,
          watch: typeof app.vault.on === "function",
          corsFreeHttp: Boolean(requestUrlFn),
          nativeKeychain: Boolean(
            (options.secretStore && typeof options.secretStore.getSecret === "function") ||
              (app.secretStorage && typeof app.secretStorage.getSecret === "function")
          ),
          hubIpc: true,
          ftsSearch: false,
        },
        vaultRoot: basePath || undefined,
        appVersion: (plugin && plugin.manifest && plugin.manifest.version) || undefined,
      };
    }

    return {
      read,
      write,
      process: processFile,
      exists,
      listFiles,
      mkdir,
      remove,
      stat,
      watch,
      fetchUrl,
      getSecret,
      setSecret,
      deleteSecret,
      invokeHub,
      notify,
      openExternal,
      platformInfo,
    };
  }

  // =========================================================================
  // 2. TAURI v2 ADAPTER (Dedicated Cross-Platform Desktop + Mobile App)
  // =========================================================================
  function createTauriAdapter(tauriInvoke, vaultRoot, opts) {
    if (typeof tauriInvoke !== "function") {
      throw new AtelierPlatformError(
        "INVALID_ADAPTER_CONFIG",
        "createTauriAdapter requires a Tauri v2 invoke(command, args) function."
      );
    }
    const options = opts && typeof opts === "object" ? opts : {};
    const displayVaultRoot = typeof vaultRoot === "string" ? vaultRoot.trim() : "";
    const mutex = createPathMutex();
    const localSubscribers = new Set();

    async function stat(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      try {
        const res = await tauriInvoke(TAURI_COMMANDS.VAULT_STAT, { path: safePath });
        if (!res || res.exists === false) return null;
        return {
          path: safePath,
          size: Number(res.size) || 0,
          mtimeMs: Number(res.mtimeMs !== undefined ? res.mtimeMs : res.mtime) || 0,
          ctimeMs: Number(res.ctimeMs !== undefined ? res.ctimeMs : res.ctime) || 0,
          isFile: res.isFile !== undefined ? Boolean(res.isFile) : !res.isDir,
          isDir: Boolean(res.isDir),
        };
      } catch (err) {
        const msg = String((err && err.message) || err || "");
        if (/not found|enoent/i.test(msg)) return null;
        throw err;
      }
    }

    async function exists(rawPath) {
      const st = await stat(rawPath);
      return st !== null;
    }

    async function read(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      const data = await tauriInvoke(TAURI_COMMANDS.VAULT_READ, { path: safePath });
      return typeof data === "string" ? data : String(data === null || data === undefined ? "" : data);
    }

    async function write(rawPath, content) {
      const safePath = assertSafeVaultPath(rawPath);
      if (typeof content !== "string") {
        throw new AtelierPlatformError("INVALID_CONTENT", "Vault write content must be a UTF-8 string.");
      }
      return mutex(safePath, async () => {
        const existed = localSubscribers.size > 0 ? await exists(safePath) : false;
        await tauriInvoke(TAURI_COMMANDS.VAULT_WRITE, { path: safePath, content });
        emitWatchEvent(localSubscribers, {
          type: existed ? "modify" : "create",
          path: safePath,
          timestamp: Date.now(),
        });
      });
    }

    async function processFile(rawPath, updater, procOpts) {
      const safePath = assertSafeVaultPath(rawPath);
      if (typeof updater !== "function") {
        throw new AtelierPlatformError("INVALID_UPDATER", "process(path, updater) requires an updater function.");
      }
      const createIfMissing = Boolean(procOpts && procOpts.createIfMissing);
      return mutex(safePath, async () => {
        const present = await exists(safePath);
        if (!present && !createIfMissing) {
          throw new AtelierPlatformError("ENOENT", `Vault file not found for process(): ${safePath}`);
        }
        const current = present ? await read(safePath) : "";
        const next = await updater(current);
        if (typeof next !== "string") {
          throw new AtelierPlatformError("INVALID_CONTENT", "process() updater must return a string.");
        }
        if (!present || next !== current) {
          await tauriInvoke(TAURI_COMMANDS.VAULT_WRITE, { path: safePath, content: next });
          emitWatchEvent(localSubscribers, {
            type: present ? "modify" : "create",
            path: safePath,
            timestamp: Date.now(),
          });
        }
        return next;
      });
    }

    async function listFiles(prefix) {
      const safePrefix = normalizeVaultPath(prefix || "", { allowEmpty: true });
      const args = safePrefix ? { prefix: safePrefix } : {};
      const entries = await tauriInvoke(TAURI_COMMANDS.VAULT_LIST, args);
      if (!Array.isArray(entries)) return [];
      const out = [];
      for (let i = 0; i < entries.length; i++) {
        const item = entries[i];
        const p = typeof item === "string" ? item : item && typeof item.path === "string" ? item.path : "";
        if (!p) continue;
        if (item && typeof item === "object" && item.isDir === true) continue;
        out.push(p.replace(/\\/g, "/").replace(/^\/+/, ""));
      }
      out.sort();
      return out;
    }

    async function mkdir(rawDir) {
      const safeDir = assertSafeVaultPath(rawDir);
      await tauriInvoke(TAURI_COMMANDS.VAULT_MKDIR, { dir: safeDir });
    }

    async function remove(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      return mutex(safePath, async () => {
        await tauriInvoke(TAURI_COMMANDS.VAULT_REMOVE, { path: safePath });
        emitWatchEvent(localSubscribers, {
          type: "delete",
          path: safePath,
          timestamp: Date.now(),
        });
      });
    }

    function watch(cb) {
      if (typeof cb !== "function") {
        throw new AtelierPlatformError("INVALID_WATCHER", "watch(cb) requires a callback function.");
      }
      let disposed = false;
      let tauriUnlisten = null;

      const wrappedCb = (evt) => {
        if (disposed) return;
        cb(evt);
      };
      localSubscribers.add(wrappedCb);

      const listenFn =
        typeof options.listen === "function"
          ? options.listen
          : typeof globalThis !== "undefined" &&
              globalThis.__TAURI__ &&
              globalThis.__TAURI__.event &&
              typeof globalThis.__TAURI__.event.listen === "function"
            ? globalThis.__TAURI__.event.listen
            : null;

      if (listenFn) {
        Promise.resolve(
          listenFn("atelier:vault-change", (event) => {
            if (disposed) return;
            const p = event && event.payload;
            if (!p || !p.path) return;
            cb({
              type: p.type || "modify",
              path: String(p.path).replace(/\\/g, "/"),
              oldPath: p.oldPath ? String(p.oldPath).replace(/\\/g, "/") : undefined,
              timestamp: Number(p.timestamp) || Date.now(),
            });
          })
        )
          .then((unlisten) => {
            if (disposed) {
              if (typeof unlisten === "function") unlisten();
            } else {
              tauriUnlisten = typeof unlisten === "function" ? unlisten : null;
            }
          })
          .catch(() => {});
      }

      return () => {
        if (disposed) return;
        disposed = true;
        localSubscribers.delete(wrappedCb);
        if (typeof tauriUnlisten === "function") {
          try {
            tauriUnlisten();
          } catch (_) {}
          tauriUnlisten = null;
        }
      };
    }

    async function fetchUrl(optsArg) {
      const req = normalizeHttpOptions(optsArg);
      const res = await tauriInvoke(TAURI_COMMANDS.HTTP_FETCH, {
        url: req.url,
        method: req.method,
        headers: req.headers,
        body: req.body,
        timeoutMs: req.timeoutMs,
      });
      const wrapped = buildHttpResponse(res, req.url);
      if (req.throwOnHttpError && !wrapped.ok) {
        throw new AtelierPlatformError("HTTP_ERROR", `HTTP ${wrapped.status} for ${req.url}`);
      }
      return wrapped;
    }

    async function getSecret(key) {
      const safeKey = validateSecretKey(key);
      const res = await tauriInvoke(TAURI_COMMANDS.SECRET_GET, { key: safeKey });
      return res === undefined || res === null ? null : String(res);
    }

    async function setSecret(key, val) {
      const safeKey = validateSecretKey(key);
      if (typeof val !== "string") {
        throw new AtelierPlatformError("INVALID_SECRET_VALUE", "Secret value must be a string.");
      }
      await tauriInvoke(TAURI_COMMANDS.SECRET_SET, { key: safeKey, value: val });
    }

    async function deleteSecret(key) {
      const safeKey = validateSecretKey(key);
      await tauriInvoke(TAURI_COMMANDS.SECRET_DELETE, { key: safeKey });
    }

    async function invokeHub(command, payload) {
      const safeCmd = validateHubCommand(command);
      const bodyPayload = payload && typeof payload === "object" ? payload : {};
      return await tauriInvoke(TAURI_COMMANDS.HUB_HANDSHAKE, {
        command: safeCmd,
        payload: bodyPayload,
      });
    }

    async function searchFts(query, searchOpts) {
      const q = String(query === undefined || query === null ? "" : query).trim();
      if (!q) return [];
      const args = { query: q };
      if (searchOpts && Number.isFinite(Number(searchOpts.limit))) {
        args.limit = Math.max(1, Math.min(500, Math.round(Number(searchOpts.limit))));
      }
      if (searchOpts && searchOpts.prefix) {
        args.prefix = assertSafeVaultPath(searchOpts.prefix);
      }
      const rows = await tauriInvoke(TAURI_COMMANDS.SEARCH_FTS, args);
      return Array.isArray(rows) ? rows : [];
    }

    function notify(msg, timeoutMs) {
      const text = String(msg === undefined || msg === null ? "" : msg);
      if (typeof options.onNotify === "function") {
        options.onNotify(text, timeoutMs);
        return;
      }
      if (
        typeof globalThis !== "undefined" &&
        globalThis.window &&
        typeof globalThis.window.dispatchEvent === "function" &&
        typeof CustomEvent !== "undefined"
      ) {
        globalThis.window.dispatchEvent(
          new CustomEvent("atelier:notify", {
            detail: { message: text, timeoutMs: typeof timeoutMs === "number" ? timeoutMs : 4000 },
          })
        );
      }
    }

    function openExternal(rawUrl) {
      const safeUrl = validateExternalUrl(rawUrl);
      if (typeof options.openExternal === "function") {
        options.openExternal(safeUrl);
        return;
      }
      if (
        typeof globalThis !== "undefined" &&
        globalThis.__TAURI__ &&
        globalThis.__TAURI__.opener &&
        typeof globalThis.__TAURI__.opener.openUrl === "function"
      ) {
        globalThis.__TAURI__.opener.openUrl(safeUrl);
        return;
      }
      if (typeof globalThis !== "undefined" && globalThis.window && typeof globalThis.window.open === "function") {
        globalThis.window.open(safeUrl, "_blank", "noopener,noreferrer");
      }
    }

    function platformInfo() {
      const os = options.os || detectRuntimeOs(null);
      const isMobile = Boolean(options.isMobile || os === "ios" || os === "android");
      return {
        runtime: "tauri",
        os,
        isDesktop: !isMobile,
        isMobile,
        capabilities: {
          fs: true,
          watch: true,
          corsFreeHttp: true,
          nativeKeychain: true,
          hubIpc: true,
          ftsSearch: true,
        },
        vaultRoot: displayVaultRoot || undefined,
        appVersion: options.appVersion || undefined,
      };
    }

    return {
      read,
      write,
      process: processFile,
      exists,
      listFiles,
      mkdir,
      remove,
      stat,
      watch,
      fetchUrl,
      getSecret,
      setSecret,
      deleteSecret,
      invokeHub,
      searchFts,
      notify,
      openExternal,
      platformInfo,
    };
  }

  // =========================================================================
  // 3. RAM ADAPTER (Deterministic Headless Adapter for Tests & Previews)
  // =========================================================================
  function createTransientAdapter(seedFiles, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const files = new Map();
    const dirs = new Set();
    const secrets = new Map();
    const subscribers = new Set();
    const notifications = [];
    const openedUrls = [];
    const mutex = createPathMutex();

    let clockMs = Number.isFinite(Number(options.initialTimeMs)) ? Number(options.initialTimeMs) : Date.now();
    const nextNow = () => {
      clockMs = Math.max(clockMs + 1, Date.now());
      return clockMs;
    };

    function recordParentDirs(safePath) {
      const parts = safePath.split("/");
      let acc = "";
      for (let i = 0; i < parts.length - 1; i++) {
        acc = acc ? `${acc}/${parts[i]}` : parts[i];
        dirs.add(acc);
      }
    }

    if (seedFiles && typeof seedFiles === "object") {
      const entries = seedFiles instanceof Map ? Array.from(seedFiles.entries()) : Object.entries(seedFiles);
      const t0 = nextNow();
      for (let i = 0; i < entries.length; i++) {
        const safePath = assertSafeVaultPath(entries[i][0]);
        const content = String(entries[i][1] === undefined || entries[i][1] === null ? "" : entries[i][1]);
        recordParentDirs(safePath);
        files.set(safePath, {
          content,
          size: byteLengthUtf8(content),
          ctimeMs: t0,
          mtimeMs: t0,
        });
      }
    }

    if (options.seedSecrets && typeof options.seedSecrets === "object") {
      const sEntries =
        options.seedSecrets instanceof Map
          ? Array.from(options.seedSecrets.entries())
          : Object.entries(options.seedSecrets);
      for (let i = 0; i < sEntries.length; i++) {
        const k = validateSecretKey(sEntries[i][0]);
        secrets.set(k, String(sEntries[i][1]));
      }
    }

    async function read(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      const entry = files.get(safePath);
      if (!entry) {
        throw new AtelierPlatformError("ENOENT", `Vault file not found: ${safePath}`);
      }
      return entry.content;
    }

    async function write(rawPath, content) {
      const safePath = assertSafeVaultPath(rawPath);
      if (typeof content !== "string") {
        throw new AtelierPlatformError("INVALID_CONTENT", "Vault write content must be a UTF-8 string.");
      }
      return mutex(safePath, async () => {
        if (dirs.has(safePath)) {
          throw new AtelierPlatformError("EISDIR", `Cannot write file over existing directory: ${safePath}`);
        }
        const prev = files.get(safePath);
        const now = nextNow();
        recordParentDirs(safePath);
        files.set(safePath, {
          content,
          size: byteLengthUtf8(content),
          ctimeMs: prev ? prev.ctimeMs : now,
          mtimeMs: now,
        });
        emitWatchEvent(subscribers, {
          type: prev ? "modify" : "create",
          path: safePath,
          timestamp: now,
        });
      });
    }

    async function processFile(rawPath, updater, procOpts) {
      const safePath = assertSafeVaultPath(rawPath);
      if (typeof updater !== "function") {
        throw new AtelierPlatformError("INVALID_UPDATER", "process(path, updater) requires an updater function.");
      }
      const createIfMissing = Boolean(procOpts && procOpts.createIfMissing);
      return mutex(safePath, async () => {
        if (dirs.has(safePath)) {
          throw new AtelierPlatformError("EISDIR", `Cannot process directory as file: ${safePath}`);
        }
        const prev = files.get(safePath);
        if (!prev && !createIfMissing) {
          throw new AtelierPlatformError("ENOENT", `Vault file not found for process(): ${safePath}`);
        }
        const current = prev ? prev.content : "";
        const next = await updater(current);
        if (typeof next !== "string") {
          throw new AtelierPlatformError("INVALID_CONTENT", "process() updater must return a string.");
        }
        if (!prev || next !== current) {
          const now = nextNow();
          recordParentDirs(safePath);
          files.set(safePath, {
            content: next,
            size: byteLengthUtf8(next),
            ctimeMs: prev ? prev.ctimeMs : now,
            mtimeMs: now,
          });
          emitWatchEvent(subscribers, {
            type: prev ? "modify" : "create",
            path: safePath,
            timestamp: now,
          });
        }
        return next;
      });
    }

    async function exists(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      return files.has(safePath) || dirs.has(safePath);
    }

    async function listFiles(prefix) {
      const safePrefix = normalizeVaultPath(prefix || "", { allowEmpty: true });
      const prefixSlash = safePrefix ? `${safePrefix}/` : "";
      const out = [];
      for (const key of files.keys()) {
        if (!safePrefix || key === safePrefix || key.startsWith(prefixSlash)) {
          out.push(key);
        }
      }
      out.sort();
      return out;
    }

    async function mkdir(rawDir) {
      const safeDir = assertSafeVaultPath(rawDir);
      if (files.has(safeDir)) {
        throw new AtelierPlatformError("ENOTDIR", `Cannot create directory over existing file: ${safeDir}`);
      }
      const parts = safeDir.split("/");
      let acc = "";
      for (let i = 0; i < parts.length; i++) {
        acc = acc ? `${acc}/${parts[i]}` : parts[i];
        dirs.add(acc);
      }
    }

    async function remove(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      return mutex(safePath, async () => {
        if (files.has(safePath)) {
          files.delete(safePath);
          emitWatchEvent(subscribers, {
            type: "delete",
            path: safePath,
            timestamp: nextNow(),
          });
          return;
        }
        if (dirs.has(safePath)) {
          const prefixSlash = `${safePath}/`;
          const removedFiles = [];
          for (const k of Array.from(files.keys())) {
            if (k.startsWith(prefixSlash)) {
              files.delete(k);
              removedFiles.push(k);
            }
          }
          for (const d of Array.from(dirs.values())) {
            if (d === safePath || d.startsWith(prefixSlash)) {
              dirs.delete(d);
            }
          }
          const ts = nextNow();
          for (let i = 0; i < removedFiles.length; i++) {
            emitWatchEvent(subscribers, {
              type: "delete",
              path: removedFiles[i],
              timestamp: ts,
            });
          }
        }
      });
    }

    async function stat(rawPath) {
      const safePath = assertSafeVaultPath(rawPath);
      const f = files.get(safePath);
      if (f) {
        return {
          path: safePath,
          size: f.size,
          mtimeMs: f.mtimeMs,
          ctimeMs: f.ctimeMs,
          isFile: true,
          isDir: false,
        };
      }
      if (dirs.has(safePath)) {
        return {
          path: safePath,
          size: 0,
          mtimeMs: clockMs,
          ctimeMs: clockMs,
          isFile: false,
          isDir: true,
        };
      }
      return null;
    }

    function watch(cb) {
      if (typeof cb !== "function") {
        throw new AtelierPlatformError("INVALID_WATCHER", "watch(cb) requires a callback function.");
      }
      subscribers.add(cb);
      let disposed = false;
      return () => {
        if (disposed) return;
        disposed = true;
        subscribers.delete(cb);
      };
    }

    async function fetchUrl(optsArg) {
      const req = normalizeHttpOptions(optsArg);
      if (typeof options.httpHandler === "function") {
        const raw = await options.httpHandler(req);
        const wrapped = buildHttpResponse(raw, req.url);
        if (req.throwOnHttpError && !wrapped.ok) {
          throw new AtelierPlatformError("HTTP_ERROR", `HTTP ${wrapped.status} for ${req.url}`);
        }
        return wrapped;
      }
      if (options.mockHttp && typeof options.mockHttp === "object") {
        const entry = options.mockHttp[req.url] || options.mockHttp[`${req.method} ${req.url}`];
        if (entry !== undefined) {
          const raw =
            typeof entry === "string"
              ? { status: 200, ok: true, headers: { "content-type": "text/plain" }, text: entry, url: req.url }
              : entry;
          const wrapped = buildHttpResponse(raw, req.url);
          if (req.throwOnHttpError && !wrapped.ok) {
            throw new AtelierPlatformError("HTTP_ERROR", `HTTP ${wrapped.status} for ${req.url}`);
          }
          return wrapped;
        }
      }
      throw new AtelierPlatformError(
        "HTTP_MOCK_NOT_CONFIGURED",
        `RAM adapter has no mock HTTP handler for ${req.method} ${req.url}`
      );
    }

    async function getSecret(key) {
      const safeKey = validateSecretKey(key);
      return secrets.has(safeKey) ? secrets.get(safeKey) : null;
    }

    async function setSecret(key, val) {
      const safeKey = validateSecretKey(key);
      if (typeof val !== "string") {
        throw new AtelierPlatformError("INVALID_SECRET_VALUE", "Secret value must be a string.");
      }
      secrets.set(safeKey, val);
    }

    async function deleteSecret(key) {
      const safeKey = validateSecretKey(key);
      secrets.delete(safeKey);
    }

    async function invokeHub(command, payload) {
      const safeCmd = validateHubCommand(command);
      const bodyPayload = payload && typeof payload === "object" ? payload : {};
      if (typeof options.hubHandler === "function") {
        return await options.hubHandler(safeCmd, bodyPayload);
      }
      return {
        ok: true,
        command: safeCmd,
        data: { status: "mock", echoed: bodyPayload },
        timestamp: nextNow(),
      };
    }

    function notify(msg, timeoutMs) {
      const text = String(msg === undefined || msg === null ? "" : msg);
      notifications.push({
        message: text,
        timeoutMs: typeof timeoutMs === "number" ? timeoutMs : undefined,
        timestamp: nextNow(),
      });
      if (typeof options.onNotify === "function") {
        options.onNotify(text, timeoutMs);
      }
    }

    function openExternal(rawUrl) {
      const safeUrl = validateExternalUrl(rawUrl);
      openedUrls.push(safeUrl);
      if (typeof options.openExternal === "function") {
        options.openExternal(safeUrl);
      }
    }

    function platformInfo() {
      return {
        runtime: "RAM",
        os: options.os || detectRuntimeOs(null),
        isDesktop: options.isMobile ? false : true,
        isMobile: Boolean(options.isMobile),
        capabilities: {
          fs: true,
          watch: true,
          corsFreeHttp: Boolean(options.httpHandler || options.mockHttp),
          nativeKeychain: true,
          hubIpc: true,
          ftsSearch: false,
        },
        vaultRoot: options.vaultRoot || "ram://vault",
        appVersion: options.appVersion || "test",
      };
    }

    function snapshotFiles() {
      const out = {};
      const sortedKeys = Array.from(files.keys()).sort();
      for (let i = 0; i < sortedKeys.length; i++) {
        out[sortedKeys[i]] = files.get(sortedKeys[i]).content;
      }
      return out;
    }

    return {
      read,
      write,
      process: processFile,
      exists,
      listFiles,
      mkdir,
      remove,
      stat,
      watch,
      fetchUrl,
      getSecret,
      setSecret,
      deleteSecret,
      invokeHub,
      notify,
      openExternal,
      platformInfo,
      // Deterministic test inspection helpers (never include secrets in snapshotFiles)
      snapshotFiles,
      notifications,
      openedUrls,
    };
  }

  // =========================================================================
  // 4. AUTO-DETECTION HELPER
  // =========================================================================
  function detectAndCreateAdapter(ctx) {
    const c = ctx && typeof ctx === "object" ? ctx : {};
    if (c.forceRuntime === "RAM") {
      return createTransientAdapter(c.seedFiles || {}, c);
    }
    if (c.forceRuntime === "obsidian" || (c.app && c.app.vault)) {
      return createObsidianAdapter(c.app, c.plugin || null, c);
    }
    const detectedTauriInvoke =
      typeof c.tauriInvoke === "function"
        ? c.tauriInvoke
        : typeof globalThis !== "undefined" &&
            globalThis.__TAURI__ &&
            globalThis.__TAURI__.core &&
            typeof globalThis.__TAURI__.core.invoke === "function"
          ? globalThis.__TAURI__.core.invoke
          : typeof globalThis !== "undefined" &&
              globalThis.__TAURI_INTERNALS__ &&
              typeof globalThis.__TAURI_INTERNALS__.invoke === "function"
            ? globalThis.__TAURI_INTERNALS__.invoke
            : null;
    if (c.forceRuntime === "tauri" || detectedTauriInvoke) {
      return createTauriAdapter(detectedTauriInvoke, c.vaultRoot || "", c);
    }
    return createTransientAdapter(c.seedFiles || {}, c);
  }

  return Object.freeze({
    TAURI_COMMANDS,
    AtelierPlatformError,
    normalizeVaultPath,
    assertSafeVaultPath,
    validateSecretKey,
    validateHubCommand,
    validateHttpUrl,
    validateExternalUrl,
    createObsidianAdapter,
    createTauriAdapter,
    createTransientAdapter,
    detectAndCreateAdapter,
  });
})();

if (typeof module !== "undefined" && module && module.exports) {
  module.exports.ATELIER_PLATFORM = ATELIER_PLATFORM;
}
