/* CCNA Anki: the CCNA Flashcards page and iOS app, for every Jeremy's IT Lab day, in line with CCNA 200-301 v2.0. */
const KEY = "ccna_anki_v1", DECK_KEY = "jitl_decks_v1";
const ST = store(KEY, {});
ST.cards = ST.cards || {}; ST.sel = ST.sel || Object.fromEntries(DAY_IDS.map(d => [d, d <= tracker().done && DAYS[d][1] !== "B" ? 1 : 0]));
ST.kinds = { scenario: 1, concept: 1, jitl: 1, guide: 1, mine: 1, ...(ST.kinds || {}) };
ST.topic = ST.topic || "v2"; wholeDays(ST.cards);
const save = () => put(KEY, ST);
const KIND = { scenario: "Scenario", guide: "Study guide", concept: "Concept", jitl: "JITL deck", mine: "Your cards" };

/* the deck: built in cards plus Jeremy's decks imported on this device */
let CARDS = [];
function loadCards() {
  const imported = store(DECK_KEY, null);
  const jitl = imported && imported.decks ? imported.decks.flatMap(dk => dk.cards.map(c => ({ day: dk.day, kind: "jitl", q: c.q, a: c.a, deck: dk.name }))) : [];
  if (ST.cards) { let gone = 0; REMOVED_CARDS.forEach(id => { if (ST.cards[id]) { delete ST.cards[id]; gone++; } }); if (gone) save(); }   // progress for deleted cards
  // your own cards, written on a day's lab (What I got wrong): plain text, so it is escaped; always shown, whatever the topic
  let own = []; try { own = (JSON.parse(localStorage.getItem("ccnanotes.mycards")) || []).filter(c => c && c.id && c.q && c.a); } catch (e) { own = []; }
  const mine = own.map(c => ({ id: String(c.id), day: +c.day, kind: "mine", mine: true, q: esc(c.q), a: `<code>${esc(c.a)}</code>` }));
  CARDS = [...BUILT_IN, ...(typeof MEMO_NEW !== "undefined" ? MEMO_NEW : []), ...jitl, ...mine].filter(c => DAYS[c.day]).map(c => ({ ...c, id: c.id || "k" + c.day + "_" + hash(c.kind + c.q + (c.kind === "jitl" ? c.a : "")) }))
    .map(c => typeof HINTS !== "undefined" && HINTS[c.id] ? { ...c, hints: HINTS[c.id] } : c);   // reasoning hints (hints.js)
  const isSub = c => [13, 14, 15].includes(c.day) || ([7, 8].includes(c.day) && /\/\d\d?\b/.test(c.q));
  CARDS.forEach(c => { c.sub = isSub(c); if (typeof MEMO_IDS !== "undefined" && MEMO_IDS.has(c.id)) c.memo = true; c.obj = objOf(c.day, stripTags(c.q) + " " + stripTags(c.a) + " " + (c.out || "")); });
  $("deckinfo").innerHTML = jitl.length ? `<b>${jitl.length}</b> cards from ${imported.decks.length} JITL decks on this device. <button class="btn small" id="deck-rm">Remove</button>` : "No JITL decks on this device yet.";
  const rm = $("deck-rm"); if (rm) rm.onclick = () => { if (confirm("Remove the imported JITL decks from this device? Your progress on them is kept.")) { forget(DECK_KEY); loadCards(); renderPicker(); build(); } };
}
$("deck-file").onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => { const o = JSON.parse(t); if (o.format !== "jitl-anki-1" || !Array.isArray(o.decks)) throw new Error("Not a JITL deck file from apkg2json."); putRaw(DECK_KEY, t); loadCards(); renderPicker(); build(); })
    .catch(err => alert("Couldn't import the decks: " + err.message)).finally(() => e.target.value = "");
};

