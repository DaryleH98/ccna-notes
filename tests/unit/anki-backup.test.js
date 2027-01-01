// Restoring a backup and the Back button (anki/core.js, shared by every app): the paths that keep a learner's progress.
// A full backup restores every app key and nothing else; an older one-app file brings the course day with it; a backup
// older than what is on this device asks first and changes nothing if the answer is no; a wrong file changes nothing.
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("../lib/load");

// one app context, with the dialogs recorded and answered as asked
function app(confirmAnswer = true) {
  const L = load("anki", ["core.js"]), seen = { alerts: [], confirms: [] };
  L.alert = m => seen.alerts.push(String(m));
  L.confirm = m => { seen.confirms.push(String(m)); return confirmAnswer; };
  return { L, seen, ls: L.localStorage, run: c => L.run(c) };
}
const file = obj => ({ text: async () => (typeof obj === "string" ? obj : JSON.stringify(obj)) });
// restore a file through importProgress; resolves "done" when it finishes, "not done" when it stops (an error or a No)
const doRestore = (a, key, obj) => new Promise(res => {
  a.L.__f = file(obj); a.L.__done = res;
  a.run(`importProgress(${JSON.stringify(key)}, __f, () => __done("done"))`);
  setTimeout(() => res("not done"), 200);
});

test("a full backup restores every app key and notes page key, and nothing else", async () => {
  const a = app(), FMT = a.run("BACKUP_FMT"), TRACK = a.run("TRACK_KEY");
  const data = { ccna_anki_v1: '{"cards":{"k1_x":{"due":1}}}', ccna_misses_v1: '{"t":{}}', [TRACK]: '{"done":32,"daySet":true}', "ccnanotes.lab.22": '{"1":true}',
    "ccnanotes.backup_at": "123", "someone.elses.key": "keep out", ccna_cli_v1: 42 };
  assert.equal(await doRestore(a, FMT, { app: FMT, at: new Date(0).toISOString(), data }), "done");
  assert.equal(a.ls.getItem("ccna_anki_v1"), data.ccna_anki_v1);
  assert.equal(a.ls.getItem("ccna_misses_v1"), data.ccna_misses_v1, "the misses drill comes back too");
  assert.equal(a.ls.getItem(TRACK), data[TRACK], "the course day comes back");
  assert.equal(a.ls.getItem("ccnanotes.lab.22"), data["ccnanotes.lab.22"], "a notes page's lab checklist comes back");
  assert.equal(a.ls.getItem("someone.elses.key"), null, "a key that is not the app's is not written");
  assert.equal(a.ls.getItem("ccnanotes.backup_at"), null, "the backup's own timestamp is not restored as progress");
  assert.equal(a.ls.getItem("ccna_cli_v1"), null, "a value that is not text is skipped");
  assert.ok(+a.ls.getItem("ccna_anki_v1:at") > 0, "each restored key gets a fresh save time, so an older backup cannot win over it later");
  assert.deepEqual(a.seen.alerts, []);
});

test("an older one-app file restores that app and its course day; a file from the other app is refused", async () => {
  const a = app(), TRACK = a.run("TRACK_KEY");
  assert.equal(await doRestore(a, "ccna_anki_v1", { app: "ccna_anki_v1", at: new Date(0).toISOString(), data: '{"cards":{}}', tracker: '{"done":12}' }), "done");
  assert.equal(a.ls.getItem("ccna_anki_v1"), '{"cards":{}}'); assert.equal(a.ls.getItem(TRACK), '{"done":12}');
  const b = app();
  await doRestore(b, "ccna_anki_v1", { app: "ccna_cli_v1", at: new Date(0).toISOString(), data: "{}" });
  assert.match(b.seen.alerts.join(), /from the other app/); assert.equal(b.ls.getItem("ccna_cli_v1"), null, "nothing written");
  const c = app();
  await doRestore(c, "ccna_anki_v1", { app: "photos", data: "{}" });
  assert.match(c.seen.alerts.join(), /not a backup from these apps/);
  const d = app();
  await doRestore(d, "ccna_anki_v1", "this is not JSON");
  assert.match(d.seen.alerts.join(), /Couldn't import/);
});

test("a backup older than the progress on this device asks first, and keeps the progress when the answer is no", async () => {
  const a = app(false), FMT = a.run("BACKUP_FMT");
  a.ls.setItem("ccna_anki_v1", '{"mine":"newer"}'); a.ls.setItem("ccna_anki_v1:at", String(Date.now()));
  assert.notEqual(await doRestore(a, FMT, { app: FMT, at: new Date(Date.now() - 864e5 * 3).toISOString(), data: { ccna_anki_v1: '{"old":true}' } }), "done");
  assert.equal(a.seen.confirms.length, 1); assert.match(a.seen.confirms[0], /your progress here is newer/);
  assert.equal(a.ls.getItem("ccna_anki_v1"), '{"mine":"newer"}', "No keeps what is here");
  const b = app(true);
  b.ls.setItem("ccna_anki_v1", '{"mine":"newer"}'); b.ls.setItem("ccna_anki_v1:at", String(Date.now()));
  assert.equal(await doRestore(b, FMT, { app: FMT, at: new Date(Date.now() - 864e5 * 3).toISOString(), data: { ccna_anki_v1: '{"old":true}' } }), "done");
  assert.equal(b.ls.getItem("ccna_anki_v1"), '{"old":true}', "Yes replaces it");
});

test("Back goes back in history when you came from this site, and to the notes home page otherwise", () => {
  const a = app(), goBack = a.run("goBack");
  const here = "https://daryleh98.github.io/ccna-notes/anki/";
  let backs = 0; const hist = n => ({ length: n, back: () => { backs++; } });
  const loc = { href: here };
  assert.equal(goBack({ referrer: "https://daryleh98.github.io/ccna-notes/day-09-switch-interfaces.html" }, loc, hist(3)), "history");
  assert.equal(backs, 1); assert.equal(loc.href, here, "history.back, the page is not replaced");
  assert.equal(goBack({ referrer: "https://daryleh98.github.io/ccna-notes/day-09-switch-interfaces.html" }, loc, hist(1)), "../", "a new tab has no history");
  assert.equal(loc.href, "../");
  const loc2 = { href: here };
  assert.equal(goBack({ referrer: "https://google.com/" }, loc2, hist(5)), "../", "from another site, the home page, not back to that site");
  assert.equal(backs, 1);
});

test("a saved file's date has two digits for the month and the day, so files sort by date", () => {
  const L = require("../lib/load").load("anki", ["core.js"]);   // found on January 1: 2027-1-1
  assert.equal(L.run("fileDate(new Date(2027, 0, 5))"), "2027-01-05"); assert.equal(L.run("fileDate(new Date(2027, 10, 25))"), "2027-11-25");
});
