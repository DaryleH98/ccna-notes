// Measures every piece of text on a page against the box around it, in the real pages, in every state they can be in.
// A box is the nearest element with a visible border or its own background. Used by tests/e2e/edges.test.js.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");

/* runs in the page: { n: pieces of text read, out: ["what | where | the text"] } */
function measure(root) {
  const out = [], seen = new Set(), rects = []; let n = 0;
  const vis = c => c && !/rgba\(.*, 0\)|transparent/.test(c), name = e => (String(e.className && e.className.baseVal === undefined ? e.className : "").trim().split(/\s+/)[0] || e.tagName.toLowerCase());
  const styles = new Map(), css = e => { let s = styles.get(e); if (!s) { const c = getComputedStyle(e); s = { d: c.display, bg: vis(c.backgroundColor), l: parseFloat(c.borderLeftWidth) > 0 && vis(c.borderLeftColor), r: parseFloat(c.borderRightWidth) > 0 && vis(c.borderRightColor), ox: c.overflowX, pos: c.position, ws: c.whiteSpace, hid: c.visibility === "hidden" || +c.opacity === 0 }; styles.set(e, s); } return s; };
  const up = (el, f) => { for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (f(e)) return e; return null; };
  const add = (why, p, box, t) => { const k = `${why} | ${name(p)} in ${box ? name(box) : "page"}`; if (!seen.has(k)) { seen.add(k); out.push(`${k} | ${t.trim().slice(0, 60)}`); } };
  const W = document.documentElement.clientWidth, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), g = document.createRange();
  while (w.nextNode()) {
    const t = w.currentNode, p = t.parentElement;
    if (!t.data.trim() || !p || p.closest("svg,select,script,style,title,noscript") || css(p).hid) continue;
    if (up(p, e => e.tagName === "DETAILS" && !e.open && !(p.closest("summary") && p.closest("summary").parentElement === e))) continue;   // in a closed section: measured where it is open
    let rs = [];
    // where spaces are kept, measure the words: a space hanging past a wrapped line's end is not text anyone sees
    if (/pre/.test(css(p).ws)) for (const m of t.data.matchAll(/\S+/g)) { g.setStart(t, m.index); g.setEnd(t, m.index + m[0].length); rs.push(...g.getClientRects()); }
    else { g.selectNodeContents(t); rs = [...g.getClientRects()]; }
    rs = rs.filter(r => r.width > 1 && r.height > 1); if (!rs.length) continue;
    // a short plain word cut over two lines ("Opti / c"): a heading in a column too narrow for it
    if (/^\s*[A-Za-z]{2,14}\s*$/.test(t.data) && rs.some(r => r.top >= rs[0].bottom - 2)) add("word cut in two", p, p.parentElement, t.data);
    // and every word in a table: a command in a column too narrow for it ("dhcl / ient") cannot be read
    else if (p.closest("td,th") && rs.length > 1) for (const m of t.data.matchAll(/(?<!\S)\(?[A-Za-z]{3,14}[),.;:"]?(?!\S)/g)) {   // a whole word; an address such as flash:image.bin has to break somewhere
       g.setStart(t, m.index); g.setEnd(t, m.index + m[0].length); const q = [...g.getClientRects()].filter(r => r.width > 1); if (q.some(r => r.top >= q[0].bottom - 2)) add("word cut in two", p, p.closest("td,th"), m[0] + " in " + t.data); }
    const l = Math.min(...rs.map(r => r.left)), r = Math.max(...rs.map(x => x.right)), top = Math.min(...rs.map(x => x.top)), b = Math.max(...rs.map(x => x.bottom));
    if (l < -2000) continue;   // moved off the page on purpose, for screen readers
    n++;
    const scroller = up(p, e => /auto|scroll/.test(css(e).ox) && e.scrollWidth > e.clientWidth + 1), box = up(p, e => { const s = css(e); return s.d !== "inline" && (s.bg || (s.l && s.r)); });
    if (!scroller && (r > W + 1 || l < -1)) add("past the screen", p, box, t.data);
    if (box) { const q = box.getBoundingClientRect(), own = box.contains(scroller) && box !== scroller;
      if (!scroller || !box.contains(scroller)) { if (l - q.left < (/^T[DH]$/.test(box.tagName) ? 2 : 4)) add("touches the left edge", p, box, t.data); if (q.right - r < 1.5) add("touches the right edge", p, box, t.data); }
      if (!own && !/auto|scroll/.test(getComputedStyle(box).overflowY) && (b - q.bottom > 2 || q.top - top > 2)) add("spills out above or below", p, box, t.data); }
    // text scrolled out of view inside a terminal is not on top of anything
    const vbox = up(p, e => { const o = getComputedStyle(e).overflowY; return /auto|scroll/.test(o) && e.scrollHeight > e.clientHeight + 1; }), v = vbox && vbox.getBoundingClientRect();
    if (!scroller && !up(p, e => /fixed|sticky|absolute/.test(css(e).pos))) for (const x of rs) if (!v || (x.top >= v.top - 1 && x.bottom <= v.bottom + 1)) rects.push([x.top, x.bottom, x.left, x.right, p, t.data]);
  }
  rects.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length && rects[j][0] < rects[i][1] - 5; j++) { const a = rects[i], b = rects[j];
    if (Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 3 && Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 5) add("overlaps other text", a[4], b[4], a[5]); }
  // two buttons one above the other need air between them: day chips once sat flush against the buttons over them
  const bt = [...root.querySelectorAll("button,label.btn,a.btn")].filter(b => !b.closest("table,pre,.cc,.ad,details:not([open])") && !up(b, e => css(e).pos === "sticky" && !e.matches(".two>div")) && !css(b).hid).map(b => [b, b.getBoundingClientRect()]).filter(([, r]) => r.width > 1 && r.height > 1 && r.bottom > 0);
  for (const [b, r] of bt) for (const [c, q] of bt) if (b !== c && !b.contains(c) && !c.contains(b) && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 4 && q.top >= r.top + 8 && q.top - r.bottom < 3 && q.top - r.bottom > -6) add("button against the button above it", c, b.parentElement, c.textContent);
  // inside a drawing: every label within the drawing, off the other labels, and not across the edge of a box
  for (const v of root.querySelectorAll("svg")) { if (up(v, e => e.tagName === "DETAILS" && !e.open)) continue; const q = v.getBoundingClientRect(); if (!q.width) continue;
    const ts = [...v.querySelectorAll("text")].filter(t => t.textContent.trim()).map(t => [t, t.getBoundingClientRect()]), bs = v.closest(".diag") ? [...v.querySelectorAll("rect")].map(b => b.getBoundingClientRect()) : [], where = v.closest("div,figure,details") || v;
    ts.forEach(([t, r], i) => { n++;
      if ([...t.textContent].length && (r.width < 1 || [...t.children].some(c => !(c instanceof SVGElement)))) add("a label that does not show", t, where, t.textContent);
      if (r.right > q.right + 1 || r.left < q.left - 1 || r.bottom > q.bottom + 2) add("cut off by the edge of its drawing", t, where, t.textContent);
      for (const [u, o] of ts.slice(i + 1)) if (Math.min(r.right, o.right) - Math.max(r.left, o.left) > 2 && Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top) > 5) add("label on another label", t, where, t.textContent + " / " + u.textContent);
      for (const b of bs) if (Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 4 && (r.left < b.left + 1 || r.right > b.right - 1)) add("label across the edge of a box", t, where, t.textContent); }); }
  const hidden = [...root.querySelectorAll("*")].filter(e => /auto|scroll/.test(css(e).ox) && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2).map(name);
  // words cut off at the edge: in output that scrolls sideways, only a table (columns lined up with spaces) may run past the edge
  for (const e of root.querySelectorAll("pre")) { if (e.classList.contains("wide") /* the notes say "Swipe sideways" under these */ || e.clientWidth < 1 || css(e).ox === "visible" || e.scrollWidth <= e.clientWidth + 2) continue; const R = e.getBoundingClientRect().left + e.clientWidth, w = document.createTreeWalker(e, 4), g = document.createRange(); let t;
    while ((t = w.nextNode())) { let at = 0; for (const l of t.data.split("\n")) { if (l.trim() && !/\S {2,}\S|-{4,}|^ {12,}\S|[\u2500-\u257f]/.test(e.textContent.split("\n").find(x => x.includes(l)) || l)) { g.setStart(t, at); g.setEnd(t, at + l.length); if (Math.max(...[...g.getClientRects()].map(x => x.right)) + e.scrollLeft > R + 2) add("words cut off at the edge", e, e.parentElement, l); } at += l.length + 1; } } }
  return { n, out, hidden };
}

