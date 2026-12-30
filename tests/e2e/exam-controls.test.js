// End to end: the practice exam's controls and the text it sends to Claude, checked by what is seen, saved or sent
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async init => { const ctx = await env.phone(), p = await ctx.newPage(); if (init) await p.addInitScript(init); await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]"); return { ctx, p }; };

test("the review text for Claude: every question type, unanswered, says so plainly", async () => {
  const { ctx, p } = await open();
  const text = await p.evaluate(() => {
    const pick = t => [...EXAM_BANK, ...FMT, ...SCEN].find(q => (q.type || "mc") === t);
    const order = q => (q.type || "mc") === "mc" ? { order: q.o.map((_, i) => i) } : q.type === "simlet" ? { order: q.subs.map(s => s.o.map((_, i) => i)) } : {};
    return ["mc", "match", "order", "simlet", "lab"].map((t, k) => { const q = pick(t); return q ? questionText(q, { id: q.id, ...order(q) }, null, k + 1) : `no ${t}`; }).join("\n---\n");
  });
  assert.doesNotMatch(text, /^no /m, "the bank has every type");
  assert.match(text, /My answer: not answered\. Correct: [A-G](, [A-G])*\./, "multiple choice");
  assert.match(text, / -> correct: .+; mine: none$/m, "matching");
  assert.match(text, /^My order: not answered$/m, "ordering");
  assert.match(text, /^     My answer: not answered/m, "simlet");
  assert.match(text, /^Checks on my device:\n  FAIL: /m, "a lab with nothing typed fails every check");
  assert.match(text, /^What I typed:\n  \(nothing\)$/m);
  assert.match(text, /^Exhibit:$/m, "the exhibit goes with the question");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("End exam asks first; ending marks the rest wrong and shows the result, kept in at most 60 past results", async () => {
  const { ctx, p } = await open(() => { localStorage.setItem("ccna_exam_v1", JSON.stringify({ history: Array.from({ length: 60 }, (_, k) => ({ kind: "diag", at: Date.now() - (k + 1) * 6e7, right: 1, total: 2, pct: 50, dom: {}, revisit: [], minutes: 3 })), seen: {} }));
    localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 40, daySet: true })); });
  await p.click('[data-start="diag"]');
  await p.waitForSelector("#endx");
  let asked = "";
  p.once("dialog", d => { asked = d.message(); d.dismiss(); });
  await p.click("#endx");
  assert.match(asked, /^End now\? The \d+ questions you have not answered count as wrong\.$/);
  assert.ok(await p.isVisible("#nextq"), "cancelled: the exam goes on");
  p.once("dialog", d => d.accept());
  await p.click("#endx");
  await p.waitForSelector("#exam .hist, #exam h2");
  const hist = await p.evaluate(() => EX.history.length);
  assert.equal(hist, 60, "the oldest result makes room for the new one");
  assert.equal(await p.evaluate(() => EX.history[EX.history.length - 1].right), 0, "nothing answered: nothing right");
  await ctx.close();
});

test("an exam with no questions for your days says so instead of starting", async () => {
  const { ctx, p } = await open(() => localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 0, daySet: true })));
  let said = "";
  p.on("dialog", d => { said = d.message(); d.accept(); });
  // every bank has questions from day 1 today; the guard is for a bank that does not (emptied here, then put back)
  await p.evaluate(() => { const real = EXAM_BANK.splice(0); try { start("diag"); } finally { EXAM_BANK.push(...real); } });
  assert.equal(said, "No questions for these days yet.");
  assert.equal(await p.evaluate(() => !!EX.current), false, "no exam was started");
  await ctx.close();
});