let mode = "study", queue = [], cur = null, flipped = false, chart = false, hintsUsed = 0, hintFor = null;
// a card's schedule, with the exam date taken into account (examDue in core.js); what is saved stays as rated
// asked for every card on every draw, so each answer is kept until that card is rated or the date changes (10 times slower without)
let EXW = null, KEPT = new Map();
function setExam() { const w = examWindow(tracker().exam, now()); if ((w && w.last) !== (EXW && EXW.last)) KEPT = new Map(); EXW = w; }
setExam();
const S = id => { const s = ST.cards[id]; if (!s || !EXW) return s; const k = KEPT.get(id); if (k && k.s === s) return k.out;
  const due = examDue(s, id, EXW), out = due === s.due ? s : { ...s, due }; KEPT.set(id, { s, out }); return out; };
// days until a card would come back, for the rating buttons
const gapFor = (id, r) => { const n = ivl(ST.cards[id], r); return n.i ? Math.round((examDue({ ...n, r, t: now(), due: dueAt(n.i, now()) }, id, EXW) - dueAt(0, now())) / DAY_MS) : 0; };
const pool = () => CARDS.filter(c => ST.sel[c.day] && ST.kinds[c.kind] && topicOk(c, ST.topic));
// Cram: every card from day 1 to your course day, whatever the day picker says; ratings do not change the schedule
const cramPool = () => cramSelect(CARDS, tracker().done, ST.kinds, ST.topic, ST.sel);
let glq = "";
const isPage = () => ["browse", "today", "gloss", "sheet"].includes(mode);
// new cards a day: 0 is a real choice (a reviews only day), so ?? keeps it; an empty or bad entry means 30
const newPerDay = () => ST.newPerDay ?? 30;
const newLeft = () => newLeftToday(newPerDay(), ST.newLog, todayKey());
const cramDays = () => cramLabel(tracker().done, ST.sel);
const isDue = c => S(c.id) && S(c.id).due <= now();
function build() {
  setExam();
  const p = pool();
  if (mode === "cram") queue = cramLeft(cramPool(), ST).sort(() => Math.random() - .5);   // carries on from where this pass got to
  else queue = studySelect(p, id => S(id), now(), newLeft());
  built = todayKey(); next();
}
let built = "";
onReturn(() => { if (mode === "study" && (!cur || (built !== todayKey() && !flipped))) { renderTop(); build(); } });
// put the card right under the top bar, whose height depends on the phone (a Home Screen app adds the status area)
function toCard() { const bar = document.querySelector(".appnav").parentElement.getBoundingClientRect(); window.scrollTo({ top: Math.max(0, window.scrollY + $("stage").getBoundingClientRect().top - bar.height - 12), behavior: "instant" }); }
function next() { cur = queue.shift() || null; flipped = false; chart = false; render(); }
// another tab studied: drop what it already did from this queue, and move on if it did the card shown here
const waiting = x => mode === "cram" ? !cramState(ST).seen[x.id] : !S(x.id) || S(x.id).r === 1 || S(x.id).due <= now();
const catchUp = () => { const got = pull(); if (got) queue = queue.filter(waiting); return got; };
const pull = follow(KEY, ST, () => { queue = queue.filter(waiting); renderTop(); renderPicker(); if (isPage()) render(); else if (cur && (flipped || waiting(cur))) { renderCounts(); renderLedger(); } else next(); });
function rate(r) {
  if (!cur || !flipped) return;
  catchUp();
  if (mode !== "cram") {
    const prev = ST.cards[cur.id], n = ivl(prev, r);
    ST.undo = { id: cur.id, prev: prev || null, day: todayKey() };
    if (!prev) ST.newLog = logNew(ST.newLog, todayKey(), 1);
    ST.cards[cur.id] = { ...n, due: n.i && r > 1 ? dueAt(n.i, now()) : now() + 6e5, t: now(), r };
    save();
  }
  noteStudy(renderTop);
  if (mode === "cram") { cramMark(ST, cur.id, r); ST.undo = { id: cur.id, cram: r === 1 ? "miss" : "seen" }; save(); }
  if (r === 1) queue.splice(Math.min(queue.length, 3), 0, cur);   // like Anki: a missed card comes back a few cards later
  next(); toCard();
}
function undo() {
  catchUp(); const u = ST.undo; if (!canUndo(ST, mode)) return;
  if (u.cram) cramUndo(ST, u); else if (u.prev) ST.cards[u.id] = u.prev; else { delete ST.cards[u.id]; ST.newLog = logNew(ST.newLog, u.day || todayKey(), -1); }
  delete ST.undo; save();
  const c = CARDS.find(x => x.id === u.id); queue = queue.filter(x => x.id !== u.id); if (cur && cur.id !== u.id) queue.unshift(cur); cur = c; flipped = false; render(); toCard();
}

