// End to end: the Packet Tracer checklists on the day pages, and the runs they add to the lab tracker
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { setup } = require("../lib/browser"), { PT_LABS } = require("../../pt-labs.js");
const page = d => fs.readdirSync(path.resolve(__dirname, "../..")).find(f => f.startsWith(`day-${String(d).padStart(2, "0")}-`));

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const runs = (p, d) => p.evaluate(d => (JSON.parse(localStorage.getItem("ccnanotes.labrun." + d)) || {}).runs || [], d);
const tickAll = async (p, id) => { const n = await p.locator(`[data-lab="${id}"] [data-pt]`).count(); for (let i = 0; i < n; i++) await p.check(`[data-lab="${id}"] [data-pt="${i}"]`); return n; };

test("the first command is hidden until you answer; ticks and the answer are kept; Finished adds one run; Undo takes it back", async () => {
  const ctx = await env.phone(), p = await ctx.newPage(), L = PT_LABS.find(l => l.id === "22"), at = '[data-lab="22"] ';
  await p.goto(env.url + page(22)); await p.waitForSelector(at + "[data-pt]");
  assert.ok(!(await p.textContent(at)).includes(L.cmd), "the answer is not shown before you try");
  await p.click(at + "form .check");
  assert.equal(await p.locator(at + "form").count(), 1, "an empty answer asks again");
  await p.fill(at + "form input", "<b>sh vlan</b>"); await p.click(at + "form .check");
  assert.match(await p.textContent(at + ".pt-cmd"), /You typed <b>sh vlan<\/b>\. Check first: show spanning-tree/, "what was typed is shown as text, with the answer");
  await p.check(at + '[data-pt="1"]');
  assert.ok(await p.isDisabled(at + "[data-finish]"), "not finished with tasks left");
  const p2 = await ctx.newPage(); await p2.goto(env.url + page(22)); await p2.waitForSelector(at + "[data-pt]");
  assert.ok(await p2.isChecked(at + '[data-pt="1"]'), "the tick is kept"); assert.equal(await p2.locator(at + ".pt-cmd").count(), 1, "and the answer");
  await tickAll(p2, "22"); await p2.click(at + "[data-finish]");
  assert.equal((await runs(p2, 22)).length, 1);
  assert.match(await p2.textContent("#lt-status"), /^Done 1 time.+Redo from blank due .+ \(in 3 days\)\.$/, "the tracker above shows it at once");
  assert.match(await p2.textContent(at + ".pt-done"), /Download the original \.pkt file again before you redo this/);
  assert.equal(await p2.locator(at + "[data-pt]:checked").count(), 0, "the list is empty for the redo");
  assert.equal(await p2.locator(at + "form").count(), 1, "and asks for the first command again");
  await p2.click(at + "[data-undo]");
  assert.equal((await runs(p2, 22)).length, 0); assert.match(await p2.textContent("#lt-status"), /^Not done yet/);
  assert.equal(await p2.locator(at + "[data-pt]:checked").count(), L.tasks.length, "Undo brings the ticks back");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("two labs of a day finished on one day are one run; on another day the next run counts", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + page(11)); await p.waitForSelector('[data-lab="11b"] [data-pt]');
  await p.fill('[data-lab="11a"] form input', "sh ip ro"); await p.click('[data-lab="11a"] form .check');
  assert.match(await p.textContent('[data-lab="11a"] .pt-cmd'), /^Right\. Check first: show ip route/, "a shortened command is right");
  for (const id of ["11a", "11b"]) { await tickAll(p, id); await p.click(`[data-lab="${id}"] [data-finish]`); }
  assert.equal((await runs(p, 11)).length, 1, "the second is not taken for the redo in 3 days");
  await p.click('[data-lab="11b"] [data-undo]');
  assert.equal((await runs(p, 11)).length, 1, "Undo on the second leaves the first one's run");
  await p.evaluate(() => { const r = JSON.parse(localStorage.getItem("ccnanotes.labrun.11")); r.runs = [Date.now() - 4 * 864e5]; localStorage.setItem("ccnanotes.labrun.11", JSON.stringify(r)); });
  await p.click('[data-lab="11b"] [data-finish]');
  assert.equal((await runs(p, 11)).length, 2, "a later day is a new run");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("damaged saved progress still draws the list", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.addInitScript(() => { localStorage.setItem("ccnanotes.ptlab.22", '{"t":"x","said":5,"at":"no"}'); localStorage.setItem("ccnanotes.ptlab.11a", "{bad"); });
  for (const d of [22, 11]) { await p.goto(env.url + page(d)); await p.waitForSelector("#pkt [data-pt]"); assert.equal(await p.locator("#pkt [data-pt]:checked").count(), 0); }
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("every checklist opens and fits a phone upright and sideways, and a PC", async () => {
  const ctx = await env.phone(), p = await ctx.newPage(); let n = 0;
  for (const d of new Set(PT_LABS.map(l => l.day))) {
    await p.goto(env.url + page(d)); await p.waitForSelector("#pkt [data-pt]"); n += await p.locator("#pkt .pt").count();
    for (const [width, height] of [[390, 844], [926, 428], [1897, 950]]) {
      await p.setViewportSize({ width, height });
      // WebKit resizes after the call returns: measure once the page has the new width and has been laid out with it
      await p.waitForFunction(w => innerWidth === w, width); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const bad = await p.evaluate(() => { const b = document.getElementById("pkt"), r = b.getBoundingClientRect().right; return [...b.querySelectorAll("*")].filter(e => e.getBoundingClientRect().right > r + 1).map(e => e.outerHTML.slice(0, 80)); });
      assert.deepEqual(bad, [], `Day ${d} at ${width}`);
      const small = await p.$$eval("#pkt [data-pt]", x => x.filter(i => i.closest("label").getBoundingClientRect().height < 44).length); assert.equal(small, 0, `Day ${d}: rows a thumb can hit`);
    }
  }
  assert.equal(n, PT_LABS.length);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
