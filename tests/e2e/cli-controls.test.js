// End to end: the CLI lab's settings and tools, each checked by what the learner sees or what is saved
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async () => { const ctx = await env.phone(), p = await ctx.newPage(); await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem("ccna_cli_v1") || "{}"));
// settings sit in a closed panel on a phone: set the control as a tap would, then fire its change event
const setInput = (p, sel, v) => p.evaluate(([s, v]) => { const e = document.querySelector(s); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [sel, v]);
const drills = p => p.evaluate(() => +document.getElementById("sel-label").textContent.match(/(\d+) drills/)[1]);

test("the drill picker: exam topics, kinds and the settings change the pool and are saved", async () => {
  const { ctx, p } = await open();
  const v2 = await drills(p);
  await setInput(p, "#topic", "all");
  assert.ok(await drills(p) >= v2, "everything includes the topics outside v2.0");
  assert.equal((await saved(p)).topic, "all");
  const kind = await p.getAttribute("#kinds [data-k]", "data-k"), before = await drills(p);
  await p.evaluate(k => document.querySelector(`#kinds [data-k="${k}"]`).click(), kind);
  assert.ok(await drills(p) < before, "unticking a kind removes its drills");
  assert.equal((await saved(p)).kinds[kind], 0);
  await setInput(p, "#showsteps", true); assert.equal((await saved(p)).showSteps, true);
  await setInput(p, "#rounds", false); assert.equal((await saved(p)).rounds, 0);
  await setInput(p, "#typeonly", true); assert.equal((await saved(p)).typeOnly, 1);
  await setInput(p, "#newper", "40"); assert.equal((await saved(p)).newPerDay, 40);
  await setInput(p, "#newper", "0"); assert.equal((await saved(p)).newPerDay, 0, "0 is a reviews only day, kept as typed");
  await setInput(p, "#newper", "-3"); assert.equal((await saved(p)).newPerDay, 0, "below 0 means 0");
  await setInput(p, "#newper", "900"); assert.equal((await saved(p)).newPerDay, 500, "the box's own maximum");
  await setInput(p, "#newper", ""); assert.equal((await saved(p)).newPerDay, 25, "an empty box goes back to the default");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("reset asks first, then clears every schedule", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { ST.items = { x: { r: 3, t: Date.now() } }; save(); });
  await p.evaluate(() => document.getElementById("reset").click());
  assert.equal(await p.isHidden("#confirm"), false, "Sure? is shown before anything is lost");
  assert.equal(Object.keys((await saved(p)).items).length, 1, "nothing is cleared yet");
  await p.evaluate(() => document.getElementById("reset-yes").click());
  assert.equal(Object.keys((await saved(p)).items).length, 0);
  assert.equal(await p.isHidden("#confirm"), true);
  await ctx.close();
});

test("export saves the CLI lab's progress as a file", async () => {
  const { ctx, p } = await open();
  const [dl] = await Promise.all([p.waitForEvent("download"), p.evaluate(() => document.getElementById("export").click())]);
  assert.match(dl.suggestedFilename(), /^ccna-cli-progress-\d{4}-\d{2}-\d{2}\.json$/);
  await ctx.close();
});

test("the glossary searches as you type", async () => {
  const { ctx, p } = await open();
  await p.click("#m-gloss");
  const all = +(await p.textContent("#counts")).match(/\d+/)[0];
  await p.fill("#glq", "broadcast");
  const some = +(await p.textContent("#counts")).match(/\d+/)[0];
  assert.ok(some > 0 && some < all, `searching narrows the terms (${some} of ${all})`);
  assert.equal(await p.evaluate(() => document.activeElement.id), "glq", "the search box keeps the focus while you type");
  await ctx.close();
});

test("the explain tools: an empty paste, a paste they do not recognize, and Clear", async () => {
  const { ctx, p } = await open();
  await p.click("#m-tools");
  await p.click('[data-tool="explain"]');
  await p.click("#tool-go");
  assert.match(await p.textContent("#toolout"), /Paste a config first\./);
  await p.fill("#tooltext", "hostname R1\ninterface GigabitEthernet0/0\n ip address 10.0.0.1 255.255.255.0");
  await p.click("#tool-go");
  assert.match(await p.textContent("#toolout"), /Line by line/);
  await p.click("#tool-clear");
  assert.equal(await p.inputValue("#tooltext"), "");
  assert.equal(await p.textContent("#toolout"), "");
  await p.click('[data-tool="output"]');
  await p.fill("#tooltext", "this is not the output of any show command");
  await p.click("#tool-go");
  assert.ok((await p.textContent("#toolout")).trim().length > 0, "it says it could not tell which output this is");
  assert.doesNotMatch(await p.textContent("#toolout"), /Row by row/);
  // the text you pasted is kept when you switch tools and come back
  await p.click('[data-tool="explain"]'); await p.click('[data-tool="output"]');
  assert.equal(await p.inputValue("#tooltext"), "this is not the output of any show command");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});
