// Study path, Today planner and practice exams: the rules in coach.js, the question bank, and the pages they produce.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const { load, ROOT } = require("../lib/load");
const plain = x => JSON.parse(JSON.stringify(x));
const ctx = load("", ["anki/core.js", "coach.js", "exam-bank.js"]);
const C = ctx.run(`({ WEIGHTS, PASS, EXAMS, SKIM, STAR, STAR_LABS, quotas, buildExam, scoreExam, meetsBar, gate, weakest, planToday, nextDays, dueCount, labDone,
  clockStart, clockStop, clockUsed, clockLeft, clockBeat, clockRecover, fmtClock, seededRng, DAYS, EXAM_BANK })`);
const BANK = plain(C.EXAM_BANK), BY_ID = Object.fromEntries(BANK.map(q => [q.id, q]));
const count = (items, f) => { const o = {}; items.forEach(i => { const k = f(i); o[k] = (o[k] || 0) + 1; }); return o; };
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

/* ---------- the question bank ---------- */
test("exam-bank.js is up to date with the day pages and CLI drills", () => {
  assert.equal(read("exam-bank.js"), require("../../tools/build-bank.js").text(), "run node tools/build-bank.js");
});

test("every bank question is complete and its answer is one of its options", () => {
  const bad = [], ids = new Set();
  for (const q of BANK) {
    if (ids.has(q.id)) bad.push(`duplicate id ${q.id}`); ids.add(q.id);
    if (!C.DAYS[q.day]) bad.push(`${q.id}: bad day`);
    if (!(q.dom >= 1 && q.dom <= 5) || String(q.dom) !== q.obj[0]) bad.push(`${q.id}: domain ${q.dom} vs topic ${q.obj}`);
    if (!q.q.trim() || !q.why.trim()) bad.push(`${q.id}: empty question or explanation`);
    if (q.o.length < 2 || new Set(q.o).size !== q.o.length) bad.push(`${q.id}: options`);
    if (!q.a.length || q.a.some(a => !(a >= 0 && a < q.o.length)) || new Set(q.a).size !== q.a.length) bad.push(`${q.id}: answer ${q.a}`);
    if (/<script|on\w+=/i.test(q.q + q.o.join("") + q.why)) bad.push(`${q.id}: script in content`);
    if (/\b(option|answer)\s+[A-E]\b|\([A-E]\)/.test(q.why)) bad.push(`${q.id}: explanation names an option by letter, but options are shuffled`);
  }
  assert.deepEqual(bad, []);
});

test("the bank can fill a full mock in every domain at least twice without repeats", () => {
  const have = count(BANK, q => q.dom);
  for (const [d, w] of Object.entries(C.WEIGHTS)) assert.ok(have[d] >= w * 2, `domain ${d}: ${have[d]} questions for ${w} a mock`);
});

/* ---------- picking an exam ---------- */
test("quotas follow the 25/25/20/20/10 weights exactly for a full mock", () => {
  assert.deepEqual(plain(C.quotas(100, { 1: 500, 2: 500, 3: 500, 4: 500, 5: 500 })), { 1: 25, 2: 25, 3: 20, 4: 20, 5: 10 });
});

test("quotas: any size adds up, stays within one of the exact share, and never asks for more than a domain has", () => {
  const rng = C.seededRng(3);
  for (let k = 0; k < 2000; k++) {
    const have = {}; for (let d = 1; d <= 5; d++) if (rng() < 0.85) have[d] = Math.floor(rng() * 60);
    const n = 1 + Math.floor(rng() * 120), q = plain(C.quotas(n, have)), total = Object.values(have).reduce((a, b) => a + b, 0);
    const sum = Object.values(q).reduce((a, b) => a + b, 0);
    assert.equal(sum, Math.min(n, total), JSON.stringify({ n, have, q }));
    for (const [d, v] of Object.entries(q)) assert.ok(v <= have[d] && v >= 0, JSON.stringify({ n, have, q }));
    const open = Object.keys(have).filter(d => have[d] > 0), w = open.reduce((s, d) => s + C.WEIGHTS[d], 0);
    if (open.every(d => have[d] >= n)) for (const d of open) assert.ok(Math.abs(q[d] - n * C.WEIGHTS[d] / w) < 1 + 1e-9, JSON.stringify({ n, have, q }));
  }
});

