// End to end: backing up and restoring progress. The full backup covers every app and the notes pages; one app files
// still work; on a phone the file goes through the share sheet; restoring over newer progress asks first.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs");
const { setup } = require("../lib/browser");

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

test("Back up everything: one file with every app and the notes pages, restored after a wipe", async () => {
  const { ctx, p } = await page("", noShare); await p.waitForSelector(".backupbox");
  await seed(p); await p.reload(); await p.waitForSelector(".backupbox");
  assert.match(await p.textContent(".backupbox"), /No full backup yet/);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#backupall")]);
  assert.match(dl.suggestedFilename(), /^ccna-backup-\d{4}-\d+-\d+\.json$/);
  const file = await dl.path(), j = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(j.app, "ccna_all_v1");
  for (const [k, v] of Object.entries(SEED)) assert.equal(j.data[k], v, `${k} is in the backup`);
  assert.match(await p.textContent(".backupbox"), /Last full backup: today/);
  // lose everything, including the device's own backup copies, then restore from the file
  await wipe(p); await p.reload(); await p.waitForSelector(".backupbox");
  assert.equal((await dump(p)).ccna_exam_v1, undefined, "really gone");
  const dialogs = []; p.on("dialog", d => { dialogs.push(d.message()); d.accept(); });
  await Promise.all([p.waitForNavigation(), p.setInputFiles("#restoreall", file)]);
  await p.waitForSelector(".backupbox");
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
  assert.match(await p.textContent(".backupbox"), /Last full backup: today/);
  await ctx.close();
  ({ ctx, p } = await page("anki/", stub("cancel"))); await p.waitForSelector(".backupbox");
  p.on("download", d => downloads.push(d));
  await p.click("#backupall"); await p.waitForFunction(() => window.__shared.length === 1); await p.waitForTimeout(300);
  assert.equal(downloads.length, 0); assert.match(await p.textContent(".backupbox"), /No full backup yet/, "a cancelled share is not a backup");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("restoring an older file over newer progress asks first, and No keeps your progress", async () => {
  const { ctx, p } = await page("anki/", noShare); await p.waitForSelector("#stage .card");
  await p.click("#show"); await p.click('[data-r="3"]');   // progress saved now
  const mine = await p.evaluate(() => localStorage.getItem("ccna_anki_v1"));
  const old = { app: "ccna_anki_v1", at: "2026-12-10T12:00:00.000Z", data: JSON.stringify({ cards: {} }), tracker: null };
  const buffer = Buffer.from(JSON.stringify(old)), msgs = [];
  let answer = false; p.on("dialog", d => { msgs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  await p.setInputFiles("#import", { name: "old.json", mimeType: "application/json", buffer });
  await p.waitForTimeout(400);
  assert.match(msgs[0], /^This backup is from Dec 10, 2026; your progress here is newer \(.+\)\. Replace it\?$/);
  assert.equal(await p.evaluate(() => localStorage.getItem("ccna_anki_v1")), mine, "No keeps your progress");
  answer = true;
  await Promise.all([p.waitForNavigation(), p.setInputFiles("#import", { name: "old2.json", mimeType: "application/json", buffer })]);
  assert.equal(await p.evaluate(() => localStorage.getItem("ccna_anki_v1")), old.data, "Yes replaces it");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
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

test("the full restore takes a one app file too, and refuses a file that is not a backup", async () => {
  const { ctx, p } = await page("", noShare); await p.waitForSelector(".backupbox");
  const one = { app: "ccna_cli_v1", at: new Date().toISOString(), data: JSON.stringify({ items: { from_file: { due: 1 } } }) };
  await Promise.all([p.waitForNavigation(), p.setInputFiles("#restoreall", { name: "cli.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(one)) })]);
  await p.waitForSelector(".backupbox");
  assert.ok(JSON.parse(await p.evaluate(() => localStorage.getItem("ccna_cli_v1"))).items.from_file);
  const msgs = []; p.on("dialog", d => { msgs.push(d.message()); d.dismiss(); });
  await p.setInputFiles("#restoreall", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ hello: 1 })) });
  await p.waitForTimeout(300);
  assert.match(msgs.join(), /not a backup from these apps/);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
