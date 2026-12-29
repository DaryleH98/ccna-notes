// End to end: the exam formats exam on a phone and a laptop, answered through the page as a person would: choose two,
// drag and drop matching from the lists, tapping steps in order, simlets, and labs typed in the terminal.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

const { answerOne } = require("../lib/exam");

for (const where of ["phone", "laptop"]) test(`exam formats on a ${where}: every format answered through the page, scored by marks, all reviewed`, async () => {
  const ctx = where === "phone" ? await env.phone() : await env.browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true }), p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(e.message));
  await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  assert.match(await p.textContent("#exam"), /Exam formats[\s\S]*Not counted toward the readiness gate/);
  await p.click('[data-start="fmt"]');
  const seen = {}; let marks = 0, mine = 0;
  for (let n = 0; n < 15; n++) {
    await p.waitForSelector("#nextq");
    const q = await p.evaluate(() => BY_ID[EX.current.items[EX.current.idx].id]);
    const worth = q.type === "simlet" ? q.subs.length : 1, right = n % 2 === 0;
    if (where === "phone") assert.ok(await env.overflow(p) <= 0, `question ${n + 1} (${q.type}) is wider than the phone`);
    const { type } = await answerOne(p, right);
    seen[type] = (seen[type] || 0) + 1; marks += worth; if (right) mine += worth;
  }
  await p.waitForSelector(".score-hero");
  assert.match(await p.textContent(".score-hero"), new RegExp(`\\(${mine} of ${marks}\\)`), "scored by marks: each simlet question counts once");
  assert.ok(Object.keys(seen).length >= 4, "several formats in one sitting: " + JSON.stringify(seen));
  // every question is reviewed, the right ones too
  assert.equal(await p.locator("details.rev").count(), 15);
  const lab = p.locator("details.rev", { hasText: "Lab:" }).first();
  if (await lab.count()) { await lab.locator(":scope > summary").click(); assert.match(await lab.textContent(), /Checks on your device[\s\S]*What you typed[\s\S]*A model answer/); }
  if (where === "phone") assert.ok(await env.overflow(p) <= 0);
  await p.click("#tohome");
  assert.match(await p.textContent(".gatebox"), /No full mock yet/, "the formats exam does not count toward the gate");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a lab keeps what you typed if the app is closed, and a lab left open when the exam ends is graded on it", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  await p.evaluate(() => { const q = FORMAT_BANK.find(x => x.id === "f-l1"); EX.current = { kind: "fmt", items: [{ id: q.id }], answers: {}, idx: 0, used: 0, runningSince: null, started: Date.now(), lab: {} }; saveEx(); render(); });
  for (const l of ["conf t", "vlan 30", "name ENG"]) { await p.fill("#termin", l); await p.press("#termin", "Enter"); }
  await p.reload(); await p.waitForSelector("#termin");
  assert.match(await p.textContent("#termlog"), /your 3 earlier lines were run again/);
  assert.equal((await p.textContent("#termp")).trim(), "SW1(config-vlan)#", "the device and prompt are back where you left them");
  for (const l of ["int f0/10", "sw mode acc", "sw acc vlan 30"]) { await p.fill("#termin", l); await p.press("#termin", "Enter"); }
  p.once("dialog", d => d.accept()); await p.click("#endx");
  await p.waitForSelector(".score-hero");
  assert.match(await p.textContent(".score-hero"), /100% \(1 of 1\)/);
  await ctx.close();
});

