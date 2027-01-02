// End to end: the Which command? drills on an emulated iPhone. Nothing on the page may name a step not yet answered.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");
let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async (opts) => { const ctx = await env.phone(opts), p = await ctx.newPage(); await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const go = (p, id) => p.evaluate(id => practice(ITEMS.find(i => i.id === id)), id);
const seen = p => p.evaluate(() => document.querySelector("#stage .card").innerText + " " + [...document.querySelectorAll("#stage [aria-label], #stage [title], #stage [placeholder]")].map(e => [e.title, e.placeholder, e.getAttribute("aria-label")].join(" ")).join(" ") + " " + (document.querySelector("#cotd").hidden ? "" : document.querySelector("#cotd").innerText));
const type = async (p, t) => { await p.fill("#cmd", t); await p.press("#cmd", "Enter"); };

test("no step shows a later answer, the day or the topic", async () => {
  const { ctx, p } = await open();
  for (const w of await p.evaluate(() => WHICH.map(w => ({ id: w.id, day: w.day, obj: w.obj, at: w.at[0], a: alts(w.a), f: w.f.map(x => x[0]) })))) {
    await p.evaluate(a => { cotdCmd = a; }, w.a[0]);   // even on the day the command of the day is the answer
    await go(p, w.id);
    for (const step of [1, 2]) {
      const t = (await seen(p)).toLowerCase();
      for (const s of [...w.a, ...w.f]) assert.ok(!t.includes(s.toLowerCase()), `${w.id} step ${step} shows "${s}"`);
      assert.ok(!t.includes("day " + w.day) && !t.includes("v2.0 " + w.obj), `${w.id} step ${step} shows its day or topic`);
      if (step === 1) await p.click(`[data-dev="${w.at}"]`);
    }
    await type(p, w.a[0]);
    assert.equal(await p.locator("#stage .xh, #stage pre.out").count(), 0, "no output before the field is picked");
    await p.click('[data-field="0"]');
    assert.ok(await p.locator("#stage mark:visible, #stage .hit:visible").count(), w.id + ": the field is marked"); assert.ok(await p.locator(".rate .good.suggest").count());
    assert.match(await seen(p), new RegExp("Day " + w.day, "i")); assert.ok(await env.overflow(p) <= 0);
  }
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
test("the far end is reasonable and costs nothing; a wrong command gets one more try, then the answer", async () => {
  const { ctx, p } = await open();
  await go(p, "w26_ospfempty"); await p.click('[data-dev="R2"]');
  assert.match(await seen(p), /R2 is reasonable, now check the far end: R1/); assert.equal(await p.evaluate(() => run.miss), 0);
  await type(p, "sh ip ospf int br"); assert.match(await seen(p), /not what stops the hellos[^]*One more try/); assert.doesNotMatch(await seen(p), /It is:/);
  await type(p, "sh ip ospf nei"); assert.match(await seen(p), /It is: show ip ospf interface/);
  await type(p, "sh ip ospf int"); await p.click('[data-field="2"]');
  assert.match(await seen(p), /Area[^]*It is Passive interface/); assert.ok(await p.locator(".rate .again.suggest").count());
  await p.click('[data-r="1"]'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("ccna_cli_v1")).items.w26_ospfempty.miss), 3);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
test("another right command: step 3 says which output it reads, and that output is shown with its field marked", async () => {
  const { ctx, p } = await open();
  await go(p, "w26_ospfempty"); await p.click('[data-dev="R1"]'); await type(p, "sh ip proto");
  assert.match(await seen(p), /That answers it too\. The choices below are parts of show ip ospf interface/);
  await p.click('[data-field="0"]'); assert.match(await p.textContent("#stage"), /Hello 10, Dead 40[^]*No Hellos \(Passive interface\)/); assert.ok(await p.locator(".rate .good.suggest").count());
  await go(p, "w67_gateway"); assert.doesNotMatch(await seen(p), /C:\\>/); await p.click('[data-dev="PC1"]'); assert.match(await seen(p), /C:\\>/);
  await type(p, "show ip route"); assert.match(await seen(p), /This is a Windows PC/); await type(p, "ipconfig"); await p.click('[data-field="0"]'); assert.match(await p.textContent("#stage"), /192\.168\.1\.11/);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
test("on for progress saved before it existed; keys a to d; Browse and Today hold the answers; fits sideways and on a PC", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("ccna_cli_v1") || "{}"); s.kinds = { type: 1, output: 0, fault: 1 }; localStorage.setItem("ccna_cli_v1", JSON.stringify(s)); }); await p.reload(); await p.waitForSelector("#stage .card");
  assert.deepEqual(await p.evaluate(() => [ST.kinds.which, ST.kinds.output]), [1, 0]);
  await go(p, "w17_trunkvlan"); await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press("c"); assert.match(await seen(p), /at SW2\?/);
  await type(p, "sh int trunk"); await p.evaluate(() => document.activeElement.blur()); const k = await p.evaluate(() => "abcd"[run.order.indexOf(1)]); await p.keyboard.press(k); assert.match(await seen(p), /Native VLAN/);
  for (const [width, height] of [[926, 428], [390, 844], [1897, 950], [1080, 1780]]) { await p.setViewportSize({ width, height }); assert.ok(await env.overflow(p) <= 0, width + " wide"); }
  // Typing only leaves them out, since they open with a choice; their own filter still holds them
  assert.deepEqual(await p.evaluate(() => { ST.typeOnly = true; const all = () => ITEMS.forEach(i => { ST.sel[i.day] = 1; }); const keep = { ...ST.sel }; all(); const off = pool().filter(i => i.kind === "which").length; ST.typeOnly = false; const on = pool().filter(i => i.kind === "which").length; ST.sel = keep; return [off, on]; }), [0, 21]);
  await p.click('[data-r="2"]'); await p.click("#m-today"); assert.match(await p.evaluate(() => document.querySelector("#stage").textContent), /SW1 or SW2[^]*show interfaces trunk/);
  await p.evaluate(() => { ST.sel[17] = 1; }); await p.click("#m-browse"); assert.match(await p.evaluate(() => document.querySelector("#stage").textContent), /Which command\? SW1 and SW2 connect/);
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});
