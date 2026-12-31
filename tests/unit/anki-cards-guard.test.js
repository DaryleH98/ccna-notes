// Two guards from the full accuracy check of the Anki cards (all 1018 read, eight answers corrected):
// 1. A card's id comes from its question text, and review progress is stored by id. Rewording a question would make a
//    new card and silently drop the learner's history on it, so every id that existed must still exist (or be listed in
//    REMOVED_CARDS on purpose). Fix an answer freely; change a question only knowing what it costs.
// 2. Absolute words hid three of the errors found ("always" broadcast, a higher MAC "never" wins, "all" 4 usable). Every
//    answer with one was rechecked for exceptions; a new or edited one must be reviewed the same way, then recorded in
//    tests/unit/reviewed-absolutes.json (its id and a fingerprint of the answer).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { load } = require("../lib/load");
const L = load("anki", ["core.js", "cards.js", "memorize.js"]);
L.run(`this.ALL = [...BUILT_IN, ...MEMO_NEW].filter(x => DAYS[x.day]).map(x => ({ ...x, id: x.id || "k" + x.day + "_" + hash(x.kind + x.q) }))`);
const ALL = L.get("ALL"), plain = L.get("plainText"), REMOVED = L.get("REMOVED_CARDS");
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), "utf8"));
const fp = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };

test("no card's id disappears: a reworded question would drop its review history", () => {
  const now = new Set(ALL.map(c => c.id)), was = read("card-ids.json");
  assert.ok(was.length >= 1000, `the snapshot holds ${was.length} ids`);
  const gone = was.filter(id => !now.has(id) && !REMOVED.has(id));
  assert.deepEqual(gone, [], "keep the question text (fix the answer instead), or add the old id to REMOVED_CARDS in anki/core.js on purpose");
  const unlisted = Array.from(ALL.map(c => c.id).filter(id => !was.includes(id)));
  assert.deepEqual(unlisted, [], "a new card: add its id to card-ids.json, or this guard cannot protect it");
});

test("every answer with an absolute word has been checked for its exceptions", () => {
  const RE = /\b(always|never|only|all|cannot|can.t|must|every|none|no one|nothing)\b/i, reviewed = read("reviewed-absolutes.json");
  const abs = ALL.filter(c => RE.test(plain(c.a)));
  assert.ok(abs.length > 150, `the check read ${abs.length} absolute answers`);
  const unreviewed = Array.from(abs.filter(c => reviewed[c.id] !== fp(plain(c.a))), c => `${c.id}: ${plain(c.a).slice(0, 90)}`);   /* a plain array: the cards come from the loader's context */
  assert.deepEqual(unreviewed, [], "check each exception (is it really always, never, only?), then record the card in reviewed-absolutes.json");
});
