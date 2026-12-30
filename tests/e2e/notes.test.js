// End to end: the notes app on an emulated iPhone, served like GitHub Pages over https.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { setup } = require("../lib/browser");
const { ROOT } = require("../lib/load");
const DAY_FILES = fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f)).sort();

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

test("every page loads cleanly and fits an iPhone screen, in light and dark mode", async () => {
  const wide = [];
  for (const scheme of ["light", "dark"]) {
    const ctx = await env.phone({ colorScheme: scheme }), p = await ctx.newPage();
    for (const f of ["", "exam.html", ...DAY_FILES]) {
      const r = await p.goto(env.url + f);
      assert.equal(r.status(), 200, f);
      const o = await env.overflow(p); if (o > 0) wide.push(`${scheme} ${f || "index"}: ${o}px too wide`);
    }
    await ctx.close();
  }
  assert.deepEqual(wide, []); assert.deepEqual(env.problems.splice(0), []);
});

test("knowledge check: one answer, saved across reloads, shown on the home page, reset", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-13-subnetting-part-1.html");
  const q = p.locator(".q").first(), ans = +(await q.getAttribute("data-a"));
  await q.locator(".opt").nth(ans).click();
  await assert.doesNotReject(q.locator(".verdict.ok").waitFor());
  assert.equal(await q.locator(".opt.right").count(), 1);
  assert.ok(await q.locator(".opt").first().isDisabled());
  assert.match(await p.textContent("#scoreTxt"), /^1 of 8 answered, 1 right/);
  const wrongQ = p.locator(".q").nth(1), a2 = +(await wrongQ.getAttribute("data-a"));
  await wrongQ.locator(".opt").nth(a2 === 0 ? 1 : 0).click();
  assert.equal(await wrongQ.locator(".opt.wrong").count(), 1); assert.equal(await wrongQ.locator(".opt.right").count(), 1);
  await p.reload();
  assert.match(await p.textContent("#scoreTxt"), /^2 of 8 answered, 1 right/);
  assert.equal(await p.locator(".q").first().locator(".opt.right").count(), 1, "answers come back after a reload");
  await p.goto(env.url);
  assert.equal((await p.textContent('.ds[data-day="13"]')).trim(), "1 / 8");
  await p.goto(env.url + "day-13-subnetting-part-1.html");
  await Promise.all([p.waitForNavigation(), p.click("#resetQuiz")]);
  assert.match(await p.textContent("#scoreTxt"), /^0 of 8 answered/);
  assert.equal(await p.locator(".opt[disabled]").count(), 0);
  await ctx.close();
});

test("knowledge check: Choose 2 waits for two picks, and a full score turns the day green", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-20-spanning-tree-protocol-part-1.html");
  const multi = p.locator('.q[data-multi="2"]').first(), ans = (await multi.getAttribute("data-a")).split(",").map(Number);
  const check = multi.locator(".check");
  assert.ok(await check.isDisabled());
  await multi.locator(".opt").nth(ans[0]).click(); assert.ok(await check.isDisabled(), "one pick is not enough");
  await multi.locator(".opt").nth(ans[1]).click(); assert.ok(await check.isEnabled());
  await multi.locator(".opt").nth(ans[1]).click(); assert.ok(await check.isDisabled(), "un-picking disables Check again");
  await multi.locator(".opt").nth(ans[1]).click(); await check.click();
  assert.equal(await multi.locator(".verdict.ok").count(), 1);
  for (const q of await p.locator(".q").all()) {             // answer the rest correctly
    if (await q.locator(".verdict.ok, .verdict.no").count()) continue;
    const a = (await q.getAttribute("data-a")).split(",").map(Number), m = +(await q.getAttribute("data-multi"));
    for (const i of a) await q.locator(".opt").nth(i).click();
    if (m) await q.locator(".check").click();
  }
  assert.match(await p.textContent("#scoreTxt"), /^Finished: 8 of 8 right\. Nice work\./);
  await p.goto(env.url);
  assert.ok(await p.locator('.ds[data-day="20"]').evaluate(e => e.classList.contains("full")));
  await ctx.close();
});

