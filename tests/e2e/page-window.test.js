// PC windows: Anki, the practice exams and the misses drill keep the question and its buttons on the screen, as the CLI lab does.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");
let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async (url, width, height) => { const ctx = await env.phone({ viewport: { width, height }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined }), p = await ctx.newPage(); await p.goto(env.url + url); await p.evaluate(() => document.fonts.ready); return { ctx, p }; };
const SIZES = [[1897, 950], [1380, 830], [1080, 1780]];

test("Anki: after showing the answer and after rating, the question is in sight and so are the buttons, for every card", async () => {
  await Promise.all(SIZES.map(async ([w, h], k) => {
    const { ctx, p } = await open("anki/", w, h); await p.waitForSelector("#card");
    const r = await p.evaluate(k => { const bad = {}; let n = 0; const nav = () => document.querySelector("#appnav").getBoundingClientRect().bottom;
      CARDS.forEach((c, i) => { if (i % 3 !== k) return; n++; scrollTo(0, 1e6); cur = c; flipped = true; render(); toCard(); const q = document.querySelector("#card .q").getBoundingClientRect(), b = document.querySelector("#stage .rate").getBoundingClientRect(); if (q.top < nav() - 1 || q.top > innerHeight / 2) bad["question hidden"] = [c.id, q.top]; if (b.bottom > innerHeight + 1 || b.top < nav()) bad["buttons hidden"] = [c.id, b.bottom]; });
      return { n, bad }; }, k);
    assert.ok(r.n > 200, `${r.n} cards`); assert.deepEqual(r.bad, {}, `${w} x ${h}`); await ctx.close();
  }));
});

test("a PC opens on the card, and a whole answer, question or drill fits the window: no scroll bar needed", async () => {
  for (const u of ["anki/", "cli-lab/"]) { const { ctx, p } = await open(u, 1897, 950); await p.evaluate(() => { const d = document.querySelector("#tracker input[type=number]"); d.value = 23; d.dispatchEvent(new Event("change", { bubbles: true })); }); await p.reload(); await p.waitForSelector("#stage .card");
    const t = await p.evaluate(() => document.querySelector("#stage .card").getBoundingClientRect().top); assert.ok(t < 190, `${u} opens with its card ${t} down`); await ctx.close(); }
  const a = await open("anki/", 1897, 950), n = await a.p.evaluate(() => CARDS.filter(c => { cur = c; flipped = true; render(); toCard(); return document.querySelector("#card").getBoundingClientRect().bottom > document.querySelector("#stage .rate").getBoundingClientRect().top + 32; }).map(c => c.q.slice(0, 40)));
  assert.ok(n.length <= 20, `${n.length} answers are taller than the window: ${n.join("; ")}`); await a.ctx.close();
  const c = await open("cli-lab/", 1897, 950), m = await c.p.evaluate(() => ITEMS.filter(i => { practice(i); return document.querySelector("#stage .card").getBoundingClientRect().bottom > innerHeight; }).map(i => i.id)); assert.deepEqual(m, []); await c.ctx.close();
});

test("the filters button is one line beside the mode buttons, and a wrapped line in a ? list stays in its column", async () => {
  for (const u of ["anki/", "cli-lab/"]) for (const [w, h] of SIZES) { const { ctx, p } = await open(u, w, h);
    const r = await p.evaluate(() => { const a = document.querySelector(".picker").getBoundingClientRect(), b = document.querySelector(".bar").getBoundingClientRect(); return { h: a.height, side: b.left > a.right && b.top < a.bottom, over: document.documentElement.scrollWidth - innerWidth }; }); assert.ok(r.h < 60 && r.side && r.over <= 0, `${u} ${w}: ${JSON.stringify(r)}`); await ctx.close(); }
  const { ctx, p } = await open("cli-lab/", 428, 926);
  const r = await p.evaluate(() => { practice(ITEMS.find(i => i.kind === "type" && i.p.endsWith("#") && !i.p.includes("("))); askHelp("show ?"); const l = [...document.querySelectorAll(".helpout .hl")].find(e => e.getBoundingClientRect().height > 30), g = document.createRange(), t = l.firstChild, c = l.textContent.match(/^ *\S+ +/)[0].length; g.setStart(t, c); g.setEnd(t, t.length); const rows = {}; for (const x of g.getClientRects()) { const y = Math.round(x.top); rows[y] = Math.min(rows[y] ?? 1e9, Math.round(x.left)); } return Object.values(rows); });   // the leftmost piece of each row: the space at a row's end is a piece of its own
  assert.ok(r.length > 1 && r.every(x => Math.abs(x - r[0]) < 3), JSON.stringify(r)); await ctx.close();
});

