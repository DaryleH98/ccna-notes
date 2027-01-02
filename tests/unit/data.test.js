// Data integrity: cards, drills, glossary, topic tags and the day list agree with each other and with the notes.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { load, ANKI, CLI, ROOT } = require("../lib/load");

const anki = load("anki", ANKI), cli = load("cli-lab", CLI);
const DAYS = anki.get("DAYS"), OBJ = anki.get("OBJ"), OFF = anki.get("OFF");

// the same ids the apps compute in app.js (copied from there; kept in step by the e2e tests, which use the real app)
const plain = x => JSON.parse(JSON.stringify(x));   // copies out of the vm sandbox, so assert compares plain arrays
const ankiCards = () => plain(anki.run(`BUILT_IN.filter(c => DAYS[c.day]).map(c => ({ ...c, id: c.id || "k" + c.day + "_" + hash(c.kind + c.q + (c.kind === "jitl" ? c.a : "")) }))`));
const cliItems = () => plain(cli.run(`ITEMS.map(it => ({ ...it, id: it.kind[0] + it.day + "_" + hash(JSON.stringify(it.kind === "lab" ? it.f : it.kind === "output" ? it.x + it.q : it.kind === "recall" ? it.q : it.task)) }))`));

test("the shared files are identical in both apps", () => {
  for (const f of ["core.js", "objectives.js", "notes.js", "glossary.js", "style.css"])
    assert.equal(fs.readFileSync(path.join(ROOT, "anki", f), "utf8"), fs.readFileSync(path.join(ROOT, "cli-lab", f), "utf8"), f);
});

test("the apps' day list matches the 68 notes pages, and every day's domain matches the notes", () => {
  const files = fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f));
  assert.equal(Object.keys(DAYS).length, 68);
  const bad = [];
  for (const [d, [title, dom, slug]] of Object.entries(DAYS)) {
    if (!files.includes(slug + ".html")) { bad.push(`day ${d}: no page ${slug}.html`); continue; }
    const kicker = fs.readFileSync(path.join(ROOT, slug + ".html"), "utf8").match(/<p class="kicker">Day \d+ · ([^<]+)</)[1];
    const notesDom = kicker.startsWith("Background") ? "B" : kicker[0];
    if (notesDom !== dom) bad.push(`day ${d} ${title}: apps say ${dom}, notes page says "${kicker}"`);
  }
  assert.deepEqual(bad, []);
});

test("every Anki card has a real day, a known kind, a question and an answer", () => {
  const bad = [];
  for (const c of ankiCards()) {
    if (!DAYS[c.day]) bad.push(`bad day ${c.day}`);
    if (!["scenario", "concept", "guide", "jitl"].includes(c.kind)) bad.push(`bad kind ${c.kind}`);
    if (!String(c.q).trim() || !String(c.a).trim()) bad.push(`empty q or a on day ${c.day}`);
    if (c.diag && !anki.get("DIAG")[c.diag]) bad.push(`missing diagram ${c.diag}`);
  }
  assert.deepEqual(bad, []);
});

test("every CLI drill is complete for its kind", () => {
  const bad = [], need = { type: ["p", "task", "ans"], output: ["x", "q", "o", "c"], recall: ["q", "a"], build: ["task", "s"], lab: ["f", "s"], fault: ["task", "x", "q", "o", "c", "s"], which: ["id", "obj", "task", "dev", "at", "pre", "a", "ev", "f", "why"] };
  for (const it of cliItems()) {
    if (!DAYS[it.day]) bad.push(`bad day ${it.day}`);
    if (!need[it.kind]) { bad.push(`unknown kind ${it.kind}`); continue; }
    for (const k of need[it.kind]) if (it[k] == null || it[k] === "") bad.push(`${it.kind} day ${it.day}: no ${k}`);
    if ((it.kind === "output" || it.kind === "fault") && !(Number.isInteger(it.c) && it.c >= 0 && it.c < it.o.length)) bad.push(`${it.kind} day ${it.day}: answer index out of range "${it.q}"`);
    if ((it.kind === "output" || it.kind === "fault") && new Set(it.o).size !== it.o.length) bad.push(`${it.kind} day ${it.day}: duplicate options "${it.q}"`);
    if (it.s) for (const st of it.s) if (!Array.isArray(st) || st.length < 2) bad.push(`${it.kind} day ${it.day}: malformed step`);
  }
  assert.deepEqual(bad, []);
});

