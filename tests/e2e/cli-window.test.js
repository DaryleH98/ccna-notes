// The CLI lab in a smaller window on a PC: every typed drill, then the moves between drills (tests/lib/drillwalk.js has the walk).
const test = require("node:test"), assert = require("node:assert/strict");
const open = require("../lib/drillwalk").drillWalk(1380, 830);

test("after a rating, the next round and Undo, the new question is under the top bar", async () => {
  const { ctx, p } = await open(1380, 830);
  const down = () => p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)), gap = () => p.evaluate(() => document.querySelector("#stage .card").getBoundingClientRect().top - document.querySelector("#appnav").getBoundingClientRect().bottom);
  await p.evaluate(() => { const it = ITEMS.find(i => i.kind === "type"); practice(it); submitLine(sampleOf(alts(it.ans)[0])); });
  await down(); await p.evaluate(() => document.querySelector("#round2").click()); let g = await gap(); assert.ok(g >= 0 && g < 30, `round 2: ${g}`);
  await p.evaluate(() => submitLine(sampleOf(alts(steps(cur)[0][1])[0]))); await down(); await p.evaluate(() => document.querySelector('[data-r="3"]').click()); g = await gap(); assert.ok(g >= 0 && g < 30, `rated: ${g}`);
  await down(); await p.evaluate(() => document.querySelector("#undo").click()); g = await gap(); assert.ok(g >= 0 && g < 30, `undo: ${g}`);
  await ctx.close();
});

test("do ? lists what can be run from configuration mode, and the prompt's pop up says so", async () => {
  const { ctx, p } = await open(1380, 830);
  const h = q => p.evaluate(q => iosHelp(IOSDB, modeOf("R1(config-if)#"), q).lines.join("\n"), q);
  assert.match(await h("do ?"), /show/); assert.match(await h("do show ipv6 ?"), /neighbors[\s\S]*route/); assert.doesNotMatch(await h("ipv6 ?"), /neighbors/);
  assert.match(await p.evaluate(() => { const a = document.createElement("abbr"); a.dataset.prompt = "R1(config-if)#"; return PROMPTS.card(a); }), /To look without leaving/);
  assert.doesNotMatch(await p.evaluate(() => { const a = document.createElement("abbr"); a.dataset.prompt = "R1#"; return PROMPTS.card(a); }), /To look without leaving/);
  await ctx.close();
});
