// Static checks on the files as deployed: links, offline asset lists, versions, manifests, day pages.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { ROOT } = require("../lib/load");

const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const exists = f => fs.existsSync(path.join(ROOT, f));
const DAY_FILES = fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f)).sort();
const HTML = ["index.html", "exam.html", "misses.html", ...DAY_FILES, "anki/index.html", "cli-lab/index.html"];
const dayNum = f => +f.slice(4, 6);

// every href/src in a page, with the page's folder, skipping external and script-built links
function links(file) {
  const s = read(file), dir = path.posix.dirname(file), out = [];
  for (const m of s.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const v = m[1];
    if (/^(https?:|mailto:|data:|javascript:|\$\{)/.test(v) || v.includes("${")) continue;
    out.push({ raw: v, dir });
  }
  return out;
}
const ids = s => [...s.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);

test("68 day pages, numbered 1 to 68 with no gaps", () => {
  assert.equal(DAY_FILES.length, 68);
  DAY_FILES.forEach((f, i) => assert.equal(dayNum(f), i + 1, f));
});

test("every local link and asset resolves, including #anchors", () => {
  const bad = [];
  for (const f of HTML) for (const { raw, dir } of links(f)) {
    const [p, hash] = raw.split("#"), clean = p.split("?")[0];
    const target = clean === "" ? f : path.posix.normalize(path.posix.join(dir, clean));
    const file = target.endsWith("/") || target === "." ? path.posix.join(target, "index.html") : exists(target) && fs.statSync(path.join(ROOT, target)).isDirectory() ? target + "/index.html" : target;
    if (file.startsWith("..") || !exists(file)) { bad.push(`${f}: ${raw}`); continue; }
    if (hash && file.endsWith(".html") && !ids(read(file)).includes(hash)) bad.push(`${f}: ${raw} (no id "${hash}")`);
  }
  assert.deepEqual(bad, []);
});

test("every page declares its icon, so browsers do not ask the site root for /favicon.ico", () => {
  const bad = HTML.filter(f => !/<link rel="icon"[^>]+href="[^"]+"/.test(read(f)));
  assert.deepEqual(bad, []);
});

test("no page has duplicate element ids", () => {
  const bad = [];
  for (const f of HTML) { const seen = new Set(); for (const i of ids(read(f))) { if (seen.has(i)) bad.push(`${f}: #${i}`); seen.add(i); } }
  assert.deepEqual(bad, []);
});

test("notes service worker precaches every page and script, and nothing missing", () => {
  const sw = read("sw.js"), assets = JSON.parse(sw.match(/const ASSETS = (\[[\s\S]*?\]);/)[1]);
  for (const a of assets) assert.ok(a === "./" || exists(a.split("?")[0]), `listed but missing: ${a}`);
  for (const f of ["index.html", "exam.html", "misses.html", ...DAY_FILES, "manifest.json", "apple-touch-icon.png", "icon-192.png", "icon-512.png"]) assert.ok(assets.includes(f), `not precached: ${f}`);
  for (const pg of ["index.html", "exam.html", "misses.html"]) for (const m of read(pg).matchAll(/src="([^"]+\?v=[^"]+)"/g)) assert.ok(assets.includes(m[1]), `${pg} loads ${m[1]}, which is not precached`);
});

test("notes home and exam page: every ?v= version matches the file, and the cache version changed with it", () => {
  const sha1 = f => crypto.createHash("sha1").update(fs.readFileSync(path.join(ROOT, f))).digest("hex");
  const stale = [];
  for (const pg of ["index.html", "exam.html", "misses.html"]) for (const m of read(pg).matchAll(/src="([^"?]+)\?v=([0-9a-f]+)"/g)) if (sha1(m[1]).slice(0, 8) !== m[2]) stale.push(`${pg}: ${m[1]}`);
  assert.deepEqual(stale, [], "run node tools/stamp.js");
  const sw = read("sw.js"), assets = JSON.parse(sw.match(/const ASSETS = (\[[\s\S]*?\]);/)[1]);
  const all = assets.filter(a => a !== "./").map(a => sha1(a.split("?")[0])).join("");
  assert.equal(sw.match(/const VERSION = '([^']+)'/)[1], "ccna-v2.0-" + crypto.createHash("sha1").update(all).digest("hex").slice(0, 10), "a cached file changed but the cache version did not: run node tools/stamp.js");
});

// the sub apps load scripts as name.js?v=HASH; the service worker precaches the same addresses
for (const app of ["anki", "cli-lab"]) {
  test(`${app}: page scripts and styles match the service worker list and exist`, () => {
    const page = read(`${app}/index.html`), sw = read(`${app}/sw.js`);
    const assets = JSON.parse(sw.match(/const ASSETS = (\[[^\]]*\]);/)[1]);
    const refs = [...page.matchAll(/(?:src|href)="([^"]+\?v=[^"]+)"/g)].map(m => m[1]);
    assert.ok(refs.length >= 5);
    for (const r of refs) { assert.ok(assets.includes(r), `page loads ${r} but the service worker caches something else`); assert.ok(exists(`${app}/${r.split("?")[0]}`), r); }
    for (const a of assets) if (a !== "./") assert.ok(exists(`${app}/${a.split("?")[0]}`), `cached but missing: ${a}`);
  });

  test(`${app}: every ?v= version matches the file's current contents`, () => {
    const page = read(`${app}/index.html`);
    const refs = [...page.matchAll(/(?:src|href)="([^"?]+)\?v=([0-9a-f]+)"/g)].map(m => ({ f: m[1], v: m[2] }));
    // find which hash the build used, from the files: sha256, sha1 or md5, first 8 hex digits
    const algos = ["sha256", "sha1", "md5"], hashOf = (algo, f) => crypto.createHash(algo).update(fs.readFileSync(path.join(ROOT, app, f))).digest("hex").slice(0, 8);
    const algo = algos.find(a => refs.filter(r => hashOf(a, r.f) === r.v).length >= refs.length / 2);
    assert.ok(algo, "could not tell which hash the build script used");
    const stale = refs.filter(r => hashOf(algo, r.f) !== r.v).map(r => `${r.f} (?v=${r.v}, contents are ${hashOf(algo, r.f)})`);
    assert.deepEqual(stale, [], "a file changed without its version: phones keep running the old copy from the offline cache");
  });
}