test("each 'type the command' drill accepts its own answers (every alternative)", () => {
  const accepts = cli.get("accepts"), alts = cli.get("alts"), bad = [];
  for (const it of cliItems().filter(i => i.kind === "type")) for (const a of alts(it.ans)) if (!accepts(a, it.ans)) bad.push(`day ${it.day}: "${a}"`);
  assert.deepEqual(bad, []);
});

test("every exam topic tag is a real v2.0 topic or 'not on v2.0'", () => {
  const objOf = anki.get("objOf"), stripTags = anki.get("stripTags"), bad = [];
  for (const c of ankiCards()) { const o = objOf(c.day, stripTags(c.q) + " " + stripTags(c.a) + " " + (c.out || "")); if (o !== OFF && !OBJ[o]) bad.push(`day ${c.day}: ${o}`); }
  assert.deepEqual(bad, []);
});

test("cards about Ansible (including its modules and idempotency) are tagged, which is a v2.0 topic, not dropped", () => {
  const objOf = anki.get("objOf"), stripTags = anki.get("stripTags");
  const ans = ankiCards().filter(c => /\bAnsible\b|ios_command|ios_config|playbook|idempot/i.test(c.q + " " + c.a));
  assert.ok(ans.length > 0);
  const off = ans.filter(c => objOf(c.day, stripTags(c.q) + " " + stripTags(c.a)) === OFF).map(c => `day ${c.day}: ${stripTags(c.q).slice(0, 70)}`);
  assert.deepEqual(off, [], "these Ansible cards disappear under the default 'All v2.0 topics' filter");
});

test("glossary entries point to real days, and the glossary is the same in both apps", () => {
  const g = anki.get("GLOSSARY"), bad = [];
  for (const [k, v] of Object.entries(g)) if (!Array.isArray(v) || v.length !== 3 || !DAYS[v[2]] || !v[0] || !v[1]) bad.push(k);
  assert.deepEqual(bad, []);
});

