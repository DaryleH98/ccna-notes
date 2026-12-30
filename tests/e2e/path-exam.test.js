// End to end: the Today panel, study path markers and practice exams on an emulated iPhone.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const setDay = (p, done) => p.evaluate(d => { localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: d, exam: "2027-02-23", log: {}, daySet: true })); localStorage.setItem("jitl_tracker_v1:at", String(Date.now())); }, done);
const home = async (ctx, done) => { const p = await ctx.newPage(); await p.goto(env.url); if (done != null) { await setDay(p, done); await p.reload(); } await p.waitForSelector("#today .plan"); return p; };

/* ---------- Today ---------- */
test("Today: asks for the course day on a new device, then plans by the time you pick", async () => {
  const ctx = await env.phone(), p = await home(ctx);
  assert.match(await p.textContent("#today"), /Set your course day/);
  await p.fill("#dayset", "99"); await p.click("#daysave");
  assert.match(await p.textContent("#today"), /Set your course day/, "out of range input is ignored");
  assert.equal(await p.inputValue("#dayset"), "17", "and put back");
  await p.fill("#dayset", "18"); await p.click("#daysave");
  assert.match(await p.textContent("#today .course"), /Course day 18 of 68/);
  assert.equal(await p.locator("#today .step").count(), 1, "15 minutes is the default: reviews only");
  await p.click('[data-b="45"]');
  const t45 = await p.textContent("#today .plan");
  assert.match(t45, /Skim Day 19: DTP and VTP/); assert.match(t45, /Read Day 20: Spanning Tree 1 ★/);
  await p.click('[data-b="120"]');
  assert.match(await p.textContent("#today .plan"), /★ Lab: Day 9, Switch Interfaces/);
  await p.reload(); await p.waitForSelector("#today .plan");
  assert.equal(await p.getAttribute('[data-b="120"]', "aria-pressed"), "true", "the time you picked is remembered");
  assert.ok(await env.overflow(p) <= 0);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("Today: 'I finished Day N' moves the course day on, and the Anki app sees it", async () => {
  const ctx = await env.phone(), p = await home(ctx, 20);
  await p.click("#dayplus");
  assert.match(await p.textContent("#today .course"), /Course day 21 of 68/);
  assert.match(await p.textContent("#dayplus"), /I finished Day 22/);
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  assert.match(await p.textContent(".track"), /Day 21 of 68/);
  await ctx.close();
});

test("Today: due counts come from the Anki and CLI lab progress on this device", async () => {
  const ctx = await env.phone(), p = await home(ctx, 20);
  await p.evaluate(() => {
    const past = Date.now() - 1000, future = Date.now() + 864e5;
    localStorage.setItem("ccna_anki_v1", JSON.stringify({ cards: { a: { due: past, i: 3 }, b: { due: past, i: 1 }, c: { due: future, i: 5 } } }));
    localStorage.setItem("ccna_cli_v1", JSON.stringify({ items: { x: { due: past, i: 2 } } }));
  });
  await p.reload(); await p.waitForSelector("#today .plan");
  assert.match(await p.textContent("#today .plan"), /2 Anki cards and 1 CLI drills due/);
  await ctx.close();
});

test("Today: a finished ★ lab drops out of the weekend plan", async () => {
  const ctx = await env.phone(), p = await home(ctx, 20);
  await p.click('[data-b="120"]');
  assert.match(await p.textContent("#today .plan"), /Lab: Day 9/);
  await p.goto(env.url + "day-09-switch-interfaces.html");
  for (const cb of await p.locator("input[data-task]").all()) await cb.check();
  await p.goto(env.url); await p.waitForSelector("#today .plan");
  const t = await p.textContent("#today .plan");
  assert.doesNotMatch(t, /Lab: Day 9,/); assert.match(t, /Lab: Day 11/);
  await ctx.close();
});

/* ---------- study path markers ---------- */
test("skim days open with the skim box, link onward, and mark the lab optional", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-25-rip-and-eigrp.html");
  const box = p.locator("#skim");
  assert.ok(await box.isVisible());
  assert.match(await box.textContent(), /10 minutes: not on the v2.0 exam/); assert.match(await box.textContent(), /Administrative distance/);
  const first = await p.locator(".wrap > *").evaluateAll(els => els.map(e => e.id || e.className).slice(0, 4));
  assert.ok(first.indexOf("skim") > -1 && first.indexOf("skim") <= 3, "the skim box is near the top, before the notes");
  assert.match(await p.textContent(".labmeta"), /Optional: not on v2.0/);
  await p.click('#skim a:has-text("Next: Day 26")'); await p.waitForURL(/day-26-ospf-part-1\.html$/);
  assert.match(await p.textContent(".chips"), /★ High value: OSPF neighbors/);
  await p.goto(env.url + "day-27-ospf-part-2.html"); assert.match(await p.textContent(".labmeta"), /★ Weekend lab/);
  await p.goto(env.url);
  assert.match(await p.textContent('a[href="day-25-rip-and-eigrp.html"]'), /Skim · 10 min/);
  assert.match(await p.textContent('a[href="day-26-ospf-part-1.html"]'), /★/);
  assert.match(await p.textContent("#path"), /19 high value days/);
  await ctx.close();
});

/* ---------- practice exams ---------- */
// answer the question on screen: right (the real answer) or wrong (the first wrong option)
// (any format: the diagnostic and the mock include drag and drop, ordering, simlets and labs). Returns its marks.
const { answerOne } = require("../lib/exam");
const answer = (p, right) => answerOne(p, right).then(r => r.worth);

test("diagnostic: all right scores 100%, every domain shown, and history and streak are saved", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url); await setDay(p, 30);
  await p.goto(env.url + "exam.html"); await p.click('[data-start="diag"]');
  const n = await p.evaluate(() => EX.current.items.length);
  assert.equal(n, 30);
  assert.ok(await p.evaluate(() => EX.current.items.every(i => BY_ID[i.id].day <= 30)));
  // the check below is about a multiple choice screen: put one first (the diagnostic's other formats land anywhere)
  await p.evaluate(() => { const c = EX.current, k = c.items.findIndex(i => !BY_ID[i.id].type || BY_ID[i.id].type === "mc"); c.items.unshift(...c.items.splice(k, 1)); draft = null; saveEx(); render(); });
  assert.ok(await p.locator("#nextq").isDisabled(), "Next waits for an answer");
  for (let k = 0; k < n; k++) await answer(p, true);
  assert.match(await p.textContent(".score-hero"), /100%/); assert.match(await p.textContent(".score-hero"), /At the bar/);
  assert.equal(await p.locator(".dbar").count(), 5);
  assert.match(await p.textContent("main"), /Nothing missed/);
  const ex = await p.evaluate(() => JSON.parse(localStorage.getItem("ccna_exam_v1")));
  assert.equal(ex.history.length, 1); assert.equal(ex.current, null); assert.equal(Object.keys(ex.seen).length, 30);
  const t = await p.evaluate(() => JSON.parse(localStorage.getItem("jitl_tracker_v1")));
  assert.equal(Object.keys(t.active || {}).length, 1, "an exam counts toward the streak");
  assert.ok(await env.overflow(p) <= 0);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("Choose 2 questions need exactly two picks; tapping again unpicks", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.click('[data-start="mock"]');
  // move a Choose 2 question to the front so it is on screen
  await p.evaluate(() => { const c = EX.current, q = EXAM_BANK.find(x => x.a.length === 2); c.items[0] = { id: q.id, order: q.o.map((_, i) => i) }; c.idx = 0; saveEx(); render(); });
  assert.match(await p.textContent(".qt"), /Choose 2/);
  const a = await p.evaluate(() => BY_ID[EX.current.items[0].id].a);
  await p.click(`[data-oi="${a[0]}"]`); assert.ok(await p.locator("#nextq").isDisabled());
  await p.click(`[data-oi="${a[1]}"]`); assert.ok(await p.locator("#nextq").isEnabled());
  await p.click(`[data-oi="${a[1]}"]`); assert.ok(await p.locator("#nextq").isDisabled(), "unpicked");
  await ctx.close();
});

