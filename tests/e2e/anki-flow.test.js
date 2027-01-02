// End to end: Anki behaviors no other test drove (their look-alikes in the CLI lab were tested, these were not).
// Browse redraws when the topic or days change and labels off topic cards; the Memorize sheet prints; the end of a Cram
// pass and of an empty Study session lead somewhere; the exhibit's layout switch does not flip a card; a number typed in
// a box does not rate the card.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async () => { const ctx = await env.phone(), p = await ctx.newPage(); await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const pressed = (p, id) => p.getAttribute("#" + id, "aria-pressed");
const listed = p => p.locator("#stage .list details").count();

test("Browse redraws when the topic or the days change, and labels cards that are not on v2.0", async () => {
  const { ctx, p } = await open();
  // days 1 (dropped from v2.0) and 26 (OSPF), every kind of card
  await p.evaluate(() => { Object.keys(DAYS).forEach(d => { ST.sel[d] = 0; }); ST.sel[1] = 1; ST.sel[26] = 1; ST.topic = "all"; save(); renderPicker(); });
  await p.click("#m-browse"); await p.waitForSelector("#stage .list");
  const all = await listed(p);
  assert.match(await p.textContent("#stage .list"), /not v2\.0/, "a Day 1 card is labelled not v2.0");
  await p.click(".picker summary");
  await p.selectOption("#topic", "v2");
  const v2 = await listed(p);
  assert.ok(v2 < all && v2 > 0, `the v2.0 filter redraws the list (${all} to ${v2})`);
  assert.doesNotMatch(await p.textContent("#stage .list"), /not v2\.0/);
  assert.equal(await pressed(p, "m-browse"), "true", "still in Browse after the change");
  await p.click('#days [data-d="26"]');   // untick Day 26: only Day 1's v2.0 cards are left
  const now = await listed(p);
  assert.ok(now < v2, `the day change redraws the list too (${v2} to ${now})`);
  assert.equal(now, await p.evaluate(() => pool().length), "and it lists exactly the app's pool for the days left");
  await ctx.close();
});

test("the Memorize sheet's Print button opens the print dialog", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await p.click("#m-sheet"); await p.click("#sheet-print");
  assert.equal(await p.evaluate(() => window.__printed), 1);
  await ctx.close();
});

test("the end of a Cram pass offers Cram again and Study due; an empty Study session offers Cram and Today", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { Object.keys(DAYS).forEach(d => { ST.sel[d] = 0; }); ST.sel[6] = 1; ST.topic = "all"; save(); renderPicker(); });   /* Cram uses days up to the course day (17 when new) */
  await p.click("#m-cram");
  const finish = async () => { for (let i = 0; i < 80 && !(await p.locator("#tostudy").count()); i++) { await p.click("#show"); await p.click('[data-r="3"]'); } };
  await finish();
  assert.doesNotMatch(await p.textContent("#stage"), /No cards for these days/, "the pass had cards to go through");
  await p.click("#again");
  assert.ok(await p.locator("#stage #show").count(), "Cram again starts the pass over: a card waits to be shown");
  await finish();
  await p.click("#tostudy");
  assert.equal(await pressed(p, "m-study"), "true", "Study due takes you back to Study");
  // nothing due and no new cards today: the empty session offers Cram and Today
  await p.fill("#newper", "0"); await p.locator("#newper").blur();
  await p.click("#m-study");
  await p.waitForSelector("#totoday");
  assert.match(await p.textContent("#stage"), /New ones a day is set to 0, so only reviews appear/);
  await p.click("#again");
  assert.equal(await pressed(p, "m-cram"), "true", "Cram from the empty session");
  await p.click("#m-study"); await p.click("#totoday");
  assert.equal(await pressed(p, "m-today"), "true", "Today from the empty session");
  await ctx.close();
});

test("a card with output: the layout switch does not flip it, a tap on the card does; a number typed in a box does not rate", async () => {
  const { ctx, p } = await open();
  // a card whose output is a table, so the phone shows the layout switch
  const ok = await p.evaluate(() => { const c = CARDS.find(x => x.out && /Interface|Port|Vlan/.test(x.out) && /\n/.test(x.out)); if (!c) return false; cur = c; flipped = false; render(); return true; });
  assert.ok(ok, "a card with a table output exists");
  await p.waitForSelector("#card .x-sw");
  await p.click("#card .x-sw");
  assert.equal(await p.evaluate(() => flipped), false, "the switch only changes the layout");
  await p.click("#card .q, #card h2, #card");
  assert.equal(await p.evaluate(() => flipped), true, "a tap elsewhere on the card reveals the answer");
  // keys typed into an input go to the input, not to the card
  await p.evaluate(() => { flipped = true; render(); });
  const before = await p.evaluate(() => JSON.stringify(ST.cards || {}));
  await p.click(".picker summary"); await p.focus("#newper"); await p.keyboard.press("3");
  assert.equal(await p.evaluate(() => JSON.stringify(ST.cards || {})), before, "pressing 3 in the box rated nothing");
  await ctx.close();
});

