// The practice exam's explanations: arithmetic questions show their working and a reason for each wrong option, every sum
// shown is right, and no explanation only repeats the answer.
const test = require("node:test"), assert = require("node:assert/strict");
const { EXAM_BANK } = require("../../exam-bank.js"), { SCENARIO_BANK } = require("../../scenario-bank.js"), { WORKED, steps } = require("../../tools/worked.js");
const { RT } = require("../../cli-lab/routes.js"), { makeRng } = require("../../cli-lab/trainer.js");
const plain = s => String(s).replace(/<sup>/g, "^").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const ip2n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0);

test("every subnetting question shows its working, and says why each other option is wrong", () => {
  const list = EXAM_BANK.filter(q => q.src === "quiz" && [13, 14, 15].includes(q.day) && !["q15-1", "q15-7"].includes(q.id));
  assert.ok(list.length >= 20, String(list.length));
  for (const q of list) {
    assert.ok(q.steps && q.steps.length >= 2, `${q.id}: ${plain(q.q)}`);
    q.o.forEach((o, i) => assert.ok(q.a.includes(i) || q.wo[i].length > 8, `${q.id}: no reason for ${o}`));
  }
  for (const id of Object.keys(WORKED)) assert.ok(EXAM_BANK.find(q => q.id === id).steps, id);
});

test("every sum shown in an explanation is right", () => {
  let n = 0;
  for (const q of [...EXAM_BANK, ...SCENARIO_BANK]) for (const t of [q.why, ...(q.steps || []), ...(q.wo || [])].map(plain))
    for (const [, e, r] of t.matchAll(/(?<![\d./^])((?:\d+ [+×÷−] )+\d+) = (\d+)/g)) { n++; assert.equal(Function("return " + e.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-"))(), +r, `${q.id}: ${e} = ${r}`); }
  assert.ok(n >= 80, n + " sums checked");
  for (const q of EXAM_BANK) for (const s of q.steps || []) for (const [, p, r] of plain(s).matchAll(/2 to the power of (\d+) (?:=|is|gives) (\d+)/g)) assert.equal(2 ** p, +r, q.id);
});

test("no explanation only repeats the answer", () => {
  const words = s => new Set(plain(s).toLowerCase().match(/[a-z0-9.:+]+/g) || []), SMALL = new Set("the a an is are it of to and in on for by with that this be as or".split(" "));
  const bad = EXAM_BANK.filter(q => !q.steps && !q.x).filter(q => { const k = words(q.q + " " + q.a.map(i => q.o[i]).join(" ")); return [...words(q.why)].map(w => w.replace(/\.$/, "")).filter(w => w && !k.has(w) && !SMALL.has(w)).length < 2; });
  assert.deepEqual(bad.map(q => `${q.id}: ${plain(q.why)}`), []);
});

test("routing table steps: each range holds the address, the near miss does not, and the prefix named is the longest", () => {
  let n = 0;
  for (const kind of ["lookup", "fail", "lookup6", "fail6"]) for (let s = 1; s <= 300; s++) {
    const q = RT.question(makeRng(s), kind), w = steps(q); if (!w) { assert.ok(!/ match(es)? \S+[:.]/.test(q.why) || /Nothing/.test(q.why), `${kind} ${s}: ${q.why}`); continue; }
    n++; const at = `${kind} seed ${s}`, all = w.join(" "); assert.doesNotMatch(all, /undefined|NaN/, at);
    for (const [, a, b, ok, d] of all.matchAll(/covers (\S+) to (\d+\.\d+\.\d+\.\d+), so it (contains|does not contain) (\d+\.\d+\.\d+\.\d+)/g)) assert.equal(ip2n(d) >= ip2n(a) && ip2n(d) <= ip2n(b), ok === "contains", at);
    const win = all.match(/wins: \/(\d+)/), said = q.why.match(/longest prefix, \/(\d+)/); if (said) assert.equal(win[1], said[1], at);
  }
  assert.ok(n > 800, String(n));
});
