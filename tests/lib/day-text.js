// Everything one day tells the learner, sentence by sentence, whichever file it lives in: the notes, the lab, the knowledge check (the right
// answer and its reason, never the wrong choices), the exam focus, the device examples, the Anki cards and the CLI lab drills.
// Read one day's claims on a subject side by side:  node tests/lib/day-text.js 34 "access-list"
const fs = require("fs"), path = require("path");
const { load, ROOT } = require("./load");
const plain = s => String(s).replace(/<br\s*\/?>|<\/(?:p|li|div|tr|pre)>/g, ". ").replace(/<sup>/g, "^").replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/(?:\s*\.\s*)+\.\s/g, ". ").replace(/\s+/g, " ").trim();
const split = s => plain(s).split(/(?<=[.!?:;])\s+(?=[A-Z0-9"])/).filter(Boolean);
const pageOf = (day, root = ROOT) => fs.readFileSync(path.join(root, fs.readdirSync(root).find(f => f.startsWith(`day-${String(day).padStart(2, "0")}-`))), "utf8");
function dayText() {
  const out = [], add = (day, src, t) => { for (const s of split(t)) out.push({ day, src, t: s }); };
  for (let day = 1; day <= 68; day++) {
    const html = pageOf(day).replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, " ").replace(/<section class="devexs[\s\S]*?<\/section>/g, " ");
    const lab = html.indexOf('id="lab"');
    for (const m of html.matchAll(/<div class="q" data-a="([\d,]+)"[\s\S]*?<p class="qt">([\s\S]*?)<\/p>\s*<div class="opts">([\s\S]*?)<\/div>([\s\S]*?)<div class="why" hidden><p class="verdict"><\/p>([\s\S]*?)<\/div>/g)) {
      const opts = [...m[3].matchAll(/<span class="key">\w<\/span><span>([\s\S]*?)<\/span><\/button>/g)].map(x => x[1]);
      add(day, "question", `${m[2].replace(/<span class="qn">.*?<\/span>/, "")} ${m[1].split(",").map(i => opts[+i]).join(". ")}`); add(day, "question", m[5]);
    }
    for (const m of html.replace(/<div class="q" data-a=[\s\S]*?<div class="why"[\s\S]*?<\/div>/g, " ").matchAll(/<(p|li|td|dd|div class="tq")\b[^>]*>([\s\S]*?)<\/(?:p|li|td|dd|div)>/g)) add(day, lab > 0 && m.index > lab ? "lab" : "notes", m[2]);
    for (const m of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) add(day, "notes", m[1].replace(/<\/t[dh]>/g, " | </td>"));
  }
  const ex = require("../../anki/examples.js");
  for (const [day, keys] of Object.entries(ex.EXAMPLES_BY_DAY)) for (const k of keys) if (ex.DEVICE_EXAMPLES[k].note) add(+day, `example ${k}`, ex.DEVICE_EXAMPLES[k].note);
  for (const c of load("anki", ["glossary.js", "cards.js"]).get("BUILT_IN")) { add(c.day, "card", `${c.q} ${c.a}`); if (c.x) add(c.day, "card", c.x); }
  for (const i of load("cli-lab", ["core.js", "match.js", "drills.js", "which.js"]).get("ITEMS")) add(i.day, "drill", [i.q, i.task, i.g, i.why].filter(Boolean).join(". "));
  return out;
}
// every command the page's code blocks and checks teach: [prompt, command], one device per block. A block with no prompts (a lab answer) starts in
// global configuration mode, and the mode follows what is typed.
const NEXT = [[/^interface range/, "config-if-range"], [/^interface \S+\.\d+$/, "config-subif"], [/^interface /, "config-if"], [/^line /, "config-line"], [/^router /, "config-router"], [/^ipv6 router /, "config-rtr"], [/^ip access-list standard /, "config-std-nacl"], [/^ip access-list extended /, "config-ext-nacl"], [/^vlan \d/, "config-vlan"], [/^ip dhcp pool /, "dhcp-config"], [/^class-map /, "config-cmap"], [/^policy-map /, "config-pmap"], [/^(tacacs|radius) server /, "config-server"], [/^end$|^exit$/, "config"]];
function commands(html) {
  const out = [], clean = s => s.replace(/\s{2,}[!←(].*$/, "").replace(/\s+!.*$/, "").trim();
  const text = s => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  for (const m of html.matchAll(/<pre(?! class="devex-t)[^>]*>([\s\S]*?)<\/pre>|<code class="vcmd">(.*?)<\/code>/g)) {
    const lines = text(m[1] || m[2]).split("\n"), by = {};
    for (const l of lines) { const p = l.match(/^([A-Za-z][\w-]*)((?:\([a-z0-9-]+\))?[#>])\s*(.+)$/); if (p && clean(p[3])) (by[p[1]] = by[p[1]] || []).push([p[1] + p[2], clean(p[3])]); }
    out.push(...Object.values(by));
  }
  return out;
}
module.exports = { dayText, commands, pageOf, plain, NEXT };
if (require.main === module) { const [, , day, re] = process.argv; for (const x of dayText()) if (x.day === +day && new RegExp(re || ".", "i").test(x.t)) console.log(`[${x.src}] ${x.t}`); }