test("a full mock has 100 different questions, weighted by domain, with every option order a shuffle", () => {
  const ex = plain(C.buildExam(BANK, "mock", 68, {}, C.seededRng(1)));
  assert.equal(ex.length, 100); assert.equal(new Set(ex.map(i => i.id)).size, 100);
  assert.deepEqual(count(ex, i => BY_ID[i.id].dom), { 1: 25, 2: 25, 3: 20, 4: 20, 5: 10 });
  for (const i of ex) assert.deepEqual(i.order.slice().sort((a, b) => a - b), BY_ID[i.id].o.map((_, k) => k));
  assert.ok(ex.some(i => i.order.join() !== BY_ID[i.id].o.map((_, k) => k).join()), "options are actually shuffled");
});

test("the next mock prefers questions you have not seen", () => {
  const first = plain(C.buildExam(BANK, "mock", 68, {}, C.seededRng(1))), seen = {};
  first.forEach(i => seen[i.id] = 1);
  const second = plain(C.buildExam(BANK, "mock", 68, seen, C.seededRng(2)));
  assert.equal(second.filter(i => seen[i.id]).length, 0);
});

test("the diagnostic covers only Day 1 to the course day", () => {
  for (const done of [5, 17, 40, 68]) {
    const ex = plain(C.buildExam(BANK, "diag", done, {}, C.seededRng(done)));
    assert.ok(ex.every(i => BY_ID[i.id].day <= done), `done ${done}`);
    assert.equal(ex.length, Math.min(30, BANK.filter(q => q.day <= done).length));
  }
  assert.ok(C.buildExam(BANK, "diag", 0, {}, C.seededRng(1)).length > 0, "day 0 still gives a short diagnostic of Day 1");
});

/* ---------- scoring and the readiness gate ---------- */
const fake = (dom, ok, multi) => ({ id: `t${dom}-${Math.random()}`, day: { 1: 9, 2: 17, 3: 26, 4: 34, 5: 41 }[dom], dom, o: ["a", "b", "c", "d"], a: multi ? [0, 2] : [1], ok });
function scored(spec) {
  const qs = spec.map(([dom, ok, multi]) => fake(dom, ok, multi)), by = Object.fromEntries(qs.map(q => [q.id, q])), answers = {};
  qs.forEach(q => { if (q.ok === true) answers[q.id] = q.a.slice().reverse(); else if (q.ok === "partial") answers[q.id] = [q.a[0]]; else if (q.ok === false) answers[q.id] = [3]; });
  return plain(C.scoreExam(qs.map(q => ({ id: q.id })), answers, by));
}
test("scoring: Choose 2 is all or nothing, unanswered is wrong, domains and days to revisit add up", () => {
  const r = scored([[1, true], [1, true, true], [1, "partial", true], [2, false], [2, null], [3, true], [3, true], [5, true]]);
  assert.equal(r.right, 5); assert.equal(r.total, 8); assert.equal(r.pct, 63);
  assert.deepEqual(r.dom[1], { right: 2, total: 3, pct: 67 }); assert.deepEqual(r.dom[2], { right: 0, total: 2, pct: 0 }); assert.deepEqual(r.dom[4], { right: 0, total: 0, pct: 0 });
  assert.deepEqual(r.revisit, [{ day: 17, missed: 2 }, { day: 9, missed: 1 }]);
});

const result = (kind, pct, doms) => ({ kind, pct, dom: Object.fromEntries([1, 2, 3, 4, 5].map((d, i) => [d, { right: 0, total: 10, pct: doms[i] }])) });
test("the bar: 85% overall and no domain under 75%; an empty domain does not count against you", () => {
  assert.equal(C.meetsBar(result("mock", 85, [75, 80, 90, 90, 100])), true);
  assert.equal(C.meetsBar(result("mock", 84, [90, 90, 90, 90, 90])), false);
  assert.equal(C.meetsBar(result("mock", 90, [74, 95, 95, 95, 95])), false);
  const r = result("diag", 90, [90, 90, 90, 90, 0]); r.dom[5].total = 0; assert.equal(C.meetsBar(r), true);
});

test("the gate needs the last two full mocks at the bar; diagnostics do not count", () => {
  const good = result("mock", 90, [80, 80, 80, 80, 80]), bad = result("mock", 70, [60, 80, 80, 80, 80]), diag = result("diag", 99, [99, 99, 99, 99, 99]);
  assert.deepEqual(plain(C.gate([])), { met: false, streak: 0, mocks: 0 });
  assert.deepEqual(plain(C.gate([good])), { met: false, streak: 1, mocks: 1 });
  assert.deepEqual(plain(C.gate([bad, good, good])), { met: true, streak: 2, mocks: 3 });
  assert.deepEqual(plain(C.gate([good, good, bad])), { met: false, streak: 0, mocks: 3 });
  assert.deepEqual(plain(C.gate([good, diag, good])), { met: true, streak: 2, mocks: 2 });
  assert.deepEqual(plain(C.gate([diag, diag])), { met: false, streak: 0, mocks: 0 });
});

