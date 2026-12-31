// Re-stamps the Anki app and CLI lab after a file changes: every name.js?v=HASH in index.html and sw.js gets the
// file's current SHA1 (first 8 hex digits), and the service worker VERSION changes so phones fetch the new copies.
// The notes app (index.html, exam.html, the day pages and their scripts) is stamped the same way, and its service worker's
// ASSETS list is rebuilt from the files, so a new page or script is never left out of the offline cache.
// Run: node tools/stamp.js   (tests/unit/static.test.js fails if this was forgotten)
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOT = path.resolve(__dirname, "..");
const sha1 = b => crypto.createHash("sha1").update(b).digest("hex");
for (const app of ["anki", "cli-lab"]) {
  const dir = path.join(ROOT, app), stamp = f => sha1(fs.readFileSync(path.join(dir, f))).slice(0, 8);
  const fix = s => s.replace(/([\w.-]+\.(?:js|css))\?v=[0-9a-f]+/g, (m, f) => `${f}?v=${stamp(f)}`);
  const page = fix(fs.readFileSync(path.join(dir, "index.html"), "utf8"));
  fs.writeFileSync(path.join(dir, "index.html"), page);
  let sw = fix(fs.readFileSync(path.join(dir, "sw.js"), "utf8"));
  // the offline list is rebuilt from what the page loads, so a new script is never left out
  const refs = [...page.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css)\?v=[0-9a-f]+)"/g)].map(m => m[1]);
  sw = sw.replace(/const ASSETS = \[[^\]]*\];/, "const ASSETS = " + JSON.stringify(["./", "index.html", ...refs, "manifest.json"]) + ";");
  const versions = [...page.matchAll(/\?v=([0-9a-f]+)/g)].map(m => m[1]).join(",") + sha1(page);
  sw = sw.replace(/const VERSION = "([a-z-]+?)-[0-9a-f]+";/, (m, name) => `const VERSION = "${name}-${sha1(versions).slice(0, 10)}";`);
  fs.writeFileSync(path.join(dir, "sw.js"), sw);
  console.log(app, sw.match(/const VERSION = "([^"]+)"/)[1]);
}

// the notes app at the root
{
  const stampOf = f => sha1(fs.readFileSync(path.join(ROOT, f))).slice(0, 8);
  const fix = s => s.replace(/((?:anki\/|cli-lab\/)?[\w.-]+\.(?:js|css))\?v=[0-9a-f]+/g, (m, f) => `${f}?v=${stampOf(f)}`);
  const pages = ["index.html", "exam.html", "misses.html"], refs = new Set();
  const dayPages = fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f));
  for (const pg of [...pages, ...dayPages]) {
    const s = fix(fs.readFileSync(path.join(ROOT, pg), "utf8"));
    fs.writeFileSync(path.join(ROOT, pg), s);
    for (const m of s.matchAll(/src="([^"]+\?v=[0-9a-f]+)"/g)) refs.add(m[1]);
  }
  const days = fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f)).sort();
  const assets = ["./", ...days, ...pages, ...[...refs].sort(), "manifest.json", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];
  const all = assets.filter(a => a !== "./").map(a => sha1(fs.readFileSync(path.join(ROOT, a.split("?")[0])))).join("");
  let sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  sw = sw.replace(/const ASSETS = \[[\s\S]*?\];/, "const ASSETS = " + JSON.stringify(assets, null, 1) + ";");
  sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = 'ccna-v2.0-${sha1(all).slice(0, 10)}';`);
  fs.writeFileSync(path.join(ROOT, "sw.js"), sw);
  console.log("notes", sw.match(/const VERSION = '([^']+)'/)[1], assets.length, "files cached");
}
