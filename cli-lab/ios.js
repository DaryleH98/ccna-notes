/* Terminal help like a real Cisco device: ? lists what can come next, Tab finishes a word, and a command typed in the wrong
   mode explains where it belongs. The command tree is built from every drill and lab in this app, so ? only ever offers
   commands that the CCNA lab teaches. Needs match.js (norm, alts, matchOne) and help.js (IOS_HELP, IF_HELP). */

// Which mode a prompt is in: R1> user, R1# privileged, R1(config-if)# interface, and so on. PC and Linux shells are not IOS.
function modeOf(prompt) {
  const p = String(prompt).trim();
  if (/\$$/.test(p)) return "linux";
  if (/^[A-Za-z]:\\/.test(p)) return "windows";
  const m = p.match(/\(([a-z0-9-]+)\)#$/i);
  if (m) return m[1].toLowerCase();
  if (p.endsWith("#")) return "exec";
  if (p.endsWith(">")) return "user";
  return "other";
}
const isIos = mode => !["linux", "windows", "other"].includes(mode);
const MODE_NAME = {
  user: "user EXEC (>)", exec: "privileged EXEC (#)", config: "global configuration (config)#", "config-if": "interface configuration (config-if)#",
  "config-if-range": "interface range (config-if-range)#", "config-subif": "subinterface (config-subif)#", "config-line": "line configuration (config-line)#",
  "config-router": "router configuration (config-router)#", "config-rtr": "IPv6 router configuration (config-rtr)#", "config-vlan": "VLAN configuration (config-vlan)#",
  "dhcp-config": "DHCP pool (dhcp-config)#", "config-std-nacl": "standard named ACL (config-std-nacl)#", "config-ext-nacl": "extended named ACL (config-ext-nacl)#",
  "config-server-tacacs": "TACACS+ server (config-server-tacacs)#", "config-radius-server": "RADIUS server (config-radius-server)#", "config-pmap": "policy map (config-pmap)#",
  "config-pmap-c": "policy map class (config-pmap-c)#", "config-cmap": "class map (config-cmap)#", "config-nd-raguard": "RA guard policy (config-nd-raguard)#", "config-arp-nacl": "ARP ACL (config-arp-nacl)#"
};
const modeName = m => MODE_NAME[m] || m;
// interface, interface range and subinterface modes take the same interface commands
const IF_FAMILY = ["config-if", "config-if-range", "config-subif"];
const sameFamily = (a, b) => a === b || (IF_FAMILY.includes(a) && IF_FAMILY.includes(b));

/* tokens: keywords stay as typed, values become placeholders such as A.B.C.D, <1-4094> or WORD */
const IF_TYPES = ["gigabitethernet", "fastethernet", "ethernet", "serial", "tengigabitethernet", "port-channel", "loopback", "tunnel", "vlan"];
const IF_LABEL = { gigabitethernet: "GigabitEthernet", fastethernet: "FastEthernet", ethernet: "Ethernet", serial: "Serial", tengigabitethernet: "TenGigabitEthernet", "port-channel": "Port-channel", loopback: "Loopback", tunnel: "Tunnel", vlan: "Vlan" };
// keywords whose next word is a name, password or text you choose
const WORD_AFTER = new Set(["hostname", "password", "secret", "username", "name", "domain-name", "community", "location", "contact", "key-string", "description", "pool", "class-map", "policy-map", "class", "domain", "server-name", "md5", "standard", "extended"]);
const LINE_AFTER = new Set(["description", "motd"]);
const RANGE_AFTER = { vlan: "<1-4094>", "access-list": "<1-199>", ospf: "<1-65535>", area: "<0-4294967295>", "channel-group": "<1-48>", eigrp: "<1-65535>", standby: "<0-4095>", vrrp: "<1-255>", priority: "<0-255>", cost: "<1-65535>", "access-class": "<1-199>", "access-group": "<1-199>", list: "<1-199>", "reference-bandwidth": "<1-4294967>", maximum: "<1-8192>", lease: "<0-365>", vty: "<0-15>", console: "<0>", con: "<0>" };
const PH = {
  ipv4: { label: "A.B.C.D", desc: "IPv4 address or mask", ok: t => /^\d{1,3}(\.\d{1,3}){3}$/.test(t) },
  prefix: { label: "A.B.C.D/nn", desc: "IPv4 prefix", ok: t => /^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(t) },
  ipv6: { label: "X:X:X:X::X", desc: "IPv6 address or prefix", ok: t => /^[0-9a-f:]*:[0-9a-f:]*(\/\d{1,3})?$/i.test(t) && /:/.test(t) },
  mac: { label: "H.H.H", desc: "MAC address", ok: t => /^[0-9a-f]{1,4}\.[0-9a-f]{1,4}\.[0-9a-f]{1,4}$/i.test(t) },
  num: { label: "<number>", desc: "Number", ok: t => /^\d+$/.test(t) },
  word: { label: "WORD", desc: "A name or password you choose", ok: t => t.length > 0 },
  line: { label: "LINE", desc: "Text, to the end of the line", ok: t => t.length > 0 },
  url: { label: "URL", desc: "File address, such as scp://user@server/file", ok: t => /:\/\/|@/.test(t) }
};
function ifType(tok) {
  const t = tok.toLowerCase(), m = t.match(/^([a-z-]+)(\d.*)?$/);
  if (!m) return null;
  const full = IF_TYPES.find(f => f === m[1]);
  return full && m[2] ? full : null;
}
// one token of a command, already through norm(): the tree key, its label for ? and what it accepts
function classify(tok, prev) {
  const low = tok.toLowerCase(), p = (prev || "").toLowerCase();
  if (p && LINE_AFTER.has(p)) return { key: "<line>", ph: "line" };
  if (PH.url.ok(tok)) return { key: "<url>", ph: "url" };
  if (PH.prefix.ok(tok)) return { key: "<prefix>", ph: "prefix" };
  if (PH.ipv4.ok(tok)) return { key: "<ipv4>", ph: "ipv4" };
  if (PH.mac.ok(tok)) return { key: "<mac>", ph: "mac" };
  if (PH.ipv6.ok(tok)) return { key: "<ipv6>", ph: "ipv6" };
  const it = ifType(tok);
  if (it && p !== "vlan") return { key: "if:" + it, iface: it };
  if (/^\d+$/.test(tok)) return { key: "<num:" + (RANGE_AFTER[p] || "<number>") + ">", ph: "num", label: RANGE_AFTER[p] || "<number>" };
  if (p && WORD_AFTER.has(p) && !(p === "class" && low === "class-default") && !(p === "domain" && low === "name") && !(p === "domain" && low === "lookup")) return { key: "<word>", ph: "word" };
  if (/[A-Z]/.test(tok) || /^["']/.test(tok)) return { key: "<word>", ph: "word" };
  return { key: low, kw: low };
}

/* the tree: one per mode, built from the accepted answers of every drill */
function buildIosDb(items) {
  const db = { modes: {}, enter: {}, firstSeen: {} };
  const add = (mode, cmd, day) => {
    let toks = norm(cmd).split(" ");
    const li = toks.findIndex((t, i) => i > 0 && LINE_AFTER.has(toks[i - 1].toLowerCase()));
    if (li > 0) toks = [...toks.slice(0, li), toks.slice(li).join(" ")];
    let node = db.modes[mode] = db.modes[mode] || { kids: {}, term: false };
    toks.forEach((t, i) => {
      const c = classify(t, toks[i - 1]);
      node = node.kids[c.key] = node.kids[c.key] || { kids: {}, term: false, ...c, path: toks.slice(0, i + 1).map((x, j) => j === i ? (c.kw || x) : x).join(" ") };
      if (i === 0 && c.kw) { const k = mode + " " + c.kw; if (!(k in db.firstSeen) || day < db.firstSeen[k]) db.firstSeen[k] = day; }
    });
    node.term = true;
    // "do show run" from config mode is also proof that "show run" is a privileged EXEC command
    if (/^(config|dhcp)/.test(mode) && toks.length > 1 && toks[0].toLowerCase() === "do") add("exec", toks.slice(1).join(" "), day);
  };
  for (const it of items) {
    const st = it.kind === "type" ? [[it.p, it.ans]] : it.s || [];
    st.forEach((s, i) => {
      const mode = modeOf(s[0]);
      if (!isIos(mode)) return;
      const as = alts(s[1]);
      // skip a shortened copy of another accepted answer (con for console), so ? only lists full keywords
      as.filter(a => !as.some(b => b !== a && b.length > a.length && matchOne(a, b))).forEach(a => add(mode, a, it.day));
      // remember a command that leads into each sub-mode, for "enter the mode first" hints
      const nxt = st[i + 1], to = nxt && modeOf(nxt[0]);
      const parentOk = to === "exec" ? mode === "user" : to === "config" ? mode === "exec" : /^(config|dhcp)/.test(mode);
      if (to && to !== mode && isIos(to) && parentOk && !(to in db.enter) && !/^(end|exit|do)\b/.test(as[0])) db.enter[to] = { from: mode, cmd: as[0] };
    });
  }
  return db;
}

/* walking a typed line through a mode's tree */
const tokens = line => { const n = norm(line); return n ? n.split(" ") : []; };
function candidates(node, tok, prev) {
  const low = tok.toLowerCase(), kids = Object.values(node.kids);
  const kws = kids.filter(k => k.kw);
  const exact = kws.filter(k => k.kw === low);
  if (exact.length) return exact;
  const pre = kws.filter(k => k.kw.startsWith(low));
  const ifs = kids.filter(k => k.iface && (ifType(tok) === k.iface));
  if (ifs.length) return ifs;
  if (pre.length) return pre;
  // values: the most specific shape first, a free word last
  for (const ph of ["url", "prefix", "ipv4", "mac", "ipv6", "num", "line", "word"]) {
    const hit = kids.filter(k => k.ph === ph && PH[ph].ok(tok));
    if (hit.length) return hit.slice(0, 1);
  }
  return [];
}
// IOS lets you run privileged commands from any config mode with "do"
function rootFor(db, mode, toks) {
  if (/^(config|dhcp)/.test(mode) && toks.length && "do".startsWith(toks[0].toLowerCase()) && toks[0].length >= 2 && db.modes.exec) return { node: db.modes.exec, skip: 1 };
  return { node: db.modes[mode], skip: 0 };
}
// result: ok (a whole command), incomplete, ambiguous, or invalid with the character where IOS would put its ^ marker
function parseLine(db, mode, line) {
  const toks = tokens(line);
  if (!toks.length) return { st: "empty" };
  const r = rootFor(db, mode, toks);
  let node = r.node;
  if (!node) return { st: "invalid", at: 0 };
  let col = 0;
  const typed = String(line).replace(/^\s+/, "");
  const starts = []; { let pos = 0; for (const w of typed.split(/\s+/)) { const i = typed.indexOf(w, pos); starts.push(i); pos = i + w.length; } }
  for (let i = r.skip; i < toks.length; i++) {
    const c = candidates(node, toks[i], toks[i - 1]);
    col = starts[Math.min(i, starts.length - 1)] || 0;
    if (!c.length) return { st: "invalid", at: col, tok: toks[i] };
    if (c.length > 1) return { st: "ambiguous", tok: toks[i], at: col, options: c.map(k => k.kw) };
    // an EXEC command's first word shorter than IOS allows (s for show, con for configure) is ambiguous on a router
    if (i === r.skip && c[0].kw && (r.skip || mode === "exec" || mode === "user") && typeof tooShort === "function" && tooShort(toks[i], c[0].kw)) return { st: "ambiguous", tok: toks[i], at: col, options: [c[0].kw] };
    node = c[0];
    if (node.ph === "line") break;   // description text runs to the end of the line
  }
  return node.term ? { st: "ok", node } : { st: "incomplete", node };
}
const labelOf = k => k.iface ? IF_LABEL[k.iface] : k.ph ? (k.label || PH[k.ph].label) : k.kw;
// what IOS prints for an IPv4 value, by the command it is part of (a real router says "Network number" after network)
const PH_IPV4 = [
  [/^network$/, m => m === "dhcp-config" ? "Network number in dotted-decimal notation" : "Network number"],
  [/^network <ipv4>$/, m => m === "dhcp-config" ? "Network mask or prefix length" : "OSPF or EIGRP wild card bits"],
  [/^(ip )?address$/, () => "IP address"], [/^(ip )?address <ipv4>$/, () => "IP subnet mask"],
  [/^ip route$/, () => "Destination prefix"], [/^ip route <ipv4>$/, () => "Destination prefix mask"], [/^ip route <ipv4> <ipv4>$/, () => "Forwarding router's address"],
  [/^ip default-gateway$/, () => "IP address of default gateway"], [/^ip helper-address$/, () => "IP destination address"],
  [/^ip name-server$/, () => "Domain server IP address (maximum of 6)"], [/^ip host <word>$/, () => "Host IP address"],
  [/^(eigrp )?router-id$/, m => m === "config-router" || m === "config-rtr" ? "Router ID in IP address format" : "Router ID in IP address format"],
  [/^ntp server$/, () => "IP address of peer"], [/^logging( host)?$/, () => "IP address of the logging host"],
  [/^default-router$/, () => "Router's IP address"], [/^dns-server$/, () => "Server's IP address"],
  [/^ip dhcp excluded-address$/, () => "Low IP address"], [/^ip dhcp excluded-address <ipv4>$/, () => "High IP address"],
  [/^(standby|vrrp) <num[^>]*>+ ip$/, () => "Virtual IP address"], [/^(ping|traceroute)$/, () => "Destination address or hostname"],
  [/^access-list <num[^>]*>+ (permit|deny)$/, () => "Address to match"], [/^access-list <num[^>]*>+ (permit|deny) <ipv4>$/, () => "Wildcard bits"],
  [/^ip nat inside source static$/, () => "Inside local IP address"], [/^ip nat inside source static <ipv4>$/, () => "Inside global IP address"],
  [/^ip nat pool <word>$/, () => "Start IP address"], [/^ip nat pool <word> <ipv4>$/, () => "End IP address"], [/^ip nat pool <word> <ipv4> <ipv4> netmask$/, () => "Network mask"],
  [/^tunnel destination$/, () => "ip address or host name"], [/^address ipv4$/, () => "IPv4 address of the server"]
];
let HELP_MODE = "";
function descOf(k, parentPath) {
  if (k.iface) return (typeof IF_HELP !== "undefined" && IF_HELP[k.iface]) || "Interface";
  if (k.ph === "ipv4") { const r = PH_IPV4.find(([re]) => re.test(parentPath || "")); if (r) return r[1](HELP_MODE); }
  if (k.ph) return PH[k.ph].desc;
  if (typeof IOS_HELP === "undefined") return "";
  // the full path first (show ip route), then the word before it (ip route); a bare keyword only at the start of a line,
  // so show ip interface never borrows the help for the interface command
  const last = parentPath ? parentPath.split(" ").slice(-1)[0] : "";
  return IOS_HELP[(parentPath ? parentPath + " " : "") + k.kw] || (parentPath.split(" ").length === 1 && IOS_HELP[last + " " + k.kw]) || (!parentPath && IOS_HELP[k.kw])
    || (typeof helpFor === "function" && helpFor(parentPath, k.kw)) || "";   // options further in (help.js KW_PATH, KW_HELP)
}
const sortKids = ks => ks.sort((a, b) => (a.ph ? 1 : 0) - (b.ph ? 1 : 0) || labelOf(a).localeCompare(labelOf(b)));

// What IOS prints for a line ending in ?: "show ?" lists the next words with a description, "sh?" lists the words that start that way
function iosHelp(db, mode, line) {
  if (!isIos(mode)) return { lines: ["? help is an IOS feature. This prompt is a PC or server shell."] };
  HELP_MODE = mode;
  const body = String(line).replace(/\?$/, ""), listNext = body === "" || /\s$/.test(body);
  const toks = tokens(body);
  const done = listNext ? toks : toks.slice(0, -1), part = listNext ? "" : toks[toks.length - 1];
  const r = rootFor(db, mode, done.length ? done : toks);
  let node = r.node, path = "";
  if (!node) return { lines: ["% Unrecognized command"] };
  const startAt = done.length ? r.skip : 0;
  for (let i = startAt; i < done.length; i++) {
    const c = candidates(node, done[i], done[i - 1]);
    const short = c.length === 1 && i === r.skip && c[0].kw && (r.skip || mode === "exec" || mode === "user") && typeof tooShort === "function" && tooShort(done[i], c[0].kw);
    if (c.length !== 1 || short) return { lines: [c.length ? `% Ambiguous command: "${done.slice(0, i + 1).join(" ")}"` : "% Unrecognized command"] };
    path = (path ? path + " " : "") + (c[0].kw || c[0].key);
    node = c[0];
  }
  if (!listNext) {
    const low = part.toLowerCase();
    // after "do", the first word comes from privileged EXEC
    const base = !done.length && r.skip ? db.modes.exec : node;
    const ks = Object.values(base.kids).filter(k => (k.kw && k.kw.startsWith(low)) || (k.iface && k.iface.startsWith(low)));
    if (!done.length && "do".startsWith(low) && /^(config|dhcp)/.test(mode) && low.length && !ks.some(k => k.kw === "do")) ks.push({ kw: "do" });   // once, even if a drill taught it
    return ks.length ? { lines: [sortKids(ks).map(labelOf).join("  ")] } : { lines: ["% Unrecognized command"] };
  }
  const ks = sortKids(Object.values(node.kids));
  const rows = ks.map(k => [labelOf(k), descOf(k, path)]);
  if (!done.length && /^(config|dhcp)/.test(mode) && db.modes.exec) rows.push(["do", IOS_HELP_DO]);
  if (node.term && done.length) rows.push(["<cr>", ""]);
  const w = Math.max(4, ...rows.map(r => r[0].length));
  return { lines: rows.map(([a, b]) => ("  " + a.padEnd(w) + "  " + b).trimEnd()) };
}
const IOS_HELP_DO = "Run a privileged EXEC command (show, ping, copy) from config mode";

// Tab: finish the last word when only one keyword fits; otherwise null (a real device just beeps)
function iosComplete(db, mode, line) {
  if (!isIos(mode) || /\s$/.test(line) || !line.trim()) return null;
  const toks = tokens(line), done = toks.slice(0, -1), part = toks[toks.length - 1], low = part.toLowerCase();
  const r = rootFor(db, mode, toks);
  let node = r.node;
  if (!node) return null;
  if (!done.length && r.skip) return line.replace(/\S+$/, "do ");
  for (let i = done.length ? r.skip : 0; i < done.length; i++) { const c = candidates(node, done[i], done[i - 1]); if (c.length !== 1) return null; node = c[0]; }
  // a first EXEC word too short for IOS (s, con) does not complete: on a router other commands share those letters
  if (done.length === r.skip && (r.skip || mode === "exec" || mode === "user") && typeof IOS_MIN !== "undefined" && Object.keys(IOS_MIN).some(w => tooShort(part, w))) return null;
  const kws = Object.values(node.kids).filter(k => k.kw && k.kw.startsWith(low));
  const ifs = Object.values(node.kids).filter(k => k.iface && k.iface.startsWith(low) && !/\d/.test(part));
  const exact = kws.find(k => k.kw === low);
  const pick = exact && kws.length === 1 ? exact : kws.length + ifs.length === 1 ? (kws[0] || ifs[0]) : null;
  if (!pick) return null;
  const word = pick.kw ? pick.kw : IF_LABEL[pick.iface];
  // keep what was typed before the last word exactly as it was
  return line.replace(/\S+$/, "") + word + (pick.iface ? "" : " ");
}

// Why a line was rejected, in IOS words first and then in plain English
function wrongModeHint(db, mode, line) {
  if (!isIos(mode)) return null;
  const here = parseLine(db, mode, line);
  if (here.st === "ok") return { st: "valid", msg: "That is a real command in this mode, but not the one this step asks for." };
  const elsewhere = Object.keys(db.modes).filter(m => m !== mode && !sameFamily(m, mode) && parseLine(db, m, line).st === "ok");
  const first = tokens(line)[0] || "";
  let ios;
  if (here.st === "ambiguous") ios = [`% Ambiguous command: "${here.tok}"`];
  else if (here.st === "incomplete") ios = ["% Incomplete command."];
  else ios = [" ".repeat(here.at || 0) + "^", "% Invalid input detected at '^' marker."];
  if (!elsewhere.length) return { st: here.st, ios };
  const word = first.toLowerCase();
  let hint;
  if (elsewhere.includes("exec") && /^(config|dhcp)/.test(mode)) hint = `${word} runs in privileged EXEC (#). From config mode, put do in front: do ${norm(line)}`;
  else if (mode === "user" && elsewhere.some(m => m === "exec")) hint = `${word} needs privileged EXEC (#). Type enable first.`;
  else if (mode === "user") hint = `${word} is a ${modeName(elsewhere[0])} command. Type enable, then configure terminal first.`;
  else if (mode === "exec" && elsewhere.includes("config")) hint = `${word} is a global configuration command. At the # prompt, type configure terminal (conf t) first.`;
  // IOS would run it here (a global command typed in a submode leaves the submode), but this step asks for another line first
  else if (/^config-|^dhcp-config$/.test(mode) && elsewhere.includes("config")) hint = `A router would take ${word} here: a global command typed in ${modeName(mode)} runs in global configuration and leaves ${modeName(mode)}. This step asks for another line first.`;
  else {
    const target = elsewhere.find(m => m === "config") || elsewhere.find(m => IF_FAMILY.includes(m)) || elsewhere[0];
    const how = db.enter[target];
    hint = `${word} belongs in ${modeName(target)}, and you are in ${modeName(mode)}.${how ? ` Enter it with a command like: ${how.cmd}` : ""}`;
  }
  return { st: "wrong-mode", ios, hint, modes: elsewhere };
}

/* Command cards as typing drills. A card whose answer is a real command (or a short sequence of them, or a PC command)
   becomes steps at the right prompt: R1#, R1(config)#, SW1(config-if)#, C:\>. Cards that ask what something means
   (Router> means, route code C, a mask) return null and stay flashcards. Needs match.js (sampleOf). */
const MODE_ORDER = ["exec", "config", "config-if", "config-if-range", "config-subif", "config-line", "config-router", "config-rtr", "config-vlan", "dhcp-config", "config-std-nacl", "config-ext-nacl", "user"];
const promptFor = (dev, m) => dev + (m === "user" ? ">" : m === "exec" ? "#" : `(${m})#`);
function typedSteps(it, db) {
  if (it.kind !== "recall") return null;
  const a = String(it.a).replace(/\s*\([^)]*\)\s*$/, "").trim();   // "copy run start (running to startup)": the note is not typed
  const parts = a.split(/,\s+/).map(x => x.trim());   // steps are ", " apart; "vlan 10,20" is one value list
  if (!parts.length || parts.some(x => !x)) return null;
  // a PC command must look like one: ipconfig /all, arp -a, ping IP (not advice such as "ipconfig on the PC")
  if (parts.every(x => /^(ipconfig|arp|ping|tracert|nslookup)(\s+(\/\w+|-\w|IP|[\w.:-]+\.[\w.:-]+))*$/i.test(x))) return parts.map(x => ["C:\\>", x]);
  if (parts.some(x => !/^[a-z]/.test(x))) return null;   // commands start lower case; "VLAN 1" is a fact, not a command
  // which device: the question says router or switch; otherwise switch words mean a switch
  const qa = it.q + " " + a;
  const dev = /\bR1\b|\brouter\b|subinterface|dot1q/i.test(it.q) ? "R1" : /switch|mac address-table|interfaces status|\bvlan\b|switchport|\bsw\b|spanning|portfast|bpdu|trunk|\bvtp\b|\bdtp\b|\bf0\//i.test(qa) ? "SW1" : "R1";
  const steps = []; let prev = null;
  for (const cmd of parts) {
    const sample = sampleOf(cmd);
    let modes = Object.keys(db.modes).filter(m => parseLine(db, m, sample).st === "ok");
    if (!modes.length && /^(erase|reload|write|copy|show|clear|debug|dir|delete)\b/i.test(cmd)) modes = ["exec"];
    if (!modes.length && /^banner motd\b/i.test(cmd)) modes = ["config"];
    // not in the command tree as written (a value list such as vlan 10,20): use the modes where its opening words are known
    if (!modes.length) { const t = sample.split(/\s+/); for (let k = Math.min(3, t.length - 1); k >= 2 && !modes.length; k--) modes = Object.keys(db.modes).filter(m => ["ok", "incomplete"].includes(parseLine(db, m, t.slice(0, k).join(" ")).st)); }
    if (modes.length > 1 && /\b(port|interface)\b/i.test(it.q)) { const ifm = modes.filter(m => IF_FAMILY.includes(m)); if (ifm.length) modes = ifm; }
    if (!modes.length) return null;
    // in a sequence, stay in the mode the last step was in when the command belongs there
    const m = (prev && modes.find(x => x === prev || sameFamily(x, prev))) || MODE_ORDER.find(x => modes.includes(x)) || modes[0];
    steps.push([promptFor(dev, m), cmd]); prev = m;
  }
  return steps;
}
if (typeof module !== "undefined") module.exports = { modeOf, isIos, buildIosDb, parseLine, iosHelp, iosComplete, wrongModeHint, classify, typedSteps };