test("study guide notes cover real days and link to the guide", () => {
  const n = anki.get("GUIDE_NOTES");
  for (const [d, v] of Object.entries(n)) { assert.ok(DAYS[d], d); assert.match(v.tab, /^https:\/\//); }
});

test("reference sheets name real days, and the mask table is right", () => {
  const sheets = cli.get("REF_SHEETS");
  for (const s of sheets) assert.ok(DAYS[s.day], s.id);
  const masks = sheets.find(s => s.id === "masks");
  for (const [p, m, w, h] of masks.rows) {
    const n = +p.slice(1), mask = n === 0 ? 0 : (0xffffffff << (32 - n)) >>> 0, dot = x => [24, 16, 8, 0].map(b => (x >>> b) & 255).join(".");
    assert.equal(m, dot(mask), p); assert.equal(w, dot(~mask >>> 0), p);
    assert.equal(h.split(" ")[0], n >= 31 ? (n === 31 ? "2" : "1") : String(2 ** (32 - n) - 2), p);
  }
});

/* reasoning hints (anki/hints.js): every card has two, none is a fill in the blank, none gives the answer away */
test("every Anki card has two reasoning hints that point at the concept, never the answer", () => {
  const { HINTS } = require("../../anki/hints.js");
  const cards = plain(anki.run(`BUILT_IN.filter(c => DAYS[c.day]).map(c => ({ id: c.id || "k" + c.day + "_" + hash(c.kind + c.q), q: stripTags(c.q) + " " + (c.out || ""), a: stripTags(c.a) }))`));
  const norm = s => s.toLowerCase().replace(/\s+/g, " ").trim(), bad = [];
  // the answer's own numbers, prefixes and addresses, when the question does not hold them (method constants allowed)
  const keyTokens = (q, a) => (a.match(/(?<![\w\/])\/\d{1,3}\b|\b\d+(?:\.\d+){1,3}\b|\b\d{2,}\b|\b0x[0-9a-f]+\b/gi) || []).filter(t => !q.includes(t) && !/^802(\.|$)/.test(t) && !["255", "256"].includes(t));
  for (const c of cards) {
    const hs = HINTS[c.id];
    if (!Array.isArray(hs) || hs.length !== 2) { bad.push(`${c.id}: needs two hints`); continue; }
    for (const h of hs) {
      if (h.length < 15) bad.push(`${c.id}: too short`);
      if (/_{2,}/.test(h)) bad.push(`${c.id}: a fill in the blank`);
      if (norm(c.a).length > 3 && norm(h).includes(norm(c.a))) bad.push(`${c.id}: holds the whole answer`);
      for (const t of keyTokens(c.q, c.a)) if (h.replace(/128 64 32 16 8 4 2 1/g, "").includes(t)) bad.push(`${c.id}: gives away ${t}`);
    }
  }
  assert.deepEqual(bad, []);
  assert.equal(Object.keys(HINTS).filter(id => !cards.some(c => c.id === id)).length, 0, "no hints for cards that no longer exist");
});

/* every card states what it asks: you should never need someone to explain what a question means */
test("every Anki card asks a clear question or gives an instruction, shows any output it refers to, and stands on its own", () => {
  const cards = plain(anki.run(`BUILT_IN.filter(c => DAYS[c.day]).map(c => ({ id: c.id || "k" + c.day + "_" + hash(c.kind + c.q), q: stripTags(c.q).replace(/\\s+/g, " ").trim(), out: c.out || "" }))`));
  const VERB = "configure|Configure|Write|Create|Copy|Convert|Shorten|Split|Make|Set|Give|Turn|Enable|Back up|Block|Allow|Restrict|Send|Insert|Delete|Clear|Stop|Use|Recite|List|Name|Map|Match|Define|define|Build|Capture|Bundle|Put|Compare|name|Describe|Find|Fix";
  const asks = q => /\?(\s*\([^)]*\))?\s*$/.test(q) || /\?\s/.test(q) || new RegExp(`(^|[.:]\\s+|,\\s+)(${VERB})\\b`).test(q);
  const bad = [];
  for (const c of cards) {
    if (!asks(c.q)) bad.push(`${c.id}: asks nothing: ${c.q.slice(0, 60)}`);
    if (/_{2,}/.test(c.q)) bad.push(`${c.id}: a fill in the blank question`);
    if (/\b(this|these) (output|JSON|log|entry|ACE|message|playbook|task|capture|counters?)\b|\bthe line below\b/i.test(c.q) && !c.out) bad.push(`${c.id}: refers to output it does not show`);
    if (/\b(that same|the same (frame|packet|card)|previous card|the card above)\b/i.test(c.q)) bad.push(`${c.id}: depends on another card`);
  }
  assert.deepEqual(bad, []);
  // a card that was reworded keeps its old id, so its schedule and hints stay attached
  const ids = cards.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length, "card ids are unique");
});

test("reworded cards keep their schedule: the two floating static cards keep their original ids and their new wording", () => {
  const cards = plain(anki.run(`BUILT_IN.map(c => ({ id: c.id, q: stripTags(c.q).replace(/\\s+/g, " ") }))`));
  const byId = Object.fromEntries(cards.filter(c => c.id).map(c => [c.id, c.q]));
  assert.match(byId["k24_jbddgh"] || "", /^R1 runs OSPF and also has ip route 10\.5\.0\.0/);
  assert.match(byId["k24_b0qnnd"] || "", /^R1 runs OSPF and learns 172\.16\.0\.0\/24/);
});

