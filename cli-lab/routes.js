/* Routing table questions (v2.0 topic 3.1, "Interpret a routing table to identify the next hop for a packet: routing
   protocol, prefix/mask, administrative distance, metric and default route", plus 3.2's floating static routes).
   Each question builds a fresh R1 and its show ip route (or show ipv6 route), then asks one of four things:
     lookup:  where does a packet go (longest prefix match, equal cost paths, the default route, or dropped)
     install: which of several routes to one prefix goes in the table (lowest AD, then lowest metric)
     read:    what a field or code in a line means
     fail:    a link goes down: where does the packet go now (routes through it vanish, a floating static takes over)
   Every answer is worked out from the routes, never written by hand. A seeded random function makes a question
   repeatable, so the exam bank (tools/build-bank.js) and the tests can rebuild the same one. */
const RT = (() => {
  const ip2n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0);
  const n2ip = n => [24, 16, 8, 0].map(b => Math.floor(n / 2 ** b) % 256).join(".");
  const size = p => 2 ** (32 - p);
  const netN = (a, p) => Math.floor(ip2n(a) / size(p)) * size(p);
  const inNet = (a, net, p) => netN(a, p) === ip2n(net);
  const mask = p => n2ip(2 ** 32 - size(p));
  const R = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  const one = (rng, a) => a[Math.floor(rng() * a.length)];
  const mix = (rng, a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const LONG = n => n.replace(/^G/, "GigabitEthernet");
  const pad = (s, n) => s + " ".repeat(Math.max(1, n - s.length));
  const NAME = { C: "connected", L: "local", S: "static", D: "EIGRP", O: "OSPF", R: "RIP" };
  const AGE = rng => `00:${String(R(rng, 0, 59)).padStart(2, "0")}:${String(R(rng, 0, 59)).padStart(2, "0")}`;
  // the legend IOS 15 prints above every routing table
  const LEGEND = ["Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP",
    "       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area",
    "       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2",
    "       E1 - OSPF external type 1, E2 - OSPF external type 2",
    "       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2",
    "       ia - IS-IS inter area, * - candidate default, U - per-user static route",
    "       o - ODR, P - periodic downloaded static route, H - NHRP, l - LISP",
    "       + - replicated route, % - next hop override"];

  /* R1's network: R2 on G0/0, R3 on G0/1 (point to point /30s), its LAN on G0/2 and the ISP on G0/3. A candidate is one
     way R1 knows a prefix: { code, net, p, ad, metric, via, out }; the table installs the best candidates. */
  function network(rng) {
    const x = R(rng, 0, 9), y = R(rng, 1, 99), k = R(rng, 1, 40) * 4, ispNet = `203.0.113.${k}`;
    const nb = { R2: { via: `10.${x}.12.2`, out: "G0/0" }, R3: { via: `10.${x}.13.2`, out: "G0/1" }, ISP: { via: `203.0.113.${k + 1}`, out: "G0/3" } };
    const ifs = { "G0/0": [`10.${x}.12.1`, 30], "G0/1": [`10.${x}.13.1`, 30], "G0/2": [`192.168.${y}.1`, 24], "G0/3": [`203.0.113.${k + 2}`, 30] };
    const c = [];
    for (const [out, [a, p]] of Object.entries(ifs)) {
      c.push({ code: "C", net: n2ip(netN(a, p)), p, ad: 0, metric: 0, out });
      c.push({ code: "L", net: a, p: 32, ad: 0, metric: 0, out });
    }
    const learned = (code, net, p, n, metric, extra) => c.push(Object.assign({ code, net, p, ad: { S: 1, D: 90, O: 110, R: 120 }[code], metric, via: nb[n].via, out: nb[n].out, age: code === "S" ? "" : AGE(rng) }, extra || {}));
    const [n1, n2] = mix(rng, ["R2", "R3"]);
    // nested routes: a /16 one way, a /24 inside it the other way, and a static /28 inside that the first way again
    const b = R(rng, 16, 31), c3 = R(rng, 1, 254), off = 16 * R(rng, 1, 15);
    learned("O", `172.${b}.0.0`, 16, n1, R(rng, 2, 40));
    learned(rng() < 0.5 ? "O" : "D", `172.${b}.${c3}.0`, 24, n2, 0);
    c[c.length - 1].metric = c[c.length - 1].code === "O" ? R(rng, 2, 40) : 28160 + 256 * R(rng, 1, 40);
    learned("S", `172.${b}.${c3}.${off}`, 28, n1, 0);
    // EIGRP routes in 10.0.0.0/8, one of them with a static host route inside it
    const e = R(rng, 20, 99), h = R(rng, 1, 254);
    learned("D", `10.${e}.0.0`, 16, n2, 28160 + 256 * R(rng, 1, 60));
    learned("S", `10.${e}.${h}.${R(rng, 1, 254)}`, 32, n1, 0);
    learned("D", `10.${e + 100}.${R(rng, 0, 255)}.0`, 24, n1, 28160 + 256 * R(rng, 1, 60));
    // a network OSPF reaches two ways at the same cost: both paths are installed
    if (rng() < 0.6) { const z = (y + R(rng, 1, 100)) % 254 + 1, m = R(rng, 2, 30); learned("O", `192.168.${z}.0`, 24, "R2", m); learned("O", `192.168.${z}.0`, 24, "R3", m); }
    // the default route: a static to the ISP, one OSPF learned from R2 (O*E2), or none
    const d = rng();
    if (d < 0.45) learned("S", "0.0.0.0", 0, "ISP", 0, { star: true });
    else if (d < 0.75) learned("O", "0.0.0.0", 0, "R2", 1, { star: true, ext: "E2" });
    return { nb, ifs, cands: c };
  }
  // the routing table: for each prefix the candidates with the lowest AD, then the lowest metric (equal ones load balance)
  function install(cands, down) {
    const up = cands.filter(r => !down || r.out !== down), by = {};
    for (const r of up) (by[r.net + "/" + r.p] = by[r.net + "/" + r.p] || []).push(r);
    return Object.values(by).map(rs => {
      const ad = Math.min(...rs.map(r => r.ad)), m = Math.min(...rs.filter(r => r.ad === ad).map(r => r.metric));
      const win = rs.filter(r => r.ad === ad && r.metric === m);
      return Object.assign({}, win[0], { paths: win.map(r => ({ via: r.via, out: r.out, age: r.age })) });
    });
  }
  const classful = net => { const a = +net.split(".")[0]; return a < 128 ? 8 : a < 192 ? 16 : 24; };
  function entry(r, w, noMask) {
    const dest = r.net + (noMask ? "" : "/" + r.p), code = r.code + (r.star ? "*" : r.ext ? " " : "") + (r.ext || "");
    if (r.code === "C" || r.code === "L") return [`${pad(code, w)}${dest} is directly connected, ${LONG(r.out)}`];
    const tail = q => `[${r.ad}/${r.metric}] via ${q.via}${r.code === "S" ? "" : `, ${q.age}, ${LONG(q.out)}`}`;
    return r.paths.map((q, i) => (i ? " ".repeat(pad(code, w).length + dest.length + 1) : `${pad(code, w)}${dest} `) + tail(q));
  }
  // show ip route as IOS 15 prints it: the default first, then each classful network, with a header when it is subnetted
  // (one mask: "is subnetted, N subnets" and the entries leave the mask off; several: "is variably subnetted")
  function table(rs) {
    const def = rs.find(r => r.p === 0), out = [...LEGEND, "", def ? `Gateway of last resort is ${def.paths[0].via} to network 0.0.0.0` : "Gateway of last resort is not set", ""];
    if (def) out.push(...entry(def, 6));
    const major = {};
    for (const r of rs.filter(r => r.p > 0)) { const cp = classful(r.net), k = n2ip(netN(r.net, cp)) + "/" + cp; (major[k] = major[k] || []).push(r); }
    for (const [k, list] of Object.entries(major).sort((a, b) => ip2n(a[0].split("/")[0]) - ip2n(b[0].split("/")[0]))) {
      list.sort((a, b) => ip2n(a.net) - ip2n(b.net) || a.p - b.p);
      const cp = +k.split("/")[1], masks = new Set(list.map(r => r.p));
      if (list.length === 1 && list[0].p === cp) { out.push(...entry(list[0], 6)); continue; }
      out.push(masks.size > 1 ? `      ${k} is variably subnetted, ${list.length} subnets, ${masks.size} masks` : `      ${k.split("/")[0]}/${list[0].p} is subnetted, ${list.length} subnets`);
      for (const r of list) out.push(...entry(r, 9, masks.size === 1));
    }
    return out.join("\n");
  }
  // the routes that match an address, and the one used: the longest prefix
  function lookup(rs, dst) {
    const m = rs.filter(r => r.code !== "L" && inNet(dst, r.net, r.p)).sort((a, b) => b.p - a.p);
    return { matches: m, best: m[0] || null };
  }
  const where = r => !r ? "Dropped: no route matches" : r.code === "C" ? `Directly connected, out ${r.out}` : r.paths.length > 1 ? `Load balanced: ${r.paths.map(q => q.via).join(" and ")}` : `Next hop ${r.paths[0].via}, out ${r.paths[0].out}`;
  const show = r => `${r.net}/${r.p} (${r.p === 0 ? "the default route" : r.code === "C" ? "connected" : NAME[r.code]})`;
  const list = a => a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
  // the choices: the answer, then where the other matching routes go, then any other way out, four in all
  function choices(rng, ans, rs, matches) {
    const all = [ans, ...matches.map(where), ...mix(rng, rs.filter(r => r.code !== "L").map(where)), "Dropped: no route matches"];
    return mix(rng, [...new Set(all)].slice(0, 4));
  }
  // an address in a route but in none of the longer routes inside it (and not the subnet's own network or broadcast)
  function addrIn(rng, r, rs) {
    for (let t = 0; t < 200; t++) {
      const a = r.p === 32 ? r.net : n2ip(ip2n(r.net) + R(rng, 1, Math.max(1, size(r.p) - 2)));
      if (r.p === 32 || !rs.some(o => o !== r && o.p > r.p && inNet(a, o.net, o.p))) return a;
    }
    return null;
  }
  const outside = rng => one(rng, [`198.51.100.${R(rng, 1, 254)}`, `8.8.${R(rng, 0, 8)}.${R(rng, 1, 254)}`, `100.${R(rng, 64, 127)}.${R(rng, 0, 255)}.${R(rng, 1, 254)}`]);
  function why(dst, l) {
    if (!l.best) return `Nothing in the table matches ${dst}, and there is no default route ("Gateway of last resort is not set"), so R1 drops the packet.`;
    const m = l.matches.map(r => r.net + "/" + r.p), b = l.best;
    let s = l.matches.length === 1 ? `Only ${show(b)} matches ${dst}` : `${l.matches.length} routes match ${dst}: ${list(m)}. The longest prefix, /${b.p}, wins, whatever its AD or metric: ${show(b)}`;
    if (b.p === 0 && l.matches.length === 1) s += `, so the packet takes the default route`;
    if (b.code === "C") s += `. It is directly connected, so R1 delivers it on ${b.out} itself`;
    else if (b.paths.length > 1) s += `. It has ${b.paths.length} equal cost paths, so R1 load balances across both`;
    else if (b.code === "S" && b.p) s += `. A static route shows only its next hop; ${b.paths[0].via} is in R1's connected network on ${b.paths[0].out}`;
    return s + ".";
  }

  /* 1. where does a packet go */
  function lookupQ(rng) {
    const net = network(rng), rs = install(net.cands);
    const targets = rs.filter(r => r.code !== "L"), r = rng() < 0.18 ? null : one(rng, targets);
    let dst = r && r.p > 0 ? addrIn(rng, r, rs) : outside(rng);   // the default route: an address no other route covers
    if (!dst) dst = outside(rng);
    const l = lookup(rs, dst), ans = where(l.best);
    return { kind: "lookup", obj: "3.1", x: "R1#show ip route\n" + table(rs), q: `A packet for ${dst} arrives at R1. Where does R1 send it?`, a: ans, opts: choices(rng, ans, rs, l.matches), why: why(dst, l) };
  }
  /* 2. which route is installed */
  function installQ(rng) {
    const x = R(rng, 0, 9), hops = [`10.${x}.12.2`, `10.${x}.13.2`, `10.${x}.14.2`], e = R(rng, 20, 99), pre = `10.${e}.0.0`, v = rng();
    const src = { S: s => `a static route, ip route ${pre} 255.255.0.0 ${s.via}${s.ad !== 1 ? " " + s.ad : ""}`, D: s => `EIGRP via ${s.via}, metric ${s.metric}`, O: s => `OSPF via ${s.via}, cost ${s.metric}`, R: s => `RIP via ${s.via}, ${s.metric} hops` };
    if (v < 0.25) {   // a longer prefix beats a lower AD: AD only compares routes to the same prefix
      const sub = `10.${e}.${R(rng, 1, 254)}.0`, fl = one(rng, [130, 200, 250]), into = rng() < 0.7, dst = into ? n2ip(ip2n(sub) + R(rng, 1, 254)) : `10.${e}.0.${R(rng, 1, 254)}`;
      const ans = into ? hops[1] : hops[0];
      return { kind: "install", obj: "3.1", x: `R1#show running-config | include ip route\nip route ${sub} 255.255.255.0 ${hops[1]} ${fl}\n\nR1 also learns ${pre}/16 by OSPF via ${hops[0]}.`,
        q: `Which next hop does R1 use for a packet to ${dst}?`, a: ans, opts: mix(rng, [hops[0], hops[1], "Neither: the packet is dropped", "Both, load balanced"]),
        why: into ? `Both routes are installed: AD only decides between routes to the same prefix, and ${sub}/24 and ${pre}/16 are different prefixes. ${dst} matches both, and the longer prefix (/24) wins even though its AD is ${fl}, so ${hops[1]}.`
          : `${dst} is in ${pre}/16 but not in ${sub}/24, so only the OSPF route matches: ${hops[0]}. (The static route with AD ${fl} is installed too, because no other route has its /24 prefix.)` };
    }
    if (v < 0.5) {   // one protocol, several paths: the lowest metric, or all of the equal ones
      const p = one(rng, ["O", "D"]), m0 = p === "O" ? R(rng, 2, 40) : 28160 + 256 * R(rng, 1, 40), eq = rng() < 0.35, m1 = eq ? m0 : m0 + (p === "O" ? R(rng, 1, 20) : 256 * R(rng, 1, 20));
      const paths = mix(rng, [{ via: hops[0], metric: m0 }, { via: hops[1], metric: m1 }]), ans = eq ? "Both, load balanced" : hops[0];
      return { kind: "install", obj: "3.1", x: `${NAME[p]} on R1 finds two paths to ${pre}/16:\n${paths.map(s => "  " + src[p]({ ...s, ad: 0 })).join("\n")}`,
        q: `Which next hop does R1 install for ${pre}/16?`, a: ans, opts: mix(rng, [hops[0], hops[1], "Both, load balanced", "Neither until one path fails"]),
        why: eq ? `Both paths come from ${NAME[p]} (same AD) with the same ${p === "O" ? "cost" : "metric"}, ${m0}, so R1 installs both and load balances. ${p === "O" ? "OSPF" : "EIGRP"} keeps up to 4 equal cost paths by default.`
          : `Both paths come from ${NAME[p]}, so their AD is the same; the lower ${p === "O" ? "cost" : "metric"} wins: ${m0} via ${hops[0]} beats ${m1}.` };
    }
    // several sources for one prefix: the lowest AD wins; a static route with a higher AD set is a floating backup
    const kinds = mix(rng, ["S", "D", "O", "R"]).slice(0, 3);
    const s = kinds.map((k, i) => ({ k, via: hops[i], ad: k === "S" ? one(rng, [1, 1, 95, 115, 130, 200]) : { D: 90, O: 110, R: 120 }[k], metric: { S: 0, D: 28160 + 256 * R(rng, 1, 40), O: R(rng, 2, 40), R: R(rng, 1, 6) }[k] }));
    const win = s.reduce((a, b) => b.ad < a.ad ? b : a), st = s.find(t => t.k === "S");
    return { kind: "install", obj: "3.1", x: `R1 learns ${pre}/16 from three sources:\n${s.map(t => "  " + src[t.k](t)).join("\n")}`,
      q: `Which next hop does R1 put in its routing table for ${pre}/16?`, a: win.via, opts: mix(rng, [...hops, "All three, load balanced"]),
      why: `For one prefix, the lowest administrative distance wins: ${list(s.map(t => `${t.k === "S" ? "static" : NAME[t.k]} ${t.ad}`))}. ${win.k === "S" ? "The static route" : NAME[win.k]} (${win.ad}) wins, so ${win.via}.${st && st.ad !== 1 ? ` The static route's AD of ${st.ad} is set in the command (the number after the next hop); ${st.ad > win.ad || win !== st ? "set higher than a protocol's, it makes the static a floating backup that is installed only if the better route disappears" : "it is still lower than the others, so the static wins"}.` : ""} Metrics are compared only between routes from the same source.` };
  }
  /* 3. what a field or code means */
  function readQ(rng) {
    const net = network(rng), rs = install(net.cands), learned = rs.filter(r => r.code !== "C" && r.code !== "L" && r.ad !== r.metric);
    const r = one(rng, learned), line = entry(r, 9)[0];
    const k = rng();
    if (k < 0.4) {
      const f = r.code === "S" ? "ad" : one(rng, ["ad", "metric"]), val = r[f];
      const ans = f === "ad" ? "The administrative distance" : `The metric (${r.code === "O" ? "OSPF cost" : r.code === "D" ? "EIGRP metric" : "hop count"})`;
      return { kind: "read", obj: "3.1", x: line, q: `In this line from R1's routing table, what is ${val}?`, a: ans, opts: mix(rng, [ans, f === "ad" ? `The metric (${r.code === "O" ? "OSPF cost" : r.code === "D" ? "EIGRP metric" : "hop count"})` : "The administrative distance", "The number of hops to the next router", "How many seconds ago the route was learned"]),
        why: `In [${r.ad}/${r.metric}], the first number is the administrative distance (${r.ad}: ${NAME[r.code]}) and the second is the metric. AD picks between sources of the same prefix; the metric picks between paths from one source.` };
    }
    const MEAN = { S: "A static route someone configured", D: "Learned by EIGRP", O: "Learned by OSPF", "O*E2": "An OSPF external type 2 route, and a candidate default", "S*": "A static route that is a candidate default", L: "R1's own address on that interface (a /32)", C: "A network on one of R1's own interfaces" };
    const pool = rs.filter(t => t.code !== "R"), t = one(rng, pool), code = t.code + (t.star ? "*" : "") + (t.ext || ""), ans = MEAN[code];
    return { kind: "read", obj: "3.1", x: entry(t, 9)[0], q: `What does the code ${code} at the start of this line mean?`, a: ans, opts: mix(rng, [ans, ...mix(rng, Object.values(MEAN).filter(m => m !== ans)).slice(0, 3)]),
      why: { S: "S is static: a route configured with ip route. Its AD is 1 unless the command sets another.", D: "D is EIGRP (from DUAL, its algorithm). EIGRP's AD is 90.", O: "O is OSPF, AD 110.", "O*E2": "O is OSPF, * marks a candidate default route, and E2 is an external type 2 route, the kind default-information originate advertises.", "S*": "S is static and * marks a candidate default: ip route 0.0.0.0 0.0.0.0.", L: "L is a local route: the router's own address on an interface, always a /32. IOS 15 adds one for every address it has.", C: "C is a connected network: the subnet of an interface that is up, with an address." }[code] };
  }
  /* 4. a link fails: the routes through it leave the table, and a floating static (seen only in the config) can take over */
  function failQ(rng) {
    for (let t = 0; t < 50; t++) {
      const net = network(rng), cands = net.cands.slice(), sr = [];
      const def = cands.find(r => r.p === 0);
      if (def && rng() < 0.75) { const other = def.out === "G0/3" ? net.nb.R2 : net.nb.ISP, ad = one(rng, [130, 200, 250]); cands.push({ code: "S", net: "0.0.0.0", p: 0, ad, metric: 0, via: other.via, out: other.out, star: true, age: "" }); }
      const before = install(cands), down = one(rng, ["G0/0", "G0/1", "G0/3"]);
      // ask about a destination whose route goes out the interface that fails
      const hit = before.filter(r => r.code !== "L" && r.code !== "C" && r.paths.some(q => q.out === down));
      if (!hit.length) continue;
      const r = one(rng, hit), dst = r.p === 0 ? outside(rng) : addrIn(rng, r, before);
      if (!dst || lookup(before, dst).best !== r) continue;
      const after = install(cands, down), l = lookup(after, dst), ans = where(l.best);
      for (const c of cands.filter(c => c.code === "S")) sr.push(`ip route ${c.net} ${mask(c.p)} ${c.via}${c.ad !== 1 ? " " + c.ad : ""}`);
      const gone = before.filter(b => b.paths && b.paths.some(q => q.out === down) && b.code !== "C" && b.code !== "L");
      let w = `With ${down} down, its connected network and every route through it leave the table${gone.length ? ` (${list(gone.map(b => b.net + "/" + b.p))}${r.paths.length > 1 ? "; a route with another equal path keeps that one" : ""})` : ""}. `;
      const fl = cands.find(c => c.code === "S" && c.ad > 1 && c.p === 0);
      if (fl && l.best && l.best.ad === fl.ad && l.best.p === 0) w += `The floating static default (AD ${fl.ad}) was hidden behind the better default; now it is the only one, so it is installed. `;
      w += why(dst, l);
      return { kind: "fail", obj: "3.2", x: "R1#show ip route\n" + table(before) + "\n\nR1#show running-config | include ip route\n" + sr.join("\n"), q: `${LONG(down)} on R1 goes down. Where does R1 now send a packet for ${dst}?`,
        a: ans, opts: choices(rng, ans, after.concat(before), l.matches), why: w };
    }
    return lookupQ(rng);
  }

  /* IPv6: show ipv6 route as IOS 15 prints it. No gateway of last resort line (a default route is just ::/0); two lines a
     route, the prefix with [AD/metric], then each path on its own "via" line; OSPFv3 and EIGRP next hops are the
     neighbor's link local address with the interface, a static route's global next hop stands alone (its way out is the
     connected prefix that holds it); local routes are /128s, and FF00::/8 (multicast) is a local route to Null0. */
  const B = BigInt, ALL = (1n << 128n) - 1n;
  const v6n = a => { const [h, t] = a.toLowerCase().split("::"), hs = h ? h.split(":") : [], ts = t != null ? (t ? t.split(":") : []) : null;
    const g = ts == null ? hs : [...hs, ...Array(8 - hs.length - ts.length).fill("0"), ...ts]; return g.reduce((x, y) => (x << 16n) | B(parseInt(y || "0", 16)), 0n); };
  const v6s = n => { const g = [...Array(8)].map((_, i) => Number((n >> B(112 - 16 * i)) & 0xffffn));
    let best = [-1, 0], cur = [-1, 0];
    g.forEach((x, k) => { if (x === 0) { if (cur[0] < 0) cur = [k, 0]; cur[1]++; if (cur[1] > best[1]) best = cur.slice(); } else cur = [-1, 0]; });
    const hex = g.map(x => x.toString(16).toUpperCase());
    return best[1] < 2 ? hex.join(":") : hex.slice(0, best[0]).join(":") + "::" + hex.slice(best[0] + best[1]).join(":"); };
  const m6 = p => p === 0 ? 0n : (ALL >> B(128 - p)) << B(128 - p);
  const in6 = (a, net, p) => (v6n(a) & m6(p)) === v6n(net);
  const NAME6 = { C: "connected", L: "local", S: "static", O: "OSPFv3", OI: "OSPFv3 inter area", OE2: "OSPFv3 external", D: "EIGRP for IPv6" };
  const LEGEND6 = ["Codes: C - Connected, L - Local, S - Static, U - Per-user Static route",
    "       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1",
    "       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP",
    "       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination",
    "       NDr - Redirect, O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1",
    "       OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1, ON2 - OSPF NSSA ext 2",
    "       a - Application"];
  // R1: R2 (FE80::2) on G0/0, R3 (FE80::3) on G0/1, its LAN on G0/2, the ISP on G0/3
  function network6(rng) {
    const s = R(rng, 1, 0xff).toString(16).toUpperCase(), pre = `2001:DB8:${s}`, k = R(rng, 1, 0xfe).toString(16).toUpperCase();
    const nb = { R2: { via: "FE80::2", g: `${pre}:12::2`, out: "G0/0" }, R3: { via: "FE80::3", g: `${pre}:13::2`, out: "G0/1" }, ISP: { via: `2001:DB8:F:${k}::1`, out: "G0/3" } };
    const ifs = { "G0/0": `${pre}:12::1`, "G0/1": `${pre}:13::1`, "G0/2": `${pre}:1::1`, "G0/3": `2001:DB8:F:${k}::2` }, c = [];
    for (const [out, a] of Object.entries(ifs)) { c.push({ code: "C", net: v6s(v6n(a) & m6(64)), p: 64, ad: 0, metric: 0, out }); c.push({ code: "L", net: v6s(v6n(a)), p: 128, ad: 0, metric: 0, out }); }
    c.push({ code: "L", net: "FF00::", p: 8, ad: 0, metric: 0, out: "Null0" });
    // a route learned by a protocol goes via the neighbor's link local address; a static one via its global address
    const add = (code, net, p, n, metric, extra) => c.push(Object.assign({ code, net: v6s(v6n(net)), p, ad: { S: 1, O: 110, OI: 110, OE2: 110, D: 90 }[code], metric, via: code === "S" && n !== "ISP" ? nb[n].g : nb[n].via, out: nb[n].out }, extra || {}));
    const [n1, n2] = mix(rng, ["R2", "R3"]), b = R(rng, 0x10, 0xfff).toString(16).toUpperCase(), c4 = R(rng, 1, 0xfe).toString(16).toUpperCase(), sub = R(rng, 1, 0xff).toString(16).toUpperCase();
    // nested: a /48 one way, a /56 inside it the other way, and a static /64 inside that the first way again
    add("O", `2001:DB8:${b}::`, 48, n1, R(rng, 2, 40));
    add("OI", `2001:DB8:${b}:${c4}00::`, 56, n2, R(rng, 2, 40));
    add("S", `2001:DB8:${b}:${c4}${sub.padStart(2, "0")}::`, 64, n1, 0);
    // EIGRP for IPv6 and a static host route
    const e = R(rng, 0x1000, 0xefff).toString(16).toUpperCase();
    add("D", `2001:DB8:${e}::`, 48, n2, 28160 + 256 * R(rng, 1, 40));
    add("S", `2001:DB8:${e}:${R(rng, 1, 0xff).toString(16).toUpperCase()}::${R(rng, 1, 0xfff).toString(16).toUpperCase()}`, 128, n1, 0);
    // an OSPFv3 prefix reached two ways at the same cost
    if (rng() < 0.6) { const z = `${pre}:${R(rng, 0x20, 0xff).toString(16).toUpperCase()}::`, m = R(rng, 2, 30); add("O", z, 64, "R2", m); add("O", z, 64, "R3", m); }
    const d = rng();
    if (d < 0.45) add("S", "::", 0, "ISP", 0);
    else if (d < 0.75) add("OE2", "::", 0, "R2", 1, { tag: 1 });
    return { nb, ifs, cands: c };
  }
  function entry6(r) {
    const head = `${pad(r.code, 4)}${r.net}/${r.p} [${r.ad}/${r.metric}]${r.tag ? ", tag " + r.tag : ""}`;
    if (r.code === "C") return [head, `     via ${LONG(r.out)}, directly connected`];
    if (r.code === "L") return [head, `     via ${r.out === "Null0" ? "Null0" : LONG(r.out)}, receive`];
    return [head, ...r.paths.map(q => `     via ${q.via}${/^FE80/.test(q.via) ? ", " + LONG(q.out) : ""}`)];
  }
  function table6(rs) {
    const sorted = rs.slice().sort((a, b) => (a.p === 0 ? -1 : b.p === 0 ? 1 : a.code === "L" && a.net === "FF00::" ? 1 : b.code === "L" && b.net === "FF00::" ? -1 : v6n(a.net) < v6n(b.net) ? -1 : v6n(a.net) > v6n(b.net) ? 1 : a.p - b.p));
    return [`IPv6 Routing Table - default - ${rs.length} entries`, ...LEGEND6, ...sorted.flatMap(entry6)].join("\n");
  }
  function lookup6(rs, dst) {
    const m = rs.filter(r => r.code !== "L" && in6(dst, r.net, r.p)).sort((a, b) => b.p - a.p);
    return { matches: m, best: m[0] || null };
  }
  const where6 = r => !r ? "Dropped: no route matches" : r.code === "C" ? `Directly connected, out ${r.out}` : r.paths.length > 1 ? `Load balanced: ${r.paths.map(q => q.via + " on " + q.out).join(" and ")}` : `Next hop ${r.paths[0].via}, out ${r.paths[0].out}`;
  const show6 = r => `${r.net}/${r.p} (${r.p === 0 ? "the default route" : NAME6[r.code]})`;
  const outside6 = rng => `3FFF:${R(rng, 1, 0xfff).toString(16).toUpperCase()}::${R(rng, 1, 0xffff).toString(16).toUpperCase()}`;   // the documentation range, outside 2001:DB8::/32
  function addr6(rng, r, rs) {
    for (let t = 0; t < 200; t++) {
      const host = B(R(rng, 1, 0xffff)) | (B(R(rng, 0, 0xffff)) << 16n) | (B(R(rng, 0, 0xffff)) << 48n) | (B(R(rng, 0, 0xff)) << 64n);
      const a = r.p === 128 ? r.net : v6s(v6n(r.net) | (host & ~m6(r.p) & ALL));
      if (r.p === 128 || !rs.some(o => o !== r && o.p > r.p && o.code !== "L" && in6(a, o.net, o.p))) return a;
    }
    return null;
  }
  function why6(dst, l) {
    if (!l.best) return `Nothing in the table matches ${dst}, and there is no ::/0 default route, so R1 drops the packet. (IPv6 has no "Gateway of last resort" line; look for ::/0.)`;
    const b = l.best, m = l.matches.map(r => r.net + "/" + r.p);
    let s = l.matches.length === 1 ? `Only ${show6(b)} matches ${dst}` : `${l.matches.length} routes match ${dst}: ${list(m)}. The longest prefix, /${b.p}, wins: ${show6(b)}`;
    if (b.p === 0 && l.matches.length === 1) s += `, so the packet takes the default route`;
    if (b.code === "C") s += `. It is directly connected, so R1 delivers it on ${b.out} itself`;
    else if (b.paths.length > 1) s += `. It has ${b.paths.length} equal cost paths, so R1 load balances across both`;
    else if (/^FE80/.test(b.paths[0].via)) s += `. The next hop is the neighbor's link local address, which is how OSPFv3 and EIGRP for IPv6 list it, with the interface beside it`;
    else if (b.code === "S") s += `. A static route with a global next hop shows only that address; ${b.paths[0].via} is in R1's connected prefix on ${b.paths[0].out}`;
    return s + ".";
  }
  function choices6(rng, ans, rs, matches) {
    return mix(rng, [...new Set([ans, ...matches.map(where6), ...mix(rng, rs.filter(r => r.code !== "L").map(where6)), "Dropped: no route matches"])].slice(0, 4));
  }
  function lookup6Q(rng) {
    const rs = install(network6(rng).cands), r = rng() < 0.18 ? null : one(rng, rs.filter(r => r.code !== "L"));
    const dst = (r && r.p > 0 && addr6(rng, r, rs)) || outside6(rng), l = lookup6(rs, dst), ans = where6(l.best);
    return { kind: "lookup6", obj: "3.1", x: "R1#show ipv6 route\n" + table6(rs), q: `An IPv6 packet for ${dst} arrives at R1. Where does R1 send it?`, a: ans, opts: choices6(rng, ans, rs, l.matches), why: why6(dst, l) };
  }
  function fail6Q(rng) {
    for (let t = 0; t < 50; t++) {
      const net = network6(rng), cands = net.cands.slice(), def = cands.find(r => r.p === 0);
      if (def && rng() < 0.75) { const o = def.out === "G0/3" ? net.nb.R2 : net.nb.ISP; cands.push({ code: "S", net: "::", p: 0, ad: one(rng, [130, 200, 250]), metric: 0, via: o.g || o.via, out: o.out }); }
      const before = install(cands), down = one(rng, ["G0/0", "G0/1", "G0/3"]);
      const hit = before.filter(r => r.code !== "L" && r.code !== "C" && r.paths.some(q => q.out === down));
      if (!hit.length) continue;
      const r = one(rng, hit), dst = r.p === 0 ? outside6(rng) : addr6(rng, r, before);
      if (!dst || lookup6(before, dst).best !== r) continue;
      const after = install(cands, down), l = lookup6(after, dst), ans = where6(l.best);
      const sr = cands.filter(c => c.code === "S").map(c => `ipv6 route ${c.net.toLowerCase()}/${c.p} ${c.via.toLowerCase()}${c.ad !== 1 ? " " + c.ad : ""}`);
      const fl = cands.find(c => c.code === "S" && c.ad > 1);
      let w = `With ${down} down, its connected prefix and every route through it leave the table, whether its next hop is a link local address on ${down} or a global address in that prefix. `;
      if (fl && l.best && l.best.p === 0 && l.best.ad === fl.ad) w += `The floating static default (AD ${fl.ad}) was hidden behind the better default; now it is the only ::/0, so it is installed. `;
      return { kind: "fail6", obj: "3.2", x: "R1#show ipv6 route\n" + table6(before) + "\n\nR1#show running-config | include ipv6 route\n" + sr.join("\n"),
        q: `${LONG(down)} on R1 goes down. Where does R1 now send an IPv6 packet for ${dst}?`, a: ans, opts: choices6(rng, ans, after.concat(before), l.matches), why: w + why6(dst, l) };
    }
    return lookup6Q(rng);
  }
  function read6Q(rng) {
    const rs = install(network6(rng).cands), k = rng();
    if (k < 0.45) {   // an OSPFv3 next hop is a link local address
      const r = one(rng, rs.filter(r => r.paths && /^FE80/.test(r.paths[0].via))), q0 = r.paths[0], nb = q0.via === "FE80::2" ? "R2" : "R3";
      const ans = `${nb}'s link local address on the link out ${q0.out}`;
      return { kind: "read6", obj: "3.1", x: entry6(r).join("\n"), q: `In this entry from R1's IPv6 routing table, what is ${q0.via}?`, a: ans,
        opts: mix(rng, [ans, `R1's own link local address on ${q0.out}`, `${nb}'s global address`, "A multicast address all OSPFv3 routers listen on"]),
        why: `OSPFv3 and EIGRP for IPv6 send their packets from link local addresses, so a route they learn lists the neighbor's link local address as the next hop, with the exit interface beside it (a link local address is only unique on its own link). The all OSPF routers multicast address is FF02::5.` };
    }
    const MEAN = { L: "R1's own address on that interface (a /128)", C: "A prefix on one of R1's own interfaces", S: "A static route someone configured", O: "Learned by OSPFv3 inside the area", OI: "Learned by OSPFv3 from another area", OE2: "An OSPFv3 external route, here the default route" };
    const t = one(rng, rs.filter(r => MEAN[r.code] && !(r.code === "L" && r.net === "FF00::"))), ans = MEAN[t.code];
    return { kind: "read6", obj: "3.1", x: entry6(t).join("\n"), q: `What does the code ${t.code} at the start of this entry mean?`, a: ans, opts: mix(rng, [ans, ...mix(rng, Object.values(MEAN).filter(m => m !== ans)).slice(0, 3)]),
      why: { L: "L is a local route: the router's own address, always a /128 in IPv6 (a /32 in IPv4).", C: "C is a connected prefix: the /64 of an interface that is up, with an address.", S: "S is static: a route configured with ipv6 route. Its AD is 1 unless the command sets another.", O: "O is OSPFv3 intra area: a prefix from the router's own area. AD 110.", OI: "OI is OSPFv3 inter area: a prefix from another area, through an ABR. AD 110.", OE2: "OE2 is an OSPFv3 external type 2 route, the kind default-information originate advertises; ::/0 makes it a default route." }[t.code] };
  }
  const KINDS = { lookup: lookupQ, install: installQ, read: readQ, fail: failQ, lookup6: lookup6Q, fail6: fail6Q, read6: read6Q };
  // a question of the kind given, or a mix weighted toward reading the table, about a third of them IPv6
  function question(rng, kind) {
    const k = kind || (v => v < 0.33 ? "lookup" : v < 0.48 ? "install" : v < 0.58 ? "fail" : v < 0.65 ? "read" : v < 0.85 ? "lookup6" : v < 0.94 ? "fail6" : "read6")(rng());
    return KINDS[k](rng);
  }
  return { question, network, install, table, lookup, where, ip2n, n2ip, inNet, network6, table6, lookup6, v6n, v6s, in6 };
})();
if (typeof module !== "undefined") module.exports = { RT };
