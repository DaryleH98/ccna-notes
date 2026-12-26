// End to end: the exam formats exam on a phone and a laptop, answered through the page as a person would: choose two,
// drag and drop matching from the lists, tapping steps in order, simlets, and labs typed in the terminal.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

const { answerOne } = require("../lib/exam");

for (const where of ["phone", "laptop"]) test(`exam formats on a ${where}: every format answered through the page, scored by marks, all reviewed`, async () => {
  const ctx = where === "phone" ? await env.phone() : await env.browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage();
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
  if (await lab.count()) { await lab.locator("summary").click(); assert.match(await lab.textContent(), /Checks on your device[\s\S]*What you typed[\s\S]*A model answer/); }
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
