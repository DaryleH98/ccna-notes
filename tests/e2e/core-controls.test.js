// End to end: the parts every app shares (anki/core.js): the day tracker, Ask Claude's fallbacks, and the backup checks
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async init => { const ctx = await env.phone(), p = await ctx.newPage(); if (init) await p.addInitScript(init); await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const tracker = p => p.evaluate(() => JSON.parse(localStorage.getItem("jitl_tracker_v1") || "{}"));
const setInput = (p, sel, v) => p.evaluate(([s, v]) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [sel, v]);

test("the day tracker: + and - stop at the course's ends, a typed day must be a real day, and the exam date is kept", async () => {
  const { ctx, p } = await open(() => localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 67, daySet: true })));
  await p.evaluate(() => document.getElementById("tk-plus").click());
  assert.equal((await tracker(p)).done, 68, "day 68 is the last");
  const log = (await tracker(p)).log; assert.equal(Object.values(log || {}).reduce((a, b) => a + b, 0), 1, "a day forward is logged for the streak");
  await p.evaluate(() => document.getElementById("tk-plus").click());
  assert.equal((await tracker(p)).done, 68, "no day 69");
  await setInput(p, "#tk-day", "0");
  assert.equal((await tracker(p)).done, 0);
  await p.evaluate(() => document.getElementById("tk-minus").click());
  assert.equal((await tracker(p)).done, 0, "no day -1");
  await setInput(p, "#tk-day", "99");
  assert.equal((await tracker(p)).done, 0, "99 is not a course day: nothing saved");
  assert.equal(await p.inputValue("#tk-day"), "0", "and the box shows the real day again");
  await setInput(p, "#tk-day", "abc");
  assert.equal(await p.inputValue("#tk-day"), "0");
  await setInput(p, "#tk-exam", "2027-03-15");
  assert.equal((await tracker(p)).exam, "2027-03-15");
  await setInput(p, "#tk-exam", "");
  assert.equal((await tracker(p)).exam, "2027-03-15", "clearing the box does not erase the date by accident");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("Ask Claude with no clipboard: the text is shown to copy by hand, already open", async () => {
  const { ctx, p } = await open(() => { Object.defineProperty(navigator, "clipboard", { value: undefined }); document.execCommand = () => false; });
  await p.click("#show");
  await p.click("#askclaude");
  assert.match(await p.textContent("#askmsg"), /Copy the text below into a Claude chat\./);
  assert.equal(await p.evaluate(() => document.querySelector("#askmsg details").open), true, "the text is open, ready to copy");
  assert.match(await p.inputValue("#askmsg textarea"), /^I'm studying for the CCNA 200-301 v2\.0 exam\./);
  await ctx.close();
});

test("the CLI lab's Import: a file from another app or from none is refused; an older backup asks before replacing newer progress", async () => {
  const { ctx, p } = await open(); await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bk-")), file = (n, o) => { const f = path.join(dir, n); fs.writeFileSync(f, JSON.stringify(o)); return f; };
  let said = [];
  p.on("dialog", d => { said.push(d.message()); d.type() === "confirm" ? d.dismiss() : d.accept(); });
  await p.setInputFiles("#import", file("anki.json", { app: "ccna_anki_v1", at: new Date().toISOString(), data: "{}" }));
  await p.waitForTimeout(400);
  assert.match(said.join("\n"), /This backup is from the other app\. Use Restore in the Backup panel, or that app's Import\./);
  await p.setInputFiles("#import", file("x.json", { hello: 1 }));
  await p.waitForTimeout(400);
  assert.match(said.join("\n"), /This is not a backup from these apps\./);
  await p.evaluate(() => { ST.items = { keep: { r: 3, t: Date.now() } }; save(); });
  await p.setInputFiles("#import", file("old.json", { app: "ccna_cli_v1", at: "2020-01-02T00:00:00Z", data: JSON.stringify({ items: {} }) }));
  await p.waitForTimeout(400);
  assert.match(said.join("\n"), /This backup is from Jan 2, 2020; your progress here is newer \(.+\)\. Replace it\?/);
  assert.ok(JSON.parse(await p.evaluate(() => localStorage.getItem("ccna_cli_v1"))).items.keep, "kept: you said no");
  fs.rmSync(dir, { recursive: true, force: true });
  await ctx.close();
});
