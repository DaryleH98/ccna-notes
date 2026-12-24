// End to end: CCNA Anki on an emulated iPhone.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async (opts) => { const ctx = await env.phone(opts), p = await ctx.newPage(); await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const counts = async p => Object.fromEntries((await p.$$eval("#counts span", s => s.map(x => x.textContent.trim()))).map(t => { const m = t.match(/^(\w+)\s+(\d+)/); return m ? [m[1].toLowerCase(), +m[2]] : [t, null]; }));
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem("ccna_anki_v1") || "{}"));

test("opens cleanly, fits the screen in light and dark, and New + Learning + Due = Left", async () => {
  for (const scheme of ["light", "dark"]) {
    const { ctx, p } = await open({ colorScheme: scheme });
    assert.ok(await env.overflow(p) <= 0, `${scheme}: page wider than the screen`);
    const c = await counts(p);
    assert.ok(c.left > 0); assert.equal(c.new + c.learning + c.due, c.left);
    await ctx.close();
  }
  assert.deepEqual(env.problems.splice(0), []);
});

test("flip and rate Good: the card is scheduled, saved, and Left goes down by one", async () => {
  const { ctx, p } = await open();
  const before = await counts(p), id = await p.evaluate(() => cur.id);
  assert.equal(await p.locator("[data-r]").count(), 0, "no rating buttons before the answer is shown");
  await p.click("#show");
  await p.click('[data-r="3"]');
  const after = await counts(p), st = await saved(p);
  assert.equal(after.left, before.left - 1);
  assert.ok(st.cards[id] && st.cards[id].due > Date.now() + 20 * 3600e3, "Good on a new card is due in about a day");
  const t = await p.evaluate(() => JSON.parse(localStorage.getItem("jitl_tracker_v1")));
  assert.equal(Object.keys(t.active || {}).length, 1, "studying marks today for the streak");
  await p.reload(); await p.waitForSelector("#stage .card");
  assert.ok((await saved(p)).cards[id], "kept after reload");
  assert.equal((await counts(p)).left, after.left);
  await ctx.close();
});

test("Again keeps the card in today's session as Learning, and Undo puts everything back", async () => {
  const { ctx, p } = await open();
  const before = await counts(p), id = await p.evaluate(() => cur.id);
  await p.click("#show"); await p.click('[data-r="1"]');
  const after = await counts(p);
  assert.equal(after.left, before.left, "a missed card stays in the session");
  assert.equal(after.learning, before.learning + 1);
  assert.ok(await p.evaluate(i => queue.slice(0, 4).some(x => x.id === i), id), "it comes back within a few cards");
  await p.click("#undo");
  assert.equal(await p.evaluate(() => cur.id), id);
  assert.equal((await saved(p)).cards[id], undefined);
  assert.deepEqual(await counts(p), before);
  await ctx.close();
});

test("the new cards a day limit holds, and the done screen says so", async () => {
  const { ctx, p } = await open();
  await p.fill("#newper", "2"); await p.locator("#newper").blur();   // the browser fires change once, as on a phone
  for (let k = 0; k < 2; k++) { await p.click("#show"); await p.click('[data-r="4"]'); }
  assert.equal((await counts(p)).new, 0);
  await p.reload(); await p.waitForSelector("#stage .card");
  assert.equal((await counts(p)).new, 0, "still 0 new after a reload");
  assert.match(await p.textContent("#stage"), /studied today's 2 new ones/);
  await ctx.close();
});

test("Cram: ratings never change the schedule, and the pass carries over", async () => {
  const { ctx, p } = await open();
  await p.click("#m-cram");
  const c0 = await counts(p), schedBefore = JSON.stringify((await saved(p)).cards || {});
  await p.click("#show"); await p.click('[data-r="3"]');
  const c1 = await counts(p);
  assert.equal(c1.left, c0.left - 1); assert.equal(c1.done, 1);
  assert.equal(JSON.stringify((await saved(p)).cards || {}), schedBefore, "Cram must not touch the schedule");
  await p.click("#m-study"); await p.click("#m-cram");
  assert.equal((await counts(p)).left, c1.left, "switching modes carries on where the pass was");
  await p.click("#cram-restart");
  assert.equal((await counts(p)).left, c0.left);
  await ctx.close();
});

test("Browse, Today and Glossary pages work; glossary search filters", async () => {
  const { ctx, p } = await open();
  await p.click("#m-browse");
  const n = await p.locator("#stage details").count(); assert.ok(n > 10);
  await p.locator("#stage details summary").first().click();
  assert.ok(await p.locator("#stage details[open] .a").count());
  await p.click("#m-today"); assert.match(await p.textContent("#stage"), /Today: \d+ cards rated/);
  await p.click("#m-gloss");
  const all = await p.locator(".gl").count();
  await p.fill("#glq", "OSPF");
  const some = await p.locator(".gl").count();
  assert.ok(some > 0 && some < all); assert.match(await p.locator(".gl").first().textContent(), /OSPF/);
  assert.equal(await p.evaluate(() => document.activeElement.id), "glq", "typing keeps focus in the search box");
  await p.fill("#glq", "zzzzqqq"); assert.match(await p.textContent("#stage"), /No match/);
  await ctx.close();
});

test("acronyms open a popup with the meaning and the day that teaches it", async () => {
  const { ctx, p } = await open();
  await p.click("#m-browse");
  const ac = p.locator("#stage abbr.ac").first();
  await ac.scrollIntoViewIfNeeded(); await ac.click();
  assert.ok(await p.locator("#acpop").isVisible());
  assert.match(await p.textContent("#acpop"), /Taught on Day \d+/);
  const box = await p.locator("#acpop").boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 390, "popup stays on screen");
  await p.click("#acpop .acclose"); assert.ok(!(await p.locator("#acpop").isVisible()));
  await ctx.close();
});

