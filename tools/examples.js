// Device examples: short sessions on a router, switch or PC that show what a card's idea looks like at the prompt, ending
// with the show command that verifies it. Written once in tools/examples-src.js and shown in three places: under the
// Anki cards they belong to, on their day's notes page, and in the CLI lab's tools.
//
// Every example is checked before it is written out:
//   - each command is valid in the mode its prompt shows (the CLI lab's IOS parser, which rejects unknown commands and
//     commands typed in the wrong mode, such as show without do in a configuration mode)
//   - each prompt follows from the command before it (interface → (config-if)#, router ospf → (config-router)#, exit,
//     end and so on)
//   - an example that changes the configuration verifies it with a show command
//   - the output comes from the CLI lab's simulator, never typed by hand, and contains no IOS error
// Run: node tools/examples.js   (writes anki/examples.js and cli-lab/examples.js, which must be identical)
const IOSTABLES = require("./iostables.js");
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { load, CLI } = require("../tests/lib/load");
const { EXAMPLES } = require("./examples-src.js");

const modeOf = p => /^[A-Z]:\\>$/.test(p) ? "windows" : /\$\s*$/.test(p) ? "linux" : (p.match(/\(([a-z0-9-]+)\)#$/) || [, p.endsWith("#") ? "exec" : "user"])[1];
const hostOf = p => (p.match(/^([A-Za-z][\w-]*)/) || [, ""])[1];
const kw = (w, full, min = 2) => !!w && w.length >= min && full.startsWith(w.toLowerCase());
// the mode a command leads to: IOS's own rules for the modes the course uses
function next(mode, cmd) {
  const t = cmd.trim().split(/\s+/), a = (t[0] || "").toLowerCase(), b = (t[1] || "").toLowerCase();
  if (mode === "user") return kw(a, "enable") ? "exec" : mode;
  if (mode === "exec") return kw(a, "configure", 4) ? "config" : kw(a, "disable") ? "user" : mode;
  if (mode === "windows" || mode === "linux") return mode;
  if (a === "end") return "exec";
  if (a === "do") return mode;
  if (kw(a, "exit")) return mode === "config" ? "exec" : mode === "config-pmap-c" ? "config-pmap" : "config";
  // these open a sub mode from global configuration, or move between sub modes of the same level
  if (kw(a, "interface", 3)) return /^range$/i.test(t[1] || "") ? "config-if-range" : /\.\d+$/.test(t.slice(1).join("")) ? "config-subif" : "config-if";
  if (kw(a, "router", 3)) return "config-router";
  if (a === "ipv6" && b === "router") return "config-rtr";
  if (kw(a, "line")) return "config-line";
  if (a === "vlan" && /^\d+$/.test(t[1] || "") && mode !== "config-if") return "config-vlan";
  if (a === "ip" && b === "access-list") return /^s/i.test(t[2] || "") ? "config-std-nacl" : "config-ext-nacl";
  if (a === "ip" && b === "dhcp" && /^pool$/i.test(t[2] || "")) return "dhcp-config";
  if (a === "ipv6" && b === "access-list") return "config-ipv6-acl";
  if (a === "class-map") return "config-cmap";
  if (a === "policy-map") return "config-pmap";
  if (a === "class" && /^config-pmap/.test(mode)) return "config-pmap-c";
  if (a === "tacacs" && b === "server") return "config-server-tacacs";
  if (a === "radius" && b === "server") return "config-radius-server";
  if (a === "arp" && b === "access-list") return "config-arp-nacl";
  if (a === "ipv6" && b === "nd" && /^raguard$/i.test(t[2] || "") && /^policy$/i.test(t[3] || "")) return "config-nd-raguard";
  return mode;
}
// IOS command forms the examples use that the CLI lab's drills (and so its parser) have not taught it yet: each is real
// IOS in the mode it is listed under, reviewed once here rather than allowed example by example
const EXTRA = {
  exec: [/^debug ip ospf hello$/, /^undebug all$/, /^show power inline( (fa|gi)\d\/\d+)?$/i, /^show running-config interface \S+$/, /^show ip dhcp snooping$/, /^show ip arp inspection (interfaces|statistics)$/, /^show storm-control( \S+)?$/, /^show ipv6 nd raguard policy \S+$/, /^show monitor session \d+$/, /^show access-lists( \S+)?$/, /^show ip route (ospf|static|connected|eigrp)$/, /^show (running|startup)-config \| (include|section|begin) \S+( \S+)?$/,
    /^disable$/, /^show interfaces (fa|gi)\d\/\d+ status$/i],
  config: [/^access-list 1\d\d (permit|deny) ip (host )?[\d.]+( [\d.]+)? any$/i, /^monitor session \d+ (source|destination) interface (g|gi|fa)\d\/\d+( both| rx| tx)?$/i, /^enable password \S+$/, /^no vlan \d+$/, /^ip route \S+ \S+ (g|gi|gigabitethernet|fa|fastethernet|s|se|serial)\d+\/\d+(\/\d+)?( \d+\.\d+\.\d+\.\d+)?( \d{1,3})?$/i, /^ipv6 route \S+\/\d+ (g|gi|gigabitethernet)\d\/\d( fe80::\S+)?( \d{1,3})?$/i],
  "config-radius-server": [/^key \S+$/],
  "config-if": [/^mac-address [0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i, /^(no )?ip mtu( \d+)?$/, /^power inline (auto|never|static)$/, /^switchport port-security mac-address [0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i, /^storm-control (broadcast|multicast|unicast) level \d+(\.\d+)?( \d+(\.\d+)?)?$/, /^switchport trunk allowed vlan (add |remove |except )?[\d,-]+$/, /^interface (vlan \d+|(g|gi|fa)\d\/\d+|port-channel \d+)$/i, /^switchport mode dynamic (auto|desirable)$/,
    /^no spanning-tree (bpduguard enable|guard (root|loop)|portfast)$/],
  "config-ext-nacl": [/^(\d+ )?(permit|deny) (ip|tcp|udp|icmp) .+$/],
  "config-std-nacl": [/^(\d+ )?(permit|deny) (host \S+|any|\S+ \S+)$/]
};
const CHANGES = m => /^config/.test(m) || m === "dhcp-config";
// an IOS error, or the simulator saying it has no output for a command (an example must never show that)
const ERR = /^%\s*(Invalid input|Incomplete command|Ambiguous command|Unknown command|Unrecognized)|this lab does not model/m;
const KIND = { R: "router", S: "switch", A: "switch", D: "switch", C: "switch", M: "switch", P: "pc", W: "wireless LAN controller" };

function build() {
  const cli = load("cli-lab", [...CLI, "devsim.js"]);
  const problems = [], out = {}, byCard = {}, byDay = {};
  const keys = new Set();
  for (const ex of EXAMPLES) {
    const where = ex.key;
    if (!/^[a-z0-9-]+$/.test(ex.key) || keys.has(ex.key)) { problems.push(`${where}: key must be unique, lower case, with dashes`); continue; }
    keys.add(ex.key);
    if (!ex.title || !ex.day || !ex.steps || !ex.steps.length) { problems.push(`${where}: needs a title, a day and steps`); continue; }
    // the prompts follow from the commands, and every command is valid where it is typed
    let changed = false, shown = false;
    ex.steps.forEach(([p, cmd], k) => {
      const m = modeOf(p);
      if (CHANGES(m) && !/^(do |end$|exit$)/.test(cmd)) changed = true;
      if (/^(do )?show /.test(cmd) || /^(C:\\>|.*\$\s*)$/.test(p) && /^(ipconfig|ping|tracert|nslookup|arp|ip |ifconfig)/.test(cmd)) shown = true;
      if (m !== "windows" && m !== "linux") {
        const r = JSON.parse(cli.run(`(() => { const db = globalThis.__iosdb || (globalThis.__iosdb = buildIosDb(ITEMS)); return JSON.stringify(parseLine(db, ${JSON.stringify(m)}, ${JSON.stringify(cmd)}) || { st: "invalid" }); })()`));
        // end and exit leave any configuration mode
        const leaves = /^config|^dhcp-config$/.test(m) && /^(end|exit)$/.test(cmd);
        const piped = cmd.match(/^((?:do )?show .+?) \| (include|exclude|section|begin) \S/), base = piped ? piped[1] : cmd;
        const rb = piped ? JSON.parse(cli.run(`(() => JSON.stringify(parseLine(globalThis.__iosdb, ${JSON.stringify(m)}, ${JSON.stringify(base)})))()`)) : r;
        if (rb.st !== "ok" && !leaves && !(ex.allow || []).includes(base) && !(EXTRA[m] || []).some(re => re.test(base)) && !(EXTRA[m] || []).some(re => re.test(cmd))
          // do runs an EXEC command from a configuration mode: what follows do is checked as EXEC
          && !(/^do /.test(base) && EXTRA.exec.some(re => re.test(base.slice(3))))) problems.push(`${where}: "${p}${cmd}" is not valid in ${m} (${r.st}${r.tok ? ' at "' + r.tok + '"' : ""})`);
      }
      const nxt = ex.steps[k + 1];
      if (nxt && hostOf(nxt[0]) === hostOf(p)) {
        const want = next(m, cmd), got = modeOf(nxt[0]);
        if (want !== got) problems.push(`${where}: after "${p}${cmd}" the prompt should be in ${want}, not ${got} ("${nxt[0]}")`);
      }
    });
    if (changed && !shown) problems.push(`${where}: changes the configuration but never verifies it with a show command`);
    // the output, from the simulator: one world for the whole example, so a change on R1 shows up on R2
    // the session starts from the simulator's running example network: only hidden setup steps (ex.setup) prepare it,
    // unless the example builds its configuration from scratch the way a CLI lab drill does (ex.fresh)
    const setup = ex.setup || [], all = [...setup, ...ex.steps];
    const tx = JSON.parse(cli.run(`(() => { const setup = ${JSON.stringify(setup)}, s = ${JSON.stringify(ex.steps)}, all = [...setup, ...s], fresh = ${!!ex.fresh};
      const d = DEV.create(all[0][0], all.map((x, k) => fresh || k < setup.length ? x[1] : ""), all.map(x => x[0]));
      const modeOf = ${modeOf.toString()};
      for (const [p, l] of setup) DEV.run(d, modeOf(p), l, p, { quiet: true });   // hidden setup builds the scene; its console lines are not shown
      return JSON.stringify(s.map(([p, l]) => [p + l, ...DEV.run(d, modeOf(p), l, p).map(x => typeof x === "string" ? x : x.t || "")])); })()`));
    tx.forEach((lines, k) => { const bad = lines.slice(1).find(x => ERR.test(x)); if (bad && !(ex.expectError || []).includes(k)) problems.push(`${where}: "${lines[0]}" printed an IOS error: ${bad}`); });
    // a show that prints nothing verifies nothing, and usually means a filter or a command the simulator got wrong
    tx.forEach((lines, k) => { if (/#\s*(do )?show /.test(lines[0]) && !lines.slice(1).some(x => x.trim()) && !(ex.expectEmpty || []).includes(k)) problems.push(`${where}: "${lines[0]}" printed nothing`); });
    const host = hostOf(ex.steps[0][0]);
    const lines = tx.flat(), ph = IOSTABLES.split(lines);
    ph.problems.forEach(x => problems.push(`${where}: ${x}`));
    // p: the phone layout, a plain line as a string, a table as { h: headings, r: rows of values }
    const at = ex.steps[0][0], pc = /^[A-Z]:\\/.test(at) ? ["PC1", "Windows"] : /\$\s*$/.test(at) ? ["PC2", "Linux"] : null;   // a PC's prompt names a drive or a user, not the device
    out[ex.key] = { title: ex.title, day: ex.day, dev: pc ? pc[0] : host, kind: pc ? pc[1] : KIND[host[0]] || "device", note: ex.note || "", lines,
      p: ph.blocks.map(b => b.table ? { h: b.table, r: b.rows } : b.line) };
    for (const id of ex.cards || []) (byCard[id] = byCard[id] || []).push(ex.key);
    (byDay[ex.day] = byDay[ex.day] || []).push(ex.key);
  }
  return { out, byCard, byDay, problems };
}
function text() {
  const { out, byCard, byDay, problems } = build();
  if (problems.length) throw new Error("device examples:\n  " + problems.join("\n  "));
  return "// Device examples, generated by tools/examples.js from tools/examples-src.js. Do not edit: change the source and\n" +
    "// run node tools/examples.js. Each is a session on a router, switch or PC, its output from the CLI lab's simulator.\n" +
    "const DEVICE_EXAMPLES = " + JSON.stringify(out) + ";\n" +
    "const EXAMPLES_BY_CARD = " + JSON.stringify(byCard) + ";\n" +
    "const EXAMPLES_BY_DAY = " + JSON.stringify(byDay) + ";\n" +
    "// one example as HTML: a disclosure that opens to the session (prompts are tappable, see modes.js)\n" +
    "// Two layouts: the session as the device prints it (pre.devex-t), and on a narrow screen (a phone held upright) a\n" +
    "// phone layout (div.devex-p): lines wrap, and each table row is a block of named values. The switch at the top shows\n" +
    "// the device layout on a phone too (CSS in anki/style.css and the notes pages picks the layout).\n" +
    "function exampleHTML(key, open) {\n" +
    "  const e = DEVICE_EXAMPLES[key]; if (!e) return \"\";\n" +
    "  const h = s => String(s).replace(/[&<>\"]/g, c => ({ \"&\": \"&amp;\", \"<\": \"&lt;\", \">\": \"&gt;\", '\"': \"&quot;\" }[c]));\n" +
    "  const phone = (e.p || []).map(b => typeof b === \"string\" ? `<div class=\"dl\">${h(b) || \"&nbsp;\"}</div>` :\n" +
    "    `<div class=\"dt\">${b.r.map(r => `<div class=\"dr\">${r.map((c, k) => c ? `<span class=\"dc\"><i>${h(b.h[k])}</i> ${h(c)}</span>` : \"\").join(\"\")}</div>`).join(\"\")}</div>`).join(\"\");\n" +
    "  return `<details class=\"devex\"${open ? \" open\" : \"\"}><summary>See it on ${h(e.dev)} <span class=\"devex-k\">(${h(e.kind)})</span>: ${h(e.title)}</summary>` +\n" +
    "    `<label class=\"devex-sw\"><input type=\"checkbox\"> As printed on the device</label><div class=\"devex-p\">${phone}</div>` +\n" +
    "    `<pre class=\"devex-t wl\">${e.lines.map(l => /\\S {2,}\\S|-{4,}|^ {12,}\\S/.test(l) ? `<span class=\"tl\">${h(l)}</span>` : h(l)).join(\"\\n\")}</pre>${e.note ? `<p class=\"devex-n\">${h(e.note)}</p>` : \"\"}</details>`;\n" +
    "}\n" +
    "if (typeof module !== \"undefined\") module.exports = { DEVICE_EXAMPLES, EXAMPLES_BY_CARD, EXAMPLES_BY_DAY, exampleHTML };\n";
}
module.exports = { build, text, next, modeOf };
// the copies of the table list the pages load (exhibits are split in the browser)
const tablesCopy = () => "// A copy of tools/iostables.js, written by tools/examples.js. Do not edit: change tools/iostables.js.\n" + require("fs").readFileSync(require("path").join(__dirname, "iostables.js"), "utf8");
module.exports.tablesCopy = tablesCopy;
if (require.main === module) {
  const t = text();
  for (const f of ["anki/examples.js", "cli-lab/examples.js"]) fs.writeFileSync(path.join(ROOT, f), t);
  for (const f of ["anki/iostables.js", "cli-lab/iostables.js"]) fs.writeFileSync(path.join(ROOT, f), tablesCopy());
  console.log("device examples:", Object.keys(build().out).length);
}