/* CLI lab: a drill states every value you must type, so you never have to guess from a study guide you can't see */
test("every CLI lab drill shows the values its answer needs (or ones you work out from it), and labs state full requirements", () => {
  const items = plain(cli.run(`ITEMS`));
  const shown = it => [it.task, it.g, it.q, it.sym, it.p, it.x, ...(it.s || []).map(s => s[0] + " " + (s[2] || ""))].filter(Boolean).join(" ").toLowerCase();
  const tok = a => [...(a.match(/\b\d+(?:\.\d+){1,3}\b|\b[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){2,7}(?:\/\d+)?|\b\d{2,}\b/gi) || []), ...(a.match(/\b[A-Z][A-Z0-9_-]{2,}\b/g) || [])].filter(t => !/^[a-f]+$/i.test(t) || /\d/.test(t));
  // values the task lets you work out: a port from its protocol, a range from a count, a unit conversion, a subinterface from interface + VLAN
  const derived = { "443": /https/, "15": /16 vty|all 16|vty lines/, "10000": /10 gbps/, "255": /highest/, "40": /default timers/, "1.00": /1%/, "2.00": /2%/, "0.10": /vlan 10/, "0.20": /vlan 20/, "192.168.10.1": /\.1 to \.10|gateway \.1/, "192.168.10.10": /\.1 to \.10|to \.10/ };
  const bad = [];
  for (const it of items) {
    if (it.kind === "output" || it.kind === "recall" || it.kind === "which") continue;
    const see = shown(it), steps = it.kind === "type" ? [[it.p, it.ans]] : it.s;
    for (const [, ans] of steps) for (const t of tok(ans.split(" | ")[0])) {
      if (see.includes(t.toLowerCase()) || /^(255\.|0\.0\.)/.test(t) || /^(2048|768)$/.test(t)) continue;   // masks and wildcards are worked out
      if (derived[t] && derived[t].test(see)) continue;
      bad.push(`${it.kind} day ${it.day}: needs ${t} | ${String(it.task || it.g).slice(0, 60)}`);
    }
    if (it.kind === "build" && /type it from memory/i.test(it.task)) bad.push(`build day ${it.day}: no requirements, only 'type it from memory'`);
    if (it.kind === "lab" && String(it.g || "").length < 60) bad.push(`lab day ${it.day}: the requirement is too short to configure from`);
    if (/^(name|bundle|allow|add|use) (it|them)\b/i.test(it.task || "")) bad.push(`${it.kind} day ${it.day}: refers to an earlier drill: ${it.task}`);
  }
  assert.deepEqual(bad, []);
});

test("reworded CLI drills keep their ids, and their practice exam questions keep their exam ids", () => {
  const items = plain(cli.run(`ITEMS`)), ids = items.map(i => i.id).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, "pinned ids are unique");
  const b = items.find(i => i.id === "b7_12hxorf");
  assert.match(b && b.task || "", /10\.255\.255\.254\/8/, "the Day 7 build drill kept its id with its new requirement");
  const o = items.find(i => i.id === "o4_13i0p0d");
  assert.ok(o && o.eid, "a reworded output drill carries its exam id");
  const { EXAM_BANK } = require("../../exam-bank.js");
  assert.ok(EXAM_BANK.some(q => q.id === o.eid), "the practice exam still uses that id");
});

test("Day 63's practice exam questions keep their ids after the Puppet and Chef questions were removed", () => {
  const { EXAM_BANK } = require("../../exam-bank.js");
  const ids = EXAM_BANK.filter(q => q.day === 63 && q.src === "quiz").map(q => q.id);
  assert.deepEqual(ids, ["q63-1", "q63-2", "q63-3", "q63-5", "q63-7", "q63-8"]);
  assert.ok(EXAM_BANK.every(q => !(q.day === 63 && /pull model with agents|Chef configuration files/i.test(q.q))));
});

