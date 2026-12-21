// Real Safari, driven by Apple's safaridriver (macOS only; GitHub's Mac runners have it). Playwright cannot drive
// Safari itself, so this checks what matters most in Safari's own engine: every app opens and works, progress is
// kept, and the Safari specific fixes hold (date parsing, the acronym pattern).
// SAFARI_SIMULATOR=1 drives Safari in an iPhone simulator instead of the Mac.
// Run on a Mac: sudo safaridriver --enable && npm run test:safari
const test = require("node:test"), assert = require("node:assert/strict");
const { Builder, By, until } = require("selenium-webdriver");
const safari = require("selenium-webdriver/safari");
const { start } = require("../lib/server");

let server, driver;
const url = p => server.url + p;
const js = (code, ...args) => driver.executeScript(code, ...args);
const waitFor = (css, ms = 15000) => driver.wait(until.elementLocated(By.css(css)), ms);
const text = async css => (await driver.findElement(By.css(css))).getText();

test.before(async () => {
  server = await start(0, { plain: true });
  const opts = new safari.Options();
  if (process.env.SAFARI_SIMULATOR) {
    opts.set("platformName", "iOS"); opts.set("safari:useSimulator", true);
    if (process.env.SIMULATOR_UDID) opts.set("safari:deviceUDID", process.env.SIMULATOR_UDID); else opts.set("safari:deviceType", "iPhone");
  }
  driver = await new Builder().forBrowser("safari").setSafariOptions(opts).build();
  await driver.get(url("")); await js("localStorage.clear(); sessionStorage.clear();");
});
test.after(async () => { if (driver) await driver.quit(); if (server) await server.close(); });

test("this is really Safari", async () => {
  const ua = await js("return navigator.userAgent");
  assert.match(ua, /Safari\//); assert.doesNotMatch(ua, /Chrome|Chromium|Edg\//);
  console.log("user agent:", ua);
});

test("the new card limit keeps today's count in Safari", async () => {
  await driver.get(url("anki/")); await waitFor("#stage .card");
  console.log("this Safari parses new Date(\"2026-12-5\"):", !(await js('return isNaN(new Date("2026-12-5").getTime())')));
  const kept = await js(`let log = {}; for (let d = 1; d <= 9; d++) log = logNew(log, "2026-12-" + d, 5); log = logNew(log, "2026-12-10", 3); return [log["2026-12-10"], Object.keys(log).length, !!log["2026-12-1"]];`);
  assert.deepEqual(kept, [3, 7, false]);
});

test("acronyms: the lookbehind pattern works in this Safari", async () => {
  const out = await js('return abbrify("Use OSPF here. <code>OSPF</code>")');
  assert.equal((out.match(/data-ac="OSPF"/g) || []).length, 1);
});

test("notes: Today plans by the time you pick, and a knowledge check answer is saved", async () => {
  await driver.get(url("")); await waitFor("#today .plan");
  await (await driver.findElement(By.id("dayset"))).clear(); await driver.findElement(By.id("dayset")).sendKeys("24");
  await driver.findElement(By.id("daysave")).click();
  await driver.findElement(By.css('[data-b="45"]')).click();
  assert.match(await text("#today .plan"), /Skim Day 25/);
  await driver.get(url("day-13-subnetting-part-1.html")); await waitFor(".q");
  const a = await js('return +document.querySelector(".q").getAttribute("data-a")');
  await (await driver.findElements(By.css(".q .opt")))[a].click();
  assert.match(await text("#scoreTxt"), /^1 of 8 answered, 1 right/);
  await driver.navigate().refresh(); await waitFor(".q");
  assert.match(await text("#scoreTxt"), /^1 of 8 answered/, "kept after reload");
});

test("Anki: flip a card and rate it; the rating is saved", async () => {
  await driver.get(url("anki/")); await waitFor("#stage .card");
  const id = await js("return cur.id");
  await driver.findElement(By.id("show")).click();
  await driver.findElement(By.css('[data-r="3"]')).click();
  assert.equal(await js("return !!JSON.parse(localStorage.getItem('ccna_anki_v1')).cards[arguments[0]]", id), true);
  assert.match(await text(".track"), /Day 24 of 68/, "the course day set on the notes page is shared");
});

test("CLI lab: type a command with Safari's keyboard input", async () => {
  await driver.get(url("cli-lab/")); await waitFor("#stage .card");
  await js('practice(ITEMS.find(i => i.kind === "type" && i.ans === "configure terminal"))');
  const cmd = await waitFor("#cmd"); await cmd.sendKeys("conf t\n");
  await driver.wait(async () => /configure terminal/.test(await text("#term")), 5000);
  assert.ok(await js('return !!document.querySelector(".rate")'));
});

test("practice exam: start, answer, finish, and see the result", async () => {
  await driver.get(url("exam.html")); await waitFor('[data-start="diag"]');
  await driver.findElement(By.css('[data-start="diag"]')).click(); await waitFor(".qcard");
  const n = await js("return EX.current.items.length");
  for (let k = 0; k < n; k++) {
    const picks = await js("const it = EX.current.items[EX.current.idx]; return BY_ID[it.id].a;");
    for (const oi of picks) await driver.findElement(By.css(`[data-oi="${oi}"]`)).click();
    await driver.findElement(By.id("nextq")).click();
  }
  await waitFor(".score-hero");
  assert.match(await text(".score-hero"), /100%/);
  assert.equal(await js("return document.querySelectorAll('.dbar').length"), 5);
});

test("an exam in progress is kept across a reload", async () => {
  await driver.get(url("exam.html")); await waitFor('[data-start="mock"]');
  await driver.findElement(By.css('[data-start="mock"]')).click(); await waitFor(".qcard");
  const oi = await js("return BY_ID[EX.current.items[0].id].a[0]");
  const multi = await js("return BY_ID[EX.current.items[0].id].a");
  for (const x of multi) await driver.findElement(By.css(`[data-oi="${x}"]`)).click();
  await driver.findElement(By.id("nextq")).click();
  await driver.navigate().refresh(); await waitFor(".qcard");
  assert.match(await text(".qmeta"), /Question 2 of 100/);
  assert.ok(oi >= 0);
});
