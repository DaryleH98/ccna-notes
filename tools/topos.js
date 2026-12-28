// Gives every CLI lab a topology diagram (cli-lab/topologies.js), shown next to the terminal, offline too: the day page's lab
// diagram, or one drawn from the drill itself (tools/labnets.js). Only where the diagram agrees with the CLI lab's drill: many CLI labs follow Jeremy's Packet
// Tracer files, whose addresses differ from the day page's own lab, and a diagram with other addresses would mislead.
// A diagram agrees when every interface the drill configures is labelled on it, and every address the drill types is on
// it or inside a subnet it shows. Keyed by the drill's id. Run by npm run build.
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { load } = require("../tests/lib/load");
const short = s => s.toLowerCase().replace(/^gigabitethernet/, "g").replace(/^fastethernet/, "f").replace(/^gi(?=\d)/, "g").replace(/^fa(?=\d)/, "f").replace(/\.\d+$/, "");
function agrees(svg, lines, hosts) {
  // only the drawing counts: a caption naming an address is no substitute for showing it
  svg = svg.replace(/<figcaption>[\s\S]*?<\/figcaption>/, "");
  // interfaces are labelled on a link, or under a device (a loopback has no cable)
  const ports = new Set([...svg.matchAll(/class="t-(?:port|sub)">([^<]+)</g)].flatMap(m => m[1].split(/[\s,]+/)).filter(x => /^[A-Za-z]+\d/.test(x)).map(short));
  const used = new Set(lines.flatMap(x => { const m = x.match(/^int(?:erface)?\s+(?:range\s+)?([a-z]+[\d/.]+)/i); return m ? [short(m[1])] : []; }));
  // the diagram's addresses: hosts (10.0.12.1) and subnets (10.0.12.0/30)
  const n = ip => ip.split(".").reduce((a, o) => a * 256 + +o, 0);
  const shown = [...svg.matchAll(/(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?/g)].map(m => ({ ip: m[1], p: m[2] ? +m[2] : 32 }));
  const covered = ip => shown.some(x => Math.floor(n(ip) / 2 ** (32 - x.p)) === Math.floor(n(x.ip) / 2 ** (32 - x.p)));
  const typed = [...new Set(lines.flatMap(x => [...x.matchAll(/(\d+\.\d+\.\d+\.\d+)/g)].map(m => m[1])))].filter(x => !/^(0\.|255\.)/.test(x));
  // IPv6: every prefix the drill types (its first 64 bits) is one the diagram shows
  const v6 = a => { const [h, t] = a.toLowerCase().split("/")[0].split("::"), hs = h ? h.split(":") : [], ts = t != null ? (t ? t.split(":") : []) : null;
    const g = ts == null ? hs : [...hs, ...Array(Math.max(0, 8 - hs.length - ts.length)).fill("0"), ...ts]; return g.slice(0, 4).map(x => parseInt(x || "0", 16)).join(":"); };
  const v6re = /\b[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){2,7}(?:\/\d+)?/gi, isV6 = x => /::|(:[0-9a-f]*){3}/i.test(x) && !/^fe80/i.test(x);
  const v6shown = new Set([...svg.matchAll(v6re)].map(m => m[0]).filter(isV6).map(v6)), v6typed = lines.flatMap(x => [...x.matchAll(v6re)].map(m => m[0])).filter(isV6);
  // every device the drill is typed on is named on the diagram
  const names = new Set([...svg.matchAll(/class="t-name">([^<]+)</g)].map(m => m[1].trim()));
  // every interface the drill configures is labelled, and every address it types is on the diagram or inside a subnet it shows
  return [...used].every(u => ports.has(u)) && typed.every(covered) && v6typed.every(x => v6shown.has(v6(x))) && hosts.every(h => names.has(h));
}
// labs whose diagram contradicts the drill in a way the checks above cannot see
const CONFLICT = { 19: "the diagram makes SW2 VTP transparent; the drill makes it a client" };
function text() {
  const out = {}, byDay = {};
  for (const f of fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f)).sort()) {
    const s = fs.readFileSync(path.join(ROOT, f), "utf8"), i = s.indexOf('id="lab"'); if (i < 0) continue;
    const end = s.indexOf("</section>", i), a = s.indexOf('<figure class="topo"', i);
    if (a < 0 || a > end) continue;
    byDay[+f.slice(4, 6)] = s.slice(a, s.indexOf("</figure>", a) + 9).replace(/\s*\n\s*/g, " ");
  }
  const cli = load("cli-lab", ["core.js", "objectives.js", "match.js", "drills.js"]);
  const labs = JSON.parse(cli.run(`JSON.stringify(ITEMS.filter(i => i.kind === "lab").map(i => ({ id: i.id || "l" + i.day + "_" + hash(JSON.stringify(i.f)), day: i.day, lines: i.s.map(s => alts(s[1])[0]),
    hosts: [...new Set(i.s.map(s => (s[0].match(/^([A-Za-z][\\w-]*?)(?:\\(|#|>)/) || [])[1]).filter(h => h && !/^(Router|Switch)$/.test(h)))] })))`));
  // the day page's diagram where it agrees with the drill; otherwise one drawn from the drill's own commands (labnets.js),
  // which must agree too: the build stops rather than put a diagram that contradicts its lab next to the terminal
  const { LABNETS } = require("./labnets.js"), { TOPO } = require("../topo.js"), bad = [];
  for (const l of labs) {
    if (byDay[l.day] && !CONFLICT[l.day] && agrees(byDay[l.day], l.lines, l.hosts)) { out[l.id] = byDay[l.day]; continue; }
    if (!LABNETS[l.id]) { bad.push(`${l.id}: no diagram`); continue; }
    const svg = TOPO.topoSVG(LABNETS[l.id]);
    if (!agrees(svg, l.lines, l.hosts)) bad.push(`${l.id}: the drawn diagram disagrees with the drill`); else out[l.id] = svg;
  }
  if (bad.length) throw new Error("CLI lab topologies:\n" + bad.join("\n"));
  return "// Generated by tools/topos.js from the day pages' lab diagrams. Do not edit by hand: change the day page, then run npm run build.\nconst TOPOS = " + JSON.stringify(out) + ";\nif (typeof module !== \"undefined\") module.exports = { TOPOS };\n";
}
if (require.main === module) { fs.writeFileSync(path.join(ROOT, "cli-lab", "topologies.js"), text()); console.log("topologies written"); }
module.exports = { text };
