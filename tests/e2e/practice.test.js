// End to end: practice by topic, from choosing topics to practicing only what was missed, and what it must never touch
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");
let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const KEEP = JSON.stringify({ history: [{ kind: "mock", at: 1700000000000, right: 90, total: 100, pct: 90, dom: { 1: { right: 9, total: 10, pct: 90 } }, revisit: [], minutes: 90 }], seen: { "q1-1": 2 } });
const open = async (opts = {}) => { const ctx = await env.phone(opts), p = await ctx.newPage();
  await p.addInitScript(k => { if (!localStorage.getItem("ccna_exam_v1")) { localStorage.setItem("ccna_exam_v1", k); localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 33, daySet: true })); } }, KEEP);
  await p.goto(env.url + "exam.html"); await p.waitForSelector("#pracgo"); return { ctx, p }; };
const now = p => p.evaluate(() => { const c = PR.cur, q = BY_ID[c.items[c.idx].id]; return { id: q.id, a: q.a, n: q.o.length, day: q.day, idx: c.idx, len: c.items.length }; });
async function give(p, right) { const q = await now(p), wrong = [...Array(q.n).keys()].filter(i => !q.a.includes(i)).concat(q.a).slice(0, q.a.length);
  for (const oi of right ? q.a : wrong) await p.click(`[data-oi="${oi}"]`); await p.click("#nextq"); await p.waitForSelector("#pracfb"); return q; }

