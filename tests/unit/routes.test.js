// Routing table questions (cli-lab/routes.js). The answers are checked against the printed text alone: each table is
// read back the way a person reads it, and the lookup is done again from that, so the table shown and the answer graded
// can never disagree. The exam bank's routing questions are checked the same way.
const test = require("node:test"), assert = require("node:assert/strict");
const { RT } = require("../../cli-lab/routes.js"), { makeRng, TRAIN_LEVELS, checkAnswer, secondsOf } = require("../../cli-lab/trainer.js");
const { EXAM_BANK } = require("../../exam-bank.js");
global.RT = RT;   // as the page has it: trainer.js finds routes.js loaded beside it

const n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0);
const inNet = (a, net, p) => p === 0 || Math.floor(n(a) / 2 ** (32 - p)) === Math.floor(n(net) / 2 ** (32 - p));
const short = s => s.replace(/^GigabitEthernet/, "G");
const ENTRY = /^(\S+)\s+(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?\s+(?:is directly connected, (\S+)|\[(\d+)\/(\d+)\] via ([\d.]+)(?:, \d\d:\d\d:\d\d, (\S+))?)$/;
const MORE = /^\s+\[(\d+)\/(\d+)\] via ([\d.]+)(?:, \d\d:\d\d:\d\d, (\S+))?$/;
// read show ip route back into routes; every line after the legend must be a header, an entry or a second path
function parse(text) {
  const lines = text.split("\n"), g = lines.findIndex(l => l.startsWith("Gateway of last resort")), routes = [];
  assert.ok(g > 0, "has the gateway of last resort line");
  let mask = null;
  for (const l of lines.slice(g + 1)) {
    if (!l.trim()) { if (routes.length) break; continue; }
    let m;
    if ((m = l.match(/^ {6}([\d.]+)\/(\d+) is subnetted, (\d+) subnets$/))) { mask = +m[2]; continue; }
    if ((m = l.match(/^ {6}([\d.]+)\/(\d+) is variably subnetted, (\d+) subnets, (\d+) masks$/))) { mask = null; continue; }
    if ((m = l.match(MORE))) { routes[routes.length - 1].paths.push({ via: m[3], out: m[4] && short(m[4]) }); continue; }
    m = l.match(ENTRY); assert.ok(m, "a line IOS would print: " + JSON.stringify(l));
    const p = m[3] != null ? +m[3] : mask;
    assert.ok(p != null, "an entry without its mask sits under a one mask header: " + l);
    if (m[3] != null && mask != null && !/^ /.test(l)) mask = null;
    routes.push({ code: m[1], net: m[2], p, out: m[4] && short(m[4]), ad: m[5] != null ? +m[5] : 0, metric: m[6] != null ? +m[6] : 0, paths: m[7] ? [{ via: m[7], out: m[8] && short(m[8]) }] : [] });
  }
  // a static route shows only its next hop: its way out is the connected network that next hop is on
  const conn = routes.filter(r => r.code === "C");
  for (const r of routes) for (const q of r.paths) if (!q.out) q.out = conn.find(c => inNet(q.via, c.net, c.p)).out;
  return routes;
}
function answer(routes, dst) {
  const m = routes.filter(r => r.code !== "L" && inNet(dst, r.net, r.p)).sort((a, b) => b.p - a.p)[0];
  if (!m) return "Dropped: no route matches";
  if (m.code === "C") return `Directly connected, out ${m.out}`;
  return m.paths.length > 1 ? `Load balanced: ${m.paths.map(q => q.via).join(" and ")}` : `Next hop ${m.paths[0].via}, out ${m.paths[0].out}`;
}
const dstOf = q => q.match(/packet for ([\d.]+)/)[1];

test("lookup: the answer is the longest matching prefix in the table as printed", () => {
  for (let s = 1; s <= 1500; s++) {
    const q = RT.question(makeRng(s), "lookup");
    assert.equal(q.a, answer(parse(q.x.replace(/^R1#show ip route\n/, "")), dstOf(q.q)), "seed " + s);
    assert.ok(q.opts.includes(q.a) && new Set(q.opts).size === q.opts.length && q.opts.length >= 3, "seed " + s);
  }
});

test("lookup: the questions cover every case 3.1 lists, often", () => {
  const seen = {};
  for (let s = 1; s <= 600; s++) {
    const q = RT.question(makeRng(s), "lookup"), w = q.why;
    const k = q.a.startsWith("Dropped") ? "dropped" : q.a.startsWith("Load") ? "ecmp" : q.a.startsWith("Directly") ? "connected" : /takes the default route/.test(w) ? "default" : /The longest prefix/.test(w) ? "longest prefix" : "single";
    seen[k] = (seen[k] || 0) + 1;
    if (/O\*E2/.test(q.x)) seen.ospfDefault = (seen.ospfDefault || 0) + 1;
    if (/^S\*/m.test(q.x)) seen.staticDefault = (seen.staticDefault || 0) + 1;
    if (/is not set/.test(q.x)) seen.noDefault = (seen.noDefault || 0) + 1;
  }
  for (const k of ["dropped", "ecmp", "connected", "default", "longest prefix", "ospfDefault", "staticDefault", "noDefault"]) assert.ok((seen[k] || 0) >= 15, `${k}: ${seen[k] || 0} of 600`);
});

test("fail: with the interface down, the routes through it leave and a floating static from the config can take over", () => {
  let floated = 0;
  for (let s = 1; s <= 800; s++) {
    const q = RT.question(makeRng(s), "fail");
    if (q.kind !== "fail") continue;
    const [tbl, cfg] = q.x.replace(/^R1#show ip route\n/, "").split("\n\nR1#show running-config | include ip route\n");
    const down = short(q.q.match(/^(\S+) on R1 goes down/)[1]), routes = parse(tbl);
    // every route out that interface goes; a route with another equal cost path keeps it
    const left = routes.map(r => ({ ...r, paths: r.paths.filter(p => p.out !== down) })).filter(r => r.code === "C" || r.code === "L" ? r.out !== down : r.paths.length);
    const conn = left.filter(r => r.code === "C");
    // a configured static route whose prefix has no route left, and whose next hop is still reachable, is installed (lowest AD)
    const statics = cfg.split("\n").map(l => l.match(/^ip route ([\d.]+) ([\d.]+) ([\d.]+)(?: (\d+))?$/)).map(m => ({ net: m[1], p: n(m[2]).toString(2).replace(/0+$/, "").length * (m[2] !== "0.0.0.0"), via: m[3], ad: m[4] ? +m[4] : 1 }));
    for (const st of statics.sort((a, b) => a.ad - b.ad)) {
      const c = conn.find(c => inNet(st.via, c.net, c.p));
      if (c && !left.some(r => r.net === st.net && r.p === st.p)) { left.push({ code: "S", net: st.net, p: st.p, paths: [{ via: st.via, out: c.out }] }); if (st.ad > 1) floated++; }
    }
    assert.equal(q.a, answer(left, dstOf(q.q)), "seed " + s);
  }
  assert.ok(floated >= 20, "floating statics take over in many of them: " + floated);
});

test("install: the lowest AD wins for one prefix, the lowest metric within one protocol, and a longer prefix beats a lower AD", () => {
  const AD = { EIGRP: 90, OSPF: 110, RIP: 120 };
  for (let s = 1; s <= 1500; s++) {
    const q = RT.question(makeRng(s), "install");
    let want;
    if (/^R1#show running-config/.test(q.x)) {   // a static /24 with a high AD, and an OSPF /16 around it
      const [, sub, , hop, ad] = q.x.match(/ip route ([\d.]+) ([\d.]+) ([\d.]+) (\d+)/), ospf = q.x.match(/by OSPF via (\d+\.\d+\.\d+\.\d+)/)[1];
      want = inNet(dstOf(q.q.replace("a packet to", "packet for")), sub, 24) ? hop : ospf;
      assert.ok(+ad > 110, "the static's AD is higher than OSPF's, so only the prefix length can make it win");
    } else if (/finds two paths/.test(q.x)) {
      const ps = [...q.x.matchAll(/via ([\d.]+), (?:cost|metric) (\d+)/g)].map(m => ({ via: m[1], m: +m[2] }));
      want = ps[0].m === ps[1].m ? "Both, load balanced" : ps.sort((a, b) => a.m - b.m)[0].via;
    } else {
      const src = q.x.split("\n").slice(1).map(l => { let m = l.match(/ip route \S+ \S+ ([\d.]+)(?: (\d+))?$/); if (m) return { via: m[1], ad: m[2] ? +m[2] : 1 };
        m = l.match(/(EIGRP|OSPF|RIP) via ([\d.]+)/); return { via: m[2], ad: AD[m[1]] }; });
      want = src.sort((a, b) => a.ad - b.ad)[0].via;
    }
    assert.equal(q.a, want, "seed " + s);
  }
});

test("read: the field asked about is where IOS puts it, and the code is the one shown", () => {
  for (let s = 1; s <= 600; s++) {
    const q = RT.question(makeRng(s), "read");
    const m = q.x.match(/\[(\d+)\/(\d+)\]/), v = q.q.match(/what is (\d+)\?/);
    if (v) assert.equal(q.a.startsWith("The administrative distance") ? m[1] : m[2], v[1], "seed " + s);
    else assert.ok(q.x.startsWith(q.q.match(/the code (\S+) at/)[1]), "seed " + s);
  }
});

test("the speed trainer's routing level: a longer round, choices graded as tapped", () => {
  const lv = TRAIN_LEVELS.find(l => l.id === "rt"), rng = makeRng(7);
  assert.equal(secondsOf("rt"), 300); assert.equal(secondsOf("s1"), 90);
  for (let k = 0; k < 50; k++) {
    const q = lv.gen(rng);
    assert.equal(q.type, "choice"); assert.ok(q.wide);
    assert.ok(checkAnswer(q, q.a.toLowerCase()), "the tapped answer, lower cased as the page passes it, is right");
    assert.ok(q.opts.filter(o => o !== q.a).every(o => !checkAnswer(q, o.toLowerCase())));
  }
});

test("the exam bank's 36 routing questions are rebuilt from their seeds, and their answers agree with their tables", () => {
  const rt = EXAM_BANK.filter(q => q.src === "route");
  assert.equal(rt.length, 36);
  assert.deepEqual(rt.map(q => q.id), [...Array(36).keys()].map(k => `rt-${k + 1}`));
  for (const q of rt) {
    assert.ok(q.a.length === 1 && q.o[q.a[0]] != null);
    assert.ok(["3.1", "3.2"].includes(q.obj) && q.dom === 3);
    if (/^R1#show ip route\n/.test(q.x) && !/goes down/.test(q.q)) {
      const unesc = s => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
      assert.equal(unesc(q.o[q.a[0]]), answer(parse(q.x.replace(/^R1#show ip route\n/, "")), dstOf(unesc(q.q))), q.id);
    }
  }
  for (const q of rt.filter(q => /^R1#show ipv6 route\n/.test(q.x) && !/goes down/.test(q.q))) assert.equal(q.o[q.a[0]], answer6(parse6(q.x), dst6(q.q)), q.id);
  assert.ok(rt.filter(q => /show ipv6 route/.test(q.x)).length >= 9, "IPv6 tables are in the bank");
  const kinds = rt.reduce((a, q) => (a[q.obj] = (a[q.obj] || 0) + 1, a), {});
  assert.ok(kinds["3.2"] >= 3, "link failures (3.2) are in the bank");
});

/* ---------- IPv6 ---------- */
const v6 = a => { const [h, t] = a.toLowerCase().split("::"), hs = h ? h.split(":") : [], ts = t != null ? (t ? t.split(":") : []) : null;
  const g = ts == null ? hs : [...hs, ...Array(8 - hs.length - ts.length).fill("0"), ...ts]; assert.equal(g.length, 8, a); return g.reduce((x, y) => (x << 16n) | BigInt(parseInt(y || "0", 16)), 0n); };
const in6 = (a, net, p) => p === 0 || (v6(a) >> BigInt(128 - p)) === (v6(net) >> BigInt(128 - p));
// read show ipv6 route back: a header line with the prefix and [AD/metric], then one "via" line a path
function parse6(text) {
  const lines = text.split("\n"), start = lines.findIndex(l => /^IPv6 Routing Table - default - \d+ entries$/.test(l)), routes = [];
  assert.ok(start >= 0, "has the IPv6 Routing Table line");
  const declared = +lines[start].match(/(\d+) entries/)[1];
  for (const l of lines.slice(start + 1)) {
    if (/^Codes:|^ {7}\S/.test(l)) continue;
    if (!l.trim()) break;
    let m;
    if ((m = l.match(/^(C|L|S|O|OI|OE2|D) +([0-9A-F:]+)\/(\d+) \[(\d+)\/(\d+)\](?:, tag \d+)?$/))) { routes.push({ code: m[1], net: m[2], p: +m[3], ad: +m[4], metric: +m[5], paths: [] }); continue; }
    if ((m = l.match(/^ {5}via (GigabitEthernet\d\/\d|Null0), (directly connected|receive)$/))) { routes[routes.length - 1].out = short(m[1]); continue; }
    if ((m = l.match(/^ {5}via ([0-9A-F:]+)(?:, (GigabitEthernet\d\/\d))?$/))) { routes[routes.length - 1].paths.push({ via: m[1], out: m[2] && short(m[2]) }); continue; }
    assert.fail("a line IOS would print: " + JSON.stringify(l));
  }
  assert.equal(routes.length, declared, "the entry count matches the entries");
  for (const r of routes) {
    assert.equal(r.net === "::" ? 0n : v6(r.net) & ((1n << BigInt(128 - r.p)) - 1n), 0n, "a prefix has no host bits set: " + r.net + "/" + r.p);
    for (const q of r.paths) {
      if (/^FE80/.test(q.via)) assert.ok(q.out, "a link local next hop always has its interface beside it");
      else { assert.ok(!q.out, "a global next hop stands alone"); q.out = routes.find(c => c.code === "C" && in6(q.via, c.net, c.p)).out; }
    }
  }
  return routes;
}
function answer6(routes, dst) {
  const m = routes.filter(r => r.code !== "L" && in6(dst, r.net, r.p)).sort((a, b) => b.p - a.p)[0];
  if (!m) return "Dropped: no route matches";
  if (m.code === "C") return `Directly connected, out ${m.out}`;
  return m.paths.length > 1 ? `Load balanced: ${m.paths.map(q => q.via + " on " + q.out).join(" and ")}` : `Next hop ${m.paths[0].via}, out ${m.paths[0].out}`;
}
const dst6 = q => q.match(/packet for ([0-9A-F:]+) arrives|packet for ([0-9A-F:]+)\?/).slice(1).find(Boolean);

test("IPv6 lookup: the answer is the longest matching prefix in show ipv6 route as printed", () => {
  const seen = {};
  for (let s = 1; s <= 1500; s++) {
    const q = RT.question(makeRng(s), "lookup6"), rs = parse6(q.x);
    assert.equal(q.a, answer6(rs, dst6(q.q)), "seed " + s);
    assert.ok(q.opts.includes(q.a) && new Set(q.opts).size === q.opts.length && q.opts.length >= 3, "seed " + s);
    assert.ok(!/Gateway of last resort/.test(q.x), "IPv6 has no gateway of last resort line");
    assert.ok(rs.some(r => r.code === "L" && r.net === "FF00::" && r.p === 8 && r.out === "Null0"), "the multicast local route");
    const k = q.a.startsWith("Dropped") ? "dropped" : q.a.startsWith("Load") ? "ecmp" : q.a.startsWith("Directly") ? "connected" : /FE80/.test(q.a) ? "link local" : "global";
    seen[k] = (seen[k] || 0) + 1;
    if (/::\/0/.test(q.x)) seen.def = (seen.def || 0) + 1;
  }
  for (const k of ["dropped", "ecmp", "connected", "link local", "global", "def"]) assert.ok((seen[k] || 0) >= 40, `${k}: ${seen[k] || 0}`);
});

test("IPv6 addresses are written as IOS writes them: upper case, leading zeros dropped, the longest zero run as ::", () => {
  const { v6n, v6s } = RT;
  assert.equal(v6s(v6n("2001:0db8:0000:0012:0000:0000:0000:0001")), "2001:DB8:0:12::1");
  assert.equal(v6s(v6n("2001:db8:0:0:1:0:0:1")), "2001:DB8::1:0:0:1", "the first of two equal runs");
  assert.equal(v6s(v6n("2001:db8:1:0:2:3:4:5")), "2001:DB8:1:0:2:3:4:5", "a single zero group is not shortened");
  assert.equal(v6s(0n), "::");
  for (let s = 1; s <= 300; s++) for (const a of RT.question(makeRng(s), "lookup6").x.match(/\b[0-9A-F]{1,4}(?::[0-9A-F]{0,4}){2,7}/g))
    assert.equal(v6s(v6n(a)), a, "every address in the table is already in its shortest form: " + a);
});

test("IPv6 fail: routes out the failed interface leave, and a floating ipv6 route from the config takes over", () => {
  let floated = 0, n = 0;
  for (let s = 1; s <= 800; s++) {
    const q = RT.question(makeRng(s), "fail6");
    if (q.kind !== "fail6") continue;
    n++;
    const [tbl, cfg] = q.x.split("\n\nR1#show running-config | include ipv6 route\n"), down = short(q.q.match(/^(\S+) on R1 goes down/)[1]), routes = parse6(tbl);
    const left = routes.map(r => ({ ...r, paths: r.paths.filter(p => p.out !== down) })).filter(r => r.code === "C" || r.code === "L" ? r.out !== down : r.paths.length);
    const conn = left.filter(r => r.code === "C");
    const statics = cfg.split("\n").map(l => l.match(/^ipv6 route ([0-9a-f:]+)\/(\d+) ([0-9a-f:]+)(?: (\d+))?$/)).map(m => ({ net: m[1].toUpperCase(), p: +m[2], via: m[3].toUpperCase(), ad: m[4] ? +m[4] : 1 }));
    for (const st of statics.sort((a, b) => a.ad - b.ad)) {
      const c = conn.find(c => in6(st.via, c.net, c.p));
      if (c && !left.some(r => r.net === st.net && r.p === st.p)) { left.push({ code: "S", net: st.net, p: st.p, paths: [{ via: st.via, out: c.out }] }); if (st.ad > 1) floated++; }
    }
    assert.equal(q.a, answer6(left, dst6(q.q)), "seed " + s);
  }
  assert.ok(n >= 700, "nearly all seeds make a failure question: " + n);
  assert.ok(floated >= 20, "floating statics take over in many: " + floated);
});

test("IPv6 read: an OSPFv3 next hop is the neighbor's link local address, and codes mean what IOS says", () => {
  for (let s = 1; s <= 400; s++) {
    const q = RT.question(makeRng(s), "read6");
    assert.ok(q.opts.includes(q.a) && new Set(q.opts).size === 4, "seed " + s);
    const ll = q.q.match(/what is (FE80::\d)\?/);
    if (ll) assert.match(q.a, new RegExp(`^${ll[1] === "FE80::2" ? "R2" : "R3"}'s link local address on the link out ${q.x.match(/via FE80::\d, GigabitEthernet(\d\/\d)/)[1].replace(/^/, "G")}$`));
    else assert.ok(q.x.startsWith(q.q.match(/the code (\S+) at/)[1] + " "), "seed " + s);
  }
});

test("the trainer mixes IPv4 and IPv6 tables", () => {
  const rng = makeRng(11), lv = TRAIN_LEVELS.find(l => l.id === "rt"); let six = 0;
  for (let k = 0; k < 300; k++) if (/show ipv6 route|ipv6/.test(lv.gen(rng).x)) six++;
  assert.ok(six > 60 && six < 160, "about a third IPv6: " + six);
});
