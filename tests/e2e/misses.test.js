// End to end: the misses drill on a phone. A session from the dashboard, the hint, Sure or Guess, the result with the
// mistake behind each wrong option, choose two, the saved record, the dashboard, and the home page's Today step.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async (init, page = "misses.html") => { const ctx = await env.phone(); const noon = new Date(); noon.setHours(12, 0, 0, 0); await ctx.clock.setFixedTime(noon);   /* noon today: a run that crossed midnight read "1 day ago" */ const p = await ctx.newPage(); if (init) await p.addInitScript(init); await p.goto(env.url + page); return { ctx, p }; };
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem("ccna_misses_v1")));

test("a first session: 15 questions, Priority 1 first, a hint and a guess recorded, each wrong option explained", async () => {
  const { ctx, p } = await open();
  await p.waitForSelector("#go");
  assert.match(await p.textContent("#misses h2"), /15 topics to drill now/);
  assert.match(await p.textContent("#misses"), /0 of \d+ topics mastered/);
  await p.click("#go");
  const seen = [];
  for (let k = 0; k < 15; k++) {
    await p.waitForSelector(".mopt");
    const kicker = await p.textContent(".mq .kicker"); seen.push(kicker);
    assert.match(kicker, new RegExp(`^${k + 1} of 15 · `));
    assert.equal(await p.locator(".mopt").count(), 4);
    assert.deepEqual(await p.locator(".mopt b").allTextContents(), ["a)", "b)", "c)", "d)"]);
    assert.equal(await p.locator("#sure").count(), 0, "Sure and Guess wait for an answer");
    if (k === 0) { await p.click("#hint"); assert.match(await p.textContent(".mhint"), /^Hint: /); assert.doesNotMatch(await p.textContent(".mhint"), /First step/);
      await p.click("#hint"); assert.match(await p.textContent(".mhint"), /First step: /); assert.equal(await p.locator("#hint").count(), 0, "two hints, no more"); }
    const two = await p.evaluate(() => cur.q.two);
    // the first question is answered right (with the hint), the second wrong with a guess, the rest right and sure
    const want = await p.evaluate(k => { const r = cur.order.filter(i => cur.q.opts[i].ok === (k !== 1)); return r.map(i => cur.order.indexOf(i)); }, k);
    for (const j of want.slice(0, two ? 2 : 1)) await p.click(`.mopt[data-k="${j}"]`);
    await p.click(k === 1 ? "#guess" : "#sure");
    await p.waitForSelector(".mverdict");
    const v = await p.textContent(".mverdict");
    if (k === 0) assert.equal(v, "Right · hint used");
    if (k === 1) assert.equal(v, "Not this time · a guess");
    const txt = await p.textContent(".mq");
    assert.match(txt, /Your answer: [a-d]\)/); assert.match(txt, /Right answer: [a-d]\)/);
    const why = await p.locator(".mwhy li").allTextContents();
    assert.equal(why.length, k === 1 ? 2 : two ? 2 : 3, "the other wrong options are listed; the one picked has its reason under it");
    assert.equal(await p.locator(".mwrong").count(), k === 1 ? 1 : 0, "a wrong pick is explained right under it");
    assert.ok(await p.locator(".mwork li").count() >= 2, "the working is shown, step by step");
    assert.doesNotMatch(txt, /logged mistake/, "no label about the log in the way of the reason");
    await p.click("#next");
  }
  assert.ok(seen.slice(0, 10).every(s => / · Priority 1$/.test(s)), "Priority 1 first: " + seen.slice(0, 10).join(" | "));
  assert.equal(new Set(seen.map(s => s.split(" · ")[1])).size, 15, "15 different topics");
  await p.waitForSelector(".mstart h2");
  assert.equal(await p.textContent(".mstart h2"), "14 of 15 right");
  assert.match(await p.textContent(".mstart"), /13 right with no hint and no guess/);
  const st = await saved(p), hist = Object.values(st.t).flatMap(e => e.hist);
  assert.equal(hist.length, 15); assert.equal(hist.filter(h => h.hint).length, 1); assert.equal(hist.filter(h => !h.sure).length, 1); assert.equal(hist.filter(h => !h.ok).length, 1);
  assert.equal(Object.values(st.used).flat().length, 15, "each question's values remembered, so they are not repeated");
  await p.click("#home");
  const dash = await p.textContent("#misses");
  assert.match(dash, /Accuracy 93%/); assert.match(dash, /cold, no hint 93%/); assert.match(dash, /no hint and sure 100%/, "13 of 13: the hint and the guess are left out");
  const weak = await p.locator(".mweak li").allTextContents();
  assert.equal(weak.length, 2, "only topics below 100% clean: the miss, and the right answer with a hint");
  assert.match(weak[0], /0% clean of 1 · last tested today/); assert.match(weak[1], /0% clean of 1/);
  assert.match(dash, /4\.0 Network Services and Securitynone of your misses/, "a domain with no topics says so");
  assert.match(dash, /\d+ topics to drill now/, "the topics never seen are still due");
  // the home page's Today step counts what the drill left due, in a second page (a reload would drop coverage)
  const q = await ctx.newPage(); await q.goto(env.url); await q.waitForSelector("#today .plan");
  await q.click('[data-b="45"]');
  const step = await q.textContent("#today .step.miss");
  const due = await p.evaluate(() => MISS_SCHED.dueCount(MISS_TOPICS, MS.t, Date.now()));
  assert.match(step, new RegExp(`Misses drill: ${due} topics due`));
  assert.equal(await q.getAttribute("#today .step.miss a", "href"), "misses.html");
  await q.close(); await ctx.close();
});

