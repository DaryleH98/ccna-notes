/* Practice exams: the screens. The rules (picking questions, scoring, the readiness gate, the clock) are in coach.js. */
const EXAM_KEY = "ccna_exam_v1";
const SCEN = typeof SCENARIO_BANK !== "undefined" ? SCENARIO_BANK : [];
const FMT = typeof FORMAT_BANK !== "undefined" ? FORMAT_BANK : [];
const BY_ID = Object.fromEntries([...EXAM_BANK, ...SCEN, ...FMT].map(q => [q.id, q]));
const bankFor = kind => { const b = EXAMS[kind] && EXAMS[kind].bank; return b === "scenario" ? SCEN : b === "format" ? FMT : b === "ticket" ? FMT.filter(q => q.ticket) : EXAM_BANK; };
// pick: the options chosen on a multiple choice question; draft: the answer being built on the other formats; term: a lab's terminal
let EX = loadEx(), view = "home", pick = [], draft = null, term = null, tick = null;
function loadEx() {
  const ex = store(EXAM_KEY, {});
  ex.history = Array.isArray(ex.history) ? ex.history.filter(h => h && h.dom) : [];   // a damaged record never stops the page from opening
  ex.seen = ex.seen && typeof ex.seen === "object" ? ex.seen : {};
  // an exam in progress whose questions are no longer in the bank cannot be finished fairly: drop it
  if (ex.current && !(Array.isArray(ex.current.items) && ex.current.items.length && ex.current.items.every(i => BY_ID[i.id]))) ex.current = null;
  if (ex.current) clockRecover(ex.current);
  return ex;
}
const saveEx = () => put(EXAM_KEY, EX);
// another tab may have finished or started an exam since this page opened: read the saved record again before starting one,
// so its result is not written over; an exam in progress there opens instead of being replaced
const resumed = () => { EX = loadEx(); if (!EX.current) return false; view = "home"; render(); return true; };
addEventListener("storage", e => { if (e.key !== EXAM_KEY || EX.current || view !== "home") return; const ex = loadEx(); if (!ex.current) { EX = ex; render(); } });
/* practice has its own record: its scores never reach the readiness gate or the exam history. A mock reads only which questions were practiced, and when */
const PRACTICE_KEY = "ccna_practice_v1";
let PR = loadPr(), prRaw = localStorage.getItem(PRACTICE_KEY);
if (PR.cur && !PR.cur.left) view = "practice";   // closed in the middle: open where you stopped
function loadPr() {
  const p = store(PRACTICE_KEY, {}), obj = x => x && typeof x === "object" && !Array.isArray(x) ? x : {}, known = s => s && Array.isArray(s.items) && s.items.length && s.items.every(i => i && BY_ID[i.id] && Array.isArray(i.order)) ? { ...s, answers: obj(s.answers) } : null;
  const topics = (Array.isArray(p.topics) ? p.topics : []).filter(k => k === "all" || PRACTICE_TOPICS[k]), cur = known(p.cur);
  return { past: obj(p.past), topics: topics.length ? topics : ["all"], n: PRACTICE_SIZES.includes(p.n) ? p.n : 20, cur: cur && cur.items[cur.idx] ? cur : null, last: known(p.last) };
}
const savePr = () => { put(PRACTICE_KEY, PR); prRaw = localStorage.getItem(PRACTICE_KEY); };
// another tab went on with the practice: show its place instead of writing an older copy over it
function prFresh() {
  if (localStorage.getItem(PRACTICE_KEY) === prRaw) return true;
  PR = loadPr(); prRaw = localStorage.getItem(PRACTICE_KEY); pick = []; view = PR.cur && !PR.cur.left ? "practice" : "home"; render(); return false;
}
addEventListener("storage", e => { if (e.key === PRACTICE_KEY && !EX.current && view !== "result") prFresh(); });
const dayLink = d => `<a href="${DAYS[d][2]}.html">Day ${d} · ${esc(DAYS[d][0])}${STAR[d] ? " ★" : ""}</a>`;
// a scenario's topology, drawn above its exhibits
const topology = q => q.topo ? `<p class="exlabel">Topology</p>${exhibit(q.topo)}${q.x ? `<p class="exlabel">Exhibit</p>` : ""}` : "";
const exhibit = x => x ? `<div class="exwrap">${exhibitHTML(x, "exhibit")}</div><p class="swipe">Swipe the output sideways to see all of it →</p>` : "";
// on a wide screen what you read and where you answer stand side by side (.two in tools/study-path.js); elsewhere one below the other
const two = (a, b, cls = "") => a && b ? `<div class="two ${cls}"><div>${a}</div><div>${b}</div></div>` : a + b;
// an exhibit wider than the phone gets a fade at its right edge and a note, so the clue in the far columns is not missed
function markWide(root) {
  root.querySelectorAll(".exwrap").forEach(w => { const pre = w.firstElementChild, upd = () => w.classList.toggle("end", pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 2);
    w.classList.toggle("wide", pre.scrollWidth > pre.clientWidth + 2); pre.onscroll = upd; upd(); });
}
const domBars = r => `<div class="dbars">${Object.keys(WEIGHTS).map(d => { const x = r.dom[d]; return `<div class="dbar${x.total && x.pct < PASS.domain ? " low" : ""}"><div class="dl"><span>${DOMAIN_NAMES[d]}</span><b>${x.total ? x.pct + "%" : "–"}</b></div><div class="track"><i style="width:${x.pct}%"></i><s style="left:${PASS.domain}%"></s></div><span class="muted small">${x.right} of ${x.total} right · ${WEIGHTS[d]}% of the exam</span></div>`; }).join("")}</div>`;

function render() {
  stopTick();
  const m = $("exam");
  if (view === "result" && EX.last) return renderResult(m);
  if (EX.current) return renderQuestion(m);
  if (view === "practice" && PR.cur) return renderPractice(m);
  if (view === "practiced" && PR.last) return renderPracticed(m);
  renderHome(m);
}