test("troubleshooting: 8 tickets with a hidden fault, fixed through the terminal, graded on the symptom; two device tickets switch devices", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(e.message));
  await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  assert.match(await p.textContent("#exam"), /Troubleshooting[\s\S]*8 tickets/);
  await p.click('[data-start="trouble"]');
  for (let n = 0; n < 8; n++) {
    await p.waitForSelector("#termin");
    assert.match(await p.textContent(".qcard .kicker"), /^Troubleshooting ticket/);
    assert.ok(await env.overflow(p) <= 0, `ticket ${n + 1} is wider than the phone`);
    await answerOne(p, n !== 0);   // the first one with the typical mistake, the rest fixed
  }
  await p.waitForSelector(".score-hero");
  assert.match(await p.textContent(".score-hero"), /\(7 of 8\)/);
  assert.equal(await p.locator("details.rev").count(), 8, "every ticket is reviewed, the fixed ones too");
  // a ticket whose fault is a configured line shows it in the review (one whose fault is a missing line has none to show)
  const withFault = await p.evaluate(() => EX.last.items.findIndex(i => (BY_ID[i.id].pre || []).length));
  const rev = p.locator("details.rev").nth(Math.max(0, withFault)); await rev.locator(":scope > summary").click();
  assert.match(await rev.textContent(), withFault >= 0 ? /The fault that was configured[\s\S]*What you typed[\s\S]*A model answer/ : /What you typed[\s\S]*A model answer/);
  // a ticket on two switches: the device buttons switch the prompt, and the fix on SW2 passes
  await p.click("#tohome");
  await p.evaluate(() => { const q = FORMAT_BANK.find(x => x.id === "f-t12"); EX.current = { kind: "trouble", items: [itemFor(q, seededRng(1))], answers: {}, idx: 0, used: 0, runningSince: null, started: Date.now(), lab: {} }; draft = null; term = null; saveEx(); render(); });
  await p.waitForSelector("[data-dev]");
  assert.deepEqual(await p.locator("[data-dev]").allTextContents(), ["SW1", "SW2"]);
  assert.equal((await p.textContent("#termp")).trim(), "SW1#");
  await p.click('[data-dev="SW2"]'); assert.equal((await p.textContent("#termp")).trim(), "SW2#");
  await p.fill("#termin", "show interfaces trunk"); await p.press("#termin", "Enter");
  assert.match(await p.textContent("#termlog"), /SW2#show interfaces trunk[\s\S]*Gi0\/1\s+on\s+802\.1q\s+trunking\s+1\n/, "SW2's native VLAN is still 1: the fault is visible");
  await answerOne(p, true);
  await p.waitForSelector(".score-hero");
  assert.match(await p.textContent(".score-hero"), /100% \(1 of 1\)/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("after an exam, Review with Claude sends every missed question with its options and both answers, and the results download", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  await p.click('[data-start="fmt"]');
  for (let n = 0; n < 15; n++) { await p.waitForSelector("#nextq"); await answerOne(p, n >= 3); }   // the first three wrong
  await p.waitForSelector(".score-hero");
  const missed = await p.evaluate(() => EX.last.items.filter(i => marksFor(BY_ID[i.id], EX.last.answers[i.id]) < marksOf(BY_ID[i.id])).map(i => BY_ID[i.id]));
  assert.equal(missed.length, 3);
  await p.click("#askexam");
  const text = await p.locator("#askmsg textarea").inputValue();
  assert.match(text, /^I'm studying for the CCNA 200-301 v2\.0 exam\. Act as a patient CCNA tutor and review this practice exam with me\./);
  assert.match(text, /Exam formats, .*: \d+% \(\d+ of \d+\)/); assert.match(text, /By domain:\n  [1-5]\.0 /);
  assert.match(text, /The 3 questions I missed:/);
  for (const q of missed) assert.ok(text.includes(q.q.slice(0, 40)), "has the missed question: " + q.id);
  if (missed.some(q => !q.type || q.type === "mc" || q.type === "simlet")) assert.match(text, /My answer: [A-G]/);
  assert.doesNotMatch(text, /<\/?[a-z]+>/, "plain text, no HTML tags");
  assert.match(text, /Go through the missed questions one at a time/);
  await p.click("#askall");
  assert.match(await p.locator("#askmsg textarea").inputValue(), /All 15 questions:/);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#dlexam")]);
  assert.match(dl.suggestedFilename(), /^ccna-fmt-\d{4}-\d\d-\d\d-\d+pct\.txt$/);
  assert.ok(await env.overflow(p) <= 0);
  await ctx.close();
});

test("on a computer the button is Copy for Claude: it copies to the clipboard and opens no share window", async () => {
  // Playwright cannot grant WebKit clipboard access, so this runs in the Chromium engines (Safari has its own suite)
  if (env.engine === "webkit") return;
  const ctx = await env.browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] }), p = await ctx.newPage();
  await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  await p.evaluate(() => { navigator.share = () => { window.__shared = true; return Promise.resolve(); }; });   // a share sheet exists, but a computer must not use it
  await p.click('[data-start="fmt"]');
  for (let n = 0; n < 15; n++) { await p.waitForSelector("#nextq"); await answerOne(p, n > 0); }
  await p.waitForSelector("#askexam");
  assert.equal((await p.textContent("#askexam")).trim(), "Copy for Claude");
  await p.click("#askexam");
  assert.match(await p.textContent("#askmsg"), /Copied to your clipboard\. Paste it into a Claude chat/);
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /^I'm studying for the CCNA 200-301 v2\.0 exam\.[\s\S]*The question I missed:/);
  assert.equal(await p.evaluate(() => !!window.__shared), false, "no share window on a computer");
  await ctx.close();
});

