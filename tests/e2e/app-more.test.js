// End to end: the app pages' remaining paths, each checked by what the learner sees or what is saved
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const openAt = async (where, init) => { const ctx = await env.phone(), p = await ctx.newPage(); if (init) await p.addInitScript(init); await p.goto(env.url + where); return { ctx, p }; };
const cliOpen = async init => { const o = await openAt("cli-lab/", init); await o.p.waitForSelector("#stage .card"); return o; };
const ankiOpen = async init => { const o = await openAt("anki/", init); await o.p.waitForSelector("#stage .card"); return o; };
const cliSaved = p => p.evaluate(() => JSON.parse(localStorage.getItem("ccna_cli_v1") || "{}"));
const drill = (p, find) => p.evaluate(f => { ST.rounds = 0; const it = ITEMS.find(new Function("i", "return " + f)); practice(it); return it.id; }, find);
const type = async (p, text) => { await p.fill("#cmd", text); await p.press("#cmd", "Enter"); };

test("CLI lab: Undo puts a rated drill back with the schedule it had", async () => {
  const { ctx, p } = await cliOpen();
  const id = await drill(p, 'i.kind === "type" && i.ans === "configure terminal"');
  const old = { r: 3, t: Date.now() - 864e5, due: Date.now() - 1, ivl: 3, ease: 2.5, reps: 2 };
  await p.evaluate(([id, old]) => { ST.items[id] = old; save(); }, [id, old]);
  await type(p, "conf t"); await p.click('[data-r="4"]');
  assert.notDeepEqual((await cliSaved(p)).items[id], old);
  await drill(p, 'i.kind === "type" && i.ans === "configure terminal"');
  await p.click("#undo");
  assert.deepEqual((await cliSaved(p)).items[id], old, "the old schedule is back");
  assert.equal((await cliSaved(p)).undo, undefined, "and there is nothing left to undo");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("CLI lab Today: the drills rated Again or Hard today, Again first; an Easy one is not listed", async () => {
  const { ctx, p } = await cliOpen();
  await p.evaluate(() => { const [a, b, c] = ITEMS; ST.items[a.id] = { r: 2, t: Date.now(), due: Date.now() + 9e7 }; ST.items[b.id] = { r: 1, t: Date.now(), due: Date.now() + 6e4 }; ST.items[c.id] = { r: 4, t: Date.now(), due: Date.now() + 9e8 }; save(); });
  await p.click("#m-today");
  assert.match(await p.textContent("#stage"), /Again[\s\S]*Hard/);
  assert.equal(await p.locator("#stage details").count(), 2);
  await ctx.close();
});

test("CLI lab Done for now: Cram, Today and Review ahead each lead somewhere", async () => {
  const { ctx, p } = await cliOpen();
  const done = async () => { await p.evaluate(() => { setMode("study"); ST.newPerDay = 1; Object.keys(ST.sel).forEach(d => ST.sel[d] = +d === 16 ? 1 : 0); save(); build(); });
    for (let i = 0; i < 200 && !(await p.locator("#ahead").count()); i++) await p.evaluate(() => { if (cur) { run.done = true; run.flipped = true; rate(4); } }); };
  await done();
  assert.match(await p.textContent("#stage"), /Done for now/);
  await p.click("#ahead");
  assert.ok(await p.evaluate(() => !!cur), "Review ahead brings up a drill that is not due yet");
  await done(); await p.click("#again");
  assert.equal(await p.getAttribute("#m-cram", "aria-pressed"), "true", "Cram");
  await done(); await p.click("#totoday");
  assert.equal(await p.getAttribute("#m-today", "aria-pressed"), "true", "Today");
  await ctx.close();
});

test("CLI lab Cram: Cram again starts over, Study due goes back, and Typing only switches from the counts", async () => {
  const { ctx, p } = await cliOpen();
  await p.evaluate(() => { Object.keys(ST.sel).forEach(d => ST.sel[d] = +d === 4 ? 1 : 0); save(); });
  await p.click("#m-cram");
  const before = await p.evaluate(() => ST.typeOnly ? 1 : 0);
  await p.click("#typeonly-quick");
  assert.equal(await p.evaluate(() => ST.typeOnly ? 1 : 0), 1 - before, "the quick switch flips Typing only");
  for (let i = 0; i < 80 && !(await p.locator("#tostudy").count()); i++) await p.evaluate(() => { if (cur) { run.done = true; run.flipped = true; rate(3); } });
  assert.match(await p.textContent("#stage"), /Cram done/);
  await p.click("#again");
  assert.ok(await p.evaluate(() => !!cur), "Cram again: the first drill is back");
  for (let i = 0; i < 80 && !(await p.locator("#tostudy").count()); i++) await p.evaluate(() => { if (cur) { run.done = true; run.flipped = true; rate(3); } });
  await p.click("#tostudy");
  assert.equal(await p.getAttribute("#m-study", "aria-pressed"), "true");
  await ctx.close();
});

test("speed trainer: Skip counts a miss, time up ends the round, then Go again or Choose a level", async () => {
  const { ctx, p } = await cliOpen();
  await p.click("#m-tools"); await p.click('[data-tool="trainer"]');
  await p.locator("[data-level]").first().click();
  await p.click("#tr-skip");
  assert.equal(await p.evaluate(() => round.log.length), 1);
  assert.equal(await p.evaluate(() => round.log[0].ok), false, "a skip is not right");
  await p.evaluate(() => { round.ends = Date.now() - 1; });
  await p.waitForSelector("#tr-again");
  assert.match(await p.textContent("#toolbody"), /0 right in/);
  assert.match(await p.textContent("#toolbody"), /\(skipped\)/, "the skipped question is listed to review");
  await p.click("#tr-again");
  assert.ok(await p.isVisible("#tr-in"), "a new round");
  await p.evaluate(() => { round.ends = Date.now() - 1; });
  await p.waitForSelector("#tr-levels"); await p.click("#tr-levels");
  assert.ok(await p.locator("[data-level]").count() > 1, "back to the levels");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("Anki: the chart switch on a subnetting card, and Done for now's buttons", async () => {
  const { ctx, p } = await ankiOpen();
  await p.evaluate(() => { const c = CARDS.find(c => c.sub); queue.unshift(cur); cur = c; flipped = false; render(); });
  await p.click("#show");
  await p.click("#chart");
  assert.equal(await p.getAttribute("#chart", "aria-pressed"), "true");
  await p.click("#chart");
  assert.equal(await p.getAttribute("#chart", "aria-pressed"), "false");
  await p.evaluate(() => { ST.newPerDay = 1; Object.keys(ST.sel).forEach(d => ST.sel[d] = +d === 4 ? 1 : 0); save(); build(); });
  for (let i = 0; i < 10 && !(await p.locator("#totoday").count()); i++) await p.evaluate(() => { if (cur) { flipped = true; rate(4); } });
  await p.click("#totoday");
  assert.equal(await p.getAttribute("#m-today", "aria-pressed"), "true");
  await ctx.close();
});

test("restoring a full backup puts every app's data back", async () => {
  const { ctx, p } = await ankiOpen();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb-")), f = path.join(dir, "all.json");
  fs.writeFileSync(f, JSON.stringify({ app: "ccna_all_v1", at: new Date().toISOString(), data: { ccna_cli_v1: JSON.stringify({ items: { restored: { r: 3 } } }), jitl_tracker_v1: JSON.stringify({ done: 12, daySet: true }), "not.ours": "x" } }));
  await p.setInputFiles("#restoreall", f); await p.waitForSelector("#bk-yes"); await Promise.all([p.waitForNavigation(), p.click("#bk-yes")]);
  assert.ok(JSON.parse(await p.evaluate(() => localStorage.getItem("ccna_cli_v1"))).items.restored, "the CLI lab's progress, restored from the Anki page");
  assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem("jitl_tracker_v1"))).done, 12);
  assert.equal(await p.evaluate(() => localStorage.getItem("not.ours")), null, "a key that is not ours is not written");
  fs.rmSync(dir, { recursive: true, force: true });
  await ctx.close();
});

test("on a phone with a share sheet, Ask Claude offers it and says so", async () => {
  const { ctx, p } = await ankiOpen(() => { window.__shared = []; navigator.share = o => { window.__shared.push(o.text); return Promise.resolve(); }; });
  assert.match(await p.textContent("#askclaude").catch(async () => { await p.click("#show"); return p.textContent("#askclaude"); }), /Ask Claude about this card/);
  await p.click("#show").catch(() => {});
  await p.click("#askclaude");
  assert.match(await p.textContent("#askmsg"), /pick Claude in the share sheet/);
  assert.match(await p.evaluate(() => window.__shared[0]), /^I'm studying for the CCNA/);
  await ctx.close();
});

test("Back returns to the page you came from, or the notes home when you arrived from outside", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url); await p.goto(env.url + "anki/"); await p.waitForSelector("#nav-back");
  await p.click("#nav-back"); await p.waitForURL(env.url);
  await p.goto(env.url + "cli-lab/", { referer: "https://example.org/" }); await p.waitForSelector("#nav-back");
  await p.click("#nav-back"); await p.waitForURL(/\/ccna-notes\/$/);
  await ctx.close();
});

