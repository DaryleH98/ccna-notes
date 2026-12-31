// End to end: each lab's verify sheet, and the link that opens the same lab in the CLI lab
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });

test("a lab's verify sheet lists the device, the command and what correct looks like, and fits a phone", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-23-etherchannel.html"); await p.waitForSelector("#lab .verify");
  await p.click("#lab .verify summary");
  const items = await p.$$eval("#lab .vlist li", ls => ls.map(l => [l.querySelector(".vcmd").textContent, l.querySelector("p").textContent]));
  assert.ok(items.length >= 3);
  assert.deepEqual(items[0], ["SW1# show etherchannel summary", "Po1(SU) LACP with Gi0/1(P) and Gi0/2(P). (I) is a member with no partner; (s) is suspended by a mismatch."]);
  assert.ok(await env.overflow(p) <= 0, "fits the phone");
  // the sheet sits after the lab's tasks, inside the lab
  assert.equal(await p.evaluate(() => document.querySelector("#lab ol.tasks").compareDocumentPosition(document.querySelector("#lab .verify")) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0), 1);
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("Open in the CLI lab goes straight to that day's lab", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "day-23-etherchannel.html"); await p.waitForSelector(".cllink");
  await p.click(".cllink");
  await p.waitForURL(/cli-lab\/\?lab=d23$/); await p.waitForSelector("#stage .card");
  assert.deepEqual(await p.evaluate(() => [cur.kind, cur.day]), ["lab", 23]);
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});
