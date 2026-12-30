// Device examples (tools/examples.js): checked when they are built (valid commands in the right modes, prompts that
// follow, a show to verify, simulator output with no IOS error); these tests check the result is current and wired up.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../.."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

test("the device examples are current with their source, and the two app copies are identical", () => {
  assert.equal(read("anki/examples.js"), require("../../tools/examples.js").text(), "run npm run build");
  assert.equal(read("anki/examples.js"), read("cli-lab/examples.js"));
});

test("every card an example names exists, every example shows on its day's notes page, and the mode rules hold", () => {
  const { DEVICE_EXAMPLES, EXAMPLES_BY_CARD, EXAMPLES_BY_DAY } = require("../../anki/examples.js");
  const { load } = require("../lib/load"), a = load("anki", ["core.js", "objectives.js", "notes.js", "glossary.js", "cards.js"]);
  const ids = new Set(JSON.parse(a.run(`JSON.stringify(BUILT_IN.map(c => c.id || "k" + c.day + "_" + hash(c.kind + c.q + (c.kind === "jitl" ? c.a : ""))))`)));
  for (const id of Object.keys(EXAMPLES_BY_CARD)) assert.ok(ids.has(id), "no card " + id);
  for (const [d, keys] of Object.entries(EXAMPLES_BY_DAY)) {
    const page = fs.readdirSync(ROOT).find(f => f.startsWith(`day-${String(d).padStart(2, "0")}-`));
    const { exampleHTML } = require("../../anki/examples.js"), html = read(page);
    for (const k of keys) {
      assert.ok(html.includes(DEVICE_EXAMPLES[k].title.replace(/&/g, "&amp;")), `${k} on ${page}`);
      // the whole example, character for character: text such as a hash ($1$...) must not be rewritten on the way in
      assert.ok(html.includes(exampleHTML(k).replace(/<details class="devex"( open)?>/, "")), `${k} appears on ${page} exactly as built`);
    }
    assert.equal((html.match(/<section class="exam" id="exam">/g) || []).length, 1, `${page} has one Exam focus section`);
  }
  const { next } = require("../../tools/examples.js");
  assert.equal(next("config", "interface g0/0"), "config-if"); assert.equal(next("config", "interface g0/0.10"), "config-subif");
  assert.equal(next("config", "interface range f0/1 - 4"), "config-if-range"); assert.equal(next("config-if", "exit"), "config");
  assert.equal(next("config-if", "end"), "exec"); assert.equal(next("config", "router ospf 1"), "config-router");
  assert.equal(next("config-pmap-c", "exit"), "config-pmap"); assert.equal(next("exec", "configure terminal"), "config");
  for (const e of Object.values(DEVICE_EXAMPLES)) assert.ok(e.lines.length && e.title && e.dev, e.title);
});

test("every exhibit (cards, CLI lab drills, exam, scenario and format questions) reads on a phone: each table is listed", () => {
  const { split } = require("../../tools/iostables.js"), { load } = require("../lib/load"), out = [];
  const a = load("anki", ["core.js", "objectives.js", "notes.js", "glossary.js", "cards.js"]);
  out.push(...JSON.parse(a.run(`JSON.stringify(BUILT_IN.filter(c => c.out).map(c => ["card " + c.id, c.out]))`)));
  out.push(...JSON.parse(load("cli-lab", ["drills.js"]).run(`JSON.stringify(ITEMS.filter(i => i.x).map(i => ["drill " + (i.id || i.task), i.x]))`)));
  const e = load("", ["anki/core.js", "exam-bank.js", "scenario-bank.js", "format-bank.js"]);
  out.push(...JSON.parse(e.run(`JSON.stringify([...EXAM_BANK, ...SCENARIO_BANK, ...FORMAT_BANK].filter(q => q.x).map(q => ["question " + q.id, q.x]))`)));
  assert.ok(out.length > 300, "the exhibits were found");
  // a drawing keeps its printed layout (box drawing characters); any other exhibit must split with no problem
  const bad = out.filter(([, t]) => !/[\u2500-\u257f]/.test(t)).map(([id, t]) => [id, split(String(t).split("\n")).problems[0]]).filter(([, p]) => p);
  assert.deepEqual(bad, [], "add the table's heading and columns to tools/iostables.js (or line up the exhibit's row with its heading)");
  for (const f of ["anki/iostables.js", "cli-lab/iostables.js"]) assert.ok(fs.readFileSync(path.join(ROOT, f), "utf8").includes(fs.readFileSync(path.join(ROOT, "tools/iostables.js"), "utf8")), f + " is a current copy");
});