test("weakest domain: the lowest with at least 3 questions, with its days to revisit", () => {
  const h = { dom: { 1: { total: 10, pct: 80 }, 2: { total: 10, pct: 60 }, 3: { total: 2, pct: 0 }, 4: { total: 10, pct: 90 }, 5: { total: 0, pct: 0 } }, revisit: [{ day: 9, missed: 3 }, { day: 17, missed: 2 }, { day: 20, missed: 1 }] };
  assert.deepEqual(plain(C.weakest([h])), { dom: 2, pct: 60, days: [17, 20] });
  assert.equal(C.weakest([]), null);
});

/* ---------- the exam clock ---------- */
test("the clock counts only time on screen, and survives the app being killed", () => {
  const st = {};
  C.clockStart(st, 1000); C.clockStart(st, 5000);                // a second start changes nothing
  assert.equal(C.clockUsed(st, 61000), 60000);
  C.clockStop(st, 61000); assert.equal(C.clockUsed(st, 999999), 60000, "stopped: closed time does not count");
  C.clockStart(st, 100000); C.clockBeat(st, 130000);
  const killed = JSON.parse(JSON.stringify(st));                 // what was saved when the app was killed
  C.clockRecover(killed); assert.equal(killed.used, 90000); assert.equal(killed.runningSince, null);
  const noBeat = { used: 5, runningSince: 50 }; C.clockRecover(noBeat); assert.equal(noBeat.used, 5);
  assert.equal(C.clockLeft({ used: 999e6 }, 0, 120), 0);
  assert.equal(C.clockLeft({ used: 0 }, 0, 120), 7200000);
  assert.equal(C.fmtClock(7200000), "120:00"); assert.equal(C.fmtClock(61500), "1:02"); assert.equal(C.fmtClock(0), "0:00");
});

/* ---------- Today ---------- */
const plan = (budget, over = {}) => plain(C.planToday(budget, { done: 20, ankiDue: 12, cliDue: 3, labs: {}, history: [], now: Date.now(), ...over }));
test("Today: 15 minutes is reviews only, and says that counts", () => {
  const p = plan(15);
  assert.equal(p.length, 1); assert.equal(p[0].kind, "review"); assert.match(p[0].title, /12 Anki cards and 3 CLI drills due/); assert.match(p[0].note, /alone counts/);
  assert.match(plan(15, { ankiDue: 0, cliDue: 0, missDue: 0 })[0].title, /nothing due/);   /* missDue 0: the drill has nothing due either */
});

test("Today: the misses drill joins 45 minutes and 2 hours, and on 15 minutes only takes the place of an empty review", () => {
  const m = (b, x) => plan(b, x).filter(s => s.kind === "miss");
  assert.match(m(45, { missDue: 7 })[0].title, /7 topics due/); assert.equal(m(45, { missDue: 7 })[0].links[0][0], "misses.html");
  assert.match(m(120, { missDue: null })[0].title, /built from your own mistakes/, "never opened: offered");
  assert.equal(m(45, { missDue: 0 }).length, 0, "nothing due: left out");
  assert.equal(m(15, { missDue: 7 }).length, 0, "15 minutes with reviews due: reviews only");
  const q = plan(15, { ankiDue: 0, cliDue: 0, missDue: 1 });
  assert.equal(q.length, 1); assert.equal(q[0].kind, "miss"); assert.match(q[0].title, /1 topic due/); assert.equal(q[0].minutes, 15);
  assert.equal(plan(15, { ankiDue: 0, cliDue: 0, missDue: 0 })[0].kind, "review", "nothing anywhere: the Cram suggestion");
});

test("Today: 45 minutes adds the next course day, and a skim day brings the day after it", () => {
  assert.deepEqual(plan(45).filter(s => s.day).map(s => [s.kind, s.day]), [["day", 21]]);
  assert.deepEqual(plan(45, { done: 18 }).filter(s => s.day).map(s => [s.kind, s.day]), [["skim", 19], ["day", 20]]);
  assert.deepEqual(plan(45, { done: 45 }).filter(s => s.day).map(s => [s.kind, s.day]), [["skim", 46], ["skim", 47], ["day", 48]]);
  assert.ok(plan(45, { done: 68 }).some(s => s.kind === "exam"), "after Day 68 the plan is practice exams");
  assert.deepEqual(plain(C.nextDays(59)), [60, 61, 62]);
});