test("Retake what you missed: the misses listed by v2.0 topic, retaken alone, timed, and kept out of the readiness gate", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(e.message));
  await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  assert.equal(await p.locator('[data-start="retake"]').count(), 0, "a retake starts from a result, not from the home page");
  await p.click('[data-start="diag"]');
  const n = await p.evaluate(() => EX.current.items.length);
  for (let k = 0; k < n; k++) { await p.waitForSelector("#nextq"); await answerOne(p, k >= 3); }   // the first three wrong
  await p.waitForSelector(".retakebox");
  const missed = await p.evaluate(() => EX.last.items.filter(i => marksFor(BY_ID[i.id], EX.last.answers[i.id]) < marksOf(BY_ID[i.id])).map(i => BY_ID[i.id]));
  assert.equal(missed.length, 3);
  const box = await p.textContent(".retakebox");
  for (const q of missed) assert.ok(box.includes(q.obj), "the topic " + q.obj + " is listed");
  assert.match(box, /% of the exam/);
  assert.match(await p.textContent("#retake"), /Retake the 3 questions I missed/);
  await p.click("#retake");
  await p.waitForSelector("#nextq");
  assert.match(await p.textContent(".qmeta"), /Question 1 of 3/);
  assert.deepEqual((await p.evaluate(() => EX.current.items.map(i => i.id))).sort(), missed.map(q => q.id).sort(), "the same three questions");
  const mins = await p.evaluate(() => EX.current.minutes); assert.ok(mins >= 5 && mins <= 20, "timed for three questions: " + mins);
  for (let k = 0; k < 3; k++) { await p.waitForSelector("#nextq"); await answerOne(p, true); }
  await p.waitForSelector(".score-hero");
  assert.match(await p.textContent(".score-hero"), /Retake of misses[\s\S]*100%/);
  assert.equal(await p.locator(".retakebox").count(), 0, "nothing left to retake");
  assert.equal(await p.locator("details.rev").count(), 3, "every retaken question is reviewed");
  await p.click("#tohome");
  assert.match(await p.textContent(".hist"), /Retake of misses/);
  assert.match(await p.textContent(".gatebox"), /No full mock yet/, "the readiness gate counts full mocks only");
  assert.ok(await env.overflow(p) <= 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a past result still opens after a question it used leaves the bank (here: q29-2, GLBP, dropped as off v2.0)", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(e.message));
  await p.goto(env.url + "exam.html"); await p.waitForSelector("[data-start]");
  assert.equal(await p.evaluate(() => !!BY_ID["q29-2"]), false, "GLBP's load balancing question is not a v2.0 question");
  await p.click('[data-start="diag"]');
  const n = await p.evaluate(() => EX.current.items.length);
  for (let k = 0; k < n; k++) { await p.waitForSelector("#nextq"); await answerOne(p, k > 0); }
  await p.waitForSelector(".score-hero");
  // the record now names a question that is gone, in a full review (a retake lists every question)
  await p.evaluate(() => { EX.last.items.push({ id: "q29-2", order: [0, 1, 2, 3] }); EX.last.rec.kind = "retake"; view = "result"; render(); });
  await p.waitForSelector(".score-hero", { timeout: 10000 });   // without the guard the page throws and never draws
  assert.equal(await p.locator("details.rev").count(), n, "every question still in the bank is reviewed; the missing one is skipped");
  assert.deepEqual(errors, []);
  await ctx.close();
});
