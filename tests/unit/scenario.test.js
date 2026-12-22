// The scenario exam (scenario-bank.js): its shape, its weighting, and the answers that can be worked out are
// recomputed here independently of the answer key, so a wrong key fails the test.
const test = require("node:test"), assert = require("node:assert/strict");
const { load, ANKI } = require("../lib/load");
const plain = x => JSON.parse(JSON.stringify(x));
const ctx = load("", ["anki/core.js", "coach.js", "scenario-bank.js"]);
const C = ctx.run("({ EXAMS, WEIGHTS, buildExam, scoreExam, seededRng })"), B = plain(ctx.run("SCENARIO_BANK"));
const anki = load("anki", ANKI), OBJ = plain(anki.run("OBJ")), DAYOBJ = plain(anki.run("DAYOBJ")), OFF = anki.run("OFF");
const { SW } = require("../../anki/subnetwork.js");
const Q = id => { const q = B.find(x => x.id === id); assert.ok(q, id); return q; };
const right = q => q.a.map(i => q.o[i]);
const ip2n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0) >>> 0, pmask = p => p ? (0xffffffff << (32 - p)) >>> 0 : 0;
const strip = s => String(s).replace(/<\/?code>/g, "");

test("50 questions, every v2.0 topic from Cisco's official list covered, heaviest domains biggest", () => {
  assert.equal(B.length, 50);
  assert.deepEqual(B.reduce((m, q) => (m[q.dom] = (m[q.dom] || 0) + 1, m), {}), { 1: 12, 2: 11, 3: 9, 4: 12, 5: 6 });
  assert.equal(new Set(B.map(q => q.id)).size, 50, "ids are unique");
  // the 28 topics of the official 200-301 v2.0 exam topics PDF (checked against it on 2026-12-22)
  const official = ["1.1","1.2","1.3","1.4","1.5","1.6","1.7","2.1","2.2","2.3","2.4","2.5","3.1","3.2","3.3","3.4","4.1","4.2","4.3","4.4","4.5","4.6","4.7","5.1","5.2","5.3","5.4","5.5","5.6"];
  assert.deepEqual(Object.keys(OBJ).sort(), official, "the app's topic list is the official one");
  assert.deepEqual(official.filter(o => !B.some(q => q.obj === o)), [], "every official topic has a scenario question");
});

test("every question is complete and safe to draw", () => {
  for (const q of B) {
    assert.ok(OBJ[q.obj] && q.obj.startsWith(q.dom + "."), `${q.id}: topic ${q.obj}`);
    // "Days to revisit" links to the day that teaches the topic: one of its days, when the course maps any to it
    const days = Object.keys(DAYOBJ).filter(d => DAYOBJ[d] === q.obj).map(Number);
    assert.ok(days.length ? days.includes(q.day) : q.day >= 1 && q.day <= 68, `${q.id}: day ${q.day} should be one of ${days} for ${q.obj}`);
    assert.ok(q.o.length >= 4 && new Set(q.o).size === q.o.length, `${q.id}: at least 4 different options`);
    assert.ok(q.a.length >= 1 && q.a.length <= q.o.length - 2 && new Set(q.a).size === q.a.length && q.a.every(i => i >= 0 && i < q.o.length), `${q.id}: answer key`);
    assert.equal(q.wo.length, q.o.length, `${q.id}: a reason for every option`);
    assert.ok(q.steps.length >= 2 && q.why.length > 60, `${q.id}: method and explanation`);
    for (const f of [q.q, q.why, ...q.o, ...q.steps, ...q.wo]) assert.ok(!/[<>&]/.test(strip(f)), `${q.id}: HTML text must not hold < > or &: ${f.slice(0, 50)}`);
    assert.ok(q.topo || q.x || q.q.length > 120, `${q.id}: a scenario needs a topology, an exhibit or a full requirement`);
    if (q.topo) assert.ok(Math.max(...q.topo.split("\n").map(l => l.length)) <= 36, `${q.id}: the topology must fit a phone without scrolling (36 characters a line)`);
    if (q.a.length > 1) assert.match(q.q, /\b(two|three)\b/i, `${q.id}: the question says how many to choose`);
  }
});

test("a sitting is 20 questions weighted 5, 5, 4, 4, 2; three sittings cover all 50", () => {
  assert.equal(C.EXAMS.scen.n, 20); assert.equal(C.EXAMS.scen.bank, "scenario");
  const first = plain(C.buildExam(B, "scen", 68, {}, C.seededRng(7)));
  assert.equal(first.length, 20);
  const dom = first.reduce((m, it) => (m[Q(it.id).dom] = (m[Q(it.id).dom] || 0) + 1, m), {});
  assert.deepEqual(dom, { 1: 5, 2: 5, 3: 4, 4: 4, 5: 2 });
  const seen = {}; first.forEach(it => seen[it.id] = 1);
  const second = plain(C.buildExam(B, "scen", 68, seen, C.seededRng(8))); second.forEach(it => seen[it.id] = 1);
  const third = plain(C.buildExam(B, "scen", 68, seen, C.seededRng(9)));
  assert.equal(new Set([...first, ...second, ...third].map(it => it.id)).size, 50);
  // a Choose 2 is all or nothing
  const q = Q("s3-lpm"), items = [{ id: q.id, order: [0, 1, 2, 3, 4] }], byId = { [q.id]: q };
  assert.equal(C.scoreExam(items, { [q.id]: [0] }, byId).right, 0); assert.equal(C.scoreExam(items, { [q.id]: [1, 0] }, byId).right, 1);
});

