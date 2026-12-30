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
// In the iPhone simulator, taps sent through safaridriver do not reach the page, so tap and type through JavaScript there.
// That still runs the app in iPhone Safari's engine and storage, which is what this test is for.
const SIM = !!process.env.SAFARI_SIMULATOR;
// tap() takes a locator (By...) or an element already found
const tap = async loc => { const el = loc && loc.using ? await driver.findElement(loc) : await loc; return SIM ? js("arguments[0].scrollIntoView(); arguments[0].click();", el) : el.click(); };
const typeInto = async (loc, value, submit) => {
  const el = await driver.findElement(loc);
  if (!SIM) { await el.clear(); return el.sendKeys(value + (submit ? "\n" : "")); }
  await js("const e = arguments[0]; e.value = arguments[1]; e.dispatchEvent(new Event('input', { bubbles: true })); if (arguments[2]) e.form.requestSubmit();", el, value, !!submit);
};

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
  await typeInto(By.id("dayset"), "24");
  await tap(By.id("daysave"));
  await tap(By.css('[data-b="45"]'));
  assert.match(await text("#today .plan"), /Skim Day 25/);
  await driver.get(url("day-13-subnetting-part-1.html")); await waitFor(".q");
  const a = await js('return +document.querySelector(".q").getAttribute("data-a")');
  await tap((await driver.findElements(By.css(".q .opt")))[a]);
  assert.match(await text("#scoreTxt"), /^1 of 8 answered, 1 right/);
  await driver.navigate().refresh(); await waitFor(".q");
  assert.match(await text("#scoreTxt"), /^1 of 8 answered/, "kept after reload");
});

test("Anki: flip a card and rate it; the rating is saved", async () => {
  await driver.get(url("anki/")); await waitFor("#stage .card");
  const id = await js("return cur.id");
  await tap(By.id("show"));
  await tap(By.css('[data-r="3"]'));
  assert.equal(await js("return !!JSON.parse(localStorage.getItem('ccna_anki_v1')).cards[arguments[0]]", id), true);
  assert.match(await text(".track"), /Day 24 of 68/, "the course day set on the notes page is shared");
});

test("CLI lab: type a command with Safari's keyboard input", async () => {
  await driver.get(url("cli-lab/")); await waitFor("#stage .card");
  // this checks Safari's keyboard input from memory, so the learning rounds are off (they have their own tests)
  await js('ST.rounds = 0; practice(ITEMS.find(i => i.kind === "type" && i.ans === "configure terminal"))');
  await waitFor("#cmd"); await typeInto(By.id("cmd"), "conf t", true);
  await driver.wait(async () => /configure terminal/.test(await text("#term")), 5000);
  assert.ok(await js('return !!document.querySelector(".rate")'));
});

test("practice exam: start, answer, finish, and see the result", async () => {
  await driver.get(url("exam.html")); await waitFor('[data-start="diag"]');
  await tap(By.css('[data-start="diag"]')); await waitFor(".qcard");
  // this checks Safari's taps on multiple choice; the other formats (labs, drag and drop) have their own tests
  await js('EX.current.items = EX.current.items.filter(i => !BY_ID[i.id].type || BY_ID[i.id].type === "mc"); saveEx(); render();'); await waitFor(".qcard");
  const n = await js("return EX.current.items.length");
  for (let k = 0; k < n; k++) {
    const picks = await js("const it = EX.current.items[EX.current.idx]; return BY_ID[it.id].a;");
    for (const oi of picks) await tap(By.css(`[data-oi="${oi}"]`));
    await tap(By.id("nextq"));
  }
  await waitFor(".score-hero");
  assert.match(await text(".score-hero"), /100%/);
  assert.equal(await js("return document.querySelectorAll('.dbar').length"), 5);
});

test("an exam in progress is kept across a reload", async () => {
  await driver.get(url("exam.html")); await waitFor('[data-start="mock"]');
  await tap(By.css('[data-start="mock"]')); await waitFor(".qcard");
  await js('const c = EX.current, k = c.items.findIndex(i => !BY_ID[i.id].type || BY_ID[i.id].type === "mc"); c.items.unshift(...c.items.splice(k, 1)); saveEx(); render();'); await waitFor(".qcard");
  const oi = await js("return BY_ID[EX.current.items[0].id].a[0]");
  const multi = await js("return BY_ID[EX.current.items[0].id].a");
  for (const x of multi) await tap(By.css(`[data-oi="${x}"]`));
  await tap(By.id("nextq"));
  await driver.navigate().refresh(); await waitFor(".qcard");
  assert.match(await text(".qmeta"), /Question 2 of \d+/);
  assert.ok(oi >= 0);
});

// Where the time goes when the home page opens in real Safari: printed in the workflow log, so slow opens on an iPhone
// can be traced to the service worker's start, the network or the page itself
test("timing: opening the home page with the offline cache in charge", async () => {
  await driver.get(url("")); await waitFor("h1");
  await driver.wait(async () => js("return !!(navigator.serviceWorker && navigator.serviceWorker.controller)"), 15000).catch(() => {});
  const rows = [];
  for (let k = 1; k <= 3; k++) {
    await driver.get(url("")); await waitFor("h1");
    await driver.sleep(300);
    const t = await js(`const n = performance.getEntriesByType("navigation")[0] || {}, p = performance.getEntriesByName("first-contentful-paint")[0];
      return { sw: !!navigator.serviceWorker.controller, workerStart: Math.round(n.workerStart || 0), fetchStart: Math.round(n.fetchStart || 0),
        responseStart: Math.round(n.responseStart || 0), responseEnd: Math.round(n.responseEnd || 0), domInteractive: Math.round(n.domInteractive || 0),
        domContentLoaded: Math.round(n.domContentLoadedEventEnd || 0), load: Math.round(n.loadEventEnd || 0), firstPaint: p ? Math.round(p.startTime) : null };`);
    rows.push(t);
    console.log(`SAFARI TIMING open ${k}: ` + JSON.stringify(t));
  }
  // a page served from the cache should start arriving within a second in Safari
  assert.ok(rows.some(r => r.responseStart < 1500), "the home page starts arriving within 1.5 s");
});
