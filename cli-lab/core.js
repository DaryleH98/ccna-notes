/* Shared by the Anki app and the CLI lab: JITL days, v2.0 domains, scheduling, storage, course tracker. */
const DOMAINS = { B: ["Background", "#6b7280"], 1: ["1.0 Infrastructure", "#1f5fa8"], 2: ["2.0 Switching", "#2f7a4b"], 3: ["3.0 Routing", "#7a4bb3"], 4: ["4.0 Services & Security", "#b3392f"], 5: ["5.0 AI & Operations", "#c27a12"] };
const DAYS = {
 1:["Network Devices","B","day-01-network-devices"],2:["Interfaces and Cables","1","day-02-interfaces-and-cables"],3:["The TCP/IP and OSI Models","B","day-03-the-tcpip-and-osi-models"],
 4:["Intro to the CLI","4","day-04-intro-to-the-cli"],5:["Ethernet LAN Switching 1","2","day-05-ethernet-lan-switching-part-1"],6:["Ethernet LAN Switching 2","2","day-06-ethernet-lan-switching-part-2"],
 7:["IPv4 Addressing 1","1","day-07-ipv4-addressing-part-1"],8:["IPv4 Addressing 2","1","day-08-ipv4-addressing-part-2"],9:["Switch Interfaces","1","day-09-switch-interfaces"],
 10:["The IPv4 Header","B","day-10-the-ipv4-header"],11:["Routing Fundamentals and Static Routing","3","day-11-routing-fundamentals-and-static-routing"],12:["The Life of a Packet","3","day-12-the-life-of-a-packet"],
 13:["Subnetting 1","1","day-13-subnetting-part-1"],14:["Subnetting 2","1","day-14-subnetting-part-2"],15:["Subnetting 3: VLSM","1","day-15-subnetting-part-3-vlsm"],
 16:["VLANs 1","2","day-16-vlans-part-1"],17:["VLANs 2","2","day-17-vlans-part-2"],18:["VLANs 3","2","day-18-vlans-part-3"],19:["DTP and VTP","B","day-19-dtp-and-vtp"],
 20:["Spanning Tree 1","2","day-20-spanning-tree-protocol-part-1"],21:["Spanning Tree 2","2","day-21-spanning-tree-protocol-part-2"],22:["Rapid Spanning Tree","2","day-22-rapid-spanning-tree-protocol"],
 23:["EtherChannel","2","day-23-etherchannel"],24:["Dynamic Routing","3","day-24-dynamic-routing"],25:["RIP and EIGRP","B","day-25-rip-and-eigrp"],26:["OSPF 1","3","day-26-ospf-part-1"],
 27:["OSPF 2","3","day-27-ospf-part-2"],28:["OSPF 3","3","day-28-ospf-part-3"],29:["First Hop Redundancy","3","day-29-first-hop-redundancy-protocols"],30:["TCP and UDP","B","day-30-tcp-and-udp"],
 31:["IPv6 1","1","day-31-ipv6-part-1"],32:["IPv6 2","1","day-32-ipv6-part-2"],33:["IPv6 3","1","day-33-ipv6-part-3"],34:["Standard ACLs","4","day-34-standard-acls"],
 35:["Extended ACLs","4","day-35-extended-acls"],36:["CDP and LLDP","2","day-36-cdp-and-lldp"],37:["NTP","B","day-37-ntp"],38:["DNS","4","day-38-dns"],39:["DHCP","1","day-39-dhcp"],
 40:["SNMP","5","day-40-snmp"],41:["Syslog","5","day-41-syslog"],42:["SSH","4","day-42-ssh"],43:["FTP and TFTP","4","day-43-ftp-and-tftp"],44:["NAT 1","4","day-44-nat-part-1"],
 45:["NAT 2","4","day-45-nat-part-2"],46:["QoS 1","B","day-46-qos-part-1"],47:["QoS 2","B","day-47-qos-part-2"],48:["Security Fundamentals","4","day-48-security-fundamentals"],
 49:["Port Security","4","day-49-port-security"],50:["DHCP Snooping","4","day-50-dhcp-snooping"],51:["Dynamic ARP Inspection","4","day-51-dynamic-arp-inspection"],
 52:["LAN Architectures","B","day-52-lan-architectures"],53:["WAN Architectures","4","day-53-wan-architectures"],54:["Virtualization and Cloud","1","day-54-virtualization-and-cloud"],
 55:["Wireless Fundamentals","1","day-55-wireless-fundamentals"],56:["Wireless Architectures","2","day-56-wireless-architectures"],57:["Wireless Security","1","day-57-wireless-security"],
 58:["Wireless Configuration","2","day-58-wireless-configuration"],59:["Network Automation","5","day-59-network-automation"],60:["JSON, XML and YAML","B","day-60-json-xml-and-yaml"],
 61:["REST APIs","B","day-61-rest-apis"],62:["Software Defined Networking","5","day-62-software-defined-networking"],63:["Ansible, Puppet, Chef and Terraform","5","day-63-ansible-puppet-chef-and-terraform"],
 64:["OSPFv3 and FHRP Status","3","day-64-ospfv3-and-fhrp-status"],65:["Storm Control and RA Guard","4","day-65-storm-control-and-ra-guard"],66:["SCP and SFTP","4","day-66-scp-and-sftp"],
 67:["Troubleshooting Toolkit","2","day-67-troubleshooting-toolkit"],68:["Agentic AI and Prompts","5","day-68-agentic-ai-and-prompts"]
};
const DAY_IDS = Object.keys(DAYS).map(Number), TOTAL_DAYS = 68, DAY_MS = 864e5, now = () => Date.now();
const notesLink = d => `../${DAYS[d][2]}.html`;
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const $ = id => document.getElementById(id);
const todayKey = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
// the date in a saved file's name, always 2027-01-05, so the files sort by date (todayKey is not padded, and the daily count is stored under it)
const fileDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/* storage: one object per app, plus the course tracker shared by both apps on the same site */
function store(key, fallback) {
  let v; try { v = JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { v = null; }
  return v && typeof v === "object" && (fallback === null || Array.isArray(v) === Array.isArray(fallback)) ? v : fallback;
}
/* Backup copies. In an iPhone Home Screen app, localStorage is written to disk a moment after a change; closing the
   app from the app switcher can freeze it first, and the change is lost (the course day went back to 17). So every
   save also goes to IndexedDB, which commits to disk before it reports done, and the course day also to a cookie.
   When the app opens, recoverSaved() takes the newest copy. Each copy carries the time it was saved. */
const BACKUP_DB = "ccna-backup", COOKIE = "jitl_day";
let idbP = null;
function idb() {
  if (!idbP) idbP = new Promise((res, rej) => {
    if (typeof indexedDB === "undefined" || !indexedDB) return rej(new Error("no IndexedDB"));
    const r = indexedDB.open(BACKUP_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch(e => { idbP = null; throw e; });
  return idbP;
}
const backupSave = (key, json, at) => idb().then(db => new Promise((res, rej) => {
  const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put({ json, at }, key);
  tx.oncomplete = () => res(true); tx.onerror = tx.onabort = () => rej(tx.error);
})).catch(() => false);
const backupLoad = key => idb().then(db => new Promise(res => {
  const r = db.transaction("kv", "readonly").objectStore("kv").get(key);
  r.onsuccess = () => res(r.result || null); r.onerror = () => res(null);
})).catch(() => null);
// the cookie holds only what the course day needs, well under the 4 KB cookie limit
const cookiePath = () => (typeof location !== "undefined" && location.pathname ? location.pathname.replace(/[^/]*\/[^/]*$/, "") : "/") || "/";
function cookieSave(t, at) {
  if (typeof document === "undefined") return;
  const v = encodeURIComponent(JSON.stringify({ done: t.done, exam: t.exam, daySet: !!t.daySet, at }));
  try { document.cookie = `${COOKIE}=${v}; max-age=34560000; path=${cookiePath()}; SameSite=Lax${typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : ""}`; } catch (e) { }
}
function cookieLoad() {
  try { const m = String(document.cookie || "").match(new RegExp("(?:^|; )" + COOKIE + "=([^;]*)")); return m ? JSON.parse(decodeURIComponent(m[1])) : null; } catch (e) { return null; }
}
const savedAt = key => +(localStorage.getItem(key + ":at") || 0);
// write text that is already JSON (an import) with a fresh time, so no older backup can win over it
function putRaw(key, json) {
  const at = Date.now();
  localStorage.setItem(key, json); localStorage.setItem(key + ":at", String(at));
  backupSave(key, json, at);
  if (key === TRACK_KEY) { try { cookieSave(JSON.parse(json), at); } catch (e) { } }
}
// delete everywhere, so a backup never brings back something you removed
function forget(key) {
  try { localStorage.removeItem(key); localStorage.removeItem(key + ":at"); } catch (e) { }
  idb().then(db => new Promise(res => { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").delete(key); tx.oncomplete = tx.onerror = res; })).catch(() => {});
}

/* The same app open in two tabs or windows: each keeps its progress in memory, so the one left open used to write its old
   copy over what the other had just saved (5 cards studied there, 1 rated here: 5 lost). follow() watches an app's key and
   takes in what another tab saved; the function it returns does that on demand, and every rating and undo calls it first. */
const SEEN = {};
function follow(key, st, redraw) {
  const raw = () => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  SEEN[key] = raw();
  const sync = () => {
    const text = raw(); if (text == null || text === SEEN[key]) return false;
    let v = null; try { v = JSON.parse(text); } catch (e) { } if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    SEEN[key] = text; delete st.undo;
    // the day picker holds on to st.sel, so it is filled in place
    for (const k in v) if (k === "sel" && st.sel && v.sel) Object.assign(st.sel, v.sel); else if (v[k] != null) st[k] = v[k];
    return true;
  };
  const look = () => { if (sync()) redraw(); };
  addEventListener("storage", e => { if (e.key === key) look(); });
  addEventListener("focus", look); addEventListener("pageshow", look);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
  return sync;
}
// one step of Undo, kept with the mode it was made in: Undo in Cram takes back the Cram tick, never a study rating
const canUndo = (st, mode) => !!st.undo && !!st.undo.cram === (mode === "cram");
function cramUndo(st, u) { const cs = cramState(st); if (u.cram === "miss") cs.miss = Math.max(0, cs.miss - 1); else delete cs.seen[u.id]; }

// save, then read it back: if this browser did not keep it, say so instead of losing it quietly
const put = (key, v) => {
  const json = JSON.stringify(v), at = Date.now();
  try { localStorage.setItem(key, json); localStorage.setItem(key + ":at", String(at)); } catch (e) { alert("Could not save on this device (" + e.message + "). Your progress will not be kept."); return false; }
  if (key in SEEN) SEEN[key] = json;
  backupSave(key, json, at);
  if (key === TRACK_KEY) cookieSave(v, at);
  if (localStorage.getItem(key) !== json) { alert("This browser did not keep your progress. Private browsing does this; use a normal tab or the Home Screen app."); return false; }
  return true;
};

// On opening: for each key, use the newest of localStorage, the IndexedDB copy and (course day) the cookie.
// Resolves to the keys that were brought back, so the app can redraw. Copies that are behind are brought up to date.
async function recoverSaved(keys) {
  const restored = [];
  for (const key of keys) {
    let local = null; try { local = localStorage.getItem(key); } catch (e) { }
    const localAt = local == null ? -1 : savedAt(key);
    const rec = await backupLoad(key);
    let best = { from: "local", json: local, at: localAt };
    if (rec && rec.json != null && rec.at > best.at) best = { from: "idb", json: rec.json, at: rec.at };
    if (key === TRACK_KEY) {
      const c = cookieLoad();
      if (c && Number.isInteger(c.done) && c.at > best.at) {
        let base = {}; try { base = JSON.parse(best.json || "null") || {}; } catch (e) { }
        best = { from: "cookie", json: JSON.stringify({ log: {}, ...base, done: c.done, exam: c.exam || base.exam || "2027-02-23", daySet: c.daySet }), at: c.at };
      }
    }
    if (best.from !== "local") {
      try { localStorage.setItem(key, best.json); localStorage.setItem(key + ":at", String(best.at)); } catch (e) { }
      if (best.from === "cookie") backupSave(key, best.json, best.at);
      restored.push(key);
    } else if (local != null && (!rec || rec.at < localAt || rec.json !== local)) {
      // saved before backups existed, or the backup is behind: copy it now
      const at = localAt > 0 ? localAt : Date.now();
      if (localAt <= 0) try { localStorage.setItem(key + ":at", String(at)); } catch (e) { }
      await backupSave(key, local, at);
      if (key === TRACK_KEY) { try { cookieSave(JSON.parse(local), at); } catch (e) { } }
    }
  }
  return restored;
}
// Run at start-up. A restored course day just redraws; restored progress reloads the page once to read it.
function recoverAndRedraw(keys, redraw) {
  return recoverSaved(keys).then(restored => {
    if (!restored.length) { try { sessionStorage.removeItem("ccna-restored"); } catch (e) { } return restored; }
    const other = restored.filter(k => k !== TRACK_KEY);
    let once = false; try { once = sessionStorage.getItem("ccna-restored") === "1"; } catch (e) { }
    if (other.length && !once) { try { sessionStorage.setItem("ccna-restored", "1"); } catch (e) { } location.reload(); }
    else redraw();
    return restored;
  }).catch(() => []);
}
// ask the browser to keep this site's data even when the phone is short of space
if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// A card is due for the whole day it falls on, as in Anki, not at the minute it was rated: rated "1d" at 9 pm, it used to
// stay hidden until 9 pm the next day. The day starts at 4 am, so a session past midnight still belongs to the evening.
const DAY_START = 4;
function dueAt(days, nowMs) { const d = new Date(nowMs); if (d.getHours() < DAY_START) d.setDate(d.getDate() - 1); d.setHours(DAY_START, 0, 0, 0); d.setDate(d.getDate() + days); return d.getTime(); }
// schedules saved before that rule carry the minute they were rated: move each to the start of its day
function wholeDays(states) { for (const s of Object.values(states || {})) if (s && s.i > 0 && s.due > 0) s.due = dueAt(0, s.due); }
// A card you know well can be scheduled past the exam (30 days, then Good: 75). Each such card comes back once in the last
// three weeks before it instead, each on its own day so they do not pile up. Nothing about it is saved: it is worked out
// from the exam date every time, so a new date moves the cards by itself, and a date in the past changes nothing.
const EXAM_DAYS = 21;
function examWindow(exam, nowMs) {
  const d = new Date(exam + "T04:00:00"); if (isNaN(d) || d.getTime() < nowMs) return null;
  const day = n => { const x = new Date(d); x.setDate(x.getDate() - n); return x.getTime(); };
  return { start: day(EXAM_DAYS + 1), last: day(2), day };
}
// when a card is really due. Seen inside the window: it has had its last look. Never sooner than the rating below it would bring it
function examDue(s, id, w) {
  if (!w || !(s.i > 0) || s.due <= w.last || !(s.t < w.start)) return s.due;
  const from = Math.max(w.start, dueAt(Math.round(s.i * (s.r === 4 ? 1 / 1.3 : 1.2 / (s.e || 2.5))), s.t)), n = Math.round((w.last - from) / DAY_MS);
  return n <= 0 ? w.last : w.day(2 + n - Math.floor(((Math.imul(parseInt(hash(id), 36) ^ parseInt(hash(id), 36) >>> 15, 2654435761) >>> 0) / 4294967296) * (n + 1)));   // its own day from there to two days before
}
// left open overnight, an app showed last night's "Done for now": coming back to it looks again for cards that came due
function onReturn(fn) { const go = () => { if (!document.hidden) fn(); }; document.addEventListener("visibilitychange", go); addEventListener("focus", go); addEventListener("pageshow", go); }

/* SM-2 style scheduler, the same as the CCNA Flashcards page: s = {i: interval days, e: ease, n: reps, due, t} */
function ivl(s, r) {
  s = s || { i: 0, e: 2.5, n: 0 };
  if (r === 1) return { i: 0, e: Math.max(1.3, s.e - .2), n: 0 };
  const e = r === 2 ? Math.max(1.3, s.e - .15) : r === 4 ? s.e + .15 : s.e;
  let i; if (s.n === 0) i = r === 2 ? 1 : r === 3 ? 1 : 4; else if (s.n === 1) i = r === 2 ? 2 : r === 3 ? 3 : 7; else i = Math.round(s.i * (r === 2 ? 1.2 : r === 3 ? e : e * 1.3));
  return { i: Math.max(1, i), e, n: s.n + 1 };
}
const fmtIvl = d => d === 0 ? "<10m" : d < 30 ? d + "d" : Math.round(d / 30) + "mo";
const RATES = [["again", "Again", 1], ["hard", "Hard", 2], ["good", "Good", 3], ["easy", "Easy", 4]];

/* course tracker: course day done out of 68 and the exam countdown, shared by both apps */
const TRACK_KEY = "jitl_tracker_v1";
const DEFAULT_DAY = 17;
// daySet says the course day was chosen on this device. A device that never saved one (a new phone, Safari versus
// the Home Screen app, private browsing) shows a warning and a box to type the day, instead of a silent day 17.
function tracker() {
  const t = store(TRACK_KEY, null);
  if (!t) return { done: DEFAULT_DAY, exam: "2027-02-23", log: {}, daySet: false };
  if (!Number.isInteger(t.done) || t.done < 0 || t.done > TOTAL_DAYS) { t.done = DEFAULT_DAY; t.daySet = false; }
  if (typeof t.exam !== "string") t.exam = "2027-02-23";
  // saved before daySet existed: a day other than the default, or any +1 taps, means it was set on purpose
  if (t.daySet === undefined) t.daySet = t.done !== DEFAULT_DAY || Object.keys(t.log || {}).length > 0;
  return t;
}
const standalone = () => typeof navigator !== "undefined" && (navigator.standalone === true || (typeof matchMedia === "function" && matchMedia("(display-mode: standalone)").matches));
function dayWarningHTML(t) {
  if (t.daySet) return "";
  return `<div class="tkwarn" role="status"><b>Course day not saved on this device yet.</b> Type the JITL day you are on in the Day box below${standalone() ? ". Home Screen apps keep their own progress, separate from Safari" : ""}.</div>`;
}
function trackerHTML() {
  const t = tracker(), left = TOTAL_DAYS - t.done, ex = new Date(t.exam + "T00:00:00"), days = Math.ceil((ex - new Date(new Date().toDateString())) / DAY_MS);
  const pace = left <= 0 ? "All 68 days done" : days > 0 ? (left / (days / 7)).toFixed(1) + " course days a week to finish" : left + " course days left";
  return `<div class="track"><div class="tk"><span class="eyebrow">Course</span><b>Day ${t.done} of ${TOTAL_DAYS}</b><span class="mini"><i style="width:${t.done / TOTAL_DAYS * 100}%"></i></span></div>
  ${streakHTML()}<div class="tk"><span class="eyebrow">Exam</span><b>${days > 0 ? "in " + days + " days" : days === 0 ? "today" : "done"}</b><span class="foot">${pace}</span></div>
  ${dayWarningHTML(t)}<div class="tk tkb"><button class="btn" id="tk-minus" aria-label="Back one course day">−1</button><button class="btn primary" id="tk-plus">+1 day</button>
  <label class="foot">Day <input type="number" id="tk-day" min="0" max="${TOTAL_DAYS}" inputmode="numeric" value="${t.done}" aria-label="Course day"></label>
  <label class="foot">Exam date <input type="date" id="tk-exam" value="${t.exam}"></label></div></div>`;
}
// the Day box: a whole number from 0 to 68, or null to ignore what was typed
const setDayValue = v => { const s = String(v).trim(); if (!/^\d{1,2}$/.test(s)) return null; const n = +s; return n >= 0 && n <= TOTAL_DAYS ? n : null; };
function bindTracker(onChange) {
  // read the tracker fresh on every tap, so a streak saved by studying in the meantime is never overwritten
  const edit = f => { const t = tracker(); if (f(t) !== false) { put(TRACK_KEY, t); onChange(); } };
  $("tk-plus").onclick = () => edit(t => { if (t.done >= TOTAL_DAYS) return false; t.done++; t.daySet = true; t.log = t.log || {}; t.log[todayKey()] = (t.log[todayKey()] || 0) + 1; });
  $("tk-minus").onclick = () => edit(t => { if (t.done <= 0) return false; t.done--; t.daySet = true; });
  $("tk-day").onchange = e => { const n = setDayValue(e.target.value); if (n == null) { e.target.value = tracker().done; return; } edit(t => { t.done = n; t.daySet = true; }); };
  $("tk-exam").onchange = e => { if (e.target.value) edit(t => { t.exam = e.target.value; }); };
}

/* daily streak: days you studied in either app (a rating, or a speed trainer round), counted back from today.
   If you have not studied yet today, the streak still counts up to yesterday until midnight. */
// "2026-12-5" as a sortable number (Safari cannot parse that date format)
const keyNum = k => { const [y, m, d] = k.split("-").map(Number); return y * 10000 + m * 100 + d; };
const dayKeyOf = d => d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
function streakCount(active, today) {
  const a = active || {}, d = new Date(today || Date.now());
  if (!a[dayKeyOf(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (a[dayKeyOf(d)] && n < 10000) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function markStudied(when) {
  const t = tracker(), k = dayKeyOf(new Date(when || Date.now()));
  t.active = t.active || {};
  if (t.active[k]) return t;
  t.active[k] = 1;
  const ks = Object.keys(t.active);
  if (ks.length > 800) ks.sort((a, b) => keyNum(a) - keyNum(b)).slice(0, ks.length - 800).forEach(x => delete t.active[x]);
  put(TRACK_KEY, t);
  return t;
}
// call after any rating: the first one of the day starts or extends the streak, and onNew redraws it
function noteStudy(onNew) { const had = !!(tracker().active || {})[dayKeyOf(new Date())]; markStudied(); if (!had && onNew) onNew(); }
const streakHTML = () => { const t = tracker(), n = streakCount(t.active), today = !!(t.active || {})[dayKeyOf(new Date())];
  return `<div class="tk"><span class="eyebrow">Streak</span><b>${n} day${n === 1 ? "" : "s"}</b><span class="foot">${today ? "Done today" : n ? "Study today to keep it" : "Study today to start one"}</span></div>`; };

/* day picker: 68 compact chips coloured by v2.0 domain, plus quick picks */
// JITL lecture videos that work by ear: concepts and explanations, not subnetting math, topologies or command output.
// Lab videos (Packet Tracer) need a screen on every day. Days 64 to 68 are this app's own v2.0 additions, with no video.
const AUDIO_DAYS = new Set([1, 3, 24, 25, 29, 30, 36, 37, 38, 39, 40, 41, 42, 43, 46, 47, 48, 52, 53, 54, 55, 56, 57, 59, 60, 61, 62, 63]);
function dayChipsHTML(sel, has) {
  const t = tracker();
  return `<div class="quick"><button class="btn" data-q="all">All days</button><button class="btn" data-q="upto">Up to my day (${t.done})</button><button class="btn" data-q="v2">v2.0 topics only</button><button class="btn" data-q="v2upto">v2.0 up to my day</button><button class="btn" data-q="none">None</button></div>
  <div class="days">${DAY_IDS.map(d => `<button class="chip${has && !has[d] ? " empty" : ""}" data-d="${d}" aria-pressed="${!!sel[d]}" title="Day ${d}: ${esc(DAYS[d][0])} · ${DOMAINS[DAYS[d][1]][0]}${AUDIO_DAYS.has(d) ? " · the lecture works by ear" : ""}"><span class="dot" style="background:${DOMAINS[DAYS[d][1]][1]}"></span>${d}${AUDIO_DAYS.has(d) ? '<span class="ear" aria-label="lecture works by ear">🎧</span>' : ""}</button>`).join("")}</div>
  <p class="foot" style="margin:0">Grey days are mostly topics Cisco dropped from v2.0. Each card is tagged with its v2.0 exam topic, so the filter below decides what you study. 🎧 = the JITL lecture works by ear (lab videos still need a screen).</p><div class="legend">${Object.entries(DOMAINS).map(([k, [n, c]]) => `<span><span class="dot" style="background:${c}"></span>${n}</span>`).join("")}</div>`;
}
function bindDayChips(root, sel, onChange) {
  root.onclick = e => {
    const b = e.target.closest("[data-d],[data-q]"); if (!b) return;
    const t = tracker();
    if (b.dataset.d) sel[b.dataset.d] = sel[b.dataset.d] ? 0 : 1;
    else DAY_IDS.forEach(d => sel[d] = { all: 1, none: 0, upto: d <= t.done ? 1 : 0, v2: DAYS[d][1] !== "B" ? 1 : 0, v2upto: d <= t.done && DAYS[d][1] !== "B" ? 1 : 0 }[b.dataset.q]);
    onChange();
  };
}
const selLabel = sel => { const on = DAY_IDS.filter(d => sel[d]); return !on.length ? "No days" : on.length === DAY_IDS.length ? "All 68 days" : on.length <= 5 ? "Day" + (on.length > 1 ? "s " : " ") + on.join(", ") : on.length + " days"; };

/* ---------- hints made from a card's own answer, and "Ask Claude" ---------- */
// Hints that help you reason, never fill in the blanks: 1 the exam topic and how many parts the answer has, plus the
// card's written hint; then any written reasoning hints (c.hints), each pointing at the concept, not the wording.
const plainText = s => String(s == null ? "" : s).replace(/<br\s*\/?>/gi, " ").replace(/<sup>/gi, "^").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
function hintLadder(c) {
  const a = plainText(c.a), numbered = (a.match(/(^|\s)\d\.\s/g) || []).length, parts = numbered || a.split(/[.;]\s+(?=[A-Z0-9(])/).filter(x => x.trim()).length;
  const topic = typeof OBJ !== "undefined" && OBJ[c.obj] ? `Exam topic ${c.obj}: ${OBJ[c.obj]}. ` : "";
  return [(c.hint ? plainText(c.hint) + " " : "") + topic + (parts > 1 ? `The answer has ${parts} parts.` : "The answer is one idea."), ...(c.hints || []).map(plainText)];
}
// the rating hints point to: the context hint alone, your call; a written hint, Hard; all of two or more, Again
const hintRating = (used, total) => used <= 1 ? 0 : used >= total && total >= 3 ? 1 : 2;
// a prompt for a Claude chat that teaches the card step by step, the way a tutor would
function askClaudePrompt(o) {
  return ["I'm studying for the CCNA 200-301 v2.0 exam. Act as a patient CCNA tutor.", "",
    `A card from my ${o.app} (Day ${o.day}: ${o.title}${o.obj ? `, exam topic ${o.obj}` : ""}):`,
    `Question: ${plainText(o.q)}`, ...(o.out ? ["Output on the card:", String(o.out)] : []), `Answer on the card: ${plainText(o.a)}`, ...(o.note ? [o.note] : []), "",
    "Teach it step by step: point out the clue in the question, work the first step with me, then let me try the next step myself, with hints one at a time, smallest first. Keep a short \"worked out so far\" list. Don't give the final answer until I've tried, and correct me clearly when I'm wrong.",
    "At the end, give me a memory hook and tell me whether to rate the card Again, Hard, Good or Easy. Also tell me if anything on the card is wrong or incomplete for v2.0."].join("\n");
}
// a phone or tablet offers its share sheet (on an iPhone it can go straight to the Claude app); a computer only copies
const claudeShares = () => typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches && typeof navigator !== "undefined" && !!navigator.share;
const copiedMsg = ok => !ok ? "Copy the text below into a Claude chat." : claudeShares() ? "Copied. Paste it into a Claude chat, or pick Claude in the share sheet." : "Copied to your clipboard. Paste it into a Claude chat (Ctrl+V, or Cmd+V on a Mac).";
// copy the prompt, and on a phone offer the share sheet too
function sendToClaude(text) {
  let ok = false;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).catch(() => {}); ok = true; } } catch (e) { ok = false; }
  if (!ok) { const t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(t); t.select(); try { ok = document.execCommand("copy"); } catch (e) { ok = false; } t.remove(); }
  try { if (claudeShares()) navigator.share({ text }).catch(() => {}); } catch (e) { /* no share sheet */ }
  return ok;
}
const askHTML = () => `<div class="ask"><button class="btn" id="askclaude" type="button">${claudeShares() ? "Ask Claude about this card" : "Copy this card for Claude"}</button><div id="askmsg" hidden></div></div>`;
function bindAsk(root, makeText) {
  const b = root.querySelector("#askclaude"); if (!b) return;
  b.onclick = e => { e.stopPropagation(); const text = makeText(), ok = sendToClaude(text), m = root.querySelector("#askmsg");
    m.hidden = false;
    m.innerHTML = `<p class="foot">${copiedMsg(ok)}</p><details${ok ? "" : " open"}><summary class="foot">What it sends</summary><textarea class="askbox" readonly rows="8"></textarea></details>`;
    m.querySelector("textarea").value = text; };
}

/* subnet chart from the iOS app */
const CHART = [["Block size", [128, 64, 32, 16, 8, 4, 2, 1]], ["Mask octet", [128, 192, 224, 240, 248, 252, 254, 255]], ["4th octet", [25, 26, 27, 28, 29, 30, 31, 32].map(n => "/" + n)], ["3rd octet", [17, 18, 19, 20, 21, 22, 23, 24].map(n => "/" + n)], ["2nd octet", [9, 10, 11, 12, 13, 14, 15, 16].map(n => "/" + n)]];
const chartHTML = () => `<table class="subchart" aria-label="Subnet chart">${CHART.map(([n, v], r) => `<tr><th>${n}</th>${v.map(x => `<td${r < 2 ? ' class="hi"' : ""}>${x}</td>`).join("")}</tr>`).join("")}</table>`;

/* backup: export and import this app's progress as a file, to move it to another device */
/* ---------- one backup for everything on this device ---------- */
// Every key the apps save: Anki, CLI lab, practice exams, custom decks, the course day, and every notes page key
// (knowledge checks, lab checklists, the Today time budget). A full backup file holds them all; restore accepts it
// or an older one app file, and asks before replacing progress that is newer than the file.
const BACKUP_FMT = "ccna_all_v1", BACKUP_AT = "ccnanotes.backup_at", APP_KEYS = ["ccna_anki_v1", "ccna_cli_v1", "ccna_exam_v1", "ccna_practice_v1", "ccna_misses_v1", "jitl_decks_v1", TRACK_KEY];
const backupKey = k => (APP_KEYS.includes(k) || /^ccnanotes\./.test(k)) && k !== BACKUP_AT;
function backupAll() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (backupKey(k)) data[k] = localStorage.getItem(k); }
  return { app: BACKUP_FMT, at: new Date().toISOString(), data };
}
const fmtDay = ms => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const newestLocal = keys => Math.max(0, ...keys.map(savedAt));
// save a file: the share sheet on a phone or tablet (Save to Files, iCloud Drive), a download elsewhere
function saveFile(name, obj, done) {
  const json = JSON.stringify(obj);
  const download = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([json], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); if (done) done("download"); };
  let file = null; try { file = new File([json], name, { type: "application/json" }); } catch (e) { file = null; }
  const touch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  let share = false; try { share = !!(touch && file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { share = false; }
  if (!share) return download();
  navigator.share({ files: [file], title: name }).then(() => { if (done) done("shared"); }, e => { if (!e || e.name !== "AbortError") download(); });   // cancelled: nothing saved
}
function exportProgress(key, name) {
  saveFile(name + "-" + fileDate() + ".json", { app: key, at: new Date().toISOString(), data: localStorage.getItem(key), tracker: localStorage.getItem(TRACK_KEY) });
}
// what a backup file holds, as [key, text] pairs; throws when it is not a backup or is damaged
function readBackup(text, key) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error("This is not a backup from these apps."); }
  const when = Date.parse(o && o.at) || 0; let put = [];
  if (o && o.app === BACKUP_FMT && o.data && typeof o.data === "object") put = Object.entries(o.data).filter(([k, v]) => backupKey(k) && typeof v === "string");
  else if (o && APP_KEYS.includes(o.app) && (o.app === key || key === BACKUP_FMT)) { put = [[o.app, o.data]]; if (o.tracker) put.push([TRACK_KEY, o.tracker]); }
  else if (o && APP_KEYS.includes(o.app)) throw new Error("This backup is from the other app. Use Restore in the Backup panel, or that app's Import.");
  else throw new Error("This is not a backup from these apps.");
  if (!put.length) throw new Error("This backup is empty.");
  for (const [k, v] of put) if (APP_KEYS.includes(k)) { let ok = false; try { const x = JSON.parse(v); ok = !!x && typeof x === "object"; } catch (e) { } if (!ok) throw new Error("This backup file is damaged, so nothing was changed."); }
  return { when, put };
}
// one app's file (the CLI lab's Import); ask first when what is here is newer than the file
function importProgress(key, file, done) {
  file.text().then(t => {
    const { when, put } = readBackup(t, key), mine = newestLocal(put.map(([k]) => k));
    if (when && mine > when && !confirm(`This backup is from ${fmtDay(when)}; your progress here is newer (${fmtDay(mine)}). Replace it?`)) return;
    for (const [k, v] of put) putRaw(k, v);
    done();
  }).catch(e => alert("Couldn't import: " + e.message));
}
// the lines of the restore preview: how much of each app the file has, and how much is here now
const BACKUP_ROWS = [["ccna_anki_v1", "Anki cards studied", o => Object.keys(o.cards || {}).length], ["ccna_cli_v1", "CLI drills done", o => Object.keys(o.items || {}).length], ["ccna_exam_v1", "Exams taken", o => (o.history || []).length], [TRACK_KEY, "Course day", o => o.done || 0]];
const countIn = (json, f) => { try { return f(JSON.parse(json) || {}); } catch (e) { return 0; } };
function restorePreview({ when, put }) {
  const keys = put.map(([k]) => k), has = Object.fromEntries(put), mine = newestLocal(keys), newer = when && mine > when;
  const rows = BACKUP_ROWS.filter(([k]) => k in has).map(([k, name, f]) => `<span>${name}</span><b>${countIn(has[k], f)}</b><b>${countIn(localStorage.getItem(k), f)}</b>`).join("");
  return `<div class="bk-ask" role="group" aria-label="Restore this backup?"><h4>Restore this backup?</h4><p>${when ? `Saved ${fmtDay(when)}.` : "The file has no date."} It replaces what is on this device.</p>` +
    (rows ? `<div class="bk-rows"><i></i><i>In the file</i><i>Here now</i>${rows}</div>` : "") +
    (newer ? `<p class="bk-warn">Your progress here is newer (${fmtDay(mine)}). Restoring loses it.</p>` : "") +
    `<div class="bk-b"><button class="btn" id="bk-no" type="button">Cancel</button><button class="btn primary" id="bk-yes" type="button">Restore</button></div></div>`;
}
const backupAge = () => { const at = +localStorage.getItem(BACKUP_AT) || 0; return at ? Math.max(0, Math.floor((Date.now() - at) / 864e5)) : null; };
const backupStale = () => { const d = backupAge(); return d == null || d >= 7; };
function backupPanelHTML() {
  const d = backupAge();
  return `<section class="backup" aria-label="Backup"><div class="bk-h"><h3>Backup</h3><span class="backupage${backupStale() ? " stale" : ""}">${d == null ? "No backup yet" : d === 0 ? "Last backup: today" : `Last backup: ${d} day${d > 1 ? "s" : ""} ago`}</span></div>` +
    `<div class="bk-b"><button class="btn primary" id="backupall" type="button">Back up now</button><label class="btn">Restore<input type="file" id="restoreall" accept=".json,application/json" class="bk-file"></label></div><div class="bk-say" role="status"></div>` +
    `<p class="bk-note">One file with everything: Anki, CLI lab, exams, misses, notes and your course day. On an iPhone, choose Save to Files.</p></section>`;
}
// a self contained backup panel after an element (Anki, CLI lab, the notes home page); changed() runs when its state changes
function mountBackup(after, changed) {
  if (!after) return null;
  const box = document.createElement("div"); box.className = "backupbox"; after.insertAdjacentElement("afterend", box);
  const say = html => { box.querySelector(".bk-say").innerHTML = html; };
  const draw = () => {
    box.innerHTML = backupPanelHTML(); if (changed) changed(backupStale());
    box.querySelector("#backupall").onclick = () => saveFile(`ccna-backup-${fileDate()}.json`, backupAll(), () => { try { localStorage.setItem(BACKUP_AT, String(Date.now())); } catch (e) { } draw(); });
    box.querySelector("#restoreall").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      f.text().then(t => { const b = readBackup(t, BACKUP_FMT); say(restorePreview(b));
        box.querySelector("#bk-no").onclick = () => { say(""); box.querySelector("#restoreall").focus(); };
        box.querySelector("#bk-yes").onclick = () => { for (const [k, v] of b.put) putRaw(k, v); try { sessionStorage.setItem("ccna-restore-done", "1"); } catch (e) { } location.reload(); };
        box.querySelector("#bk-yes").scrollIntoView({ block: "nearest" });
      }).catch(err => say(`<p class="bk-warn">${esc(err.message)}</p>`)); };
  };
  draw();
  try { if (sessionStorage.getItem("ccna-restore-done")) { sessionStorage.removeItem("ccna-restore-done"); say('<p class="bk-ok">Backup restored.</p>'); box.scrollIntoView({ block: "center" }); } } catch (e) { }
  return box;
}
// A new version: the service worker downloads it in the background, but the page on the screen stays the old one until it is
// loaded again, so the owner kept meeting yesterday's app. Nothing touched yet: load it at once. In the middle of something
// (a card, a drill, an exam): a button, so nothing is lost. Coming back to the app also looks for a new version.
function watchUpdates() {
  const sw = navigator.serviceWorker, by = () => sw.controller ? sw.controller.scriptURL : ""; let was = by(), used = false, told = false;
  // the scripts and styles a page asks for: each carries a stamp of its content, so they differ when the version does
  const parts = d => [...d.querySelectorAll("script,link[rel=stylesheet]")].map(x => x.getAttribute("src") || x.getAttribute("href") || x.textContent);
  for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { used = true; }, { capture: true, once: true });
  sw.addEventListener("controllerchange", async () => {
    // not an update: the first visit, or Anki's own worker taking over from the home page's
    const same = was === by(); was = by(); if (!same || told) return;
    try {   // this page is the new one already when it has every script and style of the new one
      if (document.readyState === "loading") await new Promise(r => document.addEventListener("DOMContentLoaded", r));
      const here = new Set(parts(document)); if (parts(new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), "text/html")).every(x => here.has(x))) return;
    } catch (e) { return; }
    if (told) return; told = true;
    if (!used) { location.reload(); return; }
    const b = document.createElement("button"); b.id = "newversion"; b.type = "button"; b.textContent = "New version ready. Tap to load it";
    b.style.cssText = "position:fixed;z-index:60;left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom,0px));min-height:46px;max-width:calc(100vw - 32px);padding:10px 18px;border:0;border-radius:23px;font:600 15px system-ui,sans-serif;background:var(--accent);color:var(--surface,var(--card));box-shadow:0 4px 18px rgba(0,0,0,.35);cursor:pointer";
    b.onclick = () => location.reload(); document.body.append(b);
  });
  sw.register("sw.js").then(reg => { document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); }); }).catch(() => {});
}
if ("serviceWorker" in navigator && location.protocol === "https:") watchUpdates();

