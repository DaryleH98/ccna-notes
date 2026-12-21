/* CCNA CLI lab: type commands at real prompts, read show output, build configs and rerun every JITL Packet Tracer lab from memory. */
const KEY = "ccna_cli_v1";
const ST = store(KEY, {});
ST.items = ST.items || {}; ST.sel = ST.sel || Object.fromEntries(DAY_IDS.map(d => [d, d <= tracker().done && DAYS[d][1] !== "B" ? 1 : 0]));
ST.kinds = ST.kinds || { type: 1, output: 1, build: 1, lab: 1, recall: 1 };
ST.topic = ST.topic || "v2";
const save = () => put(KEY, ST);
const KIND = { type: "Type the command", output: "Read the output", build: "Build the config", lab: "Packet Tracer labs", recall: "Command cards" };
ITEMS.forEach(it => it.obj = objOf(it.day, it.kind === "type" ? it.task + " " + it.ans : it.kind === "output" ? it.x + " " + it.q + " " + it.o.join(" ") : it.kind === "recall" ? it.q + " " + it.a : (it.f || it.task) + " " + (it.g || "") + " " + it.s.map(s => s[1]).join(" ")));
ITEMS.forEach(it => it.id = it.kind[0] + it.day + "_" + hash(JSON.stringify(it.kind === "lab" ? it.f : it.kind === "output" ? it.x + it.q : it.kind === "recall" ? it.q : it.task)));

let mode = "study", queue = [], cur = null, run = null;
const S = id => ST.items[id];
const pool = () => ITEMS.filter(it => ST.sel[it.day] && ST.kinds[it.kind] && topicOk(it, ST.topic));
// Cram: every card from day 1 to your course day, whatever the day picker says; ratings do not change the schedule
const cramPool = () => cramSelect(ITEMS, tracker().done, ST.kinds, ST.topic);
let cramMiss = 0, glq = "";
const isPage = () => ["browse", "today", "gloss"].includes(mode);
const newLeft = () => newLeftToday(ST.newPerDay || 25, ST.newLog, todayKey());
const cramDays = () => cramLabel(tracker().done);
const isDue = it => S(it.id) && S(it.id).due <= now();
function build() {
  const p = pool();
  if (mode === "cram") { cramMiss = 0; queue = cramPool().sort(() => Math.random() - .5); }
  else queue = studySelect(p, id => S(id), now(), newLeft());
  next();
}
function steps(it) { return it.kind === "type" ? [[it.p, it.ans, it.why]] : it.s; }
function next() {
  cur = queue.shift() || null;
  run = cur ? { step: 0, lines: [], miss: 0, missed: new Set(), wrong: null, done: false, pick: null, flipped: false, order: cur.kind === "output" ? cur.o.map((_, i) => i).sort(() => Math.random() - .5) : null } : null;
  render();
}
function rate(r) {
  if (!cur) return;
  if (mode !== "cram") {
    const prev = S(cur.id), n = ivl(prev, r);
    ST.undo = { id: cur.id, prev: prev || null };
    if (!prev) ST.newLog = logNew(ST.newLog, todayKey(), 1);
    ST.items[cur.id] = { ...n, due: now() + (n.i && r > 1 ? n.i * DAY_MS : 6e5), t: now(), r, miss: run.miss };
    save();
  }
  if (mode === "cram" && r === 1) cramMiss++;
  if (r === 1) queue.splice(Math.min(queue.length, 3), 0, cur);
  next();
}
function undo() {
  const u = ST.undo; if (!u) return;
  if (u.prev) ST.items[u.id] = u.prev; else { delete ST.items[u.id]; ST.newLog = logNew(ST.newLog, todayKey(), -1); }
  delete ST.undo; save();
  const it = ITEMS.find(x => x.id === u.id); queue = queue.filter(x => x.id !== u.id); if (cur) queue.unshift(cur); queue.unshift(it); next();
}

