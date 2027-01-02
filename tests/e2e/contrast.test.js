// End to end: text stands out from what is behind it, in light and dark mode, with everything opened up. Once, in light
// mode, every command in the Verify it boxes was dark on dark, and no other check looked at color.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { setup } = require("../lib/browser"), CONTRAST = require("../lib/contrast.js");
const PAGES = fs.readdirSync(path.join(__dirname, "../..")).filter(f => /^(day-.*|index)\.html$/.test(f));

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = p => p.evaluate(() => { document.querySelectorAll("details").forEach(d => { d.open = true; }); document.querySelectorAll(".q .opt").forEach(o => o.click()); });

for (const colorScheme of ["light", "dark"]) {
  test(`every notes page reads clearly in ${colorScheme} mode`, async () => {
    const ctx = await env.phone({ colorScheme }), p = await ctx.newPage(), bad = [];
    for (const f of PAGES) { await p.goto(env.url + f); await open(p); for (const x of await p.evaluate(CONTRAST)) bad.push(`${f}: ${x}`); }
    await ctx.close(); assert.deepEqual(bad, []); assert.deepEqual(env.problems.splice(0), []);
  });
  test(`the Anki app, CLI lab, exam and misses read clearly in ${colorScheme} mode`, async () => {
    const ctx = await env.phone({ colorScheme }), p = await ctx.newPage(), bad = [], look = async w => { await open(p); for (const x of await p.evaluate(CONTRAST)) bad.push(`${w}: ${x}`); };
    await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
    const n = await p.evaluate(() => CARDS.length);
    for (let i = 0; i < n; i += 12) { await p.evaluate(([i, f]) => { cur = CARDS[i]; flipped = f; render(); }, [i, i % 24 < 12]); await look("anki card " + i); }
    for (const d of await p.evaluate(() => [...new Set(CARDS.filter(c => c.diag).map(c => c.diag))])) { await p.evaluate(d => { cur = CARDS.find(c => c.diag === d); flipped = true; render(); }, d); await look("anki table " + d); }
    for (const m of ["today", "sheet", "cram"]) { await p.evaluate(m => setMode(m), m); await look("anki " + m); }
    await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#undo");
    for (const k of ["type", "output", "build", "lab", "recall", "fault"]) for (const done of [false, true]) { await p.evaluate(([k, done]) => { queue.unshift(ITEMS.find(i => i.kind === k)); next(); if (done) { run.done = true; run.pick = 0; render(); } }, [k, done]); await look("cli " + k); }
    for (const way of ["device", "wrong", "field", "done"]) { await p.evaluate(way => { const it = WHICH[0]; queue.unshift(it); next(); if (way === "device") return; pickDevice("PC1"); submitLine("show vlan brief"); if (way === "wrong") return; submitLine(it.a); if (way === "done") pickField(1); }, way); await look("cli which " + way); }
    await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]"); await look("exam home");
    for (const k of ["diag", "trouble", "fmt"]) { await p.evaluate(k => { EX.current = null; saveEx(); view = "home"; start(k); }, k); await look("exam " + k); }
    await p.evaluate(() => finish()); await look("exam result");
    for (const ok of [true, false]) { await p.evaluate(ok => { PR.cur = null; const q = EXAM_BANK.find(q => q.wo && q.steps); beginPractice([itemFor(q, Math.random)], "Subnetting"); pick = ok ? q.a.slice() : [[0, 1, 2, 3].find(i => !q.a.includes(i))]; render(); document.getElementById("nextq").click(); }, ok); await look("practice " + (ok ? "right" : "wrong")); }
    await p.click("#nextq"); await look("practice result"); await p.click("#pracmiss"); await p.click("#endx"); await p.waitForSelector("#praccont"); await look("practice home");
    await p.goto(env.url + "misses.html"); await p.evaluate(() => [...document.querySelectorAll("button")].find(b => /Start/.test(b.textContent)).click()); await look("misses question");
    await ctx.close(); assert.deepEqual(bad, []); assert.deepEqual(env.problems.splice(0), []);
  });
}
