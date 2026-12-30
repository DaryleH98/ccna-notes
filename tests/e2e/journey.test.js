// End to end, top to bottom: one learner's study session on one phone, the way the app is really used, with one
// storage throughout. Home → a day's notes (an acronym, a prompt, a knowledge check, a device example) → Anki (study a
// card, open its device example, rate it) → the CLI lab (a show command) → a practice exam to its results → the next
// day: everything reopened after a reload, and the home page reflecting what was done. Any page error, console error
// or failed request anywhere fails it. It runs in every browser the suite runs in (WebKit on GitHub).
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");
const { answerOne } = require("../lib/exam");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

test("a study session, top to bottom, and everything is still there the next time", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  const step = async (name, fn) => { try { await fn(); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } };

  await step("home", async () => {
    await p.goto(env.url); await p.waitForSelector("#today .plan");
    assert.ok(await env.overflow(p) <= 0, "the home page fits the phone");
    assert.match(await p.textContent("#path"), /Your v2\.0 study path/);
    await p.evaluate(() => { localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 27, exam: "2027-02-23", log: {}, daySet: true })); localStorage.setItem("jitl_tracker_v1:at", String(Date.now())); });
    await p.reload(); await p.waitForSelector("#today .plan");
  });

  await step("a day's notes", async () => {
    await p.click('a[href="day-27-ospf-part-2.html"]'); await p.waitForURL(/day-27-ospf-part-2\.html$/);
    await p.waitForSelector("abbr.ac"); await p.waitForSelector("abbr.mode");
    // an acronym explains itself, and a tap elsewhere closes it
    await p.locator('abbr.ac[data-ac="OSPF"]').first().tap();
    assert.match(await p.textContent("#acpop"), /OSPF\s*Open Shortest Path First/);
    await p.tap("h1"); assert.ok(await p.locator("#acpop").isHidden());
    // a device example: upright, the phone layout; its prompt names the interface
    const ex = p.locator("#device details.devex").filter({ hasText: "does not take over the DR role" });
    await ex.locator("summary").tap();
    assert.ok(await ex.locator(".devex-p").isVisible() && await ex.locator(".devex-t").isHidden());
    await ex.locator('.devex-p abbr.mode[data-prompt="R1(config-if)#"]').first().tap();
    assert.match(await p.textContent("#acpop"), /Interface configuration mode/);
    await p.tap("h1");
    // a knowledge check, answered right
    const q = p.locator(".q").first(), a = +(await q.getAttribute("data-a"));
    await q.locator(".opt").nth(a).click(); await q.locator(".verdict.ok").waitFor();
    assert.match(await p.textContent("#scoreTxt"), /^1 of \d+ answered, 1 right/);
  });

  let cardId;
  await step("Anki", async () => {
    // back to all days, then into Anki, by the links a learner taps
    await p.locator('a[href="index.html"]').first().click(); await p.waitForSelector("#today .plan");
    await p.click('a[href="anki/"]'); await p.waitForURL(/\/anki\/$/); await p.waitForSelector("#stage .card");
    // study the OSPF DR card: flip it, open its device example, rate it Good
    await p.evaluate(() => { const c = CARDS.find(x => x.id === "k27_vx7lnb"); queue = queue.filter(x => x.id !== c.id); if (cur) queue.unshift(cur); cur = c; flipped = false; render(); });
    cardId = await p.evaluate(() => cur.id);
    await p.click("#show");
    const ex = p.locator("#stage details.devex").first();
    await ex.locator("summary").tap();
    assert.match(await ex.locator(".devex-p").textContent(), /State\s*FULL\/BDR/, "the example shows R1 becoming DR after the restart");
    await ex.locator(".devex-sw input").tap(); assert.ok(await ex.locator(".devex-t").isVisible(), "and as printed on the device");
    await p.click('[data-r="3"]');
    assert.notEqual(await p.evaluate(() => cur && cur.id), cardId, "the next card is up");
    const st = await p.evaluate(i => JSON.parse(localStorage.getItem("ccna_anki_v1") || "{}"), cardId);
    assert.ok(JSON.stringify(st).includes(cardId), "the rating is saved");
  });

  await step("CLI lab", async () => {
    await p.click('a[href="../cli-lab/"]'); await p.waitForURL(/\/cli-lab\/$/); await p.waitForSelector("#stage .card");
    await p.evaluate(() => { ST.rounds = 0; practice(ITEMS.find(i => i.id === "t7_x1frs1")); });
    await p.fill("#cmd", "sh ip int br"); await p.press("#cmd", "Enter");
    assert.match(await p.textContent("#term"), /sh ip int br\s+= show ip interface brief/);
    assert.match(await p.textContent("#term"), /Interface\s+IP-Address\s+OK\? Method Status\s+Protocol/, "the show command's output");
  });

  await step("a practice exam", async () => {
    await p.click('a[href="../"]'); await p.waitForSelector("#today .plan");
    await p.click('a[href="exam.html"]'); await p.waitForURL(/exam\.html$/); await p.click('[data-start="diag"]');
    const n = await p.evaluate(() => EX.current.items.length);
    for (let k = 0; k < n; k++) await answerOne(p, k >= 3);   // three missed, the rest right
    assert.match(await p.textContent(".score-hero"), /\d+%/);
    assert.match(await p.textContent("main"), /Days to revisit/, "the missed questions point back to their days");
  });

  await step("the next time: reload everything", async () => {
    await p.goto(env.url + "day-27-ospf-part-2.html");
    assert.match(await p.textContent("#scoreTxt"), /^1 of \d+ answered, 1 right/, "the knowledge check answer is kept");
    await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
    assert.ok(await p.evaluate(i => !!S(i), cardId), "the rated card keeps its schedule");
    await p.goto(env.url + "exam.html");
    assert.ok(await p.locator(".hist").count(), "the exam result is in Your results");
    await p.goto(env.url); await p.waitForSelector("#today .plan");
    assert.ok(await env.overflow(p) <= 0);
  });

  await ctx.close();
  assert.deepEqual(env.problems.splice(0), [], "no page errors, console errors or failed requests anywhere on the way");
});