/* the terminal */
function submitLine(val) {
  const st = steps(cur)[run.step];
  if (!val.trim()) return;
  if (accepts(val, st[1])) {
    const canon = alts(st[1]).find(a => matchOne(val, a)), exact = norm(val).toLowerCase() === norm(canon).toLowerCase();
    run.lines.push({ p: st[0], v: val, ok: true, canon: exact ? null : canon, note: st[2] });
    run.wrong = null; run.step++;
    if (run.step >= steps(cur).length) run.done = true;
  } else {
    if (!run.missed.has(run.step)) { run.missed.add(run.step); run.miss++; }
    run.wrong = { v: val, want: alts(st[1])[0] };
  }
  render(true);
}
function peek() { const st = steps(cur)[run.step]; if (!run.missed.has(run.step)) { run.missed.add(run.step); run.miss++; } run.wrong = { v: "(peeked)", want: alts(st[1])[0] }; render(true); }
function suggest() { if (cur.kind === "output") return run.pick === cur.c ? 3 : 1; const n = steps(cur).length, m = run.miss; return m === 0 ? 3 : m === 1 && n > 2 ? 2 : 1; }
const rateKeys = sug => `<div class="rate">${RATES.map(([k, l, r]) => `<button class="btn ${k}${r === sug ? " suggest" : ""}" data-r="${r}">${l}<small>${r} · ${mode === "cram" ? "no schedule" : fmtIvl(r === 1 ? 0 : ivl(S(cur.id), r).i)}</small></button>`).join("")}</div>`;

function termHTML(it) {
  const all = steps(it), memory = it.kind === "lab" && !ST.showSteps;
  const hist = run.lines.map(l => `<span class="pr">${esc(l.p)}</span>${esc(l.v)}${l.canon ? `   <span class="dim">= ${esc(l.canon)}</span>` : ""}`).join("\n");
  const curP = run.done ? "" : all[run.step][0];
  return `<div class="termbox"><pre class="term" id="term">${hist}${hist ? "\n" : ""}${run.wrong ? `<span class="pr">${esc(curP)}</span><span class="bad">${esc(run.wrong.v)}</span>\n<span class="dim">% expected: </span><span class="ok">${esc(run.wrong.want)}</span>\n` : ""}${run.done ? `<span class="ok">✓ ${it.kind === "type" ? "Correct" : "Config complete"}${run.miss ? ` · ${run.miss} line${run.miss > 1 ? "s" : ""} missed` : " · no misses"}</span>` : hist || run.wrong ? "" : `<span class="dim">${it.kind === "lab" ? "Start the lab at the prompt below." : "Type at the prompt below."}</span>`}</pre>
  ${run.done ? "" : `<form id="cmdform" class="cmdrow" autocomplete="off"><span class="pr">${esc(curP)}</span><input id="cmd" class="cmd" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="Type the command at ${esc(curP)}" placeholder="${run.wrong ? "type it correctly to continue" : "type the command"}"><button class="btn small" type="submit">↵</button></form>
  <div class="row foot">${it.kind !== "type" ? `Line ${run.step + 1} of ${all.length}${memory ? " · from memory" : ""}` : ""}<button class="btn small" id="peek" type="button">Peek</button>${!memory && it.kind !== "type" ? "" : ""}</div>`}</div>`;
}
function stepList(it) {
  if (it.kind !== "lab" || !ST.showSteps) return "";
  return `<ol class="foot steps">${it.s.map((s, i) => `<li${i === run.step ? ' class="cur"' : ""}>${i < run.step ? "✓ " : ""}${esc(s[0])} <span>${i < run.step ? esc(alts(s[1])[0]) : s[2] ? esc(s[2]) : "…"}</span></li>`).join("")}</ol>`;
}

