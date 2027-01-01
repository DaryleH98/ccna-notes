// Every piece of text on every screen, measured against the box around it: every card, drill, exam question, misses topic
// and page, in every state it can be in, with the phone upright and sideways (tests/lib/edges.js does the measuring).
// A learner found an example's note touching its box; the older sweep only asked whether anything ran past the screen.
// The other two sizes are in edges-owner.test.js and edges-sideways.test.js, to stay inside GitHub's time limit for one file.
const test = require("node:test"), assert = require("node:assert/strict");
const { ready, sweep } = require("../lib/edges");
const getEnv = sweep("upright, the smallest in use", { width: 390, height: 844 });
test("the measuring itself: a note against its box, a line past the screen and two lines on top of each other are all found", async () => {
  const env = getEnv();
  const ctx = await env.phone(); await ready(ctx); const p = await ctx.newPage(); await p.goto(env.url + "misses.html");
  const out = await p.evaluate(() => { document.body.innerHTML = '<div class="bx" style="border:1px solid red;margin:20px"><p class="tight" style="margin:0">flush</p></div><div class="bx" style="border:1px solid red;margin:20px;padding:12px"><p class="fine" style="margin:0">fine</p></div><p class="long" style="overflow-wrap:normal;word-break:normal">' + "2001:0db8:".repeat(12) + '</p><p class="under" style="margin:0;height:0;line-height:20px">one</p><p class="over" style="margin:0;line-height:20px">two</p><table style="table-layout:fixed;width:60px"><tr><td class="cut" style="overflow-wrap:anywhere">sudo dhclient now</td></tr></table>'; return __edges(document.body).out.map(x => x.split(" | ").slice(0, 2).join(" | ")); });
  assert.deepEqual([...new Set(out)].sort(), ["overlaps other text | under in over", "past the screen | long in page", "touches the left edge | tight in bx", "word cut in two | cut in cut"]);
  await ctx.close();
});
