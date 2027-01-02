/* CCNA v2.0 study path, Today planner and practice exams: the rules, with no screen code, so they can be unit tested.
   today.js and exam.js draw the screens. Needs anki/core.js (DAYS, TOTAL_DAYS, tracker). */

const WEIGHTS = { 1: 25, 2: 25, 3: 20, 4: 20, 5: 10 };
const DOMAIN_NAMES = { 1: "1.0 Network Infrastructure and Connectivity", 2: "2.0 Switching and Network Access", 3: "3.0 IP Routing", 4: "4.0 Network Services and Security", 5: "5.0 AI, and Network Operations and Management" };
const PASS = { overall: 85, domain: 75 };            // the readiness gate: two full mocks in a row at these marks
const EXAMS = {
  diag: { name: "Diagnostic", n: 30, minutes: 36, formats: 3, about: "30 questions from Day 1 to your course day, weighted like the exam, a few of them in the exam's other formats. About 35 minutes." },
  mock: { name: "Full mock", n: 100, minutes: 120, formats: 12, about: "100 questions from all of v2.0, weighted 25/25/20/20/10 by domain. Like the real exam, some are choose two, drag and drop, ordering, several questions on one output, or a lab you configure. 120 minutes." },
  // the formats themselves, to practice them: their own bank, and not part of the readiness gate
  // the questions missed in an exam, asked again (exam.js builds it from the results; its time depends on what is in it)
  retake: { name: "Retake of misses", n: 0, minutes: 0, bank: "retake", about: "" },
  // troubleshooting tickets: a symptom, devices with a hidden fault, and a terminal to find and fix it (format-bank.js)
  trouble: { name: "Troubleshooting", n: 8, minutes: 45, bank: "ticket", about: "8 tickets: a symptom, one or more devices with a hidden fault, and a terminal. Use show commands to find the cause, fix it, and you are graded on whether the symptom is gone. The v2.0 topics that say troubleshoot, diagnose or interpret are practiced here. 45 minutes." },
  fmt: { name: "Exam formats", n: 15, minutes: 35, bank: "format", mix: true, about: "15 questions in the formats besides single answer multiple choice: choose two, drag and drop matching, ordering, several questions on one output (a simlet), and labs you configure in a terminal and are graded on. 35 minutes. The review explains every one." },
  // harder, multi step questions (scenario-bank.js): their own bank, and not part of the readiness gate
  scen: { name: "Scenario exam", n: 20, minutes: 40, bank: "scenario", about: "20 harder questions from a set of 50 covering every v2.0 topic, weighted by domain: a topology, output from more than one device, a requirement to meet, and options that are almost right. 40 minutes. The review shows how to work each one and why every option is right or wrong." }
};

/* Days Cisco dropped from v2.0: a 10 minute skim of what the tested topics still need. The full page stays, marked optional. */
const SKIM = {
  1: { keep: ["What each device does: a switch forwards inside one network, a router between networks, a firewall filters.", "Every troubleshooting question assumes you know which device makes which decision."], see: [12] },
  3: { keep: ["The layers and their PDUs: bits, frames, packets, segments.", "Troubleshoot bottom up: link, then IP, then the application. Every v2.0 troubleshooting topic is worked this way."], see: [67] },
  10: { keep: ["TTL: drops looping packets, and traceroute uses it.", "The protocol field (6 TCP, 17 UDP, 1 ICMP, 89 OSPF), which extended ACLs match on."], see: [35] },
  19: { keep: ["A trunk does not form when both ends are dynamic auto. Set trunks by hand with switchport mode trunk.", "switchport nonegotiate turns DTP off. VTP itself is not tested."], see: [17] },
  25: { keep: ["Administrative distance picks between protocols: connected 0, static 1, EIGRP 90, OSPF 110, RIP 120.", "Metric picks between routes from the same protocol."], see: [24] },
  30: { keep: ["Port numbers for extended ACLs: SSH 22, DNS 53, DHCP 67/68, TFTP 69, HTTP 80, HTTPS 443, SNMP 161/162, syslog 514.", "TCP is connection based (SYN, SYN-ACK, ACK); UDP is not. A SYN with no reply means something drops it."], see: [35, 67] },
  37: { keep: ["Accurate time makes syslog timestamps line up across devices (5.6).", "NTP configuration itself is no longer an exam topic."], see: [41] },
  46: { keep: ["Voice VLAN: switchport voice vlan on an access port carries the phone's traffic tagged (2.2.c).", "PoE powers phones and access points over the cable."], see: [16], lab: "voice VLAN (2.2)" },
  47: { keep: ["Nothing from QoS is a v2.0 topic. Skip this day unless you are curious."], see: [] },
  52: { keep: ["PoE, VLANs, port security and DHCP snooping all live on access layer edge ports (2.2).", "Two tier and three tier names are no longer tested."], see: [49], lab: "STP root (2.5), HSRP status (3.4)" },
  60: { keep: ["YAML is how Ansible playbooks are written: indentation and key: value pairs (5.5).", "JSON and XML are not v2.0 topics."], see: [63] },
  61: { keep: ["Automation and controller based management talk to devices through APIs (5.3).", "REST verbs and status codes are no longer tested."], see: [62] }
};

