// iPhone startup screens (tools/splash.js): iOS uses one only when its pixel size matches the screen exactly.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../..");
const size = f => { const b = fs.readFileSync(f); assert.equal(b.toString("ascii", 1, 4), "PNG", f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test("each start page lists a startup screen for every iPhone size, and each image is exactly that size", () => {
  const { SCREENS } = require("../../tools/splash.js");
  for (const [page, prefix] of [["index.html", ""], ["anki/index.html", "../"], ["cli-lab/index.html", "../"]]) {
    const s = fs.readFileSync(path.join(ROOT, page), "utf8"), head = s.slice(0, s.indexOf("</head>"));
    const links = [...head.matchAll(/<link rel="apple-touch-startup-image" media="screen and \(device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\) and \(orientation: portrait\)" href="([^"]+)">/g)];
    assert.equal(links.length, SCREENS.length, page);
    for (const [, w, h, r, href] of links) {
      assert.ok(href.startsWith(prefix + "splash/"), href);
      assert.deepEqual(size(path.join(ROOT, path.dirname(page), href)), [w * r, h * r], `${page}: ${href} is ${w}x${h} at ${r}x`);
    }
  }
});