test("a global command typed in a submode: accepted as IOS does, leaving the submode; but a skipped setting is not skipped", async () => {
  const { ctx, p } = await cliOpen();
  // Day 4 lab: ... login, exit, service password-encryption
  await p.evaluate(() => { ST.rounds = 0; const it = ITEMS.find(i => i.id === "l4_55ha9d"); practice(it); });
  const s = await p.evaluate(() => steps(cur).map(x => [x[0], alts(x[1])[0]]));
  const k = s.findIndex(x => x[1] === "exit" && /config-line/.test(x[0]));
  for (let i = 0; i < k; i++) await type(p, s[i][1].replace(/\b[A-Z]{2,}\b/g, m => ({ NAME: "BRANCH1", PASS: "Cisco123" })[m] || m));
  assert.equal(await p.evaluate(() => alts(steps(cur)[run.step][1])[0]), "exit", "at the line prompt, where exit is next");
  await type(p, "service password-encryption");
  const term = await p.textContent("#term");
  assert.match(term, /\(config-line\)#service password-encryption/, "typed at the line prompt, as on the router");
  assert.match(term, /IOS ran it in global configuration and left config-line, as if you had typed exit\./);
  assert.equal(await p.evaluate(() => run.wrong), null, "not marked wrong");
  assert.equal(await p.evaluate(() => run.miss), 0);
  await ctx.close();
  // a line that would skip a setting (not just exit) stays wrong, with IOS's reason
  const o = await cliOpen(), q = o.p;
  await q.evaluate(() => { ST.rounds = 0; const it = ITEMS.find(i => i.id === "l4_55ha9d"); practice(it); });
  const t = await q.evaluate(() => steps(cur).map(x => [x[0], alts(x[1])[0]]));
  const login = t.findIndex(x => x[1] === "login");
  for (let i = 0; i < login; i++) await type(q, t[i][1].replace(/\b[A-Z]{2,}\b/g, m => ({ NAME: "BRANCH1", PASS: "Cisco123" })[m] || m));
  await type(q, "service password-encryption");
  assert.ok(await q.evaluate(() => !!run.wrong), "login would be skipped: still the step to do");
  assert.match(await q.textContent("#term"), /A router would take service here: a global command typed in line configuration/);
  await o.ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});
