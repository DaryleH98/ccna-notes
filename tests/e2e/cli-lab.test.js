// End to end: CCNA CLI lab on an emulated iPhone.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async (opts) => { const ctx = await env.phone(opts), p = await ctx.newPage(); await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem("ccna_cli_v1") || "{}"));
// put a chosen drill on screen, the way "Practice it" does
// these tests check scoring from memory, so the learning rounds are off here (the rounds have their own tests below)
const drill = (p, find) => p.evaluate(f => { ST.rounds = 0; const it = ITEMS.find(new Function("i", "return " + f)); practice(it); return it.id; }, find);
const type = async (p, text) => { await p.fill("#cmd", text); await p.press("#cmd", "Enter"); };

test("opens cleanly and fits the screen in light and dark mode", async () => {
  for (const scheme of ["light", "dark"]) {
    const { ctx, p } = await open({ colorScheme: scheme });
    assert.ok(await env.overflow(p) <= 0, `${scheme}: page wider than the screen`);
    for (const m of ["browse", "today", "gloss", "tools"]) { await p.click("#m-" + m); assert.ok(await env.overflow(p) <= 0, `${scheme} ${m}: too wide`); }
    await ctx.close();
  }
  assert.deepEqual(env.problems.splice(0), []);
});

test("type the command: abbreviations are accepted and shown in full, then rated and saved", async () => {
  const { ctx, p } = await open();
  const id = await drill(p, 'i.kind === "type" && i.ans === "configure terminal"');
  await type(p, "conf t");
  assert.match(await p.textContent("#term"), /conf t\s+= configure terminal/);
  assert.equal(await p.locator("#cmd").count(), 0, "the prompt closes when the drill is done");
  assert.ok(await p.locator(".rate .good.suggest").count(), "a clean run suggests Good");
  await p.click('[data-r="3"]');
  assert.ok((await saved(p)).items[id]);
  await ctx.close();
});

test("a wrong command shows the expected one and suggests Again", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "type" && i.ans === "configure terminal"');
  await type(p, "configure network");
  assert.match(await p.textContent("#term"), /% expected:\s*configure terminal/);
  await type(p, "configure terminal");
  assert.ok(await p.locator(".rate .again.suggest").count(), "a miss suggests Again");
  await ctx.close();
});

test("? lists what can come next and keeps the line; Tab finishes a word", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "type" && i.ans === "configure terminal"');
  await p.fill("#cmd", "conf"); await p.locator("#cmd").pressSequentially("?");
  assert.match(await p.textContent("#term"), /conf\?/);
  assert.match(await p.locator(".helpout").textContent(), /configure/i);
  assert.equal(await p.inputValue("#cmd"), "conf", "the line is kept after ?");
  await p.fill("#cmd", "configure ter"); await p.press("#cmd", "Tab");
  assert.equal((await p.inputValue("#cmd")).trim(), "configure terminal");
  await ctx.close();
});

test("build a config line by line, with Peek counting as a miss", async () => {
  const { ctx, p } = await open();
  const id = await drill(p, 'i.kind === "build" && i.s.length >= 3');
  const lines = await p.evaluate(() => cur.s.map(s => alts(s[1])[0]));
  await p.click("#peek");
  for (const l of lines) await type(p, l);
  assert.match(await p.textContent(".roundcue"), /You peeked at this line/, "the peeked line comes back once, from memory");
  await type(p, lines[0]);
  assert.equal(await p.locator("#cmd").count(), 0);
  assert.ok(!(await p.locator(".rate .good.suggest").count()), "a peek is not a clean run");
  await p.click('[data-r="2"]');
  assert.equal((await saved(p)).items[id].miss, 1);
  await ctx.close();
});

test("read the output: picking an option shows right or wrong and the explanation", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "output"');
  const c = await p.evaluate(() => cur.c);
  await p.click(`[data-o="${c}"]`);
  assert.match(await p.textContent("#stage"), /Correct\./);
  assert.ok(await p.locator("[data-o].right").count());
  await ctx.close();
});