/* every state of every page: job(p, url, [part, parts]) returns [[where, result], ...] */
const open = `document.querySelectorAll("details").forEach(d => { d.open = true; })`;
const pages = async (p, url, files) => { const all = []; for (const f of files) { await p.goto(url + f); await p.waitForLoadState("load"); await p.waitForTimeout(40); await p.evaluate(open); await p.waitForTimeout(20); all.push([f.slice(0, 28), await p.evaluate(() => __edges(document.body))]); } return all; };
const modes = async (p, app) => { const all = []; for (const id of await p.$$eval("button[id^=m-]", x => x.map(e => e.id))) { await p.evaluate(i => document.getElementById(i).click(), id); await p.evaluate(open); all.push([`${app} ${id}`, await p.evaluate(() => __edges(document.body))]); } return all; };
const JOBS = {
  notes: async (p, url, [i, m]) => pages(p, url, fs.readdirSync(ROOT).filter(f => /^day-.*html$/.test(f)).filter((f, j) => j % m === i)),
  home: async (p, url, [i]) => i ? [] : pages(p, url, fs.readdirSync(ROOT).filter(f => /html$/.test(f) && !/^day-/.test(f))),
  // every card: question, answer with every section open, and the outputs as the device prints them
  anki: async (p, url, [i, m]) => {
    await p.goto(url + "anki/"); await p.waitForSelector("#stage .card");
    const all = i ? [] : await modes(p, "anki"); await p.evaluate(() => setMode("study"));
    return all.concat(await p.evaluate(([i, m]) => CARDS.filter((c, j) => j % m === i).flatMap(c => {
      const st = document.getElementById("stage"), where = `day ${c.day} ${c.q.slice(0, 40)}`, res = []; cur = c; chart = false;
      flipped = false; render(); st.querySelectorAll("details").forEach(d => { d.open = true; }); res.push([where, __edges(st)]);
      flipped = true; render(); st.querySelectorAll("details").forEach(d => { d.open = true; }); res.push([where, __edges(st)]);
      const sw = st.querySelectorAll(".devex-sw input,.x-sw input"); if (sw.length) { sw.forEach(x => x.click()); res.push([where + " as printed", __edges(st)]); }
      if (c.sub) { chart = true; render(); res.push([where + " chart", __edges(st)]); chart = false; }
      return res; }), [i, m]));
  },
  // every drill: as it opens, after a wrong pick, and completed with every section open
  cli: async (p, url, [i, m]) => {
    await p.goto(url + "cli-lab/"); await p.waitForSelector("#stage .card");
    const all = i ? [] : await modes(p, "cli"); await p.evaluate(() => setMode("study"));
    return all.concat(await p.evaluate(([i, m]) => ITEMS.filter((c, j) => j % m === i).flatMap(it => {
      const st = document.getElementById("stage"), where = `day ${it.day} ${it.kind} ${String(it.task || it.q || it.f).slice(0, 34)}`, res = [], m = s => { st.querySelectorAll("details").forEach(d => { d.open = true; }); res.push([where + s, __edges(st)]); };
      ST.rounds = 1; queue = [it]; next(); m(" round 1"); ST.rounds = 0; queue = [it]; next(); m("");
      if (it.kind === "output") { run.pick = (it.c + 1) % it.o.length; render(); m(" wrong"); return res; }
      if (it.kind === "recall" && !typedNow(it)) { run.flipped = true; render(); m(" answer"); return res; }
      if (it.kind === "fault") { pickFault((it.c + 1) % it.o.length); m(" wrong"); }
      for (const [, ans] of steps(it)) submitLine(sampleOf(alts(ans)[0])); m(" done");
      return res; }), [i, m]));
  },
  // every question of every exam bank, picked and unpicked, then the full review of all of them answered wrong
  exam: async (p, url, [i]) => {
    if (i) return []; await p.goto(url + "exam.html"); await p.waitForSelector("[data-start]");
    return p.evaluate(() => { const res = [], el = document.getElementById("exam"), m = s => { el.querySelectorAll("details").forEach(d => { d.open = true; }); res.push([s, __edges(el)]); };
      for (const kind of ["mock", "fmt", "trouble"]) { EXAMS[kind].n = 5000; if (EXAMS[kind].formats) EXAMS[kind].formats = 0; view = "home"; start(kind);
        for (let k = 0; EX.current && k < 5000; k++) { const c = EX.current, it = c.items[c.idx], q = BY_ID[it.id]; m(`${kind} ${it.id}`);
          if (!q.type || q.type === "mc") { pick = it.order.slice(0, q.a.length); render(); m(`${kind} ${it.id} picked`); answer(c, it, pick.slice()); } else answer(c, it, null); }
        m(`${kind} result`); view = "home"; render(); m(`${kind} home after`); }
      // practice: every question with its explanation under it, then the score by topic
      PR.past = {}; beginPractice(EXAM_BANK.map(q => itemFor(q, Math.random)), "Days 1 to 68");
      for (let k = 0; PR.cur && k < 5000; k++) { const c = PR.cur, it = c.items[c.idx], q = BY_ID[it.id], wrong = it.order.filter(o => !q.a.includes(o)).concat(q.a).slice(0, q.a.length); c.answers[it.id] = wrong; render(); m(`practice ${it.id} answered`); c.idx++; if (c.idx === c.items.length) { PR.last = { name: c.name, items: c.items, answers: c.answers }; PR.cur = null; view = "practiced"; render(); m("practice result"); } }
      return res; });
  },
  // every misses topic, three fresh questions each: chosen with the hint open, then the result
  misses: async (p, url, [i]) => {
    if (i) return []; await p.goto(url + "misses.html"); await p.waitForSelector("#misses section");
    return p.evaluate(() => { const res = [], el = document.getElementById("misses"); ses = MISS_TOPICS.slice(); ses.results = [];
      MISS_TOPICS.forEach((tp, k) => { at = k; for (let j = 0; j < 3; j++) { const q = fresh(tp); if (!q) continue; cur = { tp, q, order: shuffleIdx(4), hint: true, picks: q.two ? [0, 1] : [0], sure: null }; view = "q"; render(); res.push([tp.id, __edges(el)]); cur.sure = true; view = "result"; render(); res.push([tp.id + " result", __edges(el)]); } });
      return res; });
  },
};
// the widest case, not today's: a date with two digits for month and day, and letters 2% wider, because another machine's
// font (GitHub's, an iPhone's) is never exactly this one's. Pages in the system's font (system-ui: Inter here, something
// else there), and the letters in drawings (before the app's own font has loaded), are drawn in DejaVu Sans, about the widest in use: 2% was a guess, and GitHub's font was wider than that.
const ready = async ctx => {
  await ctx.clock.setFixedTime(new Date("2026-12-28T12:00:00"));
  // .07em in a card's diagram: GitHub's machines drew its letters up to 5% wider than this one does
  await ctx.addInitScript(`window.__edges = ${measure}; (() => { const add = () => { const s = document.createElement("style"); s.textContent = '*{letter-spacing:.02em}.topo svg text{font-family:"DejaVu Sans",Verdana,sans-serif!important}.topo svg .t-port,.topo svg .t-note{font-family:"DejaVu Sans Mono",monospace!important}.diag svg text{font-family:"DejaVu Sans Mono",monospace!important;letter-spacing:.07em!important}body.wf{font-family:"DejaVu Sans",Verdana,sans-serif!important}'; document.documentElement.append(s); const wide = () => { if (/system-ui/.test(getComputedStyle(document.body).fontFamily)) document.body.classList.add("wf"); }; document.body ? wide() : addEventListener("DOMContentLoaded", wide, { capture: true, once: true }); }; document.documentElement ? add() : addEventListener("DOMContentLoaded", add); })()`);
};
// The sweep's tests for one screen size. One file per size: a file has 180 seconds on GitHub, and webkit needs about 65 a size.
function sweep(name, size, pc) {
  const test = require("node:test"), assert = require("node:assert/strict"), { setup } = require("./browser");
  let env;
  test.before(async () => { env = await setup(); });
  test.after(async () => { await env.close(); });
  // the fewest states each part must have looked at: a check that matched nothing proves nothing
  const FLOOR = { notes: 68, home: 3, misses: 150, exam: 1000, cli: 1500, anki: 2200 };
  // these may scroll sideways, because each shows that it does (an edge shadow, or the line "Swipe sideways")
  const SCROLLS = new Set(["wide", "term", "out", "exhibit", "devex-t"]);
  for (const job of Object.keys(JOBS)) {
    test(`${job}, ${pc ? "PC" : "phone"} ${name}: no text touches or leaves its box, runs off the screen or lies on other text`, async () => {
      const ctx = await env.phone({ viewport: size, ...(pc ? { isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined } : {}) }); await ready(ctx); const p = await ctx.newPage(); p.on("dialog", d => d.accept());
      const res = await JOBS[job](p, env.url, [0, 1]), bad = {};
      assert.ok(res.length >= FLOOR[job] && res.reduce((n, [, r]) => n + r.n, 0) > 400, `looked at ${res.length} states`);
      for (const [where, r] of res) { for (const o of r.out) { const k = o.split(" | ").slice(0, 2).join(" | "); bad[k] = bad[k] || `${where}: ${o.split(" | ")[2]}`; } for (const h of r.hidden) if (!SCROLLS.has(h)) bad[`scrolls sideways with nothing to say so | ${h}`] = where; }
      assert.deepEqual(bad, {});
      await ctx.close();
    });
  }
  return () => env;
}
module.exports = { JOBS, ready, sweep };
