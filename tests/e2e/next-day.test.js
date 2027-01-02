// End to end: the next morning. Cards rated last night are due, an app left open overnight shows them, Reset gives back
// the day's new cards, and Undo never puts a card in the session twice. Each was wrong once, in both apps.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

for (const [name, page, sel] of [["Anki", "anki/", "#stage .card"], ["CLI lab", "cli-lab/", "#undo"]]) test(`${name}: last night's cards are due in the morning, also when it was left open`, async () => {
  const ctx = await env.phone({ timezoneId: "America/New_York" }), p = await ctx.newPage();
  await p.clock.install({ time: new Date("2027-01-05T21:00:00-05:00") }); await p.goto(env.url + page); await p.waitForSelector(sel);
  const rate3 = r => p.evaluate(r => { if (typeof flipped !== "undefined") flipped = true; rate(r); }, r), left = () => p.evaluate(() => queue.length + (cur ? 1 : 0));
  await p.evaluate(() => { document.querySelector('[data-q="all"]').click(); ST.newPerDay = 3; save(); build(); });
  for (let i = 0; i < 3; i++) await rate3(3);
  assert.equal(await left(), 0);
  await p.clock.setFixedTime(new Date("2027-01-06T01:00:00-05:00")); assert.equal(await p.evaluate(() => Object.values(ST.cards || ST.items).filter(s => s.due <= Date.now()).length), 0, "1 am is still last night");
  await p.clock.setFixedTime(new Date("2027-01-06T08:00:00-05:00")); await p.evaluate(() => dispatchEvent(new Event("focus")));
  assert.equal(await left(), 6, "3 due and 3 new, without reopening"); await p.reload(); await p.waitForSelector(sel); assert.equal(await left(), 6);
  // Undo with the same card on the screen again
  const twice = await p.evaluate(() => { const c = cur; if (typeof flipped !== "undefined") flipped = true; rate(1); queue = [c, ...queue.filter(x => x.id !== c.id)]; next(); undo(); const ids = [cur, ...queue].map(x => x.id); return ids.length - new Set(ids).size; });
  assert.equal(twice, 0);
  for (let i = 0; i < 3; i++) await rate3(3);
  await p.evaluate(() => { document.getElementById("reset").click(); document.getElementById("reset-yes").click(); });
  assert.equal(await left(), 3, "after Reset the day's new cards are there again");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("Anki: a well known card comes back before the exam, the buttons say so, and moving the date moves it", async () => {
  const ctx = await env.phone({ timezoneId: "America/New_York" }), p = await ctx.newPage();
  await p.clock.install({ time: new Date("2027-01-05T20:00:00-05:00") }); await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  const id = await p.evaluate(() => { const c = cur; ST.cards[c.id] = { i: 30, e: 2.5, n: 4, t: Date.now() - 30 * 864e5, due: Date.now() - 1000, r: 3 }; save(); flipped = true; render(); return c.id; });
  const label = () => p.evaluate(() => document.querySelector('[data-r="3"] small').textContent), setDate = v => p.evaluate(v => { const e = document.getElementById("tk-exam"); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, v);
  await setDate("2027-02-23"); assert.match(await label(), /(\b(2[7-9])d|1mo|2mo)/); const a = await p.evaluate(id => gapFor(id, 3), id); assert.ok(a >= 27 && a <= 47, `${a} days`);
  await p.click('[data-r="3"]');
  const at = d => p.evaluate(id => S(id).due, id), feb = await at(); assert.ok(feb < new Date("2027-02-22T00:00:00-05:00").getTime());
  assert.equal(await p.evaluate(id => ST.cards[id].i, id), 75, "what is saved stays as rated");
  await setDate("2027-03-15"); assert.ok(await at() > feb); await setDate("2026-12-01"); assert.equal(await at(), await p.evaluate(id => ST.cards[id].due, id), "no exam ahead: the normal schedule");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("the home page's plan and the misses drill, left open overnight, show the new day's count; a lab redo is due in the morning", async () => {
  const ctx = await env.phone({ timezoneId: "America/New_York" }), p = await ctx.newPage(), at = s => new Date(s).getTime();
  await p.clock.install({ time: new Date("2027-01-05T21:00:00-05:00") }); await p.goto(env.url); await p.waitForSelector("#today .plan");
  await p.evaluate(([due, run]) => { localStorage.setItem("ccna_anki_v1", JSON.stringify({ cards: { k1_x: { i: 1, e: 2.5, n: 1, t: 1, due }, k1_y: { i: 1, e: 2.5, n: 1, t: 1, due } } })); localStorage.setItem("ccnanotes.labrun.21", JSON.stringify({ runs: [run] }));
    localStorage.setItem("ccnanotes.budget", "120"); localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 30, exam: "2027-02-23", log: {}, daySet: true })); }, [at("2027-01-06T04:00:00-05:00"), at("2027-01-03T21:00:00-05:00")]);
  await p.reload(); await p.waitForSelector("#today .plan"); const text = () => p.$eval("#today", e => e.innerText), evening = await text(); assert.doesNotMatch(evening, /Redo from blank/);
  const m = await ctx.newPage(); await m.clock.install({ time: new Date("2027-01-05T21:00:00-05:00") }); await m.goto(env.url + "misses.html"); await m.waitForSelector("main section");
  await m.evaluate(d => { for (const t of MISS_TOPICS) MS.t[t.id] = { hist: [{ at: Date.now(), ok: false }], step: 0, due: d }; msave(); render(); }, at("2027-01-06T00:00:00-05:00")); const none = await m.$eval("main", e => e.innerText);
  for (const x of [p, m]) { await x.clock.setFixedTime(new Date("2027-01-06T08:00:00-05:00")); await x.evaluate(() => dispatchEvent(new Event("focus"))); }
  const morning = await text(); assert.match(morning, /Redo from blank: Day 21 lab/); assert.notEqual(morning, evening);
  const due = await m.$eval("main", e => e.innerText); assert.notEqual(due, none); assert.match(due, /15 topics to drill now/);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
