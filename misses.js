/* The misses drill page (misses.html): a session of up to 15 topics from the learner's own misses, one question at a
   time. Two hints behind taps (the method, then the first step with this question's numbers), answer, Sure or Guess, then the
   result: why your pick was wrong, the full working, and the mistake behind each other option.
   Questions come from misses-bank.js (fresh values every time), the schedule from MISS_SCHED there. Saved under
   ccna_misses_v1, which Back up everything includes; nothing else is touched. */
const MKEY = "ccna_misses_v1";
const MS = store(MKEY, {});
// a damaged record (a topic with no history list) is dropped, so it cannot stop the page
function tidy() { MS.t = MS.t || {}; MS.used = MS.used || {}; for (const id in MS.t) if (!MS.t[id] || !Array.isArray(MS.t[id].hist)) delete MS.t[id]; for (const id in MS.used) if (!Array.isArray(MS.used[id])) delete MS.used[id]; }
tidy();
const msave = () => put(MKEY, MS), mpull = follow(MKEY, MS, () => { if (view === "home") render(); });
// the topic ids, for the home page's due count (it does not load the questions)
const IDS = MISS_TOPICS.map(t => t.id);
if (JSON.stringify(MS.ids) !== JSON.stringify(IDS)) { MS.ids = IDS; msave(); }
const BYID = Object.fromEntries(MISS_TOPICS.map(t => [t.id, t]));
const LETTERS = "abcd";
// text from the bank: plain text with commands in backticks
const fmt = s => esc(s).replace(/`([^`]+)`/g, (m, c) => `<code>${c}</code>`);
let view = "home", ses = [], at = 0, cur = null;   // cur: { tp, q, order, hint, picks, sure }

// a short fingerprint of a question's values (FNV 1a, base 36): keeps the record small, and a clash only lets a repeat through
const fp = k => { let h = 2166136261; for (const c of String(k)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
// records from the first version kept whole keys: turn them into fingerprints so they still count and take less room
{ let changed = false; for (const id in MS.used) { const u = MS.used[id].map(k => /^[0-9a-z]{1,7}$/.test(k) ? k : fp(k)); if (u.join() !== MS.used[id].join()) { MS.used[id] = u; changed = true; } } if (changed) msave(); }
// a fresh question for a topic: values not used before (the last 300 are remembered); if every try was used, the oldest goes
function fresh(tp) {
  const used = MS.used[tp.id] = MS.used[tp.id] || [];
  let q = null;
  for (let k = 0; k < 60; k++) { const x = tp.gen(Math.random); if (!x) continue; q = x; if (!used.includes(fp(x.key))) break; }
  if (!q) return null;
  used.push(fp(q.key)); if (used.length > 300) used.splice(0, used.length - 300);
  return q;
}
function next() {
  while (at < ses.length) { const tp = ses[at], q = fresh(tp); if (q) { cur = { tp, q, order: shuffleIdx(4), hint: 0, picks: [], sure: null }; view = "q"; return render(); } at++; }
  view = "done"; render();
}
const shuffleIdx = n => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function start(extra) {
  const now = Date.now();
  ses = extra ? MISS_TOPICS.filter(t => !MISS_SCHED.mastered(MS.t[t.id])).sort((a, b) => a.pri - b.pri || Math.random() - 0.5).slice(0, 15) : MISS_SCHED.session(MISS_TOPICS, MS.t, now, 15);
  at = 0; ses.results = []; next();
}

/* ---------- the dashboard ---------- */
function stats() {
  const all = Object.entries(MS.t).flatMap(([id, e]) => (BYID[id] ? e.hist.map(h => ({ ...h, id, dom: BYID[id].dom })) : []));
  const pct = l => l.length ? Math.round(100 * l.filter(h => h.ok).length / l.length) : null;
  const dom = [1, 2, 3, 4, 5].map(d => ({ d, n: all.filter(h => h.dom === d).length, pct: pct(all.filter(h => h.dom === d)), topics: MISS_TOPICS.filter(t => t.dom === d).length }));
  const cold = all.filter(h => !h.hint), sure = all.filter(h => !h.hint && h.sure);
  // weakest by clean accuracy (right, no hint, answered Sure): a topic right only with help is still weak
  const cleanPct = h => h.length ? Math.round(100 * h.filter(MISS_SCHED.clean).length / h.length) : null;
  const per = MISS_TOPICS.map(t => { const e = MS.t[t.id], h = e ? e.hist : []; return { t, n: h.length, pct: pct(h), clean: cleanPct(h), last: h.length ? h[h.length - 1].at : null, due: e && e.due, mastered: MISS_SCHED.mastered(e) }; });
  const weak = per.filter(x => x.n && x.clean < 100).sort((a, b) => a.clean - b.clean || b.n - a.n).slice(0, 5);
  return { n: all.length, pct: pct(all), cold: pct(cold), coldN: cold.length, sure: pct(sure), dom, per, weak };
}
const daysAgo = t => t == null ? "never" : (d => d === 0 ? "today" : d === 1 ? "1 day ago" : d + " days ago")(Math.round((MISS_SCHED.dayStart(Date.now()) - MISS_SCHED.dayStart(t)) / 864e5));
const when = t => { if (t == null || t <= Date.now()) return "due now"; const d = Math.round((MISS_SCHED.dayStart(t) - MISS_SCHED.dayStart(Date.now())) / 864e5); return d === 1 ? "tomorrow" : "in " + d + " days"; };
function homeHTML() {
  const s = stats(), due = MISS_SCHED.dueCount(MISS_TOPICS, MS.t, Date.now()), mast = s.per.filter(x => x.mastered).length;
  const bar = x => !x.topics ? '<span class="muted">none of your misses</span>' : x.pct == null ? '<span class="muted">not tested yet</span>' : `<span class="mbar"><i style="width:${x.pct}%"></i></span> ${x.pct}%`;
  return `<section class="mstart"><h2>${due ? `${Math.min(due, 15)} topic${due === 1 ? "" : "s"} to drill now` : "Nothing due right now"}</h2>
    <p class="muted">${due > 15 ? `${due} are due; a session takes the first 15, Priority 1 first. ` : ""}${mast} of ${MISS_TOPICS.length} topics mastered (right on 3 different days, no hint, no guess).</p>
    ${due ? '<button class="check" id="go">Start the drill</button>' : '<button class="check" id="extra">Practice anyway</button><p class="muted small">Extra practice still counts, and moves topics on when you get them right cleanly.</p>'}</section>
  <section><h2>How you are doing</h2>
    <p>Accuracy <b>${s.pct == null ? "none yet" : s.pct + "%"}</b> · cold, no hint <b>${s.cold == null ? "none yet" : s.cold + "%"}</b>${s.sure != null ? ` · no hint and sure <b>${s.sure}%</b>` : ""} <span class="muted">(${s.n} answers)</span></p>
    <table class="mdom"><tbody>${s.dom.map(x => `<tr><td>${esc(DOMAIN_NAMES[x.d])}</td><td>${bar(x)}</td></tr>`).join("")}</tbody></table>
    <h3>Weakest topics</h3><p class="muted small">Ranked by clean answers: right, no hint, and Sure.</p>${s.weak.length ? `<ol class="mweak">${s.weak.map(x => `<li><b>${esc(x.t.name)}</b> <span class="muted">· ${x.clean}% clean of ${x.n} · last tested ${daysAgo(x.last)}</span></li>`).join("")}</ol>` : `<p class="muted">${s.n ? "None: every topic you have tried was right and clean." : "Answer a few questions to see them."}</p>`}
    <details><summary>Every topic: last tested and next due</summary><table class="mall"><thead><tr><th>Topic</th><th>Last tested</th><th>Next</th></tr></thead><tbody>${s.per.map(x =>
      `<tr><td>${esc(x.t.name)} <span class="muted small">P${x.t.pri}</span></td><td>${daysAgo(x.last)}</td><td>${x.mastered ? "mastered" : when(x.due)}</td></tr>`).join("")}</tbody></table></details></section>`;
}

/* ---------- a question ---------- */
// the exhibit, then the question and its options: side by side on a wide screen (.two in tools/study-path.js)
const two = (q, rest) => { const ex = (q.diagram ? `<pre class="mdiag">${esc(q.diagram)}</pre>` : "") + (q.exhibit ? exhibitHTML(q.exhibit, "exhibit") : ""); return ex ? `<div class="two"><div>${ex}</div><div>${rest}</div></div>` : rest; };
function questionHTML() {
  const { q, order, hint, picks, sure } = cur, need = q.two ? 2 : 1, chosen = picks.length === need;
  return `<section class="mq"><p class="kicker">${at + 1} of ${ses.length} · ${esc(cur.tp.name)} · Priority ${cur.tp.pri}</p>
    ${two(q, `<p class="qt">${fmt(q.q)}</p>
    <div class="mopts">${order.map((oi, k) => `<button class="mopt" data-k="${k}" aria-pressed="${picks.includes(oi)}"${sure !== null ? " disabled" : ""}><b>${LETTERS[k]})</b> ${fmt(q.opts[oi].t)}</button>`).join("")}</div>
    ${hint ? `<p class="mhint"><b>Hint:</b> ${fmt(q.hint)}${hint > 1 ? `<br><b>First step:</b> ${fmt(q.more)}` : ""}</p>` : ""}${hint < 2 ? `<button class="linkbtn" id="hint">${hint ? "Show the first step" : "Show a hint"}</button>` : ""}
    ${chosen ? `<div class="msure"><p>${q.two ? "Both chosen. " : ""}How sure are you?</p><button class="check" id="sure">Sure</button> <button class="check alt" id="guess">Guess</button></div>` : q.two ? `<p class="muted small">Choose two.</p>` : ""}`)}</section>`;
}
// the working: numbered steps, and a small table sits under the step it belongs to
const workHTML = w => `<div class="mwork"><h3>Work it out</h3>${w[0].pre ? `<pre>${esc(w[0].pre)}</pre>` : ""}<ol>${w.map((x, i) => x.pre ? "" : `<li>${fmt(x)}${w[i + 1] && w[i + 1].pre ? `<pre>${esc(w[i + 1].pre)}</pre>` : ""}</li>`).join("")}</ol></div>`;
// why an option is wrong, in the learner's words: marked only when it is a mistake from their log
const whyHTML = o => { const m = o.why.match(/^(Your logged mistake|Not one of your logged mistakes): (.)([^]*)$/); return m ? `${m[1][0] === "Y" ? '<b class="mine">You have made this mistake before.</b> ' : ""}${fmt(/^(reads|lets|treats|picks|flips|takes|puts|skips|swaps|forgets|splits|overlaps|jumps|counts|uses|blames|says)\b/.test(m[2] + m[3]) ? "This " + m[2] + m[3] : m[2].toUpperCase() + m[3])}` : fmt(o.why); };
function resultHTML() {
  const { q, order, picks } = cur, right = q.opts.map((o, i) => i).filter(i => q.opts[i].ok), ok = picks.length === right.length && picks.every(i => q.opts[i].ok);
  const letter = i => LETTERS[order.indexOf(i)];
  return `<section class="mq"><p class="kicker">${at + 1} of ${ses.length} · ${esc(cur.tp.name)}</p>
    <p class="mverdict ${ok ? "ok" : "bad"}">${ok ? "Right" : "Not this time"}${cur.hint ? " · hint used" : ""}${cur.sure ? "" : " · a guess"}</p>
    ${two(q, `<p class="qt">${fmt(q.q)}</p>
    <p><b>Your answer:</b> ${picks.map(i => `${letter(i)}) ${fmt(q.opts[i].t)}`).join("; ")}</p>
    ${picks.filter(i => !q.opts[i].ok).map(i => `<p class="mwrong"><b>${q.two ? letter(i) + ") is wrong" : "Why it is wrong"}:</b> ${whyHTML(q.opts[i])}</p>`).join("")}
    <p><b>Right answer:</b> ${(t => /[.?!]$/.test(t) ? t : t + ".")(right.map(i => `${letter(i)}) ${fmt(q.opts[i].t)}`).join("; "))} ${right.map(i => fmt(q.opts[i].why)).join(" ")}</p>
    ${workHTML(q.work)}
    <h3>The other options</h3><ul class="mwhy">${order.filter(i => !q.opts[i].ok && !picks.includes(i)).map(i => `<li><b>${letter(i)})</b> ${fmt(q.opts[i].t)}<br><span class="muted">${whyHTML(q.opts[i])}</span></li>`).join("")}</ul>
    <button class="check" id="next">${at + 1 < ses.length ? "Next question" : "Finish"}</button>`)}</section>`;
}
function doneHTML() {
  const r = ses.results || [], ok = r.filter(x => x.ok).length, cold = r.filter(x => x.ok && !x.hint && x.sure).length;
  return `<section class="mstart"><h2>${r.length ? `${ok} of ${r.length} right` : "Nothing to drill"}</h2>${r.length ? `<p class="muted">${cold} right with no hint and no guess. Misses come back tomorrow.</p>` : ""}<button class="check" id="home">Back to the dashboard</button></section>`;
}

function render() {
  const m = document.getElementById("misses");
  m.innerHTML = view === "q" ? questionHTML() : view === "result" ? resultHTML() : view === "done" ? doneHTML() : homeHTML();
  const on = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = f; };
  on("go", () => start(false)); on("extra", () => start(true)); on("home", () => { view = "home"; render(); scrollTo(0, 0); });
  on("hint", () => { cur.hint++; render(); });
  m.querySelectorAll(".mopt").forEach(b => b.onclick = () => {
    const oi = cur.order[+b.dataset.k], need = cur.q.two ? 2 : 1;
    cur.picks = need === 1 ? [oi] : cur.picks.includes(oi) ? cur.picks.filter(x => x !== oi) : cur.picks.length < need ? [...cur.picks, oi] : cur.picks;
    render();
    const s = document.querySelector(".msure"); if (s && s.scrollIntoView) s.scrollIntoView({ block: "nearest" });   /* on a phone, Sure and Guess can be below the screen */
  });
  const answer = sure => {
    cur.sure = sure;
    const ok = cur.picks.length === cur.q.opts.filter(o => o.ok).length && cur.picks.every(i => cur.q.opts[i].ok);   // choose two: both, or no credit
    mpull(); MISS_SCHED.record(MS.t, cur.tp.id, ok, cur.hint > 0, sure, Date.now()); msave();
    ses.results.push({ id: cur.tp.id, ok, hint: cur.hint > 0, sure });
    view = "result"; render();
    const c = document.querySelector(".mq"); if (c && c.scrollIntoView) c.scrollIntoView({ block: "start" });   /* the verdict is at the top of the card */
  };
  on("sure", () => answer(true)); on("guess", () => answer(false));
  on("next", () => { at++; next(); scrollTo(0, 0); });
}
// left open overnight, the topics due were yesterday's: count them again on coming back
let shownDay = todayKey();
onReturn(() => { if (view === "home" && shownDay !== todayKey()) { shownDay = todayKey(); render(); } });
render();
recoverAndRedraw([MKEY], () => { Object.assign(MS, store(MKEY, {})); tidy(); render(); });
