// The CLI lab on a PC: every typed drill, first command to last, with ? and a wrong line at the prompts. The question and the
// prompt are both on the screen at every step. The owner had to zoom out to 75% and scroll up after each long output.
// One test file per window size: a file has 180 seconds on GitHub, and webkit is about three times slower than this machine.
const { setup } = require("./browser");
function drillWalk(width, height) {
  const test = require("node:test"), assert = require("node:assert/strict");
  let env;
  test.before(async () => { env = await setup(); });
  test.after(async () => { await env.close(); });
  const open = async (width, height) => { const ctx = await env.phone({ viewport: { width, height }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined }), p = await ctx.newPage(); await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card"); await p.evaluate(() => document.fonts.ready); return { ctx, p }; };
  test(`every typed drill at ${width} x ${height}: question and prompt stay on the screen from the first command to the last`, async () => {
  const { ctx, p } = await open(width, height);
  const r = await p.evaluate(() => { const bad = {}, n = { drills: 0, looks: 0 };
    for (const it of ITEMS) { if (!needsTyping(it)) continue; n.drills++; practice(it);
      const nav = document.querySelector("#appnav").getBoundingClientRect().bottom, look = w => { n.looks++; const q = document.querySelector("#stage .q").getBoundingClientRect(), c = document.querySelector("#cmdform, .finish").getBoundingClientRect(); if (q.top < nav - 1) bad[it.kind + ": question hidden"] = [it.id, w, q.top]; if (c.bottom > innerHeight + 1 || c.top < nav) bad[it.kind + ": prompt or buttons hidden"] = [it.id, w, c.bottom]; };
      if (it.kind === "fault") { if (document.querySelector(".opts").getBoundingClientRect().bottom > innerHeight) bad["fault: options hidden"] = it.id; pickFault((it.c + 1) % it.o.length); }
      look("start"); for (let g = 0; g < 60 && !run.done; g++) { askHelp("?"); look("? " + run.step); if (!g) { submitLine("zzz"); look("wrong"); } submitLine(sampleOf(alts(steps(it)[run.step][1])[0])); look("line " + run.step); }
    } return { n, bad }; });
  assert.ok(r.n.drills > 400 && r.n.looks > 2500, JSON.stringify(r.n)); assert.deepEqual(r.bad, {});
  await ctx.close();
});
  return open;
}
module.exports = { drillWalk };
