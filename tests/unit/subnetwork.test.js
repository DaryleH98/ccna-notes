// Worked subnetting ("Show the math"): the engine's numbers, what it reads from a question, and that it agrees with
// every subnet flashcard's own answer.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { load, ANKI, ROOT } = require("../lib/load");
const { SW } = require("../../anki/subnetwork.js");
const plain = x => JSON.parse(JSON.stringify(x));
const rng = (() => { let a = 12345; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const r = n => Math.floor(rng() * n);

test("the Anki app and the CLI lab share one identical copy", () => {
  assert.equal(fs.readFileSync(path.join(ROOT, "anki/subnetwork.js"), "utf8"), fs.readFileSync(path.join(ROOT, "cli-lab/subnetwork.js"), "utf8"));
});

test("address work agrees with Python's ipaddress on 3,000 random addresses and every prefix", () => {
  const cases = [];
  for (let p = 1; p <= 32; p++) for (let k = 0; k < 94; k++) {
    const ip = [r(256), r(256), r(256), r(256)].join("."), w = SW.addressWork(ip, p).result;
    cases.push({ ip, p, w });
  }
  const py = `
import json, sys, ipaddress
bad = []
for c in json.load(sys.stdin):
    n = ipaddress.ip_network(f"{c['ip']}/{c['p']}", strict=False); w = c["w"]; p = c["p"]
    exp = {"net": str(n.network_address), "bc": str(n.broadcast_address), "mask": str(n.netmask),
           "usable": (2 if p == 31 else 1) if p >= 31 else n.num_addresses - 2,
           "first": str(n.network_address) if p >= 31 else str(n.network_address + 1),
           "last": str(n.broadcast_address) if p >= 31 else str(n.broadcast_address - 1)}
    for k, v in exp.items():
        if w[k] != v: bad.append(f"{c['ip']}/{p} {k}: {w[k]} vs {v}")
print(json.dumps(bad[:15]))`;
  assert.deepEqual(JSON.parse(execFileSync("python3", ["-I", "-c", py], { input: JSON.stringify(cases) }).toString()), []);
});

test("prefix facts: octet index, network bits, block size, mask and wildcard for every prefix", () => {
  for (let p = 1; p <= 32; p++) {
    const f = SW.prefixFacts(p), mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0, octets = [24, 16, 8, 0].map(b => (mask >>> b) & 255);
    assert.equal(f.mask, octets.join("."), `/${p} mask`);
    assert.equal(f.wild, octets.map(o => 255 - o).join("."), `/${p} wildcard`);
    assert.equal(f.h, 32 - p);
    if (p % 8 && p < 32) {
      assert.equal(f.k, Math.floor(p / 8), `/${p} octet index`); assert.equal(f.nbits, p % 8);
      assert.equal(f.block, 256 - octets[f.k], `/${p} block = 256 − mask octet`); assert.equal(f.block, 2 ** (8 - p % 8));
    }
  }
  assert.equal(SW.prefixFacts(21).k, 2, "/21 breaks in the 3rd octet (index 2 counting from 0)");
  assert.equal(SW.prefixFacts(12).block, 16); assert.equal(SW.prefixFacts(20).block, 16); assert.equal(SW.prefixFacts(27).block, 32);
});

test("hosts needed: the prefix is the smallest that fits, by brute force, for 1 to 70,000 hosts", () => {
  for (const n of [1, 2, 3, 6, 7, 14, 15, 30, 31, 32, 50, 62, 63, 100, 126, 127, 254, 255, 300, 500, 510, 511, 1000, 1022, 1023, 4094, 16382, 65534, 65535, 70000]) {
    const { p, usable } = SW.hostsWork(n, false).result, want = Math.max(...Array.from({ length: 31 }, (_, i) => i + 1).filter(q => 2 ** (32 - q) - 2 >= n));
    assert.equal(p, want, `${n} hosts`); assert.ok(usable >= n); assert.equal(usable, 2 ** (32 - p) - 2);
  }
  assert.equal(SW.hostsWork(30, true).result.p, 26, "30 hosts plus the gateway is 31: needs /26, not /27");
  assert.equal(SW.tasks("A LAN has 45 PCs. How many usable addresses does its subnet need?")[0].plus, true, "a LAN of PCs needs its gateway's address too");
});

test("subnets needed: the fewest borrowed bits, and the new prefix from the parent", () => {
  for (const [n, base, s] of [[2, 24, 1], [3, 24, 2], [4, 24, 2], [5, 24, 3], [14, 24, 4], [16, 24, 4], [17, 24, 5], [500, 16, 9], [1000, 8, 10], [1024, 8, 10], [1025, 8, 11]]) {
    const w = SW.subnetsWork(n, base).result;
    assert.equal(w.s, s, `${n} subnets`); assert.equal(w.p, base + s);
    assert.ok(2 ** s >= n && 2 ** (s - 1) < n);
  }
});

test("mask to prefix counts the ones in every valid mask", () => {
  for (let p = 8; p <= 32; p++) {
    const m = SW.prefixFacts(p).mask, w = SW.maskWork(m).result;
    assert.equal(w.p, p, m); assert.equal(w.usable, SW.prefixFacts(p).usable);
  }
});

test("split work lists the subnets in order, a block apart", () => {
  const w = SW.splitWork("192.168.100.0", 24, 27).result;
  assert.equal(w.count, 8); assert.deepEqual(plain(w.list), [0, 32, 64, 96, 128, 160, 192, 224].map(x => "192.168.100." + x));
  assert.equal(SW.splitWork("172.16.0.0", 16, 18).result.list[3], "172.16.192.0");
});

test("reading the question: each kind of subnet question gets the right work", () => {
  const kinds = q => plain(SW.tasks(q)).map(t => t.kind + (t.p != null ? "/" + t.p : t.base != null ? "/" + t.base : "") + (t.n != null ? ":" + t.n : "") + (t.mask ? ":" + t.mask : ""));
  assert.deepEqual(kinds("Host 172.16.45.200/21. What are its network and broadcast addresses?"), ["address/21"]);
  assert.deepEqual(kinds("How many usable host addresses does a /23 have?"), ["prefix/23"]);
  assert.deepEqual(kinds("How many hosts fit in a subnet with mask 255.255.252.0?"), ["mask:255.255.252.0"]);
  assert.deepEqual(kinds("One subnet needs 300 hosts. What is the smallest prefix?"), ["hosts:300"]);
  assert.deepEqual(kinds("You need 1,000 subnets from 10.0.0.0/8. New prefix?"), ["subnets/8:1000"]);
  assert.deepEqual(kinds("Split 192.168.100.0/24 into /27s. What is the 5th subnet?"), ["split/27"]);
  assert.deepEqual(kinds("Are 192.168.1.30/27 and 192.168.1.33/27 in the same subnet?"), ["address/27", "address/27"]);
  assert.deepEqual(kinds("From 192.168.1.0/24: LAN A needs 100 hosts, LAN B 50, LAN C 20, plus 1 router link."), ["vlsm/24"], "a whole VLSM plan gets the VLSM layout");
  assert.deepEqual(kinds("How many /27 subnets fit in a /24?"), ["split/27"]);
  assert.deepEqual(kinds("Prefix length for 255.255.240.0?"), ["mask:255.255.240.0"]);
  assert.deepEqual(kinds("show ip int brief shows Gi0/1 up, protocol down. Which layer is failing?"), [], "no math box on a non subnetting question");
  assert.equal(SW.html("What does OSPF use to elect a DR?"), "");
});

test("the math box shows the powers of 2, the octet index and the bit row, and never NaN or undefined", () => {
  const h = SW.html("Host 172.16.45.200/21. What are its network and broadcast addresses?");
  assert.match(h, /<summary>Show the math<\/summary>/);
  assert.match(h, /2<sup>11<\/sup> = 2,048/); assert.match(h, /Octet index<\/span>3rd octet/);
  assert.match(h, /<table class="bits"/); assert.equal((h.match(/<td class="on/g) || []).length, 10, "5 network bits, shown in both rows");
  assert.match(h, /45 sits in 40 to 47/); assert.match(h, /172\.16\.40\.0/); assert.match(h, /172\.16\.47\.255/);
  const needs = SW.html("One subnet needs 300 hosts. What is the smallest prefix?");
  assert.match(needs, /2<sup>8<\/sup> − 2<\/td><td>254<\/td><td>too small/); assert.match(needs, /2<sup>9<\/sup> − 2<\/td><td>510<\/td><td>✓ fits/);
  for (let p = 1; p <= 32; p++) for (const q of [`10.20.30.40/${p}`, `/${p}`]) assert.doesNotMatch(SW.html(q + " network?"), /NaN|undefined|Infinity/, q);
});

test("question text cannot inject HTML into the math box", () => {
  const h = SW.html('<img src=x onerror=alert(1)> Host 10.0.0.5/24?');
  assert.doesNotMatch(h, /<img|onerror/);
});

/* the real flashcards */
const anki = load("anki", [...ANKI, "subnetwork.js"]);
const strip = s => String(s).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
const SUB = plain(anki.run(`BUILT_IN.filter(c => [13, 14, 15].includes(c.day) || ([7, 8].includes(c.day) && /\\/\\d\\d?\\b/.test(c.q)))`));

test("most subnet flashcards get worked math, and none of it is broken", () => {
  const withMath = SUB.filter(c => SW.tasks(c.q).length);
  assert.ok(withMath.length >= 45, `${withMath.length} of ${SUB.length} cards have math`);
  for (const c of SUB) assert.doesNotMatch(SW.html(c.q), /NaN|undefined|Infinity/, c.q);
});

test("the worked math agrees with each flashcard's own answer", () => {
  // the main result of each piece of work must appear in the card's answer (numbers with or without commas)
  const has = (a, v) => { const t = strip(a).replace(/(\d),(\d)/g, "$1$2"); return t.includes(String(v)); };
  const disagree = [];
  for (const c of SUB) for (const t of SW.tasks(c.q)) {
    const w = SW.work(t).result, a = c.a;
    // what the card must say for each kind of work (any correct form counts)
    const hostTasks = SW.tasks(c.q).filter(x => x.kind === "hosts");
    const checks = t.kind === "hosts" ? (t === hostTasks[0] ? [[`/${w.p}`, String(t.n + (t.plus ? 1 : 0))]] : [])
      : t.kind === "subnets" && w.p != null ? [[`/${w.p}`, String(2 ** (32 - w.p))]]
      : t.kind === "mask" && /CIDR|prefix|mask →|Mask →|\?$/i.test(strip(c.q)) && !/hosts/i.test(strip(c.q)) ? [[`/${w.p}`]]
      : t.kind === "mask" ? [[String(w.usable), `/${w.p}`]] : [];
    if (t.kind === "address") {   // whichever addresses the answer names must be the ones the math gives
      const named = (strip(a).match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) || []);
      const known = [w.net, w.bc, w.first, w.last];
      for (const ip of named) if (!new RegExp("not " + ip.replace(/\./g, "\\.")).test(strip(a)) && ip.startsWith(t.ip.split(".").slice(0, 1)[0] + ".") && !known.includes(ip) && !SW.tasks(c.q).some(x => x.ip === ip)) {
        // an address in the answer that is none of this subnet's: fine only if another task on the card explains it
        if (!SW.tasks(c.q).filter(x => x.kind === "address").some(x => { const r = SW.work(x).result; return [r.net, r.bc, r.first, r.last].includes(ip); })) disagree.push(`${c.q.slice(0, 60)} → ${ip} is not ${t.ip}/${t.p}'s network, broadcast, first or last`);
      }
    }
    for (const any of checks) if (!any.some(v => has(a, v))) disagree.push(`${strip(c.q).slice(0, 70)} → math says ${any.join(" or ")}, card says "${strip(a).slice(0, 60)}"`);
  }
  assert.deepEqual(disagree, []);
});

/* the CLI lab speed trainer: every subnetting question gets math, and the math gives exactly the trainer's answer */
test("speed trainer: 4,000 generated questions, the math box gives the same answer as the trainer every time", () => {
  const cli = load("cli-lab", ["core.js", "netmath.js", "trainer.js", "subnetwork.js"]);
  const { TRAIN_LEVELS, makeRng } = cli.run("({ TRAIN_LEVELS, makeRng })");
  const bad = [];
  for (const lv of TRAIN_LEVELS.filter(l => l.id !== "acl" && l.id !== "rt")   // no math box on these (an ACL, a routing table)
) {
    const g = makeRng(99);
    for (let k = 0; k < 1000; k++) {
      const q = lv.gen(g), ts = SW.tasks(q.q);
      if (!ts.length) { bad.push(`${lv.id}: no math for "${q.q}"`); continue; }
      const w = SW.work(ts[0]).result, t = q.q;
      const got = /^Network address|^Which subnet/.test(t) ? w.net : /^Broadcast/.test(t) ? w.bc : /^First usable/.test(t) ? w.first : /^Last usable/.test(t) ? w.last
        : /^How many usable hosts/.test(t) ? String(w.usable) : /^Dotted mask/.test(t) ? w.mask : /^Prefix length/.test(t) ? String(w.p)
        : /^Smallest subnet/.test(t) ? String(w.p) : /subnets fit/.test(t) ? String(w.count) : /^Wildcard for (subnet mask|a \/)/.test(t) ? (w.wild || SW.prefixFacts(w.p).wild)
        : /^Wildcard that matches/.test(t) ? w.wild : null;
      if (got === null) { bad.push(`${lv.id}: unrecognised "${t}"`); continue; }
      if (got !== q.a) bad.push(`${lv.id}: "${t}" trainer ${q.a}, math ${got}`);
    }
  }
  assert.deepEqual(bad.slice(0, 15), []);
});

/* formulas, the subnet chart and the powers of 2 ladder */
const cellsOf = (h, cls) => [...h.matchAll(new RegExp(`<td class="${cls}">([^<]+)</td>`, "g"))].map(m => m[1]);
test("the subnet chart highlights the right prefix, mask octet and block size for every prefix from /9 to /32", () => {
  for (let p = 9; p <= 32; p++) {
    const h = SW.work({ kind: "prefix", p }).steps.join(""), chart = (h.match(/<table class="schart"[\s\S]*?<\/table>/) || [""])[0];
    assert.ok(chart, `/${p}: chart missing`);
    assert.deepEqual(cellsOf(chart, "pick"), [`/${p}`], `/${p}: the highlighted prefix`);
    const block = 2 ** (8 - ((p - 1) % 8 + 1)), col = cellsOf(chart, "col").map(Number);
    assert.deepEqual(col, [block, 256 - block], `/${p}: the column read straight up`);
    const row = p >= 25 ? "4th" : p >= 17 ? "3rd" : "2nd";
    assert.match(h, new RegExp(`find /${p} in the ${row} octet row and read straight up: mask octet <b>${256 - block}</b>, block size <b>${block}</b>`));
    if (p % 8) { const f = SW.prefixFacts(p); assert.equal(f.block, block); assert.equal(f.maskOctet, 256 - block); }
  }
  assert.doesNotMatch(SW.work({ kind: "prefix", p: 8 }).steps.join(""), /class="schart"/, "/8 is not on the chart");
});

test("the powers of 2 ladder runs from 2^1 and highlights the rung the answer needs", () => {
  const rung = h => (h.match(/<span class="hi">2<sup>(\d+)<\/sup>/) || [])[1];
  assert.equal(rung(SW.work({ kind: "prefix", p: 21 }).steps.join("")), "11");
  assert.equal(rung(SW.work({ kind: "hosts", n: 300 }).steps.join("")), "9");
  assert.equal(rung(SW.work({ kind: "subnets", n: 14, base: 24 }).steps.join("")), "4");
  assert.equal(rung(SW.work({ kind: "range", lo: "10.67.40.0", hi: "10.67.47.255" }).steps.join("")), "11");
  const lad = SW.work({ kind: "prefix", p: 26 }).steps.join("").match(/<div class="ladder"[\s\S]*?<\/div>/)[0];
  assert.match(lad, /2<sup>1<\/sup> = 2</); assert.match(lad, /2<sup>8<\/sup> = 256</);
});

test("every kind of question lists its formulas first", () => {
  const first = t => SW.work(t).steps[0];
  assert.match(first({ kind: "address", ip: "10.1.2.3", p: 26 }), /block size = 256 − mask octet[\s\S]*network = ⌊octet ÷ block⌋ × block[\s\S]*broadcast = network \+ block − 1/);
  assert.match(first({ kind: "prefix", p: 23 }), /usable hosts = 2<sup>h<\/sup> − 2/);
  assert.match(first({ kind: "hosts", n: 50 }), /2<sup>h<\/sup> − 2 ≥ hosts needed/);
  assert.match(first({ kind: "subnets", n: 14, base: 24 }), /2<sup>s<\/sup> ≥ subnets needed/);
  assert.match(first({ kind: "range", lo: "10.0.0.0", hi: "10.0.0.255" }), /wildcard = 255\.255\.255\.255 − mask/);
  for (const t of [{ kind: "address", ip: "1.2.3.4", p: 20 }, { kind: "prefix", p: 30 }, { kind: "mask", mask: "255.255.240.0" }, { kind: "hosts", n: 9 }, { kind: "subnets", n: 3, base: 24 }, { kind: "split", ip: "10.0.0.0", base: 24, p: 26 }, { kind: "range", lo: "10.0.0.0", hi: "10.0.0.63" }])
    assert.match(first(t), /<span class="mk">Formulas<\/span>/, t.kind);
});

test("every subnet flashcard with math gets the formulas, the ladder, and the chart whenever its prefix is on it", () => {
  const bad = [];
  for (const c of SUB) {
    const ts = SW.tasks(c.q); if (!ts.length) continue;
    const h = SW.html(c.q);
    if (!/class="formulas"/.test(h)) bad.push(`no formulas: ${strip(c.q).slice(0, 60)}`);
    if (!/class="ladder"/.test(h) && ts.some(t => t.kind !== "address" || t.p < 31)) bad.push(`no ladder: ${strip(c.q).slice(0, 60)}`);
    const ps = ts.map(t => SW.work(t).result.p).filter(p => p >= 9 && p <= 32);
    if (ps.length && !/class="schart"/.test(h)) bad.push(`no chart: ${strip(c.q).slice(0, 60)}`);
  }
  assert.deepEqual(bad, []);
});

/* ---------- the other CCNA math ---------- */
test("binary and decimal: every value 0 to 255 both ways", () => {
  for (let n = 0; n <= 255; n++) {
    const b = n.toString(2).padStart(8, "0");
    assert.equal(SW.binaryWork(b).result.n, n); assert.equal(SW.decimalWork(n).result.bin, b);
  }
});

test("wildcards: every valid wildcard gives the right mask, prefix and block size", () => {
  for (let p = 8; p <= 32; p++) {
    const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0, w = [24, 16, 8, 0].map(b => 255 - ((mask >>> b) & 255)).join(".");
    const r = SW.wildcardWork(w).result;
    assert.equal(r.p, p, w); assert.equal(r.size, 2 ** (32 - p), w);
  }
  assert.equal(SW.wildcardWork("0.0.0.3").result.p, 30);
});

test("classes, OSPF cost, IPv6 sizes and the STP priority split", () => {
  assert.deepEqual([["A", 16777214], ["B", 65534], ["C", 254]].map(([c]) => SW.classWork(c).result.usable), [16777214, 65534, 254]);
  assert.deepEqual(plain(SW.ospfCostWork([10, 100, 1000, 10000]).result.costs), [10, 1, 1, 1], "100 ÷ bandwidth, never below 1");
  const oc = SW.ospfCostWork([1000, 10000]);   // all four Ethernet speeds, whatever the card names
  assert.deepEqual([plain(oc.result.costs), plain(oc.result.fixed)], [[10, 1, 1, 1], [1000, 100, 10, 1]]);
  const shown = [...oc.steps.join("").matchAll(/aria-label="([\d,]+) divided by ([\d,]+)".*?oc-r">= ([\d.,]+)<.*?oc-c[^>]*>([\d,]+)</g)].map(m => m.slice(1).map(x => +x.replace(/,/g, "")));
  assert.equal(shown.length, 8);
  const conv = [...oc.steps[0].matchAll(/oc-s">([\d]+) ([MG])bps<.*?oc-r">([^<]+)<.*?oc-y">([\d,]+)</g)];
  assert.equal(conv.length, 4);
  for (const [, n, u, math, y] of conv) { assert.equal(+y.replace(/,/g, ""), u === "G" ? n * 1000 : +n); assert.equal(math, u === "G" ? `${n} × 1,000` : "already Mbps"); }
  for (const [x, y, r, c] of shown) { assert.equal(r, x / y, `${x} ÷ ${y}`); assert.equal(c, Math.max(1, r)); }
  assert.match(oc.steps.join(""), /auto-cost reference-bandwidth 10000</, "the same fix as the card's answer");
  assert.match(SW.ospfCostWork([100000]).steps.join(""), /reference-bandwidth 100000</, "a faster link needs a higher reference");
  assert.equal(SW.ipv6SizeWork(126).result.size, 4); assert.equal(SW.ipv6SizeWork(120).result.size, 256);
  assert.deepEqual(plain(SW.stpPriorityWork([32769, 24586, 4097]).result.parts), [[32768, 1], [24576, 10], [4096, 1]]);
});

test("MAC comparison agrees with a numeric comparison on 2,000 random pairs", () => {
  const hex = () => Array.from({ length: 12 }, () => "0123456789ABCDEF"[r(16)]).join("").replace(/(.{4})(?=.)/g, "$1.");
  for (let k = 0; k < 2000; k++) {
    const a = hex(), b = k % 10 ? hex() : a, na = BigInt("0x" + a.replace(/\./g, "")), nb = BigInt("0x" + b.replace(/\./g, ""));
    assert.equal(SW.macCompareWork(a, b).result.lower, na === nb ? null : na < nb ? a : b, `${a} vs ${b}`);
  }
});

test("longest prefix match agrees with brute force on 2,000 random tables", () => {
  const ip = () => [r(4) + 10, r(4), r(256), r(256)].join("."), n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0);
  for (let k = 0; k < 2000; k++) {
    const dest = ip(), routes = Array.from({ length: 2 + r(4) }, () => [k % 3 ? dest : ip(), [8, 12, 16, 20, 24, 28, 32][r(7)]]).map(([a, p]) => { const m = n(a) - (n(a) % 2 ** (32 - p)); return [[24, 16, 8, 0].map(b => Math.floor(m / 2 ** b) % 256).join("."), p]; });
    const want = routes.filter(([a, p]) => Math.floor(n(a) / 2 ** (32 - p)) === Math.floor(n(dest) / 2 ** (32 - p))).sort((x, y) => y[1] - x[1])[0];
    assert.equal(SW.lpmWork(dest, routes).result.best, want ? `${want[0]}/${want[1]}` : null, JSON.stringify({ dest, routes }));
  }
});

test("EUI-64: split, insert FFFE, flip the 7th bit, checked against Python", () => {
  const macs = Array.from({ length: 300 }, (_, k) => k ? Array.from({ length: 12 }, () => "0123456789abcdef"[r(16)]).join("").replace(/(.{4})(?=.)/g, "$1.") : "0050.56AB.CDEF");
  const ours = macs.map(m => SW.eui64Work(m).result.id);
  const py = `
import json, sys
out = []
for m in json.load(sys.stdin):
    d = m.replace(".", "").upper(); b = bytes.fromhex(d)
    e = bytes([b[0] ^ 2]) + b[1:3] + bytes.fromhex("FFFE") + b[3:]
    out.append(":".join(e.hex().upper()[i:i+4] for i in range(0, 16, 4)))
print(json.dumps(out))`;
  assert.deepEqual(ours, JSON.parse(execFileSync("python3", ["-I", "-c", py], { input: JSON.stringify(macs) }).toString()));
  assert.equal(ours[0], "0250:56FF:FEAB:CDEF");
});

/* every card in the deck */
const ALL = plain(anki.run(`BUILT_IN.map(c => ({ ...c, sub: [13, 14, 15].includes(c.day) || ([7, 8].includes(c.day) && /\\/\\d\\d?\\b/.test(c.q)) }))`));
const cardHTML = c => SW.html(c.q + (c.out ? "\n" + c.out : ""), { sub: c.sub, day: c.day });
const cardTasks = c => SW.tasks(c.q + (c.out ? "\n" + c.out : ""), { sub: c.sub, day: c.day });

test("the math cards outside the subnet days all get worked math", () => {
  const must = [/Convert 11011100 to decimal/, /Convert 192 to binary/, /Class B network/, /wildcard 0\.0\.0\.3 match/, /What wildcard matches 172\.16\.32\.0\/20/,
    /network 10\.0\.0\.0 0\.0\.0\.255 under router eigrp/, /does OSPF give Gigabit and 10 Gig links the same cost/, /How is OSPF cost calculated/, /Default STP cost of a 1 Gbps link/,
    /Default STP costs for 10, 100 and 1000/, /steps of 4096/, /Valid STP priority values/, /both have priority 32769/, /Which priority was configured/,
    /A packet goes to 10\.1\.1\.9/, /IPv6 \/126/, /bits in each group/, /EUI-64 to make the interface ID/, /Which class allows/];
  const missing = must.filter(re => { const c = ALL.find(x => re.test(strip(x.q))); return !c || !cardHTML(c); }).map(String);
  assert.deepEqual(missing, []);
});

test("cards that are not about math get no math box (no clutter)", () => {
  const none = [/^ROAS is set/, /Two OSPF paths to 10\.9\.9\.0\/24 have the same cost/, /Can OSPF load balance over unequal cost/,
    /HSRP priority 110/, /Router on a stick: subinterface/, /Which command shows IPv6 addresses/, /OSPF interface priority of 0/, /New router with priority 255/];
  const noisy = none.map(re => ALL.find(x => re.test(strip(x.q)))).filter(Boolean).filter(c => cardHTML(c)).map(c => strip(c.q).slice(0, 60));
  assert.deepEqual(noisy, []);
  assert.ok(none.filter(re => ALL.some(x => re.test(strip(x.q)))).length >= 7, "the guard cards still exist in the deck");
  // STP tie and parallel link cards now get the election rounds and the cost table, on purpose (no arithmetic, but the reference to answer)
});

test("the math agrees with the answer on every non subnet math card, and no box is broken", () => {
  const key = (t, w, c) => ({ binary: [String(w.n)], decimal: [w.bin], class: [String(w.usable), String(w.nets)], wildcard: [`/${w.p}`, String(w.size), w.mask, w.hi], prefix: [w.wild],
    maccmp: [w.lower, (strip(c.q).match(new RegExp("(\\w+)'s(?: MAC)? is " + w.lower)) || [])[1]], lpm: [w.best, w.best && "/" + w.best.split("/")[1]], ipv6size: [String(w.size)], ipv6group: ["16"], eui64: [w.id && w.id.replace(/:/g, "").slice(0, 4)] })[t.kind];
  const bad = [];
  for (const c of ALL) {
    const h = cardHTML(c); if (!h) continue;
    if (/NaN|undefined|Infinity/.test(h)) bad.push(`broken: ${strip(c.q).slice(0, 50)}`);
    if (c.sub) continue;
    const a = strip(c.a).replace(/(\d),(\d)/g, "$1$2");
    for (const t of cardTasks(c)) { const ks = key(t, SW.work(t).result, c); if (ks && ks[0] != null && !ks.some(k => a.includes(String(k).replace(/,/g, "")) || strip(c.a).includes(k))) bad.push(`${strip(c.q).slice(0, 55)} → ${t.kind} says ${ks[0]}`); }
  }
  assert.deepEqual(bad, []);
});

/* VLSM: a whole plan laid out largest first */
test("VLSM: the Day 15 plan is laid out largest first, packed, with the leftover range", () => {
  const t = plain(SW.tasks("From 192.168.1.0/24: LAN A needs 100 hosts, LAN B 50, LAN C 20, plus 1 router link. LAN A already has 192.168.1.0/25. Which subnets do LAN B, LAN C and the link get?"));
  assert.deepEqual(t, [{ kind: "vlsm", ip: "192.168.1.0", base: 24, needs: [{ name: "LAN A", n: 100 }, { name: "LAN B", n: 50 }, { name: "LAN C", n: 20 }], links: 1 }]);
  const w = plain(SW.work(t[0]).result);
  assert.deepEqual(w.rows.map(r => `${r.name} ${r.net}/${r.p}-${r.bc}`), ["LAN A 192.168.1.0/25-192.168.1.127", "LAN B 192.168.1.128/26-192.168.1.191", "LAN C 192.168.1.192/27-192.168.1.223", "Router link 192.168.1.224/30-192.168.1.227"]);
  assert.equal(w.left, 28); assert.equal(w.ok, true);
});

test("VLSM: order by size not by name, several links, an exact fit, and a plan that does not fit", () => {
  const a = plain(SW.vlsmWork("10.0.0.0", 21, [{ name: "LAN A", n: 300 }, { name: "LAN B", n: 200 }, { name: "LAN C", n: 500 }], 2).result);
  assert.deepEqual(a.rows.map(r => r.name + " " + r.net + "/" + r.p), ["LAN C 10.0.0.0/23", "LAN A 10.0.2.0/23", "LAN B 10.0.4.0/24", "Link 1 10.0.5.0/30", "Link 2 10.0.5.4/30"]);
  assert.ok(a.ok);
  assert.equal(plain(SW.vlsmWork("192.168.1.0", 26, [{ name: "LAN A", n: 30 }, { name: "LAN B", n: 30 }], 0).result).left, 0);
  const no = plain(SW.vlsmWork("10.0.0.0", 22, [{ name: "LAN A", n: 300 }, { name: "LAN B", n: 200 }, { name: "LAN C", n: 500 }], 2).result);
  assert.equal(no.ok, false);
  assert.match(SW.html("From 10.0.0.0/22: LAN A needs 300 hosts, LAN B 200, LAN C 500, plus two router links."), /It does not fit<\/b>: the plan needs 1,288 addresses and the \/22 has 1,024/);
});

test("VLSM: host counts at the edges, where 2^h and 2^h − 2 disagree", () => {
  const p = n => plain(SW.vlsmWork("10.0.0.0", 16, [{ name: "LAN A", n }, { name: "LAN B", n: 1 }], 0).result).rows[0].p;
  assert.equal(p(62), 26, "62 hosts fit a /26 exactly"); assert.equal(p(63), 25, "63 needs a /25: a /26 has only 62 usable");
  assert.equal(p(64), 25); assert.equal(p(126), 25); assert.equal(p(127), 24); assert.equal(p(2), 30); assert.equal(p(3), 29);
});

test("VLSM: random plans never overlap, always align to their block, and stay in order", () => {
  for (let k = 0; k < 500; k++) {
    const base = 16 + r(9), needs = Array.from({ length: 2 + r(4) }, (_, i) => ({ name: "LAN " + "ABCDEF"[i], n: 1 + r(2 ** (32 - base - 2)) })), links = r(3);
    const w = plain(SW.vlsmWork("172.16.0.0", base, needs, links).result), n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0);
    let prev = -1;
    for (const row of w.rows) { const lo = n(row.net), size = 2 ** (32 - row.p);
      assert.equal(lo % size, 0, `${row.net}/${row.p} is not on its block`); assert.ok(lo > prev, "overlap or out of order"); assert.equal(n(row.bc) - lo + 1, size); prev = n(row.bc); }
  }
});

test("no card or drill depends on another one it cannot show", () => {
  // Cram and Study shuffle, so a question must carry its own numbers and context
  const re = /\b(same (plan|network|scenario|setup|topology|design|addressing)|the (previous|last|above|earlier) (card|question|plan)|as (before|above)|from above|continu(e|ing) (the|from))\b/i;
  const anki = load("anki", ANKI), { CLI } = require("../lib/load"), cli = load("cli-lab", CLI);
  const qs = [...plain(anki.run(`BUILT_IN.map(c => "Anki day " + c.day + ": " + c.q)`)), ...plain(cli.run(`ITEMS.map(i => "CLI lab day " + i.day + ": " + (i.q || i.task || ""))`)),
    ...require("../../scenario-bank.js").SCENARIO_BANK.map(q => "Scenario " + q.id + ": " + q.q)];
  assert.deepEqual(qs.filter(q => re.test(q)), []);
  assert.ok(re.test("Same plan: after LAN A at .0/25, give LAN B, LAN C and the link."), "the old Day 15 card would fail");
});

test("a Cost column in show spanning-tree does not make a question about cost", () => {
  const out = "\nInterface           Role Sts Cost      Prio.Nbr Type\nGi0/2               Desg BKN*4         128.2    P2p *ROOT_Inc", has = q => SW.tasks(q + out, { day: 21, sub: false }).some(t => t.kind === "stpcost");
  assert.equal(has("From show spanning-tree. What does ROOT_Inc mean on Gi0/2?"), false); assert.equal(has("What is the STP cost of Gi0/2?"), true);
  const D = load("anki", ["core.js", "subnetwork.js", "cards.js"]), stray = D.run(`BUILT_IN.filter(c => /^guards/.test(c.diag || "") && /Show the math/.test(SW.html(c.q + (c.out ? "\\n" + c.out : ""), { sub: !!c.sub, day: c.day }))).map(c => c.q)`);
  assert.equal(stray.length, 0, "a guard card gets no cost or election lesson: " + stray.join(" | "));
});

test("STP: tie breaker questions get the election rounds and the speed and cost table", () => {
  const h = SW.html("A non root switch has two equal cost paths to the root. Tie breakers for its root port?", { day: 20, sub: false });
  const txt = strip(h);
  assert.match(txt, /STP: choosing the root port/);
  // the rounds, in order
  const order = ["Total cost to the root", "The neighbor's bridge ID", "The neighbor's port ID", "Your own port ID"].map(s => txt.indexOf(s));
  assert.ok(order.every(i => i > 0) && order.every((v, i) => !i || v > order[i - 1]), "rounds 1 to 4 in order");
  assert.match(txt, /Equal cost means round 1 already tied/);
  // the cost table: name, speed, STP cost, OSPF cost
  for (const [n, sp, stp, ospf] of [["Ethernet", "10 Mb/s", 100, 10], ["Fast Ethernet", "100 Mb/s", 19, 1], ["Gigabit Ethernet", "1 Gb/s", 4, 1], ["10 Gigabit Ethernet", "10 Gb/s", 2, 1]])
    assert.match(h, new RegExp(`<tr><td>${n}</td><td class="nw">${sp.replace("/", "\\/")}</td><td><b>${stp}</b></td><td>${ospf}</td></tr>`), n);
  assert.match(txt, /Bits, not bytes/);
  // cost questions keep their own box, now with the same table; role questions get no rounds
  assert.match(SW.html("Default STP costs for 10, 100 and 1000 Mbps links?", { day: 20, sub: false }), /<table class="pwt costs">/);
  assert.equal(SW.tasks("Does the root bridge have a root port?", { day: 20, sub: false }).filter(t => t.kind === "stptie").length, 0);
  assert.equal(SW.tasks("Which RSTP role backs up the root port?", { day: 22, sub: false }).filter(t => t.kind === "stptie").length, 0);
  assert.equal(SW.tasks("R1 should be HSRP active. Which router wins the tie?", { day: 29, sub: false }).filter(t => t.kind === "stptie").length, 0);
});

test("EUI-64 math opens the first byte into its two hex digits and marks bit 7 in the second", () => {
  const rows = mac => { const t = SW.eui64Work(mac).steps.join("").match(/<table class="bits nib">[\s\S]*?<\/table>/)[0];
    return Object.fromEntries([...t.matchAll(/<tr><th>([^<]+)<\/th>([\s\S]*?)<\/tr>/g)].map(m => [m[1] + (m[1] === "hex digit" && /before/.test(t.slice(0, m.index)) ? " after" : ""), [...m[2].matchAll(/<td([^>]*)>([^<]*)<\/td>/g)].map(c => (/on/.test(c[1]) ? "*" : "") + c[2])])); };
  const a = rows("0050.56AB.CDEF");
  assert.deepEqual(a["hex digit"], ["0", "0"]);
  assert.deepEqual(a.bit, ["1", "2", "3", "4", "5", "6", "*7", "8"]);
  assert.deepEqual(a.worth, ["8", "4", "2", "1", "8", "4", "*2", "1"]);
  assert.deepEqual(a.before, ["0", "0", "0", "0", "0", "0", "*0", "0"]);
  assert.deepEqual(a.after, ["0", "0", "0", "0", "0", "0", "*1", "0"]);
  assert.deepEqual(a["hex digit after"], ["0", "*2"]);
  assert.match(SW.eui64Work("0050.56AB.CDEF").steps.join(""), /in a MAC[^.]*0 = the maker[^.]*1 = set locally\. IPv6[^.]*1 = globally unique/, "IPv6 reads the bit inverted (RFC 4291)");
  // bit 7 already 1: the flip clears it, 0E becomes 0C
  const b = rows("0E1A.3F22.9B01");
  assert.deepEqual(b.before, ["0", "0", "0", "0", "1", "1", "*1", "0"]);
  assert.deepEqual(b.after, ["0", "0", "0", "0", "1", "1", "*0", "0"]);
  assert.deepEqual(b["hex digit after"], ["0", "*C"]);
  assert.match(SW.eui64Work("0E1A.3F22.9B01").steps.join(""), /E → <b>C<\/b>, so 0E becomes <b>0C<\/b>/);
});