for (const [name, viewport] of [["iPhone", { width: 428, height: 746 }], ["iPhone sideways", { width: 926, height: 428 }], ["PC", { width: 1897, height: 950 }], ["upright PC screen", { width: 1080, height: 1780 }]]) test(`a whole practice, and then only what was missed: ${name}`, async () => {
  const { ctx, p } = await open({ viewport }), fits = async w => assert.ok(await env.overflow(p) <= 0, w + " fits the screen");
  const gateWas = await p.innerText(".gatebox"), examWas = await p.evaluate(() => localStorage.getItem("ccna_exam_v1"));
  await p.click('[data-pt="ospf"]'); await p.click('[data-pt="ipv6"]'); await p.click('[data-pn="10"]'); await fits("the choices");
  await p.click("#pracgo"); await p.waitForSelector(".qcard.practice");
  assert.equal(await p.locator("#clock").count(), 0, "no timer"); assert.ok(await p.isDisabled("#nextq")); assert.equal(await p.locator("#pracfb").count(), 0);
  const missed = [], seen = [];
  for (let k = 0; k < 10; k++) {
    const q = await give(p, k >= 3); seen.push(q.id); if (k < 3) missed.push(q.id);
    assert.ok((q.day >= 26 && q.day <= 28) || (q.day >= 31 && q.day <= 33), "day " + q.day);
    const said = await p.innerText("#pracfb"); assert.match(said, k < 3 ? /^✗ Wrong/ : /^✓ Right/);
    assert.ok(said.includes(await p.evaluate(id => { const e = document.createElement("p"); e.innerHTML = BY_ID[id].why; return e.textContent.slice(0, 30); }, q.id)), "the explanation is there before Next");
    assert.equal(await p.locator(".opt.wrong").count() > 0, k < 3); assert.equal(await p.locator(".opt:not([disabled])").count(), 0, "an answer is final");
    if (k < 4) { await fits("the explanation"); const top = await p.$eval("#pracfb", e => e.getBoundingClientRect().top); assert.ok(top < viewport.height, `right or wrong is in view (${top})`);
      const [fb, nx] = await p.evaluate(() => ["#pracfb", "#nextq"].map(s => document.querySelector(s).getBoundingClientRect())); if (nx.bottom - fb.top < viewport.height - 20) assert.ok(nx.bottom <= viewport.height + 1, `Next is in view (${nx.bottom})`); }
    await p.click("#nextq");
  }
  await p.waitForSelector("#pracmiss"); await fits("the score"); assert.ok(await p.$$eval(".dbar .dl b", l => l.every(e => e.getClientRects().length === 1)), "a percentage stays on one line"); assert.match(await p.innerText(".score-hero"), /70% \(7 of 10\)/);
  const rows = await p.$$eval(".dbar .muted", l => l.map(e => e.textContent.match(/\d+/g).map(Number))); assert.deepEqual([rows.reduce((t, r) => t + r[0], 0), rows.reduce((t, r) => t + r[1], 0)], [7, 10], "the topics add up");
  await p.click("#pracmiss"); assert.deepEqual((await p.evaluate(() => PR.cur.items.map(i => i.id))).sort(), missed.slice().sort(), "only the missed ones");
  for (let k = 0; k < 3; k++) { await give(p, k > 0); await p.click("#nextq"); }
  await p.click("#tohome"); assert.match(await p.innerText("#pracsay"), /1 missed last time/);
  await p.click("#pracgo"); const next = await p.evaluate(() => PR.cur.items.map(i => i.id));
  assert.ok(missed.includes(next[0]), "the one still missed comes first"); assert.ok(next.slice(1).every(id => !seen.includes(id)), "then ones not seen yet");
  await p.click("#endx"); assert.equal(await p.innerText(".gatebox"), gateWas); assert.equal(await p.evaluate(() => localStorage.getItem("ccna_exam_v1")), examWas, "the exam record is untouched");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("a topic with fewer questions says so and uses what it has; the choices are remembered; all days replaces topics", async () => {
  const { ctx, p } = await open();
  await p.click('[data-pt="subnet"]'); await p.click('[data-pn="100"]');
  const have = await p.evaluate(() => EXAM_BANK.filter(q => q.day >= 13 && q.day <= 15).length);
  assert.ok((await p.innerText("#pracsay")).startsWith(`Only ${have} questions here, so you get ${have}, not 100.`));
  await p.reload(); await p.waitForSelector("#pracgo"); assert.equal(await p.getAttribute('[data-pt="subnet"]', "aria-pressed"), "true"); assert.equal(await p.getAttribute('[data-pn="100"]', "aria-pressed"), "true");
  await p.click("#pracgo"); assert.equal((await now(p)).len, have); await p.click("#endx");
  await p.click('[data-pt="all"]'); assert.equal(await p.getAttribute('[data-pt="subnet"]', "aria-pressed"), "false");
  await p.click('[data-pt="stp"]'); assert.equal(await p.getAttribute('[data-pt="all"]', "aria-pressed"), "false");
  await p.click('[data-pt="stp"]'); assert.equal(await p.getAttribute('[data-pt="all"]', "aria-pressed"), "true", "no topic means all days");
  await ctx.close();
});

test("leave and resume: closed after an answer, left by the button, and a new start asks first", async () => {
  const { ctx, p } = await open(); await p.click("#pracgo"); await give(p, true); await p.click("#nextq"); const q = await give(p, false);
  await p.reload(); await p.waitForSelector(".qcard.practice"); assert.equal((await now(p)).id, q.id); assert.match(await p.innerText("#pracfb"), /Wrong/, "the explanation you were reading is still there");
  await p.click("#nextq"); const third = await now(p); await p.click("#endx"); assert.match(await p.innerText(".praccont"), /question 3 of 20/);
  await p.reload(); await p.waitForSelector("#praccont"); assert.equal(await p.locator(".qcard").count(), 0, "left on purpose: the page opens on its home");
  let asked = ""; p.once("dialog", d => { asked = d.message(); d.dismiss(); }); await p.click("#pracgo"); assert.match(asked, /question 3 of 20/); assert.equal(await p.locator(".qcard").count(), 0);
  await p.click("#praccont"); assert.equal((await now(p)).id, third.id);
  await p.click("#endx"); p.once("dialog", d => d.accept()); await p.click("#pracgo"); const n = await now(p); assert.equal(n.idx, 0); assert.equal(n.id, q.id, "the missed one leads the new practice");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("a mock leaves out what was just practiced, and a practice score never reaches the gate", async () => {
  const { ctx, p } = await open(); await p.click('[data-pt="ospf"]'); await p.click('[data-pn="10"]'); await p.click("#pracgo");
  const done = []; for (let k = 0; k < 10; k++) { done.push((await give(p, true)).id); await p.click("#nextq"); } await p.click("#tohome");
  const gateWas = await p.innerText(".gatebox");
  for (let k = 0; k < 5; k++) { const ids = await p.evaluate(() => { EX.current = null; start("mock"); return EX.current.items.map(i => i.id); }); assert.equal(ids.length, 100); assert.deepEqual(ids.filter(id => done.includes(id)), [], "not in the mock"); }
  await p.evaluate(() => { EX.current = null; saveEx(); view = "home"; render(); }); assert.equal(await p.innerText(".gatebox"), gateWas);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("on a keyboard: a letter picks, Enter checks, Enter goes on", async () => {
  const { ctx, p } = await open({ viewport: { width: 1897, height: 950 }, hasTouch: false, isMobile: false }); await p.click("#pracgo");
  const need = (await now(p)).a.length; for (const k of "abc".slice(0, need)) await p.keyboard.press(k);
  await p.keyboard.press("Enter"); await p.waitForSelector("#pracfb"); await p.keyboard.press("Enter"); assert.equal((await now(p)).idx, 1); await ctx.close();
});

test("two tabs, a damaged record and the backup", async () => {
  const { ctx, p } = await open(); await p.click("#pracgo"); const b = await ctx.newPage(); await b.goto(env.url + "exam.html"); await b.waitForSelector(".qcard.practice");
  await give(p, true); await p.click("#nextq"); await b.waitForFunction(() => PR.cur && PR.cur.idx === 1); await give(b, true); await b.click("#nextq");
  assert.equal(await b.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("ccna_practice_v1")).past).length), 2, "neither tab writes over the other"); await b.close();
  assert.ok(await p.evaluate(() => "ccna_practice_v1" in backupAll().data), "the backup holds it");
  for (const bad of ['{"cur":{"items":[{"id":"gone","order":[0]}],"idx":0},"past":[],"topics":"x","n":7}', '{"cur":{"items":[]},"last":5}', "not json"]) {
    await p.evaluate(v => localStorage.setItem("ccna_practice_v1", v), bad); await p.reload(); await p.waitForSelector("#pracgo"); assert.equal(await p.locator("#praccont").count(), 0); }
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
