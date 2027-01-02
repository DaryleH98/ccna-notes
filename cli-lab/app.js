/* CCNA CLI lab: type commands at real prompts, read show output, build configs and rerun every JITL Packet Tracer lab from memory. */
const KEY = "ccna_cli_v1";
const ST = store(KEY, {});
ST.items = ST.items || {}; ST.sel = ST.sel || Object.fromEntries(DAY_IDS.map(d => [d, d <= tracker().done && DAYS[d][1] !== "B" ? 1 : 0]));
ST.kinds = ST.kinds || { type: 1, output: 1, build: 1, lab: 1, recall: 1, fault: 1, which: 1 };
if (!("fault" in ST.kinds)) ST.kinds.fault = 1;   // progress saved before find-the-fault labs existed
if (!("which" in ST.kinds)) ST.kinds.which = 1;   // and before the Which command? drills
ST.train = ST.train || { best: {}, runs: {} };
ST.topic = ST.topic || "v2"; wholeDays(ST.items);
const save = () => put(KEY, ST);
const KIND = { type: "Type the command", output: "Read the output", build: "Build the config", lab: "Packet Tracer labs", recall: "Command cards", fault: "Find the fault", which: "Which command?" };
ITEMS.forEach(it => it.obj = it.kind === "which" ? it.obj : objOf(it.day, it.kind === "type" ? it.task + " " + it.ans : it.kind === "output" ? it.x + " " + it.q + " " + it.o.join(" ") : it.kind === "recall" ? it.q + " " + it.a : (it.f || it.task) + " " + (it.g || "") + " " + it.s.map(s => s[1]).join(" ")));
ITEMS.forEach(it => it.id = it.id || it.kind[0] + it.day + "_" + hash(JSON.stringify(it.kind === "lab" ? it.f : it.kind === "output" ? it.x + it.q : it.kind === "recall" ? it.q : it.task)));
// several study guide configs share one task line ("Study guide config, Day 42: ..."): number the repeats so each drill
// has its own schedule. The first keeps its old id, so progress already saved stays with it.
{ const seen = {}; ITEMS.forEach(it => { seen[it.id] = (seen[it.id] || 0) + 1; if (seen[it.id] > 1) it.id += "_" + seen[it.id]; }); }

let mode = "study", queue = [], cur = null, run = null;
// ? and Tab work from every drill's commands, like a real switch or router
const IOSDB = buildIosDb(ITEMS);
// command cards whose answer is a command become typing drills (see typedSteps in ios.js); the rest stay flashcards
ITEMS.forEach(it => { if (it.kind === "recall") it.typed = typedSteps(it, IOSDB); });
if (ST.typeCards === undefined) ST.typeCards = 1;   // on unless turned off in the picker
if (ST.cmdInfo === undefined) ST.cmdInfo = 1;       // print what each command does after you type it
if (ST.rounds === undefined) ST.rounds = 1;         // learn new typed drills in three rounds: copy, from its purpose, from memory
ST.stage = ST.stage || {};
const typedNow = it => it.kind === "recall" && !!it.typed && !!ST.typeCards;
// drills where you type: with "Typing practice only" on, Study and Cram give only these
const needsTyping = it => ["type", "build", "lab", "fault", "which"].includes(it.kind) || typedNow(it);
const S = id => ST.items[id];
const pool = () => ITEMS.filter(it => ST.sel[it.day] && ST.kinds[it.kind] && topicOk(it, ST.topic) && (!ST.typeOnly || needsTyping(it)));
// Cram: every card from day 1 to your course day, whatever the day picker says; ratings do not change the schedule
const cramPool = () => cramSelect(ITEMS, tracker().done, ST.kinds, ST.topic, ST.sel).filter(it => !ST.typeOnly || needsTyping(it));
let glq = "";
const PAGES = ["browse", "today", "gloss", "tools"], MODES = ["study", "cram", ...PAGES];
const isPage = () => PAGES.includes(mode);
// new cards a day: 0 is a real choice (a reviews only day), so ?? keeps it; an empty or bad entry means 25
const newPerDay = () => ST.newPerDay ?? 25;
const newLeft = () => newLeftToday(newPerDay(), ST.newLog, todayKey());
const cramDays = () => cramLabel(tracker().done, ST.sel);
const isDue = it => S(it.id) && S(it.id).due <= now();
function build() {
  const p = pool();
  if (mode === "cram") queue = cramLeft(cramPool(), ST).sort(() => Math.random() - .5);   // carries on from where this pass got to
  else queue = studySelect(p, id => S(id), now(), newLeft());
  built = todayKey(); next();
}
let built = "";
onReturn(() => { if (mode === "study" && (!cur || (built !== todayKey() && !run.lines.length && !run.done && run.pick == null && !run.dv && !run.flipped))) { renderTop(); build(); } });
function steps(it) { return it.kind === "which" ? [[WHICHLAB.promptOf(run && run.dv ? run.dv.at : it.at[0]), it.a, ""]] : typedNow(it) ? it.typed : it.kind === "type" ? [[it.p, it.ans, it.why]] : it.s; }
// typed drills: command cards, sequences, builds, labs and fault fixes (not output questions or flashcards)
const typedDrill = it => !!it && it.kind !== "output" && it.kind !== "recall" && it.kind !== "which" || (!!it && typedNow(it));
const roundFor = it => mode === "study" && typedDrill(it) ? learnRound(ST.stage, it.id, !!S(it.id), ST.rounds) : 3;
function next() {
  cur = queue.shift() || null;
  run = cur ? { dev: cur.kind === "which" ? WHICHLAB.start(cur) : steps(cur) && steps(cur).length && cur.kind !== "output" ? DEV.create(steps(cur)[0][0], steps(cur).map(x => sampleOf(alts(x[1])[0])), steps(cur).map(x => x[0])) : null, step: 0, lines: [], help: null, draft: "", hist: [], hi: null, miss: 0, missed: new Set(), wrong: null, done: false, pick: null, flipped: false, order: cur.kind === "output" || cur.kind === "fault" || cur.kind === "which" ? (cur.o || cur.f).map((_, i) => i).sort(() => Math.random() - .5) : null } : null;
  if (run) { run.round = roundFor(cur); run.peeked = new Set(); run.asked = new Set(); run.secs = 0; run.lineT = Date.now(); }
  render();
}
// after a rating, another round or Undo you are down at the buttons: bring the new question back under the top bar
function toCard() { const gap = $("stage").getBoundingClientRect().top - $("appnav").getBoundingClientRect().height - 10; if (gap < 0) window.scrollTo({ top: Math.max(0, scrollY + gap), behavior: "instant" }); fitTerm(true); }
// start the same drill again in another round (after round 1)
function learnAgain(n) {
  const it = cur; ST.stage[it.id] = n; save(); queue.unshift(it); next(); toCard();
}
// another tab studied: drop what it already did from this queue, and move on if it did the card shown here
const waiting = x => mode === "cram" ? !cramState(ST).seen[x.id] : !S(x.id) || S(x.id).r === 1 || S(x.id).due <= now();
const catchUp = () => { const got = pull(); if (got) queue = queue.filter(waiting); return got; };
const pull = follow(KEY, ST, () => { queue = queue.filter(waiting); renderTop(); renderPicker(); if (isPage()) render(); else if (cur && (run.done || run.lines.length || run.dv || waiting(cur))) { renderCounts(); renderLedger(); } else next(); });
function rate(r) {
  if (!cur) return;
  catchUp();
  if (mode !== "cram") {
    const prev = S(cur.id), n = ivl(prev, r);
    ST.undo = { id: cur.id, prev: prev || null, day: todayKey() };
    if (!prev) ST.newLog = logNew(ST.newLog, todayKey(), 1);
    ST.items[cur.id] = { ...n, due: n.i && r > 1 ? dueAt(n.i, now()) : now() + 6e5, t: now(), r, miss: run.miss, asks: run.asked ? run.asked.size : 0, secs: Math.round(run.secs || 0) };
    save();
  }
  noteStudy(renderTop);
  if (mode === "cram") { cramMark(ST, cur.id, r); ST.undo = { id: cur.id, cram: r === 1 ? "miss" : "seen" }; save(); }
  if (run && run.round === 2) { ST.stage[cur.id] = roundAfter(2, run.miss); save(); }
  if (r === 1) queue.splice(Math.min(queue.length, 3), 0, cur);
  next(); toCard();
}
function undo() {
  catchUp(); const u = ST.undo; if (!canUndo(ST, mode)) return;
  if (u.cram) cramUndo(ST, u); else if (u.prev) ST.items[u.id] = u.prev; else { delete ST.items[u.id]; ST.newLog = logNew(ST.newLog, u.day || todayKey(), -1); }
  delete ST.undo; save();
  const it = ITEMS.find(x => x.id === u.id); queue = queue.filter(x => x.id !== u.id); if (cur && cur.id !== u.id) queue.unshift(cur); queue.unshift(it); next(); toCard();
}

