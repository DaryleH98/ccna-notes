// End to end: progress survives the app being open in two tabs or windows, Undo in Cram, and browser shortcuts.
// Each case lost or changed saved progress once.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const two = async (page, sel) => { const ctx = await env.phone(), a = await ctx.newPage(), b = await ctx.newPage(); for (const p of [a, b]) { await p.goto(env.url + page); await p.waitForSelector(sel); } return { ctx, a, b }; };
const saved = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}"), k);
const rate = async (p, n) => { for (let i = 0; i < n; i++) { await p.click("#show"); await p.click('[data-r="3"]'); } };
const allDays = p => p.evaluate(() => document.querySelector('[data-q="all"]').click());
const ends = async ctx => { await ctx.close(); assert.deepEqual(env.problems.splice(0), []); };

test("Anki in two tabs: what one saved is kept when the other rates, and the other moves on", async () => {
  const { ctx, a, b } = await two("anki/", "#stage .card");
  await allDays(a); await b.reload(); await b.waitForSelector("#show"); await rate(b, 3);
  const three = Object.keys((await saved(b, "ccna_anki_v1")).cards); assert.equal(three.length, 3);
  await a.waitForFunction(() => Object.keys(ST.cards).length === 3);
  assert.ok(await a.evaluate(ids => cur && !ids.includes(cur.id) && !queue.some(c => ids.includes(c.id)), three), "the cards done there are not asked again here");
  await rate(a, 1);
  const s = await saved(a, "ccna_anki_v1"); assert.equal(Object.keys(s.cards).length, 4); assert.equal(Object.values(s.newLog)[0], 4, "the new cards a day count both tabs");
  await ends(ctx);
});

test("CLI lab in two tabs: both drills are kept, and text being typed is not wiped", async () => {
  const { ctx, a, b } = await two("cli-lab/", "#undo");
  const ids = await a.evaluate(() => { const t = ITEMS.filter(i => i.kind === "type").slice(0, 2); return t.map(i => i.id); });
  for (const [p, i] of [[a, 0], [b, 1]]) await p.evaluate(id => { queue.unshift(ITEMS.find(x => x.id === id)); next(); }, ids[i]);
  await a.evaluate(() => { run.lines.push(["typed"]); }); const cur = await a.evaluate(() => cur.id);
  await b.evaluate(() => { run.done = true; rate(3); });
  await a.waitForFunction(id => !!ST.items[id], ids[1]); assert.equal(await a.evaluate(() => cur.id + run.lines.length), cur + 1);
  await a.evaluate(() => { run.done = true; rate(3); });
  assert.deepEqual(Object.keys((await saved(a, "ccna_cli_v1")).items).sort(), [...ids].sort());
  await ends(ctx);
});

test("exam in two tabs: a result from one is not written over by an exam started in the other", async () => {
  const { ctx, a, b } = await two("exam.html", "[data-start]");
  await b.evaluate(() => { EX.history.push({ kind: "diag", at: Date.now(), overall: 50, dom: {} }); saveEx(); });
  await a.waitForFunction(() => EX.history.length === 1);
  await b.evaluate(() => start("diag")); const first = (await saved(b, "ccna_exam_v1")).current.started;
  await a.evaluate(() => start("mock"));
  const s = await saved(a, "ccna_exam_v1"); assert.equal(s.history.length, 1); assert.equal(s.current.started, first, "the exam in progress opens instead of being replaced");
  await ends(ctx);
});

test("misses in two tabs: an answer here keeps the record saved there", async () => {
  const { ctx, a, b } = await two("misses.html", "button");
  await b.evaluate(() => { MISS_SCHED.record(MS.t, IDS[0], true, 0, true, Date.now()); msave(); });
  await a.waitForFunction(() => !!MS.t[IDS[0]]);
  await a.evaluate(() => { MISS_SCHED.record(MS.t, IDS[1], true, 0, true, Date.now()); msave(); });
  const t = (await saved(a, "ccna_misses_v1")).t; assert.equal(Object.keys(t).length, 2);
  await ends(ctx);
});

test("Undo in Cram takes back the Cram tick and never a study rating", async () => {
  for (const [page, key, kept, sel] of [["anki/", "ccna_anki_v1", "cards", "#stage .card"], ["cli-lab/", "ccna_cli_v1", "items", "#undo"]]) {
    const ctx = await env.phone(), p = await ctx.newPage(); await p.goto(env.url + page); await p.waitForSelector(sel); await allDays(p);
    const go = r => p.evaluate(r => { if (typeof flipped !== "undefined") flipped = true; rate(r); }, r);
    await go(3); const study = (await saved(p, key))[kept]; assert.equal(Object.keys(study).length, 1);
    await p.click("#m-cram"); assert.ok(await p.isDisabled("#undo"), "a study rating cannot be undone from Cram");
    await go(3); await go(1); let s = await saved(p, key); assert.equal(s.cram.miss, 1); assert.equal(Object.keys(s.cram.seen).length, 1);
    await p.click("#undo"); s = await saved(p, key); assert.equal(s.cram.miss, 0); assert.deepEqual(s[kept], study);
    await go(3); await p.click("#undo"); s = await saved(p, key); assert.equal(Object.keys(s.cram.seen).length, 1); assert.deepEqual(s[kept], study);
    await ends(ctx);
  }
});

test("browser shortcuts do not answer: Ctrl+2 rates nothing, Ctrl+C copies output without picking C", async () => {
  const ctx = await env.phone({ viewport: { width: 1897, height: 950 }, isMobile: false, hasTouch: false }), p = await ctx.newPage(); await p.goto(env.url + "anki/"); await p.waitForSelector("#show"); await p.click("#show");
  await p.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "2", ctrlKey: true, bubbles: true })) && document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "2", ctrlKey: true, bubbles: true })));
  assert.equal(Object.keys((await saved(p, "ccna_anki_v1")).cards || {}).length, 0);
  await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#undo");
  await p.evaluate(() => { queue.unshift(ITEMS.find(i => i.kind === "output")); next(); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true, bubbles: true })); });
  assert.equal(await p.evaluate(() => run.pick), null);
  await p.evaluate(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "c", bubbles: true }))); assert.notEqual(await p.evaluate(() => run.pick), null, "C alone still answers");
  await ends(ctx);
});
