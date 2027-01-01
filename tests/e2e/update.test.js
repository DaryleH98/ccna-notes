// A new version reaches the person without opening the app twice: loaded at once when nothing has been touched, a button when
// they are in the middle of something. The server publishes a changed page and service worker, as a push to GitHub does.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const { setup } = require("../lib/browser");
let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const release = (dir, n) => (rel, file) => rel === dir + "sw.js" ? fs.readFileSync(file, "utf8").replace(/const VERSION = (["'])/, `const VERSION = $1anki-v${n}-`) : rel === dir || rel === dir + "index.html" ? fs.readFileSync(file, "utf8").replace("<title>", `<script>window.REL=${n}</script><title>v${n} `) : null;
const ready = async (dir, wait) => {
  const ctx = await env.phone(), p = await ctx.newPage(); await p.goto(env.url + dir); await p.waitForSelector(wait);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller !== null); await p.waitForSelector(wait);
  return { ctx, p };
};
const comeBack = p => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));   // returning to the app

for (const [dir, wait] of [["anki/", "#stage .card"], ["", ".backupbox"]]) test(`${dir || "home"}: a new version loads by itself when nothing has been touched`, async () => {
  const { ctx, p } = await ready(dir, wait);
  assert.doesNotMatch(await p.title(), /^v2 /);
  env.publish(release(dir, 2)); await comeBack(p);
  await p.waitForFunction(() => /^v2 /.test(document.title), null, { timeout: 15000 }); await p.waitForSelector(wait);
  await p.waitForTimeout(600); assert.equal(await p.locator("#newversion").count(), 0);
  env.publish(null); await ctx.close();
});

test("in the middle of a card: a button, and nothing moves until it is tapped", async () => {
  const { ctx, p } = await ready("anki/", "#stage .card");
  await p.click("#show"); const q = await p.textContent("#card .q");
  env.publish(release("anki/", 3)); await comeBack(p); await p.waitForSelector("#newversion", { timeout: 15000 });
  assert.equal(await p.textContent("#card .q"), q); assert.ok(await p.locator('[data-r="3"]').count(), "the answer is still open"); assert.doesNotMatch(await p.title(), /^v3 /);
  const r = await p.$eval("#newversion", e => { const b = e.getBoundingClientRect(); return { in: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, h: b.height }; }); assert.ok(r.in && r.h >= 44);
  await Promise.all([p.waitForNavigation(), p.click("#newversion")]);
  await p.waitForFunction(() => /^v3 /.test(document.title)); await p.waitForSelector("#stage .card"); assert.equal(await p.locator("#newversion").count(), 0);
  env.publish(null); await ctx.close();
});

test("the first visit is not an update: no reload, no button", async () => {
  const ctx = await env.phone(), p = await ctx.newPage(); let loads = 0; p.on("load", () => loads++);
  await p.goto(env.url + "anki/"); await p.waitForFunction(() => navigator.serviceWorker.controller !== null); await p.waitForTimeout(500);
  assert.equal(loads, 1); assert.equal(await p.locator("#newversion").count(), 0);
  await ctx.close();
});

test("going from the home page to Anki or the CLI lab is not an update, and neither is a page that is already the new one", async () => {
  const ctx = await env.phone(), p = await ctx.newPage(); let loads = 0; p.on("load", () => loads++);
  await p.goto(env.url); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  for (const dir of ["anki/", "cli-lab/"]) {   // the home page's worker hands over to the app's own
    loads = 0; await p.goto(env.url + dir); await p.waitForFunction(d => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.endsWith(d + "sw.js"), dir, { timeout: 15000 });
    await p.waitForTimeout(600); assert.equal(loads, 1, dir + " loaded once"); assert.equal(await p.locator("#newversion").count(), 0);
  }
  await p.goto(env.url + "anki/");
  env.publish(release("anki/", 4)); loads = 0; await p.goto(env.url + "anki/");   // the network answers first: the new page, then its worker
  assert.match(await p.title(), /^v4 /); await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await p.waitForTimeout(2500);
  assert.equal(loads, 1, "already new: not loaded again"); assert.equal(await p.locator("#newversion").count(), 0);
  env.publish(null); await ctx.close();
});

for (const [dir, wait] of [["anki/", "#stage .card"], ["cli-lab/", "#stage"], ["", ".backupbox"]]) test(`${dir || "home"}: on a weak signal the reload shows the new version, not an older saved copy`, async () => {
  const { ctx, p } = await ready(dir, wait);
  // the moment of the switch: the new worker is in charge, and the old copies are still there
  await p.evaluate(() => { window.seen = new Promise(ok => navigator.serviceWorker.addEventListener("controllerchange", async () => ok((await (await fetch(location.pathname)).text()).includes("window.REL=5")))); });
  env.publish(release(dir, 5)); await p.mouse.click(2, 2);   // touched: it must not reload by itself here
  assert.equal(await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => window.seen)), true, "the new worker answers with the new page");
  await p.waitForSelector("#newversion"); env.server.setDelay(3000);
  await Promise.all([p.waitForNavigation({ waitUntil: "commit" }), p.click("#newversion")]); await p.waitForFunction(() => /^v5 /.test(document.title), null, { timeout: 2000 });
  env.server.setDelay(0); env.publish(null); await ctx.close();
});
