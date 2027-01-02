// Unit tests for the shared logic (core.js), the command matcher, subnet maths and the speed trainer.
const test = require("node:test"), assert = require("node:assert/strict");
const { execFileSync } = require("child_process");
const { load, ANKI, CLI } = require("../lib/load");
const plain = x => JSON.parse(JSON.stringify(x));
const fresh = opts => load("anki", ANKI, opts);
const cli = load("cli-lab", CLI);

/* ---------- scheduler ---------- */
test("SM-2 intervals: Again resets, first reviews are 1/1/4 then 2/3/7, ease stays at or above 1.3", () => {
  const { ivl } = fresh().run("({ ivl })");
  assert.deepEqual(plain(ivl(null, 1)), { i: 0, e: 2.3, n: 0 });
  assert.equal(ivl(null, 2).i, 1); assert.equal(ivl(null, 3).i, 1); assert.equal(ivl(null, 4).i, 4);
  const one = { i: 1, e: 2.5, n: 1 };
  assert.equal(ivl(one, 2).i, 2); assert.equal(ivl(one, 3).i, 3); assert.equal(ivl(one, 4).i, 7);
  assert.equal(ivl({ i: 10, e: 2.5, n: 3 }, 3).i, 25);
  let s = { i: 10, e: 1.35, n: 4 }; for (let k = 0; k < 10; k++) s = ivl(s, 2); assert.ok(s.e >= 1.3);
  for (const r of [2, 3, 4]) assert.ok(ivl({ i: 0, e: 2.5, n: 5 }, r).i >= 1, "never a 0 day interval after a pass");
});

test("study queue: due reviews first (oldest first), then new up to today's limit, then learning", () => {
  const ctx = fresh(), { studySelect, sessionCounts } = ctx.run("({ studySelect, sessionCounts })");
  const now = 1e12, st = { a: { i: 3, due: now - 5 }, b: { i: 3, due: now - 50 }, c: { i: 3, due: now + 1e6 }, l: { i: 0, due: now + 600000 } };
  const list = ["a", "b", "c", "l", "n1", "n2", "n3"].map(id => ({ id }));
  const q = studySelect(list, id => st[id], now, 2).map(x => x.id);
  assert.deepEqual(plain(q), ["b", "a", "n1", "n2", "l"]);
  assert.deepEqual(plain(sessionCounts(q.map(id => ({ id })), id => st[id])), { new: 2, learning: 1, due: 2, left: 5 });
  assert.equal(studySelect(list, id => st[id], now, 0).filter(x => x.id.startsWith("n")).length, 0);
});

test("daily new card log keeps today's count (Chrome date parsing)", () => {
  const { logNew } = fresh().run("({ logNew })");
  let log = {};
  for (let d = 1; d <= 9; d++) log = logNew(log, `2026-12-${d}`, 5);
  log = logNew(log, "2026-12-10", 3);
  assert.equal(log["2026-12-10"], 3); assert.equal(Object.keys(log).length, 7); assert.ok(!log["2026-12-1"]);
});

test("daily new card log keeps today's count on iPhone (Safari cannot parse 2026-12-5)", () => {
  const ctx = fresh({ safariDates: true }), { logNew } = ctx.run("({ logNew })");
  assert.ok(Number.isNaN(ctx.run('new Date("2026-12-5").getTime()')), "the Safari date stand in is active");
  let log = {};
  for (let d = 1; d <= 9; d++) log = logNew(log, `2026-12-${d}`, 5);
  log = logNew(log, "2026-12-10", 3);
  assert.equal(log["2026-12-10"], 3, "today's new cards were dropped, so the new card limit stops working after a week of use");
  assert.ok(!log["2026-12-1"], "the oldest day should be the one dropped");
});

test("new cards left today never goes below 0", () => {
  const { newLeftToday } = fresh().run("({ newLeftToday })");
  assert.equal(newLeftToday(30, { "2026-12-21": 12 }, "2026-12-21"), 18);
  assert.equal(newLeftToday(30, { "2026-12-21": 40 }, "2026-12-21"), 0);
  assert.equal(newLeftToday(30, undefined, "2026-12-21"), 30);
});