test("the class card: work it out on the question side; a tap or a key checks one box and does not flip the card", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { cur = CARDS.find(c => c.diag === "classes"); flipped = false; render(); });
  await p.click(".work summary"); const box = p.locator(".cc [data-v]");
  assert.equal(await box.nth(11).textContent(), "?"); await box.nth(11).click(); assert.equal(await box.nth(11).textContent(), "128", "Class B starts at 128");
  await box.nth(12).focus(); await p.keyboard.press("Space"); assert.equal(await box.nth(12).textContent(), "191");
  assert.equal(await p.evaluate(() => flipped), false); assert.equal(await box.filter({ hasText: "?" }).count(), 31);
  await p.click("#show"); assert.equal(await p.locator(".diag .cc").count(), 1); assert.equal(await p.locator(".work").count(), 0);
  assert.ok(await p.$eval(".diag", e => e.scrollWidth <= e.clientWidth), "the chart fits the phone");
  await ctx.close();
});

test("the AD card: covered distances on the question side, the full table on the answer", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { cur = CARDS.find(c => /^List the default ADs/.test(c.q)); flipped = false; render(); });
  await p.click(".work summary"); const box = p.locator(".ad [data-v]"); assert.equal(await box.count(), 8);
  await box.nth(2).click(); assert.equal(await box.nth(2).textContent(), "110"); assert.equal(await p.evaluate(() => flipped), false);
  await p.click("#show"); assert.match(await p.textContent(".diag .ad"), /Static1/); assert.ok(await p.$eval(".diag", e => e.scrollWidth <= e.clientWidth));
  await ctx.close();
});

test("after a rating the next card starts right under the top bar, however far down you were, also with the taller Home Screen bar", async () => {
  const { ctx, p } = await open();
  for (const inset of [0, 47]) {   // the status area an iPhone adds to the bar in a Home Screen app
    await p.evaluate(h => { document.querySelector(".appnav").parentElement.style.paddingTop = h + "px"; for (const d of Object.keys(DAYS)) ST.sel[d] = true; build(); scrollTo(0, 0); }, inset);
    assert.equal(await p.evaluate(() => scrollY), 0, "opening Anki does not move the page");
    for (const act of ["rate", "rate", "undo", "rate"]) {
      if (act === "rate") { await p.click("#show"); await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.evaluate(() => document.querySelector('[data-r="3"]').click()); }
      else { await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.evaluate(() => document.querySelector("#undo").click()); }
      const gap = await p.evaluate(() => document.querySelector("#card").getBoundingClientRect().top - document.querySelector(".appnav").parentElement.getBoundingClientRect().bottom);
      assert.ok(gap >= 4 && gap <= 24, `${act}, bar +${inset}: the card is ${gap} px below the bar`); assert.equal(await p.locator("#show").count(), 1);
    }
  }
  await ctx.close();
});

test("speed and duplex card: tap to check, then the whole table; a find the cause card shows it only with the answer", async () => {
  const { ctx, p } = await open(), go = q => p.evaluate(q => { cur = CARDS.find(c => c.q.startsWith(q)); flipped = false; render(); }, q);
  await go("One side is set to 100 full"); await p.click(".work summary"); await p.click('.work [aria-label^="Row 3, SW2 duplex"]'); assert.equal(await p.textContent(".work .cb.stop"), "half");
  await p.click("#show"); assert.match(await p.textContent(".diag .dx"), /100fullautoauto100halfUp, errors/); assert.ok(await p.$eval(".diag", e => e.scrollWidth <= e.clientWidth));
  await go("A switch port shows late collisions"); assert.equal(await p.locator(".work, .dx").count(), 0); await p.click("#show"); assert.equal(await p.locator(".diag .dx").count(), 1);
  await ctx.close();
});

test("guards card: tap to check, then the whole table; a which feature card shows it only with the answer", async () => {
  const { ctx, p } = await open(), go = q => p.evaluate(q => { cur = CARDS.find(c => c.q.startsWith(q)); flipped = false; render(); }, q);
  await go("Root Guard vs BPDU Guard"); await p.click(".work summary"); await p.click('.work [aria-label^="Loop guard, set off by"]'); assert.equal(await p.textContent(".work .cb.free"), "BPDUs stop");
  await p.click("#show"); assert.match(await p.textContent(".diag .gd"), /BPDU guardAny BPDUErr disabledNo, by hand/); assert.ok(await p.$eval(".diag", e => e.scrollWidth <= e.clientWidth));
  await go("Stop a downstream switch"); assert.equal(await p.locator(".work, .gd").count(), 0); await p.click("#show"); assert.equal(await p.locator(".diag .gd").count(), 1);
  await ctx.close();
});

test("fiber card: say the fiber, light and distance, tap to check, then the whole table with nm explained", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { cur = CARDS.find(c => c.q.startsWith("A new 10G link has SFP+ SR")); flipped = false; render(); });
  await p.click(".work summary"); const sr = p.locator('.work [aria-label^="SR light"]'); await sr.click(); assert.equal(await sr.textContent().catch(() => p.textContent('.work .cb.free')), "850");
  await p.click("#show"); assert.match(await p.textContent(".diag .ft"), /MultiSingleMultiSingleSingle.*85013108501310155.*550 m5 km400 m10 km40 km/); assert.match(await p.textContent("#card"), /billionth of a meter/);
  assert.ok(await p.$eval(".diag", e => e.scrollWidth <= e.clientWidth)); assert.ok(await p.locator('#card .ab, #card abbr', { hasText: /^nm$/ }).count(), "nm can be tapped for its meaning");
  await ctx.close();
});