test("choose two: one of two right gets no credit, and a miss comes back tomorrow", async () => {
  const { ctx, p } = await open(() => { Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); });
  await p.waitForSelector("#misses h2");
  await p.evaluate(() => { ses = [MISS_TOPICS.find(t => t.id === "choosetwo")]; ses.results = []; at = 0; next(); });
  await p.waitForSelector(".mopt");
  assert.match(await p.textContent(".mq"), /Choose two/);
  const [r, w] = await p.evaluate(() => [cur.order.findIndex(i => cur.q.opts[i].ok), cur.order.findIndex(i => !cur.q.opts[i].ok)]);
  await p.click(`.mopt[data-k="${r}"]`);
  assert.equal(await p.locator("#sure").count(), 0, "one pick is not an answer yet");
  await p.click(`.mopt[data-k="${r}"]`); assert.equal(await p.locator('.mopt[aria-pressed="true"]').count(), 0, "a second tap takes a pick back");
  await p.click(`.mopt[data-k="${r}"]`); await p.click(`.mopt[data-k="${w}"]`);
  await p.click("#sure");
  assert.equal(await p.textContent(".mverdict"), "Not this time");
  const e = (await saved(p)).t.choosetwo, tomorrow = new Date(); tomorrow.setHours(0, 0, 0, 0); tomorrow.setDate(tomorrow.getDate() + 1);
  assert.equal(e.hist[0].ok, false); assert.equal(e.due, tomorrow.getTime());
  await ctx.close();
});

test("nothing due: practice anyway; existing progress elsewhere is untouched, and the backup includes the drill", async () => {
  const later = Date.now() + 5 * 864e5;
  const { ctx, p } = await open(`(() => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("ccna_anki_v1", JSON.stringify({ cards: { x: { due: 1 } } }));
    const t = {}; for (const id of ${JSON.stringify(["rid", "wildcard"])}) t[id] = { hist: [], step: 1, due: ${later} };
    localStorage.setItem("ccna_misses_v1", JSON.stringify({ t, used: {} })); })()`);
  await p.waitForSelector("#misses h2");
  await p.evaluate(() => { for (const tp of MISS_TOPICS) MS.t[tp.id] = { hist: [{ at: Date.now(), ok: true, hint: false, sure: true }], step: 1, due: Date.now() + 3 * 864e5 }; msave(); render(); });
  assert.equal(await p.textContent("#misses h2"), "Nothing due right now");
  assert.match(await p.textContent("#misses"), /in 3 days/);
  await p.click("#extra"); await p.waitForSelector(".mopt");
  assert.match(await p.textContent(".mq .kicker"), /^1 of 15 · .* · Priority 1$/);
  assert.equal(await p.evaluate(() => localStorage.getItem("ccna_anki_v1")), JSON.stringify({ cards: { x: { due: 1 } } }), "Anki progress kept");
  assert.ok(await p.evaluate(() => APP_KEYS.includes("ccna_misses_v1")), "Back up everything includes the drill");
  await ctx.close();
});