test("Day 63 teaches Ansible and Terraform only: no Puppet or Chef outside the video's title", () => {
  const f = fs.readdirSync(path.join(__dirname, "../..")).find(n => n.startsWith("day-63-"));
  const body = fs.readFileSync(path.join(__dirname, "../..", f), "utf8").replace(/<title>[\s\S]*?<\/title>/, "").replace(/<h1>[\s\S]*?<\/h1>/, "");
  assert.doesNotMatch(body, /puppet|chef/i);
});

test("v2.0 1.1 cable cards: categories and their speeds, attenuation, crosstalk and EMI, all tagged 1.1", () => {
  const cards = plain(anki.run(`BUILT_IN.filter(c => c.day === 2).map(c => ({ q: stripTags(c.q), a: stripTags(c.a), obj: objOf(c.day, stripTags(c.q) + " " + stripTags(c.a)) }))`));
  const find = re => cards.find(c => re.test(c.q));
  assert.match(find(/minimum for 1000BASE-T/).a, /Cat 5e/);
  assert.match(find(/10GBASE-T link to a server 80 m/).a, /Cat 6a/);
  assert.match(find(/90 m of Cat 6/).a, /55 m/);
  for (const re of [/minimum for 1000BASE-T/, /80 m away/, /90 m of Cat 6/, /What is attenuation/, /crosstalk failures/, /large motors/]) assert.equal(find(re).obj, "1.1", String(re));
  assert.ok(cards.every(c => !/twists per inch/i.test(c.q + c.a)), "categories are defined by tested performance, not twist counts");
});

test("every typed CLI drill states the exact values to type: no capital placeholder such as IP, MASK or NAME is left in an answer", () => {
  const { load, CLI } = require("../lib/load");
  const c = load("cli-lab", CLI);
  const bad = JSON.parse(c.run(`JSON.stringify(ITEMS.flatMap(it => { const ans = it.kind === "recall" ? [it.a] : it.kind === "type" ? [it.ans] : (it.s || []).map(s => s[1]);
    return ans.filter(a => a && alts(String(a).split(/,\\s+/).join(" | ")).some(hasBlank)).map(a => (it.q || it.task || it.g || it.f) + " => " + a); }))`));
  assert.deepEqual(bad.filter(x => !/^(Route code L|Set a PC)/.test(x)), []);
});

test("every acronym in the notes pages is in the glossary, so tapping or hovering it explains it", () => {
  const fs = require("fs"), path = require("path"), ROOT = path.resolve(__dirname, "../..");
  const { GLOSSARY, NOT_ACRONYMS } = require("../../anki/glossary.js"), miss = {};
  for (const f of fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f))) {
    // the text notes-ac.js scans: not code, output, scripts, styles or diagrams
    // device output is skipped, as the page skips it: the pre, and its phone layout (div.devex-p), which comes just before it
    const s = fs.readFileSync(path.join(ROOT, f), "utf8").replace(/<div class="devex-p">[\s\S]*?(?=<pre class="devex-t wl">)/g, " ").replace(/<(script|style|pre|code|svg)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
    for (const m of s.matchAll(/(?<![A-Za-z0-9_\-:.])([A-Z][A-Z0-9]+)s?(?![A-Za-z0-9_])/g))
      if (!GLOSSARY[m[1]] && !NOT_ACRONYMS.has(m[1]) && !/\d/.test(m[1])) (miss[m[1]] = miss[m[1]] || []).push(f.slice(0, 6));
  }
  assert.deepEqual(miss, {}, "add these to anki/glossary.js (and cli-lab/glossary.js), or to NOT_ACRONYMS if they are not acronyms");
});

