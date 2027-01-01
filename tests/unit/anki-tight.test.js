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

test("the class chart's numbers follow from its bits: Start adds the place values, End is one below the next Start", () => {
  const D = load("anki", ["core.js", "diag.js"]), html = D.run("classChart()"), cells = [...html.split('class="ck"')[0].matchAll(/<span class="cb (\w+)">([^<]*)<\/span>/g)].map(m => [m[1], m[2]]), rows = [0, 1, 2, 3, 4].map(r => cells.slice(r * 7, r * 7 + 7));
  assert.equal(cells.length, 35); const start = r => [128, 64, 32, 16].reduce((n, p, k) => n + p * +rows[r][k][1], 0);
  rows.forEach((row, r) => { assert.equal(+row[4][1], start(r)); assert.equal(+row[5][1], r < 4 ? start(r + 1) - 1 : 255); assert.equal(row.slice(0, 4).filter(c => c[1] === "1").length, r); assert.equal(row.findIndex(c => c[0] === "stop"), r < 4 ? r : -1); });
  assert.deepEqual(rows.map(r => r[6][1]), ["/8", "/16", "/24", "none", "none"]);
  const blank = D.run("classChart(true)"); assert.equal((blank.match(/data-v=/g) || []).length, 33); assert.doesNotMatch(blank.replace(/<[^>]+>/g, " "), /191|223|\/16/, "nothing shown before a tap");
});
