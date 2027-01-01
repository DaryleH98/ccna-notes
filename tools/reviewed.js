// Records what a person has just read, so the tests stop asking about it. Use it only after the reading.
//   node tools/reviewed.js examples   every device example, as shown now (tests/unit/examples-explicit.test.js)
//   node tools/reviewed.js cards      every Anki card that shows output
//   node tools/reviewed.js drills     every output and fault drill of the CLI lab
const fs = require("fs"), path = require("path"), T = f => path.join(__dirname, "..", "tests", "unit", f);
const fp = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
if (!/^(examples|drills|cards)$/.test(process.argv[2] || "")) { console.log("usage: node tools/reviewed.js examples|drills|cards"); process.exit(1); }
if (process.argv[2] === "cards") {
  const C = JSON.parse(require("../tests/lib/load").load("anki", ["core.js", "cards.js", "memorize.js"]).run('JSON.stringify(BUILT_IN.filter(c => c.out).map(c => [c.id || "k" + c.day + "_" + hash(c.kind + c.q), c.out + c.q + c.a]))'));
  fs.writeFileSync(T("reviewed-outputs.json"), JSON.stringify(Object.fromEntries(C.map(([k, v]) => [k, fp(v)]))) + "\n");
  console.log("recorded as read:", C.length, "cards with output"); process.exit(0);
}
if (process.argv[2] === "drills") {
  const ITEMS = JSON.parse(require("../tests/lib/load").load("cli-lab", ["core.js", "match.js", "drills.js"]).run(`JSON.stringify(ITEMS.filter(i => i.x).map(i => [i.day + " " + i.kind + " " + (i.kind === "fault" ? i.task : i.q), [i.x, i.q, i.sym || "", ...i.o, i.c, i.why].join("\\n")]))`));
  fs.writeFileSync(T("reviewed-drills.json"), JSON.stringify(Object.fromEntries(ITEMS.map(([k, v]) => [k, fp(v)]))) + "\n");
  console.log("recorded as read:", ITEMS.length, "output and fault drills"); process.exit(0);
}
const D = require("../anki/examples.js").DEVICE_EXAMPLES, f = T("reviewed-examples.json"), was = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
const now = Object.fromEntries(Object.entries(D).map(([k, e]) => [k, fp(e.title + e.lines.join("\n").replace(/\d\d:\d\d:\d\d(\.\d+)?/g, "") + e.note)]));
console.log("recorded as read:", Object.keys(now).filter(k => was[k] !== now[k]).join(", ") || "nothing new");
fs.writeFileSync(f, JSON.stringify(now, null, 0) + "\n");
