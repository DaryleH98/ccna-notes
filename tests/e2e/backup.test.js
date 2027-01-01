// End to end: backing up and restoring progress. The full backup covers every app and the notes pages; one app files
// still work; on a phone the file goes through the share sheet; restoring over newer progress asks first.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs");
const { setup } = require("../lib/browser"), { ready } = require("../lib/edges");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
// no share sheet (a computer), so files download; or a stub share sheet that records what it is given
const noShare = () => { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }); };
const page = async (path, init) => { const ctx = await env.phone(), p = await ctx.newPage(); if (init) await (Array.isArray(init) ? p.addInitScript(init[0], init[1]) : p.addInitScript(init)); await p.goto(env.url + path); return { ctx, p }; };
const SEED = {
  ccna_anki_v1: JSON.stringify({ cards: { k16_test: { due: 1, ivl: 3, ease: 2.5, r: 3, t: 1 } } }),
  ccna_cli_v1: JSON.stringify({ items: { cli_test: { due: 1, ivl: 2, r: 3, t: 1 } } }),
  ccna_exam_v1: JSON.stringify({ history: [{ kind: "mock", at: 1, right: 88, total: 100, pct: 88, dom: {} }], seen: {} }),
  jitl_decks_v1: JSON.stringify({ mine: { name: "My deck", cards: [] } }),
  jitl_tracker_v1: JSON.stringify({ done: 22, exam: "2027-02-23", log: {}, daySet: true }),
  "ccnanotes.lab.9": JSON.stringify({ 0: true, 1: true }),           // a ★ lab checklist on a day page
  "ccnanotes.kc.17": JSON.stringify({ score: 7, of: 8 })              // a knowledge check score
};
const seed = p => p.evaluate(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, SEED);
const wipe = p => p.evaluate(async () => { localStorage.clear(); document.cookie = "jitl_day=; max-age=0; path=/"; await new Promise(r => { const q = indexedDB.deleteDatabase("ccna-backup"); q.onsuccess = q.onerror = q.onblocked = () => r(); }); });
const dump = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => !/:at$/.test(k)).map(k => [k, localStorage.getItem(k)])));

// choose a file, look at the preview, then tap Restore (the page reloads)
const restore = async (p, file) => { await p.setInputFiles("#restoreall", file); await p.waitForSelector("#bk-yes"); await Promise.all([p.waitForNavigation(), p.click("#bk-yes")]); };

