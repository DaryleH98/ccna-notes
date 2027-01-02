// The study apps open on the card: its question is on the first screen on the owner's phone, upright and sideways, and on
// the PC. Once the title and the course panel filled a phone held sideways.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

for (const app of ["anki/", "cli-lab/"]) test(`${app} opens on the card, and its numbers look like the other boxes`, async () => {
  for (const [width, height] of [[428, 746], [390, 844], [926, 428], [1897, 950], [1080, 1780]]) {
    const ctx = await env.phone({ viewport: { width, height } }), p = await ctx.newPage(); await p.goto(env.url + app);
    await p.evaluate(() => localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 30, exam: "2027-02-23", log: {}, daySet: true })));
    for (let i = 0; i < 2; i++) { await p.reload(); await p.waitForSelector("#stage .card .q"); await p.waitForTimeout(150);
      const r = await p.evaluate(() => ({ y: scrollY, bottom: document.querySelector("#stage .card .q").getBoundingClientRect().bottom, same: getComputedStyle(document.getElementById("newper")).backgroundColor === getComputedStyle(document.querySelector("#tracker input")).backgroundColor }));
      assert.equal(r.y, 0, `${width} opens at the top`); assert.ok(r.bottom < height, `${width}x${height}: the question ends at ${Math.round(r.bottom)}`); assert.ok(r.same, "the new cards box is styled"); }
    await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
  }
});

test("the command of the day is always a command", async () => {
  const ctx = await env.phone(), p = await ctx.newPage(); await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#cotd-go");
  const bad = await p.evaluate(() => { const out = new Set(); for (const done of [13, 30, 68]) for (let d = 0; d < 400; d++) { const it = commandOfDay(ITEMS, done, "day" + d, x => x.obj !== OFF && (x.kind === "type" || x.typed)); if (/^[\d./:\s]+$/.test(it.kind === "type" ? alts(it.ans)[0] : it.a)) out.add(it.a); } return [...out]; });
  assert.deepEqual(bad, []); assert.match(await p.evaluate(() => renderCotd.toString()), /x\.typed/);
  await ctx.close();
});