test("on a phone, no question of any topic reaches past its card (long IPv6 options once did)", async () => {
  const { ctx, p } = await open();
  await p.waitForSelector("#misses h2");
  const over = await p.evaluate(() => {
    const out = [];
    for (const tp of MISS_TOPICS) for (let k = 0; k < 5; k++) {
      ses = [tp]; ses.results = []; at = 0; next();
      const edge = document.querySelector(".mq").getBoundingClientRect().right + 1;
      for (const e of document.querySelectorAll(".mq *")) if (e.getBoundingClientRect().right > edge && !e.closest("pre,.mdiag")) out.push(tp.id + ": " + e.textContent.slice(0, 50));
    }
    return out;
  });
  assert.deepEqual(over.slice(0, 3), []);
  await ctx.close();
});

test("records from the first version: whole keys become short fingerprints, and the answers are kept", async () => {
  const { ctx, p } = await open(`(() => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("ccna_misses_v1", JSON.stringify({ t: { rid: { hist: [{ at: 1, ok: false, hint: false, sure: true }], step: 0, due: 2 } }, used: { rid: [",172.20.1.1,10.1.1.1,10.2.2.2", "k3x9a"] } })); })()`);
  await p.waitForSelector("#misses h2");
  const st = await saved(p);
  assert.equal(st.used.rid.length, 2); assert.ok(st.used.rid.every(k => /^[0-9a-z]{1,7}$/.test(k)), JSON.stringify(st.used.rid));
  assert.equal(st.used.rid[1], "k3x9a", "a fingerprint stays as it is");
  assert.equal(st.used.rid[0], await p.evaluate(() => fp(",172.20.1.1,10.1.1.1,10.2.2.2")));
  assert.equal(st.t.rid.hist.length, 1, "the answer history is untouched");
  await ctx.close();
});

test("found looking at the screens: Guess readable in dark mode, no doubled full stop, big tap targets, buttons and verdict in view", async () => {
  const ctx = await env.phone({ colorScheme: "dark" }), p = await ctx.newPage();
  await p.goto(env.url + "misses.html"); await p.waitForSelector("#go");
  // every topic's result: the right answer line never ends in ".."
  const dots = await p.evaluate(() => {
    const out = [];
    for (const tp of MISS_TOPICS) for (let k = 0; k < 3; k++) { ses = [tp]; ses.results = []; at = 0; next(); cur.picks = cur.q.opts.map((o, i) => i).filter(i => cur.q.opts[i].ok); cur.sure = true; view = "result"; render(); const t = [...document.querySelectorAll(".mq p")].find(x => /^Right answer:/.test(x.textContent)).textContent; if (/(^|[^.])\.\.([^.]|$)/.test(t)) out.push(tp.id + ": " + t.slice(0, 80)); }
    return out;
  });
  assert.deepEqual(dots, []);
  // a long question, its first option picked: Sure and Guess come into view, big enough to tap, Guess readable
  await p.evaluate(() => { ses = [MISS_TOPICS.find(t => t.id === "trunk"), MISS_TOPICS.find(t => t.id === "rid")]; ses.results = []; at = 0; next(); scrollTo(0, 0); });
  assert.ok((await p.locator("#hint").boundingBox()).height >= 44, "Show a hint is big enough to tap");
  await p.locator('.mopt[data-k="3"]').click();
  const inView = sel => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, sel);
  assert.ok(await inView("#guess"), "Sure and Guess are on the screen after a pick");
  for (const id of ["#sure", "#guess"]) assert.ok((await p.locator(id).boundingBox()).height >= 44);
  const ratio = await p.evaluate(() => {
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number), f = v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    const g = getComputedStyle(document.getElementById("guess")), a = lum(g.color), b = lum(g.backgroundColor);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  assert.ok(ratio >= 4.5, `Guess contrast ${ratio.toFixed(2)} (white on grey was about 2.3)`);
  await p.click("#guess");
  assert.ok(await inView(".mverdict"), "the verdict is on the screen after answering");
  await ctx.close();
});
