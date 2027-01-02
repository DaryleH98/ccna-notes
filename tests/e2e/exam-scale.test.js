// End to end: the size of an exam question on the screens it is taken on. On a PC a short question once stretched 1,700 pixels wide with Next
// at the far edge, a phone held sideways showed the page title instead of the choices, and the last tap left a choice looking picked.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

for (const [name, viewport] of [["phone", { width: 428, height: 746 }], ["phone held sideways", { width: 926, height: 428 }], ["PC", { width: 1897, height: 950 }], ["upright PC screen", { width: 1057, height: 1790 }]]) test(`a diagnostic question is well sized: ${name}`, async () => {
  const ctx = await env.phone({ viewport }), p = await ctx.newPage(); await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  // a plain question with short choices, in the diagnostic
  const box = async sel => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });
  await p.click('[data-start="diag"]'); await p.waitForSelector(".qcard");
  await p.evaluate(() => { const c = EX.current, q = Object.values(BY_ID).find(q => (!q.type || q.type === "mc") && !q.x && !q.topo && q.o.length === 4 && q.a.length === 1 && q.q.length < 60 && q.o.every(o => o.length < 25)); c.items[0] = { id: q.id, order: [0, 1, 2, 3] }; render(); });
  assert.equal(await p.isVisible(".hero"), false, "no page title over a question");
  const card = await box(".qcard"), next = await box("#nextq"), last = await box(".opts .opt:last-child"), end = await box("#endx");
  assert.ok(card.w <= 1080, `the card is ${card.w} wide`); assert.ok(next.b <= viewport.height, `Next ends at ${next.b} of ${viewport.height}, without scrolling`); assert.ok(last.b <= next.t, "nothing behind Next");
  assert.ok(end.h >= 44 && next.h >= 38, `End exam is ${end.h} high, Next ${next.h}`);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("on a phone no choice looks picked until you tap it", async () => {
  const ctx = await env.phone({}), p = await ctx.newPage(); await p.goto(env.url + "exam.html"); await p.click('[data-start="diag"]'); await p.waitForSelector(".qcard");
  await p.evaluate(() => { const c = EX.current, q = Object.values(BY_ID).find(q => (!q.type || q.type === "mc") && !q.x && !q.topo && q.a.length === 1); c.items[0] = { id: q.id, order: q.o.map((_, i) => i) }; render(); });
  await p.hover(".opt"); const border = () => p.$$eval(".opt", l => l.slice(0, 2).map(e => getComputedStyle(e).borderTopColor));
  let [a, b] = await border(); assert.equal(a, b, "the one under the last tap looks like the others");
  await p.click(".opt"); [a, b] = await border(); assert.notEqual(a, b, "a tapped one is marked");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("the misses drill's questions are sized the same way, and no choice looks picked there or in a knowledge check", async () => {
  for (const [width, height] of [[428, 746], [926, 428], [1897, 950]]) {
    const ctx = await env.phone({ viewport: { width, height } }), p = await ctx.newPage(); await p.goto(env.url + "misses.html"); await p.waitForSelector("main section");
    const bad = await p.evaluate(() => { const out = []; let n = 0; for (const tp of MISS_TOPICS) { const q = tp.gen(Math.random); if (!q) continue; cur = { tp, q, order: [0, 1, 2, 3], hint: false, picks: [], sure: null }; ses = [tp]; ses.results = []; at = 0; view = "q"; render(); n++;
      const c = document.querySelector(".mq"); if (getComputedStyle(document.querySelector(".hero")).display !== "none") out.push("title over the question"); if (!c.querySelector(".two") && c.getBoundingClientRect().width > 1080) out.push(tp.id + " too wide"); if (document.documentElement.scrollWidth > innerWidth) out.push(tp.id + " sideways"); }
      return n > 25 ? [...new Set(out)] : ["only " + n]; });
    assert.deepEqual(bad, [], `${width} wide`);
    if (width === 428) for (const u of ["misses.html", "day-32-ipv6-part-2.html"]) { if (u !== "misses.html") await p.goto(env.url + u);
      const sel = u === "misses.html" ? ".mopt" : ".opt"; await p.locator(sel).first().hover(); const [a, b] = await p.$$eval(sel, l => l.slice(0, 2).map(e => getComputedStyle(e).borderTopColor)); assert.equal(a, b, u); }
    await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
  }
});
