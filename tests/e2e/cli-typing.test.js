// End to end: CLI lab command cards typed at a prompt, the Typing only switch, and Cram, on an emulated iPhone.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
async function lab(day = 22) {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/");
  await p.evaluate(d => { localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: d, exam: "2027-02-23", log: {}, daySet: true })); localStorage.setItem("jitl_tracker_v1:at", String(Date.now())); }, day);
  await p.reload(); await p.waitForSelector("#stage .card");
  return { ctx, p };
}
// these tests check typing from memory, so the learning rounds are off here
const show = (p, re) => p.evaluate(src => { ST.rounds = 0; const it = ITEMS.find(i => i.kind === "recall" && new RegExp(src).test(i.q)); practice(it); return it.id; }, re);
const type = async (p, t) => { await p.fill("#cmd", t); await p.press("#cmd", "Enter"); };
// walk a whole Cram pass: how many drills had a prompt, a Show answer button, or answer choices
const walk = p => p.evaluate(() => { const t = { prompt: 0, flash: 0, choice: 0 }; let n = 0;
  while (cur && n < 500) { if (document.querySelector("#cmd")) t.prompt++; else if (document.querySelector("#flip")) t.flash++; else t.choice++; run.done = true; rate(3); n++; } return t; });

test("a command card asks you to type the command at its prompt, and accepts shortcuts", async () => {
  const { ctx, p } = await lab();
  await show(p, "^Enter global config");
  assert.equal(await p.locator("#flip").count(), 0, "no Show answer button");
  assert.equal((await p.textContent(".cmdrow .pr")).trim(), "R1#");
  await type(p, "conf t");
  assert.match(await p.textContent("#term"), /conf t\s+= configure terminal/);
  assert.ok(await p.locator(".rate .good.suggest").count(), "a clean answer suggests Good");
  assert.match(await p.textContent("#stage"), /Command card · Modes\. Answer: configure terminal/);
  await p.click('[data-r="3"]');
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("command cards state the exact values: another address is refused, the stated one is accepted", async () => {
  const { ctx, p } = await lab();
  await show(p, "^Set the IPv4 address 10.0.12.1/24");
  assert.doesNotMatch(await p.textContent("#stage"), /Capital words are yours to fill in/);
  await type(p, "ip address 10.9.9.1 255.255.255.0");
  assert.equal(await p.locator(".rate").count(), 0, "a different address is not the answer");
  await type(p, "ip add 10.0.12.1 255.255.255.0");
  assert.ok(await p.locator(".rate").count());
  assert.ok(await p.locator(".rate .again.suggest").count(), "one miss on a one line drill suggests Again");
  await show(p, "^Name the device BRANCH1");
  await p.click("#peek");
  assert.match(await p.textContent("#term"), /hostname BRANCH1/);
  await ctx.close();
});

test("a sequence card moves through the modes as you type", async () => {
  const { ctx, p } = await lab();
  await show(p, "^Give G0/0 the address 10.0.12.1/24 and turn it on");
  assert.equal((await p.textContent(".cmdrow .pr")).trim(), "R1(config)#");
  await type(p, "int g0/0");
  assert.equal((await p.textContent(".cmdrow .pr")).trim(), "R1(config-if)#");
  await type(p, "ip address 10.0.12.1 255.255.255.0");
  await type(p, "no shut");
  assert.equal(await p.locator("#cmd").count(), 0, "done after the third line");
  assert.ok(await p.locator(".rate .good.suggest").count());
  await ctx.close();
});

test("Cram, Days 1 to 22: most drills are typed now, and Typing only leaves no flashcards", async () => {
  const { ctx, p } = await lab(22);
  await p.click("#m-cram");
  const all = await walk(p);
  assert.ok(all.prompt >= 175, JSON.stringify(all)); assert.ok(all.flash <= 60, JSON.stringify(all));
  await p.click("#cram-restart"); await p.click("#typeonly-quick");
  assert.equal(await p.getAttribute("#typeonly-quick", "aria-pressed"), "true");
  const only = await walk(p);
  assert.equal(only.flash, 0, JSON.stringify(only));
  assert.ok(only.choice <= 10 && only.prompt >= 175, JSON.stringify(only));
  const notTyped = await p.evaluate(() => [...new Set(cramPool().filter(it => !["type", "build", "lab"].includes(it.kind) && !typedNow(it)).map(it => it.kind))]);
  assert.deepEqual(notTyped, ["fault"], "the only drills that start with choices are find the fault (pick the cause, then type the fix)");
  await p.reload(); await p.waitForSelector("#stage .card");
  assert.ok(await p.isChecked("#typeonly"), "the switch is remembered");
  await ctx.close();
});

test("Typing only applies to Study too, and turning command cards off brings the flashcards back", async () => {
  const { ctx, p } = await lab(22);
  await p.click("details.picker > summary");   // the switches are in "Days and drills", as on the phone
  await p.check("#typeonly");
  const kinds = await p.evaluate(() => [...new Set(pool().map(i => i.kind + (i.kind === "recall" ? (typedNow(i) ? ":typed" : ":flash") : "")))]);
  assert.ok(!kinds.includes("output") && !kinds.includes("recall:flash"), kinds.join());
  await p.uncheck("#typeonly"); await p.uncheck("#typecards");
  await show(p, "^Enter global config");
  assert.ok(await p.locator("#flip").count(), "a flashcard again");
  await p.click("#flip"); assert.ok(await p.locator(".rate").count());
  await p.check("#typecards");
  await ctx.close();
});

test("on a PC: type and press Enter; the number keys rate only once the prompt is done", async () => {
  const ctx = await env.phone({ viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card");
  const id = await show(p, "^Show the routing table");
  await p.locator("#cmd").pressSequentially("show ip ro"); await p.keyboard.press("Tab"); await p.keyboard.press("Enter");
  await p.locator("body").click({ position: { x: 5, y: 5 } }); await p.keyboard.press("3");
  assert.ok(await p.evaluate(i => !!JSON.parse(localStorage.getItem("ccna_cli_v1")).items[i], id));
  await ctx.close();
});