function renderPicker() {
  const has = {}; ITEMS.forEach(it => { if (ST.kinds[it.kind] && topicOk(it, ST.topic)) has[it.day] = 1; });
  $("days").innerHTML = dayChipsHTML(ST.sel, has);
  $("kinds").innerHTML = Object.entries(KIND).map(([k, n]) => `<button class="chip wide" data-k="${k}" aria-pressed="${!!ST.kinds[k]}">${n} <span class="foot">${ITEMS.filter(i => i.kind === k).length}</span></button>`).join("");
  $("topicbox").innerHTML = topicSelectHTML(ST.topic, ITEMS.filter(i => ST.kinds[i.kind]));
  $("topic").onchange = e => { ST.topic = e.target.value; save(); renderPicker(); isPage() ? render() : build(); };
  $("sel-label").textContent = selLabel(ST.sel) + " · " + pool().length + " drills";
  $("showsteps").checked = !!ST.showSteps;
}
bindDayChips($("days"), ST.sel, () => { save(); renderPicker(); isPage() ? render() : build(); });
$("kinds").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; ST.kinds[b.dataset.k] = ST.kinds[b.dataset.k] ? 0 : 1; save(); renderPicker(); build(); };
$("showsteps").onchange = e => { ST.showSteps = e.target.checked; save(); render(); };
function renderTop() { $("tracker").innerHTML = trackerHTML(); bindTracker(() => { renderTop(); renderPicker(); if (mode === "cram") build(); }); }
function renderCounts() {
  if (mode === "cram") { $("counts").innerHTML = `<span>Cram <b>${cramDays()}</b></span><span>Left <b>${queue.length + (cur ? 1 : 0)}</b></span><span>Missed <b>${cramMiss}</b></span>`; return; }
  if (mode === "gloss") { $("counts").innerHTML = `<span>Terms <b>${glossarySearch(glq).length}</b></span>`; return; }
  if (isPage()) { $("counts").innerHTML = `<span>Drills <b>${pool().length}</b></span>`; return; }
  $("counts").innerHTML = countsHTML(sessionCounts(cur ? [cur, ...queue] : queue, x => S(x)));
}function renderLedger() {
  const days = DAY_IDS.filter(d => ST.sel[d] && ITEMS.some(i => i.day === d && topicOk(i, ST.topic)));
  $("ledger").innerHTML = days.map(d => {
    const cs = ITEMS.filter(i => i.day === d && ST.kinds[i.kind] && topicOk(i, ST.topic)), t = cs.length || 1, labs = ITEMS.filter(i => i.day === d && i.kind === "lab");
    const mat = cs.filter(i => S(i.id) && S(i.id).i >= 21).length, lrn = cs.filter(i => S(i.id) && S(i.id).i < 21).length, due = cs.filter(isDue).length;
    const labMastered = labs.filter(l => S(l.id) && S(l.id).n >= 3 && !S(l.id).miss).length;
    return `<div class="lrow"><div class="t">${notesAnchor(d, `Day ${d} · ${esc(DAYS[d][0])}`)}<span>${mat + lrn}/${cs.length}${due ? ` · ${due} due` : ""}</span></div><div class="meter"><i style="width:${mat / t * 100}%;background:var(--good)"></i><i style="width:${lrn / t * 100}%;background:var(--accent)"></i></div>${labs.length ? `<span class="foot">Lab${labs.length > 1 ? "s" : ""}: ${labMastered}/${labs.length} mastered (3 clean runs in a row)</span>` : ""}</div>`;
  }).join("") || `<p class="foot">Choose days to see progress.</p>`;
}
function referenceHTML(it) {
  if (it.kind === "type") return `<tr><td>${abbrify(esc(it.task))}<div class="foot">${esc(it.p)}</div></td><td><code>${esc(alts(it.ans)[0])}</code></td></tr>`;
  if (it.kind === "recall") return `<tr><td>${abbrify(esc(it.q))}</td><td><code>${esc(it.a)}</code></td></tr>`;
  return "";
}
const configBlock = it => `<pre class="term">${it.s.map(s => `<span class="pr">${esc(s[0])}</span>${esc(alts(s[1])[0])}${s[2] ? `   <span class="dim">! ${esc(s[2])}</span>` : ""}`).join("\n")}</pre>`;
function render(focus) {
  renderCounts(); renderLedger();
  const st = $("stage");
  if (mode === "gloss") {
    st.innerHTML = glossaryHTML(glq);
    $("glq").oninput = e => { glq = e.target.value; render(); const q = $("glq"); q.focus(); q.setSelectionRange(glq.length, glq.length); };
    return;
  }
  if (mode === "browse") {
    const p = pool(), days = DAY_IDS.filter(d => p.some(i => i.day === d));
    st.innerHTML = days.map(d => { const ds = p.filter(i => i.day === d), rows = ds.map(referenceHTML).join("");
      return `<div class="panel"><h3>${notesAnchor(d, `Day ${d} · ${esc(DAYS[d][0])}`)}</h3>${rows ? `<table class="ref">${rows}</table>` : ""}
      ${ds.filter(i => i.kind === "build" || i.kind === "lab").map(i => `<details><summary>${i.kind === "lab" ? "Lab: " + esc(i.f) : esc(i.task)}</summary>${i.g ? `<p class="foot">${esc(i.g)}</p>` : ""}${configBlock(i)}</details>`).join("")}
      ${ds.filter(i => i.kind === "output").map(i => `<details><summary>Output: ${esc(i.q)}</summary><pre class="out">${esc(i.x)}</pre><p><b class="ok">${esc(i.o[i.c])}</b>${i.why ? " " + esc(i.why) : ""}</p></details>`).join("")}</div>`; }).join("") || "<p>Select at least one day.</p>";
    return;
  }
  if (mode === "today") {
    const tk = new Date().toDateString(), done = ITEMS.filter(i => S(i.id) && new Date(S(i.id).t).toDateString() === tk), weak = done.filter(i => S(i.id).r <= 2);
    st.innerHTML = `<div class="panel"><h3>Today: ${done.length} drills · ${weak.length} to drill again</h3><div class="list">${weak.map(i => `<details><summary><span class="eyebrow" style="margin-right:8px;color:var(--${S(i.id).r === 1 ? "again" : "hard"})">${S(i.id).r === 1 ? "Again" : "Hard"} · D${i.day}</span>${esc(i.kind === "lab" ? i.f : i.kind === "output" ? i.q : i.kind === "recall" ? i.q : i.task)}</summary>${i.kind === "lab" || i.kind === "build" ? configBlock(i) : i.kind === "type" ? `<pre class="term"><span class="pr">${esc(i.p)}</span>${esc(alts(i.ans)[0])}</pre>` : i.kind === "output" ? `<pre class="out">${esc(i.x)}</pre><p class="ok">${esc(i.o[i.c])}</p>` : `<code>${esc(i.a)}</code>`}</details>`).join("") || `<p class="foot">Nothing missed today.</p>`}</div></div>`;
    return;
  }
  if (!cur) {
    if (mode === "cram") {
      st.innerHTML = `<div class="card done"><h2>Cram done: ${cramDays()}</h2><p class="foot">${cramPool().length ? (cramMiss ? cramMiss + " missed this pass. Your schedule did not change." : "No misses this pass. Your schedule did not change.") : "No cards for these days with the current filters."}</p><div class="row"><button class="btn primary" id="again">Cram again</button><button class="btn" id="tostudy">Back to Study due</button></div></div>`;
      $("again").onclick = () => build(); $("tostudy").onclick = () => setMode("study");
      return;
    }
    const p = pool();
    st.innerHTML = `<div class="card done"><h2>${p.length ? "Done for now" : "Pick a day to start"}</h2><p class="foot">${p.length ? (newLeft() === 0 ? `You have studied today's ${ST.newPerDay || 25} new ones (change it at the bottom). ` : "") + "Cram for another pass, or rerun a lab from memory." : "Open the day picker above."}</p>${p.length ? `<div class="row"><button class="btn primary" id="again">Cram ${cramDays()}</button><button class="btn" id="totoday">Today's results</button></div>` : ""}</div>`;
    const b = $("again"); if (b) { b.onclick = () => setMode("cram"); $("totoday").onclick = () => setMode("today"); }
    return;
  }
  const it = cur, isNew = !S(it.id);
  const meta = `<div class="meta"><span style="color:${DOMAINS[DAYS[it.day][1]][1]}">Day ${it.day} · ${esc(DAYS[it.day][0])}</span><span>${objTag(it)} <span class="tag">${KIND[it.kind]}</span> ${mode === "cram" ? "Cram" : isNew ? "New" : "Review"}</span></div>`;
  let body = "", foot = "";
  if (it.kind === "type" || it.kind === "build" || it.kind === "lab") {
    const head = it.kind === "type" ? `<p class="q">${abbrify(esc(it.task))}</p>` : it.kind === "build" ? `<p class="q">${abbrify(esc(it.task))}</p>` : `<p class="q">${esc(it.f.replace(/^Day \d+ Lab - /, "Lab: "))}</p><p class="foot">${abbrify(esc(it.g))} ${ST.showSteps ? "" : "Type every line from memory; the prompt is your only hint."} Addresses here are examples; in Packet Tracer use the ones in your .pkt file.</p>`;
    body = head + termHTML(it) + stepList(it);
    if (run.done) foot = `${it.why ? `<p class="foot">${abbrify(esc(it.why))}</p>` : ""}${it.kind !== "type" ? `<details><summary class="foot">Full config</summary>${configBlock(it)}</details>` : ""}${guideBox(it.day)}${notesAnchor(it.day, `Day ${it.day} notes →`)}`;
  } else if (it.kind === "output") {
    body = `<pre class="out">${esc(it.x)}</pre><p class="q" style="font-size:1.1rem">${abbrify(esc(it.q))}</p><div class="opts">${run.order.map((i, k) => `<button class="btn opt${run.pick != null ? (i === it.c ? " right" : i === run.pick ? " wrong" : "") : ""}" data-o="${i}" ${run.pick != null ? "disabled" : ""}><span class="key">${"ABCD"[k]}</span>${esc(it.o[i])}</button>`).join("")}</div>`;
    if (run.pick != null) { run.done = true; foot = `<p>${run.pick === it.c ? '<b class="ok">Correct.</b>' : `<b class="bad">Not quite.</b> Answer: ${esc(it.o[it.c])}.`} ${abbrify(esc(it.why || ""))}</p>${notesAnchor(it.day, `Day ${it.day} notes →`)}`; }
  } else {
    body = `<p class="q">${abbrify(esc(it.q))}</p>${run.flipped ? `<div class="a"><pre class="term">${esc(it.a)}</pre><span class="foot">${esc(it.sec)}</span></div>` : `<div class="hint">Say or write the command, then tap Show answer.</div>`}`;
    if (run.flipped) run.done = true;
  }
  st.innerHTML = `<div class="card">${meta}${body}${foot}</div>
  <div class="row" style="margin-top:10px;justify-content:space-between"><button class="btn" id="undo" ${ST.undo ? "" : "disabled"}>↶ Undo</button>${it.kind === "recall" && !run.flipped ? `<button class="btn primary" id="flip">Show answer</button>` : ""}</div>
  ${run.done ? `<div style="margin-top:10px">${rateKeys(it.kind === "recall" ? 0 : suggest())}</div>` : ""}`;
  $("undo").onclick = undo;
  const fl = $("flip"); if (fl) fl.onclick = () => { run.flipped = true; render(); };
  const form = $("cmdform"); if (form) { form.onsubmit = e => { e.preventDefault(); submitLine($("cmd").value); }; if (focus || !("ontouchstart" in window)) $("cmd").focus({ preventScroll: !focus }); }
  const pk = $("peek"); if (pk) pk.onclick = peek;
  st.querySelectorAll("[data-o]").forEach(b => b.onclick = () => { run.pick = +b.dataset.o; render(); });
  st.querySelectorAll("[data-r]").forEach(b => b.onclick = () => rate(+b.dataset.r));
  const term = $("term"); if (term) term.scrollTop = term.scrollHeight;
}
function setMode(m) { mode = m; ["study", "cram", "browse", "today", "gloss"].forEach(x => $("m-" + x).setAttribute("aria-pressed", x === m)); if (["browse", "today", "gloss"].includes(m)) { cur = null; render(); } else build(); }
["study", "cram", "browse", "today", "gloss"].forEach(m => $("m-" + m).onclick = () => setMode(m));
$("reset").onclick = () => { $("confirm").hidden = false; };
$("reset-yes").onclick = () => { ST.items = {}; delete ST.undo; save(); $("confirm").hidden = true; build(); };
$("export").onclick = () => exportProgress(KEY, "ccna-cli-progress");
$("import").onchange = e => { const f = e.target.files[0]; if (f) importProgress(KEY, f, () => location.reload()); };
$("newper").value = ST.newPerDay || 25; $("newper").onchange = e => { ST.newPerDay = Math.max(1, +e.target.value || 25); save(); build(); };
document.addEventListener("keydown", e => {
  if (!cur || isPage()) return;
  const inField = e.target.closest("input,textarea,select");
  if (run.done && !inField && ["1", "2", "3", "4"].includes(e.key)) rate(+e.key);
  else if (!inField && cur.kind === "output" && run.pick == null && "abcd".includes(e.key.toLowerCase()) && e.key.length === 1) { run.pick = run.order["abcd".indexOf(e.key.toLowerCase())]; render(); }
  else if (!inField && cur.kind === "recall" && !run.flipped && (e.code === "Space" || e.key === "Enter")) { e.preventDefault(); run.flipped = true; render(); }
});
bindAcronyms(document); mountNav("cli"); renderTop(); renderPicker(); build();
