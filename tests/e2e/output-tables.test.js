// End to end: the wide, real IOS tables on Anki cards and CLI lab drills keep their columns on a phone.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

test("Anki: the SVI card reads as named values on a phone, and as printed it shows the header lined up, scrolling inside its box", async () => {
  for (const scheme of ["light", "dark"]) {
    const ctx = await env.phone({ colorScheme: scheme }), p = await ctx.newPage();
    await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
    await p.evaluate(() => { cur = CARDS.find(c => /^The SVI line/.test(c.q)); flipped = false; render(); });
    // upright on a phone, the table reads as named values, with nothing to drag
    const row = await p.locator("#stage .x-p .dr").first().textContent();
    assert.match(row, /Interface\s*Vlan20[\s\S]*IP-Address\s*10\.2\.2\.1[\s\S]*Status\s*up[\s\S]*Protocol\s*down/);
    assert.ok(await p.locator("#stage .x-p").first().evaluate(e => e.scrollWidth <= e.clientWidth + 1));
    // and as printed on the device: the header lined up over its columns, the rows never wrapped
    await p.locator("#stage .x-sw input").first().tap();
    const box = p.locator("#stage pre.out").first();
    assert.ok(await box.isVisible());
    const lines = (await box.textContent()).split("\n");
    assert.match(lines[0], /^Interface\s+IP-Address\s+OK\? Method Status\s+Protocol$/);
    assert.match(lines[1], /^Vlan20\s+10\.2\.2\.1\s+YES manual up\s+down$/);
    assert.equal(lines[0].indexOf("Status"), lines[1].indexOf("up"), "Status lines up over its column");
    assert.ok(await box.evaluate(e => { const rows = [...e.querySelectorAll(".tl")]; return rows.length >= 2 && rows.every(r => getComputedStyle(r).whiteSpace === "pre" && r.getClientRects().length === 1); }), "rows never wrap");
    assert.ok(await box.evaluate(e => e.scrollWidth > e.clientWidth), "the table scrolls sideways inside the box");
    assert.ok(await env.overflow(p) <= 0, `${scheme}: page wider than the phone`);
    await ctx.close();
  }
  assert.deepEqual(env.problems.splice(0), []);
});

test("CLI lab: the up/down drill shows the full header and row", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card");
  await p.evaluate(() => practice(ITEMS.find(i => i.kind === "output" && i.q === "What does up/down mean?")));
  const text = await p.locator("#stage pre.out").first().textContent();
  assert.match(text, /^R1#show ip interface brief \| include Interface\|Serial\nInterface\s+IP-Address\s+OK\? Method Status\s+Protocol\nSerial0\/0\/0\s+10\.9\.9\.1\s+YES manual up\s+down$/);
  assert.ok(await env.overflow(p) <= 0);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
