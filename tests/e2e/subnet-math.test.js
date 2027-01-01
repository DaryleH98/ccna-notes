// End to end: "Show the math" in the Anki app and the CLI lab speed trainer, on an emulated iPhone.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const anki = async (opts) => { const ctx = await env.phone(opts), p = await ctx.newPage(); await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const showCard = (p, find) => p.evaluate(f => { cur = CARDS.find(new Function("c", "return " + f)); flipped = false; chart = false; render(); return cur.id; }, find);

test("a subnet card shows the formulas, your chart and the ladder under the answer, never before", async () => {
  const { ctx, p } = await anki();
  await showCard(p, 'c.sub && /172\\.16\\.45\\.200\\/21/.test(c.q)');
  assert.equal(await p.locator("details.math").count(), 0, "no math on the question side");
  await p.click("#show");
  const box = p.locator("details.math");
  assert.equal(await box.count(), 1); assert.ok(await box.evaluate(d => d.open), "open by default");
  const t = await box.textContent();
  for (const want of ["Formulas", "Subnet chart", "find /21 in the 3rd octet row", "Octets", "Find the block", "45 sits in 40 to 47", "172.16.40.0", "172.16.47.255", "2,046 usable"]) assert.ok(t.includes(want), want);
  assert.equal(await box.locator("table.schart td.pick").textContent(), "/21");
  assert.match(await box.locator(".ladder span.hi").textContent(), /^211 = 2,048$/);
  assert.equal(await box.locator("table.octmap td.split").count(), 1, "the 3rd octet is split 5 net + 3 host");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("a /24 card shows the octet picture and the network ... broadcast listing", async () => {
  const { ctx, p } = await anki();
  await showCard(p, 'c.sub && /Usable hosts in a \\/24/.test(c.q)'); await p.click("#show");
  const t = await p.locator("details.math").textContent();
  assert.match(t, /3 whole octets are network \(8 \+ 8 \+ 8 = 24\), and the 4th octet is all host bits/);
  assert.match(t, /192\.168\.1\.0← network \(can't use\)/); assert.match(t, /192\.168\.1\.255← broadcast \(can't use\)/);
  assert.match(t, /256 − 2 = 254 usable/);
  assert.equal(await p.locator("table.octmap td.net").count(), 3); assert.equal(await p.locator("table.octmap td.host").count(), 1);
  await ctx.close();
});

test("a card that is not about subnetting gets no math box", async () => {
  const { ctx, p } = await anki();
  await showCard(p, '!c.sub && c.day === 26'); await p.click("#show");
  assert.equal(await p.locator("details.math").count(), 0);
  await ctx.close();
});

test("every card's math fits an iPhone screen, light and dark", async () => {
  for (const scheme of ["light", "dark"]) {
    const { ctx, p } = await anki({ colorScheme: scheme });
    const bad = await p.evaluate(() => {
      const out = [];
      for (const c of CARDS) {   // every card: subnet days and the other math cards alike
        cur = c; flipped = true; chart = false; render();
        const box = document.querySelector("details.math"); if (!box) continue;
        const r = box.getBoundingClientRect();
        if (r.right > innerWidth + 1) out.push(`${c.id}: math box ${Math.round(r.right - innerWidth)}px too wide`);
        for (const el of box.querySelectorAll("table,.ladder")) if (el.getBoundingClientRect().right > innerWidth + 1) { out.push(`${c.id}: ${el.className} too wide`); break; }
        // nothing inside the box may run past its right edge (text cut off)
        const edge = r.right + 0.5;
        for (const el of box.querySelectorAll("td,li,span,b")) if (el.getBoundingClientRect().right > edge) { out.push(`${c.id}: "${el.textContent.slice(0, 30)}" runs past the box`); break; }
        if (/NaN|undefined/.test(box.textContent)) out.push(`${c.id}: NaN or undefined`);
      }
      return out;
    });
    assert.deepEqual(bad, [], scheme);
    assert.ok(await env.overflow(p) <= 0);
    await ctx.close();
  }
});

test("other CCNA math: OSPF cost, STP priority from the exhibit, EUI-64, with no box on a behaviour question", async () => {
  const { ctx, p } = await anki();
  await showCard(p, '/does OSPF give Gigabit and 10 Gig links the same cost/.test(c.q)'); await p.click("#show");
  let t = await p.locator("details.math").textContent();
  for (const l of ["Ethernet", "Fast Ethernet", "Gigabit Ethernet", "10 Gigabit Ethernet"]) assert.ok(t.includes(l), l);
  assert.match(t, /1 × 1,000/); assert.deepEqual(await p.$$eval("details.math .oc:not(.oc3)", gs => gs.map(g => [...g.querySelectorAll(".oc-r")].map(r => r.textContent + " cost " + r.nextElementSibling.textContent))), [["= 10 cost 10", "= 1 cost 1", "= 0.1 cost 1", "= 0.01 cost 1"], ["= 1,000 cost 1,000", "= 100 cost 100", "= 10 cost 10", "= 1 cost 1"]]); assert.match(t, /below 1, so the cost becomes 1/); assert.match(t, /auto-cost reference-bandwidth 10000(?!0)/);
  await showCard(p, '/Which priority was configured/.test(c.q)'); await p.click("#show");
  t = await p.locator("details.math").textContent();
  assert.match(t, /24586 ÷ 4,096 = 6 remainder 10 → configured priority 24576 \+ VLAN 10/);
  await showCard(p, '/EUI-64 to make the interface ID/.test(c.q)'); await p.click("#show");
  assert.match(await p.locator("details.math").textContent(), /0250:56FF:FEAB:CDEF/);
  await showCard(p, '/Two OSPF paths to .* have the same cost/.test(c.q)'); await p.click("#show");
  assert.equal(await p.locator("details.math").count(), 0, "a behaviour question gets no math box");
  await ctx.close();
});

test("Browse shows the math inside each subnet card", async () => {
  const { ctx, p } = await anki();
  await p.click("#m-browse");
  const d = p.locator("#stage details").filter({ hasText: "172.16.45.200/21" }).first();
  await d.locator("summary").first().click();
  assert.ok(await d.locator("details.math table.schart").count());
  await ctx.close();
});

test("CLI lab speed trainer: the math comes with every answer (folded), and opens in the review list", async () => {
  const ctx = await env.phone(), p = await ctx.newPage();
  await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card");
  await p.click("#m-tools"); await p.click('[data-tool="trainer"]'); await p.click('[data-level="s2"]');
  const q = await p.evaluate(() => round.q.q);
  await p.fill("#tr-in", "nonsense"); await p.press("#tr-in", "Enter");
  const fb = p.locator("#tr-fb details.math");
  assert.equal(await fb.count(), 1, `math after answering "${q}"`);
  assert.ok(!(await fb.evaluate(d => d.open)), "folded, so the timed round keeps moving");
  assert.equal(await p.evaluate(() => document.activeElement.id), "tr-in", "the answer box keeps the keyboard");
  await p.evaluate(() => { round.ends = Date.now(); });
  await p.waitForSelector("#tr-again");
  const rev = p.locator("#toolbody details").first(); await rev.locator("summary").first().click();
  assert.ok(await rev.locator("details.math[open]").count(), "open in the review list");
  assert.ok(await env.overflow(p) <= 0);
  await ctx.close();
});

test("offline: the math still works in Anki with no connection", async () => {
  const { ctx, p } = await anki();
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await env.offline(true);
  await p.reload(); await p.waitForSelector("#stage .card");
  await showCard(p, 'c.sub && /mask 255\\.255\\.252\\.0/.test(c.q)'); await p.click("#show");
  assert.match(await p.locator("details.math").textContent(), /\/22/);
  await env.offline(false); await ctx.close(); env.problems.splice(0);
});

test("the split octet reads cleanly on a phone: short lines, nothing spilling out, and a bar of its 8 bits", async () => {
  for (const scheme of ["light", "dark"]) {
    const ctx = await env.phone({ colorScheme: scheme }), p = await ctx.newPage();
    await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
    await showCard(p, 'c.sub && /10\\.1\\.5\\.0\\/22 a valid host/.test(c.q)'); await p.click("#show");
    const split = p.locator("table.octmap td.split");
    assert.equal(await split.count(), 1);
    assert.deepEqual(await split.locator("span").allTextContents(), ["8 bits", "6 net", "2 host"]);
    assert.equal(await split.locator(".bitbar i.on").count(), 6); assert.equal(await split.locator(".bitbar > i").count(), 8);
    const cells = await p.locator("table.octmap td").evaluateAll(tds => tds.map(td => ({
      spill: td.scrollWidth > td.clientWidth + 1 || td.scrollHeight > td.clientHeight + 1,
      wrapped: [...td.querySelectorAll("span")].some(s => s.getClientRects().length > 1 || s.getBoundingClientRect().height > parseFloat(getComputedStyle(s).lineHeight) * 1.5) })));
    assert.deepEqual(cells.filter(c => c.spill || c.wrapped), [], `${scheme}: a cell spills or a line wraps`);
    assert.ok(await env.overflow(p) <= 0);
    await ctx.close();
  }
});

test("VLSM: the Day 15 plan card stands alone and lays out the whole plan, fitting a phone", async () => {
  for (const scheme of ["light", "dark"]) {
    const { ctx, p } = await anki({ colorScheme: scheme });
    await showCard(p, 'c.sub && /LAN A already has 192\\.168\\.1\\.0\\/25/.test(c.q)'); await p.click("#show");
    const box = p.locator("details.math");
    assert.ok(await box.evaluate(d => d.open));
    const rows = await box.locator("table.vlsm tr").evaluateAll(trs => trs.slice(1).map(tr => [tr.cells[0].textContent, tr.cells[3].querySelector("b").textContent, tr.cells[3].querySelector("small").textContent]));
    assert.deepEqual(rows, [["LAN A", ".0/25", ".0 to .127"], ["LAN B", ".128/26", ".128 to .191"], ["LAN C", ".192/27", ".192 to .223"], ["Router link", ".224/30", ".224 to .227"]]);
    assert.ok(await box.locator("table.vlsm").evaluate(t => t.scrollWidth <= t.clientWidth + 1), `${scheme}: the plan table fits the phone without scrolling`);
    const t = await box.textContent();
    assert.match(t, /28 addresses are left over: \.228 to \.255/);
    assert.equal(await box.locator(".ladder").count(), 1); assert.equal(await box.locator("table.schart").count(), 1);
    assert.ok(await env.overflow(p) <= 0, `${scheme}: page wider than the phone`);
    await ctx.close();
  }
  assert.deepEqual(env.problems.splice(0), []);
});
