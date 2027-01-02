// Day 2, cables: the facts the owner found wrong, and a lab that has to work from devices fresh out of the box.
// Sources: IEEE 802.3an task force cabling table (unscreened Cat 6: 55 m, Cat 6a: 100 m); Cisco 800M and 1000 Series guides (no shutdown
// takes a router port from administratively down to up); Catalyst 2960 guide (all switch ports are enabled by default).
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { load, ROOT } = require("../lib/load");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8"), plain = s => s.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const DAYS = fs.readdirSync(ROOT).filter(f => /^day-\d\d.*\.html$/.test(f)), day2 = read(DAYS.find(f => f.startsWith("day-02")));

test("wherever 10GBASE-T and 100 meters meet, Cat 6a is named", () => {
  const { EXAM_BANK } = require("../../exam-bank.js"), { SCENARIO_BANK } = require("../../scenario-bank.js"), CARDS = load("anki", ["glossary.js", "cards.js"]).get("BUILT_IN");
  const blocks = [];
  for (const f of DAYS) for (const m of read(f).matchAll(/<(p|li|td)\b[^>]*>([\s\S]*?)<\/\1>/g)) blocks.push([f, plain(m[2])]);
  for (const c of CARDS) blocks.push(["card", plain(c.q + " " + c.a)]);
  for (const q of [...EXAM_BANK, ...SCENARIO_BANK]) blocks.push([q.id, plain(q.why)]);
  const met = blocks.filter(([, t]) => /10GBASE-T/.test(t) && /\b100 ?m(eters)?\b/.test(t)); assert.ok(met.length >= 5, met.length + " places");
  assert.deepEqual(met.filter(([, t]) => !/Cat 6a/.test(t)).map(x => x.join(": ")), []);
  const all = blocks.filter(([, t]) => /\b(every|all)\b[^.]*\b(speed|standard)s?\b[^.]*100 meters|100 meters[^.]*\b(every|all)\b[^.]*\b(speed|standard)s?\b/i.test(t)); assert.deepEqual(all.map(x => x.join(": ")), [], "100 m is not true of every speed on every cable");
  const ten = CARDS.find(c => /^In 10BASE-T/.test(c.q)); assert.match(plain(ten.a), /Cat 6a/, "the card that gives the 100 m rule names the exception");
});

test("fiber is harder to tap, not impossible", () => {
  for (const f of DAYS) assert.doesNotMatch(plain(read(f)), /does not leak a signal|(cannot|can't|impossible to) be tapped|untappable/i, f);
  assert.match(plain(day2), /gives off no electromagnetic signal, so it is harder to tap/);
});

test("the Day 2 lab turns R1's ports on before it expects green links on them", () => {
  const lab = day2.match(/<section class="lab"[\s\S]*?<\/section>/)[0], tasks = [...lab.matchAll(/<li class="task">([\s\S]*?)<\/li>/g)].map(m => m[1]);
  const on = tasks.findIndex(t => /no shutdown/.test(t)), show = tasks.findIndex(t => /show interfaces status/.test(t));
  assert.ok(on > 0 && on < show, "no shutdown comes before the links are checked"); assert.match(tasks[on], /interface g0\/0[\s\S]*no shutdown[\s\S]*interface g0\/1[\s\S]*no shutdown/);
  // the learner's ticks are saved by number: the steps that were there keep theirs
  const num = re => +tasks.find(t => re.test(plain(t))).match(/data-task="(\d+)"/)[1];
  assert.deepEqual([/^Before you connect/, /^Connect them/, /^Delete the SW1/, /^Put the correct/, /^Bonus/].map(num), [0, 1, 2, 3, 4]); assert.equal(+tasks[on].match(/data-task="(\d+)"/)[1], 5);
});

test("every show interfaces status in the notes has the columns the simulator prints, Name included", () => {
  const sim = load("cli-lab", ["core.js", "match.js", "devsim.js"]), DEV = sim.run("DEV"), d = DEV.create("SW1#", [], []);
  const head = String(Array.from(DEV.run(d, "exec", "show interfaces status", "SW1#"))[0]), rows = []; assert.match(head, /^Port +Name +Status +Vlan +Duplex +Speed +Type$/);
  for (const f of DAYS) for (const m of read(f).matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/g)) { let on = false; for (const l of m[1].replace(/<[^>]+>/g, "").split("\n")) {
    if (/^Port +(Name|Status) +[A-Z]/.test(l)) { if (/Reason/.test(l)) { on = false; continue; } on = true; rows.push([f, l]); assert.equal(l, head, f); } else if (on && /^(Fa|Gi)\d/.test(l)) { rows.push([f, l]); assert.ok(/^(connected|notconnect|disabled|err-disabled|inactive)/.test(l.slice(head.indexOf("Status"))), `${f}: a value is not under its heading: ${l}`); } else on = false; } }
  assert.ok(rows.length > 10 && rows.some(r => r[0].startsWith("day-02")), rows.length + " lines");
});
