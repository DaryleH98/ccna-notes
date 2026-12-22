/* Practice exams: the screens. The rules (picking questions, scoring, the readiness gate, the clock) are in coach.js. */
const EXAM_KEY = "ccna_exam_v1";
const SCEN = typeof SCENARIO_BANK !== "undefined" ? SCENARIO_BANK : [];
const BY_ID = Object.fromEntries([...EXAM_BANK, ...SCEN].map(q => [q.id, q]));
const bankFor = kind => EXAMS[kind] && EXAMS[kind].bank === "scenario" ? SCEN : EXAM_BANK;
let EX = loadEx(), view = "home", pick = [], tick = null;
function loadEx() {
  const ex = store(EXAM_KEY, {});
  ex.history = Array.isArray(ex.history) ? ex.history : []; ex.seen = ex.seen && typeof ex.seen === "object" ? ex.seen : {};
  // an exam in progress whose questions are no longer in the bank cannot be finished fairly: drop it
  if (ex.current && !(Array.isArray(ex.current.items) && ex.current.items.length && ex.current.items.every(i => BY_ID[i.id]))) ex.current = null;
  if (ex.current) clockRecover(ex.current);
  return ex;
}
const saveEx = () => put(EXAM_KEY, EX);
const dayLink = d => `<a href="${DAYS[d][2]}.html">Day ${d} · ${esc(DAYS[d][0])}${STAR[d] ? " ★" : ""}</a>`;
// a scenario's topology, drawn above its exhibits
const topology = q => q.topo ? `<p class="exlabel">Topology</p>${exhibit(q.topo)}${q.x ? `<p class="exlabel">Exhibit</p>` : ""}` : "";
const exhibit = x => x ? `<div class="exwrap"><pre class="exhibit">${esc(x)}</pre></div><p class="swipe">Swipe the output sideways to see all of it →</p>` : "";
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
  renderHome(m);
}