/* render */
function renderPicker() {
  const has = {}; CARDS.forEach(c => { if (ST.kinds[c.kind]) if (topicOk(c, ST.topic)) has[c.day] = 1; });
  $("days").innerHTML = dayChipsHTML(ST.sel, has);
  $("kinds").innerHTML = Object.entries(KIND).map(([k, n]) => `<button class="chip wide" data-k="${k}" aria-pressed="${!!ST.kinds[k]}">${n} <span class="foot">${CARDS.filter(c => c.kind === k).length}</span></button>`).join("");
  $("topicbox").innerHTML = topicSelectHTML(ST.topic, CARDS.filter(c => ST.kinds[c.kind]));
  $("topic").onchange = e => { ST.topic = e.target.value; save(); renderPicker(); isPage() ? render() : build(); };
  $("sel-label").textContent = selLabel(ST.sel) + " · " + pool().length + " cards";
}
bindDayChips($("days"), ST.sel, () => { save(); renderPicker(); isPage() ? render() : build(); });
$("kinds").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; ST.kinds[b.dataset.k] = ST.kinds[b.dataset.k] ? 0 : 1; save(); renderPicker(); build(); };

function renderTop() { $("tracker").innerHTML = trackerHTML(); bindTracker(() => { renderTop(); setExam(); renderPicker(); if (mode === "cram" || (mode === "study" && !cur)) build(); else render(); }); }
function renderCounts() {
  if (mode === "cram") { $("counts").innerHTML = cramCountsHTML(cramDays(), queue.length + (cur ? 1 : 0), cramPool(), ST); $("cram-restart").onclick = () => { cramReset(ST); save(); build(); }; return; }
  if (mode === "gloss") { $("counts").innerHTML = `<span>Terms <b>${glossarySearch(glq).length}</b></span>`; return; }
  if (isPage()) { $("counts").innerHTML = `<span>Cards <b>${pool().length}</b></span>`; return; }
  $("counts").innerHTML = countsHTML(sessionCounts(cur ? [cur, ...queue] : queue, x => S(x)));
}function renderLedger() {
  if (mode === "cram") { $("ledger").innerHTML = cramLedgerHTML(cramPool(), ST); return; }
  const days = DAY_IDS.filter(d => ST.sel[d]);
  $("ledger").innerHTML = days.map(d => {
    const cs = CARDS.filter(c => c.day === d && ST.kinds[c.kind] && topicOk(c, ST.topic)), t = cs.length || 1;
    const mat = cs.filter(c => S(c.id) && S(c.id).i >= 21).length, lrn = cs.filter(c => S(c.id) && S(c.id).i < 21).length, due = cs.filter(isDue).length;
    return `<div class="lrow"><div class="t">${notesAnchor(d, `Day ${d} · ${esc(DAYS[d][0])}`)}<span>${mat + lrn}/${cs.length}${due ? ` · ${due} due` : ""}</span></div><div class="meter"><i style="width:${mat / t * 100}%;background:var(--good)"></i><i style="width:${lrn / t * 100}%;background:var(--accent)"></i></div></div>`;
  }).join("") || `<p class="foot">Choose days to see progress.</p>`;
}
const answerHTML = c => `<div class="a">${c.kind === "jitl" ? `<div>${abbrify(c.a)}</div>` : `<p>${abbrify(c.a)}</p>`}${SW.html(c.q + (c.out ? "\n" + c.out : ""), { sub: !!c.sub, day: c.day })}${c.diag && DIAG[c.diag] ? `<div class="diag">${DIAG[c.diag]}</div>` : ""}${typeof EXAMPLES_BY_CARD !== "undefined" ? (EXAMPLES_BY_CARD[c.id] || []).map(k => exampleHTML(k)).join("") : ""}${guideBox(c.day)}${notesAnchor(c.day, `Day ${c.day} notes →`)}</div>`;
const outHTML = c => c.out ? exhibitHTML(c.out, "out") : "";
function render() {
  renderCounts(); renderLedger();
  const st = $("stage");
  if (mode === "sheet") { st.innerHTML = memoSheetHTML(); $("sheet-print").onclick = () => window.print(); return; }
  if (mode === "gloss") {
    st.innerHTML = glossaryHTML(glq);
    $("glq").oninput = e => { glq = e.target.value; render(); const q = $("glq"); q.focus(); q.setSelectionRange(glq.length, glq.length); };
    return;
  }
  if (mode === "browse") {
    st.innerHTML = `<div class="list">${pool().map(c => `<details><summary><span class="eyebrow" style="margin-right:8px">D${c.day} · ${c.obj === OFF ? "not v2.0" : "v2.0 " + c.obj}</span>${abbrify(c.q)}</summary>${outHTML(c)}${answerHTML(c)}</details>`).join("") || "<p>Select at least one day.</p>"}</div>`; return;
  }
  if (mode === "today") {
    const tk = new Date().toDateString(), rated = CARDS.filter(c => S(c.id) && new Date(S(c.id).t).toDateString() === tk);
    const weak = rated.filter(c => S(c.id).r <= 2).sort((a, b) => S(a.id).r - S(b.id).r);
    st.innerHTML = `<div class="panel"><h3>Today: ${rated.length} cards rated · ${weak.filter(c => S(c.id).r === 1).length} Again · ${weak.filter(c => S(c.id).r === 2).length} Hard</h3>
      <div class="list">${weak.map(c => `<details><summary><span class="eyebrow" style="margin-right:8px;color:var(--${S(c.id).r === 1 ? "again" : "hard"})">${S(c.id).r === 1 ? "Again" : "Hard"} · D${c.day}</span>${abbrify(c.q)}</summary>${outHTML(c)}${answerHTML(c)}</details>`).join("") || `<p class="foot">No Again or Hard cards today.</p>`}</div></div>`; return;
  }
  if (!cur) {
    if (mode === "cram") {
      st.innerHTML = `<div class="card done"><h2>Cram done: ${cramDays()}</h2><p class="foot">${cramPool().length ? (cramState(ST).miss ? cramState(ST).miss + " missed this pass. Your schedule did not change." : "No misses this pass. Your schedule did not change.") : "No cards for these days with the current filters."}</p><div class="row"><button class="btn primary" id="again">Cram again</button><button class="btn" id="tostudy">Back to Study due</button></div></div>`;
      $("again").onclick = () => { cramReset(ST); save(); build(); }; $("tostudy").onclick = () => setMode("study");
      return;
    }
    const p = pool(), upcoming = p.filter(c => S(c.id)).map(c => S(c.id).due).sort((a, b) => a - b)[0];
    st.innerHTML = `<div class="card done"><h2>${p.length ? "Done for now" : "Pick a day to start"}</h2><p class="foot">${p.length ? (upcoming ? `Next card is due ${new Date(upcoming).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}. ` : "") + (newLeft() === 0 ? (newPerDay() === 0 ? `New ones a day is set to 0, so only reviews appear (change it at the bottom). ` : `You have studied today's ${newPerDay()} new ones (change it at the bottom). `) : "") + "Cram for another pass anyway, or check today's results." : "Open the day picker above."}</p>${p.length ? `<div class="row"><button class="btn primary" id="again">Cram ${cramDays()}</button><button class="btn" id="totoday">Today's results</button></div>${keepStudyingHTML(moreNew(p, id => S(id), 10).length, reviewAhead(p, id => S(id), now(), 10).length)}` : ""}</div>`;
    const b = $("again"); if (b) { b.onclick = () => setMode("cram"); $("totoday").onclick = () => setMode("today"); }
    const mn = $("morenew"); if (mn) mn.onclick = () => { queue = moreNew(p, id => S(id), 10); next(); toCard(); };
    const ah = $("ahead"); if (ah) ah.onclick = () => { queue = reviewAhead(p, id => S(id), now(), 10); next(); toCard(); };
    return;
  }
  const c = cur, isNew = !S(c.id);
  if (hintFor !== c.id) { hintFor = c.id; hintsUsed = 0; }   // a new card starts with no hints shown
  const ladder = hintLadder(c), sugg = flipped ? hintRating(hintsUsed, ladder.length) : 0;
  st.innerHTML = `<div class="card flip" id="card" tabindex="0" role="button" aria-label="Flashcard, press Space to flip">
    <div class="meta"><span style="color:var(--dom-${DAYS[c.day][1]},${DOMAINS[DAYS[c.day][1]][1]})">Day ${c.day} · ${esc(DAYS[c.day][0])}</span><span>${objTag(c)} <span class="tag">${KIND[c.kind]}${c.deck ? " · " + esc(c.deck) : ""}</span> ${mode === "cram" ? "Cram" : isNew ? "New" : "Review"}</span></div>
    ${chart ? `<p class="q" style="font-size:1rem">${abbrify(c.q)}</p>${chartHTML()}` : `<p class="q">${abbrify(c.q)}</p>`}
    ${outHTML(c)}
    ${!flipped && DIAG_BLANK[c.diag] ? (([t, h]) => `<details class="work"><summary>${t}</summary>${h}</details>`)(DIAG_BLANK[c.diag]()) : ""}
    ${flipped ? answerHTML(c) : `<div class="hints">${hintsUsed ? `<ol class="hintlist">${ladder.slice(0, hintsUsed).map(h => `<li>${esc(h)}</li>`).join("")}</ol>` : ""}${hintsUsed < ladder.length ? `<button class="btn small" id="hintbtn" type="button">${hintsUsed ? "Another hint" : "Hint"} (${hintsUsed + 1} of ${ladder.length})</button>` : ""}</div><div class="hint">Say the answer out loud, then tap or press Space to check. Stuck? Take a hint, one at a time.</div>`}
  </div>
  <div class="row" style="margin-top:10px;justify-content:space-between">
    <div class="row">${c.sub ? `<button class="btn" id="chart" aria-pressed="${chart}">Subnet chart</button>` : ""}<button class="btn" id="undo" ${canUndo(ST, mode) ? "" : "disabled"}>↶ Undo</button></div>
    ${flipped ? "" : `<button class="btn primary" id="show">Show answer</button>`}
  </div>
  ${flipped ? askHTML() : ""}
  ${sugg ? `<p class="foot suggest">You used ${hintsUsed} of ${ladder.length} hints: <b>${sugg === 1 ? "Again" : "Hard"}</b> is the honest rating${sugg === 1 ? ", since the last hint gives away half the answer" : ""}. Your call.</p>` : ""}
  ${flipped ? `<div class="rate" style="margin-top:10px">${RATES.map(([k, l, r]) => `<button class="btn ${k}${sugg === r ? " sugg" : ""}" data-r="${r}">${l}<small>${r} · ${mode === "cram" ? "no schedule" : fmtIvl(r === 1 ? 0 : gapFor(c.id, r))}</small></button>`).join("")}</div>` : ""}`;
  $("card").onclick = e => { if (e.target.closest("a,details,.hints,.x-sw")) return; /* the exhibit's layout switch is not a tap to reveal */ if (!flipped) { flipped = true; chart = false; render(); } };
  st.querySelectorAll(".work [data-v]").forEach(b => b.onclick = () => { b.textContent = b.dataset.v; b.classList.add(b.dataset.c); b.removeAttribute("aria-label"); });
  const sh = $("show"); if (sh) sh.onclick = () => { flipped = true; chart = false; render(); };
  const ch = $("chart"); if (ch) ch.onclick = () => { chart = !chart; render(); };
  const hb = $("hintbtn"); if (hb) hb.onclick = e => { e.stopPropagation(); hintsUsed++; render(); };
  bindAsk(st, () => askClaudePrompt({ app: "CCNA Anki deck", day: c.day, title: DAYS[c.day][0], obj: c.obj !== OFF ? c.obj : "", q: c.q, out: c.out, a: c.a,
    note: hintsUsed ? `I needed ${hintsUsed} of ${ladder.length} hints before I looked at the answer.` : "" }));
  $("undo").onclick = undo;
  st.querySelectorAll("[data-r]").forEach(b => b.onclick = () => rate(+b.dataset.r));
}
function setMode(m) { mode = m; ["study", "cram", "browse", "today", "gloss", "sheet"].forEach(x => $("m-" + x).setAttribute("aria-pressed", x === m)); if (["browse", "today", "gloss", "sheet"].includes(m)) { cur = null; render(); } else build(); }
["study", "cram", "browse", "today", "gloss", "sheet"].forEach(m => $("m-" + m).onclick = () => setMode(m));
// the Must memorize sheet: every fact in memorize.js, by v2.0 domain, on one printable page; the cards in the Must memorize filter teach the same facts
function memoSheetHTML() {
  const n = MEMORIZE.reduce((s, g) => s + g.facts.length, 0);
  return `<section class="memosheet"><div class="sheet-head"><h2>Must memorize</h2><button class="btn small" id="sheet-print">Print</button></div>
  <p class="foot">${n} facts for the CCNA v2.0 exam. Study them as cards with the Exam topics filter set to Must memorize; read this sheet in the last week.</p>
  ${MEMORIZE.map(g => `<h3>${esc(DOMAIN_LABELS[g.dom])}</h3><ul>${g.facts.map(f => `<li>${esc(f.t)}</li>`).join("")}</ul>`).join("")}</section>`;
}
$("reset").onclick = () => { $("confirm").hidden = false; };
$("reset-yes").onclick = () => { ST.cards = {}; ST.newLog = {}; delete ST.undo; save(); $("confirm").hidden = true; build(); };
// one backup for every app and the notes; the Backup button above the cards goes to it, with a dot when one is due
const backupBox = mountBackup($("reset").parentElement, due => { $("m-backup").innerHTML = "Backup" + (due ? '<span class="bk-dot" role="img" aria-label="due"></span>' : ""); });
$("m-backup").onclick = () => { backupBox.firstElementChild.scrollIntoView({ block: "center" }); backupBox.querySelector("#backupall").focus({ preventScroll: true }); };
$("newper").value = newPerDay(); $("newper").onchange = e => { const v = String(e.target.value).trim(), n = Math.round(+v); ST.newPerDay = v === "" || !isFinite(n) ? 30 : Math.min(500, Math.max(0, n)); e.target.value = ST.newPerDay; save(); build(); };
document.addEventListener("keydown", e => {
  if (isPage() || !cur || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input,textarea,select,.work")) return;
  if (e.code === "Space" || e.key === "Enter") { if (!flipped) { e.preventDefault(); flipped = true; chart = false; render(); } }
  else if (flipped && ["1", "2", "3", "4"].includes(e.key)) rate(+e.key);
  else if (e.key === "u") undo();
  else if (e.key === "h" && !flipped) { const hb = $("hintbtn"); if (hb) hb.click(); }
});
bindAcronyms(document); mountNav("anki"); loadCards(); renderTop(); renderPicker(); build();
// bring back anything the phone lost when the app was closed (see recoverSaved in core.js)
recoverAndRedraw([TRACK_KEY, KEY, DECK_KEY], () => { loadCards(); renderTop(); renderPicker(); build(); });