test("full mock: wrong answers show in the review, days to revisit link to real days, and the gate needs two in a row", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html");
  const runMock = async wrongEvery => {
    await p.click('[data-start="mock"]');
    assert.deepEqual(await p.evaluate(() => { const o = {}; EX.current.items.forEach(i => { const d = BY_ID[i.id].dom; o[d] = (o[d] || 0) + 1; }); return o; }), { 1: 25, 2: 25, 3: 20, 4: 20, 5: 10 });
    let right = 0, total = 0;
    for (let k = 0; k < 100; k++) { const ok = wrongEvery ? k % wrongEvery !== 0 : true, worth = await answer(p, ok); total += worth; if (ok) right += worth; }
    return { right, total };
  };
  const m1 = await runMock(4);                                        // 25 of 100 questions wrong: about 75% (a simlet is several marks)
  assert.match(await p.textContent(".score-hero"), new RegExp(`${Math.round(m1.right / m1.total * 100)}% \\(${m1.right} of ${m1.total}\\)`)); assert.match(await p.textContent(".score-hero"), /Below the bar/);
  assert.match(await p.textContent("main"), /Review: 25 missed/);
  const links = await p.locator(".revisit a").evaluateAll(as => as.map(a => a.getAttribute("href")));
  assert.ok(links.length > 0 && links.every(h => /^day-\d\d-.*\.html$/.test(h)));
  const r = await p.request.get(env.url + links[0]); assert.equal(r.status(), 200);
  // the first missed multiple choice question (the other formats are reviewed in their own layout)
  const k = await p.evaluate(() => EX.last.items.filter(i => marksFor(BY_ID[i.id], EX.last.answers[i.id]) < marksOf(BY_ID[i.id])).findIndex(i => !BY_ID[i.id].type || BY_ID[i.id].type === "mc"));
  await p.locator("details.rev > summary").nth(k).click();
  assert.ok(await p.locator(".rev[open] .revopts li.right").count() >= 1); assert.ok(await p.locator(".rev[open] .revopts li.wrong").count() >= 1);
  await p.click("#tohome");
  await runMock(0); assert.match(await p.textContent(".score-hero"), /in a row: 1 of 2/);
  await p.click("#tohome"); await runMock(0);
  assert.match(await p.textContent(".score-hero"), /in a row: 2 of 2\. You are ready\./);
  await p.click("#tohome"); assert.match(await p.textContent(".gatebox"), /Ready: book or keep your exam date/);
  const seen = await p.evaluate(() => EX.seen), ids = Object.keys(seen);
  assert.ok(ids.length >= 250, `three mocks should use mostly different questions (${ids.length} distinct)`);
  await ctx.close();
});