test("Today: 2 hours adds up to two labs you have reached and not done (must do first, then ★), and a diagnostic if none this week", () => {
  const labs = plan(120, { done: 18, labs: { 9: { 0: true, 1: true }, 11: { 0: true, 1: false } } }).filter(s => s.kind === "lab").map(s => s.day);
  assert.deepEqual(labs, [11, 17], "before Day 21 no must do lab is reached: the ★ labs not finished");
  assert.deepEqual(plan(120, { done: 23 }).filter(s => s.kind === "lab").map(s => s.day), [21, 22], "the must do labs reached come first");
  assert.ok(plan(120).some(s => s.kind === "exam"));
  assert.ok(!plan(120, { history: [{ at: Date.now() - 864e5, dom: {} }] }).some(s => s.kind === "exam"), "no nagging when you took one this week");
  assert.match(plan(120, { done: 5 }).find(s => s.kind === "lab").title, /latest course day/);
  assert.ok(!plan(120, { done: 0 }).some(s => s.kind === "lab"), "no lab before any course day");
  assert.equal(plan(120, { done: 68 }).filter(s => s.kind === "exam").length, 1, "after Day 68, one practice exam step, not two");
});

test("Today: a weak domain from your last exam is pointed out, with days to revisit", () => {
  const h = { at: Date.now(), dom: { 1: { total: 10, pct: 50 }, 2: { total: 10, pct: 90 }, 3: { total: 10, pct: 90 }, 4: { total: 10, pct: 90 }, 5: { total: 5, pct: 90 } }, revisit: [{ day: 9, missed: 4 }] };
  const w = plan(15, { history: [h] }).find(s => s.kind === "weak");
  assert.match(w.title, /Network Infrastructure and Connectivity at 50%/); assert.deepEqual(w.links.map(l => l[0]), ["day-09-switch-interfaces.html"]);
});

test("Today never tells you that you are behind", () => {
  for (const b of [15, 45, 120]) for (const done of [0, 17, 40, 68]) {
    const text = JSON.stringify(plan(b, { done, ankiDue: 500, cliDue: 300 }));
    assert.doesNotMatch(text, /\b(behind|overdue|late|missed|catch up|fail(ed)?)\b/i, `${b} min, day ${done}`);
  }
});

test("due counts and lab completion", () => {
  assert.equal(C.dueCount({ a: { due: 5 }, b: { due: 50 }, c: { due: 10 }, d: null, e: {} }, 10), 2);
  assert.equal(C.dueCount(undefined, 10), 0);
  assert.equal(C.labDone({}), false); assert.equal(C.labDone({ 0: true, 1: false }), false); assert.equal(C.labDone({ 0: true, 1: true }), true);
});

/* ---------- the study path data and pages ---------- */
test("skim days are exactly the days Cisco dropped, and ★ days are all on v2.0", () => {
  const bg = Object.keys(C.DAYS).map(Number).filter(d => C.DAYS[d][1] === "B");
  assert.deepEqual(Object.keys(C.SKIM).map(Number), bg);
  for (const d of Object.keys(C.STAR).map(Number)) assert.ok(!C.SKIM[d] && C.DAYS[d][1] !== "B", `★ day ${d}`);
  for (const d of C.STAR_LABS) assert.ok(!C.SKIM[d] && /<section class="lab" id="lab">/.test(read(C.DAYS[d][2] + ".html")), `weekend lab ${d}`);
  for (const [d, k] of Object.entries(C.SKIM)) for (const s of k.see) assert.ok(C.DAYS[s] && !C.SKIM[s], `skim ${d} points to ${s}`);
});

test("every day page shows exactly its ★, skim box and weekend lab tag", () => {
  const bad = [];
  for (const d of Object.keys(C.DAYS).map(Number)) {
    const s = read(C.DAYS[d][2] + ".html");
    if (/class="chip star"/.test(s) !== !!C.STAR[d]) bad.push(`day ${d}: ★`);
    if (/class="skimbox"/.test(s) !== !!C.SKIM[d]) bad.push(`day ${d}: skim box`);
    const lab = C.SKIM[d] && C.SKIM[d].lab, meta = (s.match(/<div class="labmeta">.*?<\/div>/) || [""])[0];   // a lab on a tested topic says so, on a dropped day too
    if (/Optional: not on v2\.0/.test(meta) !== (!!C.SKIM[d] && !lab && !!meta) || (lab && !meta.includes(`On v2.0: ${lab}`)) || (lab && /lab and knowledge check below are optional/.test(s))) bad.push(`day ${d}: lab label`);
    if (/class="wk">★ Weekend lab/.test(s) !== C.STAR_LABS.includes(d)) bad.push(`day ${d}: weekend lab`);
  }
  assert.deepEqual(Object.keys(C.SKIM).filter(d => C.SKIM[d].lab), ["46", "52"]);
  const idx = read("index.html");
  assert.equal((idx.match(/<span class="dt">[^<]+<!--path--><span class="badge star">★<\/span>/g) || []).length, Object.keys(C.STAR).length);
  assert.equal((idx.match(/<span class="badge skim">Skim · 10 min<\/span>/g) || []).length, Object.keys(C.SKIM).length);
  assert.deepEqual(bad, []);
});