/* v2.0 exam topic filter: every card and drill is tagged with the Cisco objective it covers, or "off" when the topic is not on v2.0 */
const stripTags = s => String(s || "").replace(/<[^>]+>/g, " ");
const topicOk = (x, t) => x.mine ? true : t === "all" ? true : t === "memo" ? !!x.memo : t === "v2" ? x.obj !== OFF : x.obj === t || x.obj === t.split(".")[0] + "." + t.split(".")[1];
function topicSelectHTML(cur, list) {
  const n = k => list.filter(x => k === "all" ? 1 : k === "memo" ? x.memo : k === "v2" ? x.obj !== OFF : x.obj === k).length;
  return `<label class="foot row">Exam topics <select id="topic">${[["v2", "All v2.0 topics"], ...(typeof MEMO_IDS !== "undefined" ? [["memo", "Must memorize: facts to know by heart"]] : []), ["all", "Everything, including topics not on v2.0"]].map(([k, l]) => `<option value="${k}"${cur === k ? " selected" : ""}>${l} (${n(k)})</option>`).join("")}
  ${Object.entries(OBJ).map(([k, l]) => `<option value="${k}"${cur === k ? " selected" : ""}>${k} ${esc(l)} (${n(k)})</option>`).join("")}<option value="off"${cur === "off" ? " selected" : ""}>Not on v2.0 only (${n("off")})</option></select></label>`;
}
const objTag = x => x.obj === OFF ? `<span class="tag off" title="Cisco dropped this topic from CCNA v2.0">Not on v2.0</span>` : `<span class="tag v2" title="${esc(OBJ[x.obj])}">v2.0 ${x.obj}</span>`;