test("course tracker: +1, −1, typed day, bad input ignored, kept after reload", async () => {
  const { ctx, p } = await open();
  const day = async () => +(await p.textContent(".track .tk b")).match(/Day (\d+)/)[1];
  const d0 = await day();
  await p.click("#tk-plus"); assert.equal(await day(), d0 + 1);
  await p.click("#tk-minus"); assert.equal(await day(), d0);
  await p.fill("#tk-day", "30"); await p.dispatchEvent("#tk-day", "change"); assert.equal(await day(), 30);
  await p.fill("#tk-day", "99"); await p.dispatchEvent("#tk-day", "change");
  assert.equal(await day(), 30); assert.equal(await p.inputValue("#tk-day"), "30", "out of range is put back");
  assert.equal(await p.locator(".tkwarn").count(), 0, "no 'not saved' warning once a day is chosen");
  await p.reload(); await p.waitForSelector("#stage .card"); assert.equal(await day(), 30);
  const ck = (await ctx.cookies()).find(c => c.name === "jitl_day");
  assert.ok(ck && ck.path === "/ccna-notes/" && JSON.parse(decodeURIComponent(ck.value)).done === 30, "course day backed up in a cookie for the whole site");
  await ctx.close();
});

test("the course day survives lost localStorage (the iPhone app closing too fast)", async () => {
  const { ctx, p } = await open();
  await p.fill("#tk-day", "33"); await p.dispatchEvent("#tk-day", "change");
  await p.waitForTimeout(300);                                   // let the IndexedDB copy commit
  await p.evaluate(() => { localStorage.clear(); });
  await p.reload(); await p.waitForSelector("#stage .card"); await p.waitForTimeout(500);
  assert.match(await p.textContent(".track"), /Day 33 of 68/);
  await ctx.close();
});

test("export then import brings progress back after a reset", async () => {
  const { ctx, p } = await open();
  await p.click("#show"); await p.click('[data-r="3"]');
  const id = Object.keys((await saved(p)).cards)[0];
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#export")]);
  const file = await dl.path(); const j = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(j.app, "ccna_anki_v1"); assert.ok(JSON.parse(j.data).cards[id]);
  await p.click("#reset"); await p.click("#reset-yes");
  assert.equal(Object.keys((await saved(p)).cards).length, 0);
  // the reset is newer than the file, so the app asks before replacing it: answer Yes, as you would after a deliberate reset
  const asked = []; p.on("dialog", d => { asked.push(d.message()); d.accept(); });
  await Promise.all([p.waitForNavigation(), p.setInputFiles("#import", file)]);
  assert.match(asked.join(), /your progress here is newer/);
  await p.waitForSelector("#stage .card");
  assert.ok((await saved(p)).cards[id], "progress restored from the file");
  await ctx.close();
});

test("importing the CLI lab's backup into Anki is refused", async () => {
  const { ctx, p } = await open();
  const msgs = []; p.on("dialog", d => { msgs.push(d.message()); d.dismiss(); });
  await p.setInputFiles("#import", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "ccna_cli_v1", data: "{}" })) });
  await p.waitForTimeout(300);
  assert.match(msgs.join(), /other app/);
  await ctx.close();
});

test("top bar: Notes, Anki and CLI lab links work; Back with no history goes to the notes home", async () => {
  const { ctx, p } = await open();
  await p.click('.appnav a:has-text("CLI lab")'); await p.waitForURL(/\/cli-lab\/$/);
  await p.click('.appnav a:has-text("Notes")'); await p.waitForURL(/\/ccna-notes\/$/);
  const p2 = await ctx.newPage(); await p2.goto(env.url + "anki/"); await p2.click("#nav-back"); await p2.waitForURL(/\/ccna-notes\/$/);
  await ctx.close();
});

