// Every card and every drill, rendered in the real apps on an iPhone sized screen, front and back.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

test("every card and drill has its own id in the running apps (a shared id means a shared schedule)", async () => {
  const ctx = await env.phone(), p = await ctx.newPage(), dups = [];
  for (const [app, list] of [["anki/", "CARDS"], ["cli-lab/", "ITEMS"]]) {
    await p.goto(env.url + app); await p.waitForSelector("#stage .card");
    dups.push(...await p.evaluate(l => { const seen = new Set(), d = []; for (const x of eval(l)) { if (seen.has(x.id)) d.push(`${x.id}: day ${x.day} ${String(x.task || x.q || x.f).slice(0, 50)}`); seen.add(x.id); } return d; }, list));
  }
  assert.deepEqual(dups, []);
  await ctx.close();
});

test("Anki: all cards render front and back without errors or anything wider than the screen", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  const bad = await p.evaluate(() => {
    const out = [], W = innerWidth;
    for (const c of CARDS) {
      try {
        cur = c; flipped = false; chart = false; render();
        flipped = true; render();
        const card = document.getElementById("card");
        if (!card || !card.querySelector(".a")) out.push(`${c.id}: no answer shown`);
        for (const el of card.querySelectorAll("*")) {
          if (el.closest("pre,.out,.diag,table,.tablewrap")) continue;   // these scroll inside themselves
          const r = el.getBoundingClientRect(); if (r.right > W + 1) { out.push(`${c.id} day ${c.day}: <${el.tagName.toLowerCase()}> runs ${Math.round(r.right - W)}px off screen`); break; }
        }
        if (c.sub) { chart = true; flipped = false; render(); if (!document.querySelector(".subchart")) out.push(`${c.id}: subnet chart missing`); }
      } catch (e) { out.push(`${c.id}: ${e.message}`); }
    }
    return out.slice(0, 25);
  });
  assert.deepEqual(bad, []); assert.deepEqual(env.problems.splice(0), []);
  await ctx.close();
});

test("CLI lab: every drill can be completed with its own answers, and renders cleanly", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card");
  const bad = await p.evaluate(() => {
    const out = [];
    ST.rounds = 0;   // from memory here; the learning rounds are swept in cli-lab.test.js
    for (const it of ITEMS) {
      try {
        queue = [it]; next();
        if (it.kind === "output") { run.pick = it.c; render(); if (!run.done) out.push(`${it.id}: not done after the right pick`); continue; }
        if (it.kind === "recall" && !typedNow(it)) { run.flipped = true; render(); continue; }
        if (it.kind === "which") { pickDevice(it.at[0]); submitLine(alts(it.a)[0]); pickField(0); if (!run.done || run.miss || !document.querySelector(".rate") || !document.querySelector("#stage mark, #stage .hit")) out.push(`${it.id}: its own answers do not finish it cleanly`); continue; }
        if (it.kind === "fault") pickFault(it.c);
        for (const [, ans] of steps(it)) submitLine(sampleOf(alts(ans)[0]));   // blanks (hostname NAME) get an example value
        if (!run.done) out.push(`${it.id} day ${it.day} ${it.kind}: stuck at line ${run.step + 1}`);
        if (run.miss) out.push(`${it.id}: its own answers counted as misses`);
        if (!document.querySelector(".rate")) out.push(`${it.id}: no rating buttons when done`);
      } catch (e) { out.push(`${it.id}: ${e.message}`); }
    }
    return out.slice(0, 25);
  });
  assert.deepEqual(bad, []); assert.deepEqual(env.problems.splice(0), []);
  await ctx.close();
});

test("CLI lab: with Show steps on, each lab lists every line and reveals a command only once it is typed", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card");
  const bad = await p.evaluate(() => {
    const out = []; ST.showSteps = true;
    for (const it of ITEMS.filter(i => i.kind === "lab")) {
      try {
        queue = [it]; next();
        const rows = () => [...document.querySelectorAll("#stage ol.steps li")];
        if (rows().length !== it.s.length) { out.push(`${it.id}: ${rows().length} rows for ${it.s.length} lines`); continue; }
        const first = alts(it.s[0][1])[0];
        if (rows()[0].textContent.includes(first) && !it.s[0][2]?.includes(first)) out.push(`${it.id}: answer shown before it is typed`);
        submitLine(first);
        if (!rows()[0].textContent.includes("✓") || !rows()[0].textContent.includes(first)) out.push(`${it.id}: typed line not ticked off`);
      } catch (e) { out.push(`${it.id}: ${e.message}`); }
    }
    ST.showSteps = false; return out.slice(0, 25);
  });
  assert.deepEqual(bad, []);
  await ctx.close();
});