/* the day's summary from your CCNA 200-301 Study Guide doc, with a link to its tab (the link opens for you, signed in to Claude) */
const guideBox = d => { const n = typeof GUIDE_NOTES !== "undefined" && GUIDE_NOTES[d]; return n && n.line ? `<div class="guidebox"><strong>Study guide · Day ${d}</strong><span>${abbrify(esc(n.line))}</span>${n.exam ? `<span class="foot">Exam: ${abbrify(esc(n.exam))}</span>` : ""}<a class="notes" href="${n.tab}" target="_blank" rel="noopener">Open Day ${d} in your study guide →</a></div>` : ""; };

/* Cram, the same in both apps: every card or drill from day 1 to the course day, of the kinds switched on and in the exam topic filter.
   The day picker is ignored on purpose, and ratings in Cram never change the schedule. */
// Cram: the days ticked in the picker, up to your course day (sel left out: every day up to it)
const cramDayList = (done, sel) => Array.from({ length: Math.max(0, done) }, (_, i) => i + 1).filter(d => !sel || sel[d]);
const cramSelect = (list, done, kinds, topic, sel) => list.filter(x => x.day >= 1 && x.day <= done && (!sel || sel[x.day]) && kinds[x.kind] && topicOk(x, topic));
// "Days 1–22" when every day up to your course day is ticked, else the ticked ones as ranges: "Days 12, 16–18, 20–22"
function cramLabel(done, sel) {
  const ds = cramDayList(done, sel); if (!ds.length) return "no days up to Day " + done;
  const parts = []; for (let i = 0; i < ds.length; i++) { let j = i; while (j + 1 < ds.length && ds[j + 1] === ds[j] + 1) j++; parts.push(i === j ? String(ds[i]) : ds[i] + "–" + ds[j]); i = j; }
  return (ds.length === 1 ? "Day " : "Days ") + parts.join(", ");
}
/* A Cram pass carries over. Cards you get through (Hard, Good or Easy) are kept in st.cram.seen, so pressing Cram
   again, switching modes, changing a filter or reopening the app carries on where you were; Left only starts over
   when you finish the pass or tap Start over. Again keeps the card in the pass. It never touches the schedule. */
