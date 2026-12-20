/* ==========================================================================
   FIRST-CLASS EMAIL TRIAGE PURE CORE (02q-email-triage-core.js)
   Auto-globbed right after 02p-homelab-connectors-core.js via build.mjs.
   100% pure, deterministic, zero-DOM / zero-Node, mobile-safe engine:
   - Tri-source ingestion: Synced/email-triage.json, Synced/Email-Snapshot.md
     (fixes multi-line wrapped subjects & strips **Reply:** noise), and local
     vault inbox Markdown note (0-planning/Email-Triage.md)
   - Persistent triage state merging (dismissed, snoozed w/ auto-expiry, triaged)
   - VIP / Action-Needed scoring, 5-tab filtering & instant search
   - Snooze schedule calculator + Markdown Task & Note builders
   - 4-provider Connect Email Guide descriptors (Gmail, IMAP, Proton, Local)
   ========================================================================== */

(function extendCoreWithEmailTriage() {
  const EMAIL_PROVIDERS = [
    {
      id: "gmail",
      name: "Gmail",
      subtitle: "IMAP App Password",
      imapHost: "imap.gmail.com",
      imapPort: 993,
      steps: [
        "Enable 2-Step Verification and generate an App Password in Google Account → Security.",
        "Set IMAP_HOST=imap.gmail.com, IMAP_USER, and IMAP_PASS in Integrations/.env, then run Sync.",
      ],
    },
    {
      id: "imap",
      name: "iCloud · Fastmail · Nextcloud",
      subtitle: "Standard IMAP SSL",
      presets: [
        { name: "iCloud", host: "imap.mail.me.com", port: 993 },
        { name: "Fastmail", host: "imap.fastmail.com", port: 993 },
        { name: "Nextcloud / Custom", host: "mail.yourdomain.com", port: 993 },
      ],
      steps: [
        "Create an app-specific IMAP password in your provider's Security settings.",
        "Configure IMAP_HOST, IMAP_PORT=993, IMAP_USER, and IMAP_PASS in Integrations/.env, then run Sync.",
      ],
    },
    {
      id: "proton",
      name: "Proton Mail",
      subtitle: "Proton Mail Bridge",
      imapHost: "127.0.0.1",
      imapPort: 1143,
      steps: [
        "Install and sign in to Proton Mail Bridge locally (exposes IMAP on 127.0.0.1:1143).",
        "Copy the Bridge IMAP password into Integrations/.env with IMAP_HOST=127.0.0.1 and IMAP_PORT=1143.",
      ],
    },
    {
      id: "local",
      name: "Local Inbox Note",
      subtitle: "Zero server · Mobile ready",
      steps: [
        "Create your local Email-Triage.md note inside the vault — works offline on Desktop and Mobile.",
        "Append `- [ ] Subject — _Sender <addr>_ #email` manually or via Apple Shortcuts, n8n, or Zapier.",
      ],
    },
  ];

  const ACTION_SIGNAL_RE =
    /\?|\b(action required|urgent|asap|deadline|invoice|payment|due|confirm|reply|review|expires?|expiring|verify|verification|security alert|negative alert|credit|interview|meeting|rsvp|follow[\s-]?up|approval|sign|contract|receipt)\b/i;

  const BULK_NOISE_RE =
    /\b(unsubscribe|newsletter|weekly digest|daily digest|promotional|free shipping|sale ends|black friday|cyber monday|holiday day)\b/i;

  function safeObj(val) {
    return val && typeof val === "object" && !Array.isArray(val) ? val : {};
  }

  function safeArr(val) {
    return Array.isArray(val) ? val : [];
  }

  function collapseLine(str) {
    return String(str || "")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function cleanSubject(raw) {
    let s = collapseLine(raw);
    // Strip legacy "**Reply:**", "*Reply:*", or "Reply:" prefixes injected by older snapshots
    s = s.replace(/^(?:\*\*|__)?\s*reply\s*:\s*(?:\*\*|__)?\s*/i, "").trim();
    s = s.replace(/\s*%%mail:[^%]+%%/gi, "").trim();
    return s || "(No subject)";
  }

  function parseSenderField(raw) {
    const clean = collapseLine(raw).replace(/^_+|_+$/g, "").trim();
    if (!clean) return { senderName: "Unknown", senderEmail: "" };

    const angleM = clean.match(/^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/);
    if (angleM) {
      let name = angleM[1].trim().replace(/^["'“”]+|["'“”]+$/g, "").trim();
      const email = angleM[2].trim().toLowerCase();
      if (!name) name = email.split("@")[0] || email;
      return { senderName: name, senderEmail: email };
    }

    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return { senderName: clean, senderEmail: clean.toLowerCase() };
    }

    return { senderName: clean.replace(/^["'“”]+|["'“”]+$/g, "").trim() || "Unknown", senderEmail: "" };
  }

  function getEmailSenderMonogram(senderName, senderEmail = "") {
    const base = String(senderName || senderEmail || "?").trim().replace(/^["'“”]+|["'“”]+$/g, "");
    const words = base.split(/[\s._-]+/).filter((w) => /[a-z0-9]/i.test(w));
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    const single = (words[0] || base).replace(/[^a-z0-9]/gi, "");
    return (single.slice(0, 2) || "?").toUpperCase();
  }

  function stableHash(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function buildEmailItemId(item) {
    const fid = String(item?.fid || "").trim();
    if (fid) return `mail:${fid}`;
    const explicit = String(item?.id || "").trim();
    if (explicit) return explicit;
    const norm = [
      String(item?.senderEmail || item?.senderName || "").toLowerCase().trim(),
      cleanSubject(item?.subject || "").toLowerCase(),
      String(item?.dateIso || "").slice(0, 10),
    ].join("|");
    return `mail:${stableHash(norm)}`;
  }

  function parseDateMs(raw) {
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
    const s = String(raw || "").trim();
    if (!s) return 0;
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (iso && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
      const dt = new Date(
        Number(iso[1]),
        Number(iso[2]) - 1,
        Number(iso[3]),
        Number(iso[4] || 0),
        Number(iso[5] || 0),
        Number(iso[6] || 0)
      );
      if (!Number.isNaN(dt.getTime())) return dt.getTime();
    }
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? 0 : ms;
  }

  function parseVipKeywords(raw) {
    return String(raw || "")
      .split(/[,;\n]+/)
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
  }

  function evaluateActionNeeded(item, vipList) {
    const hay = `${item.subject} ${item.senderName} ${item.senderEmail} ${item.snippet}`.toLowerCase();
    const isVip = vipList.length > 0 && vipList.some((kw) => hay.includes(kw));
    if (isVip) return { isActionNeeded: true, isVip: true };
    if (item.isActionNeeded === true) return { isActionNeeded: true, isVip: false };
    if (BULK_NOISE_RE.test(hay)) return { isActionNeeded: false, isVip: false };
    return { isActionNeeded: ACTION_SIGNAL_RE.test(`${item.subject} ${item.snippet}`), isVip: false };
  }

  function parseEmailTriageJson(jsonObj, sourcePath = "") {
    let rawItems = [];
    let defaultAccount = "";
    let defaultDate = "";
    if (Array.isArray(jsonObj)) {
      rawItems = jsonObj;
    } else if (jsonObj && typeof jsonObj === "object") {
      rawItems = safeArr(jsonObj.items || jsonObj.emails || jsonObj.messages);
      defaultAccount = String(jsonObj.account || "").trim();
      defaultDate = String(jsonObj.syncedAt || jsonObj.synced_at || "").trim();
    }

    const out = [];
    for (const raw of rawItems) {
      if (!raw || typeof raw !== "object") continue;
      const parsedSender = raw.senderEmail
        ? {
            senderName: String(raw.senderName || raw.sender || raw.senderEmail).trim().replace(/^["'“”]+|["'“”]+$/g, ""),
            senderEmail: String(raw.senderEmail).trim().toLowerCase(),
          }
        : parseSenderField(raw.sender || raw.from || raw.senderName || "");

      const subject = cleanSubject(raw.subject || raw.title || "");
      const dateIso = String(raw.dateIso || raw.date || defaultDate || "").trim();
      const fid = String(raw.fid || raw.uid || "").trim();
      const snippet = collapseLine(raw.snippet || raw.preview || raw.body || "").slice(0, 320);
      const item = {
        id: "",
        fid,
        subject,
        senderName: parsedSender.senderName,
        senderEmail: parsedSender.senderEmail,
        monogram: getEmailSenderMonogram(parsedSender.senderName, parsedSender.senderEmail),
        dateIso,
        dateMs: parseDateMs(dateIso),
        snippet,
        account: String(raw.account || defaultAccount || "Mail").trim(),
        folder: String(raw.folder || "INBOX").trim(),
        unread: raw.unread !== false,
        isActionNeeded: Boolean(raw.isActionNeeded),
        checkedInSource: Boolean(raw.checked || raw.done),
        source: String(raw.source || "json"),
        sourcePath: String(raw.sourcePath || sourcePath || ""),
        rawLine: "",
      };
      item.id = buildEmailItemId(Object.assign({}, item, { id: raw.id }));
      out.push(item);
    }
    return out;
  }

  function parseEmailSnapshotMarkdown(mdText, source = "snapshot", sourcePath = "") {
    const raw = String(mdText || "");
    if (!raw.trim()) return [];

    // Normalize line endings cleanly
    let body = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    let frontmatterDate = "";
    let frontmatterAccount = "";

    const fmM = body.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
    if (fmM) {
      const fm = fmM[1];
      const dtM = fm.match(/^synced_at:\s*["']?([^"'\n]+)["']?/m);
      if (dtM) frontmatterDate = dtM[1].trim();
      const sumM = fm.match(/^summary:\s*["']?([^"'\n]+)["']?/m);
      if (sumM) {
        const accM = sumM[1].match(/^([^(:]+?)(?:\s*\([^)]+\))?\s*:/);
        if (accM) frontmatterAccount = accM[1].trim();
      }
      body = body.slice(fmM[0].length);
    }

    if (!frontmatterAccount) {
      const hdrM = body.match(/^\*Last synced from ([^(*:\n]+)/m);
      if (hdrM) frontmatterAccount = hdrM[1].trim();
    }

    // Unfold wrapped multi-line checkbox lines (fixes live Email-Snapshot.md line breaks)
    // and collect indented snippet lines underneath a checkbox item.
    const rawLines = body.split("\n");
    const entries = [];
    let current = null;

    for (const line of rawLines) {
      const bulletM = line.match(/^\s*-\s*\[([ xX])\]\s*(.*)$/);
      if (bulletM) {
        if (current) entries.push(current);
        current = {
          checked: bulletM[1].toLowerCase() === "x",
          text: bulletM[2],
          rawLine: line,
          snippetLines: [],
        };
        continue;
      }

      if (!current) continue;

      const trimmed = line.trim();
      if (!trimmed || /^#{1,6}\s/.test(trimmed) || /^---+$/.test(trimmed)) {
        entries.push(current);
        current = null;
        continue;
      }

      // Indented blockquote or sub-bullet counts as snippet/body preview
      if (/^\s{2,}(?:>\s*|-\s+)/.test(line)) {
        current.snippetLines.push(trimmed.replace(/^(?:>\s*|-\s+)/, "").trim());
      } else {
        // Continuation of a wrapped email subject/sender line
        current.text = `${current.text} ${trimmed}`;
        current.rawLine = `${current.rawLine}\n${line}`;
      }
    }
    if (current) entries.push(current);

    const items = [];
    for (const entry of entries) {
      let txt = collapseLine(entry.text);
      if (!txt) continue;

      const fidM = txt.match(/%%mail:([^%]+)%%/i);
      const fid = fidM ? fidM[1].trim() : "";
      txt = txt.replace(/\s*%%mail:[^%]+%%/gi, "").trim();

      let dateIso = frontmatterDate;
      const dateM = txt.match(/\[(?:date|received)::\s*([^\]]+)\]/i);
      if (dateM) {
        dateIso = dateM[1].trim();
        txt = txt.replace(dateM[0], "").trim();
      }

      let account = frontmatterAccount || (source === "local" ? "Local" : "Mail");
      const accM = txt.match(/\[account::\s*([^\]]+)\]/i);
      if (accM) {
        account = accM[1].trim();
        txt = txt.replace(accM[0], "").trim();
      }

      let folder = "INBOX";
      const foldM = txt.match(/\[folder::\s*([^\]]+)\]/i);
      if (foldM) {
        folder = foldM[1].trim();
        txt = txt.replace(foldM[0], "").trim();
      }

      let inlineSnippet = "";
      const snipM = txt.match(/\[snippet::\s*([^\]]+)\]/i);
      if (snipM) {
        inlineSnippet = snipM[1].trim();
        txt = txt.replace(snipM[0], "").trim();
      }

      const explicitAction = /(?:^|\s)#action(?:\b|$)/i.test(txt);
      // Strip trailing #email / #action / #unread tags
      txt = txt.replace(/(?:\s+#(?:email|action|unread|inbox))+\s*$/gi, "").trim();

      // Split "Subject — _Sender <addr>_" (supports em-dash —, en-dash –, or " - _Sender_")
      let subjRaw = txt;
      let senderRaw = "";
      const dashSenderM = txt.match(/^(.*?)\s+[—–-]\s+_([^_]+)_\s*$/);
      if (dashSenderM) {
        subjRaw = dashSenderM[1];
        senderRaw = dashSenderM[2];
      } else {
        // Fallback when subject was completely empty: "**Reply:** — _Sender_"
        const emptySubjM = txt.match(/^(?:\*\*Reply:\*\*\s*)?[—–-]\s+_([^_]+)_\s*$/i);
        if (emptySubjM) {
          subjRaw = "";
          senderRaw = emptySubjM[1];
        } else {
          const fromM = txt.match(/^(.*?)\s+\(([^()]+@[^()]+)\)\s*$/);
          if (fromM) {
            subjRaw = fromM[1];
            senderRaw = fromM[2];
          }
        }
      }

      const subject = cleanSubject(subjRaw);
      const { senderName, senderEmail } = parseSenderField(senderRaw);
      const snippet = collapseLine([inlineSnippet, ...entry.snippetLines].filter(Boolean).join(" ")).slice(0, 320);

      const item = {
        id: "",
        fid,
        subject,
        senderName,
        senderEmail,
        monogram: getEmailSenderMonogram(senderName, senderEmail),
        dateIso,
        dateMs: parseDateMs(dateIso),
        snippet,
        account,
        folder,
        unread: !entry.checked,
        isActionNeeded: explicitAction,
        checkedInSource: entry.checked,
        source: String(source || "snapshot"),
        sourcePath: String(sourcePath || ""),
        rawLine: entry.rawLine,
      };
      item.id = buildEmailItemId(item);
      items.push(item);
    }

    return items;
  }

  function mergeEmailTriageItems(sources, state = {}, opts = {}) {
    const src = sources && typeof sources === "object" ? sources : {};
    const options = safeObj(opts);
    const nowMs = Number.isFinite(Number(options.nowMs)) ? Number(options.nowMs) : Date.now();
    const vipList = parseVipKeywords(options.vipKeywords);

    const st = safeObj(state);
    const dismissed = safeObj(st.dismissed);
    const snoozed = safeObj(st.snoozed);
    const triaged = safeObj(st.triaged);

    // Collect in priority order: rich JSON -> local vault drop -> legacy snapshot Markdown
    let orderedLists = [];
    if (Array.isArray(sources)) {
      orderedLists = sources.map((x) => safeArr(x));
    } else {
      const jsonList = src.jsonItems
        ? safeArr(src.jsonItems)
        : src.jsonObj
        ? parseEmailTriageJson(src.jsonObj, src.jsonPath || "")
        : [];
      const localList = src.localItems
        ? safeArr(src.localItems)
        : src.localMd
        ? parseEmailSnapshotMarkdown(src.localMd, "local", src.localPath || "")
        : [];
      const snapList = src.snapshotItems
        ? safeArr(src.snapshotItems)
        : src.snapshotMd
        ? parseEmailSnapshotMarkdown(src.snapshotMd, "snapshot", src.snapshotPath || "")
        : [];
      orderedLists = [jsonList, localList, snapList];
    }

    const seenIds = new Set();
    const seenFids = new Set();
    const seenSig = new Set();
    const merged = [];

    for (const list of orderedLists) {
      for (const raw of list) {
        if (!raw || typeof raw !== "object") continue;
        const id = String(raw.id || buildEmailItemId(raw));
        const fid = String(raw.fid || "").trim();
        const sig = `${String(raw.senderEmail || raw.senderName || "").toLowerCase()}|${cleanSubject(raw.subject).toLowerCase()}`;

        if (seenIds.has(id) || (fid && seenFids.has(fid)) || seenSig.has(sig)) continue;
        seenIds.add(id);
        if (fid) seenFids.add(fid);
        seenSig.add(sig);

        const triagedRec = triaged[id] || (fid ? triaged[`mail:${fid}`] : null);
        const dismissedTs = dismissed[id] || (fid ? dismissed[`mail:${fid}`] : null);
        const snoozeUntilRaw = snoozed[id] || (fid ? snoozed[`mail:${fid}`] : null);
        const snoozeUntil = Number(snoozeUntilRaw || 0);

        let status = "active";
        let triagedAction = "";
        let triagedRefPath = "";
        let triagedAt = 0;
        let activeSnoozeUntil = 0;

        if (triagedRec && typeof triagedRec === "object") {
          status = "triaged";
          triagedAction = String(triagedRec.action || "done");
          triagedRefPath = String(triagedRec.refPath || "");
          triagedAt = Number(triagedRec.ts || 0);
        } else if (dismissedTs || raw.checkedInSource) {
          status = "triaged";
          triagedAction = "done";
          triagedAt = Number(dismissedTs || 0);
        } else if (Number.isFinite(snoozeUntil) && snoozeUntil > nowMs) {
          status = "snoozed";
          activeSnoozeUntil = snoozeUntil;
        }

        const evalRes = evaluateActionNeeded(raw, vipList);

        merged.push({
          ...raw,
          id,
          fid,
          subject: cleanSubject(raw.subject),
          monogram: raw.monogram || getEmailSenderMonogram(raw.senderName, raw.senderEmail),
          status,
          isActionNeeded: evalRes.isActionNeeded,
          isVip: evalRes.isVip,
          snoozedUntil: activeSnoozeUntil,
          triagedAction,
          triagedRefPath,
          triagedAt,
        });
      }
    }

    merged.sort((a, b) => {
      const rankStatus = (s) => (s === "active" ? 0 : s === "snoozed" ? 1 : 2);
      const sd = rankStatus(a.status) - rankStatus(b.status);
      if (sd !== 0) return sd;
      if (a.status === "active") {
        if (a.isActionNeeded !== b.isActionNeeded) return a.isActionNeeded ? -1 : 1;
        if (a.unread !== b.unread) return a.unread ? -1 : 1;
      }
      if ((b.dateMs || 0) !== (a.dateMs || 0)) return (b.dateMs || 0) - (a.dateMs || 0);
      return String(a.subject || "").localeCompare(String(b.subject || ""));
    });

    return merged;
  }

  function summarizeEmailTriage(items) {
    const list = safeArr(items);
    let active = 0;
    let action = 0;
    let unread = 0;
    let snoozed = 0;
    let triaged = 0;
    for (const it of list) {
      if (!it) continue;
      if (it.status === "snoozed") snoozed++;
      else if (it.status === "triaged") triaged++;
      else {
        active++;
        if (it.isActionNeeded) action++;
        if (it.unread) unread++;
      }
    }
    return { total: list.length, active, action, unread, snoozed, triaged };
  }

  function filterEmailTriageItems(items, filter = "all", query = "") {
    const list = safeArr(items);
    const f = String(filter || "all").trim().toLowerCase();
    const q = String(query || "").trim().toLowerCase();

    return list.filter((it) => {
      if (!it || typeof it !== "object") return false;
      if (f === "snoozed") {
        if (it.status !== "snoozed") return false;
      } else if (f === "triaged") {
        if (it.status !== "triaged") return false;
      } else if (f === "action") {
        if (it.status !== "active" || !it.isActionNeeded) return false;
      } else if (f === "unread") {
        if (it.status !== "active" || !it.unread) return false;
      } else {
        if (it.status !== "active") return false;
      }

      if (q) {
        const hay = `${it.subject || ""} ${it.senderName || ""} ${it.senderEmail || ""} ${it.account || ""} ${it.folder || ""} ${it.snippet || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function computeEmailSnoozeUntil(preset, nowMs = Date.now()) {
    const base = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    const key = String(preset || "tomorrow").trim().toLowerCase();
    if (key === "3h" || key === "+3h") {
      return base + 3 * 3600 * 1000;
    }
    const d = new Date(base);
    if (key === "tomorrow") {
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9, 0, 0, 0);
      return next.getTime();
    }
    if (key === "next-mon" || key === "next-monday") {
      const dow = d.getDay(); // 0=Sun .. 6=Sat
      const daysUntilMon = ((8 - dow) % 7) || 7;
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + daysUntilMon, 9, 0, 0, 0);
      return next.getTime();
    }
    if (key === "next-week") {
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7, 9, 0, 0, 0);
      return next.getTime();
    }
    // Fallback: tomorrow 9am
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9, 0, 0, 0).getTime();
  }

  function buildEmailTaskLine(item, todayIso) {
    const it = safeObj(item);
    const subj = cleanSubject(it.subject || "Follow up on email").replace(/[\[\]]/g, "");
    const sender = collapseLine(it.senderName || it.senderEmail || "").replace(/[\[\]]/g, "");
    const dateTag = String(todayIso || new Date().toISOString().slice(0, 10)).trim();
    const body = sender && sender !== "Unknown" ? `${subj} — ${sender}` : subj;
    return `- [ ] ${body} [due:: ${dateTag}] #email`;
  }

  function yamlQuote(val) {
    const s = collapseLine(val).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    return `"${s}"`;
  }

  function buildEmailNoteMarkdown(item, todayIso) {
    const it = safeObj(item);
    const subj = cleanSubject(it.subject || "Saved Email");
    const sender = collapseLine(it.senderName || "Unknown");
    const senderEmail = collapseLine(it.senderEmail || "");
    const account = collapseLine(it.account || "Mail");
    const folder = collapseLine(it.folder || "INBOX");
    const received = collapseLine(it.dateIso || "");
    const saved = String(todayIso || new Date().toISOString().slice(0, 10)).trim();
    const snippet = String(it.snippet || "").trim();

    const lines = [
      "---",
      "type: email",
      `from: ${yamlQuote(sender)}`,
      ...(senderEmail ? [`sender_email: ${yamlQuote(senderEmail)}`] : []),
      `account: ${yamlQuote(account)}`,
      `folder: ${yamlQuote(folder)}`,
      ...(received ? [`received: ${yamlQuote(received)}`] : []),
      `saved: ${yamlQuote(saved)}`,
      "tags:",
      "  - email",
      "---",
      "",
      `# ${subj}`,
      "",
      `- **From:** ${senderEmail && sender !== senderEmail ? `${sender} <${senderEmail}>` : sender}`,
      `- **Account:** ${account} · ${folder}`,
      ...(received ? [`- **Received:** ${received}`] : []),
      "",
      snippet || "_No preview snippet captured._",
      "",
    ];
    return lines.join("\n");
  }

  function buildLocalEmailInboxTemplate(todayIso) {
    const date = String(todayIso || new Date().toISOString().slice(0, 10)).trim();
    return [
      "---",
      "type: email-inbox",
      `created: "${date}"`,
      "---",
      "",
      "# Email Triage",
      "",
      `- [ ] Example: Reply to project proposal? — _Alex Rivera <alex@studio.example>_ [date:: ${date}] #email #action`,
      "  > Quick summary or follow-up note appears here in Email Triage.",
      "",
    ].join("\n");
  }

  Object.assign(CORE, {
    EMAIL_PROVIDERS,
    getEmailSenderMonogram,
    parseEmailTriageJson,
    parseEmailSnapshotMarkdown,
    mergeEmailTriageItems,
    summarizeEmailTriage,
    filterEmailTriageItems,
    computeEmailSnoozeUntil,
    buildEmailTaskLine,
    buildEmailNoteMarkdown,
    buildLocalEmailInboxTemplate,
  });
})();
