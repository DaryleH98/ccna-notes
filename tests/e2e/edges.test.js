// Every piece of text on every screen, measured against the box around it: every card, drill, exam question, misses topic
// and page, in every state it can be in, with the phone upright and sideways (tests/lib/edges.js does the measuring).
// A learner found an example's note touching its box; the older sweep only asked whether anything ran past the screen.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser"), { JOBS, ready } = require("../lib/edges");
let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
// the fewest states each part must have looked at: a check that matched nothing proves nothing
const FLOOR = { notes: 68, home: 3, misses: 150, exam: 1000, cli: 1500, anki: 2200 };
// these may scroll sideways, because each shows that it does (an edge shadow, or the line "Swipe sideways")
const SCROLLS = new Set(["wide", "term", "out", "exhibit", "devex-t"]);
for (const [name, size] of [["upright, the smallest in use", { width: 390, height: 844 }], ["upright, the owner's", { width: 428, height: 926 }], ["sideways, the owner's", { width: 926, height: 428 }]]) for (const job of Object.keys(JOBS)) {
  test(`${job}, phone ${name}: no text touches or leaves its box, runs off the screen or lies on other text`, async () => {
    const ctx = await env.phone({ viewport: size }); await ready(ctx); const p = await ctx.newPage(); p.on("dialog", d => d.accept());
    const res = await JOBS[job](p, env.url, [0, 1]), bad = {};
    assert.ok(res.length >= FLOOR[job] && res.reduce((n, [, r]) => n + r.n, 0) > 400, `looked at ${res.length} states`);
    for (const [where, r] of res) { for (const o of r.out) { const k = o.split(" | ").slice(0, 2).join(" | "); bad[k] = bad[k] || `${where}: ${o.split(" | ")[2]}`; } for (const h of r.hidden) if (!SCROLLS.has(h)) bad[`scrolls sideways with nothing to say so | ${h}`] = where; }
    assert.deepEqual(bad, {});
    await ctx.close();
  });
}
test("the measuring itself: a note against its box, a line past the screen and two lines on top of each other are all found", async () => {
  const ctx = await env.phone(); await ready(ctx); const p = await ctx.newPage(); await p.goto(env.url + "misses.html");
  const out = await p.evaluate(() => { document.body.innerHTML = '<div class="bx" style="border:1px solid red;margin:20px"><p class="tight" style="margin:0">flush</p></div><div class="bx" style="border:1px solid red;margin:20px;padding:12px"><p class="fine" style="margin:0">fine</p></div><p class="long" style="overflow-wrap:normal;word-break:normal">' + "2001:0db8:".repeat(12) + '</p><p class="under" style="margin:0;height:0;line-height:20px">one</p><p class="over" style="margin:0;line-height:20px">two</p>'; return __edges(document.body).out.map(x => x.split(" | ").slice(0, 2).join(" | ")); });
  assert.deepEqual([...new Set(out)].sort(), ["overlaps other text | under in over", "past the screen | long in page", "touches the left edge | tight in bx"]);
  await ctx.close();
});