test("an exam in progress survives closing the app, and the clock does not count closed time", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.click('[data-start="mock"]');
  for (let k = 0; k < 3; k++) await answer(p, true);
  const id4 = await p.evaluate(() => EX.current.items[3].id);
  await p.close();                                   // a normal close stops the clock (pagehide); now fake a kill on top:
  const p2 = await ctx.newPage(); await p2.goto(env.url);
  await p2.evaluate(() => {                         // saved state of an app killed 2 hours ago, last heartbeat 1 minute in
    const ex = JSON.parse(localStorage.getItem("ccna_exam_v1")), c = ex.current;
    c.used = 10 * 60000; c.runningSince = Date.now() - 2 * 3600e3; c.beat = c.runningSince + 60000;
    localStorage.setItem("ccna_exam_v1", JSON.stringify(ex)); localStorage.setItem("ccna_exam_v1:at", String(Date.now()));
  });
  await p2.goto(env.url + "exam.html"); await p2.waitForSelector(".qcard");
  assert.match(await p2.textContent(".qmeta"), /Question 4 of 100/);
  assert.equal(await p2.evaluate(() => EX.current.items[EX.current.idx].id), id4);
  const left = await p2.textContent("#clock"), [m] = left.split(":").map(Number);
  assert.ok(m >= 108 && m <= 109, `about 120 − 11 minutes left, got ${left}`);
  await ctx.close();
});

test("when time runs out the exam ends and unanswered questions count as wrong", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.click('[data-start="diag"]');
  const worth = await answer(p, true);
  await p.evaluate(() => { EX.current.used = 999 * 60000; });
  await p.waitForSelector(".score-hero", { timeout: 5000 });
  const h = await p.evaluate(() => EX.history[EX.history.length - 1]);
  assert.equal(h.right, worth); assert.equal(h.total, await p.evaluate(() => EX.last.items.reduce((n, i) => n + marksOf(BY_ID[i.id]), 0)));
  await ctx.close();
});

test("End exam asks first; cancelling keeps going", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.click('[data-start="diag"]');
  p.once("dialog", d => d.dismiss()); await p.click("#endx");
  assert.ok(await p.locator(".qcard").isVisible());
  p.once("dialog", d => d.accept()); await p.click("#endx");
  await p.waitForSelector(".score-hero"); assert.match(await p.textContent(".score-hero"), /0%/);
  await ctx.close();
});

test("practice exams fit the screen and work offline, light and dark", async () => {
  for (const scheme of ["light", "dark"]) {
    const ctx = await env.phone({ colorScheme: scheme }), p = await ctx.newPage();
    await p.goto(env.url + "exam.html");
    assert.ok(await env.overflow(p) <= 0, `${scheme} home`);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await env.offline(true);
    await p.reload(); await p.click('[data-start="mock"]');
    // an exhibit question, the widest kind, must still fit
    await p.evaluate(() => { const c = EX.current, q = EXAM_BANK.find(x => x.x && x.x.split("\n").some(l => l.length > 60)); c.items[0] = { id: q.id, order: q.o.map((_, i) => i) }; c.idx = 0; render(); });
    assert.ok(await env.overflow(p) <= 0, `${scheme} question`);
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).borderLeftWidth), "0px", "no stray stripe on the page");
    const wide = await p.evaluate(() => { const pre = document.querySelector(".exhibit"); return pre && pre.scrollWidth > pre.clientWidth + 2; });
    if (wide) {
      assert.ok(await p.locator(".exwrap.wide").count(), "a wide exhibit is marked"); assert.ok(await p.locator(".swipe").isVisible(), "and says to swipe");
      await p.evaluate(() => { const pre = document.querySelector(".exhibit"); pre.scrollLeft = pre.scrollWidth; pre.dispatchEvent(new Event("scroll")); });
      assert.ok(await p.locator(".exwrap.end").count(), "the fade goes once you reach the end");
    }
    await p.goto(env.url); await p.waitForSelector("#today .plan");
    await env.offline(false); await ctx.close();
  }
  env.problems.splice(0);
});