test("lab checkboxes are remembered", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-09-switch-interfaces.html");
  const cb = p.locator('input[data-task="1"]');
  await cb.check(); await p.reload();
  assert.ok(await p.locator('input[data-task="1"]').isChecked());
  assert.ok(await p.locator(".task").nth(1).evaluate(e => e.classList.contains("isdone")));
  assert.ok(!(await p.locator('input[data-task="0"]').isChecked()));
  await ctx.close();
});

test("Day 9 error counter answers open when tapped", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-09-switch-interfaces.html");
  const d = p.locator(".ec-q details").first();
  assert.ok(!(await d.evaluate(e => e.open)));
  await d.locator("summary").click();
  assert.ok(await d.evaluate(e => e.open)); assert.match(await d.textContent(), /Cause:/);
  await ctx.close();
});

test("offline: after one visit, every notes page opens with no connection", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); // now controlled by the service worker
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await env.offline(true);
  const failed = [];
  for (const f of ["", ...DAY_FILES]) {
    try { await p.goto(env.url + f); const h = await p.textContent("h1"); if (!h) failed.push(f); } catch (e) { failed.push(`${f}: ${e.message.split("\n")[0]}`); }
  }
  assert.deepEqual(failed, []);
  // a page this phone never saved still gets an answer, never a blank screen
  await p.goto(env.url + "not-saved.html"); assert.match(await p.textContent("h1"), /Day by day notes/, "the saved home page");
  await env.offline(false);
  // online, a page that does not exist shows the server's own answer, not the offline page
  const r = await p.goto(env.url + "not-saved.html"); assert.equal(r.status(), 404);
  await ctx.close();
  env.problems.splice(0); // offline requests are expected to fail
});