const cramState = st => (st.cram = st.cram && typeof st.cram.seen === "object" ? st.cram : { seen: {}, miss: 0, since: Date.now() });
const cramLeft = (pool, st) => { const cs = cramState(st); return pool.filter(x => !cs.seen[x.id]); };
function cramMark(st, id, r) { const cs = cramState(st); if (r === 1) cs.miss++; else cs.seen[id] = 1; }
// Progress by day while Cram is selected: each day's bar fills as you get through its cards in this pass.
// (The normal bars follow the study schedule, which Cram never changes, so they would not move.)
function cramLedgerHTML(pool, st) {
  const cs = cramState(st), days = [...new Set(pool.map(x => x.day))].sort((a, b) => a - b);
  if (!days.length) return `<p class="foot">No cards for these days with the current filters.</p>`;
  const total = pool.length, done = pool.filter(x => cs.seen[x.id]).length;
  return `<p class="foot">Cram pass: ${done} of ${total} done. Each bar fills as you get through that day's cards (Hard, Good or Easy). Cram does not change your study schedule.</p>` +
    days.map(d => { const all = pool.filter(x => x.day === d), n = all.filter(x => cs.seen[x.id]).length;
      return `<div class="lrow"><div class="t">${notesAnchor(d, `Day ${d} · ${esc(DAYS[d][0])}`)}<span>${n}/${all.length} this pass${n === all.length ? " ✓" : ""}</span></div><div class="meter"><i style="width:${n / all.length * 100}%;background:var(--good)"></i></div></div>`; }).join("");
}
const cramReset = st => { st.cram = { seen: {}, miss: 0, since: Date.now() }; };
// the counter: what is left of this pass, how many are done, and misses
const cramCountsHTML = (label, left, pool, st) => `<span>Cram <b>${label}</b></span><span>Left <b>${left}</b></span><span>Done <b>${pool.filter(x => cramState(st).seen[x.id]).length}</b></span><span>Missed <b>${cramState(st).miss}</b></span><button class="btn small" id="cram-restart" title="Start this Cram pass over">Start over</button>`;

