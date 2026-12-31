// Must memorize (anki/memorize.js): the facts and the cards that teach them stay in step. A card's id changes when its
// wording does, so an edited card would silently drop out of the filter; this test fails instead.
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("../lib/load");
const { DOMAIN_NAMES } = require("../../coach.js");

const L = load("anki", ["core.js", "objectives.js", "cards.js", "memorize.js"]);
L.run(`this.ALL = [...BUILT_IN, ...MEMO_NEW].filter(x => DAYS[x.day]).map(x => ({ ...x, id: x.id || "k" + x.day + "_" + hash(x.kind + x.q), obj: objOf(x.day, plainText(x.q + " " + x.a)) }));`);
const ALL = L.get("ALL"), MEMORIZE = L.get("MEMORIZE"), MEMO_IDS = L.get("MEMO_IDS"), MEMO_NEW = L.get("MEMO_NEW"), byId = new Map(ALL.map(c => [c.id, c]));

test("every tagged card exists, and every fact has a card that teaches it", () => {
  const missing = [...MEMO_IDS].filter(id => !byId.has(id));
  assert.deepEqual(missing, [], "a card was reworded or removed: find its new id (k<day>_<hash>) and update memorize.js");
  for (const g of MEMORIZE) for (const f of g.facts) assert.ok((f.cards && f.cards.length) || f.card, f.t);
  assert.equal(new Set(ALL.map(c => c.id)).size, ALL.length, "no new card repeats an existing one");
});

test("Must memorize is v2.0 material, spread over every domain, a sheet's worth", () => {
  const tagged = [...MEMO_IDS].map(id => byId.get(id)), fresh = ALL.filter(c => c.memo);
  for (const c of [...tagged, ...fresh]) assert.notEqual(c.obj, "off", `not on v2.0: D${c.day} ${c.q.slice(0, 60)}`);
  assert.deepEqual(JSON.parse(JSON.stringify(MEMORIZE.map(g => g.dom))), [1, 2, 3, 4, 5]);
  const n = MEMORIZE.reduce((s, g) => s + g.facts.length, 0);
  assert.ok(n >= 40 && n <= 60, `${n} facts: one printed page holds about 60`);
  assert.equal(MEMO_NEW.length, 6, "new cards only for the six gaps (the sixth: what one hex digit holds)");
  for (const g of MEMORIZE) for (const f of g.facts) assert.ok(f.t.length <= 170, `a sheet line stays short: ${f.t}`);
});

test("the domain names match coach.js", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(L.get("DOMAIN_LABELS"))), DOMAIN_NAMES);
});
