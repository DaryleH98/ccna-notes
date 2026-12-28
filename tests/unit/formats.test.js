// Practice exam question formats (format-bank.js): every question is well formed, and every lab is graded by the simulator
// so that its model answer passes, while an empty answer and a typical wrong answer fail.
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("../lib/load");
const plain = x => JSON.parse(JSON.stringify(x));
const ctx = load("", ["cli-lab/match.js", "cli-lab/devsim.js", "exam-lab.js", "format-bank.js"]);
const BANK = plain(ctx.run("FORMAT_BANK"));
const grade = (id, lines) => plain(ctx.run(`LAB.grade(FORMAT_BANK.find(q => q.id === ${JSON.stringify(id)}), ${JSON.stringify(lines)})`));

test("every format question is well formed and tagged to a v2.0 topic", () => {
  const ids = new Set(), OBJ = /^[1-5]\.[1-7]$/;
  for (const q of BANK) {
    assert.ok(!ids.has(q.id), "unique id " + q.id); ids.add(q.id);
    assert.match(q.obj, OBJ, q.id); assert.equal(q.dom, +q.obj[0], q.id); assert.ok(q.day >= 1 && q.day <= 68, q.id);
    assert.ok(q.q && q.q.length > 10, q.id);
    if (q.type === "mc") { assert.ok(q.o.length >= 4 && new Set(q.o).size === q.o.length, q.id); assert.equal(q.a.length, 2, q.id + " is a choose two"); assert.ok(q.a.every(i => i >= 0 && i < q.o.length), q.id); assert.ok(q.why, q.id); }
    else if (q.type === "match") { assert.ok(q.pairs.length >= 3, q.id); assert.equal(new Set(q.pairs.map(p => p[0])).size, q.pairs.length, q.id); assert.equal(new Set(q.pairs.map(p => p[1])).size, q.pairs.length, q.id + ": every answer different"); }
    else if (q.type === "order") { assert.ok(q.steps.length >= 3 && new Set(q.steps).size === q.steps.length, q.id); }
    else if (q.type === "simlet") { assert.ok(q.x && q.subs.length >= 3, q.id); for (const s of q.subs) { assert.ok(s.o.length >= 3 && new Set(s.o).size === s.o.length, q.id); assert.equal(s.a.length, 1, q.id); assert.ok(s.why, q.id); } }
    else if (q.type === "lab") { assert.match(q.dev, /^(R|SW)\d#$/, q.id); assert.ok(q.sol.length && q.bad.length && q.checks.length, q.id); q.checks.forEach(c => assert.doesNotThrow(() => new RegExp(c.re, "m"), q.id)); }
    else assert.fail("unknown type " + q.type);
  }
  for (const t of ["mc", "match", "order", "simlet", "lab"]) assert.ok(BANK.filter(q => q.type === t).length >= 6, "at least 6 of " + t);
});

test("every lab: the model answer passes every check; an empty answer and the wrong answer fail", () => {
  for (const q of BANK.filter(q => q.type === "lab")) {
    assert.deepEqual(grade(q.id, q.sol), q.checks.map(() => true), q.id + " model answer");
    assert.ok(grade(q.id, []).includes(false), q.id + " empty answer must fail");
    assert.ok(grade(q.id, q.bad).includes(false), q.id + " wrong answer must fail");
  }
});

test("a lab accepts another correct way of typing it: shortened commands, and interface mode OSPF", () => {
  assert.deepEqual(grade("f-l1", ["en", "conf t", "vlan 30", "name ENG", "exit", "int f0/10", "sw mode acc", "sw acc vlan 30", "end"]), [true, true]);
  assert.deepEqual(grade("f-l5", ["conf t", "router ospf 10", "router-id 1.1.1.1", "passive-interface gigabitethernet0/1", "int g0/0", "ip ospf 10 area 0", "int g0/1", "ip ospf 10 area 0", "end"]), [true, true, true, true, true]);
  assert.deepEqual(grade("f-l6", ["conf t", "access-list 10 deny 192.168.1.50 0.0.0.0", "access-list 10 permit any", "int g0/0", "ip access-group 10 out", "end"]), [true, true]);
});

test("the lab terminal's prompt follows what you type, as on a router", () => {
  const p = plain(ctx.run(`(() => { const t = LAB.terminal(FORMAT_BANK.find(q => q.id === "f-l3")); const seen = [t.prompt()];
    for (const l of ["conf t", "int g0/2", "exit", "router ospf 1", "end", "configure terminal", "hostname EDGE", "line vty 0 15", "do show ip int brief", "exit", "ip access-list extended X", "end"]) { t.step(l); seen.push(t.prompt()); } return seen; })()`));
  assert.deepEqual(p, ["R1#", "R1(config)#", "R1(config-if)#", "R1(config)#", "R1(config-router)#", "R1#", "R1(config)#", "EDGE(config)#", "EDGE(config-line)#", "EDGE(config-line)#", "EDGE(config)#", "EDGE(config-ext-nacl)#", "EDGE#"]);
});

const C = load("", ["anki/core.js", "coach.js", "exam-bank.js", "format-bank.js"]);
test("a full mock has 100 questions, 12 of them in the other formats; the diagnostic has 3 from your days; the formats exam has 15", () => {
  const r = plain(C.run(`(() => { const rng = seededRng(7), m = buildExam(EXAM_BANK, "mock", 68, {}, rng, FORMAT_BANK), d = buildExam(EXAM_BANK, "diag", 30, {}, seededRng(3), FORMAT_BANK), f = buildExam(FORMAT_BANK, "fmt", 68, {}, seededRng(5), FORMAT_BANK);
    const fm = new Set(FORMAT_BANK.map(q => q.id)), day = Object.fromEntries(FORMAT_BANK.map(q => [q.id, q.day]));
    return { m: m.length, mf: m.filter(i => fm.has(i.id)).length, d: d.length, df: d.filter(i => fm.has(i.id)).length, dlate: d.filter(i => fm.has(i.id) && day[i.id] > 30).length, f: f.length, fall: f.every(i => fm.has(i.id)), uniq: new Set(m.map(i => i.id)).size };
  })()`));
  assert.deepEqual(r, { m: 100, mf: 12, d: 30, df: 3, dlate: 0, f: 15, fall: true, uniq: 100 });
  assert.equal(plain(C.run(`buildExam(EXAM_BANK, "mock", 68, {}, seededRng(7)).length`)), 100, "without the format bank an exam is built as before");
});
test("scoring: a simlet is one mark per question, match and order are all or nothing, a lab passes only if every check passes", () => {
  const r = plain(C.run(`(() => { const by = Object.fromEntries(FORMAT_BANK.map(q => [q.id, q])), s = by["f-s1"], mt = by["f-m2"], o = by["f-o1"], l = by["f-l1"];
    const items = [{ id: s.id }, { id: mt.id }, { id: o.id }, { id: l.id }];
    const all = scoreExam(items, { [s.id]: s.subs.map(x => x.a.slice()), [mt.id]: mt.pairs.map((_, i) => i), [o.id]: o.steps.map((_, i) => i), [l.id]: { lines: [], pass: [true, true] } }, by);
    const some = scoreExam(items, { [s.id]: [s.subs[0].a.slice(), [9], [9], [9]], [mt.id]: [1, 0, 2, 3, 4], [o.id]: [1, 0, 2, 3], [l.id]: { lines: [], pass: [true, false] } }, by);
    const none = scoreExam(items, {}, by);
    return [all.right, all.total, some.right, some.missed.length, none.right, none.total];
  })()`));
  assert.deepEqual(r, [7, 7, 1, 4, 0, 7]);
});

test("topologies: the CLI lab's copy is current, Days 64 to 67 have a lab diagram, and every exam lab and ticket draws cleanly", () => {
  const fs = require("fs"), path = require("path"), ROOT = path.resolve(__dirname, "../..");
  assert.equal(fs.readFileSync(path.join(ROOT, "cli-lab/topologies.js"), "utf8"), require("../../tools/topos.js").text(), "run npm run build");
  const { TOPOS } = require("../../cli-lab/topologies.js");
  // the build (tools/topos.js) refuses a diagram that disagrees with its drill, so this means all 48 agree
  const { load, CLI } = require("../lib/load"), cli = load("cli-lab", CLI);
  const labIds = JSON.parse(cli.run(`JSON.stringify(ITEMS.filter(i => i.kind === "lab").map(i => i.id))`));
  assert.equal(labIds.length, 48);
  for (const id of labIds) assert.ok(TOPOS[id], id + " has a topology diagram");
  for (const d of [64, 65, 66, 67]) {
    const f = fs.readdirSync(ROOT).find(x => x.startsWith(`day-${d}-`)), s = fs.readFileSync(path.join(ROOT, f), "utf8"), i = s.indexOf('id="lab"');
    assert.ok(s.indexOf('<figure class="topo"', i) > i && s.indexOf('<figure class="topo"', i) < s.indexOf("</section>", i), `Day ${d}'s lab has a diagram`);
  }
  const { TOPO } = require("../../topo.js");
  for (const q of BANK.filter(q => q.type === "lab")) {
    assert.ok(q.net, q.id + " has a network diagram");
    const ids = new Set(q.net.nodes.map(n => n.id));
    q.net.links.forEach(l => assert.ok(ids.has(l.a) && ids.has(l.b), `${q.id}: a link joins two of its devices`));
    const svg = TOPO.topoSVG(q.net);
    assert.doesNotMatch(svg, /NaN|undefined/, q.id + " draws with real coordinates");
    assert.match(svg, /^<figure class="topo"><svg viewBox="[-\d]+ [-\d]+ \d+ \d+"/);
  }
});