/* High value days: most exam weight per hour, mostly in the two 25% domains and the troubleshoot topics */
const STAR = {
  9: "interface and cable faults (1.1)", 13: "subnetting runs through every domain (1.3)", 14: "subnetting beyond the last octet (1.3)",
  16: "VLANs on edge ports (2.2)", 17: "trunks and 802.1Q (2.1.b)", 18: "SVIs and inter-VLAN routing (2.1.d)", 20: "Rapid PVST+ roles (2.5)",
  22: "PortFast, BPDU guard, root guard (2.5)", 23: "LACP EtherChannel (2.1.c)", 26: "OSPF neighbors and DR/BDR (3.3)", 28: "OSPF network types (3.3)",
  33: "IPv6 static routes (3.2)", 34: "ACLs (4.6)", 35: "extended ACLs (4.6)", 39: "DHCP client, server and relay (1.7)", 44: "NAT and PAT (4.3)",
  50: "DHCP snooping (4.7)", 64: "OSPFv3 and HSRP/VRRP status (3.3, 3.4)", 67: "troubleshooting toolkit (1.6, 2.4)"
};
/* About a dozen labs worth a weekend block, instead of a lab every day */
const STAR_LABS = [9, 11, 17, 18, 22, 23, 27, 35, 39, 44, 50, 64, 67];

/* ---------- the lab tracker: every day's lab in Packet Tracer (or the CLI lab), each with a tier ----------
   The tiers start from the learner's plan for v2.0 (they can change any of them on the day page):
   must: do it from a blank config, then redo it from blank 3 days later and again 7 days after that;
   once: do it once; skip: leave it out of the suggestions. A lab with no tier is done when the learner chooses. */
const LAB_TIERS = Object.assign({},
  ...[21, 22, 23, 24, 26, 27, 28, 31, 32, 33, 34, 35, 39, 44, 45, 49, 50, 51].map(d => ({ [d]: "must" })),
  ...[29, 36, 38, 41, 42, 46, 58].map(d => ({ [d]: "once" })),
  ...[19, 25, 37, 47].map(d => ({ [d]: "skip" })));
const TIER_NAMES = { must: "Must do, from blank", once: "Do once", skip: "Skip" };
const REDO_DAYS = [3, 7];   // the gaps before each redo from blank
// a day's lab record, as the day page saves it (ccnanotes.labrun.D): { tier, runs: [times], ... }
const labTier = (d, run) => (run && run.tier) || LAB_TIERS[d] || "";
// due for the whole day, from 4 am, like the cards (dueAt in anki/core.js, which the day pages do not load)
function redoAt(days, ms) { const d = new Date(ms); if (d.getHours() < 4) d.setDate(d.getDate() - 1); d.setHours(4, 0, 0, 0); d.setDate(d.getDate() + days); return d.getTime(); }
// when the next redo from blank is due: only for a must do lab, after each run until the redos are done
function nextRedo(d, run) {
  const runs = (run && run.runs) || [];
  if (labTier(d, run) !== "must" || !runs.length || runs.length > REDO_DAYS.length) return null;
  return redoAt(REDO_DAYS[runs.length - 1], runs[runs.length - 1]);
}
// the redos due by now, oldest first
const redosDue = (runs, now) => Object.entries(runs || {}).map(([d, r]) => [+d, nextRedo(+d, r)]).filter(([, t]) => t != null && t <= now).sort((a, b) => a[1] - b[1]).map(([d]) => d);

/* ---------- small helpers ---------- */
function seededRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffled(a, rng) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
const isSkim = d => !!SKIM[d];
const pct = (r, t) => t ? Math.round(r / t * 100) : 0;