test("find the fault: diagnose, then type the fix", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "fault"');
  const { c, lines } = await p.evaluate(() => ({ c: cur.c, lines: cur.s.map(s => alts(s[1])[0]) }));
  await p.click(`[data-f="${c}"]`);
  assert.match(await p.textContent("#stage"), /Right\. Now fix it\./);
  for (const l of lines) await type(p, l);
  assert.ok(await p.locator(".rate").count());
  await ctx.close();
});

test("speed trainer: a round counts right answers and keeps the best score", async () => {
  const { ctx, p } = await open();
  await p.click("#m-tools"); await p.click('[data-tool="trainer"]');
  await p.click('[data-level="s1"]');
  for (let k = 0; k < 3; k++) { const a = await p.evaluate(() => round.q.a); await p.fill("#tr-in", a); await p.press("#tr-in", "Enter"); }
  await p.fill("#tr-in", "nonsense"); await p.press("#tr-in", "Enter");
  assert.equal(await p.textContent("#tr-score"), "3");
  await p.evaluate(() => { round.ends = Date.now(); });      // end the 90 seconds now
  await p.waitForSelector("#tr-again");
  assert.match(await p.textContent("#toolbody"), /3 right in 90 seconds/);
  assert.equal((await saved(p)).train.best.s1, 3);
  assert.match(await p.textContent("#toolbody"), /To review/);
  await ctx.close();
});

test("speed trainer: leaving mid round throws the round away instead of freezing it", async () => {
  const { ctx, p } = await open();
  await p.click("#m-tools"); await p.click('[data-tool="trainer"]'); await p.click('[data-level="acl"]');
  await p.click("#m-study"); await p.click("#m-tools");
  assert.ok(await p.locator('[data-level="acl"]').count(), "back at the level list");
  assert.equal(await p.evaluate(() => round), null);
  await ctx.close();
});

test("explain config and explain output tools find the sample's faults", async () => {
  const { ctx, p } = await open();
  await p.click("#m-tools"); await p.click('[data-tool="explain"]'); await p.click('[data-sample="cfg"]');
  assert.match(await p.textContent("#toolout"), /Faults and warnings/); assert.match(await p.textContent("#toolout"), /\d+ of \d+ lines explained/);
  await p.click('[data-tool="output"]');
  const first = p.locator("[data-sample]").first(); await first.click();
  assert.match(await p.textContent("#toolout"), /Row by row/);
  await p.click('[data-tool="ref"]'); assert.ok(await p.locator("#ref-masks").count());
  await ctx.close();
});

test("command of the day: Practice it puts that drill on screen", async () => {
  const { ctx, p } = await open();
  const cmd = (await p.textContent(".cotd code")).trim();
  await p.click("#cotd-go");
  const ans = await p.evaluate(() => cur.kind === "type" ? alts(cur.ans)[0] : cur.a.split("\n")[0]);
  assert.equal(ans, cmd);
  await ctx.close();
});

test("offline: the CLI lab opens with no connection after one visit", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await env.offline(true);
  await p.reload(); await p.waitForSelector("#stage .card");
  await p.click("#m-tools"); await p.click('[data-tool="trainer"]'); await p.click('[data-level="s2"]');
  assert.ok(await p.locator("#tr-q").textContent());
  await env.offline(false); await ctx.close(); env.problems.splice(0);
});

