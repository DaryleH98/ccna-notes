// End to end: what a check of every look found in Anki and the CLI lab. Day labels kept their light page colors in dark
// mode, the subnet chart's highlighted cells were white on a light accent, small buttons and notes links were under the
// 24 px minimum for a tap, and the stale backup amber was too pale on white.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
// contrast of an element's text on its own background (or a given one), as WCAG measures it
const contrast = (p, sel, bgSel) => p.evaluate(([sel, bgSel]) => {
  const rgb = c => c.match(/[\d.]+/g).slice(0, 3).map(Number), L = c => { const f = v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; const [r, g, b] = rgb(c); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const e = document.querySelector(sel), bgOf = x => { while (x) { const c = getComputedStyle(x).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; x = x.parentElement; } return "rgb(255, 255, 255)"; };
  const a = L(getComputedStyle(e).color), b = L(bgOf(bgSel ? document.querySelector(bgSel) : e));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}, [sel, bgSel]);

test("dark mode: every domain's day label and the subnet chart's highlight are readable", async () => {
  for (const app of ["anki/", "cli-lab/"]) {
    const ctx = await env.phone({ colorScheme: "dark" }), p = await ctx.newPage();
    await p.goto(env.url + app); await p.waitForSelector(".meta span");
    // one label per domain (B and 1 to 5), drawn as the card draws it
    const doms = await p.evaluate(() => { const box = document.createElement("div"); box.className = "card"; box.id = "probe"; document.querySelector(".meta").closest(".card, section, main").appendChild(box);
      box.innerHTML = ["B", "1", "2", "3", "4", "5"].map(d => `<div class="meta"><span data-d="${d}" style="color:var(--dom-${d},${DOMAINS[d][1]})">Day</span></div>`).join(""); return ["B", "1", "2", "3", "4", "5"]; });
    for (const d of doms) { const k = await contrast(p, `#probe [data-d="${d}"]`); assert.ok(k >= 4.5, `${app} domain ${d} label: ${k.toFixed(2)} to 1`); }
    await p.evaluate(() => { const t = document.createElement("table"); t.className = "bits"; t.innerHTML = "<tr><td class='on' id='on'>128</td></tr>"; document.getElementById("probe").appendChild(t); });
    const k = await contrast(p, "#on"); assert.ok(k >= 4.5, `${app} highlighted subnet cell: ${k.toFixed(2)} to 1 (white on the accent was about 2.5)`);
    await ctx.close();
  }
});

test("on a phone, small buttons and notes links are big enough to tap, and the stale backup note is readable", async () => {
  const ctx = await env.phone({ colorScheme: "light" }), p = await ctx.newPage();
  await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
  const sizes = await p.evaluate(() => [...document.querySelectorAll(".btn.small, a.notes")].filter(e => e.getClientRects().length).map(e => [e.className, e.textContent.trim().slice(0, 20), Math.round(e.getBoundingClientRect().height)]));
  assert.ok(sizes.length > 3, "the page has small buttons and notes links");
  assert.deepEqual(sizes.filter(([c, , h]) => h < (/btn/.test(c) ? 32 : 24)), [], "small buttons at least 32 px, notes links at least 24 px");
  await p.evaluate(() => { const s = document.createElement("span"); s.className = "backupage stale"; s.id = "stale"; s.textContent = "No full backup yet"; document.body.appendChild(s); });
  const k = await contrast(p, "#stale"); assert.ok(k >= 4.5, `stale backup note: ${k.toFixed(2)} to 1`);
  await ctx.close();
});

test("an example's note keeps its margin inside the box, upright and sideways", async () => {
  for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    const ctx = await env.phone(), p = await ctx.newPage(); await p.setViewportSize(size);
    await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
    await p.evaluate(() => { cur = CARDS.find(c => /^How does STP choose the root bridge/.test(c.q)); flipped = true; render(); document.querySelectorAll(".devex").forEach(d => { d.open = true; }); });
    const gap = await p.$$eval("#card .devex-n", n => n.map(x => { const a = x.getBoundingClientRect(), b = x.closest(".devex").getBoundingClientRect(); return Math.min(a.left - b.left, b.bottom - a.bottom); }));
    assert.ok(gap.length >= 1 && gap.every(g => g >= 8), `${size.width} wide: gaps ${gap}`);
    await ctx.close();
  }
});

test("card tables: every row name sits in the first column, phone and PC", async () => {
  // a fourth column once wrapped onto its own line, so values stood under the wrong heading and no measurement noticed (the tables with one name a row;
  // the others put several names on a row on purpose)
  for (const viewport of [{ width: 390, height: 844 }, { width: 1897, height: 950 }]) {
    const ctx = await env.phone({ viewport }), p = await ctx.newPage(); await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card");
    const bad = await p.evaluate(() => { const out = []; for (const d of new Set(CARDS.map(c => c.diag).filter(Boolean))) for (const f of [false, true]) {
      cur = CARDS.find(c => c.diag === d); flipped = f; render(); document.querySelectorAll("#stage details").forEach(x => { x.open = true; });
      for (const g of document.querySelectorAll("#stage .ft.v6,#stage .ft.v6g,#stage .ft.gd")) { const names = [...g.querySelectorAll(":scope > b.k")]; if (!names.length) { out.push(d + ": no names"); continue; } const left = names[0].getBoundingClientRect().left;
        for (const k of names) if (Math.abs(k.getBoundingClientRect().left - left) > 3) out.push(`${d} ${f}: ${k.textContent}`); } } return out; });
    await ctx.close(); assert.deepEqual(bad, []);
  }
  assert.deepEqual(env.problems.splice(0), []);
});
