// End to end: the device examples ("See it on R1") in Anki, the notes and the CLI lab, on an iPhone held upright and
// turned sideways. Upright, an 80 column session cannot fit, so it shows as wrapped lines with each table row as a
// block of named values; nothing may need a sideways swipe. Sideways (and on wider screens) it shows as the device
// prints it. A switch shows the device layout upright too.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");
const { DEVICE_EXAMPLES, EXAMPLES_BY_DAY } = require("../../anki/examples.js");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

// the widths that matter: whether the phone layout fits, and which layout shows
const layout = (p, sel) => p.locator(sel).first().evaluate(d => {
  const ph = d.querySelector(".devex-p"), pre = d.querySelector(".devex-t"), sw = d.querySelector(".devex-sw");
  const shown = e => !!e && getComputedStyle(e).display !== "none";
  return { phone: shown(ph), device: shown(pre), sw: shown(sw), over: ph ? ph.scrollWidth - ph.clientWidth : 0, page: document.documentElement.scrollWidth - innerWidth };
});

test("Anki: an example on a card fits an upright phone with no sideways swipe; sideways shows the device layout", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  await p.evaluate(() => { cur = CARDS.find(x => x.id === "k27_vx7lnb"); flipped = true; render(); });
  const ex = "#stage details.devex";
  await p.locator(ex + " summary").first().tap();
  let l = await layout(p, ex);
  assert.deepEqual([l.phone, l.device, l.sw], [true, false, true], "upright: the phone layout, and the switch");
  assert.ok(l.over <= 1 && l.page <= 1, `nothing wider than the screen (${l.over}, ${l.page})`);
  const row = await p.locator(ex + " .devex-p .dr").first().textContent();
  assert.match(row, /Neighbor ID\s*2\.2\.2\.2[\s\S]*Pri\s*1[\s\S]*State\s*FULL\/DR[\s\S]*Address\s*10\.0\.12\.2/, "a table row reads as named values");
  // the switch, at the top where a thumb reaches it
  await p.locator(ex + " .devex-sw input").tap();
  l = await layout(p, ex);
  assert.deepEqual([l.phone, l.device], [false, true], "the switch shows the device layout");
  await p.locator(ex + " .devex-sw input").tap();
  assert.ok((await layout(p, ex)).phone, "and back");
  // sideways
  await p.setViewportSize({ width: 844, height: 390 });
  l = await layout(p, ex);
  assert.deepEqual([l.phone, l.device, l.sw], [false, true, false], "sideways: as the device prints it, no switch needed");
  assert.match(await p.locator(ex + " pre.devex-t").textContent(), /Neighbor ID {5}Pri {3}State/, "the real column layout");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("notes: every example on a day page fits an upright phone, and its prompts still name the interface", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  const days = Object.keys(EXAMPLES_BY_DAY).map(Number).sort((a, b) => a - b);
  const files = require("fs").readdirSync(require("../lib/load").ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f));
  for (const d of days) {
    const f = files.find(x => x.startsWith(`day-${String(d).padStart(2, "0")}-`));
    await p.goto(env.url + f); await p.waitForSelector("#device details.devex");
    const n = await p.locator("#device details.devex").count();
    assert.equal(n, EXAMPLES_BY_DAY[d].length, f);
    for (let k = 0; k < n; k++) {
      const ex = `#device details.devex >> nth=${k}`;
      await p.locator(ex).evaluate(e => { e.open = true; });
      const l = await layout(p, ex);
      assert.ok(l.phone && !l.device, `${f} #${k}: phone layout upright`);
      assert.ok(l.over <= 1, `${f} #${k} (${EXAMPLES_BY_DAY[d][k]}): ${l.over}px wider than the screen`);
    }
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `${f}: the page does not scroll sideways`);
    assert.equal(await p.locator("#device .devex-p abbr.ac").count(), 0, `${f}: device output is not marked as prose acronyms`);
  }
  // a prompt in the phone layout still knows its interface from the lines above it
  await p.goto(env.url + files.find(x => x.startsWith("day-27-"))); await p.waitForSelector("#device details.devex");
  const box = p.locator("#device details.devex").filter({ hasText: "does not take over the DR role" });
  await box.locator("summary").tap();
  await box.locator('.devex-p abbr.mode[data-prompt="R1(config-if)#"]').first().tap();
  assert.match(await p.textContent("#acpop"), /Interface configuration mode[\s\S]*(g0\/0|GigabitEthernet0\/0)/i);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("CLI lab: On the device lists every example, each fitting an upright phone", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/"); await p.click("#m-tools"); await p.click('[data-tool="devices"]');
  await p.waitForSelector("#toolbody details.devex");
  const n = await p.locator("#toolbody details.devex").count();
  assert.equal(n, Object.keys(DEVICE_EXAMPLES).length);
  const over = await p.$$eval("#toolbody details.devex", ds => ds.map(d => { d.open = true; const ph = d.querySelector(".devex-p"); return [d.querySelector("summary").textContent, ph.scrollWidth - ph.clientWidth, getComputedStyle(ph).display]; }));
  assert.deepEqual(over.filter(([, w, disp]) => w > 1 || disp === "none").map(([t, w]) => `${t}: ${w}px`), []);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("exhibits: an Anki card's and an exam question's output fit an upright phone, tables as named values; the switch shows them as printed", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  // the card from the screenshot: show ip ospf interface, three long lines that had to be dragged sideways
  await p.evaluate(() => { cur = CARDS.find(x => x.id === "k28_r496sk"); flipped = false; render(); });
  const x = "#stage .xh";
  let l = await p.locator(x).first().evaluate(h => { const ph = h.querySelector(".x-p"), pre = h.querySelector(".x-t"), v = e => getComputedStyle(e).display !== "none";
    return { phone: v(ph), pre: v(pre), over: ph.scrollWidth - ph.clientWidth, page: document.documentElement.scrollWidth - innerWidth }; });
  assert.deepEqual([l.phone, l.pre], [true, false]); assert.ok(l.over <= 1 && l.page <= 1, `nothing to drag sideways (${l.over}, ${l.page})`);
  assert.match(await p.locator(x + " .x-p").first().textContent(), /State DROTHER, Priority 0/, "the long line wraps instead");
  await p.locator(x + " .x-sw input").first().tap();
  assert.ok(await p.locator(x + " .x-t").first().isVisible(), "the switch shows it as printed");
  // an exam question with a table: a row reads as named values
  await p.goto(env.url + "exam.html");
  await p.evaluate(() => { const q = EXAM_BANK.find(q => q.x && /Neighbor ID +Pri +State/.test(q.x)); document.querySelector("main").insertAdjacentHTML("afterbegin", `<div id="probe">${exhibit(q.x)}</div>`); });
  const row = await p.locator("#probe .x-p .dr").first().textContent();
  assert.match(row, /Neighbor ID\s*\S+[\s\S]*Pri\s*\d+[\s\S]*State/);
  assert.ok(await p.locator("#probe .x-p").evaluate(ph => ph.scrollWidth - ph.clientWidth) <= 1);
  assert.ok(await p.locator("#probe .swipe").isHidden(), "no swipe hint when there is nothing to swipe");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
