// A command's comment hidden past the right edge of a phone teaches nothing: the owner saw Day 33's route labels cut off.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { setup } = require("../lib/browser");
let env; test.before(async () => { env = await setup(); }); test.after(async () => { await env.close(); });

test("notes: at 428 wide, no command block with a comment needs a sideways swipe", async () => {
  const files = fs.readdirSync(path.join(__dirname, "../..")).filter(f => /^day-\d\d-.*\.html$/.test(f)), bad = []; let seen = 0;
  await Promise.all([0, 1, 2, 3].map(async k => {
    const c = await env.browser.newContext({ viewport: { width: 428, height: 746 }, hasTouch: true }), p = await c.newPage();
    for (const f of files.filter((_, i) => i % 4 === k)) {
      await p.goto(env.url + f);
      const r = await p.evaluate(async () => { document.querySelectorAll("#notes details, #lab details").forEach(d => d.open = true); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => setTimeout(r, 60)));
        return [...document.querySelectorAll("#notes pre, #lab pre")].filter(e => e.clientWidth && /(^|\s)! \S/m.test(e.textContent)).map(e => [e.scrollWidth - e.clientWidth, e.textContent.trim().slice(0, 60)]); });
      seen += r.length; for (const [over, t] of r) if (over > 2) bad.push(`${f}: ${over}px past the edge: ${t}`);
    }
    await c.close();
  }));
  assert.ok(seen > 40, `checked ${seen} blocks with comments`);
  assert.deepEqual(bad, [], 'put the comment on its own line above its command; give a block with a long line class="wl"');
});
