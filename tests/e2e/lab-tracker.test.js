// End to end: the lab tracker on a day's lab, the cards it makes for Anki, and the redo it puts on the home page's Today
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const DAY22 = "day-22-rapid-spanning-tree-protocol.html";

test("on a lab: the plan's tier, I did this lab with its redo date, Undo, and a tier the learner changes", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + DAY22); await p.waitForSelector("#labtrack");
  assert.equal(await p.getAttribute('#labtrack [data-tier="must"]', "aria-pressed"), "true", "Day 22 is a must do lab in the plan");
  assert.match(await p.textContent("#lt-status"), /^Not done yet\.$/);
  await p.click("#lt-done");
  assert.match(await p.textContent("#lt-status"), /^Done 1 time, last .+\. Redo from blank due .+ \(in 3 days\)\.$/);
  assert.equal((await p.textContent("#lt-done")).trim(), "I redid it from blank");
  await p.click("#lt-undo");
  assert.match(await p.textContent("#lt-status"), /^Not done yet\.$/, "Undo takes the run back");
  await p.click('#labtrack [data-tier="once"]');
  await p.click("#lt-done");
  assert.match(await p.textContent("#lt-status"), /^Done 1 time, last [^.]+\.$/, "a do once lab has no redo");
  // kept: the lab opened again (in a second page, as a reload would discard this page's coverage counts)
  const p2 = await ctx.newPage(); await p2.goto(env.url + DAY22); await p2.waitForSelector("#labtrack");
  assert.equal(await p2.getAttribute('#labtrack [data-tier="once"]', "aria-pressed"), "true", "kept when the lab is opened again");
  assert.ok(await env.overflow(p2) <= 0, "fits the phone");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("What I got wrong makes a card that Anki shows under that day, as Your cards; Remove takes it out", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + DAY22); await p.waitForSelector("#labtrack");
  await p.click(".lt-wrong summary");
  await p.click("#lt-add");
  assert.match(await p.textContent("#lt-msg"), /Fill in both/, "both fields are needed");
  await p.fill("#lt-q", "Make SW1 the root for VLAN 10 <b>now</b>");
  await p.fill("#lt-a", "spanning-tree vlan 10 root primary");
  await p.click("#lt-add");
  assert.match(await p.textContent("#lt-msg"), /Added to the Anki deck/);
  assert.match(await p.textContent(".lt-cards"), /spanning-tree vlan 10 root primary/);
  // Anki: the card is there, under Day 22, as Your cards, with the text shown as typed (not as HTML)
  const a = await ctx.newPage();
  await a.goto(env.url + "anki/"); await a.waitForSelector("#stage .card");
  const card = await a.evaluate(() => { const c = CARDS.find(c => c.kind === "mine"); return c && { day: c.day, q: c.q, a: c.a, inPool: (() => { ST.sel[22] = 1; return pool().some(x => x.id === c.id); })() }; });
  assert.ok(card, "the card is in the deck");
  assert.equal(card.day, 22);
  assert.equal(card.q, "Make SW1 the root for VLAN 10 &lt;b&gt;now&lt;/b&gt;", "typed text is shown as text");
  assert.match(card.a, /^<code>spanning-tree vlan 10 root primary<\/code>$/);
  assert.ok(card.inPool, "it is studied with Day 22's cards");
  assert.match(await a.textContent("#kinds"), /Your cards\s*1/);
  await a.evaluate(() => { const c = CARDS.find(c => c.kind === "mine"); queue.unshift(cur); cur = c; flipped = true; render(); });
  assert.match(await a.textContent("#stage"), /spanning-tree vlan 10 root primary/);
  await a.close();
  // Remove
  await p.click('.lt-cards [data-rm]');
  assert.equal(await p.locator(".lt-cards").count(), 0);
  assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem("ccnanotes.mycards"))).length, 0);
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("a redo that is due shows on the home page's Today, before new material", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.addInitScript(() => {
    localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 30, daySet: true, exam: "2027-06-01" }));
    localStorage.setItem("ccnanotes.labrun.22", JSON.stringify({ runs: [Date.now() - 4 * 864e5] }));
    localStorage.setItem("ccnanotes.budget", "45");
  });
  await p.goto(env.url); await p.waitForSelector("#today .plan");
  const steps = await p.$$eval("#today .plan li", ls => ls.map(l => l.className + " | " + l.textContent));
  const r = steps.findIndex(s => /Redo from blank: Day 22 lab/.test(s)), n = steps.findIndex(s => /Read Day 31/.test(s));
  assert.ok(r >= 0, "the redo is listed");
  assert.ok(n < 0 || r < n, "before the next day's notes");
  await p.click("#today .step.redo a");
  await p.waitForURL(/day-22-.*#lab$/);
  await ctx.close();
});
