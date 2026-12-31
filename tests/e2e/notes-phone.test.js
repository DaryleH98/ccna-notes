// End to end: every notes page on a phone shows all of every table and every device example, with nothing past the edge
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const ROOT = path.resolve(__dirname, "..", "..");
const days = fs.readdirSync(ROOT).filter(f => /^day-\d+.*\.html$/.test(f)).sort();

test("on a phone, no table cell or device example runs past the edge of the screen on any notes page", async () => {
  const ctx = await env.phone(), p = await ctx.newPage(), bad = [];
  for (const f of days) {
    await p.goto(env.url + f); await p.waitForLoadState("load");
    const r = await p.evaluate(() => {
      document.querySelectorAll("details").forEach(d => d.open = true);
      const W = innerWidth, out = [];
      document.querySelectorAll("table").forEach((t, ti) => t.querySelectorAll("td, th").forEach(c => {
        const b = c.getBoundingClientRect(); if (c.textContent.trim() && b.width > 1 && (b.right > W + 1 || b.left < -1)) out.push(`table ${ti}: "${c.textContent.trim().slice(0, 40)}" ends at ${Math.round(b.right)} of ${W}`);
      }));
      document.querySelectorAll(".devex-p").forEach((x, k) => { if (x.scrollWidth > x.clientWidth + 1) out.push(`device example ${k} (${(x.closest("details").querySelector("summary") || {}).textContent.trim().slice(0, 50)}) is ${x.scrollWidth} wide in ${x.clientWidth}`); });
      return out;
    });
    r.slice(0, 3).forEach(x => bad.push(`${f}: ${x}`));
  }
  assert.deepEqual(bad, []);
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("a wide notes table becomes a card per row on a phone, every column labelled, and stays a table on a computer", async () => {
  const f = days.find(d => d.startsWith("day-29"));
  let ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + f); await p.waitForLoadState("load");
  const t = p.locator("table.stack").first();
  assert.ok(await t.count(), "stacked on a phone");
  const glbp = await t.evaluate(el => [...el.querySelectorAll("td")].filter(c => c.dataset.label === "GLBP").map(c => c.textContent.trim()));
  assert.ok(glbp.includes("Cisco"), "the GLBP column, hidden before, is there with its label");
  await ctx.close();
  ctx = await env.browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true }); p = await ctx.newPage();
  await p.goto(env.url + f); await p.waitForLoadState("load");
  assert.equal(await p.locator("table.stack").count(), 0, "a computer keeps the table");
  await ctx.close();
});