test("Day 63: the Puppet and Chef questions are gone, and answers saved before stay on their own questions", async () => {
  const ctx = await env.phone(), p = await ctx.newPage(), page = DAY_FILES.find(f => f.startsWith("day-63-"));
  await p.goto(env.url + page);
  // answers saved under the old numbering: Q4 and Q6 (removed) right, Q5 (configuration drift, original index 4) wrong
  await p.evaluate(() => { localStorage.setItem("ccnanotes.quiz.63", JSON.stringify({ 3: true, 4: false, 5: true })); localStorage.setItem("ccnanotes.picks.63", JSON.stringify({ 3: [1], 4: [0], 5: [1] })); });
  await p.reload();
  assert.equal(await p.locator(".q").count(), 6);
  const texts = await p.locator(".q .qt").allTextContents();
  assert.ok(texts.every(t => !/pull model with agents|Chef configuration files/i.test(t)), "the two questions are removed");
  assert.deepEqual(texts.map(t => t.match(/^\d+/)[0]), ["1", "2", "3", "4", "5", "6"], "numbered 1 to 6");
  const drift = p.locator(".q").nth(3);
  assert.match(await drift.locator(".qt").textContent(), /configuration management solve/);
  assert.equal(await drift.locator(".verdict.no").count(), 1, "its saved wrong answer is still on it");
  assert.match(await p.textContent("#scoreTxt"), /^1 of 6 answered, 0 right/, "answers to the removed questions don't count");
  assert.deepEqual(Object.keys(await p.evaluate(() => JSON.parse(localStorage.getItem("ccnanotes.quiz.63")))), ["4"], "the removed questions' answers are forgotten");
  // the home page counts only questions on the page, even before Day 63 is opened again
  await p.evaluate(() => localStorage.setItem("ccnanotes.quiz.63", JSON.stringify({ 3: true, 4: true, 5: true })));
  await p.goto(env.url + "index.html");
  assert.equal(await p.locator('.ds[data-day="63"]').textContent(), "1 / 6");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("acronyms in the notes: underlined everywhere but code, tap one for its meaning, tap elsewhere to close", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-29-first-hop-redundancy-protocols.html"); await p.waitForSelector("abbr.ac");
  for (const k of ["GLBP", "AVG", "AVF", "HSRP", "VRRP"]) assert.ok(await p.locator(`#exam abbr.ac[data-ac="${k}"]`).count(), k + " is underlined in Exam focus");
  assert.ok(await p.locator('main abbr.ac, header abbr.ac').count(), "and in the notes themselves");
  assert.equal(await p.locator("pre abbr.ac, code abbr.ac, a abbr, button abbr, nav abbr, h1 abbr").count(), 0, "acronyms never in commands, output, links, buttons or the title (prompts in commands are marked on purpose)");
  await p.locator('#exam abbr.ac[data-ac="GLBP"]').first().tap();
  assert.match(await p.textContent("#acpop"), /GLBP\s*Gateway Load Balancing Protocol[\s\S]*Taught on this page, Day 29/);
  await p.tap("#acpop .acclose"); assert.ok(await p.locator("#acpop").isHidden());
  // an acronym taught on another day links there
  await p.locator('abbr.ac[data-ac="ARP"]').first().tap();
  assert.match(await p.getAttribute("#acpop .acpop-f a", "href"), /^day-\d\d-[\w-]+\.html$/);
  await p.tap("h1"); assert.ok(await p.locator("#acpop").isHidden(), "a tap elsewhere closes it");
  // the knowledge check still works with acronyms inside it
  const q = p.locator(".q").first(); await q.locator("button").first().click();
  assert.ok(await env.overflow(p) <= 0);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("prompts in the notes: tap R1(config-if)# to see the mode, the device and the interface", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-29-first-hop-redundancy-protocols.html"); await p.waitForSelector("abbr.mode");
  await p.locator("#lab details.sol summary").first().click();
  await p.locator('#lab abbr.mode[data-prompt="R1(config-if)#"]').first().tap();
  assert.match(await p.textContent("#acpop"), /R1\(config-if\)#\s*Interface configuration mode[\s\S]*router R1[\s\S]*IP address[\s\S]*Common mistake: ip address belongs here[\s\S]*Interface NAME moves straight to another interface[\s\S]*end returns straight to R1#/);
  await p.tap("h1"); assert.ok(await p.locator("#acpop").isHidden(), "a tap elsewhere closes it");
  await p.goto(env.url + "day-04-intro-to-the-cli.html"); await p.waitForSelector("abbr.mode");
  assert.deepEqual(await p.locator("#exam abbr.mode").allTextContents(), ["(config)#", "(config-if)#"], "prompts named in the text too");
  await p.locator('#exam abbr.mode[data-prompt="(config-if)#"]').tap();
  assert.match(await p.textContent("#acpop"), /On a router: [\s\S]*On a switch: [\s\S]*switch port/, "with no hostname, both meanings");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("an address without its final slash (…/anki) is redirected and opens, even with the offline cache in charge", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  for (const app of ["anki", "cli-lab"]) {
    const r = await p.goto(env.url + app);
    assert.ok(r && r.ok(), `${app}: ${r && r.status()}`);
    assert.ok(p.url().endsWith(`/${app}/`), "redirected to the folder: " + p.url());
    await p.waitForSelector("#stage .card");
  }
  await ctx.close(); env.problems.splice(0);
});

test("on a weak signal, a saved page shows in well under a second instead of waiting for the network", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  for (const page of ["", "day-29-first-hop-redundancy-protocols.html", "anki/", "cli-lab/"]) {
    await p.goto(env.url + page); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await p.waitForTimeout(500);
    env.server.setDelay(4000);   // every answer now takes 4 s
    const t0 = Date.now();
    await p.goto(env.url + page, { waitUntil: "commit" });
    await p.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length, null, { polling: 50 });
    const ms = Date.now() - t0;
    env.server.setDelay(0);
    assert.ok(ms < 1500, `${page || "home"}: blank for ${ms} ms`);
  }
  await ctx.close(); env.problems.splice(0);
});

test("the home page reports how this open went, and its scripts run after it draws without breaking Today", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
  await p.waitForFunction(() => /This open: drawn/.test(document.getElementById("loadtiming").textContent));
  const t = await p.textContent("#loadtiming");
  assert.match(t, /^This open: drawn \d+\.\d\d s after loading began, page arrived after \d+\.\d\d s · offline cache in charge: yes · home screen app: no$/);
  assert.equal(await p.locator('script[src*="today.js"][defer]').count(), 1);
  assert.ok(await p.locator("#today, .today").count(), "the Today plan still draws");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