test("the notes acronym script knows every day page, and every day page loads it with the glossary", () => {
  const fs = require("fs"), path = require("path"), ROOT = path.resolve(__dirname, "../..");
  const src = fs.readFileSync(path.join(ROOT, "notes-ac.js"), "utf8"), days = JSON.parse(src.match(/\/\*days\*\/([\s\S]*?)\/\*\/days\*\//)[1]);
  const files = fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f)).sort();
  assert.deepEqual(Object.values(days).map(d => d[0]).sort(), files);
  for (const f of files) assert.match(fs.readFileSync(path.join(ROOT, f), "utf8"), /<script src="anki\/glossary\.js\?v=[0-9a-f]{8}"><\/script><script src="anki\/modes\.js\?v=[0-9a-f]{8}"><\/script><script src="coach\.js\?v=[0-9a-f]{8}"><\/script><script src="notes-ac\.js\?v=[0-9a-f]{8}"><\/script>/, f);
  assert.equal(fs.readFileSync(path.join(ROOT, "anki/glossary.js"), "utf8"), fs.readFileSync(path.join(ROOT, "cli-lab/glossary.js"), "utf8"), "one glossary for all three");
});

test("the notes cite only real v2.0 topic numbers, and no v1.1 blueprint numbers are left", () => {
  const fs = require("fs"), path = require("path"), ROOT = path.resolve(__dirname, "../..");
  const OBJ = anki.get("OBJ"), bad = [];
  for (const f of fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f))) {
    const t = fs.readFileSync(path.join(ROOT, f), "utf8").replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
    if (/\bBlueprint \d\.\d/.test(t)) bad.push(`${f}: cites "Blueprint N.N", the v1.1 numbering`);
    for (const m of t.matchAll(/\btopics? (\d\.\d)(\.[a-e])?/g)) if (!OBJ[m[1]]) bad.push(`${f}: topic ${m[1]} is not a v2.0 topic`);
  }
  assert.deepEqual(bad, []);
});

test("every v2.0 topic has at least 10 practice questions across the banks, and the written ones are well formed", () => {
  const OBJ = anki.get("OBJ");
  const { EXAM_BANK } = require("../../exam-bank.js"), { FORMAT_BANK } = require("../../format-bank.js"), { SCENARIO_BANK } = require("../../scenario-bank.js");
  const all = [...EXAM_BANK, ...FORMAT_BANK, ...SCENARIO_BANK], n = {};
  for (const q of all) n[q.obj] = (n[q.obj] || 0) + 1;
  assert.deepEqual(Object.keys(OBJ).filter(k => (n[k] || 0) < 10).map(k => `${k}: ${n[k] || 0}`), [], "topics too thin to practice");
  assert.equal(new Set(all.map(q => q.id)).size, all.length, "ids are unique across the banks");
  const v2 = EXAM_BANK.filter(q => q.src === "v2");
  assert.ok(v2.length >= 40);
  for (const q of v2) {
    assert.ok(OBJ[q.obj] && q.dom === +q.obj[0], q.id);
    assert.ok(q.o.length >= 4 && new Set(q.o).size === q.o.length, q.id + ": four distinct options");
    assert.ok(q.a.every(i => q.o[i] != null) && q.why.length > 40, q.id);
  }
});

test("notes: a code line too long for the PC column wraps instead of hiding its end", () => {
  const bad = [];
  for (const f of fs.readdirSync(ROOT).filter(f => /^day-.*\.html$/.test(f))) for (const [, attrs, body] of fs.readFileSync(path.join(ROOT, f), "utf8").matchAll(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/g)) {
    if (/\bwl\b/.test(attrs)) continue;
    for (const l of body.replace(/<[^>]+>/g, "").replace(/&(?:#\d+|\w+);/g, "x").split(/\r?\n/)) if (l.length > 115) bad.push(`${f}: ${l.length} ${l.slice(0, 60)}`);
  }
  assert.deepEqual(bad, [], 'give the box class="wl"');
});