/* the terminal */
// a global configuration command typed in a submode (router ospf 1 at R1(config-if)#): IOS runs it in global
// configuration and leaves the submode, as if exit had been typed. The drill does the same when the steps in between are
// only exit lines and the line answers the global step after them; a skipped line that configures something is not skipped
const SUBMODE = m => /^config-|^dhcp-config$/.test(m);
function implicitExit(val) {
  const s = steps(cur); let j = run.step;
  if (run.retry || !SUBMODE(modeOf(s[j][0]))) return null;
  while (j < s.length && SUBMODE(modeOf(s[j][0])) && alts(s[j][1]).some(a => /^exit$/i.test(a.trim()))) j++;
  return j > run.step && j < s.length && modeOf(s[j][0]) === "config" && acceptsFilled(val, s[j][1]) ? j : null;
}
function submitLine(val) {
  if (cur.kind === "which") return submitWhich(val);
  let st = steps(cur)[run.step], from = null;
  if (!val.trim()) return;
  if (!acceptsFilled(val, st[1])) { const j = implicitExit(val); if (j != null) {
    for (let k = run.step; k < j; k++) { const e = steps(cur)[k]; try { DEV.run(run.dev, modeOf(e[0]), "exit", e[0], { quiet: true }); } catch (x) { /* never break a drill */ } }
    from = st[0]; run.step = j; st = steps(cur)[j]; } }
  // command history, as on a router: every line typed in this drill, right or wrong, for Up and Down
  if (run.hist[run.hist.length - 1] !== val.trim()) run.hist.push(val.trim());
  run.hi = null;
  if (acceptsFilled(val, st[1])) {
    const canon = alts(st[1]).map(a => hasBlank(a) ? fillBlanks(val, a) : matchOne(val, a) ? a : null).find(Boolean), exact = norm(val).toLowerCase() === norm(canon).toLowerCase();
    let out = [], info = null; try { out = DEV.run(run.dev, modeOf(st[0]), val, st[0]); } catch (e) { out = []; }   // never let the simulation break a drill
    try { info = ST.cmdInfo ? describe(val, modeOf(st[0])) : null; } catch (e) { info = null; }
    run.lines.push({ p: from || st[0], v: val, ok: true, canon: exact ? null : canon, note: st[2], implicit: from ? `A global command in ${modeOf(from)} mode: IOS ran it in global configuration and left ${modeOf(from)}, as if you had typed exit.` : null, out, info, table: /^\s*(do\s+)?sh/i.test(val) });   // show output keeps its columns; messages wrap
    run.wrong = null; run.help = null; run.draft = "";
    if (!run.retry && run.lineT) { run.secs += Math.min(LINE_CAP_SECS, (Date.now() - run.lineT) / 1000); }
    run.lineT = Date.now();
    if (run.retry) { run.retryAt++; if (run.retryAt < run.retry.length) run.step = run.retry[run.retryAt]; else run.done = true; }
    else {
      run.step++;
      // lines you peeked come back once more, from memory, before the drill is done
      if (run.step >= steps(cur).length) { if (run.peeked && run.peeked.size) { run.retry = [...run.peeked].sort((a, b) => a - b); run.retryAt = 0; run.step = run.retry[0]; } else run.done = true; }
    }
  } else {
    if (run.round !== 1 && !run.retry && !run.missed.has(run.step)) { run.missed.add(run.step); run.miss++; }
    const bh = blankHint(val, st[1]);   // right command, wrong value: say which value
    run.wrong = { v: val, want: alts(st[1])[0], why: bh ? { msg: bh } : wrongModeHint(IOSDB, modeOf(st[0]), val) };
    run.help = null; run.draft = "";
  }
  render(true);
}
// ? anywhere in the line: show what can come next and keep the line, as IOS does
function askHelp(val) {
  const st = steps(cur)[run.step], line = val.replace(/\?+$/, "");
  run.help = { v: line + "?", lines: iosHelp(IOSDB, modeOf(st[0]), line + "?").lines };
  if (run.asked && !run.retry) run.asked.add(run.step);   // ? is allowed; how often you need it shapes the suggestion
  run.draft = line; run.wrong = null;
  render(true);
}
function tabComplete() {
  const el = $("cmd"); if (!el) return;
  const st = steps(cur)[run.step], done = iosComplete(IOSDB, modeOf(st[0]), el.value);
  if (done != null) { el.value = done; run.draft = done; }
  el.focus();
}
// Up (Ctrl+P) goes back through the lines typed in this drill, Down (Ctrl+N) forward again; past the newest is what you were typing
function histMove(dir) {
  const el = $("cmd"); if (!el || !run.hist.length) { if (el) el.focus(); return; }
  if (run.hi == null) { if (dir > 0) { el.focus(); return; } run.saved = el.value; run.hi = run.hist.length; }
  run.hi = Math.max(0, run.hi + dir);
  const v = run.hi >= run.hist.length ? (run.hi = null, run.saved || "") : run.hist[run.hi];
  el.value = v; run.draft = v; run.help = null;
  el.focus(); el.setSelectionRange(v.length, v.length);
}
function peek() { if (cur.kind === "which") { run.miss += 2; run.told = true; run.tries.push({ v: "(peeked)" }); return render(true); } const st = steps(cur)[run.step]; if (run.round !== 3 || run.retry) return; if (run.peeked) run.peeked.add(run.step); if (!run.missed.has(run.step)) { run.missed.add(run.step); run.miss++; } const a = alts(st[1])[0]; run.wrong = { v: "(peeked)", want: hasBlank(a) ? `${a}   (for example: ${sampleOf(a)})` : a }; render(true); }
const typedResult = () => cur.kind === "which" ? (run.miss ? suggestTyped({ miss: run.miss, lines: 3 }) : run.asked.size ? { r: 2, why: "you used ? to find the command" } : { r: 3, why: "" }) : suggestTyped({ miss: run.miss, lines: steps(cur).length, fault: cur.kind === "fault", asked: run.asked ? run.asked.size : 0, secs: run.secs || 0 });
function suggest() { if (cur.kind === "output") return run.pick === cur.c ? 3 : 1; return typedResult().r; }
// find the fault: a wrong diagnosis counts as one miss, then the fix is typed at the prompts
function pickFault(i) { if (run.pick != null) return; run.pick = i; if (i !== cur.c) run.miss++; render(true); }
// Which command? (which.js): the device, then the command, then the field. The day and the topic wait for the end, and no
// step shows a later answer: the right command is printed only after two wrong tries or Peek
const whichField = i => cur.f[i][0];
function pickDevice(d) { if (run.dv) return; run.dv = WHICHLAB.device(cur, d); run.tries = []; if (!run.dv.ok) run.miss++; render(true); }
function submitWhich(val) {
  if (!val.trim() || !run.dv || run.cmd) return;
  if (run.hist[run.hist.length - 1] !== val.trim()) run.hist.push(val.trim());
  run.hi = null; run.help = null; run.draft = "";
  let j; try { j = WHICHLAB.judge(cur, run.dev, run.dv.at, val); } catch (e) { j = { why: "It does not settle this clue." }; }
  if (j.ok) { const main = alts(cur.a).find(a => matchOne(val, a)), full = main || expandLine(val.trim(), "exec"); run.cmd = { v: val.trim(), full, lines: j.lines, marks: j.marks, via: j.via }; }
  else { run.tries.push({ v: val.trim(), ...j }); if (!j.free && !run.told) { run.miss++; if (run.tries.filter(t => !t.free).length >= 2) run.told = true; } }
  render(true);
}
function pickField(i) { if (!run.cmd || run.pick != null) return; run.pick = i; if (i !== 0) run.miss++; run.done = true; render(true); }
function whichTicks(it) {
  const d = run.dv, c = run.cmd, n = run.tries ? run.tries.filter(t => !t.free).length : 0, row = (ok, k, v) => `<li class="${ok ? "yes" : "no"}"><span>${k}:</span> ${v}</li>`, t = s => abbrify(esc(s));
  return !d ? "" : `<ul class="ticks">${row(d.ok, "Device", d.far ? `<b>${esc(d.far)}</b> is reasonable, now check the far end: <b>${esc(d.at)}</b>.` : d.ok ? `<b>${esc(d.at)}</b>` : `<b>${esc(d.was)}</b>. ${t(d.why)} Check <b>${esc(d.at)}</b>.`)}${
    c ? row(!run.told, "Command", `<code>${esc(c.full)}</code>${run.told ? " (shown to you)" : n ? " (second try)" : ""}`) : ""}${
    run.pick != null ? row(run.pick === 0, "Field", run.pick === 0 ? `<b>${esc(whichField(0))}</b>` : `<b>${esc(whichField(run.pick))}</b>. ${t(it.f[run.pick][1])} It is <b>${esc(whichField(0))}</b>.`) : ""}</ul>`;
}
function whichStep(it) {
  const ask = s => `<p class="q step">${s}</p>`, opts = (list, attr) => `<div class="opts">${list.map(([v, n], k) => `<button class="btn opt" ${attr}="${esc(v)}"><span class="key">${"ABCD"[k]}</span>${esc(n)}</button>`).join("")}</div>`;
  if (!run.dv) return ask("1. Which device do you check first?") + opts(it.dev.map(d => [d, d]), "data-dev");
  if (!run.cmd) return ask(`2. What do you type at ${esc(run.dv.at)}?`) + termHTML(it);
  if (!run.done) return (run.cmd.via ? `<p class="foot">That answers it too. The choices below are parts of <code>${esc(run.cmd.via)}</code>.</p>` : "") + ask("3. Which part of the output decides it?") + opts(run.order.map(i => [i, whichField(i)]), "data-field");
  const r = typedResult();
  return `<p class="typed"><span class="pr">${esc(WHICHLAB.promptOf(run.dv.at))}</span> ${esc(run.cmd.via || run.cmd.v)}${run.cmd.via || run.cmd.v.toLowerCase() === run.cmd.full.toLowerCase() ? "" : ` <span class="foot">= ${esc(run.cmd.full)}</span>`}</p>${exhibitHTML(run.cmd.lines.join("\n"), "out", run.cmd.marks)}<p><b>Why:</b> ${abbrify(esc(it.why))}</p>${r.why ? `<p class="foot">Hard suggested: ${esc(r.why)}.</p>` : ""}${notesAnchor(it.day, `Day ${it.day} notes →`)}`;
}
// the answer on the Browse and Today pages, where you ask to see it
const whichAnswer = it => `<p>Device: <b>${esc(it.at.join(" or "))}</b></p><pre class="term">${esc(alts(it.a)[0])}</pre><p>Field: <b>${esc(it.f[0][0])}</b>. ${abbrify(esc(it.why))}</p>`;
const rateKeys = sug => `<div class="rate">${RATES.map(([k, l, r]) => `<button class="btn ${k}${r === sug ? " suggest" : ""}" data-r="${r}">${l}<small>${r} · ${mode === "cram" ? "no schedule" : fmtIvl(r === 1 ? 0 : ivl(S(cur.id), r).i)}</small></button>`).join("")}</div>`;