/* answers worked out again, independently of the key */
test("EUI-64: the keyed address is the one the MAC produces", () => {
  const id = SW.eui64Work("0c4a.3e12.80a1").result.id.split(":").map(g => g.replace(/^0+(?=.)/, "")).join(":");
  assert.deepEqual(right(Q("s1-eui64")), ["2001:DB8:ACAD:1:" + id]);
});

test("host addressing: exactly the hosts in R1's subnet, with its mask and a reachable gateway, are keyed", () => {
  const q = Q("s1-host-config"), gw = "192.168.50.97", rows = q.x.split("\n").filter(l => /^PC-/.test(l)).map(l => l.split(/\s+/));
  const net = (ip, m) => (ip2n(ip) & ip2n(m)) >>> 0;
  const ok = rows.filter(([, ip, m, g]) => { const n = net(ip, m), bc = (n | (~ip2n(m) >>> 0)) >>> 0, a = ip2n(ip);
    return m === "255.255.255.224" && a !== n && a !== bc && net(g, m) === n && g === gw; }).map(r => r[0]);
  assert.deepEqual(right(Q("s1-host-config")), ok);
});

test("mask choice: the shortest prefix that still gives 50 subnets and 500 hosts", () => {
  const fits = p => 2 ** (p - 16) >= 50 && 2 ** (32 - p) - 2 >= 500;
  const best = [...Array(17)].map((_, i) => 16 + i).filter(fits)[0];
  assert.deepEqual(right(Q("s1-mask-choice")), [[24, 16, 8, 0].map(b => (pmask(best) >>> b) & 255).join(".")]);
});

test("VLSM overlap: LAN3 sits inside LAN2, and the keyed new block is free and aligned", () => {
  const inside = (a, n, p) => ((ip2n(a) & pmask(p)) >>> 0) === ip2n(n);
  assert.ok(inside("172.16.10.160", "172.16.10.128", 26));
  const used = [["172.16.10.0", 25], ["172.16.10.128", 26], ["172.16.10.224", 30]], cand = "172.16.10.192";
  assert.ok(ip2n(cand) % 32 === 0 && used.every(([n, p]) => !inside(cand, n, p) && !inside(n, cand, 27)));
  // keyed: exactly the overlap explanation and the move to the free aligned block, nothing else
  const q = Q("s1-vlsm-overlap"), want = q.o.map((o, i) => /overlaps LAN2/.test(o) || o.includes(cand + "/27") ? i : -1).filter(i => i >= 0);
  assert.equal(want.length, 2); assert.deepEqual([...q.a].sort(), want.sort());
});

test("longest match: each keyed statement names the next hop the table really picks", () => {
  const q = Q("s3-lpm"), routes = q.x.split("\n").filter(l => /^[OS] /.test(l)).map(l => { const m = l.match(/(\d+\.\d+\.\d+\.\d+)\/(\d+) \[\d+\/\d+\] via (\S+?),?(\s|$)/); return [m[1], +m[2], m[3]]; });
  const hop = d => routes.filter(([n, p]) => ((ip2n(d) & pmask(p)) >>> 0) === ip2n(n)).sort((a, b) => b[1] - a[1])[0];
  const truth = q.o.map(o => { const m = strip(o).match(/to (\d+\.\d+\.\d+\.\d+) (goes to (\S+?),?\s|goes to (\S+)$|is dropped)/); if (!m) return null;
    const r = hop(m[1]), said = m[3] || m[4]; return /dropped/.test(m[2]) ? !r : !!r && r[2] === said; });
  assert.deepEqual(q.o.map((_, i) => truth[i]).map((t, i) => t ? i : -1).filter(i => i >= 0), q.a);
});

test("STP: the root is the lowest bridge ID in the exhibit", () => {
  const ids = [...Q("s2-stp-root").x.matchAll(/(SW\d)#[\s\S]*?VLAN0010\s+(\d+) \(\d+, \d+\) (\S+)/g)].map(m => [m[1], +m[2], m[3]]);
  assert.equal(ids.length, 3);
  const root = ids.sort((a, b) => a[1] - b[1] || a[2].localeCompare(b[2]))[0][0];
  assert.match(right(Q("s2-stp-root"))[0], new RegExp("^" + root + " is the root"));
});

test("syslog: exactly the messages at severity 4 or more severe are keyed", () => {
  const q = Q("s5-syslog-trap");
  assert.deepEqual(q.a, q.o.map((o, i) => +o.match(/-(\d)-/)[1] <= 4 ? i : -1).filter(i => i >= 0));
});

test("course days 56, 58, 62 and 63 carry only their v2.0 parts, per Cisco's official topics", () => {
  const tag = (day, text) => anki.run(`objOf(${day}, ${JSON.stringify(text)})`);
  const want = [
    [56, "Which AP mode serves clients but switches traffic locally at a branch? FlexConnect", "2.2"],
    [56, "Which AP mode only captures traffic for analysis? Sniffer", OFF],
    [58, "Steps to create a WPA2 PSK WLAN on a WLC GUI", "1.5"],
    [58, "Which QoS profile is for voice? Platinum", OFF],
    [62, "Catalyst Center vs traditional management", "5.3"],
    [62, "What is the difference between the underlay and the overlay? VXLAN", OFF],
    [63, "Which Ansible module runs show commands? ios_command", "5.5"],
    [63, "Terraform describes infrastructure as code", "5.3"],
    [63, "What are Chef configuration files called? Recipes and cookbooks", OFF]];
  assert.deepEqual(want.map(([d, t]) => tag(d, t)), want.map(w => w[2]));
});