test("Back up everything: one file with every app and the notes pages, restored after a wipe", async () => {
  const { ctx, p } = await page("", noShare); await p.waitForSelector(".backupbox");
  await seed(p); await p.reload(); await p.waitForSelector(".backupbox");
  assert.match(await p.textContent(".backupbox"), /No backup yet/);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#backupall")]);
  assert.match(dl.suggestedFilename(), /^ccna-backup-\d{4}-\d+-\d+\.json$/);
  const file = await dl.path(), j = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(j.app, "ccna_all_v1");
  for (const [k, v] of Object.entries(SEED)) assert.equal(j.data[k], v, `${k} is in the backup`);
  assert.match(await p.textContent(".backupbox"), /Last backup: today/);
  // lose everything, including the device's own backup copies, then restore from the file
  await wipe(p); await p.reload(); await p.waitForSelector(".backupbox");
  assert.equal((await dump(p)).ccna_exam_v1, undefined, "really gone");
  await restore(p, file);
  await p.waitForSelector(".backupbox"); assert.match(await p.textContent(".bk-say"), /Backup restored/);
  const back = await dump(p);
  for (const [k, v] of Object.entries(SEED)) if (k !== "jitl_tracker_v1") assert.equal(back[k], v, `${k} restored`);
  assert.equal(JSON.parse(back.jitl_tracker_v1).done, 22, "course day restored");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("on a phone the backup goes through the share sheet; cancelling saves nothing", async () => {
  // runs in the page, so the mode is passed in as an argument, not taken from this file
  const stub = mode => [m => { window.__shared = []; window.__mode = m;
    Object.defineProperty(navigator, "canShare", { value: d => !!(d && d.files), configurable: true });
    Object.defineProperty(navigator, "share", { value: d => { window.__shared.push(d); return window.__mode === "cancel" ? Promise.reject(Object.assign(new Error("cancelled"), { name: "AbortError" })) : Promise.resolve(); }, configurable: true }); }, mode];
  let { ctx, p } = await page("anki/", stub("ok")); await p.waitForSelector(".backupbox");
  const downloads = []; p.on("download", d => downloads.push(d));
  await p.click("#backupall");
  await p.waitForFunction(() => window.__shared.length === 1);
  const shared = await p.evaluate(async () => { const f = window.__shared[0].files[0]; return { name: f.name, type: f.type, body: JSON.parse(await f.text()) }; });
  assert.match(shared.name, /^ccna-backup-.*\.json$/); assert.equal(shared.type, "application/json"); assert.equal(shared.body.app, "ccna_all_v1");
  await p.waitForTimeout(300); assert.equal(downloads.length, 0, "no download when the share sheet saved it");
  assert.match(await p.textContent(".backupbox"), /Last backup: today/);
  await ctx.close();
  ({ ctx, p } = await page("anki/", stub("cancel"))); await p.waitForSelector(".backupbox");
  p.on("download", d => downloads.push(d));
  await p.click("#backupall"); await p.waitForFunction(() => window.__shared.length === 1); await p.waitForTimeout(300);
  assert.equal(downloads.length, 0); assert.match(await p.textContent(".backupbox"), /No backup yet/, "a cancelled share is not a backup");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("restoring shows what it replaces first: an older file is flagged, Cancel changes nothing, Restore replaces it", async () => {
  const { ctx, p } = await page("anki/", noShare); await p.waitForSelector("#stage .card");
  await p.click("#show"); await p.click('[data-r="3"]');   // one card studied now
  const mine = await p.evaluate(() => localStorage.getItem("ccna_anki_v1"));
  const old = { app: "ccna_anki_v1", at: "2026-12-10T12:00:00.000Z", data: JSON.stringify({ cards: { a: { r: 3 }, b: { r: 3 } } }), tracker: null };
  const file = { name: "old.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(old)) };   // a file from the old Export button
  await p.setInputFiles("#restoreall", file); await p.waitForSelector(".bk-ask");
  const t = await p.textContent(".bk-ask");
  assert.match(t, /Saved Dec 10, 2026\./); assert.match(t, /Anki cards studied21/, "2 in the file, 1 here"); assert.match(t, /Your progress here is newer/);
  await p.click("#bk-no");
  assert.equal(await p.locator(".bk-ask").count(), 0); assert.equal(await p.evaluate(() => localStorage.getItem("ccna_anki_v1")), mine, "Cancel keeps your progress");
  await restore(p, file);
  assert.equal(await p.evaluate(() => localStorage.getItem("ccna_anki_v1")), old.data, "Restore replaces it");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("the Backup button at the top of Anki: a dot until you back up, and it goes to the panel", async () => {
  const { ctx, p } = await page("anki/", noShare); await p.waitForSelector("#stage .card");
  assert.equal(await p.locator("#m-backup .bk-dot").count(), 1); assert.equal(await p.locator("#export, #import").count(), 0, "one pair of buttons, not two");
  await p.click("#m-backup"); await p.waitForTimeout(200);
  const seen = await p.$eval("#backupall", e => { const r = e.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight && document.activeElement === e; }); assert.ok(seen, "on the screen, ready to tap");
  await Promise.all([p.waitForEvent("download"), p.click("#backupall")]); await p.waitForFunction(() => !document.querySelector("#m-backup .bk-dot"));
  await p.evaluate(() => localStorage.setItem("ccnanotes.backup_at", String(Date.now() - 8 * 864e5))); await p.reload(); await p.waitForSelector("#stage .card");
  assert.equal(await p.locator("#m-backup .bk-dot").count(), 1, "due again after a week"); assert.match(await p.textContent(".backupage"), /8 days ago/);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("the restore preview fits a phone: nothing cut off, touching or overlapping, in Anki, the CLI lab and the home page", async () => {
  for (const width of [390, 428]) { const ctx = await env.phone({ viewport: { width, height: 926 } }); await ready(ctx); const p = await ctx.newPage();
    for (const at of ["anki/", "cli-lab/", ""]) { await p.goto(env.url + at); await p.waitForSelector(".backupbox"); await p.evaluate(() => putRaw("ccna_anki_v1", "{}"));
      await p.setInputFiles("#restoreall", { name: "a.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "ccna_all_v1", at: "2026-12-28T12:00:00Z", data: SEED })) }); await p.waitForSelector(".bk-ask");
      const r = await p.evaluate(() => __edges(document.querySelector(".backupbox"))); assert.ok(r.n > 12, `${r.n} texts`); assert.deepEqual(r.out, [], `${at || "home"} at ${width}`);
      assert.ok(await p.$$eval(".backupbox .bk-b .btn", bs => bs.every(b => b.getBoundingClientRect().height >= 44)), "big enough to tap"); }
    await ctx.close(); }
});

test("CLI lab: its own Export and Import bring progress back after a reset", async () => {
  const { ctx, p } = await page("cli-lab/", noShare); await p.waitForSelector("#stage .card");
  await p.evaluate(() => { practice(ITEMS.find(i => i.kind === "type")); }); await p.evaluate(() => submitLine(sampleOf(alts(cur.ans)[0]))); await p.evaluate(() => rate(3));
  const id = Object.keys(JSON.parse(await p.evaluate(() => localStorage.getItem("ccna_cli_v1"))).items)[0];
  assert.ok(id);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#export")]);
  const file = await dl.path(), j = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(j.app, "ccna_cli_v1"); assert.ok(JSON.parse(j.data).items[id]);
  await p.click("#reset"); await p.click("#reset-yes");
  assert.equal(Object.keys(JSON.parse(await p.evaluate(() => localStorage.getItem("ccna_cli_v1"))).items || {}).length, 0);
  p.on("dialog", d => d.accept());
  await Promise.all([p.waitForNavigation(), p.setInputFiles("#import", file)]);
  await p.waitForSelector("#stage .card");
  assert.ok(JSON.parse(await p.evaluate(() => localStorage.getItem("ccna_cli_v1"))).items[id], "restored");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("the full restore takes a one app file too, and refuses a file that is not a backup or is damaged", async () => {
  const { ctx, p } = await page("", noShare); await p.waitForSelector(".backupbox");
  const f = o => ({ name: "x.json", mimeType: "application/json", buffer: Buffer.from(typeof o === "string" ? o : JSON.stringify(o)) });
  await restore(p, f({ app: "ccna_cli_v1", at: new Date().toISOString(), data: JSON.stringify({ items: { from_file: { due: 1 } } }) }));
  await p.waitForSelector(".backupbox"); const cli = () => p.evaluate(() => localStorage.getItem("ccna_cli_v1"));
  const before = await cli(); assert.ok(JSON.parse(before).items.from_file);
  for (const [o, want] of [[{ hello: 1 }, /not a backup from these apps/], ["not json", /not a backup from these apps/], [null, /not a backup from these apps/], [{ app: "ccna_all_v1", data: {} }, /empty/], [{ app: "ccna_all_v1", data: { ccna_cli_v1: "{\"items\":" } }, /damaged, so nothing was changed/]]) {
    await p.evaluate(() => { document.querySelector(".bk-say").innerHTML = ""; }); await p.setInputFiles("#restoreall", f(o)); await p.waitForSelector(".bk-say .bk-warn");
    assert.match(await p.textContent(".bk-say"), want); assert.equal(await p.locator("#bk-yes").count(), 0); assert.equal(await cli(), before); }
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