/* ---------- home ---------- */
function renderHome(m) {
  const t = tracker(), g = gate(EX.history), mocks = EX.history.filter(h => h.kind === "mock");
  m.innerHTML = `<section class="gatebox ${g.met ? "met" : ""}"><h2>${g.met ? "Ready: book or keep your exam date" : "Readiness gate"}</h2>
    <p>Pass two full mocks in a row with <b>${PASS.overall}% or more overall</b> and <b>no domain under ${PASS.domain}%</b>. Cisco does not publish the pass mark; this leaves you margin.</p>
    <p class="muted">${mocks.length ? `Full mocks taken: ${mocks.length}. In a row at the bar: ${g.streak} of 2.` : "No full mock yet. Start with a diagnostic, then take a full mock when you are past about Day 40."}</p></section>
  ${practiceBox(t)}
  ${Object.entries(EXAMS).filter(([k]) => k !== "retake").map(([k, e]) => `<section class="examcard"><h2>${e.name}</h2><p>${e.about}</p>${k === "diag" ? `<p class="muted small">Covers Days 1 to ${t.done}, your course day${t.daySet ? "" : " (not set yet: set it on the home page)"}. Some questions are from the days' knowledge checks, so a day you just quizzed will feel easy.</p>` : e.bank === "scenario" ? `<p class="muted small">Not counted toward the readiness gate. Questions you have seen least come first, so three sittings cover the whole set.</p>` : e.bank === "ticket" ? `<p class="muted small">Not counted toward the readiness gate. Work it the way you would on the job: start at Layer 1 (show ip interface brief), then the VLANs and trunks, the routing table, and ACLs and NAT, following the packet.</p>` : e.bank === "format" ? `<p class="muted small">Not counted toward the readiness gate. A lab runs on the same simulator as the CLI lab: type the commands, check your work with show commands, and press Next when it meets the requirement.</p>` : `<p class="muted small">Questions you have not practiced come first, then the ones you practiced longest ago, so a mock tests what you know, not what you remember.</p>`}<button class="check" data-start="${k}">Start ${e.name.toLowerCase()}</button></section>`).join("")}
  <section><h2>Your results</h2>${EX.history.length ? `<table class="hist"><thead><tr><th>Date</th><th>Exam</th><th>Score</th><th>Weakest</th></tr></thead><tbody>${EX.history.slice().reverse().slice(0, 12).map(h => { const w = Object.entries(h.dom).filter(([, x]) => x.total).sort((a, b) => a[1].pct - b[1].pct)[0]; return `<tr><td>${new Date(h.at).toLocaleDateString(undefined, { year: "2-digit", month: "numeric", day: "numeric" })}</td><td>${EXAMS[h.kind].name}</td><td><b>${h.pct}%</b>${meetsBar(h) ? " ✓" : ""}</td><td>${w ? w[0] + ".0 · " + w[1].pct + "%" : ""}</td></tr>`; }).join("")}</tbody></table>${EX.last ? `<p><button class="linkbtn" id="lastres">Review your last exam</button></p>` : ""}` : `<p class="muted">No exams yet.</p>`}</section>
  <p class="muted small">These questions are written to v2.0's topics, but they are not Cisco's questions. Use the scores as a guide, not a prediction.</p>`;
  wirePractice(m);
  m.querySelectorAll("[data-start]").forEach(b => b.onclick = () => start(b.dataset.start));
  const lr = $("lastres"); if (lr) lr.onclick = () => { view = "result"; render(); };
}
function start(kind) {
  if (resumed()) return;
  const items = buildExam(bankFor(kind), kind, tracker().done, EX.seen, newRng(), FMT, kind === "mock" ? loadPr().past : null);
  if (!items.length) { alert("No questions for these days yet."); return; }
  EX.current = { kind, items, answers: {}, idx: 0, used: 0, runningSince: null, started: Date.now(), lab: {} };
  pick = []; draft = null; term = null; saveEx(); render(); scrollTo(0, 0);
}

