// End to end on a PC: a 1366×800 laptop screen with a mouse and keyboard, no touch. The phone is the main target;
// this makes sure nothing is broken or awkward on a computer.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");
const { answerOne } = require("../lib/exam");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const pc = (opts = {}) => env.phone({ viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined, ...opts });

test("every app and a sample of day pages load cleanly on a laptop screen, light and dark", async () => {
  for (const scheme of ["light", "dark"]) {
    const ctx = await pc({ colorScheme: scheme }), p = await ctx.newPage();
    for (const u of ["", "exam.html", "anki/", "cli-lab/", "day-09-switch-interfaces.html", "day-13-subnetting-part-1.html", "day-25-rip-and-eigrp.html", "day-68-agentic-ai-and-prompts.html"]) {
      const r = await p.goto(env.url + u); assert.equal(r.status(), 200, u);
      assert.ok(await env.overflow(p) <= 0, `${scheme} ${u || "index"}: wider than the window`);
      // every page uses a computer screen's width (1240px here), while long paragraphs keep a readable line length
      const { w, wide } = await p.evaluate(() => { const el = document.querySelector(".wrap"), ps = [...document.querySelectorAll("main p, .lede, .card p")].filter(x => x.offsetParent);
        // a paragraph wider than 1000px must be capped in characters (84ch), so its lines stay readable at any font size
        return { w: el ? el.getBoundingClientRect().width : 0, wide: ps.filter(x => x.getBoundingClientRect().width > 1000 && getComputedStyle(x).maxWidth === "none").map(x => x.textContent.slice(0, 40)) }; });
      assert.ok(w >= 1200 && w <= 1300, `${u || "index"}: the page uses the screen (${w}px)`);
      assert.deepEqual(wide, [], `${u || "index"}: paragraphs stay readable`);
    }
    await ctx.close();
  }
  assert.deepEqual(env.problems.splice(0), []);
});

test("practice exam with the keyboard: letters pick, Enter goes on, and the hint shows only with a mouse", async () => {
  const ctx = await pc(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.click('[data-start="diag"]');
  // the hint is on the multiple choice screen: put one first (the diagnostic's other formats land anywhere)
  await p.evaluate(() => { const c = EX.current, k = c.items.findIndex(i => !BY_ID[i.id].type || BY_ID[i.id].type === "mc"); c.items.unshift(...c.items.splice(k, 1)); draft = null; saveEx(); render(); });
  assert.ok(await p.locator(".keyhint").isVisible());
  const n = await p.evaluate(() => EX.current.items.length);
  for (let k = 0; k < n; k++) {
    // the other formats (drag and drop, a lab and so on) are answered through the page; multiple choice by the keys
    if (await p.evaluate(() => { const q = BY_ID[EX.current.items[EX.current.idx].id]; return !!q.type && q.type !== "mc"; })) { await answerOne(p, true); continue; }
    const keys = await p.evaluate(() => { const it = EX.current.items[EX.current.idx], q = BY_ID[it.id]; return q.a.map(a => "abcdefg"[it.order.indexOf(a)]); });
    await p.keyboard.press("Enter");                                  // nothing picked yet: Enter does nothing
    assert.equal(await p.evaluate(() => EX.current && EX.current.idx), k);
    for (const key of keys) await p.keyboard.press(key);
    await p.keyboard.press("Enter");
  }
  assert.match(await p.textContent(".score-hero"), /100%/);
  await p.keyboard.press("a");                                          // keys do nothing on the results page
  assert.match(await p.textContent(".score-hero"), /100%/);
  await ctx.close();
  const phone = await env.phone(), q = await phone.newPage();
  await q.goto(env.url + "exam.html"); await q.click('[data-start="diag"]');
  assert.ok(!(await q.locator(".keyhint").isVisible()), "no keyboard hint on a phone");
  await phone.close();
});

test("number keys work too, and Choose 2 takes two keys", async () => {
  const ctx = await pc(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.click('[data-start="mock"]');
  await p.evaluate(() => { const c = EX.current, q = EXAM_BANK.find(x => x.a.length === 2); c.items[0] = { id: q.id, order: q.o.map((_, i) => i) }; c.idx = 0; saveEx(); render(); });
  const nums = await p.evaluate(() => { const it = EX.current.items[0]; return BY_ID[it.id].a.map(a => String(it.order.indexOf(a) + 1)); });
  await p.keyboard.press(nums[0]); assert.ok(await p.locator("#nextq").isDisabled());
  await p.keyboard.press(nums[1]); assert.ok(await p.locator("#nextq").isEnabled());
  await p.keyboard.press("Enter");
  assert.equal(await p.evaluate(() => EX.current.idx), 1);
  await ctx.close();
});

test("Anki on a PC: Space flips, 3 rates Good", async () => {
  const ctx = await pc(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  const id = await p.evaluate(() => cur.id);
  await p.keyboard.press("Space"); assert.ok(await p.locator("[data-r]").count());
  await p.keyboard.press("3");
  assert.ok(await p.evaluate(i => !!JSON.parse(localStorage.getItem("ccna_anki_v1")).cards[i], id));
  await ctx.close();
});

test("CLI lab on a PC: type a command and press Enter, Tab completes, keys rate", async () => {
  const ctx = await pc(), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card");
  await p.evaluate(() => practice(ITEMS.find(i => i.kind === "type" && i.ans === "configure terminal")));
  await p.locator("#cmd").pressSequentially("configure ter"); await p.keyboard.press("Tab");
  assert.equal((await p.inputValue("#cmd")).trim(), "configure terminal");
  await p.keyboard.press("Enter");
  await p.locator("body").click({ position: { x: 5, y: 5 } }); await p.keyboard.press("3");
  assert.equal(await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("ccna_cli_v1")).items).length), 1);
  await ctx.close();
});

test("Today on a PC: the panel and buttons work with a mouse", async () => {
  const ctx = await pc(), p = await ctx.newPage();
  await p.goto(env.url); await p.waitForSelector("#today .plan");
  await p.fill("#dayset", "30"); await p.click("#daysave");
  await p.click('[data-b="45"]'); assert.match(await p.textContent("#today .plan"), /Day 31/);
  await p.click("#dayplus"); assert.match(await p.textContent("#today .course"), /Course day 31/);
  await ctx.close();
});

test("acronyms in the notes open on hover with a mouse and close when it leaves", async () => {
  const ctx = await pc(), p = await ctx.newPage();
  await p.goto(env.url + "day-29-first-hop-redundancy-protocols.html"); await p.waitForSelector("abbr.ac");
  const h = p.locator('#exam abbr.ac[data-ac="HSRP"]').first();
  await h.hover(); await p.waitForSelector("#acpop:not([hidden])");
  assert.match(await p.textContent("#acpop .acpop-h"), /HSRP\s*Hot Standby Router Protocol/);
  assert.ok(!(await p.locator("#acpop .acclose").isVisible()), "no Close button needed with a mouse");
  await p.mouse.move(2, 2); await p.waitForSelector("#acpop", { state: "hidden" });
  await h.focus(); await p.keyboard.press("Enter"); assert.ok(await p.locator("#acpop").isVisible(), "the keyboard opens it too");
  await p.keyboard.press("Escape"); assert.ok(await p.locator("#acpop").isHidden());
  await ctx.close();
});