test("manifests are valid and their icons and start pages exist", () => {
  for (const m of ["manifest.json", "anki/manifest.json", "cli-lab/manifest.json"]) {
    const j = JSON.parse(read(m)), dir = path.posix.dirname(m);
    assert.ok(j.name && j.start_url && j.display, m);
    const start = path.posix.normalize(path.posix.join(dir, j.start_url.split("?")[0]));
    assert.ok(exists(start.endsWith("/") || start === "." ? path.posix.join(start, "index.html") : start), `${m}: start_url ${j.start_url}`);
    for (const ic of j.icons || []) assert.ok(exists(path.posix.normalize(path.posix.join(dir, ic.src))), `${m}: icon ${ic.src}`);
  }
});

test("icons are real PNGs of the stated sizes", () => {
  for (const [f, n] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]]) {
    const b = fs.readFileSync(path.join(ROOT, f));
    assert.equal(b.toString("ascii", 1, 4), "PNG", f);
    assert.equal(b.readUInt32BE(16), n, f + " width"); assert.equal(b.readUInt32BE(20), n, f + " height");
  }
});

test("each day page is consistent: number, title, pager, footer, install tags", () => {
  const bad = [], index = read("index.html");
  for (const f of DAY_FILES) {
    const n = dayNum(f), s = read(f), pager = s.match(/<nav class="pager">([\s\S]*?)<\/nav>/g) || [];
    if (!s.includes(`data-day="${n}"`)) bad.push(`${f}: body data-day`);
    if (!new RegExp(`<p class="kicker">Day ${n} · `).test(s)) bad.push(`${f}: kicker`);
    if (!s.includes(`day ${n} of 68.`)) bad.push(`${f}: footer`);
    if (pager.length !== 2) bad.push(`${f}: expected a pager at top and bottom`);
    const prev = n > 1 ? DAY_FILES[n - 2] : null, next = n < 68 ? DAY_FILES[n] : null;
    for (const p of pager) {
      if (prev && !p.includes(`href="${prev}"`)) bad.push(`${f}: pager prev`);
      if (next && !p.includes(`href="${next}"`)) bad.push(`${f}: pager next`);
      if (!p.includes('href="index.html"')) bad.push(`${f}: pager home`);
    }
    if (!s.includes('rel="manifest"') || !s.includes("serviceWorker.register('sw.js')") || !s.includes("viewport-fit=cover")) bad.push(`${f}: install tags`);
    if (!index.includes(`href="${f}"`)) bad.push(`${f}: not linked from the home page`);
    if (/v1\.1 study notes|day \d+ of 63/.test(s)) bad.push(`${f}: v1.1 leftover`);
  }
  assert.deepEqual(bad, []);
});

