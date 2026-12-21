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
  await env.offline(false); await ctx.close();
  env.problems.splice(0); // offline requests are expected to fail
});
