// Records what a person has just read, so the tests stop asking about it. Use it only after the reading.
//   node tools/reviewed.js examples   every device example, as shown now (tests/unit/examples-explicit.test.js)
const fs = require("fs"), path = require("path"), T = f => path.join(__dirname, "..", "tests", "unit", f);
const fp = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
if (process.argv[2] !== "examples") { console.log("usage: node tools/reviewed.js examples"); process.exit(1); }
const D = require("../anki/examples.js").DEVICE_EXAMPLES, f = T("reviewed-examples.json"), was = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
const now = Object.fromEntries(Object.entries(D).map(([k, e]) => [k, fp(e.title + e.lines.join("\n").replace(/\d\d:\d\d:\d\d(\.\d+)?/g, "") + e.note)]));
console.log("recorded as read:", Object.keys(now).filter(k => was[k] !== now[k]).join(", ") || "nothing new");
fs.writeFileSync(f, JSON.stringify(now, null, 0) + "\n");