/* ---------- home ---------- */
function renderHome(m) {
  const t = tracker(), g = gate(EX.history), mocks = EX.history.filter(h => h.kind === "mock");
  m.innerHTML = `<section class="gatebox ${g.met ? "met" : ""}"><h2>${g.met ? "Ready: book or keep your exam date" : "Readiness gate"}</h2>
    <p>Pass two full mocks in a row with <b>${PASS.overall}% or more overall</b> and <b>no domain under ${PASS.domain}%</b>. Cisco does not publish the pass mark; this leaves you margin.</p>
    <p class="muted">${mocks.length ? `Full mocks taken: ${mocks.length}. In a row at the bar: ${g.streak} of 2.` : "No full mock yet. Start with a diagnostic, then take a full mock when you are past about Day 40."}</p></section>
  ${Object.entries(EXAMS).map(([k, e]) => `<section class="examcard"><h2>${e.name}</h2><p>${e.about}</p>${k === "diag" ? `<p class="muted small">Covers Days 1 to ${t.done}, your course day${t.daySet ? "" : " (not set yet: set it on the home page)"}. Some questions are from the days' knowledge checks, so a day you just quizzed will feel easy.</p>` : e.bank === "scenario" ? `<p class="muted small">Not counted toward the readiness gate. Questions you have seen least come first, so three sittings cover the whole set.</p>` : `<p class="muted small">Questions you have seen least come first, so each mock is different.</p>`}<button class="check" data-start="${k}">Start ${e.name.toLowerCase()}</button></section>`).join("")}
  <section><h2>Your results</h2>${EX.history.length ? `<table class="hist"><thead><tr><th>Date</th><th>Exam</th><th>Score</th><th>Weakest</th></tr></thead><tbody>${EX.history.slice().reverse().slice(0, 12).map(h => { const w = Object.entries(h.dom).filter(([, x]) => x.total).sort((a, b) => a[1].pct - b[1].pct)[0]; return `<tr><td>${new Date(h.at).toLocaleDateString()}</td><td>${EXAMS[h.kind].name}</td><td><b>${h.pct}%</b>${meetsBar(h) ? " ✓" : ""}</td><td>${w ? w[0] + ".0 · " + w[1].pct + "%" : ""}</td></tr>`; }).join("")}</tbody></table>${EX.last ? `<p><button class="linkbtn" id="lastres">Review your last exam</button></p>` : ""}` : `<p class="muted">No exams yet.</p>`}</section>
  <p class="muted small">These questions are written to v2.0's topics, but they are not Cisco's questions. Use the scores as a guide, not a prediction.</p>`;
  m.querySelectorAll("[data-start]").forEach(b => b.onclick = () => start(b.dataset.start));
  const lr = $("lastres"); if (lr) lr.onclick = () => { view = "result"; render(); };
}
function start(kind) {
  const items = buildExam(bankFor(kind), kind, tracker().done, EX.seen, seededRng((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0));
  if (!items.length) { alert("No questions for these days yet."); return; }
  EX.current = { kind, items, answers: {}, idx: 0, used: 0, runningSince: null, started: Date.now() };
  pick = []; saveEx(); render(); scrollTo(0, 0);
}

/* ---------- a question: no feedback until the end, and no going back, as in the real exam ---------- */
function renderQuestion(m) {
  stopTick();   // redrawn on every tap: never leave an old timer running
  const c = EX.current, it = c.items[c.idx], q = BY_ID[it.id], need = q.a.length, spec = EXAMS[c.kind];
  clockStart(c, Date.now()); clockBeat(c, Date.now()); saveEx();
  m.innerHTML = `<section class="qcard"><div class="qmeta"><span>Question ${c.idx + 1} of ${c.items.length}</span><span class="clock" id="clock">${fmtClock(clockLeft(c, Date.now(), spec.minutes))}</span></div>
    <div class="qprog"><i style="width:${c.idx / c.items.length * 100}%"></i></div>
    <p class="qt">${q.q}${need > 1 ? ` <em>(Choose ${need}.)</em>` : ""}</p>${topology(q)}${exhibit(q.x)}
    <div class="opts">${it.order.map((oi, k) => `<button class="opt${pick.includes(oi) ? " picked" : ""}" data-oi="${oi}" aria-pressed="${pick.includes(oi)}"><span class="key">${"ABCDEFG"[k]}</span><span>${q.o[oi]}</span></button>`).join("")}</div>
    <div class="qnav"><button class="linkbtn" id="endx">End exam</button><button class="check" id="nextq" ${pick.length === need ? "" : "disabled"}>${c.idx + 1 === c.items.length ? "Finish" : "Next"}</button></div>
    <p class="muted small keyhint">On a keyboard: A to ${"ABCDEFG"[it.order.length - 1]} or 1 to ${it.order.length} picks, Enter goes on.</p>
    <p class="muted small">${spec.name}. No going back, as in the real exam. Your place is saved if you close the app; the clock stops while it is closed.</p></section>`;
  m.querySelectorAll("[data-oi]").forEach(b => b.onclick = () => {
    const oi = +b.dataset.oi;
    if (need === 1) pick = [oi];
    else if (pick.includes(oi)) pick = pick.filter(x => x !== oi);
    else if (pick.length < need) pick = [...pick, oi];
    renderQuestion(m);
  });
  markWide(m);
  $("nextq").onclick = () => { if (pick.length !== need) return; c.answers[it.id] = pick.slice(); pick = []; c.idx++; if (c.idx >= c.items.length) finish(); else { saveEx(); render(); scrollTo(0, 0); } };
  $("endx").onclick = () => { if (confirm(`End now? The ${c.items.length - Object.keys(c.answers).length} questions you have not answered count as wrong.`)) finish(); };
  tick = setInterval(() => {
    const now = Date.now(), left = clockLeft(c, now, spec.minutes), el = $("clock");
    if (el) { el.textContent = fmtClock(left); el.classList.toggle("low", left < 5 * 60000); }
    clockBeat(c, now);
    if (left <= 0) finish(); else if (now % 5000 < 1000) saveEx();
  }, 1000);
}
function finish() {
  stopTick();
  const c = EX.current; if (!c) return;
  clockStop(c, Date.now());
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

/* ---------- results ---------- */
function renderResult(m) {
  const { rec, items, answers } = EX.last, g = gate(EX.history), ok = meetsBar(rec), scen = EXAMS[rec.kind] && EXAMS[rec.kind].bank === "scenario";
  const missed = items.filter(i => BY_ID[i.id] && !sameAnswer(answers[i.id] || [], BY_ID[i.id].a));
  m.innerHTML = `<section class="score-hero ${ok ? "met" : ""}"><p class="kicker">${EXAMS[rec.kind].name} · ${new Date(rec.at).toLocaleString()}</p><h2>${rec.pct}% <span class="muted">(${rec.right} of ${rec.total})</span></h2>
    <p>${ok ? `At the bar: ${PASS.overall}%+ overall and every domain ${PASS.domain}%+.` : `Below the bar of ${PASS.overall}% overall with every domain at ${PASS.domain}% or more.`}${rec.kind === "mock" ? ` Full mocks at the bar in a row: <b>${g.streak} of 2</b>${g.met ? ". You are ready." : "."}` : ""}</p></section>
  <section><h2>By domain</h2>${domBars(rec)}</section>
  <section><h2>Days to revisit</h2>${rec.revisit.length ? `<ol class="revisit">${rec.revisit.slice(0, 10).map(r => `<li>${dayLink(r.day)} <span class="muted">${r.missed} missed</span></li>`).join("")}</ol><p class="muted small">Most missed first. Reread the notes, then redo that day's knowledge check.</p>` : `<p>Nothing missed. Well done.</p>`}</section>
  <section><h2>Review: ${missed.length} missed${scen ? ` of ${items.length}` : ""}</h2>${scen ? `<p class="muted small">Every question is here: the ones you got right too, with the method and a reason for each option.</p>` : ""}${(scen ? items : missed).map((i, k) => { const q = BY_ID[i.id], yours = answers[i.id] || [], got = sameAnswer(yours, q.a);
    return `<details class="rev${scen ? (got ? " got" : " miss") : ""}"><summary>${k + 1}. ${scen ? (got ? "✓ " : "✗ ") : ""}${q.q}</summary>${topology(q)}${exhibit(q.x)}<ul class="revopts">${i.order.map(oi => `<li class="${q.a.includes(oi) ? "right" : yours.includes(oi) ? "wrong" : ""}">${q.o[oi]}${q.a.includes(oi) ? " ✓" : yours.includes(oi) ? " ✗ your answer" : ""}${q.wo && q.wo[oi] ? `<span class="wo">${q.wo[oi]}</span>` : ""}</li>`).join("")}</ul>${yours.length ? "" : `<p class="muted small">Not answered.</p>`}<p>${q.why}</p>${q.steps && q.steps.length ? `<p class="exlabel">How to work it</p><ol class="steps">${q.steps.map(s => `<li>${s}</li>`).join("")}</ol>` : ""}<p>${dayLink(q.day)}</p></details>`; }).join("") || `<p class="muted">Nothing to review.</p>`}</section>
  <p><button class="check" id="tohome">Back to practice exams</button></p>`;
  $("tohome").onclick = () => { view = "home"; render(); scrollTo(0, 0); };
  m.querySelectorAll("details.rev").forEach(d => d.addEventListener("toggle", () => markWide(d)));
}
const sameAnswer = (a, b) => a.length === b.length && a.every(x => b.includes(x));

// on a PC: A to G or 1 to 7 picks the option in that place, Enter goes on (only while a question is on screen)
document.addEventListener("keydown", e => {
  if (!EX.current || view === "result" || e.ctrlKey || e.metaKey || e.altKey || (e.target.closest && e.target.closest("input,textarea,select"))) return;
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
recoverAndRedraw([TRACK_KEY, EXAM_KEY], () => { EX = loadEx(); render(); });