test("knowledge checks are well formed and the home page counts match", () => {
  const bad = [], index = read("index.html");
  for (const f of DAY_FILES) {
    const n = dayNum(f), s = read(f), qs = s.split('<div class="q" ').slice(1);
    const want = +(index.match(new RegExp(`data-day="${n}" data-n="(\\d+)"`)) || [])[1];
    if (qs.length !== want) bad.push(`${f}: ${qs.length} questions, home page says ${want}`);
    qs.forEach((q, i) => {
      const a = q.match(/data-a="([\d,]+)"/)[1].split(",").map(Number), multi = +q.match(/data-multi="(\d+)"/)[1];
      const opts = (q.split(/<div class="why"/)[0].match(/class="opt"/g) || []).length;
      if (a.some(x => x >= opts)) bad.push(`${f} q${i + 1}: answer out of range`);
      if (multi ? multi !== a.length : a.length !== 1) bad.push(`${f} q${i + 1}: data-multi ${multi} vs ${a.length} answers`);
      if (multi && !q.includes('class="check"')) bad.push(`${f} q${i + 1}: multi answer without a Check button`);
      if (!q.includes('class="why" hidden')) bad.push(`${f} q${i + 1}: explanation missing or not hidden`);
      if (!/<span class="qn">\d+\.<\/span>/.test(q)) bad.push(`${f} q${i + 1}: number`);
    });
    const tasks = [...s.matchAll(/data-task="(\d+)"/g)].map(m => +m[1]);
    // a step added later takes the next free number, wherever it stands, so the ticks already saved stay with their steps
    if (tasks.slice().sort((a, b) => a - b).some((t, i) => t !== i)) bad.push(`${f}: lab task numbers ${tasks}`);
  }
  assert.deepEqual(bad, []);
});

test("Day 13 subnet chart values are right", () => {
  const s = read("day-13-subnetting-part-1.html"), t = s.match(/<table class="subnet">([\s\S]*?)<\/table>/)[1];
  const rows = [...t.matchAll(/<tr><th>([^<]+)<\/th>(.*?)<\/tr>/g)].map(m => [m[1], [...m[2].matchAll(/<td>([^<]+)<\/td>/g)].map(x => x[1])]);
  assert.deepEqual(rows.map(r => r[0]), ["Block size", "Mask octet", "4th octet", "3rd octet", "2nd octet"]);
  for (let i = 0; i < 8; i++) {
    const bits = i + 1, block = 2 ** (8 - bits), mask = 256 - block;
    assert.equal(+rows[0][1][i], block); assert.equal(+rows[1][1][i], mask);
    assert.equal(rows[2][1][i], "/" + (24 + bits)); assert.equal(rows[3][1][i], "/" + (16 + bits)); assert.equal(rows[4][1][i], "/" + (8 + bits));
  }
});

test("pages credit the original author without a tip link", () => {
  const pages = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f)), bad = [];
  for (const f of pages) {
    const s = read(f), m = f.match(/^day-(\d\d)-/);
    if (/venmo/i.test(s)) bad.push(`${f}: still has the tip link`);
    if (m && +m[1] <= 63 && !/Original notes by @waisghaussi\./.test(s)) bad.push(`${f}: no credit`);
    if (m && +m[1] > 63 && !/Layout from the original notes by @waisghaussi\./.test(s)) bad.push(`${f}: no layout credit`);
  }
  for (const f of ["index.html", "exam.html", "misses.html"]) if (!/Days 1 to 63 are based on the original notes by @waisghaussi\./.test(read(f))) bad.push(`${f}: no credit`);
  assert.deepEqual(bad, []);
  assert.ok(!/venmo/i.test(read("README.md")));
});

test("README keeps the credit to the original author", () => {
  const r = read("README.md");
  assert.match(r, /Jeremy's IT Lab/); assert.match(r, /@waisghaussi/);
});

test("every script the site serves parses (a stray // in a one line function once broke the Anki app)", () => {
  const vm = require("vm"), files = [];
  const walk = d => { for (const f of fs.readdirSync(path.join(ROOT, d))) { const rel = path.join(d, f);
    if (/^(node_modules|tests|tools|\.git|\.github)$/.test(f)) continue;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel); else if (/\.js$/.test(f)) files.push(rel); } };
  walk("");
  assert.ok(files.length > 20 && files.includes(path.join("anki", "app.js")));
  const bad = files.filter(f => { try { new vm.Script(fs.readFileSync(path.join(ROOT, f), "utf8"), { filename: f }); return false; } catch (e) { return true; } });
  assert.deepEqual(bad, []);
});