test("the pages are exactly what the tools produce (nothing edited by hand, nothing stale)", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ccna-tools-"));
  fs.cpSync(ROOT, tmp, { recursive: true, filter: s => !/[\\/](\.git|node_modules)$/.test(s) });
  for (const t of ["study-path.js", "build-bank.js", "stamp.js"]) execFileSync("node", [path.join(tmp, "tools", t)], { stdio: "ignore" });
  const differ = [];
  for (const f of fs.readdirSync(ROOT).filter(f => /\.(html|js)$/.test(f))) if (fs.readFileSync(path.join(tmp, f), "utf8") !== read(f)) differ.push(f);
  fs.rmSync(tmp, { recursive: true, force: true });
  assert.deepEqual(differ, [], "run: node tools/study-path.js && node tools/build-bank.js && node tools/stamp.js");
});

test("cards deleted from the deck are never counted as due", () => {
  assert.equal(C.dueCount({ k63_1vs3rd4: { due: 1 }, k63_1x1f5hr: { due: 1 }, k1_abc: { due: 1 } }, 10), 1);
});

test("the lab tracker: tiers from the plan, the redo from blank 3 days and then 7 days after, and Today puts a due redo first", () => {
  const C = require("../../coach.js"), D = 864e5, t0 = new Date(2027, 0, 4, 21).getTime();
  assert.deepEqual(C.redosDue({ 21: { runs: [t0] } }, new Date(2027, 0, 7, 8).getTime()), [21], "done at 9 pm, due the morning of the third day");
  assert.equal(C.labTier(21), "must"); assert.equal(C.labTier(29), "once"); assert.equal(C.labTier(19), "skip"); assert.equal(C.labTier(5), "");
  assert.equal(C.labTier(19, { tier: "must" }), "must", "the learner can change the tier");
  assert.equal(C.nextRedo(21, {}), null, "not done yet: nothing to redo");
  assert.equal(C.nextRedo(21, { runs: [t0] }), new Date(2027, 0, 7, 4).getTime(), "first redo 3 days later, from 4 am");
  assert.equal(C.nextRedo(21, { runs: [t0, t0 + 3 * D] }), new Date(2027, 0, 14, 4).getTime(), "second 7 days after the first redo");
  assert.equal(C.nextRedo(21, { runs: [t0, t0 + 3 * D, t0 + 10 * D] }), null, "both redos done");
  assert.equal(C.nextRedo(29, { runs: [t0] }), null, "a do once lab is not redone");
  assert.deepEqual(C.redosDue({ 21: { runs: [t0] }, 22: { runs: [t0 - D] }, 29: { runs: [t0 - 9 * D] } }, t0 + 3 * D), [22, 21], "oldest due first; a do once lab never due");
  const steps = plan(120, { done: 30, labRuns: { 22: { runs: [t0 - 4 * D] } }, now: t0 });
  const kinds = steps.map(s => s.kind);
  assert.ok(kinds.indexOf("redo") >= 0 && kinds.indexOf("redo") < kinds.indexOf("day"), "the redo comes before new material");
  assert.match(steps.find(s => s.kind === "redo").title, /^Redo from blank: Day 22 lab/);
  assert.equal(steps.filter(s => s.kind === "lab").length, 1, "one redo and one new lab make the two labs of a 2 hour day");
  assert.ok(!plan(120, { done: 30, labRuns: { 21: { tier: "skip" } }, now: t0 }).some(s => s.day === 21 && s.kind === "lab"), "a lab marked Skip is not suggested");
  const short = plan(15, { done: 30, labRuns: { 22: { runs: [t0 - 4 * D] } }, now: t0 }).find(s => s.kind === "redo");
  assert.equal(short.minutes, 0, "on a 15 minute day the redo is only mentioned, for when there is time");
});