test("offline: the app opens and works with no connection after one visit", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await env.offline(true);
  await p.reload(); await p.waitForSelector("#stage .card");
  await p.click("#show"); await p.click('[data-r="3"]');
  assert.ok(Object.keys((await saved(p)).cards).length >= 1);
  await env.offline(false); await ctx.close(); env.problems.splice(0);
});

test("Cram follows the days you tick in the picker", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  await p.evaluate(() => { localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 22, exam: "2027-02-23", log: {}, daySet: true })); localStorage.setItem("jitl_tracker_v1:at", String(Date.now())); });
  await p.reload(); await p.waitForSelector("#stage .card");
  await p.click("#m-cram");
  const picker = p.locator("details.picker"); if (!(await picker.evaluate(d => d.open))) await p.click("details.picker > summary");
  await p.click('[data-q="none"]');
  for (const d of [12, 16, 17, 18, 20, 21, 22]) await p.click(`.days [data-d="${d}"]`);
  assert.match(await p.textContent("#counts"), /Cram\s*Days 12, 16–18, 20–22/);
  for (let i = 0; i < 6; i++) {
    const day = await p.evaluate(() => cur && cur.day);
    assert.ok([12, 16, 17, 18, 20, 21, 22].includes(day), `a Day ${day} card in a cram of the ticked days`);
    await p.evaluate(() => { flipped = true; render(); }); await p.click('[data-r="3"]');
  }
  const done = async () => +(await p.textContent("#counts")).match(/Done\s*(\d+)/)[1];
  assert.equal(await done(), 6, "6 cards done in the ticked days");
  // progress is kept when the days change: the wider range includes those 6, and going back shows them again
  await p.click('[data-q="upto"]');
  assert.match(await p.textContent("#counts"), /Cram\s*Days 1–22/);
  assert.ok(await done() >= 6, "the 6 still count in Days 1 to 22");
  await p.click('[data-q="none"]');
  for (const d of [12, 16, 17, 18, 20, 21, 22]) await p.click(`.days [data-d="${d}"]`);
  assert.equal(await done(), 6, "back on the 7 days, the same 6 are still done");
  await p.reload(); await p.waitForSelector("#stage .card"); await p.click("#m-cram");
  assert.equal(await done(), 6, "and after closing and reopening the app");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("hints one at a time, the honest rating, and Ask Claude", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.addInitScript(() => { window.__copied = []; Object.defineProperty(navigator, "clipboard", { value: { writeText: t => { window.__copied.push(t); return Promise.resolve(); } } }); });
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  // a card with no written hints: only the context hint, and no rating suggestion for it
  // every built in card has written hints now; a card you add yourself has none, so it gets only the context hint
  await p.evaluate(() => { const base = CARDS.find(c => /Name the four conditions for an SVI/.test(c.q)); cur = { ...base, id: "custom_nohints", hint: undefined, hints: undefined }; flipped = false; render(); });
  assert.match(await p.textContent("#hintbtn"), /Hint \(1 of 1\)/);
  await p.click("#hintbtn");
  assert.equal(await p.locator(".hintlist li").count(), 1); assert.ok(!/_/.test(await p.textContent(".hintlist")), "no fill in the blanks");
  assert.equal(await p.locator("#hintbtn").count(), 0); assert.equal(await p.locator("#show").count(), 1, "the card did not flip");
  await p.click("#show"); assert.equal(await p.locator(".suggest").count(), 0);
  // the deleted VLAN card has written reasoning hints
  await p.evaluate(() => { cur = CARDS.find(c => /VLAN 30 is deleted while ports/.test(c.q)); flipped = false; render(); });
  assert.match(await p.textContent("#hintbtn"), /Hint \(1 of 3\)/);
  await p.click("#hintbtn"); await p.keyboard.press("h");
  assert.equal(await p.locator(".hintlist li").count(), 2, "h shows the next hint");
  assert.match(await p.locator(".hintlist li").nth(1).textContent(), /^What does an access port need before it can forward frames\?/);
  await p.click("#show");
  assert.match(await p.textContent(".suggest"), /You used 2 of 3 hints: Hard is the honest rating/);
  assert.match(await p.getAttribute('[data-r="2"]', "class"), /\bsugg\b/);
  await p.click("#askclaude");
  const sent = await p.evaluate(() => window.__copied[0]);
  assert.match(sent, /Question: VLAN 30 is deleted while ports are still assigned/); assert.match(sent, /I needed 2 of 3 hints/);
  assert.match(await p.textContent("#askmsg"), /Copied/);
  assert.equal(await p.inputValue(".askbox"), sent, "what it sends is shown");
  // a new card starts with no hints and no suggestion
  await p.click('[data-r="2"]');
  assert.equal(await p.locator(".hintlist li").count(), 0); assert.equal(await p.locator(".suggest").count(), 0);
  // no hints used: no suggestion after flipping
  await p.click("#show"); assert.equal(await p.locator(".suggest").count(), 0); assert.equal(await p.locator(".btn.sugg").count(), 0);
  assert.ok(await env.overflow(p) <= 0);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("Done for now offers Keep studying: more new cards, or reviews ahead; ratings still count", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  await p.evaluate(() => { ST.newPerDay = 2; Object.keys(ST.sel).forEach(d => ST.sel[d] = +d === 16 ? 1 : 0); save(); build(); });
  for (let i = 0; i < 8 && await p.locator("#show").count(); i++) { await p.click("#show"); await p.click('[data-r="4"]'); }
  assert.match(await p.textContent("#stage"), /Done for now/);
  assert.match(await p.textContent("#morenew"), /^Learn 10 more new$/);
  assert.match(await p.textContent("#ahead"), /^Review 2 ahead of schedule$/);
  const before = await p.evaluate(() => Object.keys(ST.cards).length);
  await p.click("#morenew");
  assert.equal(await p.evaluate(() => cur && cur.day), 16, "a new Day 16 card, past today's limit");
  await p.click("#show"); await p.click('[data-r="3"]');
  assert.equal(await p.evaluate(() => Object.keys(ST.cards).length), before + 1, "the rating counted");
  // review ahead: the soonest due card comes up early
  await p.evaluate(() => { queue = []; next(); });
  await p.click("#ahead");
  const early = await p.evaluate(() => ({ id: cur.id, due: ST.cards[cur.id].due }));
  assert.ok(early.due > Date.now(), "a card that was not due yet");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("Cram done: one tap starts another pass", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  await p.evaluate(() => { localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 22, exam: "2027-02-23", log: {}, daySet: true })); Object.keys(ST.sel).forEach(d => ST.sel[d] = +d === 22 ? 1 : 0); save(); });
  await p.reload(); await p.waitForSelector("#stage .card"); await p.click("#m-cram");
  for (let i = 0; i < 40 && await p.locator("#show").count(); i++) { await p.click("#show"); await p.click('[data-r="3"]'); }
  assert.match(await p.textContent("#stage"), /Cram done: Day 22/);
  await p.click("#again");
  assert.equal(await p.locator("#show").count(), 1, "a new pass started");
  assert.match(await p.textContent("#counts"), /Done\s*0/);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("Study due: unticking days hides their cards but keeps every schedule, through widening and reopening", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  if (!(await p.locator("details.picker").evaluate(d => d.open))) await p.click("details.picker > summary");
  await p.click('[data-q="none"]'); await p.click('.days [data-d="16"]'); await p.click('.days [data-d="17"]');
  // rate until both days have progress
  for (let i = 0; i < 40 && !(await p.evaluate(() => [16, 17].every(d => CARDS.some(c => c.day === d && ST.cards[c.id])))); i++) { await p.click("#show"); await p.click('[data-r="3"]'); }
  const before = await p.evaluate(() => JSON.stringify(ST.cards));
  const day17 = await p.evaluate(() => CARDS.filter(c => c.day === 17 && ST.cards[c.id]).map(c => c.id));
  assert.ok(day17.length >= 1);
  await p.click('.days [data-d="17"]');   // narrow to Day 16 only
  assert.equal(await p.evaluate(() => [cur, ...queue].filter(Boolean).every(c => c.day === 16)), true, "only Day 16 cards shown");
  assert.equal(await p.evaluate(() => JSON.stringify(ST.cards)), before, "no schedule changed");
  await p.click('.days [data-d="17"]');   // widen again
  await p.reload(); await p.waitForSelector("#stage .card");
  const after = await p.evaluate(ids => ({ all: JSON.stringify(ST.cards), kept: ids.every(id => ST.cards[id]) }), day17);
  assert.ok(after.kept, "Day 17 progress is still there after reopening");
  assert.equal(after.all, before, "every schedule exactly as it was");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("deleted Puppet and Chef cards: their saved progress is removed when Anki opens, and they are not in the deck", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("ccna_anki_v1") || "{}"); s.cards = s.cards || {}; s.cards.k63_1vs3rd4 = { due: 1, i: 3, e: 2.5, n: 2 }; s.cards.k63_1x1f5hr = { due: 1, i: 3, e: 2.5, n: 2 }; localStorage.setItem("ccna_anki_v1", JSON.stringify(s)); });
  await p.reload(); await p.waitForSelector("#stage .card");
  const s = await p.evaluate(() => JSON.parse(localStorage.getItem("ccna_anki_v1")).cards);
  assert.equal(s.k63_1vs3rd4, undefined); assert.equal(s.k63_1x1f5hr, undefined);
  assert.equal(await p.evaluate(() => CARDS.filter(c => /puppet|chef/i.test(c.q + " " + c.a)).length), 0);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