/* ---------- practice exams ---------- */
// how many questions each domain gets: by weight over the domains that have questions, largest remainder first,
// then capped at what each domain has, with any shortfall handed on to the others by weight
function quotas(n, have) {
  const doms = Object.keys(WEIGHTS).map(Number).filter(d => (have[d] || 0) > 0);
  const out = {}; doms.forEach(d => out[d] = 0);
  let left = Math.min(n, doms.reduce((s, d) => s + have[d], 0));
  while (left > 0) {
    const open = doms.filter(d => out[d] < have[d]);
    const w = open.reduce((s, d) => s + WEIGHTS[d], 0);
    const share = open.map(d => ({ d, x: left * WEIGHTS[d] / w }));
    let given = 0;
    for (const s of share) { const k = Math.min(Math.floor(s.x), have[s.d] - out[s.d]); out[s.d] += k; given += k; }
    if (given === left) break;
    // hand out the rest one at a time, largest remainder first (ties to the heavier domain)
    share.sort((a, b) => (b.x - Math.floor(b.x)) - (a.x - Math.floor(a.x)) || WEIGHTS[b.d] - WEIGHTS[a.d] || a.d - b.d);
    let r = left - given;
    for (const s of share) { if (!r) break; if (out[s.d] < have[s.d]) { out[s.d]++; r--; } }
    left = r;
  }
  return out;
}
// pick an exam: the questions you have seen least come first, so mocks vary; option order is shuffled. practiced (optional, mocks) is
// { id: { at } }, the last practice answers: questions never practiced come first, then the ones practiced longest ago, so a mock
// measures what you know more than what you remember. formats (optional) is
// the bank of the exam's other formats (format-bank.js): an exam whose spec has formats takes that many from it, by domain
function buildExam(bank, kind, done, seen, rng, formats, practiced) {
  const spec = EXAMS[kind], at = q => ((practiced || {})[q.id] || {}).at || 0; seen = seen || {};
  const inRange = b => kind === "diag" ? b.filter(q => q.day <= Math.max(1, done)) : b.slice();
  const haveOf = pool => { const h = {}; pool.forEach(q => h[q.dom] = (h[q.dom] || 0) + 1); return h; };
  const take = (pool, want) => Object.keys(want).map(Number).flatMap(d => shuffled(pool.filter(q => q.dom === d), rng).sort((a, b) => at(a) - at(b) || (seen[a.id] || 0) - (seen[b.id] || 0)).slice(0, Math.max(0, want[d])));
  const base = inRange(bank), more = spec.formats && formats ? inRange(formats) : [];
  // the format questions: an even mix of formats (choose two, drag and drop, ordering, simlet, lab), least seen first
  const mix = (pool, n) => {
    const by = {}; shuffled(pool, rng).sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0)).forEach(q => (by[q.type || "mc"] = by[q.type || "mc"] || []).push(q));
    const kinds = shuffled(Object.keys(by), rng), out = [];
    for (let k = 0; out.length < n && kinds.some(t => by[t].length); k++) { const t = kinds[k % kinds.length]; if (by[t].length) out.push(by[t].shift()); }
    return out;
  };
  const extra = more.length ? mix(more, spec.formats) : [];
  // each domain keeps its share of the whole exam: the regular questions fill what the format questions leave
  const want = quotas(spec.n, haveOf([...base, ...more])), got = haveOf(extra);
  Object.keys(want).forEach(d => want[d] -= got[d] || 0);
  const picked = spec.mix ? mix(base, spec.n) : [...take(base, want), ...extra];
  return shuffled(picked, rng).map(q => itemFor(q, rng));
}
// what an exam keeps for each question: its id, and the order its choices are shown in
function itemFor(q, rng) {
  const idx = n => shuffled([...Array(n).keys()], rng);
  if (q.type === "match") return { id: q.id, order: idx(q.pairs.length) };
  if (q.type === "order") return { id: q.id, order: idx(q.steps.length) };
  if (q.type === "simlet") return { id: q.id, order: q.subs.map(s => idx(s.o.length)) };
  if (q.type === "lab") return { id: q.id };
  return { id: q.id, order: idx(q.o.length) };
}
// how many marks a question is worth (each question of a simlet is one), and how many of them an answer earns
const marksOf = q => q.type === "simlet" ? q.subs.length : 1;
function marksFor(q, ans) {
  if (ans == null) return 0;
  if (q.type === "match") return Array.isArray(ans) && ans.length === q.pairs.length && ans.every((v, i) => v === i) ? 1 : 0;
  if (q.type === "order") return Array.isArray(ans) && ans.length === q.steps.length && ans.every((v, i) => v === i) ? 1 : 0;
  if (q.type === "simlet") return q.subs.reduce((n, s, k) => n + (Array.isArray(ans[k]) && sameSet(ans[k], s.a) ? 1 : 0), 0);
  if (q.type === "lab") return ans && Array.isArray(ans.pass) && ans.pass.length && ans.pass.every(Boolean) ? 1 : 0;
  return Array.isArray(ans) && sameSet(ans, q.a) ? 1 : 0;
}
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
// score: a question is right only when exactly the right options are chosen (Choose 2 is all or nothing)
function scoreExam(items, answers, byId) {
  const dom = {}, missed = [], days = {};
  Object.keys(WEIGHTS).forEach(d => dom[d] = { right: 0, total: 0, pct: 0 });
  let right = 0, total = 0;
  for (const it of items) {
    const q = byId[it.id]; if (!q) continue;
    const worth = marksOf(q), got = marksFor(q, answers[it.id]);
    dom[q.dom].total += worth; total += worth;
    right += got; dom[q.dom].right += got;
    if (got < worth) { missed.push(it.id); days[q.day] = (days[q.day] || 0) + worth - got; }
  }
  Object.values(dom).forEach(x => x.pct = pct(x.right, x.total));
  const revisit = Object.entries(days).map(([d, n]) => ({ day: +d, missed: n })).sort((a, b) => b.missed - a.missed || a.day - b.day);
  return { right, total, pct: pct(right, total), dom, missed, revisit };
}
// a result meets the bar when the overall mark and every domain that had questions are high enough
const meetsBar = r => r.pct >= PASS.overall && Object.values(r.dom).every(x => !x.total || x.pct >= PASS.domain);
// the readiness gate: the last two full mocks both meet the bar
function gate(history) {
  const mocks = (history || []).filter(h => h.kind === "mock");
  const last2 = mocks.slice(-2), streak = last2.length === 2 && last2.every(meetsBar) ? 2 : mocks.length && meetsBar(mocks[mocks.length - 1]) ? 1 : 0;
  return { met: streak === 2, streak, mocks: mocks.length };
}
// the weakest domain in your latest exam (at least 3 questions in it), and the days in it to revisit
function weakest(history) {
  const h = (history || [])[(history || []).length - 1]; if (!h) return null;
  const doms = Object.entries(h.dom).filter(([, x]) => x.total >= 3).sort((a, b) => a[1].pct - b[1].pct || WEIGHTS[b[0]] - WEIGHTS[a[0]]);
  if (!doms.length) return null;
  const [d, x] = doms[0];
  return { dom: +d, pct: x.pct, days: (h.revisit || []).filter(r => typeof DAYS !== "undefined" && DAYS[r.day] && DAYS[r.day][1] === d).map(r => r.day).slice(0, 3) };
}
/* ---------- practice by topic: no clock, the answer after each question, and nothing counted toward the gate ---------- */
// each topic is a run of course days; "all" is every day up to your course day
const PRACTICE_TOPICS = { subnet: ["Subnetting", 13, 15], vlan: ["VLANs and trunks", 16, 19], stp: ["Spanning tree", 20, 22], ospf: ["OSPF", 26, 28], ipv6: ["IPv6", 31, 33] };
const PRACTICE_SIZES = [10, 20, 50, 100];
const practiceTopic = q => Object.keys(PRACTICE_TOPICS).find(k => q.day >= PRACTICE_TOPICS[k][1] && q.day <= PRACTICE_TOPICS[k][2]);
const practicePool = (bank, topics, done) => bank.filter(q => topics.includes("all") ? q.day <= Math.max(1, done) : topics.includes(practiceTopic(q)));
// past: { id: { miss, at } }, each question's last practice answer. Missed comes first, then not seen, then got right; the one
// answered longest ago leads the missed and the right ones
function practicePick(pool, n, past, rng) {
  const rank = q => { const p = past[q.id]; return !p ? 1 : p.miss ? 0 : 2; }, at = q => (past[q.id] || {}).at || 0;
  return shuffled(pool, rng).sort((a, b) => rank(a) - rank(b) || at(a) - at(b)).slice(0, n).map(q => itemFor(q, rng));
}
// the score by topic; a question from a day outside the five topics counts under its exam domain
function practiceScore(items, answers, byId) {
  const by = {}; let right = 0;
  for (const it of items) { const q = byId[it.id], k = practiceTopic(q), name = k ? PRACTICE_TOPICS[k][0] : "Other days: " + DOMAIN_NAMES[q.dom];
    const t = by[name] = by[name] || { name, right: 0, total: 0 }, got = marksFor(q, answers[it.id]); t.total++; t.right += got; right += got; }
  const names = Object.values(PRACTICE_TOPICS).map(t => t[0]), ord = t => names.includes(t.name) ? names.indexOf(t.name) : 9;
  return { right, total: items.length, pct: pct(right, items.length), topics: Object.values(by).map(t => ({ ...t, pct: pct(t.right, t.total) })).sort((a, b) => ord(a) - ord(b) || a.name.localeCompare(b.name)) };
}
/* exam clock: counts only while the exam is on screen, so closing the app for a meeting does not eat your time */
const clockStart = (st, now) => { if (st.runningSince == null) st.runningSince = now; return st; };
const clockStop = (st, now) => { if (st.runningSince != null) { st.used = (st.used || 0) + Math.max(0, now - st.runningSince); st.runningSince = null; } return st; };
const clockUsed = (st, now) => (st.used || 0) + (st.runningSince != null ? Math.max(0, now - st.runningSince) : 0);
const clockLeft = (st, now, minutes) => Math.max(0, minutes * 60000 - clockUsed(st, now));
// heartbeat while running; when the app was killed with the clock running, count only up to the last heartbeat
const clockBeat = (st, now) => { if (st.runningSince != null) st.beat = now; return st; };
const clockRecover = st => { if (st.runningSince != null) { st.used = (st.used || 0) + Math.max(0, (st.beat || st.runningSince) - st.runningSince); st.runningSince = null; } return st; };
const fmtClock = ms => { const s = Math.ceil(ms / 1000), m = Math.floor(s / 60); return m + ":" + String(s % 60).padStart(2, "0"); };

