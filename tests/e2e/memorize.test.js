// End to end: Must memorize in Anki. The Exam topics filter shows exactly the cards memorize.js names, the Memorize sheet
// lists every fact by domain, and printing it shows only the sheet, on one page.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

test("the Must memorize filter: every card memorize.js names, on any day, and no other", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  const want = await p.evaluate(() => CARDS.filter(c => c.memo).length);
  const ids = await p.evaluate(() => MEMO_IDS.size + MEMO_NEW.length);
  assert.equal(want, ids, "every named card and every new card is in the deck");
  await p.click(".picker summary");
  assert.match(await p.textContent("#topic"), new RegExp(`Must memorize: facts to know by heart \\(\\d+\\)`));
  await p.selectOption("#topic", "memo");
  await p.click("#m-browse"); await p.waitForSelector("#stage .list");
  // Browse lists the chosen days' cards in the filter: tick every day so all of them show
  const shown = await p.evaluate(() => { Object.keys(DAYS).forEach(d => { ST.sel[d] = 1; }); renderPicker(); render(); return pool().length; });
  assert.equal(shown, want, "with every day chosen, the filter shows each Must memorize card");
  assert.ok(await p.evaluate(() => pool().every(c => c.memo || c.mine)), "and nothing else");
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("ccna_anki_v1")).topic), "memo", "the choice is kept");
  await ctx.close();
});

test("the Memorize sheet lists every fact by domain, and prints only the sheet, on one page", async () => {
  const ctx = await env.desktop ? await env.desktop() : await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  await p.click("#m-sheet"); await p.waitForSelector(".memosheet");
  const n = await p.evaluate(() => MEMORIZE.reduce((s, g) => s + g.facts.length, 0));
  assert.equal(await p.locator(".memosheet li").count(), n);
  assert.deepEqual(await p.locator(".memosheet h3").allTextContents(), ["1.0 Network Infrastructure and Connectivity", "2.0 Switching and Network Access", "3.0 IP Routing", "4.0 Network Services and Security", "5.0 AI, and Network Operations and Management"]);
  assert.match(await p.textContent(".memosheet"), /Administrative distance: connected 0, static 1/);
  await p.emulateMedia({ media: "print" });
  const seen = await p.evaluate(() => [...document.querySelectorAll("body *")].filter(e => getComputedStyle(e).display !== "none" && !e.closest(".memosheet") && !e.querySelector(".memosheet") && e.getClientRects().length).map(e => e.tagName + "." + e.className).slice(0, 5));
  assert.deepEqual(seen, [], "printing shows only the sheet");
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById("sheet-print")).display), "none", "no Print button on paper");
  if (p.pdf) { try {
    const pdf = await p.pdf({ format: "Letter", preferCSSPageSize: true });
    const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    assert.equal(pages, 1, `the sheet prints on ${pages} pages`);
  } catch (e) { if (!/not supported|only supported/i.test(e.message)) throw e; } }
  await p.emulateMedia({ media: "screen" });
  // printing any other view is untouched: the scoped rule hides nothing without the sheet
  await p.click("#m-browse"); await p.emulateMedia({ media: "print" });
  assert.notEqual(await p.evaluate(() => getComputedStyle(document.querySelector("header")).display), "none");
  await ctx.close();
});