function termHTML(it) {
  const all = steps(it), memory = it.kind === "lab" && !ST.showSteps;
  const hist = run.lines.map(l => `<span class="pr">${esc(l.p)}</span>${esc(l.v)}${l.canon ? `   <span class="dim">= ${esc(l.canon)}</span>` : ""}${l.out && l.out.length ? `\n<span class="devout${l.table ? "" : " devmsg"}">${l.table ? wrapLines(l.out.join("\n")) : esc(l.out.join("\n"))}</span>` : ""}${l.implicit ? `\n<span class="cmdinfo">! ${esc(l.implicit)}</span>` : ""}${l.info ? `\n<span class="cmdinfo">! ${esc(l.info.text)}${l.info.day ? ` (Day ${l.info.day})` : ""}</span>` : ""}`).join("\n");
  const curP = run.done ? "" : all[run.step][0];
  const w = run.wrong, why = w && w.why;
  const caret = (ios, p) => ios.map(l => `<span class="err">${esc(l.startsWith(" ") || l === "^" ? " ".repeat(p.length) + l : l)}</span>`).join("\n");
  const tries = it.kind !== "which" ? "" : run.tries.map(t => `<span class="pr">${esc(curP)}</span>${esc(t.v)}${t.ios ? "\n" + caret(t.ios, curP) : ""}${t.free || t.why ? `\n<span class="hint-line">${esc(t.free || t.why)}</span>` : ""}`).join("\n") + (run.told ? `\n<span class="dim">It is: </span><span class="ok">${esc(alts(it.a)[0])}</span>` : run.tries.some(t => !t.free) ? `\n<span class="hint-line">One more try.</span>` : "");
  const iosErr = why && why.ios ? caret(why.ios, curP) + "\n" : "";
  const hint = why && (why.hint || why.msg) ? `<span class="hint-line">${esc(why.hint || why.msg)}</span>\n` : "";
  const help = run.help ? `<span class="pr">${esc(curP)}</span>${esc(run.help.v)}\n<span class="helpout">${run.help.lines.map(l => { const c = (l.match(/^ *\S+ {2,}(?=\S)/) || [""])[0].length; return c ? `<span class="hl" style="--c:${c}ch">${esc(l)}</span>` : esc(l); }).join("\n")}</span>\n` : "";
  return `<div class="termbox"><pre class="term" id="term">${hist}${hist ? "\n" : ""}${tries}${tries ? "\n" : ""}${w ? `<span class="pr">${esc(curP)}</span><span class="bad">${esc(w.v)}</span>\n${iosErr}${hint}<span class="dim">% expected: </span><span class="ok">${esc(w.want)}</span>\n` : ""}${help}${run.done ? `<span class="ok">✓ ${it.kind === "type" ? "Correct" : it.kind === "fault" ? "Fixed" : "Config complete"}${run.miss ? ` · ${run.miss} line${run.miss > 1 ? "s" : ""} missed` : " · no misses"}${run.asked && run.asked.size ? ` · ? on ${run.asked.size} of ${all.length}` : ""}${run.secs ? ` · ${fmtSecs(run.secs)}` : ""}</span>${run.round !== 1 && typedResult().why ? `\n<span class="dim">Hard suggested: ${esc(typedResult().why)}.</span>` : ""}` : hist || tries || run.wrong || run.help ? "" : `<span class="dim">${it.kind === "lab" ? "Start the lab at the prompt below." : "Type at the prompt below."} ? lists what can come next, Tab finishes a word.</span>`}</pre>
  ${run.done ? "" : roundCue(it)}${run.done ? "" : `<form id="cmdform" class="cmdrow" autocomplete="off"><span class="pr">${esc(curP)}</span><input id="cmd" class="cmd" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="Type the command at ${esc(curP)}" placeholder="${run.wrong || run.told ? "type it correctly to continue" : "type the command"}"><span class="cmdkeys"><button class="btn small" type="button" id="qhelp" title="Show what can come next (?)" aria-label="Help: what can come next">?</button><button class="btn small" type="button" id="tabkey" title="Finish the word (Tab)" aria-label="Tab: finish the word">Tab</button><button class="btn small" type="button" id="histup" title="Previous command (Up arrow or Ctrl+P)" aria-label="Previous command"${run.hist.length ? "" : " disabled"}>↑</button><button class="btn small" type="button" id="histdown" title="Next command (Down arrow or Ctrl+N)" aria-label="Next command"${run.hist.length ? "" : " disabled"}>↓</button><button class="btn small" type="submit" aria-label="Enter">↵</button></span></form>
  <div class="row foot">${all.length > 1 ? `Line ${run.step + 1} of ${all.length}${memory ? " · from memory" : ""}` : ""}${run.round === 3 && !run.retry && !run.told ? `<button class="btn small" id="peek" type="button">Peek</button>` : ""}${!memory && it.kind !== "type" ? "" : ""}</div>`}</div>`;
}
// what the round shows above the prompt: the command to copy, its purpose, or a reminder that this line was peeked
function roundCue(it) {
  const st = steps(it)[run.step]; if (!st) return "";
  const a = alts(st[1])[0], line = hasBlank(a) ? sampleOf(a) : a;
  if (run.retry) return `<p class="roundcue"><b>Round 3: From memory.</b> You peeked at this line, so type it again without help (line ${run.retryAt + 1} of ${run.retry.length} to redo).</p>`;
  if (run.round === 1) return `<p class="roundcue"><b>Round 1 of 3: Copy the command.</b> Type exactly this: <code>${esc(line)}</code></p>`;
  if (run.round === 2) return `<p class="roundcue"><b>Round 2 of 3: Work out the command from what it does.</b> This line: ${esc(purposeCue(line, modeOf(st[0]), st[2]))} Type the command yourself; ? and Tab help, and Peek is off.</p>`;
  return "";
}
// a requirement with its exact values in bold (addresses, interfaces, VLAN, AD and other numbers, names), so what the
// drill asks for stands out. Takes escaped text and returns HTML.
const EMPH_STOP = /^(the|a|an|and|or|to|for|of|on|in|it|its|this|that|with|from|by|as|is|at|be|exec|ios|acl|acls|standard|extended|string|database|called|line|lines|server|servers|mode|account|accounts|list|lists|names?)$/i;
const EMPH_RE = new RegExp([
  "##[^#]+##",                                                                                  // ## a description ##
  "(?:[0-9A-Fa-f]{1,4}:){1,7}:?(?:[0-9A-Fa-f]{1,4})?(?::[0-9A-Fa-f]{1,4})*(?:\\/\\d{1,3})?(?![\\w:])|::\\/0",   // IPv6
  "\\b\\d{1,3}(?:\\.\\d{1,3}){3}(?:\\/\\d{1,2})?\\b",                                               // IPv4, with a prefix length
  "\\b(?:GigabitEthernet|FastEthernet|Serial|Gi|Fa|Se|Te|G|F|S)\\d+(?:\\/\\d+){1,2}(?:\\.\\d+)?(?:(?: to )(?:Gi|Fa|G|F)\\d+(?:\\/\\d+)+|(?: - |-)\\d+(?:\\/\\d+)*)?\\b",
  "\\b(?:Loopback|Tunnel|Port-channel|Vlan)\\s?\\d+\\b",
  "\\b\\d+(?:\\.\\d+)?(?:\\s?(?:Mbps|Gbps|kbps|Mb\\/s|seconds|minutes|hours|days|bits?|bytes?)\\b|%)",                       // a speed, a time or a share
  "\\b(?:native VLAN|VLANs?|AD|area|process|group|priority|ACL|AS|cost|stratum|modulus|reference bandwidth|hello|dead|lease|level)\\s+\\d+(?:(?:,\\s?|,? and |-)\\d+)*\\b",
  "\\b(?:named|name|domain|user|username|secret|password|community|pool|policy map|class map|key)\\s+[A-Za-z0-9_.@-]+"
].join("|"), "g");
function emph(html) {
  return String(html).replace(EMPH_RE, (m, at, all) => {
    const before = all[at - 1] || " ";
    // an IPv6 address has :: or at least three colons, and never follows a letter or digit (R1: is a device, not an address)
    if (/:/.test(m) && !/^##/.test(m) && m !== "::/0" && (/[A-Za-z0-9]/.test(before) || !(/::/.test(m) || (m.match(/:/g) || []).length >= 3))) return m;
    const k = m.match(/^(named|name|domain|user|username|secret|password|community|pool|policy map|class map|key)\s+(\S+)$/);
    if (k) { const v = k[2].replace(/[.,;:]+$/, ""), tail = k[2].slice(v.length);
      // a lowercase word is a value only where a value must follow (a password, user or domain), not after named or pool
      const plain = !/[A-Z0-9_.@]/.test(v) && !/^(user|username|secret|password|domain|key|community)$/.test(k[1]);
      return EMPH_STOP.test(v) || plain || v.length < 2 ? m : `${k[1]} <b>${v}</b>${tail}`; }
    return `<b>${m}</b>`;
  });
}
// A drill that starts inside a mode (R1(config-router)#, SW1(config-if)#) says which command got you there, so the task
// is never a guess: router ospf 1 or router rip, line vty 0 15 or line console 0, and so on.
function alreadyIn(it, prompt, answers) {
  const mode = modeOf(prompt), t = [it.task, it.q, it.g, ...answers].filter(Boolean).join(" "), num = re => ((t.match(re) || [])[1] || "").replace(/[,.;:]+$/, "") || null;
  const iface = (it.task || it.q || it.g || "").match(/\b(?:Gi|Fa|G|F)\d+(?:\/\d+){1,2}\b/);
  switch (mode) {
    case "config-router": return /\bRIP\b/i.test(t) ? "router rip" : /EIGRP/i.test(t) || (it.day === 25 && !/area/.test(t)) ? `router eigrp ${num(/\bAS (\d+)/) || 100}` : `router ospf ${num(/process (\d+)/) || 1}`;
    case "config-rtr": return "ipv6 router ospf 1";
    case "config-line": return /VTY|SSH|remote|telnet|access-class|login local/i.test(t) ? "line vty 0 15" : "line console 0";
    case "config-vlan": return `vlan ${num(/VLAN (\d+)/i) || 10}`;
    case "config-subif": return `interface g0/0.${num(/VLAN (\d+)/i) || 10}`;
    case "config-if": return iface ? `interface ${iface[0].toLowerCase()}` : null;
    case "config-if-range": return /G0\/1 and G0\/2|Gi0\/1 and Gi0\/2|WLC|EtherChannel/i.test(t) ? "interface range g0/1 - 2" : null;
    case "config-ext-nacl": return `ip access-list extended ${num(/named (?:extended )?ACL (\S+)/i) || "WEB"}`;
    case "config-std-nacl": return `ip access-list standard ${num(/named (?:standard )?ACL (\S+)/i) || "MGMT"}`;
    case "dhcp-config": return `ip dhcp pool ${num(/pool (\S+)/i) || "LAN10"}`;
    case "config-cmap": return "class-map match-any VOICE";
    case "config-pmap": return "policy-map WAN-OUT";
    case "config-pmap-c": return "policy-map WAN-OUT, then class VOICE";
    case "config-nd-raguard": return "ipv6 nd raguard policy HOSTS";
    case "config-server-tacacs": return "tacacs server TAC1";
    case "config-radius-server": return "radius server RAD1";
    case "config-arp-nacl": return `arp access-list ${num(/ARP ACL (\S+)/) || "STATIC_HOSTS"}`;
  }
  return null;
}
function alreadyHTML(it) {
  const st = steps(it); if (!st || !st.length || it.kind === "lab") return "";
  const prompt = st[0][0], mode = modeOf(prompt); if (!/^(config-|dhcp-config)/.test(mode)) return "";
  const answers = st.map(x => alts(x[1])[0]);
  if (/^int/i.test(answers[0])) return "";   // the drill is to choose the interface itself
  const cmd = alreadyIn(it, prompt, answers), what = cmd ? `<code>${esc(cmd)}</code>` : mode === "config-if-range" ? "the interface range command for the ports this task is about" : "the interface command for the port this task is about";
  return `<p class="foot ctx">Already entered: ${what}, which is why the prompt is <code>${esc(prompt)}</code>.</p>`;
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
  $("typecards").checked = !!ST.typeCards; $("typeonly").checked = !!ST.typeOnly; $("cmdinfo").checked = !!ST.cmdInfo; $("rounds").checked = !!ST.rounds;
}
bindDayChips($("days"), ST.sel, () => { save(); renderPicker(); isPage() ? render() : build(); });
$("kinds").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; ST.kinds[b.dataset.k] = ST.kinds[b.dataset.k] ? 0 : 1; save(); renderPicker(); build(); };
$("showsteps").onchange = e => { ST.showSteps = e.target.checked; save(); render(); };
const setTyping = (k, v) => { ST[k] = v ? 1 : 0; save(); renderPicker(); isPage() ? render() : build(); };
$("typecards").onchange = e => setTyping("typeCards", e.target.checked);
$("typeonly").onchange = e => setTyping("typeOnly", e.target.checked);
$("cmdinfo").onchange = e => { ST.cmdInfo = e.target.checked ? 1 : 0; save(); };
$("rounds").onchange = e => { ST.rounds = e.target.checked ? 1 : 0; save(); build(); };
function renderTop() { $("tracker").innerHTML = trackerHTML(); bindTracker(() => { renderTop(); renderCotd(); renderPicker(); if (mode === "cram") build(); }); }
function renderCounts() {
  if (mode === "tools") { $("counts").innerHTML = `<span>Tools</span>`; return; }
  if (mode === "cram") { $("counts").innerHTML = cramCountsHTML(cramDays(), queue.length + (cur ? 1 : 0), cramPool(), ST) + `<button class="btn small" id="typeonly-quick" aria-pressed="${!!ST.typeOnly}" title="Only drills where you type the commands">⌨ Typing only</button>`; $("typeonly-quick").onclick = () => setTyping("typeOnly", !ST.typeOnly); $("cram-restart").onclick = () => { cramReset(ST); save(); build(); }; return; }
  if (mode === "gloss") { $("counts").innerHTML = `<span>Terms <b>${glossarySearch(glq).length}</b></span>`; return; }
  if (isPage()) { $("counts").innerHTML = `<span>Drills <b>${pool().length}</b></span>`; return; }
  $("counts").innerHTML = countsHTML(sessionCounts(cur ? [cur, ...queue] : queue, x => S(x)));
}function renderLedger() {
  if (mode === "cram") { $("ledger").innerHTML = cramLedgerHTML(cramPool(), ST); return; }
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
// On a PC the question, the terminal and the prompt stay in one window: the terminal gets the height that is left, and its
// output (a long ? list, a show command) scrolls inside it. The page moves only when one of them would be out of sight.
const onPC = () => matchMedia("(hover:hover) and (pointer:fine)").matches;
function fitTerm(typing) {
  const term = $("term"), form = $("cmdform"), card = document.querySelector("#stage .card"); if (!card || !onPC()) return;
  if (!form && typing) { const gap = card.getBoundingClientRect().top - $("appnav").getBoundingClientRect().height - 10; if (gap < 0) window.scrollTo({ top: scrollY + gap, behavior: "instant" }); }   // done: back to the question; the rating buttons are pinned
  if (!term || !form) return;
  const nav = $("appnav").getBoundingClientRect().height + 10, top = e => e.getBoundingClientRect().top, end = e => e.getBoundingClientRect().bottom;
  const room = innerHeight - nav - (top(term) - top(card)) - (end(form) - end(term)) - 30;
  term.style.maxHeight = Math.max(140, room) + "px";
  if (!typing || (top(card) >= nav - 12 && end(form) <= innerHeight)) return;
  const fits = end(form) - top(card) <= innerHeight - nav;
  window.scrollTo({ top: scrollY + (fits ? top(card) - nav : end(form) - innerHeight + 24), behavior: "instant" });
}
addEventListener("resize", () => fitTerm(false));
function render(focus) {
  $("cotd").hidden = !!cur && cur.kind === "which" && !run.done && !!cotdCmd && accepts(cotdCmd, cur.a);   // the command of the day can be the answer
  renderCounts(); renderLedger();
  const st = $("stage");
  if (mode === "tools") { renderTools(st); return; }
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
      ${ds.filter(i => i.kind === "fault").map(i => `<details><summary>Fault: ${esc(i.task)}</summary>${exhibitHTML(i.x, "out")}<p><b class="ok">${esc(i.o[i.c])}.</b> ${abbrify(esc(i.why))}</p>${configBlock(i)}</details>`).join("")}
      ${ds.filter(i => i.kind === "which").map(i => `<details><summary>Which command? ${esc(i.task)}</summary>${whichAnswer(i)}</details>`).join("")}
      ${ds.filter(i => i.kind === "output").map(i => `<details><summary>Output: ${esc(i.q)}</summary>${exhibitHTML(i.x, "out")}<p><b class="ok">${esc(i.o[i.c])}</b>${i.why ? " " + esc(i.why) : ""}</p></details>`).join("")}</div>`; }).join("") || "<p>Select at least one day.</p>";
    return;
  }
  if (mode === "today") {
    const tk = new Date().toDateString(), done = ITEMS.filter(i => S(i.id) && new Date(S(i.id).t).toDateString() === tk), weak = done.filter(i => S(i.id).r <= 2).sort((a, b) => S(a.id).r - S(b.id).r);   /* Again first, as in Anki */
    st.innerHTML = `<div class="panel"><h3>Today: ${done.length} drills · ${weak.length} to drill again</h3><div class="list">${weak.map(i => `<details><summary><span class="eyebrow" style="margin-right:8px;color:var(--${S(i.id).r === 1 ? "again" : "hard"})">${S(i.id).r === 1 ? "Again" : "Hard"} · D${i.day}</span>${esc(i.kind === "lab" ? i.f : i.kind === "output" ? i.q : i.kind === "recall" ? i.q : i.task)}</summary>${i.kind === "lab" || i.kind === "build" || i.kind === "fault" ? configBlock(i) : i.kind === "type" ? `<pre class="term"><span class="pr">${esc(i.p)}</span>${esc(alts(i.ans)[0])}</pre>` : i.kind === "output" ? `<pre class="out">${esc(i.x)}</pre><p class="ok">${esc(i.o[i.c])}</p>` : i.kind === "which" ? whichAnswer(i) : `<code>${esc(i.a)}</code>`}</details>`).join("") || `<p class="foot">Nothing missed today.</p>`}</div></div>`;
    return;
  }
  if (!cur) {
    if (mode === "cram") {
      st.innerHTML = `<div class="card done"><h2>Cram done: ${cramDays()}</h2><p class="foot">${cramPool().length ? (cramState(ST).miss ? cramState(ST).miss + " missed this pass. Your schedule did not change." : "No misses this pass. Your schedule did not change.") : "No cards for these days with the current filters."}</p><div class="row"><button class="btn primary" id="again">Cram again</button><button class="btn" id="tostudy">Back to Study due</button></div></div>`;
      $("again").onclick = () => { cramReset(ST); save(); build(); }; $("tostudy").onclick = () => setMode("study");
      return;
    }
    const p = pool();
    st.innerHTML = `<div class="card done"><h2>${p.length ? "Done for now" : "Pick a day to start"}</h2><p class="foot">${p.length ? (newLeft() === 0 ? (newPerDay() === 0 ? `New ones a day is set to 0, so only reviews appear (change it at the bottom). ` : `You have studied today's ${newPerDay()} new ones (change it at the bottom). `) : "") + "Cram for another pass, or rerun a lab from memory." : "Open the day picker above."}</p>${p.length ? `<div class="row"><button class="btn primary" id="again">Cram ${cramDays()}</button><button class="btn" id="totoday">Today's results</button></div>${keepStudyingHTML(moreNew(p, id => S(id), 10).length, reviewAhead(p, id => S(id), now(), 10).length)}` : ""}</div>`;
    const b = $("again"); if (b) { b.onclick = () => setMode("cram"); $("totoday").onclick = () => setMode("today"); }
    const mn = $("morenew"); if (mn) mn.onclick = () => { queue = moreNew(p, id => S(id), 10); next(); };
    const ah = $("ahead"); if (ah) ah.onclick = () => { queue = reviewAhead(p, id => S(id), now(), 10); next(); };
    return;
  }
  const it = cur, isNew = !S(it.id);
  const meta = it.kind === "which" && !run.done ? `<div class="meta"><span></span><span><span class="tag">${KIND.which}</span> ${mode === "cram" ? "Cram" : isNew ? "New" : "Review"}</span></div>` : `<div class="meta"><span style="color:var(--dom-${DAYS[it.day][1]},${DOMAINS[DAYS[it.day][1]][1]})">Day ${it.day} · ${esc(DAYS[it.day][0])}</span><span>${objTag(it)} <span class="tag">${KIND[it.kind]}</span> ${mode === "cram" ? "Cram" : isNew ? "New" : "Review"}</span></div>`;
  let body = "", foot = "";
  // two halves side by side on a wide screen (what to read, then where to answer); on anything narrower one below the other
  const two = (cls, a, b) => a && b ? `<div class="two ${cls}"><div>${a}</div><div>${b}</div></div>` : a + b;
  if (it.kind === "type" || it.kind === "build" || it.kind === "lab" || typedNow(it)) {
    const blanks = steps(it).some(x => hasBlank(x[1])) ? `<p class="foot">Capital words are yours to fill in: NAME, PASS, IP, MASK, N, TEXT. Use any valid value.</p>` : "";
    const head = typedNow(it) ? `<p class="q">${abbrify(emph(esc(it.q)))}</p>${blanks}${alreadyHTML(it)}` : it.kind === "type" ? `<p class="q">${abbrify(emph(esc(it.task)))}</p>${blanks}${alreadyHTML(it)}` : it.kind === "build" ? `<p class="q">${abbrify(emph(esc(it.task)))}</p>${alreadyHTML(it)}` : `<p class="q">${esc(it.f.replace(/^Day \d+ Lab - /, "Lab: "))}</p><p class="labreq">${abbrify(emph(esc(it.g)))}</p><p class="foot">${ST.showSteps ? "" : "Type every line from memory; the prompt is your only hint."} Addresses here are examples; in Packet Tracer use the ones in your .pkt file.</p>`;
    // a lab shows its network from the day page (cli-lab/topologies.js) when that diagram matches the drill's addresses
    const topo = it.kind === "lab" && typeof TOPOS !== "undefined" && TOPOS[it.id] ? `<details class="topobox" open><summary>Topology</summary>${TOPOS[it.id]}</details>` : "";
    body = topo ? two("lab", head + topo, termHTML(it) + stepList(it)) : head + termHTML(it) + stepList(it);
    if (run.done && typedNow(it)) foot = `<p class="foot">Command card · ${esc(it.sec || "")}. Answer: <code>${esc(it.a)}</code></p>${notesAnchor(it.day, `Day ${it.day} notes →`)}`;
    else if (run.done) foot = `${it.why ? `<p class="foot">${abbrify(esc(it.why))}</p>` : ""}${it.kind !== "type" ? `<details><summary class="foot">Full config</summary>${configBlock(it)}</details>` : ""}${guideBox(it.day)}${notesAnchor(it.day, `Day ${it.day} notes →`)}`;
  } else if (it.kind === "which") {
    body = two("read", `<p class="q${run.done ? " said" : ""}">${abbrify(emph(esc(it.task)))}</p>${whichTicks(it)}`, whichStep(it));
  } else if (it.kind === "fault") {
    const opts = `<p class="q" style="font-size:1.05rem">${abbrify(esc(it.q))}</p><div class="opts${run.pick != null ? " picked" : ""}">${run.order.map((i, k) => `<button class="btn opt${run.pick != null ? (i === it.c ? " right" : i === run.pick ? " wrong" : "") : ""}" data-f="${i}" ${run.pick != null ? "disabled" : ""}><span class="key">${"ABCD"[k]}</span>${abbrify(esc(it.o[i]))}</button>`).join("")}</div>`;
    body = `<p class="q">${abbrify(emph(esc(it.task)))}</p><p class="foot">${abbrify(emph(esc(it.sym)))}</p>`;
    let side = opts; if (run.pick != null) side += `<p>${run.pick === it.c ? '<b class="ok">Right.</b>' : `<b class="bad">Not quite.</b> It is: ${esc(it.o[it.c])}.`} Now fix it.</p>` + termHTML(it);
    body += two("read", exhibitHTML(it.x, "out"), side);
    if (run.done) foot = `<p class="foot">${abbrify(esc(it.why))}</p>${guideBox(it.day)}${notesAnchor(it.day, `Day ${it.day} notes →`)}`;
  } else if (it.kind === "output") {
    body = two("read", exhibitHTML(it.x, "out"), `<p class="q" style="font-size:1.1rem">${abbrify(esc(it.q))}</p><div class="opts">${run.order.map((i, k) => `<button class="btn opt${run.pick != null ? (i === it.c ? " right" : i === run.pick ? " wrong" : "") : ""}" data-o="${i}" ${run.pick != null ? "disabled" : ""}><span class="key">${"ABCD"[k]}</span>${esc(it.o[i])}</button>`).join("")}</div>`);
    if (run.pick != null) { run.done = true; foot = `<p>${run.pick === it.c ? '<b class="ok">Correct.</b>' : `<b class="bad">Not quite.</b> Answer: ${esc(it.o[it.c])}.`} ${abbrify(esc(it.why || ""))}</p>${notesAnchor(it.day, `Day ${it.day} notes →`)}`; }
  } else {
    body = `<p class="q">${abbrify(esc(it.q))}</p>${run.flipped ? `<div class="a"><pre class="term">${esc(it.a)}</pre><span class="foot">${esc(it.sec)}</span></div>` : `<div class="hint">Say or write the command, then tap Show answer.</div>`}`;
    if (run.flipped) run.done = true;
  }
  const asking = run.done || run.flipped;   // once you have answered: the step by step chat is a tap away
  st.innerHTML = `<div class="card">${meta}${body}${foot}${asking ? askHTML() : ""}</div>
  <div class="row" style="margin-top:10px;justify-content:space-between"><button class="btn" id="undo" ${canUndo(ST, mode) ? "" : "disabled"}>↶ Undo</button>${it.kind === "recall" && !typedNow(it) && !run.flipped ? `<button class="btn primary" id="flip">Show answer</button>` : ""}</div>
  ${run.done && run.round === 1 ? `<div class="row finish" style="margin-top:10px"><button class="btn primary" id="round2">Round 2: work it out from what it does →</button></div><p class="foot">Copying doesn't change your schedule. Round 2 hides the commands and shows only what each line does. Round 3, on a later day, is from memory: just the prompt.</p>` : run.done ? `<div class="finish" style="margin-top:10px">${rateKeys(it.kind === "recall" && !typedNow(it) ? 0 : suggest())}</div>` : ""}`;
  $("undo").onclick = undo;
  // Ask Claude: the drill, what it showed, its answer, and how it went
  if (asking) bindAsk(st, () => {
    const lines = steps(it) ? steps(it).map(x => x[0] + " " + sampleOf(alts(x[1])[0])).join("\n") : "";
    const answer = it.kind === "which" ? `On ${it.at.join(" or ")}, ${alts(it.a)[0]}. ${it.f[0][0]}. ${it.why}` : it.kind === "output" ? `${it.o[it.c]}. ${it.why || ""}` : it.kind === "fault" ? `${it.o[it.c]}. Fix:\n${lines}\n${it.why || ""}` : it.kind === "recall" && !typedNow(it) ? it.a : `${lines}${it.why ? "\n" + it.why : ""}`;
    return askClaudePrompt({ app: "CCNA CLI lab", day: it.day, title: DAYS[it.day][0], obj: it.obj && it.obj !== OFF ? it.obj : "", q: [it.task, it.sym, it.q].filter(Boolean).join(" "), out: it.kind === "which" ? run.cmd && run.cmd.lines.join("\n") : it.x, a: answer,
      note: run.miss ? `I missed ${run.miss} time${run.miss > 1 ? "s" : ""} on this drill.` : "" });
  });
  const fl = $("flip"); if (fl) fl.onclick = () => { run.flipped = true; render(); };
  const form = $("cmdform");
  if (form) {
    const cmd = $("cmd");
    cmd.value = run.draft || "";
    form.onsubmit = e => { e.preventDefault(); submitLine(cmd.value); };
    cmd.oninput = () => { if (cmd.value.endsWith("?")) askHelp(cmd.value); else run.draft = cmd.value; };
    cmd.onkeydown = e => {
      if (e.key === "Tab") { e.preventDefault(); tabComplete(); }
      else if (e.key === "ArrowUp" || (e.ctrlKey && (e.key === "p" || e.key === "P"))) { e.preventDefault(); histMove(-1); }
      else if (e.key === "ArrowDown" || (e.ctrlKey && (e.key === "n" || e.key === "N"))) { e.preventDefault(); histMove(1); }
    };
    $("histup").onclick = () => histMove(-1); $("histdown").onclick = () => histMove(1);
    $("qhelp").onclick = () => askHelp(cmd.value);
    $("tabkey").onclick = tabComplete;
    if (focus || !("ontouchstart" in window)) { cmd.focus({ preventScroll: !focus || onPC() }); cmd.setSelectionRange(cmd.value.length, cmd.value.length); }
  }
  const pk = $("peek"); if (pk) pk.onclick = peek;
  const r2 = $("round2"); if (r2) r2.onclick = () => learnAgain(2);
  st.querySelectorAll("[data-o]").forEach(b => b.onclick = () => { run.pick = +b.dataset.o; render(); });
  st.querySelectorAll("[data-f]").forEach(b => b.onclick = () => pickFault(+b.dataset.f));
  st.querySelectorAll("[data-dev]").forEach(b => b.onclick = () => pickDevice(b.dataset.dev));
  st.querySelectorAll("[data-field]").forEach(b => b.onclick = () => pickField(+b.dataset.field));
  st.querySelectorAll("[data-r]").forEach(b => b.onclick = () => rate(+b.dataset.r));
  fitTerm(focus);
  const term = $("term"); if (term) term.scrollTop = term.scrollHeight;
}
function setMode(m) { quitRound(); mode = m; MODES.forEach(x => $("m-" + x).setAttribute("aria-pressed", x === m)); if (PAGES.includes(m)) { cur = null; render(); } else build(); }
MODES.forEach(m => $("m-" + m).onclick = () => setMode(m));
$("reset").onclick = () => { $("confirm").hidden = false; };
$("reset-yes").onclick = () => { ST.items = {}; ST.newLog = {}; delete ST.undo; save(); $("confirm").hidden = true; build(); };
$("export").onclick = () => exportProgress(KEY, "ccna-cli-progress");
$("import").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) importProgress(KEY, f, () => location.reload()); };
mountBackup($("export").parentElement);   // the full backup: every app and the notes, in one file
$("newper").value = newPerDay(); $("newper").onchange = e => { const v = String(e.target.value).trim(), n = Math.round(+v); ST.newPerDay = v === "" || !isFinite(n) ? 25 : Math.min(500, Math.max(0, n)); e.target.value = ST.newPerDay; save(); build(); };
document.addEventListener("keydown", e => {
  if (!cur || isPage() || e.ctrlKey || e.metaKey || e.altKey) return;   // Ctrl+C copies the output; it does not answer C
  const inField = e.target.closest("input,textarea,select");
  if (run.done && !inField && ["1", "2", "3", "4"].includes(e.key)) rate(+e.key);
  else if (!inField && cur.kind === "output" && run.pick == null && "abcd".includes(e.key.toLowerCase()) && e.key.length === 1) { run.pick = run.order["abcd".indexOf(e.key.toLowerCase())]; render(); }
  else if (!inField && cur.kind === "fault" && run.pick == null && "abcd".includes(e.key.toLowerCase()) && e.key.length === 1) pickFault(run.order["abcd".indexOf(e.key.toLowerCase())]);
  else if (!inField && cur.kind === "which" && !run.done && "abcd".includes(e.key.toLowerCase()) && e.key.length === 1) { const k = "abcd".indexOf(e.key.toLowerCase()); if (!run.dv) { if (cur.dev[k]) pickDevice(cur.dev[k]); } else if (run.cmd) pickField(run.order[k]); }
  else if (!inField && cur.kind === "recall" && !typedNow(cur) && !run.flipped && (e.code === "Space" || e.key === "Enter")) { e.preventDefault(); run.flipped = true; render(); }
});
/* command of the day */
let cotdCmd = "";
function renderCotd() {
  const it = commandOfDay(ITEMS, tracker().done, todayKey(), x => x.obj !== OFF && (x.kind === "type" || x.typed));
  if (!it) { $("cotd").innerHTML = ""; return; }
  const cmd = it.kind === "type" ? alts(it.ans)[0] : it.a.split("\n")[0];
  cotdCmd = cmd;
  $("cotd").innerHTML = `<div class="cotd"><div><span class="eyebrow">Command of the day · ${notesAnchor(it.day, "Day " + it.day)}</span><code>${esc(cmd)}</code><span class="foot">${abbrify(esc(it.kind === "type" ? it.task : it.q))}</span></div><button class="btn small" id="cotd-go">Practice it</button></div>`;
  $("cotd-go").onclick = () => practice(it);
}
// put one drill first in Study, keeping the rest of the queue
function practice(it) {
  setMode("study");
  queue = queue.filter(x => x.id !== it.id);
  if (cur && cur.id !== it.id) queue.unshift(cur);
  queue.unshift(it);
  next();
  $("stage").scrollIntoView({ behavior: onPC() ? "instant" : "smooth", block: "start" }); fitTerm(true);
}

/* Tools: explain config, explain output, speed trainer, reference */
const TOOLS = [["explain", "Explain config"], ["output", "Explain output"], ["trainer", "Speed trainer"], ["devices", "On the device"], ["ref", "Reference"]];
let toolText = { explain: "", output: "" }, round = null, roundTimer = null;
const dayLink = d => d ? notesAnchor(d, "Day " + d, "daylink") : "";
const faultList = fs => fs.length ? `<ul class="faults">${fs.map(f => `<li class="${f.info ? "info" : "warn"}">${esc(f.msg)} ${dayLink(f.day)}</li>`).join("")}</ul>` : `<p class="ok">No faults found by the checks this lab knows.</p>`;
function renderTools(st) {
  const tool = ST.tool || "explain";
  st.innerHTML = `<div class="tooltabs" role="tablist">${TOOLS.map(([k, n]) => `<button class="chip" role="tab" data-tool="${k}" aria-pressed="${k === tool}">${n}</button>`).join("")}</div><div id="toolbody"></div>`;
  st.querySelectorAll("[data-tool]").forEach(b => b.onclick = () => { quitRound(); ST.tool = b.dataset.tool; save(); render(); });
  const body = $("toolbody");
  if (tool === "explain" || tool === "output") {
    const isCfg = tool === "explain";
    body.innerHTML = `<div class="panel"><p class="foot">${isCfg ? "Paste a show running-config. Each line is explained, and common faults are flagged." : "Paste the output of one of these: " + OUTPUT_TYPES.map(o => o.name).join(", ") + "."} Nothing leaves your phone.</p>
      <textarea id="tooltext" class="pastebox" spellcheck="false" autocapitalize="off" placeholder="${isCfg ? "hostname R1&#10;interface GigabitEthernet0/0&#10; ip address ..." : "R1#show ip interface brief&#10;Interface  IP-Address ..."}">${esc(toolText[tool])}</textarea>
      <div class="row"><button class="btn primary" id="tool-go">Explain</button>${isCfg ? `<button class="btn" data-sample="cfg">Try an example</button>` : OUTPUT_TYPES.map(o => `<button class="btn small" data-sample="${o.id}">${esc(o.name.replace("show ", ""))}</button>`).join("")}<button class="btn small" id="tool-clear">Clear</button></div></div><div id="toolout"></div>`;
    const ta = $("tooltext");
    const go = () => { toolText[tool] = ta.value; $("toolout").innerHTML = isCfg ? configResultHTML(explainConfig(ta.value)) : outputResultHTML(explainOutput(ta.value)); };
    ta.oninput = () => { toolText[tool] = ta.value; };
    $("tool-go").onclick = go;
    $("tool-clear").onclick = () => { ta.value = ""; toolText[tool] = ""; $("toolout").innerHTML = ""; ta.focus(); };
    body.querySelectorAll("[data-sample]").forEach(b => b.onclick = () => { ta.value = b.dataset.sample === "cfg" ? CONFIG_SAMPLE : OUTPUT_SAMPLES[b.dataset.sample]; go(); });
    if (toolText[tool].trim()) go();
    return;
  }
  if (tool === "trainer") { renderTrainer(body); return; }
  // device examples (examples.js): the same sessions the Anki cards and the notes show, grouped by day
  if (tool === "devices") {
    const days = typeof EXAMPLES_BY_DAY !== "undefined" ? Object.keys(EXAMPLES_BY_DAY).map(Number).sort((a, b) => a - b) : [];
    body.innerHTML = `<div class="panel"><p class="foot">What each idea looks like at the prompt, ending with the show command that proves it worked. Tap a prompt for its mode. ${days.length} days, ${days.reduce((n, d) => n + EXAMPLES_BY_DAY[d].length, 0)} examples.</p>
      <div class="row">${days.map(d => `<a class="chip" href="#devday-${d}">Day ${d}</a>`).join("")}</div></div>` +
      days.map(d => `<div class="panel" id="devday-${d}"><h3>Day ${d} · ${esc(DAYS[d][0])} ${dayLink(d)}</h3>${EXAMPLES_BY_DAY[d].map(k => exampleHTML(k)).join("")}</div>`).join("");
    return;
  }
  body.innerHTML = `<div class="row">${REF_SHEETS.map(r => `<a class="chip" href="#ref-${r.id}">${esc(r.title)}</a>`).join("")}</div>` + REF_SHEETS.map(r => `<div class="panel" id="ref-${r.id}"><h3>${esc(r.title)} ${dayLink(r.day)}</h3><p class="foot">${abbrify(esc(r.note))}</p>${r.cards ? refCards(r) : `<div class="tablewrap"><table class="ref"><tr>${r.head.map(h => `<th>${esc(h)}</th>`).join("")}</tr>${r.rows.map(row => `<tr>${row.map(c => `<td>${abbrify(esc(c))}</td>`).join("")}</tr>`).join("")}</table></div>`}</div>`).join("");
}
// a sheet too wide for a phone table: one card per row, the first two columns as its title, the rest as labelled lines
const refCards = r => `<div class="refcards">${r.rows.map(row => `<div class="refcard"><div class="refcard-h"><code>${esc(row[0])}</code> <b>${esc(row[1])}</b></div>${row.slice(2).map((c, k) => c ? `<p><span class="lbl">${esc(r.head[k + 2])}:</span> ${k + 2 === 3 ? c.split(", ").map(x => `<code>${esc(x)}</code>`).join(" ") : abbrify(esc(c))}</p>` : "").join("")}</div>`).join("")}</div>`;
function configResultHTML(r) {
  if (!r.lines.length) return `<p class="foot">Paste a config first.</p>`;
  const known = r.lines.filter(l => l.known).length;
  return `<div class="panel"><h3>Faults and warnings</h3>${faultList(r.faults)}</div>
  <div class="panel"><h3>Line by line</h3><p class="foot">${known} of ${r.lines.length} lines explained.</p><table class="ref explain">${r.lines.map(l => `<tr class="${l.known ? "" : "unknown"}"><td><code>${esc(l.t)}</code></td><td>${abbrify(esc(l.ex))} ${dayLink(l.day)}</td></tr>`).join("")}</table></div>`;
}
function outputResultHTML(r) {
  if (!r.type) return `<p class="foot">${esc(r.msg)}</p>`;
  return `<div class="panel"><h3>${esc(r.type.name)} ${dayLink(r.type.day)}</h3>${faultList(r.faults)}</div>
  <div class="panel"><h3>Row by row</h3>${r.rows.length ? `<table class="ref explain">${r.rows.map(x => `<tr><td><code>${esc(x.t)}</code></td><td>${abbrify(esc(x.ex))} ${dayLink(x.day)}</td></tr>`).join("")}</table>` : `<p class="foot">No rows recognized.</p>`}</div>`;
}

/* speed trainer: 90 second rounds; the page is drawn once and only the question, timer and feedback change, so the keyboard stays up */
function renderTrainer(body) {
  if (!round) {
    body.innerHTML = `<div class="panel"><p class="foot">${ROUND_SECONDS} seconds per round (routing tables: ${secondsOf("rt") / 60} minutes). Answer as many as you can; Enter submits. Your best scores are kept on this device.</p>
    <div class="levels">${TRAIN_LEVELS.map(l => `<button class="btn level" data-level="${l.id}"><b>${esc(l.name)}</b><span class="foot">${esc(l.desc)}</span><span class="foot">Day ${l.day} · Best ${ST.train.best[l.id] || 0} · Rounds ${ST.train.runs[l.id] || 0}</span></button>`).join("")}</div></div>`;
    body.querySelectorAll("[data-level]").forEach(b => b.onclick = () => startRound(b.dataset.level));
    return;
  }
  if (round.over) {
    const lv = TRAIN_LEVELS.find(l => l.id === round.level), misses = round.log.filter(x => !x.ok);
    body.innerHTML = `<div class="card done"><h2>${round.score} right in ${secondsOf(round.level) >= 120 ? secondsOf(round.level) / 60 + " minutes" : secondsOf(round.level) + " seconds"}</h2><p class="foot">${esc(lv.name)} · ${round.log.length} answered${round.newBest ? " · New best!" : ` · Best ${ST.train.best[lv.id] || 0}`}</p>
      <div class="row"><button class="btn primary" id="tr-again">Go again</button><button class="btn" id="tr-levels">Choose a level</button></div></div>
      ${misses.length ? `<div class="panel"><h3>To review</h3>${misses.map(m => `<details><summary>${esc(m.q.q.split("\n").slice(-1)[0])}</summary><pre class="out">${esc(m.q.x ? m.q.x + "\n\n" + m.q.q : m.q.q)}</pre><p>You: <span class="bad">${esc(m.v || "(skipped)")}</span> · Answer: <b class="ok">${esc(m.q.a)}</b></p><p class="foot">${esc(m.q.why)}</p>${m.q.wide ? "" : SW.html(m.q.q)}</details>`).join("")}</div>` : ""}`;
    $("tr-again").onclick = () => startRound(round.level);
    $("tr-levels").onclick = () => { round = null; render(); };
    return;
  }
  body.innerHTML = `<div class="card trainer"><div class="meta"><span>${esc(TRAIN_LEVELS.find(l => l.id === round.level).name)}</span><span><b id="tr-time">${round.left}</b>s · <b id="tr-score">${round.score}</b> right</span></div>
    <pre class="q trq" id="tr-q"></pre><p class="trask" id="tr-ask" hidden></p>
    <form id="tr-form" class="row" autocomplete="off"><input id="tr-in" class="cmd trin" inputmode="decimal" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="Your answer"><button class="btn primary" type="submit">Enter</button><button class="btn" type="button" id="tr-skip">Skip</button></form>
    <div class="row" id="tr-choices"></div><p class="foot" id="tr-fb" aria-live="polite"></p><button class="btn small" id="tr-stop">Stop</button></div>`;
  $("tr-form").onsubmit = e => { e.preventDefault(); answerRound($("tr-in").value); };
  $("tr-skip").onclick = () => answerRound("");
  $("tr-stop").onclick = () => { stopRound(); round = null; render(); };
  showQuestion();
}
function startRound(level) {
  stopRound();
  const lv = TRAIN_LEVELS.find(l => l.id === level);
  round = { level, rng: makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0), score: 0, log: [], left: secondsOf(level), ends: Date.now() + secondsOf(level) * 1000, over: false };
  round.q = lv.gen(round.rng);
  render();
  $("toolbody").scrollIntoView({ block: "start" });   // the level list is long: bring the question up
  // count down from the clock, not from ticks, so a busy phone cannot stretch the round
  roundTimer = setInterval(() => {
    if (!round || round.over) return stopRound();
    round.left = Math.max(0, Math.ceil((round.ends - Date.now()) / 1000));
    const t = $("tr-time"); if (t) t.textContent = round.left;
    if (round.left <= 0) finishRound();
  }, 250);
}
function stopRound() { if (roundTimer) clearInterval(roundTimer); roundTimer = null; }
// leaving the trainer mid-round throws the round away, so it never comes back frozen
function quitRound() { stopRound(); if (round && !round.over) round = null; }
function showQuestion() {
  const q = round.q, inp = $("tr-in");
  // a question with an exhibit (a routing table): the exhibit scrolls sideways in its box, the question wraps below it
  $("tr-q").textContent = q.x || q.q; $("tr-q").classList.toggle("wide", !!q.wide);
  $("tr-ask").hidden = !q.x; $("tr-ask").textContent = q.x ? q.q : "";   // a routing table scrolls sideways rather than wrap
  const ch = $("tr-choices");
  if (q.type === "choice") { $("tr-form").hidden = true; ch.innerHTML = q.opts.map(o => `<button class="btn${q.wide ? " wideopt" : ""}" data-ch="${esc(o)}">${esc(o[0].toUpperCase() + o.slice(1))}</button>`).join(""); ch.querySelectorAll("[data-ch]").forEach(b => b.onclick = () => answerRound(b.dataset.ch)); }
  else { $("tr-form").hidden = false; ch.innerHTML = ""; inp.value = ""; inp.setAttribute("inputmode", "decimal"); inp.focus({ preventScroll: true }); }
}
function answerRound(v) {
  if (!round || round.over) return;
  const ok = checkAnswer(round.q, v);
  round.log.push({ q: round.q, v, ok });
  if (ok) round.score++;
  $("tr-score").textContent = round.score;
  $("tr-fb").innerHTML = (ok ? `<b class="ok">✓</b> ${esc(round.q.a)}` : `<b class="bad">✗</b> ${esc(round.q.a)}: ${esc(round.q.why)}`) + (round.q.wide ? "" : SW.html(round.q.q, { open: false }));
  round.q = TRAIN_LEVELS.find(l => l.id === round.level).gen(round.rng);
  showQuestion();
}
function finishRound() {
  stopRound();
  if (!round || round.over) return;
  round.over = true;
  const id = round.level;
  ST.train.runs[id] = (ST.train.runs[id] || 0) + 1;
  round.newBest = round.score > (ST.train.best[id] || 0);
  if (round.newBest) ST.train.best[id] = round.score;
  save();
  if (round.log.length) noteStudy(renderTop);
  if (mode === "tools") render();
}
bindAcronyms(document); mountNav("cli"); renderTop(); renderCotd(); renderPicker(); build(); fitTerm(true);
// a link from a day's lab (cli-lab/?lab=d22) opens that day's lab here
{ const m = (location.search.match(/[?&]lab=d(\d+)/) || []), it = m[1] && ITEMS.find(i => i.kind === "lab" && i.day === +m[1]); if (it) practice(it); }
// bring back anything the phone lost when the app was closed (see recoverSaved in core.js)
recoverAndRedraw([TRACK_KEY, KEY], () => { renderTop(); renderCotd(); renderPicker(); build(); });