/* ---------- Today: a plan for the time you have, never a list of what you are behind on ---------- */
// dueOf: when a card is really due, if that is not simply the saved time (the exam date, examDue in core.js)
const dueCount = (states, now, dueOf) => Object.entries(states || {}).filter(([id, s]) => !(typeof REMOVED_CARDS !== "undefined" && REMOVED_CARDS.has(id)) && s && typeof s.due === "number" && (dueOf ? dueOf(s, id) : s.due) <= now).length;   // deleted cards never count
const labDone = tasks => { const v = Object.values(tasks || {}); return v.length > 0 && v.every(Boolean); };
// the next course days to read: a skim day is short, so the day after it comes along too
function nextDays(done) {
  const out = []; let d = done + 1;
  while (d <= TOTAL_DAYS && out.length < 3) { out.push(d); if (!isSkim(d)) break; d++; }
  return out;
}
// steps for 15, 45 or 120 minutes. ctx: { done, ankiDue, cliDue, missDue, labs: {day: tasks}, history, now }
// missDue: topics due in the misses drill, or null if the drill has never been opened on this device
function planToday(budget, ctx) {
  const steps = [];
  const due = (ctx.ankiDue || 0) + (ctx.cliDue || 0);
  steps.push({ kind: "review", minutes: 15, title: due ? `Reviews: ${ctx.ankiDue || 0} Anki card${ctx.ankiDue === 1 ? "" : "s"} and ${ctx.cliDue || 0} CLI drill${ctx.cliDue === 1 ? "" : "s"} due` : "Reviews: nothing due. Do a short Cram in Anki",
    note: "Keeps what you have learned from fading. On a busy day this alone counts.", links: [["anki/", "Open Anki"], ["cli-lab/", "Open CLI lab"]] });
  // the misses drill: questions from your own mistakes; a miss comes back the next day, so it belongs in every plan
  // on 15 minutes the plan stays one thing: the drill takes the review slot only when no reviews are due
  const md = ctx.missDue;
  if ((md == null || md > 0) && (budget >= 45 || !due)) {
    const mstep = { kind: "miss", minutes: budget >= 45 ? 10 : 15, title: md == null ? "Misses drill: questions built from your own mistakes" : `Misses drill: ${md} topic${md === 1 ? "" : "s"} due`,
      note: "Fresh numbers every time, Priority 1 first. Up to 15 questions.", links: [["misses.html", "Open the drill"]] };
    if (budget >= 45) steps.push(mstep); else steps[0] = mstep;
  }
  // a redo from blank that is due comes before new material: it is what makes a lab stick
  const redos = redosDue(ctx.labRuns, ctx.now);
  if (budget >= 45) redos.slice(0, budget >= 120 ? 2 : 1).forEach(d => steps.push({ kind: "redo", day: d, minutes: 20, title: `Redo from blank: Day ${d} lab, ${DAYS[d][0]}`,
    note: "Start from a blank config and do it without looking. Note anything you got wrong as a card.", links: [[DAYS[d][2] + ".html#lab", "Open the lab"]] }));
  else if (redos.length) steps.push({ kind: "redo", day: redos[0], minutes: 0, title: `A lab redo is due: Day ${redos[0]}`, note: "Do it when you have 45 minutes.", links: [[DAYS[redos[0]][2] + ".html#lab", "Open the lab"]] });
  if (budget >= 45) {
    const nd = nextDays(ctx.done);
    if (!nd.length) steps.push({ kind: "exam", minutes: 30, title: "All 68 days done: take a practice exam", links: [["exam.html", "Practice exams"]] });
    else for (const d of nd) steps.push({ kind: isSkim(d) ? "skim" : "day", day: d, minutes: isSkim(d) ? 10 : 30,
      title: `${isSkim(d) ? "Skim" : "Read"} Day ${d}: ${DAYS[d][0]}${STAR[d] ? " ★" : ""}`, note: isSkim(d) ? "Not on v2.0: 10 minutes, then move on." : "Notes, then the knowledge check. The lab can wait for the weekend.", links: [[DAYS[d][2] + ".html", "Open Day " + d]] });
  }
  if (budget >= 120) {
    // must do labs not yet done come first, then the weekend (★) labs; a lab marked Skip is never suggested
    const runs = ctx.labRuns || {}, notRun = d => !((runs[d] || {}).runs || []).length;
    const must = Object.keys(LAB_TIERS).map(Number).concat(Object.keys(runs).map(Number)).filter((d, i, a) => a.indexOf(d) === i && labTier(d, runs[d]) === "must" && d <= ctx.done && notRun(d)).sort((a, b) => a - b);
    const star = STAR_LABS.filter(d => d <= ctx.done && !labDone((ctx.labs || {})[d]) && labTier(d, runs[d]) !== "skip" && notRun(d) && !must.includes(d));
    const labs = [...must, ...star].slice(0, Math.max(0, 2 - redos.slice(0, 2).length));
    if (ctx.done < 1) { /* no course day yet, so no lab to do */ }
    else if (labs.length) labs.forEach(d => steps.push({ kind: "lab", day: d, minutes: 45, title: `${labTier(d, runs[d]) === "must" ? "Must do lab" : "★ Lab"}: Day ${d}, ${DAYS[d][0]}`, links: [[DAYS[d][2] + ".html#lab", "Open the lab"]] }));
    else if (redos.length) { /* the redos are today's labs */ }
    else steps.push({ kind: "lab", minutes: 45, title: ctx.done < STAR_LABS[0] ? "Lab: the one on your latest course day" : "All ★ labs so far are done: redo the one you found hardest", links: [] });
    const recent = (ctx.history || []).some(h => ctx.now - h.at < 7 * 864e5);
    if (!recent && !steps.some(s => s.kind === "exam")) steps.push({ kind: "exam", minutes: 35, title: "Diagnostic exam: see which domain needs you most", links: [["exam.html", "Practice exams"]] });
  }
  const w = weakest(ctx.history);
  if (w && w.pct < PASS.domain) steps.push({ kind: "weak", minutes: 0, title: `Weakest: ${DOMAIN_NAMES[w.dom]} at ${w.pct}%`, note: w.days.length ? "Revisit these days when you have time." : "", links: w.days.map(d => [DAYS[d][2] + ".html", "Day " + d]) });
  return steps;
}

if (typeof module !== "undefined") module.exports = { LAB_TIERS, TIER_NAMES, REDO_DAYS, labTier, nextRedo, redosDue, WEIGHTS, DOMAIN_NAMES, PASS, EXAMS, SKIM, STAR, STAR_LABS, quotas, buildExam, itemFor, marksOf, marksFor, scoreExam, PRACTICE_TOPICS, PRACTICE_SIZES, practiceTopic, practicePool, practicePick, practiceScore, meetsBar, gate, weakest, planToday, nextDays, dueCount, labDone, clockStart, clockStop, clockUsed, clockLeft, clockBeat, clockRecover, fmtClock, seededRng, shuffled };
