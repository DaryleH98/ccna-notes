// Practice by topic: which questions come, in what order, and the score by topic (the rules are in coach.js)
const test = require("node:test"), assert = require("node:assert/strict");
const C = require("../../coach.js"), { EXAM_BANK } = require("../../exam-bank.js");
const BY = Object.fromEntries(EXAM_BANK.map(q => [q.id, q])), rng = () => C.seededRng(5);

test("each topic is its own course days, and all days stops at the course day", () => {
  for (const [k, a, b] of [["subnet", 13, 15], ["vlan", 16, 19], ["stp", 20, 22], ["ospf", 26, 28], ["ipv6", 31, 33]]) {
    const days = new Set(C.practicePool(EXAM_BANK, [k], 1).map(q => q.day));
    assert.ok(days.has(a) || days.has(b), k + " has questions"); for (const d of days) assert.ok(d >= a && d <= b, `${k}: day ${d}`);
    assert.ok(C.practicePool(EXAM_BANK, [k], 1).length >= 20, k);
  }
  assert.equal(Math.max(...C.practicePool(EXAM_BANK, ["all"], 33).map(q => q.day)), 33);
  assert.equal(C.practicePool(EXAM_BANK, ["stp", "ospf"], 1).length, C.practicePool(EXAM_BANK, ["stp"], 1).length + C.practicePool(EXAM_BANK, ["ospf"], 1).length);
  for (const q of EXAM_BANK) assert.ok(q.why && q.a.length && !q.type, q.id + " can be explained after the answer");
});
test("missed comes first, then not seen, then got right, longest ago first; fewer than asked gives them all", () => {
  const pool = C.practicePool(EXAM_BANK, ["vlan"], 1), [a, b, c, d] = pool.map(q => q.id);
  const past = { [a]: { miss: 0, at: 1 }, [b]: { miss: 1, at: 9 }, [c]: { miss: 1, at: 2 }, [d]: { miss: 0, at: 5 } };
  const all = C.practicePick(pool, 100, past, rng()).map(i => i.id);
  assert.equal(all.length, pool.length); assert.equal(new Set(all).size, pool.length);
  assert.deepEqual(all.slice(0, 2), [c, b]); assert.deepEqual(all.slice(-2), [a, d]);
  assert.equal(C.practicePick(pool, 10, past, rng()).length, 10);
  for (const i of C.practicePick(pool, 10, {}, rng())) assert.deepEqual([...i.order].sort(), BY[i.id].o.map((_, k) => k), "every choice is offered");
});
test("the score is by topic, and a day outside the five topics counts under its domain", () => {
  const one = d => EXAM_BANK.find(q => q.day === d), qs = [one(13), one(14), one(27), one(39)], items = qs.map(q => ({ id: q.id }));
  const s = C.practiceScore(items, { [qs[0].id]: qs[0].a, [qs[3].id]: qs[3].a }, BY);
  assert.deepEqual([s.right, s.total, s.pct], [2, 4, 50]);
  assert.deepEqual(s.topics.map(t => [t.name, t.right, t.total]), [["Subnetting", 1, 2], ["OSPF", 0, 1], ["Other days: " + C.DOMAIN_NAMES[qs[3].dom], 1, 1]]);
});