/* Study session, Anki style, the same in both apps.
   A card rated Again is "learning" (interval 0) and stays in today's session; reviews are due when their date comes;
   new cards are capped per day, counting the new cards already studied today. */
const isLearning = s => !!s && s.i === 0;
const newLeftToday = (limit, newLog, key) => Math.max(0, limit - ((newLog || {})[key] || 0));
function studySelect(list, stateOf, nowMs, newLeft) {
  const due = [], learning = [], fresh = [];
  for (const x of list) { const s = stateOf(x.id); if (!s) fresh.push(x); else if (isLearning(s)) learning.push(x); else if (s.due <= nowMs) due.push(x); }
  const byDue = (a, b) => stateOf(a.id).due - stateOf(b.id).due;
  return [...due.sort(byDue), ...fresh.slice(0, Math.max(0, newLeft)), ...learning.sort(byDue)];
}
// Learning a new typed drill in three rounds: 1 copy it (shown, no miss counted), 2 type it from its purpose with ? and
// Tab but no Peek, 3 from memory. A drill with a schedule already, or with the rounds off, is in round 3.
const learnRound = (stages, id, scheduled, on) => !on ? 3 : (stages && stages[id]) || (scheduled ? 3 : 1);
// after round 2: no misses moves it to round 3, otherwise it stays in round 2; round 1 always leads to round 2
const roundAfter = (round, miss) => round === 1 ? 2 : round === 2 ? (miss ? 2 : 3) : 3;
// round 2's cue: what the command does, unless that text holds every word of the command (then it would be copying):
// then the drill's own note for the step, if it doesn't give it away either, else a pointer to ?
const givesAway = (line, text) => !!text && line.toLowerCase().split(/\s+/).filter(Boolean).every(w => text.toLowerCase().includes(w));
function purposeCue(line, mode, note) {
  let d = null; try { d = describe(line, mode); } catch (e) { d = null; }
  if (d && d.text && !givesAway(line, d.text)) return d.text.replace(/[.\s]*$/, ".");
  if (note && !givesAway(line, note)) { const n = String(note).replace(/[.\s]*$/, "."); return n.length < 25 ? n + " Start with ? at this prompt to find the command." : n; }
  return "Work it out from the task: at this prompt, start with ? to see the commands you can use.";
}
// The suggested rating for a typed drill. Misses first, as before; a run with no misses is still Hard when you needed
// ? on most lines (at least 2), or took over 25 seconds a line on average (each line's time is capped at a minute,
// so walking away doesn't count). Returns the rating and, for Hard after a clean run, the reason.
const SLOW_LINE_SECS = 25, LINE_CAP_SECS = 60;
function suggestTyped({ miss, lines, fault, asked = 0, secs = 0 }) {
  const n = lines + (fault ? 1 : 0);
  if (miss) return { r: miss === 1 && n > 2 ? 2 : 1, why: "" };
  if (asked >= 2 && asked * 2 >= lines) return { r: 2, why: `you needed ? on ${asked} of ${lines} lines` };
  if (lines && secs / lines > SLOW_LINE_SECS) return { r: 2, why: `about ${Math.round(secs / lines)} seconds a line` };
  return { r: 3, why: "" };
}
const fmtSecs = s => s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, "0")}s`;
// Cards deleted from the deck (Puppet and Chef are not v2.0 topics). Their saved progress is removed, and never counted as due.
const REMOVED_CARDS = new Set(["k63_1vs3rd4", "k63_1x1f5hr"]);
// Keep studying after Done for now: more new cards past today's limit, or the reviews due soonest, studied early.
// Ratings count as usual, so the schedule stays honest.
const moreNew = (list, stateOf, n) => list.filter(x => !stateOf(x.id)).slice(0, n);
const reviewAhead = (list, stateOf, nowMs, n) => list.filter(x => { const s = stateOf(x.id); return s && !isLearning(s) && s.due > nowMs; }).sort((a, b) => stateOf(a.id).due - stateOf(b.id).due).slice(0, n);
const keepStudyingHTML = (nNew, nAhead) => nNew || nAhead ? `<div class="row keep">${nNew ? `<button class="btn" id="morenew">Learn ${nNew} more new</button>` : ""}${nAhead ? `<button class="btn" id="ahead">Review ${nAhead} ahead of schedule</button>` : ""}</div><p class="foot">Keep studying: your ratings count as usual. Reviewing early helps a little less than waiting until a card is due.</p>` : "";
// the counter: what is left in this session, so New + Learning + Due always equals Left
function sessionCounts(items, stateOf) {
  const n = { new: 0, learning: 0, due: 0, left: items.length };
  for (const x of items) { const s = stateOf(x.id); if (!s) n.new++; else if (isLearning(s)) n.learning++; else n.due++; }
  return n;
}
const countsHTML = n => `<span>New <b>${n.new}</b></span><span>Learning <b>${n.learning}</b></span><span>Due <b>${n.due}</b></span><span>Left <b>${n.left}</b></span>`;
// remember how many new cards were started each day (kept for a week)
function logNew(log, key, delta) {
  log = { ...(log || {}) }; log[key] = Math.max(0, (log[key] || 0) + delta);
  // newest first; keyNum, because Safari cannot parse "2026-12-5" with new Date() and would keep the oldest week
  const keep = Object.keys(log).sort((a, b) => keyNum(b) - keyNum(a)).slice(0, 7);
  return Object.fromEntries(keep.map(k => [k, log[k]]));
}

/* Getting around. A Home Screen app has no browser back button, so both apps keep a bar at the top:
   Back, then the notes home page and both apps. Links to the notes open in a new tab, so your study session stays put. */
const NAV = [["notes", "Notes", "../"], ["anki", "Anki", "../anki/"], ["cli", "CLI lab", "../cli-lab/"]];
// where Back goes: the previous page when you came from another page of this site, otherwise the notes home page
function backTarget(referrer, here) {
  try {
    const r = new URL(referrer), h = new URL(here), site = new URL("../", h);
    if (r.origin === h.origin && r.pathname.startsWith(site.pathname) && r.pathname !== h.pathname) return "history";
  } catch (e) {}
  return "../";
}
function navHTML(current) {
  return `<nav class="appnav" aria-label="Site"><button type="button" class="navbtn back" id="nav-back" aria-label="Back to the previous page">‹ Back</button>` +
    NAV.map(([key, label, href]) => `<a class="navbtn${key === current ? " cur" : ""}" href="${href}"${key === current ? ' aria-current="page"' : ""}>${label}</a>`).join("") + `</nav>`;
}
function goBack(doc, loc, hist) {
  const t = backTarget(doc.referrer, loc.href);
  if (t === "history" && hist.length > 1) { hist.back(); return "history"; }
  loc.href = "../";   // a new tab or the Home Screen: nothing to go back to, so open the notes home page
  return "../";
}
function mountNav(current) {
  const el = $("appnav"); if (!el) return;
  el.innerHTML = navHTML(current);
  $("nav-back").onclick = () => goBack(document, location, history);
}
// a link to a day's notes page; it opens in a new tab so you can come straight back to the card
const notesAnchor = (d, text, cls = "notes") => `<a class="${cls}" href="${notesLink(d)}" target="_blank" rel="noopener">${text}</a>`;

/* Acronyms: every acronym in a card is underlined; tap it to see what it stands for (GLOSSARY in glossary.js).
   Text inside commands, CLI output, links, buttons and diagrams is left alone. */
let AC_RE = null;
function acRegex() {
  if (AC_RE) return AC_RE;
  const keys = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"));
  // not part of a longer word, a hyphenated optic name (10GBASE-LR), an address or a version number
  return (AC_RE = new RegExp("(?<![A-Za-z0-9_\\-:.])(" + keys.join("|") + ")(s?)(?![A-Za-z0-9_])", "g"));
}
const AC_SKIP = /^(code|pre|a|svg|abbr|button|script|style|textarea|select|option|summary)$/i;
function abbrify(html) {
  if (typeof GLOSSARY === "undefined" || html == null) return html;
  const re = acRegex(); let depth = 0;
  return String(html).split(/(<[^>]*>)/).map(part => {
    if (part.startsWith("<")) {
      const m = part.match(/^<(\/?)([a-zA-Z][a-zA-Z0-9]*)/);
      if (m && AC_SKIP.test(m[2]) && !/\/>$/.test(part)) depth = Math.max(0, depth + (m[1] ? -1 : 1));
      return part;
    }
    if (depth) return part;
    return part.replace(re, (all, key, s) => `<abbr class="ac" data-ac="${esc(key)}" tabindex="0" role="button" title="${esc(GLOSSARY[key][0])}">${key}${s}</abbr>`);
  }).join("");
}
// An exhibit (a card's, a CLI lab drill's or an exam question's output) in two layouts, as the device examples are: as
// printed (the pre), and on a phone held upright, lines that wrap and each table row as named values (iostables.js
// lists every table, with its columns set by hand). A drawing, or a table the list does not know, keeps the printed
// layout only: it is never guessed at. The switch shows the printed layout on a phone too.
// device output: a line whose columns are lined up with spaces stays whole (.tl); any other, such as a long log line, wraps (pre.wl)
const wrapLines = (t, draw = esc) => String(t).split("\n").map((l, i) => /\S {2,}\S|-{4,}|^ {12,}\S/.test(l) ? `<span class="tl">${draw(l, i)}</span>` : draw(l, i)).join("\n");
// one line of output with its marked parts in <mark>: marks is [{ i: line, a, b: from and to }]
const markLine = marks => (l, i) => { let out = "", p = 0; for (const m of (marks || []).filter(m => m.i === i)) { out += esc(l.slice(p, m.a).padEnd(m.a - p)) + `<mark>${/\S/.test(l.slice(m.a, m.b)) ? esc(l.slice(m.a, m.b)) : "&nbsp;".repeat(m.b - m.a)}</mark>`; p = m.b; } return out + esc(l.slice(p)); };
function exhibitHTML(text, cls, marks) {
  const t = String(text == null ? "" : text), pre = c => `<pre class="${c}${/[\u2500-\u257f]/.test(t) ? "" : " wl"}">${/[\u2500-\u257f]/.test(t) ? esc(t) : wrapLines(t, markLine(marks))}</pre>`;
  if (typeof IOSTABLES === "undefined" || /[\u2500-\u257f]/.test(t)) return pre(cls);
  const r = IOSTABLES.split(t.split("\n")); if (r.problems.length) return pre(cls);
  const phone = r.blocks.map(b => b.table ? `<div class="dt">${b.rows.map((row, r) => `<div class="dr">${row.map((c, k) => { const hit = (marks || []).some(m => m.i === b.n[r] && m.a < (b.at[k + 1] ?? 1e9) && m.b > b.at[k]); return c || hit ? `<span class="dc${hit ? " hit" : ""}"><i>${esc(b.table[k])}</i> ${c ? esc(c) : "(empty)"}</span>` : ""; }).join("")}</div>`).join("")}</div>`
    : `<div class="dl">${markLine(marks)(b.line, b.n) || "&nbsp;"}</div>`).join("");
  return `<div class="xh"><label class="x-sw"><input type="checkbox"> As printed on the device</label><div class="x-p">${phone}</div>${pre(cls + " x-t")}</div>`;
}
// the box that opens when you tap an acronym
function acCardHTML(key) {
  const g = GLOSSARY[key]; if (!g) return "";
  const d = g[2];
  return `<div class="acpop-h"><b>${esc(key)}</b> <span>${esc(g[0])}</span></div><p>${esc(g[1])}</p><div class="acpop-f"><span>Taught on Day ${d} · ${esc(DAYS[d][0])}</span>${notesAnchor(d, `Day ${d} notes →`)}</div>`;
}
function openAcronym(el) {
  let pop = $("acpop");
  if (!pop) { pop = document.createElement("div"); pop.id = "acpop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-live", "polite"); document.body.appendChild(pop); }
  // an acronym, or a prompt such as R1(config-if)# (modes.js)
  pop.innerHTML = (el.classList.contains("mode") && typeof PROMPTS !== "undefined" ? PROMPTS.card(el) : acCardHTML(el.dataset.ac)) + `<button type="button" class="navbtn acclose" aria-label="Close">Close</button>`;
  pop.hidden = false;
  const r = el.getBoundingClientRect(), w = Math.min(340, window.innerWidth - 24);
  pop.style.width = w + "px";
  pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + window.scrollX)) + "px";
  pop.style.top = (r.bottom + window.scrollY + 8) + "px";
  pop.querySelector(".acclose").onclick = () => closeAcronym();
}
const closeAcronym = () => { const p = $("acpop"); if (p) p.hidden = true; };
function bindAcronyms(root) {
  // prompts (R1#, SW1(config-if)#) are marked wherever they appear, including terminals drawn as you type
  if (typeof PROMPTS !== "undefined" && typeof MutationObserver !== "undefined" && document.body) {
    let queued = false;
    const run = () => { queued = false; PROMPTS.mark(document.body); };
    run();
    new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  // iPhone Safari sends no click for a tap on plain text, so any touch outside the box closes it
  root.addEventListener("pointerdown", e => { if (e.target.closest && !e.target.closest("#acpop, .ac, .mode")) closeAcronym(); }, true);
  root.addEventListener("click", e => { const a = e.target.closest(".ac, .mode"); if (a) { e.preventDefault(); e.stopPropagation(); openAcronym(a); } else if (!e.target.closest("#acpop")) closeAcronym(); }, true);
  root.addEventListener("keydown", e => { const a = e.target.closest && e.target.closest(".ac, .mode"); if (a && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); openAcronym(a); } else if (e.key === "Escape") closeAcronym(); }, true);
}
// the Glossary page: search by acronym, by what it stands for, or by meaning; matching acronyms come first
function glossarySearch(q) {
  const keys = Object.keys(GLOSSARY).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  q = String(q || "").trim().toLowerCase();
  if (!q) return keys;
  const rank = k => k.toLowerCase() === q ? 0 : k.toLowerCase().startsWith(q) ? 1 : GLOSSARY[k][0].toLowerCase().includes(q) ? 2 : GLOSSARY[k][1].toLowerCase().includes(q) ? 3 : 9;
  return keys.filter(k => rank(k) < 9).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
function glossaryHTML(q) {
  const keys = glossarySearch(q);
  return `<div class="panel"><label class="row"><span class="eyebrow">Glossary</span><input id="glq" type="search" placeholder="Search: VM, virtual, broadcast…" value="${esc(q || "")}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
  <p class="foot">${keys.length} of ${Object.keys(GLOSSARY).length} terms. Tap any underlined acronym on a card to see it here too.</p>
  <div class="glist">${keys.map(k => { const g = GLOSSARY[k]; return `<div class="gl" id="gl-${esc(k)}"><div><b>${esc(k)}</b> <span>${esc(g[0])}</span></div><p>${esc(g[1])}</p><div class="foot">Day ${g[2]} · ${esc(DAYS[g[2]][0])} · ${notesAnchor(g[2], "notes →")}</div></div>`; }).join("") || `<p>No match.</p>`}</div></div>`;
}