test("simlet questions: choose up to the number asked, tap again to take one back; ordering has Clear; a lab can start again", async () => {
  const { ctx, p } = await open(() => localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 67, daySet: true })));
  // put each kind of question on screen, as the exam would
  // no simlet in the bank asks to choose two yet: a fixture one, built from a real simlet, checks that the page handles it
  await p.evaluate(() => { const base = FMT.find(q => q.type === "simlet"); const q = JSON.parse(JSON.stringify(base)); q.id = "fixture-choose-two"; q.subs[0].a = [0, 1]; BY_ID[q.id] = q; FMT.push(q); });
  const show = t => p.evaluate(t => { const q = t === "simlet" ? BY_ID["fixture-choose-two"] : FMT.find(q => q.type === t);
    const it = buildExam([q], "fmt", 67, {}, seededRng(7), FMT).find(i => i.id === q.id) || { id: q.id, order: q.type === "simlet" ? q.subs.map(s => s.o.map((_, i) => i)) : undefined };
    EX.current = { kind: "fmt", items: [it], answers: {}, idx: 0, used: 0, runningSince: Date.now(), started: Date.now(), lab: {} }; view = "exam"; render(); return q.subs ? q.subs.findIndex(s => s.a.length > 1) : null; }, t);
  const si = await show("simlet");
  const need = await p.evaluate(si => BY_ID[EX.current.items[0].id].subs[si].a.length, si);
  const opts = p.locator(`[data-si="${si}"]`);
  for (let k = 0; k <= need; k++) await opts.nth(k).click();   // one more than asked
  const chosen = () => p.evaluate(si => document.querySelectorAll(`[data-si="${si}"][aria-pressed="true"], [data-si="${si}"].on, [data-si="${si}"].sel`).length, si);
  assert.equal(await chosen(), need, `at most ${need} can be chosen`);
  await opts.nth(0).click();
  assert.equal(await chosen(), need - 1, "tapping a chosen option takes it back");
  await show("order");
  await p.locator("[data-st]").first().click();
  assert.ok(await p.evaluate(() => draft.v.length) > 0);
  await p.click("#ordclear");
  assert.equal(await p.evaluate(() => draft.v.length), 0, "Clear empties the order");
  await show("lab");
  await p.fill("#termin", "enable"); await p.press("#termin", "Enter");
  assert.match(await p.textContent("#termlog"), /enable/);
  p.once("dialog", d => d.dismiss()); await p.click("#labreset");
  assert.match(await p.textContent("#termlog"), /enable/, "cancelled: what was typed stays");
  p.once("dialog", d => d.accept()); await p.click("#labreset");
  assert.doesNotMatch(await p.textContent("#termlog"), /enable/, "started again: the terminal is clear");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

const endNow = async p => { await p.click('[data-start="diag"]'); await p.waitForSelector("#endx"); p.once("dialog", d => d.accept()); await p.click("#endx"); await p.waitForSelector("#tohome"); };
test("after an exam, the practice home links to the last result, which opens it again", async () => {
  const { ctx, p } = await open(() => localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 40, daySet: true })));
  await endNow(p);
  await p.click("#tohome");
  await p.click("#lastres");
  assert.ok(await p.isVisible("#tohome"), "the result is on screen again");
  assert.ok(await p.isVisible("#askexam"));
  await ctx.close();
});

test("on a phone with a share sheet, the results are sent with Review with Claude", async () => {
  const { ctx, p } = await open(() => { localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 40, daySet: true })); window.__shared = []; navigator.share = o => { window.__shared.push(o.text); return Promise.resolve(); }; });
  await endNow(p);
  assert.equal((await p.textContent("#askexam")).trim(), "Review with Claude");
  await p.click("#askexam");
  assert.match(await p.textContent("#askmsg"), /pick Claude in the share sheet/);
  assert.match(await p.evaluate(() => window.__shared[0]), /CCNA/);
  await ctx.close();
});

test("the exam history comes back from the device's backup copy when the browser's storage is wiped (as iOS can)", async () => {
  const { ctx, p } = await open(() => localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 40, daySet: true })));
  await endNow(p);
  const n = await p.evaluate(() => EX.history.length);
  assert.ok(n >= 1);
  await p.waitForTimeout(300);   // the backup copy is written in the background
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await p.reload(); await p.waitForSelector("[data-start]");
  await p.waitForFunction(k => typeof EX !== "undefined" && EX.history.length === k, n, { timeout: 10000 });
  assert.match(await p.textContent("#exam"), /Your results[\s\S]*Diagnostic/);
  await ctx.close();
});
