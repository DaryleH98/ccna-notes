// The right option must not give itself away by its length. On January 2, 2027 it was the longest in 263 of 588 questions (45%, and 83% of the
// ones that read an output), often because it carried its own explanation: picking the longest beat knowing nothing by far.
const test = require("node:test"), assert = require("node:assert/strict");
const { EXAM_BANK } = require("../../exam-bank.js");
const plain = s => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const split = q => { const o = q.o.map(plain); return [q.a.map(i => o[i]), o.filter((_, i) => !q.a.includes(i))]; };
const len = l => l.map(s => s.length), EXPLAINS = /[:;(]|, (so|because|and|not|which)\b/;
// both limits: the longest by half and 10 characters or more, or the only one that explains itself and clearly longer
const stands = (right, wrong) => { const r = Math.min(...len(right)), w = Math.max(...len(wrong));
  return (r >= 1.5 * w && r - w >= 10) || (right.some(s => EXPLAINS.test(s)) && !wrong.some(s => EXPLAINS.test(s)) && r >= 1.2 * w && r - w >= 6); };
// read and kept: a made question whose answer has to name both next hops
const KEPT = new Set(["rt-29"]);

test("the check sees a giveaway, and not a fair question", () => {
  assert.ok(stands(["DROTHER: 2.2.2.2 is DR and 3.3.3.3 is BDR"], ["DR", "BDR", "It's not in OSPF"]), "the owner's example");
  assert.ok(stands(["Floods it out all ports except the incoming port"], ["Drops it", "Sends it to the router"]));
  assert.ok(!stands(["DROTHER"], ["DR", "BDR", "It's not in OSPF"]));
});
test("no right option stands out by its length or by explaining itself", () => {
  assert.deepEqual(EXAM_BANK.filter(q => !KEPT.has(q.id) && stands(...split(q))).map(q => `${q.id}: ${split(q)[0].join(" + ")}`), [], "move the explanation into why, or make the wrong options believable and as long");
});
test("across the bank the right option is the longest about 1 time in 4, and not the shortest instead", () => {
  const one = EXAM_BANK.filter(q => q.a.length === 1), rate = (list, f) => list.filter(q => { const [r, w] = split(q).map(len); return f(r[0], w); }).length / list.length;
  const longest = l => rate(l, (r, w) => r > Math.max(...w)), shortest = l => rate(l, (r, w) => r < Math.min(...w));
  assert.ok(one.length > 500); assert.ok(longest(one) >= 0.15 && longest(one) <= 0.3, `longest: ${longest(one)}`); assert.ok(shortest(one) <= 0.25, `shortest: ${shortest(one)}`);
  for (const src of ["quiz", "output", "fault", "route", "v2"]) { const l = one.filter(q => q.src === src); assert.ok(l.length >= 20, src); assert.ok(longest(l) <= 0.35, `${src}, longest: ${longest(l)}`); assert.ok(shortest(l) <= 0.3, `${src}, shortest: ${shortest(l)}`); }
});
