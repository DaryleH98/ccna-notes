// The sweep of edges.test.js on the owner's third PC screen, which stands upright (1080 x 1920, less the browser's own bars).
const test = require("node:test"), assert = require("node:assert/strict");
const getEnv = require("../lib/edges").sweep("upright, the owner's", { width: 1080, height: 1780 }, true);
test("every kind of page uses the width of each of the owner's PC screens", async () => {
  const env = getEnv();
  for (const [width, height, least] of [[1080, 1780, 1040], [1920, 950, 1400]]) {
    const ctx = await env.phone({ viewport: { width, height }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined }), p = await ctx.newPage();
    for (const u of ["", "anki/", "cli-lab/", "exam.html", "misses.html", "day-29-first-hop-redundancy-protocols.html"]) {
      await p.goto(env.url + u); const r = await p.evaluate(() => ({ w: document.querySelector(".wrap").getBoundingClientRect().width, over: document.documentElement.scrollWidth - innerWidth }));
      assert.ok(r.w >= least && r.over <= 0, `${u || "home"} at ${width}: ${r.w} wide, ${r.over} past the edge`);
    }
    await ctx.close();
  }
});

test("CLI lab: on a wide screen the task is on the left and the terminal beside it, with little left empty; upright they stack", async () => {
  const env = getEnv();
  for (const [width, height, side] of [[1920, 950, true], [1080, 1780, false]]) {
    const ctx = await env.phone({ viewport: { width, height }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined }), p = await ctx.newPage();
    await p.goto(env.url + "cli-lab/?lab=d32"); await p.waitForSelector("#cmdform");
    const box = q => p.$eval(q, e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
    const see = async (a, b) => { const x = await box(a), y = await box(b); if (side) assert.ok(y.l > x.r && y.t < x.b, `${b} beside ${a}`); else assert.ok(y.t >= x.b, `${b} under ${a}`); };
    await see("#stage .topobox", "#cmdform"); const w = await box("#stage .card"); if (side) assert.ok(w.r - w.l > width * .9, `the card is ${w.r - w.l} wide`);
    if (side) {   // long output scrolls in its own box: the task and the prompt stay in one window, at 100% zoom
      const at = await p.evaluate(() => { document.querySelector("#term").append("\nshow output".repeat(120)); document.querySelector("#stage").scrollIntoView(); const r = q => document.querySelector(q).getBoundingClientRect(); return { top: r("#stage .q").top, nav: r("#appnav").bottom, form: r("#cmdform").bottom, h: innerHeight }; });
      assert.ok(at.top > at.nav && at.form < at.h, JSON.stringify(at));
    }
    await p.evaluate(() => practice(ITEMS.find(i => i.kind === "output" && i.x && i.x.length > 300))); await see("#stage pre.out", "#stage .opts");
    await ctx.close();
  }
});
