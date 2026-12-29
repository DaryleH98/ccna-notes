/* Speed trainer: 90 second rounds of subnetting, VLSM, wildcard masks and ACL questions, and longer rounds of routing
   table questions, made up fresh every time. Each generator takes a random function, so tests can replay exact
   questions. Needs netmath.js, and routes.js for the routing table level. */
const ROUND_SECONDS = 90;
// small seeded random generator (mulberry32), so a round can be replayed in tests
function makeRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rint = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, a) => a[Math.floor(rng() * a.length)];
// a private looking address: 10.x.x.x, 172.16-31.x.x or 192.168.x.x
function randomIp(rng) { const k = rint(rng, 0, 2); return k === 0 ? `10.${rint(rng, 0, 255)}.${rint(rng, 0, 255)}.${rint(rng, 1, 254)}` : k === 1 ? `172.${rint(rng, 16, 31)}.${rint(rng, 0, 255)}.${rint(rng, 1, 254)}` : `192.168.${rint(rng, 0, 255)}.${rint(rng, 1, 254)}`; }

// the subnetting shortcut: the block size in the octet where the mask stops being 255
function blockNote(p) {
  if (p % 8 === 0) return "";
  const o = Math.floor(p / 8);   // 0-based octet that the prefix ends in
  return ` Block size ${2 ** (8 - p % 8)} in the ${["first", "second", "third", "fourth"][o]} octet.`;
}
// the five classic questions about one address and prefix
function subnetQuestion(rng, p) {
  const ip = randomIp(rng), s = subnet(ip, p);
  const kind = pick(rng, ["net", "bc", "first", "last", "hosts"]);
  const q = { net: `Network address of ${ip}/${p}?`, bc: `Broadcast address of ${ip}/${p}?`, first: `First usable host of ${ip}/${p}?`, last: `Last usable host of ${ip}/${p}?`, hosts: `How many usable hosts in a /${p}?` }[kind];
  const a = kind === "hosts" ? String(s.hosts) : s[kind];
  return { q, a, type: kind === "hosts" ? "num" : "ip", why: `${ip}/${p}: network ${s.net}, hosts ${s.first} to ${s.last}, broadcast ${s.bc}, ${s.hosts} usable (2^${32 - p} − 2).${blockNote(p)}` };
}
const TRAIN_LEVELS = [
  { id: "s1", name: "Subnetting 1: last octet", day: 13, desc: "/24 to /30. Network, broadcast, first and last host, host count.",
    gen: rng => subnetQuestion(rng, rint(rng, 24, 30)) },
  { id: "s2", name: "Subnetting 2: any octet", day: 14, desc: "/16 to /30, plus mask and prefix conversions.",
    gen: rng => {
      if (rng() < 0.3) { const p = rint(rng, 8, 30), m = n2ip(prefix2mask(p));
        return rng() < 0.5 ? { q: `Dotted mask for /${p}?`, a: m, type: "ip", why: `/${p} is ${p} ones: ${m}.` } : { q: `Prefix length for ${m}?`, a: String(p), type: "prefix", why: `${m} has ${p} ones, so /${p}.` }; }
      return subnetQuestion(rng, rint(rng, 16, 30));
    } },
  { id: "s3", name: "Subnetting 3: VLSM", day: 15, desc: "Smallest subnet for a host count, how many subnets fit, which subnet a host is in.",
    gen: rng => {
      const k = rint(rng, 0, 2);
      if (k === 0) { const n = rint(rng, 2, 1000); let p = 30; while (2 ** (32 - p) - 2 < n) p--; return { q: `Smallest subnet (prefix) for ${n} hosts?`, a: String(p), type: "prefix", why: `/${p} gives ${2 ** (32 - p) - 2} hosts; /${p + 1} gives only ${2 ** (32 - p - 1) - 2}.` }; }
      if (k === 1) { const big = rint(rng, 16, 26), small = rint(rng, big + 1, Math.min(30, big + 8)); return { q: `How many /${small} subnets fit in a /${big}?`, a: String(2 ** (small - big)), type: "num", why: `2^(${small} − ${big}) = ${2 ** (small - big)}.` }; }
      const p = rint(rng, 18, 29), ip = randomIp(rng), s = subnet(ip, p);
      return { q: `Which subnet is host ${ip}/${p} in? (network address)`, a: s.net, type: "ip", why: `${ip}/${p} is in ${s.net}/${p} (${s.first} to ${s.last}).` };
    } },
  { id: "wc", name: "Wildcard masks", day: 26, desc: "Mask to wildcard and address ranges, as OSPF network commands and ACLs use them.",
    gen: rng => {
      const k = rint(rng, 0, 2), p = rint(rng, 8, 32), m = n2ip(prefix2mask(p)), w = wildcardOf(m);
      if (k === 0) return { q: `Wildcard for subnet mask ${m}?`, a: w, type: "ip", why: `255.255.255.255 − ${m} = ${w}.` };
      if (k === 1) return { q: `Wildcard for a /${p}?`, a: w, type: "ip", why: `/${p} is ${m}, so the wildcard is ${w}.` };
      const pp = rint(rng, 16, 30), s = subnet(randomIp(rng), pp), ww = wildcardOf(s.mask);
      return { q: `Wildcard that matches ${s.net} to ${s.bc}?`, a: ww, type: "ip", why: `That range is ${s.net}/${pp}: wildcard ${ww}.` };
    } },
  { id: "acl", name: "Standard ACLs", day: 34, desc: "Does the ACL permit or deny this source? Top down, first match, implicit deny.",
    gen: rng => {
      const x = rint(rng, 0, 254), net = `192.168.${x}.0`, lines = [];
      const host = `192.168.${x}.${rint(rng, 1, 254)}`, blk = pick(rng, [16, 32, 64]), start = Math.floor(rint(rng, 0, 255) / blk) * blk;
      const wild = `0.0.0.${blk - 1}`;
      lines.push(["deny", host, null]);
      lines.push([pick(rng, ["permit", "deny"]), `192.168.${x}.${start}`, wild]);
      if (rng() < 0.6) lines.push(["permit", "192.168.0.0", "0.0.255.255"]);
      const src = rng() < 0.3 ? host : rng() < 0.6 ? `192.168.${x}.${start + rint(rng, 0, blk - 1)}` : rng() < 0.8 ? `192.168.${(x + rint(rng, 1, 200)) % 255}.${rint(rng, 1, 254)}` : `10.${rint(rng, 0, 255)}.${rint(rng, 0, 255)}.${rint(rng, 1, 254)}`;
      const hit = lines.findIndex(([, a, w]) => w ? wildMatch(src, a, w) : src === a);
      const acl = lines.map(([act, a, w], i) => `${(i + 1) * 10} ${act} ${a}${w ? " " + w : ""}`).join("\n");
      return { q: `access-list 1:\n${acl}\nA packet from ${src} arrives. Permit or deny?`, a: hit < 0 ? "deny" : lines[hit][0], type: "choice", opts: ["permit", "deny"],
        why: hit < 0 ? `No line matches ${src}, so the implicit deny any at the end drops it.` : `Line ${(hit + 1) * 10} is the first match, so ${lines[hit][0]}. Later lines are never checked.`, net };
    } },
  // a routing table takes as long to read as an exam question (about 72 seconds), so its round is longer
  { id: "rt", name: "Routing tables", day: 24, seconds: 300, desc: "Read show ip route and show ipv6 route: where a packet goes (longest prefix match), which route is installed (AD, then metric), and what happens when a link fails (floating static routes). Topics 3.1 and 3.2.",
    gen: rng => { const r = RT.question(rng); return { x: r.x, q: r.q, a: r.a, type: "choice", opts: r.opts, why: r.why, wide: true, kind: r.kind }; } }
];
const secondsOf = level => (TRAIN_LEVELS.find(l => l.id === level) || {}).seconds || ROUND_SECONDS;
// how an answer is compared: addresses exactly, prefixes with or without the slash, numbers as numbers
function checkAnswer(q, input) {
  const v = String(input).trim().toLowerCase();
  if (!v) return false;
  if (q.type === "prefix") return v.replace(/^\//, "") === q.a;
  if (q.type === "num") return /^\d+$/.test(v.replace(/,/g, "")) && +v.replace(/,/g, "") === +q.a;
  if (q.type === "choice") return v === String(q.a).toLowerCase();
  return v === q.a;
}
if (typeof module !== "undefined") module.exports = { blockNote, makeRng, TRAIN_LEVELS, checkAnswer, ROUND_SECONDS, randomIp, secondsOf };