/* ---------- practice by topic: the rules are in coach.js ---------- */
const topicNames = ks => ks.includes("all") ? `Days 1 to ${Math.max(1, tracker().done)}` : Object.keys(PRACTICE_TOPICS).filter(k => ks.includes(k)).map(k => PRACTICE_TOPICS[k][0]).join(", ");
const qCount = n => `${n} question${n === 1 ? "" : "s"}`;
function practiceBox(t) {
  const pool = practicePool(EXAM_BANK, PR.topics, t.done), missed = pool.filter(q => (PR.past[q.id] || {}).miss).length, unseen = pool.filter(q => !PR.past[q.id]).length, c = PR.cur;
  const chip = (attr, on, text) => `<button class="devbtn${on ? " on" : ""}" type="button" ${attr} aria-pressed="${on}">${text}</button>`;
  return `<section class="pracbox"><h2>Practice by topic</h2><p>No timer, and the explanation after each answer. Not counted toward the readiness gate or your exam results.</p>
    ${c ? `<div class="praccont"><p><b>${c.name}</b>: question ${c.idx + 1} of ${c.items.length}</p><button class="check" id="praccont" type="button">Continue practice</button></div>` : ""}
    <p class="exlabel">Topics</p><div class="devtabs" role="group" aria-label="Topics">${Object.entries(PRACTICE_TOPICS).map(([k, [n, a, b]]) => chip(`data-pt="${k}"`, PR.topics.includes(k), `${n} <span class="small">Days ${a} to ${b}</span>`)).join("")}${chip('data-pt="all"', PR.topics.includes("all"), `All days up to my course day <span class="small">Day ${t.done}</span>`)}</div>
    <p class="exlabel">Questions</p><div class="devtabs" role="group" aria-label="Number of questions">${PRACTICE_SIZES.map(n => chip(`data-pn="${n}"`, PR.n === n, n)).join("")}</div>
    <p id="pracsay" role="status">${pool.length < PR.n ? `<b>Only ${qCount(pool.length)} here, so you get ${pool.length}, not ${PR.n}.</b> ` : ""}${qCount(pool.length)}: ${missed} missed last time, ${unseen} not seen yet.</p>
    <button class="check${c ? " alt" : ""}" id="pracgo" type="button">Start practice</button></section>`;
}
function wirePractice(m) {
  const redraw = sel => { savePr(); renderHome(m); const b = m.querySelector(sel); if (b) b.focus({ preventScroll: true }); };
  m.querySelectorAll("[data-pt]").forEach(b => b.onclick = () => { if (!prFresh()) return;
    const k = b.dataset.pt, was = PR.topics.filter(x => x !== "all");
    PR.topics = k === "all" ? ["all"] : was.includes(k) ? was.filter(x => x !== k) : [...was, k];
    if (!PR.topics.length) PR.topics = ["all"];
    redraw(`[data-pt="${k}"]`); });
  m.querySelectorAll("[data-pn]").forEach(b => b.onclick = () => { if (!prFresh()) return; PR.n = +b.dataset.pn; redraw(`[data-pn="${PR.n}"]`); });
  $("pracgo").onclick = () => { if (!prFresh()) return;
    if (PR.cur && !confirm(`Start a new practice? You stopped at question ${PR.cur.idx + 1} of ${PR.cur.items.length} in the saved one. Your answers so far still count as seen or missed.`)) return;
    beginPractice(practicePick(practicePool(EXAM_BANK, PR.topics, tracker().done), PR.n, PR.past, newRng()), topicNames(PR.topics)); };
  const go = $("praccont"); if (go) go.onclick = () => { if (!prFresh()) return; PR.cur.left = false; savePr(); view = "practice"; render(); scrollTo(0, 0); };
}
const newRng = () => seededRng((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
function beginPractice(items, name) {
  if (!items.length) { alert("No questions for these days yet."); return; }
  if (resumed()) return;   // an exam started in another tab comes first
  PR.cur = { name, items, answers: {}, idx: 0, left: false }; pick = []; view = "practice"; savePr(); render(); scrollTo(0, 0);
}
// the question screen of the exams, without the clock; after the answer it shows what was right and why
function renderPractice(m) {
  stopTick();
  const c = PR.cur, it = c.items[c.idx], q = BY_ID[it.id], need = q.a.length, mine = c.answers[it.id], done = !!mine, right = done && marksFor(q, mine) === 1;
  const fb = done ? `<div class="pracfb ${right ? "right" : "wrong"}" id="pracfb" role="status"><p><b>${right ? "✓ Right" : "✗ Wrong"}</b></p>${whyHTML(q)}<p>${dayLink(q.day)}</p></div>` : "";
  m.innerHTML = `<section class="qcard practice"><div class="qmeta"><span>Question ${c.idx + 1} of ${c.items.length}</span><span>Practice</span></div>
    <div class="qprog"><i style="width:${c.idx / c.items.length * 100}%"></i></div>
    ${questionHTML(q, it, done ? mine : pick, done, fb)}
    <div class="qnav"><button class="linkbtn" id="endx">Leave</button><button class="check" id="nextq" ${done || pick.length === need ? "" : "disabled"}>${!done ? "Check answer" : c.idx + 1 === c.items.length ? "See your score" : "Next"}</button></div>
    ${keyHint(it)}<p class="muted small">${c.name}. Your place is saved when you leave or close the app.</p></section>`;
  if (!done) wirePicks(m, need, () => renderPractice(m));
  markWide(m);
  $("endx").onclick = () => { if (!prFresh()) return; c.left = true; pick = []; savePr(); view = "home"; render(); scrollTo(0, 0); };
  $("nextq").onclick = () => { if (!prFresh()) return;
    if (!done) { if (pick.length !== need) return;
      c.answers[it.id] = pick.slice(); pick = []; PR.past[it.id] = { miss: marksFor(q, c.answers[it.id]) ? 0 : 1, at: Date.now() }; savePr(); noteStudy();
      renderPractice(m);
      // Next in sight when it fits with the explanation; else right or wrong comes first
      for (const e of [$("nextq"), $("pracfb")]) e.scrollIntoView({ block: "nearest" });
      return; }
    c.idx++;
    if (c.idx >= c.items.length) { PR.last = { name: c.name, items: c.items, answers: c.answers }; PR.cur = null; view = "practiced"; }
    savePr(); render(); scrollTo(0, 0); };
}
function renderPracticed(m) {
  const { name, items, answers } = PR.last, s = practiceScore(items, answers, BY_ID), missed = items.filter(i => !marksFor(BY_ID[i.id], answers[i.id]));
  m.innerHTML = `<section class="score-hero"><p class="kicker">Practice · ${name}</p><h2>${s.pct}% <span class="muted">(${s.right} of ${s.total})</span></h2><p>Not counted toward the readiness gate or your exam results.</p>
    ${missed.length ? `<p><button class="check" id="pracmiss" type="button">Practice only the ${missed.length === 1 ? "question" : missed.length + " questions"} I missed</button></p>` : "<p>Nothing missed. Well done.</p>"}</section>
  <section><h2>By topic</h2><div class="dbars">${s.topics.map(t => `<div class="dbar"><div class="dl"><span>${t.name}</span><b>${t.pct}%</b></div><div class="track"><i style="width:${t.pct}%"></i></div><span class="muted small">${t.right} of ${t.total} right</span></div>`).join("")}</div></section>
  ${missed.length ? `<section><h2>Review: ${missed.length} missed</h2>${missed.map((i, k) => reviewMC(BY_ID[i.id], i, answers[i.id] || [], `${k + 1}. `)).join("")}</section>` : ""}
  <p><button class="check${missed.length ? " alt" : ""}" id="tohome">Back to practice exams</button></p>`;
  const b = $("pracmiss"); if (b) b.onclick = () => { if (!prFresh()) return; const rng = newRng(); beginPractice(shuffled(missed, rng).map(i => itemFor(BY_ID[i.id], rng)), name); };
  $("tohome").onclick = () => { view = "home"; render(); scrollTo(0, 0); };
  m.querySelectorAll("details.rev").forEach(d => d.addEventListener("toggle", () => markWide(d)));
}

/* ---------- what the exams and practice share: a question with its choices, and its explanation ---------- */
function questionHTML(q, it, chosen, done = false, after = "") {
  const cls = oi => done ? (q.a.includes(oi) ? " right" : chosen.includes(oi) ? " wrong" : "") : chosen.includes(oi) ? " picked" : "";
  const note = oi => done ? `${q.a.includes(oi) ? " ✓" : chosen.includes(oi) ? " ✗ your answer" : ""}${q.wo && q.wo[oi] ? `<span class="wo">${q.wo[oi]}</span>` : ""}` : "";
  return `<p class="qt">${q.q}${q.a.length > 1 ? ` <em>(Choose ${q.a.length}.)</em>` : ""}</p>${two(topology(q) + exhibit(q.x), `<div class="opts">${it.order.map((oi, k) => `<button class="opt${cls(oi)}" data-oi="${oi}" aria-pressed="${chosen.includes(oi)}"${done ? " disabled" : ""}><span class="key">${"ABCDEFG"[k]}</span><span>${q.o[oi]}${note(oi)}</span></button>`).join("")}</div>${after}`)}`;
}
const keyHint = it => `<p class="muted small keyhint">On a keyboard: A to ${"ABCDEFG"[it.order.length - 1]} or 1 to ${it.order.length} picks, Enter goes on.</p>`;
const whyHTML = q => `<p>${q.why}</p>${q.steps && q.steps.length ? `<p class="exlabel">How to work it</p><ol class="steps">${q.steps.map(s => `<li>${s}</li>`).join("")}</ol>` : ""}`;
function wirePicks(m, need, redraw) {
  m.querySelectorAll("[data-oi]").forEach(b => b.onclick = () => {
    const oi = +b.dataset.oi;
    if (need === 1) pick = [oi];
    else if (pick.includes(oi)) pick = pick.filter(x => x !== oi);
    else if (pick.length < need) pick = [...pick, oi];
    redraw();
  });
}
const reviewMC = (q, i, yours, lead, cls = "") => `<details class="rev${cls}"><summary>${lead}${q.q}</summary>${topology(q)}${exhibit(q.x)}<ul class="revopts">${i.order.map(oi => `<li class="${q.a.includes(oi) ? "right" : yours.includes(oi) ? "wrong" : ""}">${q.o[oi]}${q.a.includes(oi) ? " ✓" : yours.includes(oi) ? " ✗ your answer" : ""}${q.wo && q.wo[oi] ? `<span class="wo">${q.wo[oi]}</span>` : ""}</li>`).join("")}</ul>${yours.length ? "" : `<p class="muted small">Not answered.</p>`}${whyHTML(q)}<p>${dayLink(q.day)}</p></details>`;

/* ---------- a question: no feedback until the end, and no going back, as in the real exam ---------- */
function renderQuestion(m) {
  stopTick();   // redrawn on every tap: never leave an old timer running
  const c = EX.current, it = c.items[c.idx], q = BY_ID[it.id], spec = EXAMS[c.kind];
  if (q.type && q.type !== "mc") return renderFormat(m, c, it, q, spec);
  const need = q.a.length;
  clockStart(c, Date.now()); clockBeat(c, Date.now()); saveEx();
  m.innerHTML = `<section class="qcard"><div class="qmeta"><span>Question ${c.idx + 1} of ${c.items.length}</span><span class="clock" id="clock">${fmtClock(clockLeft(c, Date.now(), c.minutes || spec.minutes))}</span></div>
    <div class="qprog"><i style="width:${c.idx / c.items.length * 100}%"></i></div>
    ${questionHTML(q, it, pick)}
    <div class="qnav"><button class="linkbtn" id="endx">End exam</button><button class="check" id="nextq" ${pick.length === need ? "" : "disabled"}>${c.idx + 1 === c.items.length ? "Finish" : "Next"}</button></div>
    ${keyHint(it)}
    <p class="muted small">${spec.name}. No going back, as in the real exam. Your place is saved if you close the app; the clock stops while it is closed.</p></section>`;
  wirePicks(m, need, () => renderQuestion(m));
  markWide(m);
  $("nextq").onclick = () => { if (pick.length !== need) return; answer(c, it, pick.slice()); };
  wireExam(m, c, spec);
}
// record an answer and go on
function answer(c, it, ans) {
  c.answers[it.id] = ans; pick = []; draft = null; term = null; c.idx++;
  if (c.idx >= c.items.length) finish(); else { saveEx(); render(); scrollTo(0, 0); }
}
// End exam, and the clock: the same on every format
function wireExam(m, c, spec) {
  $("endx").onclick = () => { if (confirm(`End now? The ${c.items.length - Object.keys(c.answers).length} questions you have not answered count as wrong.`)) finish(); };
  tick = setInterval(() => {
    const now = Date.now(), left = clockLeft(c, now, c.minutes || spec.minutes), el = $("clock");
    if (el) { el.textContent = fmtClock(left); el.classList.toggle("low", left < 5 * 60000); }
    clockBeat(c, now);
    if (left <= 0) finish(); else if (now % 5000 < 1000) saveEx();
  }, 1000);
}
/* ---------- the exam's other formats: drag and drop, ordering, several questions on one output, and labs ---------- */
const TYPE_NAME = { match: "Drag and drop", order: "Put in order", simlet: "Several questions on one output", lab: "Lab", ticket: "Troubleshooting ticket" };
const typeName = q => TYPE_NAME[q.ticket ? "ticket" : q.type];
function renderFormat(m, c, it, q, spec) {
  stopTick(); c.lab = c.lab || {};
  clockStart(c, Date.now()); clockBeat(c, Date.now()); saveEx();
  if (!draft || draft.id !== it.id) draft = { id: it.id, v: q.type === "match" ? q.pairs.map(() => null) : q.type === "simlet" ? q.subs.map(() => []) : [] };
  let body = "", ready = false;
  if (q.type === "match") {
    // each item on the left takes one answer from the list (as you would drag it there); every answer is used once
    const used = new Set(draft.v.filter(v => v !== null));
    body = `<p class="muted small">Choose the matching answer for each item. Each answer is used once.</p><div class="matchq">${q.pairs.map((p, i) => `<label class="mrow"><span class="mleft">${esc(p[0])}</span><select data-mi="${i}" aria-label="Answer for ${esc(p[0])}"><option value="">Choose…</option>${it.order.map(j => `<option value="${j}" ${draft.v[i] === j ? "selected" : ""} ${used.has(j) && draft.v[i] !== j ? "disabled" : ""}>${esc(q.pairs[j][1])}</option>`).join("")}</select></label>`).join("")}</div>`;
    ready = draft.v.every(v => v !== null);
  } else if (q.type === "order") {
    // tap the steps in order; each tap adds the next step, and Clear starts again
    body = `<p class="muted small">Tap the steps in order, first step first.</p><ol class="ordered">${draft.v.map(j => `<li>${esc(q.steps[j])}</li>`).join("") || `<li class="muted">Nothing chosen yet</li>`}</ol>
      <div class="opts">${it.order.map((j, k) => `<button class="opt" data-st="${j}" ${draft.v.includes(j) ? "disabled" : ""}><span class="key">${"ABCDEFG"[k]}</span><span>${esc(q.steps[j])}</span></button>`).join("")}</div>
      <p><button class="linkbtn" id="ordclear" ${draft.v.length ? "" : "disabled"}>Clear and start again</button></p>`;
    ready = draft.v.length === q.steps.length;
  } else if (q.type === "simlet") {
    body = two(exhibit(q.x), `${q.subs.map((sq, si) => `<div class="simq"><p class="qt"><b>${si + 1}.</b> ${esc(sq.q)}</p><div class="opts">${it.order[si].map((oi, k) => `<button class="opt${draft.v[si].includes(oi) ? " picked" : ""}" data-si="${si}" data-so="${oi}" aria-pressed="${draft.v[si].includes(oi)}"><span class="key">${"ABCDEFG"[k]}</span><span>${esc(sq.o[oi])}</span></button>`).join("")}</div></div>`).join("")}`, "sim");
    ready = draft.v.every((v, si) => v.length === q.subs[si].a.length);
  } else if (q.type === "lab") {
    if (!term || term.id !== it.id) { term = LAB.terminal(q, c.lab[it.id] || []); term.id = it.id; term.log = (c.lab[it.id] || []).length ? [`(your ${c.lab[it.id].length} earlier lines were run again)`] : []; }
    body = two(`<p class="muted small">${q.ticket ? "The fault is already configured. Find it with show commands, fix it, then check that the symptom is gone. You are graded on the devices when you press Next." : "Configure the device in the terminal. Check your work with show commands; your answer is graded on the device when you press Next."}</p>
      ${netHTML(q)}`,
      `${term.multi ? `<div class="devtabs" role="group" aria-label="Device">${term.devs.map(k => `<button class="devbtn${k === term.active ? " on" : ""}" data-dev="${esc(k)}" aria-pressed="${k === term.active}">${esc(k)}</button>`).join("")}</div>` : ""}
      <div class="labterm"><pre class="termlog wl" id="termlog">${wrapLines(term.log.join("\n"))}</pre><label class="termrow"><span class="termp" id="termp">${esc(term.prompt())}</span><input id="termin" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Command"></label></div>
      <p><button class="linkbtn" id="labreset">Start this lab again</button></p>`, "labq");
    ready = true;
  }
  m.innerHTML = `<section class="qcard"><div class="qmeta"><span>Question ${c.idx + 1} of ${c.items.length}</span><span class="clock" id="clock">${fmtClock(clockLeft(c, Date.now(), c.minutes || spec.minutes))}</span></div>
    <div class="qprog"><i style="width:${c.idx / c.items.length * 100}%"></i></div>
    <p class="kicker">${typeName(q)}${q.type === "simlet" ? ` · ${q.subs.length} questions, each one mark` : ""}</p><p class="qt">${esc(q.q)}</p>${body}
    <div class="qnav"><button class="linkbtn" id="endx">End exam</button><button class="check" id="nextq" ${ready ? "" : "disabled"}>${c.idx + 1 === c.items.length ? "Finish" : "Next"}</button></div>
    <p class="muted small">${spec.name}. No going back, as in the real exam. Your place is saved if you close the app; the clock stops while it is closed.</p></section>`;
  markWide(m);
  m.querySelectorAll("[data-mi]").forEach(sel => sel.onchange = () => { draft.v[+sel.dataset.mi] = sel.value === "" ? null : +sel.value; renderFormat(m, c, it, q, spec); });
  m.querySelectorAll("[data-st]").forEach(b => b.onclick = () => { draft.v.push(+b.dataset.st); renderFormat(m, c, it, q, spec); });
  const clr = $("ordclear"); if (clr) clr.onclick = () => { draft.v = []; renderFormat(m, c, it, q, spec); };
  m.querySelectorAll("[data-si]").forEach(b => b.onclick = () => {
    const si = +b.dataset.si, oi = +b.dataset.so, need = q.subs[si].a.length, cur = draft.v[si];
    draft.v[si] = need === 1 ? [oi] : cur.includes(oi) ? cur.filter(x => x !== oi) : cur.length < need ? [...cur, oi] : cur;
    renderFormat(m, c, it, q, spec);
  });
  if (q.type === "lab") {
    const inp = $("termin"), log = $("termlog");
    // on a PC the log takes the height that is left, so the prompt is never behind the Next bar
    const fit = () => { if (!matchMedia("(hover:hover) and (pointer:fine)").matches) return; log.style.maxHeight = ""; const over = inp.getBoundingClientRect().bottom + 16 - $("nextq").getBoundingClientRect().top; if (over > 0) log.style.maxHeight = Math.max(120, log.clientHeight - over) + "px"; };
    fit();
    log.scrollTop = log.scrollHeight;
    inp.onkeydown = e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const line = inp.value; inp.value = "";
      const r = term.step(line);
      term.log.push(r.prompt + line, ...r.out);
      c.lab[it.id] = term.lines.slice(); saveEx();
      log.innerHTML = wrapLines(term.log.join("\n")); fit(); log.scrollTop = log.scrollHeight; $("termp").textContent = term.prompt();
    };
    m.querySelectorAll("[data-dev]").forEach(b => b.onclick = () => { term.use(b.dataset.dev); renderFormat(m, c, it, q, spec); });
    $("labreset").onclick = () => { if (!confirm("Start this lab again? What you typed is cleared.")) return; c.lab[it.id] = []; term = null; saveEx(); renderFormat(m, c, it, q, spec); };
    if (matchMedia("(pointer:fine)").matches) inp.focus();
  }
  $("nextq").onclick = () => {
    if (q.type === "lab") { const lines = (c.lab[it.id] || []).slice(); answer(c, it, { lines, pass: LAB.grade(q, lines) }); return; }
    if (!$("nextq").disabled) answer(c, it, draft.v.map(v => Array.isArray(v) ? v.slice() : v));
  };
  wireExam(m, c, spec);
}
// a lab's or ticket's network, drawn (topo.js); open while you work, so the devices and ports are in view
const netHTML = (q, open = true) => q.net && typeof TOPO !== "undefined" ? `<details class="topobox"${open ? " open" : ""}><summary>Topology</summary>${TOPO.topoSVG(q.net)}</details>` : "";
// a lab line as typed: on a ticket with several devices it says which one
const labLine = l => Array.isArray(l) ? `${l[0]}: ${l[1]}` : l;
// the review of one question in the other formats
function reviewFormat(q, it, ans) {
  const mark = ok => ok ? " ✓" : " ✗";
  if (q.type === "match") return `<ul class="revopts">${q.pairs.map((p, i) => { const mine = ans ? ans[i] : null, ok = mine === i;
    return `<li class="${ok ? "right" : "wrong"}"><b>${esc(p[0])}</b> → ${esc(p[1])}${ok ? " ✓" : `<span class="wo">Your answer: ${mine == null ? "none" : esc(q.pairs[mine][1])}</span>`}</li>`; }).join("")}</ul>`;
  if (q.type === "order") return `<p class="exlabel">The order</p><ol class="steps">${q.steps.map(st => `<li>${esc(st)}</li>`).join("")}</ol>${ans && ans.length ? `<p class="exlabel">Yours</p><ol class="steps">${ans.map((j, k) => `<li class="${j === k ? "right" : "wrong"}">${esc(q.steps[j])}${mark(j === k)}</li>`).join("")}</ol>` : `<p class="muted small">Not answered.</p>`}`;
  if (q.type === "simlet") return `${exhibit(q.x)}${q.subs.map((sq, si) => { const mine = (ans && ans[si]) || [];
    return `<p class="qt"><b>${si + 1}.</b> ${esc(sq.q)}${mark(sameAnswer(mine, sq.a))}</p><ul class="revopts">${it.order[si].map(oi => `<li class="${sq.a.includes(oi) ? "right" : mine.includes(oi) ? "wrong" : ""}">${esc(sq.o[oi])}${sq.a.includes(oi) ? " ✓" : mine.includes(oi) ? " ✗ your answer" : ""}</li>`).join("")}</ul><p>${esc(sq.why)}</p>`; }).join("")}`;
  if (q.type === "lab") { const pass = (ans && ans.pass) || q.checks.map(() => false), lines = (ans && ans.lines) || [];
    return `${netHTML(q, false)}<p class="exlabel">Checks on your device</p><ul class="revopts">${q.checks.map((ch, k) => `<li class="${pass[k] ? "right" : "wrong"}">${esc(ch.why)}${mark(pass[k])} <span class="wo">${esc(ch.show)}</span></li>`).join("")}</ul>
      ${q.pre && q.pre.length ? `<p class="exlabel">The fault that was configured</p>${exhibit(q.pre.map(([p, l]) => p + l).join("\n"))}` : ""}
      <p class="exlabel">What you typed</p>${exhibit(lines.length ? lines.map(labLine).join("\n") : "(nothing)")}<p class="exlabel">A model answer</p>${exhibit(q.sol.map(labLine).join("\n"))}`; }
  return "";
}
function finish() {
  stopTick();
  const c = EX.current; if (!c) return;
  clockStop(c, Date.now());
  // a lab on screen when the exam ends (time up, or End exam) is graded on what was typed so far
  const open = c.items[c.idx], oq = open && BY_ID[open.id];
  if (oq && oq.type === "lab" && !c.answers[open.id] && c.lab && (c.lab[open.id] || []).length) c.answers[open.id] = { lines: c.lab[open.id].slice(), pass: LAB.grade(oq, c.lab[open.id]) };
  const r = scoreExam(c.items, c.answers, BY_ID);
  const rec = { kind: c.kind, at: Date.now(), right: r.right, total: r.total, pct: r.pct, dom: r.dom, revisit: r.revisit, minutes: Math.round(clockUsed(c, Date.now()) / 60000) };
  EX.history.push(rec); if (EX.history.length > 60) EX.history = EX.history.slice(-60);
  c.items.forEach(i => EX.seen[i.id] = (EX.seen[i.id] || 0) + 1);
  EX.last = { rec, items: c.items, answers: c.answers };
  EX.current = null; view = "result"; pick = [];
  saveEx();
  if (typeof noteStudy === "function") noteStudy();
  render(); scrollTo(0, 0);
}

/* ---------- review an exam with Claude: the results as text, every missed question with its options and both answers ---------- */
const P = x => plainText(String(x == null ? "" : x));
const LETTERS = "ABCDEFG";
function questionText(q, it, ans, k) {
  const out = [`${k}. [Day ${q.day}${q.obj ? `, topic ${q.obj}` : ""}] ${q.type && q.type !== "mc" ? typeName(q) + ": " : ""}${P(q.q)}`];
  if (q.topo) out.push("Topology:", String(q.topo));
  if (q.x && q.type !== "simlet") out.push("Exhibit:", String(q.x));
  if (!q.type || q.type === "mc") {
    const mine = Array.isArray(ans) ? ans : [];
    it.order.forEach((oi, j) => out.push(`  ${LETTERS[j]}) ${P(q.o[oi])}`));
    const letters = arr => arr.map(oi => LETTERS[it.order.indexOf(oi)]).join(", ");
    out.push(`My answer: ${mine.length ? letters(mine) : "not answered"}. Correct: ${letters(q.a)}.`);
  } else if (q.type === "match") {
    q.pairs.forEach((p, i) => { const m = ans ? ans[i] : null; out.push(`  ${P(p[0])} -> correct: ${P(p[1])}; mine: ${m == null ? "none" : P(q.pairs[m][1])}${m === i ? " (right)" : ""}`); });
  } else if (q.type === "order") {
    out.push(`Correct order: ${q.steps.map(P).join(" > ")}`, `My order: ${ans && ans.length ? ans.map(j => P(q.steps[j])).join(" > ") : "not answered"}`);
  } else if (q.type === "simlet") {
    out.push("Exhibit:", String(q.x));
    q.subs.forEach((sq, si) => { const mine = (ans && ans[si]) || [], ord = it.order[si];
      out.push(`  ${si + 1}. ${P(sq.q)}`, ...ord.map((oi, j) => `     ${LETTERS[j]}) ${P(sq.o[oi])}`), `     My answer: ${mine.length ? mine.map(oi => LETTERS[ord.indexOf(oi)]).join(", ") : "not answered"}. Correct: ${sq.a.map(oi => LETTERS[ord.indexOf(oi)]).join(", ")}.${sameAnswer(mine, sq.a) ? " (right)" : ""}`, `     Why: ${P(sq.why)}`); });
  } else if (q.type === "lab") {
    const pass = (ans && ans.pass) || q.checks.map(() => false), lines = (ans && ans.lines) || [];
    if (q.pre && q.pre.length) out.push("Fault that was configured:", ...q.pre.map(([p, l]) => "  " + p + l));
    out.push("Checks on my device:", ...q.checks.map((ch, j) => `  ${pass[j] ? "PASS" : "FAIL"}: ${ch.why} (${ch.show})`), "What I typed:", ...(lines.length ? lines.map(l => "  " + labLine(l)) : ["  (nothing)"]), "A model answer:", ...q.sol.map(l => "  " + labLine(l)));
  }
  if (q.why) out.push(`Explanation: ${P(q.why)}`);
  return out.join("\n");
}
function examText(all) {
  const { rec, items, answers } = EX.last;
  const list = items.filter(i => BY_ID[i.id] && (all || marksFor(BY_ID[i.id], answers[i.id]) < marksOf(BY_ID[i.id])));
  const doms = Object.entries(rec.dom).filter(([, x]) => x.total).map(([d, x]) => `  ${DOMAIN_NAMES[d]}: ${x.right} of ${x.total} (${x.pct}%)`);
  return ["I'm studying for the CCNA 200-301 v2.0 exam. Act as a patient CCNA tutor and review this practice exam with me.", "",
    `${EXAMS[rec.kind].name}, ${new Date(rec.at).toLocaleString()}: ${rec.pct}% (${rec.right} of ${rec.total}). The bar I am aiming for is ${PASS.overall}% overall with every domain at ${PASS.domain}% or more.`,
    "By domain:", ...doms, "", all ? `All ${list.length} questions:` : `The ${list.length === 1 ? "question" : list.length + " questions"} I missed:`, "",
    list.map((i, k) => questionText(BY_ID[i.id], i, answers[i.id], k + 1)).join("\n\n"), "",
    "Go through the missed questions one at a time. For each: ask me first why I think I chose my answer, then point out the clue I missed, explain why the right answer is right and mine is wrong, and give me one similar question to try. Correct me clearly when I'm wrong.",
    "At the end, tell me what pattern you see in my mistakes (facts I did not know, or questions I misread), which days and topics to study next, and anything in these questions that is wrong or unclear for v2.0."].join("\n");
}
function downloadText(name, text) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}
/* ---------- results ---------- */
function renderResult(m) {
  const { rec, items, answers } = EX.last, g = gate(EX.history), ok = meetsBar(rec), scen = EXAMS[rec.kind] && ["scenario", "format", "ticket", "retake"].includes(EXAMS[rec.kind].bank);
  const missed = items.filter(i => BY_ID[i.id] && marksFor(BY_ID[i.id], answers[i.id]) < marksOf(BY_ID[i.id]));
  m.innerHTML = `<section class="score-hero ${ok ? "met" : ""}"><p class="kicker">${EXAMS[rec.kind].name} · ${new Date(rec.at).toLocaleString()}</p><h2>${rec.pct}% <span class="muted">(${rec.right} of ${rec.total})</span></h2>
    <p>${ok ? `At the bar: ${PASS.overall}%+ overall and every domain ${PASS.domain}%+.` : `Below the bar of ${PASS.overall}% overall with every domain at ${PASS.domain}% or more.`}${rec.kind === "mock" ? ` Full mocks at the bar in a row: <b>${g.streak} of 2</b>${g.met ? ". You are ready." : "."}` : ""}</p></section>
  <section><h2>By domain</h2>${domBars(rec)}</section>
  <section><h2>Days to revisit</h2>${rec.revisit.length ? `<ol class="revisit">${rec.revisit.slice(0, 10).map(r => `<li>${dayLink(r.day)} <span class="muted">${r.missed} missed</span></li>`).join("")}</ol><p class="muted small">Most missed first. Reread the notes, then redo that day's knowledge check.</p>` : `<p>Nothing missed. Well done.</p>`}</section>
  <section><h2>Review: ${missed.length} missed${scen ? ` of ${items.length}` : ""}</h2>${scen ? `<p class="muted small">Every question is here: the ones you got right too, with the method and a reason for each option.</p>` : ""}${(scen ? items.filter(i => BY_ID[i.id]) : missed).map((i, k) => { const q = BY_ID[i.id], yours = answers[i.id] || [], got = marksFor(q, answers[i.id]) === marksOf(q);
    if (q.type && q.type !== "mc") return `<details class="rev${scen ? (got ? " got" : " miss") : ""}"><summary>${k + 1}. ${scen ? (got ? "✓ " : "✗ ") : ""}<span class="muted">${typeName(q)}:</span> ${esc(q.q)}</summary>${reviewFormat(q, i, answers[i.id])}${q.why ? `<p>${esc(q.why)}</p>` : ""}<p>${dayLink(q.day)}</p></details>`;
    return reviewMC(q, i, yours, `${k + 1}. ${scen ? (got ? "✓ " : "✗ ") : ""}`, scen ? (got ? " got" : " miss") : ""); }).join("") || `<p class="muted">Nothing to review.</p>`}</section>
  ${missed.length ? `<section class="retakebox"><h2>Retake what you missed</h2><p class="muted small">The ${missed.length === 1 ? "question" : missed.length + " questions"} you missed, by v2.0 exam topic. A topic in a 25% domain costs more marks on the real exam than one in the 10% domain.</p>
    <ul class="topics">${missedTopics(missed).map(t => `<li><b>${esc(t.obj || DOMAIN_NAMES[t.dom])}</b>${t.obj && typeof OBJ !== "undefined" && OBJ[t.obj] ? ` ${esc(OBJ[t.obj])}` : ""} <span class="muted">· ${t.n} missed · ${esc(DOMAIN_NAMES[t.dom])}, ${WEIGHTS[t.dom]}% of the exam</span></li>`).join("")}</ul>
    <button class="check" id="retake" type="button">Retake the ${missed.length === 1 ? "question" : missed.length + " questions"} I missed</button><p class="muted small">Same questions, shuffled again, timed like the real exam. Not counted toward the readiness gate.</p></section>` : ""}
  <section class="askexam"><h2>Review it with Claude</h2><p class="muted small">Sends ${missed.length ? (missed.length === 1 ? "the question you missed" : `the ${missed.length} questions you missed`) : "your results"}, each with its options, your answer, the right one and the explanation, with instructions to tutor you through them. ${claudeShares() ? "Pick Claude in the share sheet." : "It is copied to your clipboard, ready to paste into a Claude chat."}</p>
    <div class="row"><button class="check" id="askexam" type="button">${claudeShares() ? "Review with Claude" : "Copy for Claude"}</button><button class="linkbtn" id="askall" type="button">Include every question</button><button class="linkbtn" id="dlexam" type="button">Download the results</button></div><div id="askmsg" hidden></div></section>
  <p><button class="check" id="tohome">Back to practice exams</button></p>`;
  $("tohome").onclick = () => { view = "home"; render(); scrollTo(0, 0); };
  const sendIt = all => { const text = examText(all), ok = sendToClaude(text), msg = $("askmsg"); msg.hidden = false;
    msg.innerHTML = `<p class="muted small">${copiedMsg(ok)}</p><details${ok ? "" : " open"}><summary>What it sends</summary><textarea readonly rows="10" style="width:100%;font:13px var(--mono)"></textarea></details>`;
    msg.querySelector("textarea").value = text; };
  $("askexam").onclick = () => sendIt(false);
  const rt = $("retake"); if (rt) rt.onclick = retake;
  $("askall").onclick = () => sendIt(true);
  $("dlexam").onclick = () => downloadText(`ccna-${rec.kind}-${fileDate(new Date(rec.at))}-${rec.pct}pct.txt`, examText(true));
  m.querySelectorAll("details.rev").forEach(d => d.addEventListener("toggle", () => markWide(d)));
}
// retake the questions missed in the exam on screen: the same questions, the choices shuffled again, with about the time the
// real exam gives (72 seconds a question, a little over 5 minutes a lab or ticket)
function retake() {
  const { items, answers } = EX.last, rng = seededRng((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
  const qs = items.map(i => BY_ID[i.id]).filter(q => q && marksFor(q, answers[q.id]) < marksOf(q));
  if (!qs.length || resumed()) return;
  const minutes = Math.max(5, Math.ceil(qs.reduce((t, q) => t + (q.type === "lab" ? 5.5 : q.type === "simlet" ? 1.2 * q.subs.length : 1.2), 0)));
  EX.current = { kind: "retake", items: shuffled(qs, rng).map(q => itemFor(q, rng)), answers: {}, idx: 0, used: 0, runningSince: null, started: Date.now(), lab: {}, minutes };
  pick = []; draft = null; term = null; view = "home"; saveEx(); render(); scrollTo(0, 0);
}
// the v2.0 topics the missed questions are on, most missed first, then the heavier domain
function missedTopics(missed) {
  const by = {};
  for (const i of missed) { const q = BY_ID[i.id], k = q.obj || String(q.dom); (by[k] = by[k] || { obj: q.obj, dom: q.dom, n: 0 }).n++; }
  return Object.values(by).sort((a, b) => b.n - a.n || WEIGHTS[b.dom] - WEIGHTS[a.dom] || String(a.obj).localeCompare(String(b.obj)));
}
const sameAnswer = (a, b) => a.length === b.length && a.every(x => b.includes(x));

// on a PC: A to G or 1 to 7 picks the option in that place, Enter goes on (only while a question is on screen)
document.addEventListener("keydown", e => {
  if (!(EX.current ? view !== "result" : view === "practice" && PR.cur) || e.ctrlKey || e.metaKey || e.altKey || (e.target.closest && e.target.closest("input,textarea,select"))) return;
  const k = e.key.toLowerCase(), opts = document.querySelectorAll("#exam [data-oi]");
  let i = "abcdefg".indexOf(k); if (i < 0 && /^[1-7]$/.test(k)) i = +k - 1;
  if (k.length === 1 && i >= 0 && i < opts.length) { e.preventDefault(); opts[i].click(); }
  else if (e.key === "Enter") { const b = $("nextq"); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
});
function stopTick() { if (tick) clearInterval(tick); tick = null; }
// the clock runs only while the exam is on screen
document.addEventListener("visibilitychange", () => { const c = EX.current; if (!c) return; if (document.hidden) { clockStop(c, Date.now()); saveEx(); } else if (view !== "result") { render(); } });
addEventListener("pagehide", () => { const c = EX.current; if (c) { clockStop(c, Date.now()); saveEx(); } });
render();
recoverAndRedraw([TRACK_KEY, EXAM_KEY, PRACTICE_KEY], () => { EX = loadEx(); PR = loadPr(); prRaw = localStorage.getItem(PRACTICE_KEY); render(); });