/* ---------- course tracker and streak ---------- */
test("course tracker: defaults, bad saved values, and the Day box", () => {
  const ctx = fresh(), { tracker, setDayValue, put, TRACK_KEY } = ctx.run("({ tracker, setDayValue, put, TRACK_KEY })");
  assert.deepEqual(plain(tracker()), { done: 17, exam: "2027-02-23", log: {}, daySet: false });
  put(TRACK_KEY, { done: 99, exam: 5 });
  const t = tracker(); assert.equal(t.done, 17); assert.equal(t.daySet, false); assert.equal(t.exam, "2027-02-23");
  put(TRACK_KEY, { done: 30, exam: "2027-03-01", log: {} });
  assert.equal(tracker().done, 30); assert.equal(tracker().daySet, true, "a non default day saved before daySet existed counts as chosen");
  for (const [v, want] of [["0", 0], ["68", 68], [" 12 ", 12], ["69", null], ["-1", null], ["3.5", null], ["", null], ["abc", null], ["007", null]]) assert.equal(setDayValue(v), want, JSON.stringify(v));
});

test("streak counts back from today, or from yesterday until you study today", () => {
  const { streakCount } = fresh().run("({ streakCount })");
  const a = { "2026-12-19": 1, "2026-12-20": 1, "2026-12-21": 1 };
  assert.equal(streakCount(a, new Date(2026, 11, 21, 9).getTime()), 3);
  assert.equal(streakCount({ "2026-12-19": 1, "2026-12-20": 1 }, new Date(2026, 11, 21, 9).getTime()), 2);
  assert.equal(streakCount({ "2026-12-18": 1 }, new Date(2026, 11, 21, 9).getTime()), 0);
  assert.equal(streakCount({ "2026-12-31": 1, "2027-1-1": 1 }, new Date(2027, 0, 1, 9).getTime()), 2, "across the new year");
  assert.equal(streakCount({}, Date.now()), 0);
});

