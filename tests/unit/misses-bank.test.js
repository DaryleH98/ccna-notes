// The misses drill's generators: each makes well formed questions, and for the topics with arithmetic an independent
// solver agrees with the answer marked right. Hundreds of seeds per topic, so a bad corner (two equal options, a wrong
// answer for one value) shows up here, not in front of the learner.
const test = require("node:test"), assert = require("node:assert/strict");
const { MISS_TOPICS } = require("../../misses-bank.js");

const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const make = (tp, seed) => { const r = rng(seed); for (let k = 0; k < 50; k++) { const q = tp.gen(r); if (q) return q; } return null; };
const N = 300, byId = Object.fromEntries(MISS_TOPICS.map(t => [t.id, t]));
const ip2n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0) >>> 0;
const prose = q => [q.q, q.hint, ...q.opts.flatMap(o => [o.t, o.why])].join(" ").replace(/`[^`]*`/g, "");

test("every topic: a priority, a v2.0 domain, and well formed questions every time", () => {
  assert.equal(new Set(MISS_TOPICS.map(t => t.id)).size, MISS_TOPICS.length, "topic ids are unique");
  assert.ok(MISS_TOPICS.filter(t => t.pri === 1).length >= 10, "all of Priority 1");
  for (const tp of MISS_TOPICS) {
    assert.ok([1, 2, 3].includes(tp.pri) && [1, 2, 3, 4, 5].includes(tp.dom), tp.id);
    const keys = new Set();
    for (let s = 1; s <= N; s++) {
      const q = make(tp, s * 7919 + tp.id.length); assert.ok(q, `${tp.id} seed ${s}: no question in 50 tries`);
      const where = `${tp.id} seed ${s}`;
      assert.equal(q.opts.length, 4, where);
      assert.equal(new Set(q.opts.map(o => o.t)).size, 4, `${where}: four different options: ${q.opts.map(o => o.t).join(" | ")}`);
      assert.equal(q.opts.filter(o => o.ok).length, q.two ? 2 : 1, `${where}: right answers`);
      assert.ok(q.opts.every(o => o.why && o.why.length > 10), `${where}: every option says why`);
      assert.ok(q.q && q.hint && q.key, where);
      assert.doesNotMatch(prose(q), /[A-Za-z0-9]-[A-Za-z]|\s-\s/, `${where}: no hyphens outside commands: ${prose(q).match(/.{0,20}[A-Za-z0-9]-[A-Za-z].{0,20}|.{0,20}\s-\s.{0,20}/)}`);
      assert.ok(q.opts.filter(o => !o.ok).every(o => /^(Your logged mistake|Not one of your logged mistakes): /.test(o.why)), `${where}: each wrong option names its mistake`);
      keys.add(q.key);
    }
    assert.ok(keys.size >= Math.min(N, 10), `${tp.id}: fresh values (${keys.size} different questions)`);
  }
});

test("Priority 1 topics use the learner's own mistakes for most wrong options", () => {
  for (const tp of MISS_TOPICS.filter(t => t.pri === 1)) {
    const q = make(tp, 42), mine = q.opts.filter(o => !o.ok && /^Your logged mistake/.test(o.why)).length;
    assert.ok(mine >= 1, `${tp.id}: at least one wrong option is a logged mistake`);
    assert.ok(q.opts.filter(o => !o.ok && /^Not one of/.test(o.why)).length <= 2, `${tp.id}: at most two others`);
  }
});

test("independent solvers agree with the marked answer", () => {
  const right = q => q.opts.find(o => o.ok).t;
  for (let s = 1; s <= N; s++) {
    // router ID: manual, then highest up loopback, then highest up physical
    let q = make(byId.rid, s); {
      const rows = [...q.exhibit.matchAll(/^(\S+)\s+(\d+\.\d+\.\d+\.\d+)\s+YES manual (up|administratively down)/gm)].map(m => ({ n: m[1], ip: m[2], up: m[3] === "up" }));
      const manual = (q.exhibit.match(/router-id (\S+)/) || [])[1];
      const hi = l => l.sort((a, b) => ip2n(b.ip) - ip2n(a.ip))[0].ip;
      assert.equal(right(q), manual || hi(rows.filter(x => x.up && /^Loopback/.test(x.n))), `rid seed ${s}`);
    }
    // wildcard: the interfaces whose address matches network/wildcard
    q = make(byId.wildcard, s); {
      const [, net, wc] = q.exhibit.match(/network (\S+) (\S+) area/), n = ip2n(net), w = ip2n(wc);
      const hit = [...q.exhibit.matchAll(/^GigabitEthernet(\S+)\s+(\S+)/gm)].filter(m => ((ip2n(m[2]) & ~w) >>> 0) === ((n & ~w) >>> 0)).map(m => "G" + m[1]);
      assert.equal(right(q), hit.join(" and ") || "None of them", `wildcard seed ${s}`);
    }
    // modified EUI 64 from the MAC in the exhibit
    q = make(byId.eui64, s); {
      const mac = q.exhibit.match(/address is (\S+)/)[1].replace(/\./g, ""), b = mac.match(/../g).map(x => parseInt(x, 16)); b[0] ^= 2;
      const id = [b[0], b[1], b[2], 0xff, 0xfe, b[3], b[4], b[5]].map(x => x.toString(16).padStart(2, "0")).join("");
      const expand = t => { if (!t.includes("::")) return t.split(":").map(x => parseInt(x, 16)); const [a, c] = t.split("::"), A = a ? a.split(":") : [], C = c ? c.split(":") : []; return [...A, ...Array(8 - A.length - C.length).fill("0"), ...C].map(x => parseInt(x, 16)); };
      const pre = expand(q.exhibit.match(/ipv6 address (\S+)\/64/)[1]).slice(0, 4);
      const groups = [...pre, ...id.match(/..../g).map(x => parseInt(x, 16))];
      const full = expand(right(q));
      assert.deepEqual(full, groups, `eui64 seed ${s}`);
    }
    // VLSM: the answer starts where LAN B ends, aligned to its own size, and overlaps nothing
    q = make(byId.vlsm, s); {
      const [, bStart, bP] = q.exhibit.match(/LAN B  \S+\.(\d+)\/(\d+)/), [, cStart, cP] = right(q).match(/\.(\d+)\/(\d+)$/);
      assert.equal(+cStart, +bStart + 2 ** (32 - +bP), `vlsm seed ${s}`); assert.equal(+cStart % 2 ** (32 - +cP), 0);
      const need = +q.exhibit.match(/needs (\d+) hosts/)[1]; assert.ok(2 ** (32 - +cP) - 2 >= need && 2 ** (31 - +cP) - 2 < need, `vlsm seed ${s}: the smallest block that fits`);
    }
    // subnetting and address types by arithmetic
    q = make(byId.subnetting, s); {
      const m = q.q.match(/Host (\S+)\/(\d+)/);
      if (m) { const n = ip2n(m[1]), mask = m[2] ? (0xffffffff << (32 - +m[2])) >>> 0 : 0, bc = ((n & mask) | ~mask) >>> 0, t = ip2n(right(q));
        assert.equal(t, /broadcast/.test(q.q) ? bc : bc - 1, `subnetting seed ${s}`); }
      else { const p = +q.q.match(/\/(\d+)/)[1]; assert.equal(ip2n(right(q)), (0xffffffff << (32 - p)) >>> 0, `mask seed ${s}`); }
    }
    q = make(byId.addrtype, s); {
      const [, net, p, ip] = q.q.match(/In (\S+)\/(\d+), what is (\S+)\?/), mask = (0xffffffff << (32 - +p)) >>> 0, n = ip2n(ip);
      const want = ((n & mask) >>> 0) === n ? "The network address" : ((n | ~mask) >>> 0) === n ? "The broadcast address" : "A usable host address";
      assert.equal(right(q), want, `addrtype seed ${s} ${ip}/${p}`); void net;
    }
    q = make(byId.ttl, s); assert.equal(+right(q), +q.q.match(/TTL \(Time to Live\) (\d+)/)[1] - (q.diagram.match(/R\d/g) || []).length, `ttl seed ${s}`);
    q = make(byId.ihl, s); assert.equal(right(q), `Version 4, header ${parseInt(q.exhibit.slice(-1), 16) * 4} bytes`, `ihl seed ${s}`);
    q = make(byId.classes, s); { const o = +q.q.match(/is (\d+)\./)[1]; assert.match(right(q), new RegExp("^Class " + (o < 127 ? "A" : o < 192 ? "B" : o < 224 ? "C" : o < 240 ? "D" : "E"))); }
  }
});

test("the schedule: a miss next day, clean rights 3, 7, 14 days, hints and guesses do not count, mastery on 3 days", () => {
  const { MISS_SCHED: S } = require("../../misses-bank.js"), D = 864e5;
  const t0 = new Date(2027, 0, 4, 9).getTime(), day = n => new Date(2027, 0, 4 + n, 9).getTime(), st = {};
  let e = S.record(st, "rid", false, false, true, t0);
  assert.equal(e.due, new Date(2027, 0, 5).getTime(), "missed: due at the start of the next day");
  e = S.record(st, "rid", true, false, true, day(1)); assert.equal(e.due, new Date(2027, 0, 8).getTime(), "then 3 days");
  e = S.record(st, "rid", true, true, true, day(4)); assert.equal(e.due, new Date(2027, 0, 9).getTime(), "a hint: back the next day, not moved on");
  e = S.record(st, "rid", true, false, false, day(5)); assert.equal(e.step, 1, "a guess does not move it on either");
  e = S.record(st, "rid", true, false, true, day(6)); assert.equal(e.due, new Date(2027, 0, 17).getTime(), "then 7 days");
  assert.equal(S.mastered(e), false, "clean on 2 days only (day 1 and day 6)");
  e = S.record(st, "rid", true, false, true, day(13)); assert.equal(e.due, new Date(2027, 0, 31).getTime(), "then 14 days (Jan 17 to Jan 31)");
  assert.equal(S.mastered(e), true, "clean right on 3 different days");
  const same = {}; S.record(same, "x", true, false, true, t0); S.record(same, "x", true, false, true, t0 + 60e3); S.record(same, "x", true, false, true, t0 + 120e3);
  assert.equal(S.mastered(same.x), false, "three right answers on one day are one day");
  S.record(st, "rid", false, false, true, day(30)); assert.equal(S.mastered(st.rid), false, "a later miss takes mastery away");
  // sessions: due topics only, Priority 1 first, at most 15
  const topics = MISS_TOPICS, ses = S.session(topics, {}, t0, 15, () => 0.5);
  assert.equal(ses.length, 15); assert.ok(ses.slice(0, 10).every(t => t.pri === 1), "all of Priority 1 first");
  const notDue = { [topics[0].id]: { hist: [], step: 1, due: t0 + 5 * D } };
  assert.ok(!S.session(topics, notDue, t0, 40).some(t => t.id === topics[0].id), "a topic not due is left out");
  assert.equal(S.dueCount(topics, notDue, t0), topics.length - 1);
});

test("diagrams fit a phone: no line wider than 38 characters (wider ones were cut off)", () => {
  for (const tp of MISS_TOPICS) for (let s = 1; s <= 100; s++) {
    const q = make(tp, s); if (!q.diagram) continue;
    for (const l of q.diagram.split("\n")) assert.ok(l.length <= 38, `${tp.id}: ${l}`);
  }
});

test("found in review: no exhibit gives its answer away, every explanation fits its option, no float noise", () => {
  for (let s = 1; s <= N; s++) {
    const t = make(byId.stptimers, s); assert.equal(t.exhibit, null, "show spanning-tree prints all three timers");
    const b = make(byId.bridgeprio, s), base = b.opts.find(o => o.ok).t.match(/priority (\d+)/)[1];
    assert.doesNotMatch(b.exhibit, new RegExp(`priority ${base}\\b|sys-id-ext`), `bridgeprio seed ${s}: the breakdown is the answer`);
    const a = make(byId.addrtype, s), right = a.opts.find(o => o.ok).t;
    for (const o of a.opts.filter(o => !o.ok)) {
      if (o.t === "The network address") assert.match(o.why, /network address needs every host bit 0/);
      if (o.t === "The broadcast address") assert.match(o.why, /broadcast address needs every host bit 1/);
      if (o.t === "A usable host address") assert.match(o.why, new RegExp(`every host bit is ${right === "The network address" ? 0 : 1}`));
    }
    const c = make(byId.stpcost, s); assert.ok(c.opts.every(o => /^\d+(\.\d)?$/.test(o.t)), `stpcost seed ${s}: ${c.opts.map(o => o.t)}`);
    const w = make(byId.wildcard, s); assert.ok(w.opts.filter(o => /^Your logged mistake/.test(o.why)).every(o => /255 as must match/.test(o.why)), "only the logged mistake carries its label");
    const rc = make(byId.routecodes, s), nh = rc.exhibit.match(/via (\S+)/)[1].replace(/\.\d+$/, ".0/24");
    assert.match(rc.exhibit, new RegExp(`^C\\s+${nh.replace(/\./g, "\\.")} is directly connected`, "m"), "the next hop is reachable");
    const rid = make(byId.rid, s), ips = [...rid.exhibit.matchAll(/YES manual/g)].length, uniq = new Set([...rid.exhibit.matchAll(/^\S+\s+(\d+\.\d+\.\d+\.\d+)/gm)].map(m => m[1])).size;
    assert.equal(uniq, ips, `rid seed ${s}: every interface has its own address`);
  }
});

test("every question shows its working, and neither hint holds the answer", () => {
  // a hint that is the answer, or the values the answer is picked from, is allowed only for the order and the five distances
  const COMPUTED = ["rid", "wildcard", "eui64", "vlsm", "trunk", "arp", "rootport", "stptimers", "stpcost", "bridgeprio", "subnetting", "addrvsroute", "ttl", "ihl", "classes", "addrtype"];
  for (const tp of MISS_TOPICS) for (let s = 1; s <= N; s++) {
    const q = make(tp, s), where = `${tp.id} seed ${s}`, steps = q.work.filter(w => !w.pre);
    assert.ok(q.more && q.more !== q.hint, `${where}: a second hint`);
    assert.ok(steps.length >= 2, `${where}: at least two steps`);
    for (const t of [q.more, q.hint, ...steps]) {
      assert.doesNotMatch(t, /undefined|NaN|\[object|Infinity|(?<![\w.])\d+\.\d{5,}(?![\w.])/, where + ": " + t);
      assert.doesNotMatch(t.replace(/`[^`]*`/g, ""), /[A-Za-z0-9]-[A-Za-z]|\s-\s/, where + ": no hyphens: " + t);
      // every sum shown is right
      for (const [, e, r] of t.matchAll(/((?:\d+ [+×÷−] )+\d+) = (\d+)/g)) {
        const n = e.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
        assert.equal(Function("return " + n)(), +r, `${where}: ${e} = ${r}`);
      }
    }
    for (const w of q.work.filter(x => x.pre)) for (const l of w.pre.split("\n")) assert.ok(l.length <= 36, `${where}: too wide for a phone: ${l}`);
    if (COMPUTED.includes(tp.id)) for (const o of q.opts.filter(x => x.ok)) {
      const a = o.t.replace(/`/g, "").replace(/ seconds$/, "").replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
      assert.doesNotMatch(tp.id === "ttl" || tp.id === "stpcost" ? "" : q.hint + " " + q.more, new RegExp(`(^|[^\\d.])${a}(?![\\d.]*\\d)`), `${where}: the hint gives away ${o.t}`);
    }
  }
});

test("wildcard: the bits shown and the range agree with each interface", () => {
  for (let s = 1; s <= N; s++) {
    const q = make(byId.wildcard, s), rows = q.work.find(w => w.pre).pre.split("\n").map(l => l.match(/^(\d+) +([01]+) ([01]+) {2}(.*)$/));
    for (const [, n, a, b] of rows) assert.equal(parseInt(a + b, 2), +n, `seed ${s}`);
    const net = rows.find(r => r[4] === "network");
    for (const r of rows.filter(x => /^G0/.test(x[4]))) assert.equal(r[2] === net[2], / match$/.test(r[4]) && !/no match/.test(r[4]), `seed ${s}: ${r[0]}`);
    const hits = rows.filter(x => /^G0/.test(x[4]) && !/no match/.test(x[4])).map(x => x[4].split(" ")[0]).join(" and ");
    assert.equal(q.opts.find(o => o.ok).t, hits, `seed ${s}`);
  }
});
