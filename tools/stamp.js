// Re-stamps the Anki app and CLI lab after a file changes: every name.js?v=HASH in index.html and sw.js gets the
// file's current SHA1 (first 8 hex digits), and the service worker VERSION changes so phones fetch the new copies.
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
  const versions = [...page.matchAll(/\?v=([0-9a-f]+)/g)].map(m => m[1]).join(",") + sha1(page);
  sw = sw.replace(/const VERSION = "([a-z-]+?)-[0-9a-f]+";/, (m, name) => `const VERSION = "${name}-${sha1(versions).slice(0, 10)}";`);
  fs.writeFileSync(path.join(dir, "sw.js"), sw);
  console.log(app, sw.match(/const VERSION = "([^"]+)"/)[1]);
}