test("saving reads back, and the course day is copied to a cookie scoped to the site", () => {
  const ctx = fresh(), { put, store, TRACK_KEY } = ctx.run("({ put, store, TRACK_KEY })");
  assert.equal(put("x", { a: 1 }), true); assert.deepEqual(plain(store("x", null)), { a: 1 });
  put(TRACK_KEY, { done: 21, exam: "2027-02-23", daySet: true, log: {} });
  assert.match(ctx.document.cookie, /^jitl_day=/); assert.match(ctx.document.cookie, /path=\/ccna-notes\//);
  assert.equal(JSON.parse(decodeURIComponent(ctx.document.cookie.split(";")[0].split("=")[1])).done, 21);
});

test("store() falls back on missing or corrupt data", () => {
  const ctx = fresh(), { store } = ctx.run("({ store })");
  ctx.localStorage.setItem("bad", "{not json"); ctx.localStorage.setItem("num", "5");
  assert.equal(store("bad", "fb"), "fb"); assert.equal(store("num", "fb"), "fb"); assert.equal(store("missing", "fb"), "fb");
});

test("recovery takes the newest copy: a cookie newer than localStorage brings the course day back", async () => {
  const ctx = fresh(), TRACK_KEY = ctx.get("TRACK_KEY");
  ctx.localStorage.setItem(TRACK_KEY, JSON.stringify({ done: 17, exam: "2027-02-23", log: { "2026-12-1": 1 }, daySet: true }));
  ctx.localStorage.setItem(TRACK_KEY + ":at", "1000");
  ctx.document.cookie = "jitl_day=" + encodeURIComponent(JSON.stringify({ done: 25, exam: "2027-02-23", daySet: true, at: 5000 }));
  const restored = await ctx.get("recoverSaved")([TRACK_KEY]);
  assert.deepEqual(plain(restored), [TRACK_KEY]);
  const t = JSON.parse(ctx.localStorage.getItem(TRACK_KEY));
  assert.equal(t.done, 25); assert.deepEqual(t.log, { "2026-12-1": 1 }, "the rest of the tracker is kept");
});

/* ---------- Cram and topic filter ---------- */
test("Cram covers day 1 to the course day, carries over, and Again keeps a card in the pass", () => {
  const { cramSelect, cramLeft, cramMark, cramReset } = fresh().run("({ cramSelect, cramLeft, cramMark, cramReset })");
  const list = [1, 2, 3, 5, 9].map(d => ({ id: "c" + d, day: d, kind: "scenario", obj: "1.1" }));
  const pool = cramSelect(list, 5, { scenario: 1 }, "all");
  assert.deepEqual(plain(pool.map(x => x.day)), [1, 2, 3, 5]);
  assert.equal(cramSelect(list, 5, { scenario: 0 }, "all").length, 0);
  const st = {};
  cramMark(st, "c1", 3); cramMark(st, "c2", 1);
  assert.deepEqual(plain(cramLeft(pool, st).map(x => x.id)), ["c2", "c3", "c5"]);
  assert.equal(st.cram.miss, 1);
  cramReset(st); assert.equal(cramLeft(pool, st).length, 4);
});

test("Cram follows the days ticked in the picker, never past the course day, and says which days", () => {
  const { cramSelect, cramLabel } = fresh().run("({ cramSelect, cramLabel })");
  const list = [1, 12, 15, 16, 17, 18, 20, 21, 22, 30].map(d => ({ id: "c" + d, day: d, kind: "scenario", obj: "1.1" }));
  const sel = Object.fromEntries([12, 16, 17, 18, 20, 21, 22, 30].map(d => [d, 1]));
  assert.deepEqual(plain(cramSelect(list, 22, { scenario: 1 }, "all", sel).map(x => x.day)), [12, 16, 17, 18, 20, 21, 22], "day 30 is past the course day");
  assert.equal(cramLabel(22, sel), "Days 12, 16–18, 20–22");
  const all = Object.fromEntries([...Array(68)].map((_, i) => [i + 1, 1]));
  assert.equal(cramLabel(22, all), "Days 1–22"); assert.equal(cramLabel(22), "Days 1–22");
  assert.equal(cramLabel(22, { 7: 1 }), "Day 7");
  assert.equal(cramLabel(22, { 30: 1 }), "no days up to Day 22");
  assert.equal(cramSelect(list, 22, { scenario: 1 }, "all", { 30: 1 }).length, 0);
});

test("exam topic filter: v2 hides dropped topics, a topic number matches its cards", () => {
  const ctx = fresh(), { topicOk, OFF } = ctx.run("({ topicOk, OFF })");
  assert.equal(topicOk({ obj: OFF }, "v2"), false); assert.equal(topicOk({ obj: OFF }, "all"), true);
  assert.equal(topicOk({ obj: "1.3" }, "1.3"), true); assert.equal(topicOk({ obj: "1.3" }, "1.4"), false);
  assert.equal(topicOk({ obj: OFF }, "off"), true);
});

/* ---------- navigation and acronyms ---------- */
test("Back goes to the previous page only when you came from this site", () => {
  const { backTarget } = fresh().run("({ backTarget })");
  const here = "https://daryleh98.github.io/ccna-notes/anki/";
  assert.equal(backTarget("https://daryleh98.github.io/ccna-notes/day-09-switch-interfaces.html", here), "history");
  assert.equal(backTarget("https://daryleh98.github.io/other-repo/", here), "../");
  assert.equal(backTarget("https://google.com/", here), "../");
  assert.equal(backTarget("", here), "../");
  assert.equal(backTarget(here, here), "../");
});

test("acronyms are underlined in text, never inside code, links or longer words", () => {
  const { abbrify } = fresh().run("({ abbrify })");
  const out = abbrify("Use OSPF here. <code>router ospf 1 OSPF</code> <a href=x>OSPF</a> OSPFv3 VLANs");
  assert.equal((out.match(/data-ac="OSPF"/g) || []).length, 1, out);
  assert.match(out, /<code>router ospf 1 OSPF<\/code>/);
  assert.match(out, /data-ac="VLAN"[^>]*>VLANs?</);
});

/* ---------- command matcher ---------- */
test("IOS matcher: shortened keywords, interface names in any form, exact values", () => {
  const { accepts, matchOne } = cli.run("({ accepts, matchOne })");
  const yes = [["sh ip int br", "show ip interface brief"], ["conf t", "configure terminal"], ["int g0/1", "interface GigabitEthernet0/1"], ["interface gi 0/1", "interface gigabitethernet0/1"],
    ["no shut", "no shutdown"], ["sw mode acc", "switchport mode access"], ["int range f0/1-4", "interface range fastethernet0/1 - 4"], ["wr", "copy running-config startup-config | write memory | write"]];
  for (const [t, e] of yes) assert.ok(accepts(t, e), `${t} should match ${e}`);
  const no = [["s ip int br", "show ip interface brief"], ["ip address 10.0.0.1 255.255.255.0", "ip address 10.0.0.2 255.255.255.0"], ["hostname branch1", "hostname BRANCH1"],
    ["show ip interface", "show ip interface brief"], ["enable secret cisco123", "enable secret Cisco123"], ["", "enable"]];
  for (const [t, e] of no) assert.ok(!accepts(t, e), `${t} should not match ${e}`);
  assert.ok(matchOne("show run | include ospf", "show running-config | include ospf"), "output modifiers are part of the command, not alternatives");
});

/* ---------- subnet maths, checked against Python's ipaddress module ---------- */
test("subnet maths agrees with Python's ipaddress on 3,000 random cases", () => {
  const { subnet, maskOk, mask2prefix, wildcardOf, sameSubnet, wildMatch, makeRng, n2ip } = cli.run("({ subnet, maskOk, mask2prefix, wildcardOf, sameSubnet, wildMatch, makeRng, n2ip })");
  const rng = makeRng(42), r = n => Math.floor(rng() * n), cases = [];
  for (let k = 0; k < 3000; k++) {
    const ip = n2ip((r(65536) * 65536 + r(65536)) >>> 0), p = r(33), other = n2ip((r(65536) * 65536 + r(65536)) >>> 0);
    const s = subnet(ip, p);
    cases.push({ ip, p, other, js: { net: s.net, bc: s.bc, first: s.first, last: s.last, hosts: s.hosts, mask: s.mask, maskOk: maskOk(s.mask), back: mask2prefix(s.mask), wild: wildcardOf(s.mask), same: sameSubnet(ip, other, p), wm: wildMatch(other, s.net, wildcardOf(s.mask)) } });
  }
  const py = `
import json, sys, ipaddress
bad = []
for c in json.load(sys.stdin):
    n = ipaddress.ip_network(f"{c['ip']}/{c['p']}", strict=False); j = c["js"]; p = c["p"]
    hosts = list(n.hosts()) if p >= 31 else None
    exp = {"net": str(n.network_address), "bc": str(n.broadcast_address), "mask": str(n.netmask), "wild": str(n.hostmask),
           "hosts": (2 if p == 31 else 1) if p >= 31 else n.num_addresses - 2,
           "first": str(n.network_address) if p >= 31 else str(n.network_address + 1),
           "last": str(n.broadcast_address) if p >= 31 else str(n.broadcast_address - 1),
           "maskOk": True, "back": p, "same": ipaddress.ip_address(c["other"]) in n, "wm": ipaddress.ip_address(c["other"]) in n}
    for k, v in exp.items():
        if j[k] != v: bad.append(f"{c['ip']}/{p} {k}: js {j[k]} python {v}")
print(json.dumps(bad[:20]))`;
  const bad = JSON.parse(execFileSync("python3", ["-I", "-c", py], { input: JSON.stringify(cases) }).toString());
  assert.deepEqual(bad, []);
});

test("masks that are not contiguous are rejected", () => {
  const { maskOk, ipOk } = cli.run("({ maskOk, ipOk })");
  for (const m of ["255.255.255.0", "255.255.254.0", "0.0.0.0", "255.255.255.255", "255.128.0.0"]) assert.equal(maskOk(m), true, m);
  for (const m of ["255.0.255.0", "255.255.255.1", "254.255.255.0", "255.255.256.0", "1.2.3"]) assert.equal(maskOk(m), false, m);
  assert.equal(ipOk("10.0.0.256"), false); assert.equal(ipOk("10.0.0.1"), true);
});

/* ---------- speed trainer ---------- */
test("speed trainer: 1,000 questions per level, every answer checked independently in Python", () => {
  const { TRAIN_LEVELS, makeRng, checkAnswer } = cli.run("({ TRAIN_LEVELS, makeRng, checkAnswer })");
  const qs = [];
  // the routing table level has its own check, which reads each table back as text (tests/unit/routes.test.js)
  for (const lv of TRAIN_LEVELS.filter(l => l.id !== "rt")) { const rng = makeRng(7); for (let k = 0; k < 1000; k++) { const q = lv.gen(rng); assert.ok(checkAnswer(q, q.a), `${lv.id}: own answer rejected: ${q.q} ${q.a}`); qs.push({ lv: lv.id, ...plain(q) }); } }
  const py = String.raw`
import json, sys, re, ipaddress as ia
bad = []
def net(ip, p): return ia.ip_network(f"{ip}/{p}", strict=False)
for q in json.load(sys.stdin):
    t, a = q["q"], q["a"]; exp = None
    m = re.match(r"(Network address|Broadcast address|First usable host|Last usable host) of ([\d.]+)/(\d+)\?", t)
    if m:
        n = net(m[2], int(m[3])); p = int(m[3])
        exp = {"Network address": n.network_address, "Broadcast address": n.broadcast_address,
               "First usable host": n.network_address + (0 if p >= 31 else 1), "Last usable host": n.broadcast_address - (0 if p >= 31 else 1)}[m[1]]
    elif (m := re.match(r"How many usable hosts in a /(\d+)\?", t)): p = int(m[1]); exp = 2 ** (32 - p) - 2
    elif (m := re.match(r"Dotted mask for /(\d+)\?", t)): exp = net("0.0.0.0", int(m[1])).netmask
    elif (m := re.match(r"Prefix length for ([\d.]+)\?", t)): exp = ia.ip_network(f"0.0.0.0/{m[1]}").prefixlen
    elif (m := re.match(r"Smallest subnet \(prefix\) for (\d+) hosts\?", t)):
        h = int(m[1]); exp = max(p for p in range(1, 31) if 2 ** (32 - p) - 2 >= h)
    elif (m := re.match(r"How many /(\d+) subnets fit in a /(\d+)\?", t)): exp = 2 ** (int(m[1]) - int(m[2]))
    elif (m := re.match(r"Which subnet is host ([\d.]+)/(\d+) in\?", t)): exp = net(m[1], int(m[2])).network_address
    elif (m := re.match(r"Wildcard for subnet mask ([\d.]+)\?", t)): exp = ia.ip_network(f"0.0.0.0/{m[1]}").hostmask
    elif (m := re.match(r"Wildcard for a /(\d+)\?", t)): exp = net("0.0.0.0", int(m[1])).hostmask
    elif (m := re.match(r"Wildcard that matches ([\d.]+) to ([\d.]+)\?", t)):
        lo, hi = ia.ip_address(m[1]), ia.ip_address(m[2]); exp = ia.ip_address(int(hi) - int(lo))
        if int(lo) & int(exp): bad.append(f"range does not start on a block: {t}")
    elif t.startswith("access-list 1:"):
        src = ia.ip_address(re.search(r"A packet from ([\d.]+) arrives", t)[1]); exp = "deny"
        for line in re.findall(r"^\d+ (permit|deny) ([\d.]+)(?: ([\d.]+))?$", t, re.M):
            act, addr, wild = line; w = int(ia.ip_address(wild)) if wild else 0
            if (int(src) ^ int(ia.ip_address(addr))) & ~w & 0xFFFFFFFF == 0: exp = act; break
    else: bad.append("unrecognised question: " + t); continue
    if str(exp) != a: bad.append(f"{q['lv']}: {t!r} app says {a}, expected {exp}")
print(json.dumps(bad[:20]))`;
  const bad = JSON.parse(execFileSync("python3", ["-I", "-c", py], { input: JSON.stringify(qs), maxBuffer: 1 << 26 }).toString());
  assert.deepEqual(bad, []);
});

test("speed trainer accepts sensible answer forms and rejects wrong ones", () => {
  const { checkAnswer } = cli.run("({ checkAnswer })");
  assert.ok(checkAnswer({ type: "prefix", a: "26" }, "/26")); assert.ok(checkAnswer({ type: "prefix", a: "26" }, " 26 "));
  assert.ok(checkAnswer({ type: "num", a: "1022" }, "1,022")); assert.ok(!checkAnswer({ type: "num", a: "1022" }, "1021"));
  assert.ok(checkAnswer({ type: "choice", a: "deny" }, "Deny")); assert.ok(!checkAnswer({ type: "ip", a: "10.0.0.0" }, ""));
});

test("blockNote names the right octet", () => {
  const { blockNote } = cli.run("({ blockNote })");
  assert.equal(blockNote(24), ""); assert.match(blockNote(26), /Block size 64 in the fourth octet/);
  assert.match(blockNote(20), /Block size 16 in the third octet/); assert.match(blockNote(12), /Block size 16 in the second octet/);
});

/* ---------- hints made from the answer, and Ask Claude ---------- */
test("hints help you reason: context first, then only written hints, never fill in the blanks", () => {
  const { hintLadder, hintRating, askClaudePrompt } = fresh().run("({ hintLadder, hintRating, askClaudePrompt })");
  const card = { a: "1. VLAN 40 exists. 2. At least one access port in it is up/up. 3. The VLAN isn't shut down. 4. The SVI isn't shut down.", obj: "2.1" };
  const only = plain(hintLadder(card));
  assert.deepEqual(only.length, 1, "no hints made from the answer's words");
  assert.match(only[0], /Exam topic 2\.1: .*The answer has 4 parts\./);
  assert.ok(!/_/.test(only.join(" ")), "no blanks");
  const written = plain(hintLadder({ ...card, hint: "Exists, live port, VLAN on, SVI on.", hints: ["What has to exist before an SVI can come up?", "Think of the ports in the VLAN."] }));
  assert.equal(written.length, 3); assert.match(written[0], /^Exists, live port/); assert.equal(written[1], "What has to exist before an SVI can come up?");
  // the context hint alone suggests nothing; a written hint, Hard; the whole ladder of three or more, Again
  assert.deepEqual([hintRating(0, 1), hintRating(1, 1), hintRating(1, 3), hintRating(2, 3), hintRating(3, 3), hintRating(2, 2)], [0, 0, 0, 2, 1, 2]);
  const p = askClaudePrompt({ app: "CCNA Anki deck", day: 17, title: "VLANs 2", obj: "2.1", q: "On a 2960, <code>switchport trunk encapsulation dot1q</code> gives Invalid input. Why?", a: "A 2960 supports <b>only 802.1Q</b>.", note: "I needed 1 of 3 hints before I looked at the answer." });
  assert.match(p, /CCNA 200-301 v2\.0/); assert.match(p, /Day 17: VLANs 2, exam topic 2\.1/);
  assert.match(p, /Question: On a 2960, switchport trunk encapsulation dot1q gives Invalid input\. Why\?/, "HTML removed");
  assert.match(p, /Answer on the card: A 2960 supports only 802\.1Q\./); assert.match(p, /I needed 1 of 3 hints/);
  assert.match(p, /hints one at a time/); assert.match(p, /Don't give the final answer until I've tried/); assert.match(p, /wrong or incomplete for v2\.0/);
});

/* ---------- Keep studying after Done for now ---------- */
test("keep studying: more new cards past the limit, or the reviews due soonest; nothing offered when there is nothing", () => {
  const { moreNew, reviewAhead, keepStudyingHTML } = fresh().run("({ moreNew, reviewAhead, keepStudyingHTML })");
  const NOW = 1e12, day = 864e5;
  const list = ["a", "b", "c", "d", "e", "f"].map(id => ({ id }));
  const st = { a: { due: NOW + 3 * day, i: 3 }, b: { due: NOW + day, i: 1 }, c: { due: NOW - day, i: 1 }, d: { due: NOW + 30 * 60000, i: 0 } };   // i 0 = still learning
  const S = id => st[id];
  assert.deepEqual(plain(moreNew(list, S, 10).map(x => x.id)), ["e", "f"], "only cards never seen");
  assert.deepEqual(plain(moreNew(list, S, 1).map(x => x.id)), ["e"], "at most n");
  assert.deepEqual(plain(reviewAhead(list, S, NOW, 10).map(x => x.id)), ["b", "a"], "not yet due, soonest first; due and learning cards are left out");
  assert.equal(keepStudyingHTML(0, 0), "", "no buttons when there is nothing to study");
  assert.match(keepStudyingHTML(10, 2), /id="morenew">Learn 10 more new<.*id="ahead">Review 2 ahead of schedule</);
  assert.doesNotMatch(keepStudyingHTML(0, 3), /morenew/);
});

/* ---------- the day picker filters what is shown; progress is per card and never touched by it ---------- */
test("narrowing the days hides cards but keeps every schedule and Cram mark; widening brings them back unchanged", () => {
  const { studySelect, cramSelect, cramLeft, cramMark } = fresh().run("({ studySelect, cramSelect, cramLeft, cramMark })");
  const NOW = 1e12, day = 864e5;
  const list = [16, 16, 17, 17, 18].map((d, k) => ({ id: "c" + k, day: d, kind: "scenario", obj: "2.1" }));
  const states = { c0: { due: NOW - day, i: 2 }, c2: { due: NOW - day, i: 3 }, c4: { due: NOW + day, i: 5 } };
  const snapshot = JSON.stringify(states), S = id => states[id];
  const only = days => list.filter(x => days.includes(x.day));
  // Study due over three days, then one day, then three again
  const ids = q => plain(q.map(x => x.id));
  assert.deepEqual(ids(studySelect(only([16, 17, 18]), S, NOW, 30)), ["c0", "c2", "c1", "c3"]);
  assert.deepEqual(ids(studySelect(only([16]), S, NOW, 30)), ["c0", "c1"], "only Day 16 shown");
  assert.deepEqual(ids(studySelect(only([16, 17, 18]), S, NOW, 30)), ["c0", "c2", "c1", "c3"], "Day 17 back, due as before");
  assert.equal(JSON.stringify(states), snapshot, "no schedule was changed by the picker");
  // Cram: marks survive narrowing and widening
  const st = {}, kinds = { scenario: 1 }, all = { 16: 1, 17: 1, 18: 1 };
  ["c0", "c2", "c4"].forEach(id => cramMark(st, id, 3));
  assert.deepEqual(ids(cramLeft(cramSelect(list, 22, kinds, "all", { 16: 1 }), st)), ["c1"], "Day 16: one left");
  assert.deepEqual(ids(cramLeft(cramSelect(list, 22, kinds, "all", all), st)), ["c1", "c3"], "all days: the Day 17 and 18 marks were kept");
  assert.deepEqual(Object.keys(st.cram.seen).sort(), ["c0", "c2", "c4"]);
});

/* ---------- CLI lab learning rounds: copy, from its purpose, from memory ---------- */
test("learning rounds: new drills start at round 1, round 2 needs a clean run, scheduled drills and the switch off mean round 3", () => {
  const { learnRound, roundAfter } = fresh().run("({ learnRound, roundAfter })");
  assert.equal(learnRound({}, "x", false, 1), 1, "never seen: copy it first");
  assert.equal(learnRound({}, "x", true, 1), 3, "already on the schedule: from memory");
  assert.equal(learnRound({ x: 2 }, "x", false, 1), 2, "remembers its round");
  assert.equal(learnRound({ x: 2 }, "x", false, 0), 3, "switch off: always from memory");
  assert.equal(roundAfter(1, 0), 2); assert.equal(roundAfter(1, 3), 2, "copying never fails");
  assert.equal(roundAfter(2, 0), 3, "a clean run moves on"); assert.equal(roundAfter(2, 1), 2, "a miss stays in round 2");
  assert.equal(roundAfter(3, 2), 3);
});
test("round 2's cue never holds every word of the command", () => {
  const { givesAway, purposeCue } = fresh().run("({ givesAway, purposeCue })");
  assert.equal(givesAway("speed 100", "Speed is set to 100"), true);
  assert.equal(givesAway("switchport mode trunk", "Makes the port carry many VLANs, tagged"), false);
  // with no description available, the step's note is used only if it doesn't give the command away
  const cue = (line, note) => purposeCue(line, "config-if", note);
  assert.doesNotMatch(cue("speed 100", "Speed 100"), /Speed 100/);
  assert.match(cue("speed 100", "Fix the mismatch the far end reports"), /Fix the mismatch/);
  assert.match(cue("speed 100"), /start with \?/);
});

/* ---------- the suggested rating counts ? use and time, not only misses ---------- */
test("suggested rating: misses first; a clean run is Hard when ? was needed on most lines or it was slow", () => {
  const { suggestTyped, fmtSecs } = fresh().run("({ suggestTyped, fmtSecs })");
  const r = o => suggestTyped(o).r;
  assert.equal(r({ miss: 0, lines: 4 }), 3, "clean and quick: Good");
  assert.equal(r({ miss: 1, lines: 4 }), 2); assert.equal(r({ miss: 1, lines: 2 }), 1); assert.equal(r({ miss: 2, lines: 6 }), 1, "misses work as before");
  assert.equal(r({ miss: 0, lines: 4, asked: 2 }), 2, "? on half the lines: Hard");
  assert.equal(r({ miss: 0, lines: 6, asked: 2 }), 3, "? on a third: still Good");
  assert.equal(r({ miss: 0, lines: 1, asked: 1 }), 3, "one ? on a one line card: still Good");
  assert.equal(r({ miss: 0, lines: 3, secs: 90 }), 2, "30 seconds a line: Hard");
  assert.equal(r({ miss: 0, lines: 3, secs: 60 }), 3, "20 seconds a line: Good");
  assert.match(suggestTyped({ miss: 0, lines: 4, asked: 3 }).why, /\? on 3 of 4 lines/);
  assert.match(suggestTyped({ miss: 0, lines: 2, secs: 80 }).why, /40 seconds a line/);
  assert.equal(suggestTyped({ miss: 1, lines: 4, asked: 4 }).why, "", "with a miss, the miss is the reason");
  assert.equal(fmtSecs(42), "42s"); assert.equal(fmtSecs(95), "1m 35s");
});

/* ---------- 🎧 days whose JITL lecture works by ear ---------- */
test("the by ear marker: concept days only; no subnetting, STP or OSPF days, and none of the app's own Days 64 to 68", () => {
  const c = fresh(), days = plain(c.run("[...AUDIO_DAYS]")), html = c.run("dayChipsHTML({}, null)");
  for (const d of [7, 8, 13, 14, 15, 20, 21, 22, 23, 26, 27, 28, 34, 35, 64, 65, 66, 67, 68]) assert.ok(!days.includes(d), `Day ${d} needs a screen`);
  for (const d of [1, 38, 39, 55, 61]) assert.ok(days.includes(d), `Day ${d} works by ear`);
  assert.equal((html.match(/class="ear"/g) || []).length, days.length, "one marker per by ear day");
  assert.match(html, /🎧 = the JITL lecture works by ear \(lab videos still need a screen\)/);
});

test("a card is due for the whole day it falls on, from 4 am, also across the clock changes", () => {
  const src = `process.env.TZ = "America/New_York"; const { load, ANKI } = require(${JSON.stringify(require.resolve("../lib/load"))}); const { dueAt, wholeDays } = load("anki", ANKI).run("({ dueAt, wholeDays })");
    const at = s => new Date(s).getTime(), show = t => new Date(t).toLocaleString("sv-SE"), old = { a: { i: 3, due: at("2027-01-08T21:00:00-05:00") }, b: { i: 0, due: 5 }, c: { i: 1, due: at("2027-03-14T04:00:00-04:00") } }; wholeDays(old); wholeDays(old);
    console.log(JSON.stringify([show(dueAt(1, at("2027-01-05T21:00:00-05:00"))), show(dueAt(1, at("2027-01-06T01:00:00-05:00"))), show(dueAt(1, at("2027-03-13T21:00:00-05:00"))), show(dueAt(3, at("2027-11-05T12:00:00-04:00"))), show(old.a.due), old.b.due, show(old.c.due)]));`;
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, ["-e", src], { env: { ...process.env, TZ: "America/New_York" } }).toString()),
    ["2027-01-06 04:00:00", "2027-01-06 04:00:00", "2027-03-14 04:00:00", "2027-11-08 04:00:00", "2027-01-08 04:00:00", 5, "2027-03-14 04:00:00"]);
});

