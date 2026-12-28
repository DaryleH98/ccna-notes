// End to end: the scenario exam on a phone, from start to review.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

test("scenario exam: 20 questions with topologies and exhibits, a full review, and no effect on the readiness gate", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  assert.match(await p.textContent("#exam"), /Scenario exam[\s\S]*Not counted toward the readiness gate/);
  await p.click('[data-start="scen"]');
  let topologies = 0;
  for (let n = 0; n < 20; n++) {
    await p.waitForSelector("#nextq");
    const info = await p.evaluate(() => { const c = EX.current, it = c.items[c.idx], q = BY_ID[it.id]; return { id: q.id, a: q.a, o: q.o.length, topo: !!q.topo, idx: c.idx }; });
    assert.equal(info.idx, n);
    assert.match(info.id, /^s[1-5]-/, "only scenario questions");
    if (info.topo) { topologies++; assert.equal(await p.locator(".qcard .exlabel").first().textContent(), "Topology"); }
    assert.ok(await env.overflow(p) <= 0, `question ${n + 1} is wider than the phone`);
    // the first 10 right, the rest wrong
    const pickIdx = n < 10 ? info.a : [...Array(info.o).keys()].filter(i => !info.a.includes(i)).slice(0, info.a.length);
    for (const oi of pickIdx) await p.click(`[data-oi="${oi}"]`);
    await p.click("#nextq");
  }
  assert.ok(topologies >= 10, `${topologies} of 20 showed a topology`);
  await p.waitForSelector(".score-hero");
  assert.match(await p.textContent(".score-hero"), /50% \(10 of 20\)/);
  // every question is in the review, with the method and a reason under each option
  assert.match(await p.textContent("#exam"), /Review: 10 missed of 20/);
  assert.equal(await p.locator("details.rev").count(), 20);
  assert.equal(await p.locator("details.rev.got").count(), 10); assert.equal(await p.locator("details.rev.miss").count(), 10);
  const first = p.locator("details.rev").first(); await first.locator(":scope > summary").click();
  assert.ok(await first.locator(".revopts .wo").count() >= 4, "a reason under every option");
  assert.match(await first.textContent(), /How to work it/);
  assert.ok(await env.overflow(p) <= 0);
  // the gate counts full mocks only
  await p.click("#tohome");
  assert.match(await p.textContent(".gatebox"), /No full mock yet/);
  assert.match(await p.textContent("table.hist"), /Scenario exam/);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