test("practice exams: Next is always in sight, and choosing or typing never moves the page, for every question", async () => {
  await Promise.all(SIZES.map(async ([w, h], k) => {
    const { ctx, p } = await open("exam.html", w, h);
    const r = await p.evaluate(async k => { const bad = {}, qs = Object.values(BY_ID); let n = 0; const m = document.querySelector("#exam");
      for (let i = k; i < qs.length; i += 3) { const q = qs[i], idx = a => a.map((_, j) => j); n++; pick = []; draft = null; term = null; view = "q";
        EX.current = { kind: "fmt", startedAt: Date.now(), used: 0, idx: 0, lab: {}, items: [{ id: q.id, order: q.subs ? q.subs.map(s => idx(s.o)) : q.o ? idx(q.o) : q.steps ? idx(q.steps) : q.right ? idx(q.right) : idx(q.b || []) }] };
        try { render(); } catch (e) { bad["does not draw"] = [q.id, e.message]; continue; }
        scrollTo(0, 0); const b = document.querySelector("#nextq").getBoundingClientRect(); if (b.bottom > innerHeight + 1) bad["Next hidden"] = [q.id, b.bottom];
        if (document.querySelector(".hero").getBoundingClientRect().height && innerWidth >= 1200) bad["the page title takes the question's room"] = q.id;
        const o = document.querySelector("#exam .opt:not([disabled])"); if (o) { scrollTo(0, 60); const y = scrollY; o.click(); if (Math.abs(scrollY - y) > 2) bad["choosing moves the page"] = [q.id, y, scrollY]; } }
      return { n, bad }; }, k);
    assert.ok(r.n > 100, `${r.n} questions`); assert.deepEqual(r.bad, {}, `${w} x ${h}`); await ctx.close();
  }));
});

test("moving to an answer with the Tab key never leaves it behind the pinned Next bar", async () => {
  const { ctx, p } = await open("exam.html", 1380, 500);
  await p.evaluate(() => { const q = EXAM_BANK.find(q => q.x && q.o.length >= 4); pick = []; draft = null; term = null; view = "q"; EX.current = { kind: "diag", startedAt: Date.now(), used: 0, idx: 0, lab: {}, items: [{ id: q.id, order: q.o.map((_, j) => j) }] }; render(); scrollTo(0, 0); });
  for (const o of await p.$$("#exam .opt")) { await o.evaluate(e => { scrollTo(0, 0); e.scrollIntoView({ block: "nearest" }); }); const r = await p.evaluate(e => ({ o: e.getBoundingClientRect().bottom, n: document.querySelector(".qnav").getBoundingClientRect().top }), o); assert.ok(r.o <= r.n + 1, JSON.stringify(r)); }
  await ctx.close();
});

test("on a wide screen the exhibit is beside its question, and the notes and the home page stand in columns", async () => {
  const { ctx, p } = await open("misses.html", 1897, 950);
  const beside = (a, b) => p.evaluate(([a, b]) => { const x = document.querySelector(a).getBoundingClientRect(), y = document.querySelector(b).getBoundingClientRect(); return y.left >= x.right - 1 && y.top < x.bottom; }, [a, b]);
  await p.evaluate(() => { for (const tp of MISS_TOPICS) { const q = fresh(tp); if (q && q.exhibit) { ses = [tp]; ses.results = []; at = 0; cur = { tp, q, order: q.opts.map((_, i) => i), hint: false, picks: [], sure: null }; break; } } view = "q"; render(); });
  assert.ok(await beside(".two .exhibit", ".two .mopts"), "misses");
  await p.goto(env.url + "day-29-first-hop-redundancy-protocols.html"); assert.ok(await beside("#notes>section:nth-of-type(1)", "#notes>section:nth-of-type(2)"), "notes"); assert.ok(await beside("#check .q:nth-of-type(2)", "#check .q:nth-of-type(3)"), "quiz");
  for (const u of await p.evaluate(async () => [...new DOMParser().parseFromString(await (await fetch("index.html")).text(), "text/html").querySelectorAll(".daylist a")].map(a => a.getAttribute("href")))) {
    await p.goto(env.url + u); const holes = await p.evaluate(() => { const W = document.querySelector(".wrap").getBoundingClientRect(), all = [...document.querySelectorAll("section")].filter(e => !e.parentElement.closest("section")).map(e => e.getBoundingClientRect()).filter(r => r.height); return all.filter(r => r.width < W.width * .6 && !all.some(q => q !== r && Math.abs(q.top - r.top) < 3)).length; });
    assert.equal(holes, 0, `${u}: a box with an empty half beside it`);
  }
  await p.goto(env.url); assert.ok(await beside("#today", ".v2"), "home"); assert.ok(await beside(".daylist li:nth-child(3)", ".daylist li:nth-child(4)"), "day list");
  await ctx.close();
});