test("the exam date: a card scheduled past it comes back once in the three weeks before, spread out, and nothing else moves", () => {
  const { examDue, examWindow, dueAt } = fresh().run("({ examDue, examWindow, dueAt })"), D = 864e5, at = s => new Date(s).getTime(), now = at("2027-01-05T20:00:00"), w = examWindow("2027-02-23", now);
  const far = { i: 75, e: 2.5, n: 4, t: now, due: dueAt(75, now) }, perDay = {};
  for (let k = 0; k < 840; k++) { const d = examDue(far, "k1_" + k, w), day = Math.round((at("2027-02-23T04:00:00") - d) / D); assert.ok(day >= 2 && day <= 22, `${day} days before`); perDay[day] = (perDay[day] || 0) + 1; }
  assert.ok(Object.keys(perDay).length >= 11 && Math.max(...Object.values(perDay)) < 110, "spread, not piled on one day: " + JSON.stringify(perDay));
  const old = { ...far, t: at("2026-12-20T20:00:00") }, days = new Set(); for (let k = 0; k < 840; k++) days.add(examDue(old, "k1_" + k, w)); assert.ok(days.size >= 18, `${days.size} days used`);
  const near = { ...far, i: 20, due: dueAt(20, now) }; assert.equal(examDue(near, "k1_a", w), near.due, "due before the exam: as rated");
  const seen = { ...far, t: at("2027-02-10T20:00:00") }; assert.equal(examDue(seen, "k1_a", w), seen.due, "already seen in the last three weeks");
  const again = { i: 0, e: 2, n: 0, t: now, due: now + 6e5 }; assert.equal(examDue(again, "k1_a", w), again.due);
  for (const d of ["2027-01-01", "", "soon"]) assert.equal(examWindow(d, now), null); assert.equal(examDue(far, "k1_a", null), far.due, "a date in the past or none: no change");
  // a later date moves the card by itself
  assert.ok(examDue(far, "k1_a", examWindow("2027-03-15", now)) > examDue(far, "k1_a", w));
  // Hard, Good, Easy: never a shorter wait for the better rating (a day for rounding)
  const { ivl } = fresh().run("({ ivl })"); for (let k = 0; k < 300; k++) { const s = { i: 5 + k % 60, e: 1.3 + (k % 13) / 10, n: 3 }, g = r => { const n = ivl(s, r); return examDue({ ...n, r, t: now, due: dueAt(n.i, now) }, "k2_" + k, w); }; assert.ok(g(2) <= g(3) + D && g(3) <= g(4) + D, `card ${k}`); }
});

test("plain text keeps a power a power: the prompt copied for Claude said 28 for 2 to the 8th", () => {
  assert.equal(fresh().run("plainText('2<sup>8</sup> − 2 = <b>254</b><br>hosts')"), "2^8 − 2 = 254 hosts");
});
