// Tight wording (CLAUDE.md rule 9). A hedge ("usually", "in practice", "e.g.") often hides the exception that should be
// named. Every answer with one was read; a new or edited one needs the same look, then its id and fingerprint go in
// reviewed-hedges.json. Diagrams inside an answer must fit a phone.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { load } = require("../lib/load");
const L = load("anki", ["core.js", "cards.js", "memorize.js"]);
const ALL = JSON.parse(L.run(`JSON.stringify([...BUILT_IN, ...MEMO_NEW].map(x => ({ id: x.id || "k" + x.day + "_" + hash(x.kind + x.q), q: x.q, html: x.a, a: plainText(x.a) })))`));
const fp = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
const HEDGE = /\b(usually|generally|typically|normally|often|mostly|basically|something|somehow|in practice|e\.g\.|etc|kind of|sort of|roughly|probably|some|may|might|quite|fairly)\b/i;

test("every answer with a hedge word has been read for the exception it hides", () => {
  const reviewed = JSON.parse(fs.readFileSync(path.join(__dirname, "reviewed-hedges.json"), "utf8"));
  const hedged = ALL.filter(c => HEDGE.test(c.a));
  assert.ok(ALL.length > 1000 && hedged.length > 10, `read ${ALL.length} answers, ${hedged.length} with a hedge`);
  assert.ok(!HEDGE.test("Metcalf, someone, mayor"), "a hedge inside a longer word does not count");
  assert.deepEqual(hedged.filter(c => reviewed[c.id] !== fp(c.a)).map(c => `${c.id}: ${c.a.slice(0, 100)}`), [], "name the exception instead of hedging, or record the card in reviewed-hedges.json");
});

test("a diagram in an answer fits a phone: 34 characters a line", () => {
  const dias = ALL.flatMap(c => [...c.html.matchAll(/<span class="dia">([\s\S]*?)<\/span>/g)].map(m => [c.id, m[1]]));
  assert.ok(dias.length >= 1, "the check found the diagrams");
  for (const [id, d] of dias) for (const line of d.split("\n")) assert.ok(line.length <= 34, `${id}: ${line.length} characters: ${line}`);
});