test("Cram follows the days you tick, and keeps your progress when they change (as in Anki)", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { localStorage.setItem("jitl_tracker_v1", JSON.stringify({ done: 22, exam: "2027-02-23", log: {}, daySet: true })); localStorage.setItem("jitl_tracker_v1:at", String(Date.now())); });
  await p.reload(); await p.waitForSelector("#stage .card");
  await p.click("#m-cram");
  if (!(await p.locator("details.picker").evaluate(d => d.open))) await p.click("details.picker > summary");
  await p.click('[data-q="none"]');
  const days = [12, 16, 17, 18, 20, 21, 22];
  for (const d of days) await p.click(`.days [data-d="${d}"]`);
  assert.match(await p.textContent("#counts"), /Cram\s*Days 12, 16–18, 20–22/);
  for (let i = 0; i < 5; i++) {
    const day = await p.evaluate(() => cur && cur.day);
    assert.ok(days.includes(day), `a Day ${day} drill in a cram of the ticked days`);
    await p.evaluate(() => rate(3));
  }
  const done = async () => +(await p.textContent("#counts")).match(/Done\s*(\d+)/)[1];
  assert.equal(await done(), 5);
  await p.click('[data-q="upto"]');
  assert.match(await p.textContent("#counts"), /Cram\s*Days 1–22/); assert.ok(await done() >= 5);
  await p.click('[data-q="none"]'); for (const d of days) await p.click(`.days [data-d="${d}"]`);
  assert.equal(await done(), 5, "back on the 7 days, the same 5 are still done");
  await p.reload(); await p.waitForSelector("#stage .card"); await p.click("#m-cram");
  assert.equal(await done(), 5, "and after reopening the app");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("trunk encapsulation: the 3560 and 2960 fault drills play through, and Ask Claude follows", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { window.__copied = []; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: t => { window.__copied.push(t); return Promise.resolve(); } } }); });
  await drill(p, 'i.kind === "fault" && /3560 will not come up/.test(i.task)');
  assert.match(await p.textContent("#stage"), /encapsulation is "Auto" can not be configured to "trunk" mode/);
  assert.equal(await p.locator("#askclaude").count(), 0, "no Ask Claude before you answer");
  await p.evaluate(() => pickFault(cur.c));
  await type(p, "int g0/1"); await type(p, "sw tr enc dot1q"); await type(p, "sw mode trunk");
  assert.match(await p.textContent("#stage"), /Pick the label, then open the trunk|pick the label first/i);
  await p.click("#askclaude");
  const sent = await p.evaluate(() => window.__copied[0]);
  assert.match(sent, /The trunk on a 3560 will not come up/); assert.match(sent, /Output on the card:\nSW1\(config\)#interface g0\/1/);
  assert.match(sent, /Answer on the card: The trunk encapsulation has not been set yet/); assert.match(sent, /only happens on a switch that knows two \(802\.1Q and ISL\)/, "the reason is in the explanation");
  await drill(p, 'i.kind === "fault" && /fails on a 2960/.test(i.task)');
  assert.match(await p.textContent("#stage"), /\^\s*% Invalid input detected/);
  await p.evaluate(() => pickFault(cur.c));
  await type(p, "int g0/1"); await type(p, "switchport mode trunk");
  assert.equal(await p.locator("#askclaude").count(), 1);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("CLI lab: Done for now offers Keep studying, as in Anki", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { ST.newPerDay = 1; Object.keys(ST.sel).forEach(d => ST.sel[d] = +d === 16 ? 1 : 0); save(); build(); });
  for (let i = 0; i < 10 && !(await p.locator("#morenew").count()); i++) await p.evaluate(() => { if (cur) { run.done = true; run.flipped = true; rate(4); } });
  assert.match(await p.textContent("#stage"), /Done for now/);
  assert.match(await p.textContent("#morenew"), /^Learn \d+ more new$/);
  await p.click("#morenew");
  assert.equal(await p.evaluate(() => cur && cur.day), 16);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("CLI lab Study due: unticking days hides their drills but keeps every schedule, through reopening", async () => {
  const { ctx, p } = await open();
  if (!(await p.locator("details.picker").evaluate(d => d.open))) await p.click("details.picker > summary");
  await p.click('[data-q="none"]'); await p.click('.days [data-d="16"]'); await p.click('.days [data-d="17"]');
  for (let i = 0; i < 40 && !(await p.evaluate(() => [16, 17].every(d => ITEMS.some(it => it.day === d && ST.items[it.id])))); i++) await p.evaluate(() => { if (cur) { run.done = true; run.flipped = true; rate(3); } });
  const before = await p.evaluate(() => JSON.stringify(ST.items));
  await p.click('.days [data-d="17"]');
  assert.equal(await p.evaluate(() => [cur, ...queue].filter(Boolean).every(i => i.day === 16)), true, "only Day 16 drills shown");
  await p.click('.days [data-d="17"]');
  await p.reload(); await p.waitForSelector("#stage .card");
  assert.equal(await p.evaluate(() => JSON.stringify(ST.items)), before, "every schedule exactly as it was");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

/* learning rounds: copy, then from its purpose with ? but no Peek, then from memory; peeked lines come back */
const fresh2 = p => p.evaluate(() => { const it = ITEMS.find(i => i.kind === "recall" && /^Give G0\/0 the address 10\.0\.12\.1/.test(i.q)); delete ST.items[it.id]; delete ST.stage[it.id]; setMode("study"); queue = [it]; next(); return it.id; });
const g00 = ["int g0/0", "ip address 10.0.12.1 255.255.255.0", "no shut"];

test("learning rounds: round 1 shows the command to copy and counts no misses; round 2 hides Peek", async () => {
  const { ctx, p } = await open();
  const id = await fresh2(p);
  assert.match(await p.textContent(".roundcue"), /Round 1 of 3: Copy the command\. Type exactly this: int g0\/0/);
  assert.equal(await p.locator("#peek").count(), 0, "no Peek while copying");
  await type(p, "interface fa0/9");   // a wrong line while copying is not a miss
  for (const l of g00) await type(p, l);
  assert.equal(await p.evaluate(() => run.miss), 0);
  assert.equal(await p.locator("[data-r]").count(), 0, "copying is not rated");
  assert.equal((await saved(p)).items?.[id], undefined, "and does not touch the schedule");
  await p.click("#round2");
  const cue = await p.textContent(".roundcue");
  assert.match(cue, /Round 2 of 3: Work out the command from what it does\. This line: /);
  assert.doesNotMatch(cue, /int g0\/0/, "the command itself is not shown");
  assert.equal(await p.locator("#peek").count(), 0, "no Peek in round 2");
  await p.fill("#cmd", "interface ?"); await p.click("#qhelp");
  assert.ok((await p.textContent(".helpout")).length > 0, "? still works");
  for (const l of g00) await type(p, l);
  assert.equal(await p.locator("[data-r]").count(), 4, "round 2 is rated");
  await p.click('[data-r="3"]');
  const s = await saved(p);
  assert.equal(s.stage[id], 3, "a clean round 2 moves it to round 3");
  assert.ok(s.items[id], "and it is on the schedule");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("learning rounds: a miss in round 2 keeps it in round 2; round 3 brings peeked lines back from memory", async () => {
  const { ctx, p } = await open();
  const id = await fresh2(p);
  await p.evaluate(i => { ST.stage[i] = 2; queue = [ITEMS.find(x => x.id === i)]; next(); }, id);
  await type(p, "ip address 1.1.1.1 255.0.0.0");   // wrong line: a miss
  for (const l of g00) await type(p, l);
  await p.click('[data-r="1"]');
  assert.equal((await saved(p)).stage[id], 2, "stays in round 2");
  // round 3: Peek is back; a peeked line is asked again at the end, from memory
  await p.evaluate(i => { ST.stage[i] = 3; queue = [ITEMS.find(x => x.id === i)]; next(); }, id);
  assert.equal(await p.locator(".roundcue").count(), 0, "no cue in round 3");
  await type(p, g00[0]);
  await p.click("#peek");
  await type(p, g00[1]); await type(p, g00[2]);
  assert.equal(await p.locator("[data-r]").count(), 0, "not done yet");
  assert.match(await p.textContent(".roundcue"), /Round 3: From memory\. You peeked at this line/);
  assert.equal(await p.locator("#peek").count(), 0, "no Peek when redoing it");
  assert.equal(await p.evaluate(() => steps(cur)[run.step][1]).then(a => /ip address/.test(a)), true, "the peeked line");
  await type(p, g00[1]);
  assert.equal(await p.locator("[data-r]").count(), 4, "done after the redo");
  assert.equal(await p.evaluate(() => run.miss), 1, "the peek still counts once");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("learning rounds: off in Settings, or in Cram, drills go straight to memory with Peek", async () => {
  const { ctx, p } = await open();
  const id = await fresh2(p);
  await p.evaluate(() => { ST.rounds = 0; save(); });
  await p.evaluate(i => { queue = [ITEMS.find(x => x.id === i)]; next(); }, id);
  assert.equal(await p.locator(".roundcue").count(), 0); assert.equal(await p.locator("#peek").count(), 1);
  await p.evaluate(() => { ST.rounds = 1; save(); setMode("cram"); });
  await p.evaluate(i => { queue = [ITEMS.find(x => x.id === i)]; next(); }, id);
  assert.equal(await p.evaluate(() => run.round), 3, "Cram is always from memory");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("learning rounds: every drill line has a round 2 cue, and none gives the command away", async () => {
  const { ctx, p } = await open();
  const bad = await p.evaluate(() => { const out = [];
    for (const it of ITEMS) { if (it.kind === "output") continue; const st = steps(it); if (!st) continue;
      for (const x of st) { const a = alts(x[1])[0], line = hasBlank(a) ? sampleOf(a) : a;
        let cue = ""; try { cue = purposeCue(line, modeOf(x[0]), x[2]); } catch (e) { out.push(`${it.id}: ${e.message}`); continue; }
        if (!cue || cue.length < 10) out.push(`${it.id}: no cue for ${line}`);
        else if (givesAway(line, cue)) out.push(`${it.id}: gives away ${line}`); } }
    return out; });
  assert.deepEqual(bad, []);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("? on most lines or a slow run suggests Hard, says why, and is saved", async () => {
  const { ctx, p } = await open();
  const id = await drill(p, 'i.kind === "recall" && /^Give G0\\/0 the address 10\.0\.12\.1/.test(i.q)');
  for (const [k, l] of g00.entries()) { if (k < 2) { await p.fill("#cmd", l.split(" ")[0] + " ?"); await p.click("#qhelp"); } await type(p, l); }
  assert.match(await p.textContent("#term"), /no misses · \? on 2 of 3/);
  assert.match(await p.textContent("#term"), /Hard suggested: you needed \? on 2 of 3 lines/);
  assert.equal(await p.locator(".rate .hard.suggest").count(), 1);
  await p.click('[data-r="2"]');
  assert.equal((await saved(p)).items[id].asks, 2);
  // slow: the clock says over 25 seconds a line
  await p.evaluate(i => { queue = [ITEMS.find(x => x.id === i)]; next(); }, id);
  await p.evaluate(() => { const real = Date.now; Date.now = () => real() + (run.secs < 1 ? 30000 : 0); });
  for (const l of g00) { await p.evaluate(() => { run.lineT = Date.now() - 30000; }); await type(p, l); }
  assert.match(await p.textContent("#term"), /Hard suggested: about \d+ seconds a line/);
  assert.equal(await p.locator(".rate .hard.suggest").count(), 1);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("a clean, quick run with no ? still suggests Good, with no reason line", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "recall" && /^Give G0\\/0 the address 10\.0\.12\.1/.test(i.q)');
  for (const l of g00) await type(p, l);
  assert.doesNotMatch(await p.textContent("#term"), /Hard suggested|\? on/);
  assert.equal(await p.locator(".rate .good.suggest").count(), 1);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("day picker: 🎧 marks the days whose lecture works by ear, inside the chip, in both apps", async () => {
  for (const app of ["cli-lab/", "anki/"]) {
    const ctx = await env.phone(), p = await ctx.newPage();
    await p.goto(env.url + app); await p.waitForSelector("#stage .card");
    if (!(await p.locator("details.picker").evaluate(d => d.open))) await p.click("details.picker > summary");
    assert.equal(await p.locator(".days .ear").count(), 28);
    assert.equal(await p.locator('.days [data-d="38"] .ear').count(), 1, "DNS: by ear");
    assert.equal(await p.locator('.days [data-d="14"] .ear').count(), 0, "subnetting: needs a screen");
    // the marker sits inside its chip
    const inside = await p.evaluate(() => [...document.querySelectorAll(".days .ear")].every(e => { const r = e.getBoundingClientRect(), c = e.closest(".chip").getBoundingClientRect(); return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom; }));
    assert.ok(inside, "every marker inside its chip");
    assert.equal(await env.overflow(p), 0, "nothing wider than the screen");
    await ctx.close();
  }
  assert.deepEqual(env.problems.splice(0), []);
});

test("on a computer the CLI lab uses the width and a taller terminal; on a phone it is unchanged", async () => {
  const ctx = await env.browser.newContext({ viewport: { width: 1840, height: 970 }, ignoreHTTPSErrors: true }), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card");
  assert.ok(await p.evaluate(() => document.querySelector(".wrap").getBoundingClientRect().width) >= 1200, "wide column on a large screen");
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await ctx.close();
  const { ctx: phone, p: q } = await open();
  assert.ok(await q.evaluate(() => document.querySelector(".wrap").getBoundingClientRect().width) <= 430);
  assert.equal(await env.overflow(q), 0);
  await phone.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("speed trainer: the routing table level shows show ip route in a sideways scrolling box, the question below, and grades taps", async () => {
  const { ctx, p } = await open();
  await p.click("#m-tools"); await p.click('[data-tool="trainer"]');
  assert.match(await p.textContent('[data-level="rt"]'), /Routing tables[\s\S]*longest prefix match/);
  await p.click('[data-level="rt"]');
  assert.match(await p.textContent("#tr-time"), /^(300|299)$/, "a five minute round");
  let right = 0;
  for (let k = 0; k < 6; k++) {
    await p.waitForSelector("#tr-choices .btn");
    const q = await p.evaluate(() => round.q);
    assert.ok(q.x && q.q, "an exhibit and a question");
    assert.equal(await p.textContent("#tr-q"), q.x);
    assert.equal(await p.textContent("#tr-ask"), q.q, "the question is outside the scrolling box, so it wraps");
    if (/show ip route/.test(q.x)) assert.ok(await p.evaluate(() => { const e = $("tr-q"); return getComputedStyle(e).whiteSpace === "pre" && e.scrollWidth > e.clientWidth; }), "the table keeps its columns and scrolls");
    const pick = k % 2 ? q.opts.find(o => o !== q.a) : q.a;
    await p.locator("#tr-choices .btn", { hasText: new RegExp("^" + pick.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i") }).first().click();
    if (pick === q.a) right++;
    assert.match(await p.textContent("#tr-fb"), pick === q.a ? /✓/ : /✗[\s\S]*\S/);
  }
  assert.equal(await p.evaluate(() => round.score), right);
  assert.ok(await env.overflow(p) <= 0, "the page itself never scrolls sideways");
  await p.click("#tr-stop");
  await ctx.close();
});

test("prompts in the CLI lab terminal are marked as you type, and name the interface you entered", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { ST.rounds = 0; practice(ITEMS.find(i => i.kind === "lab" && i.day === 29)); });
  await p.waitForSelector("#cmd"); await p.fill("#cmd", "interface g0/0"); await p.press("#cmd", "Enter");
  await p.waitForSelector('abbr.mode[data-prompt="R1(config-if)#"]');
  await p.locator('abbr.mode[data-prompt="R1(config-if)#"]').last().tap();
  assert.match(await p.textContent("#acpop"), /Interface configuration mode[\s\S]*Interface here: GigabitEthernet0\/0 \(/);
  assert.match(await p.textContent("#term"), /interface g0\/0/, "the terminal text is unchanged");
  await p.fill("#cmd", "ip address 10.1.1.2 255.255.255.0"); await p.press("#cmd", "Enter");
  assert.match(await p.textContent("#term"), /ip address 10\.1\.1\.2/, "typing still works with the prompts marked");
  await ctx.close();
});

test("Reference: the IOS modes sheet lists every mode, with tappable prompts", async () => {
  const { ctx, p } = await open();
  await p.click("#m-tools"); await p.click('[data-tool="ref"]');
  await p.waitForSelector("#ref-modes");
  const rows = await p.locator("#ref-modes .refcard").count();
  assert.equal(rows, await p.evaluate(() => Object.keys(PROMPTS.LIST).length), "a row for every mode");
  assert.match(await p.textContent("#ref-modes"), /IOS modes[\s\S]*Common mistake[\s\S]*R1\(config-subif\)#[\s\S]*encapsulation dot1q must come before ip address/);
  await p.locator('#ref-modes abbr.mode[data-prompt="R1(config-router)#"]').first().tap();
  assert.match(await p.textContent("#acpop"), /Router configuration mode[\s\S]*Common mistake: network takes a wildcard mask/);
  await ctx.close();
});
