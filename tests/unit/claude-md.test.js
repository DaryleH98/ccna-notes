// CLAUDE.md is the source of truth, so it may only name things that exist: files, npm scripts, functions, shared copies.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), at = f => path.join(ROOT, f), doc = fs.readFileSync(at("CLAUDE.md"), "utf8"), ls = d => fs.readdirSync(at(d));
const DIRS = ["", "anki", "cli-lab", "tools", "tests/unit", "tests/e2e", "tests/lib"];
const noFile = t => [...new Set(t.replace(/repos\/\S+/g, "").match(/[\w./-]+\.(?:js|sh|json|css|html|yml|md)\b/g))].filter(f => !DIRS.some(d => fs.existsSync(at(path.join(d, f)))));

test("every file CLAUDE.md names exists", () => {
  assert.ok(doc.match(/[\w./-]+\.js\b/g).length > 50); assert.deepEqual(noFile("see tests/unit/nope.test.js and core.js"), ["tests/unit/nope.test.js"]);
  assert.deepEqual(noFile(doc), []);
});
test("every npm script and function CLAUDE.md names exists", () => {
  const scripts = JSON.parse(fs.readFileSync(at("package.json"), "utf8")).scripts;
  assert.deepEqual([...doc.matchAll(/npm run (?:-s )?([\w:]+)/g)].map(m => m[1]).filter(s => !scripts[s]), []);
  const code = ["", "anki", "cli-lab", "tools"].flatMap(d => ls(d).filter(f => f.endsWith(".js")).map(f => fs.readFileSync(at(path.join(d, f)), "utf8"))).join("\n");
  const names = [...doc.matchAll(/`([a-z]+[A-Z]\w*)(?:\(\))?`/g)].map(m => m[1]).filter(n => n !== "toISOString"); assert.ok(names.length > 6, names.join());
  assert.deepEqual(names.filter(n => !new RegExp("\\b" + n + "\\b").test(code)), []);
});
test("the files CLAUDE.md calls identical are, and no identical file is missing from its list", () => {
  const listed = doc.match(/identical in anki\/ and cli-lab\/: ([^]*?)\. Edit/)[1].split(/,\s*/).sort();
  const same = ls("anki").filter(f => /\.(js|css)$/.test(f) && ls("cli-lab").includes(f) && fs.readFileSync(at("anki/" + f)).equals(fs.readFileSync(at("cli-lab/" + f)))).sort();
  assert.deepEqual(listed, same);
});
test("the README's screen table has the sizes in CLAUDE.md", () => {
  const sizes = t => [...t.matchAll(/^\|[^\n]*\| (\d+ x \d+) \| (\d+ x \d+) \|$/gm)].map(m => m[1] + " / " + m[2]), all = sizes(doc), readme = sizes(fs.readFileSync(at("README.md"), "utf8"));
  assert.equal(readme.length, 4); assert.deepEqual(readme.filter(x => !all.includes(x)), []);
});
