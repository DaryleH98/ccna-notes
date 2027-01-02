/* What the device prints back. Each drill gets small models of the routers, switches and PCs it uses, one per host
   name in its prompts, so R1, R2, SW1 and a PC in the same lab each keep their own state. Every line you type changes
   the model (an address, a shutdown, a VLAN, a route, an ACL line) and prints what IOS prints for that command. Most
   configuration commands print nothing on a real device, so they print nothing here either. show commands print output
   built from the model, so what you configured a moment ago shows up in it, laid out as IOS lays it out.
   Values the drill never sets (a neighbor's router ID, MAC addresses, counters) come from a fixed starting network:
   R1 and R2 share 10.0.12.0/24 on G0/0 and run OSPF; each switch has PCs in VLANs 10 and 20 and an uplink trunk.
   Needs match.js (norm). */
const DEV = (() => {
  const IFL = { gigabitethernet: ["GigabitEthernet", "Gi"], fastethernet: ["FastEthernet", "Fa"], ethernet: ["Ethernet", "Et"], serial: ["Serial", "Se"], loopback: ["Loopback", "Lo"], vlan: ["Vlan", "Vl"], "port-channel": ["Port-channel", "Po"], tunnel: ["Tunnel", "Tu"], tengigabitethernet: ["TenGigabitEthernet", "Te"] };
  const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
  const ip2n = s => String(s).split(".").reduce((a, o) => (a * 256 + +o) >>> 0, 0), n2ip = n => [24, 16, 8, 0].map(b => (n >>> b) & 255).join(".");
  const isIp = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(String(s || ""));
  const m2p = m => { let n = ip2n(m), p = 0; while (p < 32 && (n >>> (31 - p)) & 1) p++; return p; };
  const p2m = p => n2ip(p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0);
  const netOf = (ip, mask) => n2ip((ip2n(ip) & ip2n(mask)) >>> 0);
  const inNet = (ip, net, mask) => isIp(ip) && isIp(net) && (((ip2n(ip) ^ ip2n(net)) & ip2n(mask)) >>> 0) === 0;
  const wcMatch = (ip, net, wc) => isIp(ip) && (((ip2n(ip) ^ ip2n(net)) & (~ip2n(wc) >>> 0)) >>> 0) === 0;
  const inv = m => n2ip((~ip2n(m)) >>> 0);
  // "gigabitethernet0/1" (from norm) → long and short names
  function ifName(tok) {
    const m = String(tok).toLowerCase().match(/^([a-z-]+?)(\d[\d/.]*)$/); if (!m) return null;
    const key = Object.keys(IFL).find(k => k === m[1] || (m[1].length >= 1 && k.startsWith(m[1])));
    return key ? { long: IFL[key][0] + m[2], short: IFL[key][1] + m[2], type: key } : null;
  }
  const short = n => (ifName(n) || { short: n }).short;
  const isRouted = n => /^(Loopback|Tunnel|Vlan)/.test(n) || /\./.test(n);
  // each interface has its own burned in MAC, as on a real device
  const hx = (x, w) => x.toString(16).padStart(w, "0");
  const macAt = (kind, n, idx) => (kind === "switch" ? "0019.aa" : "00d0.97") + hx(n, 2) + "." + hx(idx, 4);
  // an interface's burned in MAC, and the one it uses: mac-address on the interface overrides it (EUI-64 follows the override)
  const biaOf = (d, n) => macAt(d.kind, d.n, Object.keys(d.ifs).indexOf(n) + 1);
  const macOf = (d, n) => (d.ifs[n] && d.ifs[n].mac) || biaOf(d, n);

  /* reading a typed line: each word may be shortened, as IOS allows */
  const words = line => norm(String(line || "")).split(" ").filter(Boolean);
  // a word may be shortened, but a complete keyword never stands for a longer one ("ip" is ip, not ipv6), as in IOS
  const EXACT = new Set(["ip", "ipv6", "show", "vlan", "route", "access-list", "access-lists", "standby", "spanning-tree", "mac", "arp", "ospf", "nat", "dhcp", "cdp", "lldp"]);
  const kw = (t, w) => { if (!t) return false; const low = t.toLowerCase(); return w === low || (w.startsWith(low) && !(EXACT.has(low) && w !== low)); };
  function match(toks, pattern) {   // pattern: "show ip interface brief" or with <x> placeholders; returns captures or null
    const p = pattern.split(" "), cap = [];
    if (toks.length < p.length) return null;
    for (let i = 0; i < p.length; i++) {
      if (p[i] === "<rest>") { cap.push(toks.slice(i).join(" ")); return cap; }
      if (p[i].startsWith("<")) { cap.push(toks[i]); continue; }
      if (!kw(toks[i], p[i])) return null;
    }
    return toks.length === p.length ? cap : null;
  }
  const starts = (toks, pattern) => { const p = pattern.split(" "); return toks.length >= p.length && p.every((w, i) => kw(toks[i], w)); };
  const isShut = t => t.length === 1 && t[0].length >= 4 && "shutdown".startsWith(t[0].toLowerCase());
  const isNoShut = t => t.length === 2 && kw(t[0], "no") && t[1].length >= 4 && "shutdown".startsWith(t[1].toLowerCase());
  // the interface an "interface X" line selects: interface g0/1, interface vlan 10, interface tunnel 0
  function ifOf(t) {
    if (!kw(t[0] || "", "interface") || t.length < 2 || kw(t[1], "range")) return null;
    const f = t.length === 2 ? ifName(t[1]) : t.length === 3 && /^\d/.test(t[2]) ? ifName(t[1] + t[2]) : null;
    return f ? f.long : null;
  }
  // interface range fastethernet0/5 - 24, gigabitethernet1/0/1 - 2, f0/3,f0/4
  function rangeOf(t) {
    if (!starts(t, "interface range")) return null;
    const out = [];
    for (const part of t.slice(2).join(" ").replace(/\s*-\s*/g, "-").split(",")) {
      const m = part.trim().toLowerCase().match(/^([a-z-]+)((?:\d+\/)*)(\d+)(?:-(\d+))?$/); if (!m) continue;
      for (let k = +m[3]; k <= +(m[4] || m[3]); k++) { const f = ifName(m[1] + m[2] + k); if (f) out.push(f.long); }
    }
    return out.length ? out : null;
  }

  /* hosts: R1>, SW1(config)#, C:\> (a Windows PC), $ (a Linux host) */
  const hostOf = p => { const s = String(p || "").trim(); return /^[A-Za-z]:\\/.test(s) ? "PC" : /\$$/.test(s) ? "LINUX" : (s.match(/^([A-Za-z][\w-]*)/) || [, "R1"])[1]; };
  const numOf = h => Math.min(9, +((String(h).match(/(\d+)$/) || [, 1])[1]) || 1);
  const isSwitchHost = h => /sw/i.test(h);

  /* the starting devices */
  const IF = o => ({ ip: null, mask: null, up: true, proto: true, desc: "", ...o });
  function router(host) {
    const n = numOf(host), peer = n === 1 ? 2 : 1, ifs = {};
    ifs["GigabitEthernet0/0"] = IF({ ip: `10.0.12.${n}`, mask: "255.255.255.0", desc: n === 1 ? "to R2" : "to R1", v6: [{ a: `2001:db8:0:12::${n}`, p: 64, seed: true }] });
    ifs["GigabitEthernet0/1"] = IF({ ip: `192.168.${n}.1`, mask: "255.255.255.0", desc: "LAN" });
    ifs["GigabitEthernet0/2"] = IF({ up: false });
    ifs["Serial0/0/0"] = IF({ up: false });
    return { kind: "router", host, n, peer, ifs, saved: true,
      routes: [{ code: "S*", net: "0.0.0.0", p: 0, ad: 1, metric: 0, via: `10.0.12.${peer}`, seed: true },
        { code: "O", net: n === 1 ? "10.2.2.0" : "10.1.1.0", p: 24, ad: 110, metric: 2, via: `10.0.12.${peer}`, out: "GigabitEthernet0/0", seed: true, proto: "ospf" }],
      arp: [[`10.0.12.${peer}`, macAt("router", peer, 1), "GigabitEthernet0/0"], [`192.168.${n}.10`, `0050.7966.68${n}0`, "GigabitEthernet0/1"]],
      // the example routers' IDs (1.1.1.1, 2.2.2.2) are configured, as on a real router: a restart keeps them
      ospf: { on: true, pid: 1, rid: `${n}.${n}.${n}.${n}`, active: `${n}.${n}.${n}.${n}`, ref: 100, nets: [{ net: "10.0.12.0", wc: "0.0.0.255", area: "0" }, { net: `192.168.${n}.0`, wc: "0.0.0.255", area: "0" }], passive: [], def: false },
      eigrp: { as: 100, nets: [{ net: "10.0.12.0", wc: "0.0.0.255" }], passive: [], seed: true },
      hsrp: {}, hsrpVer: {}, vrrp: {}, acls: seedAcls(), nat: { seed: true, statics: [], rules: [], pools: {} },
      hosts: { SRV1: "10.2.2.80" }, domain: "lab.local", ns: ["8.8.8.8"], lookup: true, dnsServer: false,
      ntp: { servers: [], master: null, seed: true }, tz: null, dhcp: { excl: [], pools: {}, order: [] },
      log: { console: "debugging", buffered: null, trap: "informational", hosts: [] }, ssh: { key: true, ver: 2 }, cdp: true, lldp: false,
      v6routing: true, v6routes: [{ net: "::", p: 0, via: `2001:db8:0:12::${peer}`, seed: true }],
      qos: { seed: true, cmaps: {}, pmaps: {} }, users: [], secret: false, linePw: {}, pwEnc: false, vty: { acl: null, transport: null, login: null }, boot: null, flash: [] };
  }
  function sw(host, stack) {
    const n = numOf(host), ifs = {}, other = n === 1 ? 2 : 1;
    const up = stack ? ["GigabitEthernet1/0/1", "GigabitEthernet1/0/2"] : ["GigabitEthernet0/1", "GigabitEthernet0/2"];
    const access = stack ? Array.from({ length: 22 }, (_, k) => "GigabitEthernet1/0/" + (k + 3)) : Array.from({ length: 24 }, (_, k) => "FastEthernet0/" + (k + 1));
    if (stack) { ifs[up[0]] = null; ifs[up[1]] = null; }
    access.forEach((nm, k) => { ifs[nm] = IF({ admin: "access", mode: "access", vlan: k < 4 ? 10 : k < 8 ? 20 : 1, proto: k < 6 }); });
    ifs[up[0]] = IF({ admin: "trunk", mode: "trunk", vlan: 1, desc: `uplink to SW${other}`, native: 1 });
    ifs[up[1]] = IF({ admin: "access", mode: "access", vlan: 1, proto: false });
    ifs["Vlan1"] = IF({ ip: `192.168.1.${n + 1}`, mask: "255.255.255.0" });
    const s = x => short(x), macs = [[1, macAt("switch", other, Object.keys(ifs).indexOf(up[0]) + 1), s(up[0])], [10, "0050.7966.6801", s(access[0])], [10, "0050.7966.6802", s(access[1])], [20, "0050.7966.6805", s(access[4])]];
    return { kind: "switch", host, n, ifs, up, model: stack ? 3650 : 2960, saved: true, vlans: { 1: "default", 10: "SALES", 20: "HR" }, routing: false, gw: "192.168.1.1",
      routes: [], macs, seedMacs: macs.slice(), arp: [["192.168.1.1", macAt("router", 1, 2), "Vlan1"]],
      stp: { mode: "pvst", prio: {}, pfDefault: false, bpduDefault: false }, vtp: { domain: "LAB", mode: "server", rev: 4 }, chan: {}, chanSeed: true,
      snoop: { on: false, vlans: [], opt82: true, seed: true }, dai: { vlans: [], validate: [], seed: true }, hsrp: {}, hsrpVer: {}, vrrp: {},
      acls: {}, hosts: {}, domain: "lab.local", ns: [], lookup: true, ntp: { servers: [], master: null, seed: true }, tz: null,
      log: { console: "debugging", buffered: null, trap: "informational", hosts: [] }, ssh: { key: true, ver: 2 }, cdp: true, lldp: false,
      users: [], secret: false, linePw: {}, pwEnc: false, vty: { acl: null, transport: null, login: null }, ospf: null, eigrp: null, dhcp: { excl: [], pools: {}, order: [] },
      v6routing: false, v6routes: [], qos: { seed: true, cmaps: {}, pmaps: {} }, boot: null, flash: [] };
  }
  function seedAcls() {
    return { "1": { type: "Standard", seed: true, lines: [{ seq: 10, text: "permit 192.168.1.0, wildcard bits 0.0.0.255", hits: 12 }] },
      "100": { type: "Extended", seed: true, lines: [{ seq: 10, text: "deny tcp any host 10.2.2.80 eq www", hits: 3 }, { seq: 20, text: "permit ip any any", hits: 57 }] } };
  }

  /* a drill's devices. create() makes the first one; the others are made the first time a prompt names them */
  function create(prompt, lines, prompts) {
    const w = { devs: [], lines: (lines || []).map(String), prompts: prompts || null, traffic: 0, leases: [] };
    const d = device(w, hostOf(prompt));
    // every switch the drill names exists from the start, so the spanning tree election sees them all
    if (prompts) for (const p of prompts) { const h = hostOf(p); if (isSwitchHost(h) && !find(w, h)) device(w, h); }
    return d;
  }
  const find = (w, h) => w.devs.find(x => x.names.includes(h));
  function device(w, h) {
    const own = linesFor(w, h), stack = own.some(l => /\d\/0\/\d/.test(norm(l)));
    const d = h === "PC" ? { kind: "pc", host: "PC", arp: [["192.168.1.1", winMac(macAt("router", 1, 2))]] } : h === "LINUX" ? { kind: "linux", host: "LINUX" } : isSwitchHost(h) ? sw(h, stack) : router(h);
    if (/^(Router|Switch)$/.test(h)) factory(d);
    d.names = [h]; Object.defineProperty(d, "w", { value: w, enumerable: false });
    w.devs.push(d); prep(d, own); return d;
  }
  const winMac = m => m.replace(/\./g, "").replace(/(..)(?!$)/g, "$1-");
  // a device straight out of the box: no addresses, every router port shut, no routes, no protocols, VLAN 1 only
  function factory(d) {
    if (d.kind === "router") {
      for (const i of Object.values(d.ifs)) Object.assign(i, { ip: null, mask: null, up: false, desc: "", v6: [] });
      Object.assign(d, { routes: [], arp: [], acls: {}, hosts: {}, ns: [], domain: null, v6routes: [], eigrp: null, saved: false,
        nat: { seed: false, statics: [], rules: [], pools: {} }, ntp: { servers: [], master: null }, qos: { cmaps: {}, pmaps: {} }, ssh: { key: false, ver: null } });
      Object.assign(d.ospf, { on: false, nets: [] });
    } else if (d.kind === "switch") {
      d.vlans = { 1: "default" }; d.saved = false;
      for (const [n, i] of Object.entries(d.ifs)) { if (/^Vlan/.test(n)) Object.assign(i, { ip: null, mask: null, up: false }); else Object.assign(i, { vlan: 1, desc: "", admin: "dynamic auto", mode: n === d.up[0] ? "trunk" : "access" }); }
      d.macs = d.macs.map(m => [1, m[1], m[2]]); d.seedMacs = d.macs.slice();
    }
  }
  // the lines a host types: those at its own prompts, and at the prompts of any name it gives itself with hostname
  function linesFor(w, h) {
    if (!w.prompts) return w.devs.length > 1 ? [] : w.lines;
    const hosts = new Set([h]); let grew = true;
    while (grew) { grew = false; w.prompts.forEach((p, k) => { if (!hosts.has(hostOf(p))) return; const t = words(w.lines[k]); if (kw(t[0] || "", "hostname") && t[1] && !hosts.has(t[1])) { hosts.add(t[1]); grew = true; } }); }
    return w.lines.filter((l, k) => hosts.has(hostOf(w.prompts[k])));
  }
  // Before the drill starts, set the device up the way the drill needs it: interfaces the drill brings up start shut,
  // examples the drill replaces are dropped, and next hops and routing protocol networks get interfaces to live on.
  // the port that interface commands go to when a drill starts at an interface prompt without choosing one
  const defaultIf = d => d.kind === "switch" ? Object.keys(d.ifs).find(n => /^(Fast|GigabitEthernet1\/0\/3$)/.test(n)) : "GigabitEthernet0/0";
  function prep(d, lines) {
    if (d.kind === "pc" || d.kind === "linux") return;
    const T = lines.map(words), first = {}, own = [];
    const p0 = d.w.prompts ? d.w.prompts.find(p => d.names.includes(hostOf(p))) : null;
    let cur = p0 && /\(config-(if|subif)\)#/.test(p0) ? defaultIf(d) : null;
    for (const t of T) {
      const f = ifOf(t); if (f) { cur = f; continue; } if (kw(t[0] || "", "interface")) { cur = null; continue; }
      if (!cur) continue;
      if (isNoShut(t) && !(cur in first)) first[cur] = "up"; else if (isShut(t) && !(cur in first)) first[cur] = "down";
      if (starts(t, "ip address") && isIp(t[2])) own.push([cur, t[2], t[3] || "255.255.255.0"]);
    }
    // a drill that reads LLDP without teaching lldp run starts with LLDP on (it is off by default on IOS)
    if (lines.some(l => /^\s*(do\s+)?show lldp/i.test(l)) && !lines.some(l => /^\s*(no\s+)?lldp run/i.test(l))) d.lldp = true;
    for (const [n, ch] of Object.entries(first)) if (ch === "up" && !/^(Loopback|Tunnel|Port-channel)/.test(n) && !/\./.test(n)) {
      const i = d.ifs[n] = d.ifs[n] || newIf(d, n); i.up = false; i.proto = true; if (d.kind === "router" && !/^Vlan/.test(n)) Object.assign(i, { ip: null, mask: null });
    }
    const has = re => T.some(t => re.test(t.join(" ")));
    for (const [on, ip, m] of own) for (const [n, i] of Object.entries(d.ifs)) if (n !== on && i.ip && (inNet(ip, i.ip, i.mask) || inNet(i.ip, ip, m))) {
      d.routes = d.routes.filter(r => !(r.seed && r.via && inNet(r.via, i.ip, i.mask))); Object.assign(i, { ip: null, mask: null });
    }
    if (d.kind === "switch") { let c = null; for (const t of T) { const f = ifOf(t); if (f) { c = f; if (/^Vlan/.test(f) && !(f in first) && !d.ifs[f]) { d.ifs[f] = IF({}); const v = +f.slice(4); if (!d.vlans[v]) d.vlans[v] = "VLAN" + String(v).padStart(4, "0"); } } } }
    if (has(/^(access-list|ip access-list) /)) d.acls = {};
    if (has(/^ip nat /) && d.nat) {
      d.nat = { seed: false, statics: [], rules: [], pools: {} };
      // a drill that practices only the NAT rule works on an example network whose LAN (G0/1) and WAN (G0/0) are already marked
      if (!has(/^ip nat (inside|outside)$/) && d.ifs["GigabitEthernet0/1"]) {
        const lan = d.ifs["GigabitEthernet0/1"]; lan.nat = "inside"; d.ifs["GigabitEthernet0/0"].nat = "outside";
        // and that LAN is the network the drill's ACL matches
        const acl = T.find(t => kw(t[0] || "", "access-list") && kw(t[2] || "", "permit") && isIp(t[3]) && isIp(t[4]));
        if (acl && !inNet(lan.ip, acl[3], inv(acl[4]))) Object.assign(lan, { ip: n2ip(ip2n(acl[3]) + 1), mask: inv(acl[4]) });
      }
    }
    if (has(/^(router ospf|ip ospf \S+ area)/) && d.ospf) { d.ospf.nets = []; d.ospf.on = false; }
    if (has(/^router eigrp /) && d.kind === "router") d.eigrp = null;
    if (has(/^ip host /)) d.hosts = {};
    if (has(/^ip (domain name|domain-name) /)) d.domain = null;
    if (has(/^ip name-server /)) d.ns = [];
    if (has(/^crypto key generate/)) d.ssh = { key: false, ver: null };
    else if (has(/^ip ssh version/)) d.ssh.ver = null;
    if (has(/^ipv6 unicast-routing/)) d.v6routing = false;
    if (has(/^(ntp|clock timezone) /)) d.ntp = { servers: [], master: null };
    if (has(/^(class-map|policy-map) /)) d.qos = { cmaps: {}, pmaps: {} };
    if (has(/^channel-group /)) { d.chan = {}; d.chanSeed = false; }
    if (has(/^ip dhcp snooping/) && d.snoop) d.snoop = { on: false, vlans: [], opt82: true };
    if (has(/^ip arp inspection/) && d.dai) d.dai = { vlans: [], validate: [] };
    // a Layer 3 switch (a 3560): a lab that picks the trunk encapsulation, makes a routed port or turns routing on
    if (has(/^(switchport trunk encapsulation|no switchport$|ip routing$)/) && d.kind === "switch") d.model = 3560;
    if (has(/^(do )?(show power inline|power inline)\b/) && d.kind === "switch") d.poe = true;
    // IPv6 addresses the drill sets replace the example address on that interface
    cur = null; for (const t of T) { const f = ifOf(t); if (f) cur = f; else if (cur && starts(t, "ipv6 address") && d.ifs[cur] && d.ifs[cur].v6) d.ifs[cur].v6 = d.ifs[cur].v6.filter(a => !a.seed); }
    // a route the drill removes was there before it started (a lab's broken static route)
    for (const t of T) if (kw(t[0], "no") && starts(t.slice(1), "ip route") && isIp(t[3]) && isIp(t[5])) d.routes.push({ code: "S", net: t[3], p: m2p(t[4]), ad: 1, metric: 0, via: t[5] });
    if (d.kind === "router") { addressFromNetworks(d, T, own); linkNextHops(d, T, own); alignGateways(d, T, own); remoteRoutes(d, T); }
    if (d.kind === "switch") {
      // two or more switches in one drill, or a drill that tunes a port's cost, means a triangle: Gi0/2 also leads to a switch
      const sws = d.w.prompts ? new Set(d.w.prompts.map(hostOf).filter(isSwitchHost)).size : 1;
      if (sws >= 3 || (sws >= 2 && has(/^(do )?(spanning-tree |show spanning-tree)/)) || has(/^spanning-tree vlan \S+ cost /)) Object.assign(d.ifs[d.up[1]], { admin: "trunk", mode: "trunk", proto: true, desc: "to the other switch", native: 1 });
      alignGateways(d, T, own);
    }
  }
  // A routing protocol network the drill enables with no interface inside it: the drill's link uses that network. The first one
  // goes on G0/0 (toward the neighbor), the next on G0/1, unless the drill addresses those interfaces itself.
  function addressFromNetworks(d, T, own) {
    const nets = T.filter(t => kw(t[0] || "", "network") && isIp(t[1])).map(t => ({ net: t[1], wc: isIp(t[2]) ? t[2] : classfulWc(t[1]) }));
    const covered = x => Object.values(d.ifs).some(i => i.ip && wcMatch(i.ip, x.net, x.wc)) || own.some(([, ip]) => wcMatch(ip, x.net, x.wc));
    const free = ["GigabitEthernet0/0", "GigabitEthernet0/1"].filter(n => !own.some(([o]) => o === n));
    for (const x of nets) {
      // an example interface inside a narrower network statement takes that network's mask (a /24 example link in a /30 statement)
      for (const [n, i] of Object.entries(d.ifs)) if (i.ip && wcMatch(i.ip, x.net, x.wc) && !own.some(([o]) => o === n) && m2p(inv(x.wc)) > m2p(i.mask)) i.mask = inv(x.wc);
      if (covered(x)) continue;
      const n = free.find(f => !nets.some(y => d.ifs[f].ip && wcMatch(d.ifs[f].ip, y.net, y.wc))); if (!n) continue;
      free.splice(free.indexOf(n), 1);
      const mask = inv(x.wc), base = ip2n(x.net) >>> 0, i = d.ifs[n], old = i.ip ? { ip: i.ip, mask: i.mask } : null;
      Object.assign(i, { ip: n2ip(base + 1), mask, up: true, proto: true });
      if (n === "GigabitEthernet0/0") { d.peerIp = n2ip(base + 2); d.arp = d.arp.map(a => a[2] === n ? [d.peerIp, a[1], n] : a);
        // in a lab that sets up OSPF the neighbor's route moves with the link; in the others the example route goes, as below
        if (T.some(t => starts(t, "router ospf"))) for (const r of d.routes) if (r.seed && r.proto === "ospf") r.via = d.peerIp; }
      if (old) d.routes = d.routes.filter(r => !(r.seed && inNet(r.via, old.ip, old.mask)));
    }
  }
  // A destination the drill pings or looks up, on no network the router knows, is a remote LAN it learned by OSPF from its neighbor
  function remoteRoutes(d, T) {
    if (!d.ospf || !d.ospf.on) return;
    for (const t of T) {
      const tt = kw(t[0] || "", "do") ? t.slice(1) : t;
      const ip = starts(tt, "show ip route") && isIp(tt[3]) ? tt[3] : (kw(tt[0] || "", "ping") || kw(tt[0] || "", "traceroute")) && isIp(tt[1]) ? tt[1] : null;
      if (!ip || inNet(ip, "10.0.12.0", "255.255.255.0") || Object.values(d.ifs).some(i => i.ip && inNet(ip, i.ip, i.mask)) || d.routes.some(r => r.p > 0 && inNet(ip, r.net, p2m(r.p)))) continue;
      if (T.some(x => starts(x, "ip route") && isIp(x[2]) && inNet(ip, x[2], x[3] || "255.255.255.0"))) continue;
      d.routes.push({ code: "O", net: netOf(ip, "255.255.255.0"), p: 24, ad: 110, metric: 2, via: `10.0.12.${d.peer}`, out: "GigabitEthernet0/0", seed: true, proto: "ospf" });
      (d.far = d.far || []).push(netOf(ip, "255.255.255.0"));   // with a real R2 in the lab, it is learned from R2 (learnedOspf)
    }
  }
  const classfulWc = ip => { const a = +String(ip).split(".")[0]; return a < 128 ? "0.255.255.255" : a < 192 ? "0.0.255.255" : "0.0.0.255"; };
  // A static route's next hop must sit on a connected network for the route to be installed. When a drill routes via a next hop
  // the model has no network for, give the router a link to it: first on an interface the drill shuts down (so a failover test
  // withdraws that route), then on free interfaces. A failover drill gets /30 links (one per next hop); others get a /24.
  function linkNextHops(d, T, own) {
    const shut = [], hops = []; let cur = null;
    for (const t of T) {
      const f = ifOf(t); if (f) { cur = f; continue; } if (kw(t[0] || "", "interface")) cur = null;
      if (cur && isShut(t) && !shut.includes(cur)) shut.push(cur);
      if (starts(t, "ip route") && isIp(t[4]) && !hops.includes(t[4])) hops.push(t[4]);
      if (kw(t[0], "no") && starts(t.slice(1), "ip route") && isIp(t[5]) && !hops.includes(t[5])) hops.push(t[5]);
    }
    const free = ["GigabitEthernet0/2", "Serial0/0/0"].filter(n => d.ifs[n] && !d.ifs[n].ip && !own.some(([o]) => o === n)), wide = !shut.length;
    const known = hop => Object.values(d.ifs).some(i => i.ip && inNet(hop, i.ip, i.mask)) || own.some(([, ip, m]) => inNet(hop, ip, m));
    let linked = false;
    for (const hop of hops) {
      if (known(hop)) continue;
      const n = shut.shift() || free.shift(); if (!n) continue;
      const i = d.ifs[n] = d.ifs[n] || newIf(d, n), old = i.ip ? { ip: i.ip, mask: i.mask } : null;
      const mask = wide ? "255.255.255.0" : "255.255.255.252", net = (ip2n(hop) & ip2n(mask)) >>> 0, mine = n2ip(((ip2n(hop) === net + 1 ? net + 2 : net + 1)) >>> 0);
      Object.assign(i, { ip: mine, mask, up: true, proto: true });
      if (old) d.routes = d.routes.filter(r => !(r.seed && inNet(r.via, old.ip, old.mask)));
      linked = true;
    }
    // once the drill's own links are in, example routes through networks the router no longer has are dropped
    if (linked) d.routes = d.routes.filter(r => !r.seed || !r.via || Object.values(d.ifs).some(i => i.ip && inNet(r.via, i.ip, i.mask)));
  }
  // An FHRP virtual IP must sit in the interface's own subnet. When the drill gives a virtual IP outside it, the interface
  // takes an address in the virtual IP's subnet (R1 .1, R2 .2), unless the drill addresses the interface itself.
  function alignGateways(d, T, own) {
    const p0 = d.w && d.w.prompts ? d.w.prompts.find(p => d.names.includes(hostOf(p))) : null;
    let cur = p0 && /\(config-(if|subif)\)#/.test(p0) ? defaultIf(d) : null;   // "standby 1 ip X" typed at R1(config-if)#
    for (const t of T) {
      const f = ifOf(t); if (f) { cur = f; continue; }
      if (!cur || !((kw(t[0], "standby") || kw(t[0], "vrrp")) && kw(t[2] || "", "ip") && isIp(t[3]))) continue;
      const i = d.ifs[cur] = d.ifs[cur] || newIf(d, cur), vip = t[3];
      if (own.some(([o]) => o === cur) || (i.ip && inNet(vip, i.ip, i.mask))) continue;
      // R1 takes .1 and R2 .2, unless that is the virtual IP itself (the group would have an owner the drill did not ask for)
      let host = ((ip2n(vip) & ip2n("255.255.255.0")) + d.n) >>> 0; if (n2ip(host) === vip) host = ((ip2n(vip) & ip2n("255.255.255.0")) + 2 + d.n) >>> 0;
      Object.assign(i, { ip: n2ip(host), mask: "255.255.255.0" });
    }
  }
  // a new interface: a router's physical ports start shut down, a switch's start up; logical interfaces start up, except an SVI
  function newIf(d, n) {
    if (/^Vlan/.test(n)) return IF({ up: false });
    if (/^(Loopback|Port-channel)/.test(n)) return IF({});
    if (/^Tunnel/.test(n)) return IF({ tun: {} });
    if (/\./.test(n)) return IF({});
    return d.kind === "switch" ? IF({ admin: "access", mode: "access", vlan: 1 }) : IF({ up: false });
  }

  /* interface state, worked out as IOS does */
  function lineUp(d, n) {
    const i = d.ifs[n]; if (!i || !i.up || i.err || farDown(d, n)) return false;
    if (/^Vlan/.test(n)) return svisUp(d, +n.slice(4));
    if (/\./.test(n)) return lineUp(d, n.split(".")[0]);
    if (/^Tunnel/.test(n)) return !!(i.tun && i.tun.src && i.tun.dst && i.ip);
    if (/^Port-channel/.test(n)) { const c = (d.chan || {})[n.replace(/\D/g, "")]; return !c || c.ports.some(p => lineUp(d, p)); }
    return !!i.proto;
  }
  // an SVI is up/up when its VLAN exists and an access port in it, or a trunk carrying it, is up
  function svisUp(d, v) {
    if (!d.vlans || !d.vlans[v]) return false;
    return Object.entries(d.ifs).some(([n, i]) => !/^Vlan/.test(n) && !i.routed && i.up && i.proto && (i.mode === "access" ? i.vlan === v : i.mode === "trunk" && allowedSet(i).has(v)));
  }
  const statusOf = (d, n) => { const i = d.ifs[n]; return !i.up ? "administratively down" : lineUp(d, n) || (!/^Vlan|^Tunnel/.test(n) && i.proto && !/\./.test(n)) ? (lineUp(d, n) || i.proto ? "up" : "down") : "down"; };
  // the far device, if the lab has it: devices are made the first time their prompt is used, so one the lab names
  // (its prompt is in the lab) is made here, rather than taken for absent
  const labDev = (w, h) => find(w, h) || (w.prompts && w.prompts.map(hostOf).includes(h) ? device(w, h) : null);
  function peerEnd(d, n) {
    if (!d.w || !d.ifs) return null;
    if (d.kind === "router" && n === "GigabitEthernet0/0" && d.peer) { const p = labDev(d.w, `R${d.peer}`); return p && p !== d && p.ifs && p.ifs[n] ? { dev: p, n, i: p.ifs[n] } : null; }
    if (d.kind === "switch" && d.up && n === d.up[0]) { const p = labDev(d.w, `SW${d.n === 1 ? 2 : 1}`); return p && p !== d && p.ifs && p.up && p.ifs[p.up[0]] ? { dev: p, n: p.up[0], i: p.ifs[p.up[0]] } : null; }
    // an EtherChannel between the two switches bundles both uplinks: the second one is cabled to the other's second one
    if (d.kind === "switch" && d.up && n === d.up[1] && d.ifs[n] && d.ifs[n].chan) { const p = labDev(d.w, `SW${d.n === 1 ? 2 : 1}`), pn = p && p.up && p.up[1];
      return p && p !== d && pn && p.ifs[pn] && p.ifs[pn].chan ? { dev: p, n: pn, i: p.ifs[pn] } : null; }
    return null;
  }
  // the far end shut down or err disabled: no light, so this end's link is down too
  const farDown = (d, n) => { const pe = peerEnd(d, n); return !!pe && (!pe.i.up || !!pe.i.err); };
  const physUp = (d, n) => { const i = d.ifs[n]; return i.up && (/^(Vlan|Tunnel|Loopback|Port-channel)/.test(n) || /\./.test(n) ? true : !!i.proto && !farDown(d, n)); };
  function connected(d) {
    const out = [];
    for (const [n, i] of Object.entries(d.ifs)) if (i.ip && lineUp(d, n)) out.push({ code: "C", net: netOf(i.ip, i.mask), p: m2p(i.mask), out: n }, { code: "L", net: i.ip, p: 32, out: n });
    return out;
  }
  // what the routing table holds: for each prefix, the routes with the lowest AD whose next hop is reachable (equal ADs stay
  // together). A next hop on a down interface's network is unreachable; one on no known network is taken as reachable.
  // OSPF and EIGRP routes are there only while their neighbor is.
  // OSPF routes learned from the neighbor router, when both routers are in the session: every network the neighbor runs
  // OSPF on (except the shared link; a passive LAN is still advertised), the network behind it the example world gives
  // it (10.1.1.0 or 10.2.2.0), and a default route if it originates one and has one. Without the neighbor in the session
  // the example route stays, as before.
  function learnedOspf(d) {
    if (d.kind !== "router" || !d.ospf || !d.ospf.on || !d.w) return null;
    const nb = find(d.w, "R" + d.peer); if (!nb || nb.kind !== "router" || !nb.ospf || !nb.ospf.on) return null;
    const mine = ospfNbrs(d).find(x => x.n === "GigabitEthernet0/0"), theirs = ospfNbrs(nb).find(x => x.n === "GigabitEthernet0/0");
    if (!mine || !theirs || typeMismatch(d)) return [];
    const via = nb.ifs["GigabitEthernet0/0"].ip, myCost = ospfCost(d, "GigabitEthernet0/0", d.ifs["GigabitEthernet0/0"]), out = [];
    for (const x of ospfIfs(nb)) {
      if (x.n === "GigabitEthernet0/0" || !lineUp(nb, x.n)) continue;
      const lo = ospfType(x.n, x.i) === "LOOPBACK", p = lo ? 32 : m2p(x.i.mask);
      out.push({ code: "O", net: lo ? x.i.ip : netOf(x.i.ip, x.i.mask), p, ad: 110, metric: myCost + ospfCost(nb, x.n, x.i), via, out: "GigabitEthernet0/0", proto: "ospf" });
    }
    out.push({ code: "O", net: nb.n === 1 ? "10.1.1.0" : "10.2.2.0", p: 24, ad: 110, metric: myCost + 1, via, out: "GigabitEthernet0/0", proto: "ospf" });
    for (const net of d.far || []) out.push({ code: "O", net, p: 24, ad: 110, metric: myCost + 1, via, out: "GigabitEthernet0/0", proto: "ospf" });
    if (nb.ospf.def && installed(nb).some(r => r.p === 0 && r.code !== "O*E2")) out.push({ code: "O*E2", net: "0.0.0.0", p: 0, ad: 110, metric: 1, via, out: "GigabitEthernet0/0", proto: "ospf" });
    return out;
  }
  function installed(d) {
    const reach = r => r.sOut ? !!d.ifs[r.sOut] && lineUp(d, r.sOut) : !r.via || Object.entries(d.ifs).some(([n, i]) => i.ip && inNet(r.via, i.ip, i.mask) && lineUp(d, n));
    const live = r => r.proto === "ospf" ? ospfNbrs(d).length > 0 && !(r.out === "GigabitEthernet0/0" || !r.out ? typeMismatch(d) : false) : r.proto === "eigrp" ? eigrpNbrs(d).length > 0 : true;
    const best = {}, learned = d.inLearn ? null : (d.inLearn = true, (() => { try { return learnedOspf(d); } finally { d.inLearn = false; } })());
    const routes = learned ? [...d.routes.filter(r => !(r.seed && r.proto === "ospf")), ...learned] : d.routes;
    for (const r of routes.filter(r => reach(r) && live(r))) { const k = r.net + "/" + r.p, b = best[k]; if (!b || r.ad < b[0].ad) best[k] = [r]; else if (r.ad === b[0].ad) b.push(r); }
    return Object.values(best).flat();
  }

  /* OSPF and EIGRP, worked out from the configuration */
  const bwOf = n => /^Fast/.test(n) ? 100000 : /^TenGig/.test(n) ? 10000000 : /^Tunnel/.test(n) ? 100 : /^Serial/.test(n) ? 1544 : /^Port-channel/.test(n) ? 2000000 : 1000000;
  function ospfIfs(d) {
    if (!d.ospf || !d.ospf.on) return [];
    return Object.entries(d.ifs).filter(([n, i]) => i.ip && (i.ospfArea != null || d.ospf.nets.some(x => wcMatch(i.ip, x.net, x.wc))))
      .map(([n, i]) => ({ n, i, area: i.ospfArea != null ? i.ospfArea : d.ospf.nets.find(x => wcMatch(i.ip, x.net, x.wc)).area, how: i.ospfArea != null ? "Interface Enable" : "Network Statement" }));
  }
  const nbrFacing = (d, n) => n === "GigabitEthernet0/0" || /^Tunnel/.test(n);
  // a serial link (HDLC) and a tunnel are point to point by default, Ethernet is broadcast; ip ospf network overrides it
  const netDefault = n => /^(Serial|Tunnel)/.test(n || "") ? "point-to-point" : "broadcast";
  const ospfType = (n, i) => /^Loopback/.test(n) && i.ospfNet !== "point-to-point" ? "LOOPBACK" : (i.ospfNet || netDefault(n)) === "point-to-point" ? "POINT_TO_POINT" : "BROADCAST";
  const ospfCost = (d, n, i) => i.ospfCost || (/^Loopback/.test(n) ? 1 : Math.max(1, Math.floor(d.ospf.ref * 1000 / bwOf(n))));
  const timersOf = i => ({ hello: (i && i.hello) || 10, dead: (i && i.dead) || ((i && i.hello) || 10) * 4 });
  function peerTimers(d, n) {
    const pe = d.kind === "router" && !/^Tunnel/.test(n) ? peerEnd(d, n) : null;
    return timersOf(pe && pe.dev.kind === "router" ? pe.i : null);
  }
  const timersOk = (d, n, i) => { const a = timersOf(i), b = peerTimers(d, n); return a.hello === b.hello && a.dead === b.dead; };
  // the neighbor's side of the link, when it is in the lab: its OSPF interface (if OSPF runs there) and its router ID
  // the address of the router at the far end of G0/0: the one typed there, or else the example's. Either must be in this router's own
  // subnet: after an address is typed here, the example's 10.0.12.0/24 is gone, and the far end is the subnet's first other host
  function peerIpOf(d) {
    const n = "GigabitEthernet0/0", me = (d.ifs || {})[n] || {}, pe = peerEnd(d, n), ex = d.peerIp || `10.0.12.${d.peer}`;
    if (!me.ip || !me.mask) return ex;
    const ok = ip => ip && ip !== me.ip && inNet(ip, me.ip, me.mask);
    if (ok(pe && pe.i.ip)) return pe.i.ip; if (ok(ex)) return ex;
    const first = (ip2n(me.ip) & ip2n(me.mask)) >>> 0; return [1, 2].map(k => n2ip(first + k)).find(ok) || ex;
  }
  function peerOspf(d, n) {
    const pe = peerEnd(d, n);
    if (!pe) {
      if (d.kind !== "router" || n !== "GigabitEthernet0/0" || !d.peer) return null;
      return { p: null, pi: {}, pn: n, x: { n, i: {}, area: "0" }, passive: false, rid: d.n === 1 ? "2.2.2.2" : "1.1.1.1", assumed: true };
    }
    if (pe.dev.kind !== "router") return null;
    const p = pe.dev, on = p.ospf && p.ospf.on, x = on ? ospfIfs(p).find(y => y.n === pe.n) : null;
    return { p, pi: pe.i, pn: pe.n, x, passive: on && p.ospf.passive.includes(pe.n), rid: on ? (p.ospf.active || p.ospf.rid || bestRid(p)) : null };
  }
  // point to point at one end and broadcast at the other: the adjacency still goes FULL (the hellos agree), but the two
  // ends describe the link differently in their LSAs, so no route through it is installed
  function typeMismatch(d) {
    const x = d.kind === "router" && d.ospf && d.ospf.on ? ospfIfs(d).find(y => y.n === "GigabitEthernet0/0") : null; if (!x) return false;
    const po = peerOspf(d, x.n); if (!po || !po.x) return false;
    return ospfType(x.n, x.i) !== ospfType(po.pn, po.x.i || {});
  }
  const nbrRid = (d, n) => { const po = peerOspf(d, n || "GigabitEthernet0/0"); return po && po.rid ? po.rid : d.n === 1 ? "2.2.2.2" : "1.1.1.1"; };
  const priOf = i => (i && i.ospfPriElected != null ? i.ospfPriElected : i && i.ospfPri != null ? i.ospfPri : 1);
  const mtuOf = i => (i && i.ipMtu) || 1500;
  // can the two ends talk at all (hellos accepted both ways)? the far end must run OSPF on that interface, not passive,
  // in the same area, with the same timers and a different router ID. Without the far device in the lab, the
  // example neighbor (area 0, default timers) is assumed.
  function ospfTalks(d, x) {
    if (!nbrFacing(d, x.n) || !lineUp(d, x.n) || d.ospf.passive.includes(x.n) || !timersOk(d, x.n, x.i)) return false;
    const po = peerOspf(d, x.n);
    if (!po) return String(x.area) === "0" || /^Tunnel/.test(x.n);   // a tunnel's far end: any area
    return !!po.x && !po.passive && String(po.x.area) === String(x.area) && po.rid !== (d.ospf.active || d.ospf.rid || bestRid(d));
  }
  // an adjacency that talks but cannot exchange databases: an MTU mismatch. The end with the smaller MTU drops the
  // other's database descriptions and stays in EXSTART; the end with the larger one gets to EXCHANGE and stays there
  function ospfStuck(d, x) { const po = peerOspf(d, x.n); if (!po || x.i.mtuHeld || po.pi.mtuHeld) return null; const a = mtuOf(x.i), b = mtuOf(po.pi); return a === b ? null : a < b ? "EXSTART" : "EXCHANGE"; }
  function ospfNbrs(d) {
    // the neighbor must agree: same area (the example neighbor uses area 0 on the link, any area on a tunnel), timers, not passive
    return ospfNbrsAll(d).filter(x => x.full);
  }
  // every neighbor this router sees, full or stuck (show ip ospf neighbor lists both)
  function ospfNbrsAll(d) {
    return ospfIfs(d).filter(x => ospfTalks(d, x)).map(x => {
      const p2p = ospfType(x.n, x.i) === "POINT_TO_POINT", me = ospfRole(d, x), po = peerOspf(d, x.n), their = po ? priOf(po.pi) : 1, stuck = ospfStuck(d, x);
      const role = p2p ? "  -" : their === 0 ? "DROTHER" : me === "DR" ? "BDR" : "DR";
      // on a broadcast link two routers that may not be DR or BDR (priority 0 at both ends) elect neither: they see each
      // other (2WAY) but never exchange databases, so they never go FULL
      const mine = priOf(x.i);
      if (!p2p && mine === 0 && their === 0) return { n: x.n, rid: nbrRid(d, x.n), ip: peerIpOf(d), pri: 0, state: "2WAY/DROTHER", full: false };
      return { n: x.n, rid: nbrRid(d, x.n), ip: /^Tunnel/.test(x.n) ? n2ip(ip2n(x.i.ip) + 1) : peerIpOf(d), pri: their, state: `${stuck || "FULL"}/${role}`, full: !stuck };
    });
  }
  // DR election: priority 0 never; then the higher priority; then the higher router ID (the neighbor's priority is 1).
  // No preemption: a priority changed while the adjacency is up counts only at the next election (clear ip ospf process,
  // or the interface going down and up); until then the roles stay as they were. ospfPriElected keeps the old one.
  function ospfRole(d, x) {
    const t = ospfType(x.n, x.i); if (t === "LOOPBACK") return "LOOP"; if (t === "POINT_TO_POINT") return "P2P";
    const pri = x.i.ospfPriElected != null ? x.i.ospfPriElected : x.i.ospfPri != null ? x.i.ospfPri : 1;
    if (pri === 0) return "DROTH";
    if (!ospfTalks(d, x)) return "DR";
    const po = peerOspf(d, x.n), their = po ? priOf(po.pi) : 1;
    if (their === 0) return "DR";
    return pri > their || (pri === their && ip2n(d.ospf.active || d.ospf.rid || bestRid(d)) > ip2n(nbrRid(d, x.n))) ? "DR" : "BDR";
  }
  const bestRid = d => { const ips = Object.entries(d.ifs).filter(([n, i]) => i.ip && lineUp(d, n)); const lo = ips.filter(([n]) => /^Loopback/.test(n)); const pick = (lo.length ? lo : ips).map(([, i]) => i.ip).sort((a, b) => ip2n(b) - ip2n(a))[0]; return pick || "0.0.0.0"; };
  function eigrpNbrs(d) {
    if (!d.eigrp) return [];
    const n = "GigabitEthernet0/0", i = d.ifs[n];
    if (!i || !i.ip || !lineUp(d, n) || d.eigrp.passive.includes(n) || !d.eigrp.nets.some(x => wcMatch(i.ip, x.net, x.wc))) return [];
    return [{ n, ip: peerIpOf(d) }];
  }

  /* VLANs and trunks */
  const ALL = new Set(Array.from({ length: 4094 }, (_, k) => k + 1));
  const allowedSet = i => i.allowed ? i.allowed : ALL;
  function parseVlans(s) {
    const out = new Set();
    for (const part of String(s).replace(/\s*-\s*/g, "-").split(",")) { const m = part.match(/^(\d+)(?:-(\d+))?$/); if (m) for (let v = +m[1]; v <= +(m[2] || m[1]); v++) out.add(v); }
    return out;
  }
  function vlanText(set) {
    const v = [...set].sort((a, b) => a - b); if (!v.length) return "none";
    const out = []; let a = v[0], b = v[0];
    for (const x of v.slice(1).concat([null])) { if (x === b + 1) { b = x; continue; } out.push(a === b ? `${a}` : `${a}-${b}`); a = b = x; }
    return out.join(",");
  }
  const vlanName = (d, v) => (d.vlans || {})[v] || "VLAN" + String(v).padStart(4, "0");

  /* IPv6: addresses written as IOS writes them (upper case, the longest run of zero groups as ::) */
  function v6expand(a) {
    a = String(a).toLowerCase().replace(/\/.*$/, ""); const [h, t] = a.split("::"); const hs = h ? h.split(":") : [], ts = t != null ? (t ? t.split(":") : []) : null;
    const g = ts == null ? hs : [...hs, ...Array(8 - hs.length - ts.length).fill("0"), ...ts];
    return g.map(x => parseInt(x || "0", 16));
  }
  function v6text(g) {
    let best = [-1, 0], cur = [-1, 0];
    g.forEach((x, k) => { if (x === 0) { if (cur[0] < 0) cur = [k, 0]; cur[1]++; if (cur[1] > best[1]) best = cur.slice(); } else cur = [-1, 0]; });
    const hex = g.map(x => x.toString(16).toUpperCase());
    if (best[1] < 2) return hex.join(":");
    return (hex.slice(0, best[0]).join(":") + "::" + hex.slice(best[0] + best[1]).join(":")).replace(/^::$/, "::");
  }
  const v6 = a => v6text(v6expand(a));
  const v6net = (a, p) => { const g = v6expand(a); return v6text(g.map((x, k) => { const bits = Math.max(0, Math.min(16, p - k * 16)); return bits === 16 ? x : bits === 0 ? 0 : x & ((0xffff << (16 - bits)) & 0xffff); })); };
  // modified EUI-64: the MAC split in half, FFFE in the middle, and the 7th bit flipped
  function eui64(mac) { const h = mac.replace(/\./g, ""); const b = [0, 2, 4, 6, 8, 10].map(k => parseInt(h.slice(k, k + 2), 16)); b[0] ^= 2; return [(b[0] << 8) | b[1], (b[2] << 8) | 0xff, 0xfe00 | b[3], (b[4] << 8) | b[5]]; }
  const llOf = (d, n) => { const i = d.ifs[n]; return i.ll || v6text([0xfe80, 0, 0, 0, ...eui64(macOf(d, n))]); };
  const v6globals = (d, n) => (d.ifs[n].v6 || []).map(a => a.eui ? { a: v6text([...v6expand(a.a).slice(0, 4), ...eui64(macOf(d, n))]), p: a.p, eui: true } : { a: v6(a.a), p: a.p });
  const v6on = (d, n) => { const i = d.ifs[n]; return !!((i.v6 && i.v6.length) || i.ll || i.v6en); };
  const solicited = a => { const g = v6expand(a); return v6text([0xff02, 0, 0, 0, 0, 1, 0xff00 | (g[6] >> 8), ((g[6] & 0xff) << 8 | (g[7] >> 8)) & 0xffff]).replace(/:FF([0-9A-F]{2})(?=:)/, ":FF$1").replace(/(FF02::1:FF)([0-9A-F]{1,2}):/, (m, a1, b) => a1 + b.padStart(2, "0") + ":") + ""; };

  /* show commands */
  const yes = b => b ? "up" : "down";
  // interfaces in IOS order: each subinterface (G0/2.10) right after its parent, in number order
  function ifEntries(d) {
    const all = Object.entries(d.ifs), subs = all.filter(([n]) => /\./.test(n)), out = [];
    for (const e of all.filter(([n]) => !/\./.test(n))) out.push(e, ...subs.filter(([n]) => n.split(".")[0] === e[0]).sort((a, b) => +a[0].split(".")[1] - +b[0].split(".")[1]));
    return [...out, ...subs.filter(x => !out.includes(x))];
  }
  function showIpIntBrief(d) {
    const rows = ifEntries(d).map(([n, i]) => `${pad(n, 23)}${pad(i.ip || "unassigned", 16)}YES ${pad(i.ip ? (i.dhcp ? "DHCP" : "manual") : "unset", 7)}${pad(!i.up ? "administratively down" : physUp(d, n) ? "up" : "down", 22)}${yes(lineUp(d, n))}`);
    return [`Interface              IP-Address      OK? Method Status                Protocol`, ...rows];
  }
  function showIpRoute(d, only) {
    if (d.kind === "switch" && !d.routing) return [`Default gateway is ${d.gw}`, "", "Host               Gateway           Last Use    Total Uses  Interface", "ICMP redirect cache is empty"];
    // a filter applies to connected routes too (show ip route connected lists the C and L lines)
    const inst = installed(d).filter(only || (() => true)), all = [...(only ? connected(d).filter(only) : connected(d)), ...inst];
    const def = installed(d).find(r => r.p === 0);
    const lines = ["Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP", "       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area",
      "       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2", "       E1 - OSPF external type 1, E2 - OSPF external type 2",
      "       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2", "       ia - IS-IS inter area, * - candidate default, U - per-user static route",
      "       o - ODR, P - periodic downloaded static route, H - NHRP, l - LISP", "       + - replicated route, % - next hop override", "",
      def ? `Gateway of last resort is ${def.via} to network 0.0.0.0` : "Gateway of last resort is not set", ""];
    // the header counts the whole classful network in the table, even when a filter (show ip route ospf) lists only part
    const majorOf = r => { const a = +r.net.split(".")[0]; return r.p === 0 ? "0.0.0.0" : a < 128 ? `${a}.0.0.0/8` : a < 192 ? r.net.split(".").slice(0, 2).join(".") + ".0.0/16" : r.net.split(".").slice(0, 3).join(".") + ".0/24"; };
    const whole = {}; for (const r of [...connected(d), ...installed(d)]) (whole[majorOf(r)] = whole[majorOf(r)] || []).push(r);
    const byMajor = {};
    for (const r of all) { const a = +r.net.split(".")[0], maj = r.p === 0 ? "0.0.0.0" : a < 128 ? `${a}.0.0.0/8` : a < 192 ? r.net.split(".").slice(0, 2).join(".") + ".0.0/16" : r.net.split(".").slice(0, 3).join(".") + ".0/24"; (byMajor[maj] = byMajor[maj] || []).push(r); }
    // as IOS 15 prints it: the default route first; a classful network with a header when it is subnetted, its entries
    // indented, and without their mask when they all share one ("is subnetted, 1 subnets": IOS keeps the plural)
    const majors = Object.entries(byMajor).sort((a, b) => (a[0] === "0.0.0.0" ? -1 : b[0] === "0.0.0.0" ? 1 : ip2n(a[0].split("/")[0]) - ip2n(b[0].split("/")[0])));
    for (const [maj, rs] of majors) {
      const ws = whole[maj] || rs, masks = new Set(ws.map(r => r.p)), classP = +(maj.split("/")[1] || 0), head = maj !== "0.0.0.0" && !(ws.length === 1 && ws[0].p === classP);
      if (head) lines.push(masks.size > 1 ? `      ${maj} is variably subnetted, ${ws.length} subnets, ${masks.size} masks` : `      ${maj.split("/")[0]}/${ws[0].p} is subnetted, ${ws.length} subnets`);
      for (const r of rs.sort((a, b) => ip2n(a.net) - ip2n(b.net) || a.p - b.p)) {
        const code = pad(r.code, head ? 9 : 6), dest = r.net + (head && masks.size === 1 ? "" : "/" + r.p);
        if (r.code === "C" || r.code === "L") lines.push(`${code}${dest} is directly connected, ${r.out}`);
        else if (r.sOut && !r.via) lines.push(`${code}${dest} is directly connected, ${r.sOut}`);
        else if (r.sOut) lines.push(`${code}${dest} [${r.ad}/${r.metric}] via ${r.via}, ${r.sOut}`);
        else lines.push(`${code}${dest} [${r.ad}/${r.metric}] via ${r.via}${r.out ? ", 00:12:41, " + r.out : ""}`);
      }
    }
    return lines;
  }
  // how a switch port really runs. A port left on auto takes the far end's forced speed, but cannot learn its duplex: it
  // falls back to half at 10 or 100 Mb/s. When the ends differ, the half end counts late collisions, the full end CRC errors
  function linkRun(d, n) {
    const i = d.ifs[n], far = d.kind === "switch" && lineUp(d, n) ? peerEnd(d, n) : null, f = far && lineUp(far.dev, far.n) ? far.i : {}, top = /^Fast/.test(n) ? 100 : 1000;
    const speed = +(i.speed || f.speed || top), side = (a, b) => a.duplex || (b.duplex && speed <= 100 ? "half" : "full"), duplex = side(i, f);
    return { speed, duplex, late: !!far && f === far.i && duplex === "half" && side(f, i) === "full", crc: !!far && f === far.i && duplex === "full" && side(f, i) === "half" };
  }
  function showInterface(d, ifn) {
    const n = ifn.long, i = d.ifs[n]; if (!i) return [`                                  ^`, `% Invalid input detected at '^' marker.`];
    const st = !i.up ? "administratively down" : physUp(d, n) ? "up" : "down", up = lineUp(d, n);
    if (/^Tunnel/.test(n)) {
      const src = i.tun && i.tun.src ? d.ifs[i.tun.src] : null;
      return [`${n} is ${st}, line protocol is ${yes(up)}`, "  Hardware is Tunnel", ...(i.desc ? [`  Description: ${i.desc}`] : []), ...(i.ip ? [`  Internet address is ${i.ip}/${m2p(i.mask)}`] : []),
        "  MTU 17916 bytes, BW 100 Kbit/sec, DLY 50000 usec,", "     reliability 255/255, txload 1/255, rxload 1/255", "  Encapsulation TUNNEL, loopback not set",
        `  Tunnel source ${src && src.ip ? src.ip + " (" + i.tun.src + ")" : "UNKNOWN"}, destination ${(i.tun && i.tun.dst) || "UNKNOWN"}`, "  Tunnel protocol/transport GRE/IP", "  Tunnel transport MTU 1476 bytes"];
    }
    const fast = /^Fast/.test(n), L = linkRun(d, n), bw = d.kind === "switch" && /^(Fast|Gig)/.test(n) ? L.speed * 1000 : bwOf(n);
    return [`${n} is ${st}, line protocol is ${yes(up)}${up && d.kind === "switch" && !/^Vlan/.test(n) ? " (connected)" : ""}`,   // a switch port, not an SVI
      /^Loop/.test(n) ? "  Hardware is Loopback" : `  Hardware is ${fast ? "Fast Ethernet" : /^Vlan/.test(n) ? "EtherSVI" : /^Port/.test(n) ? "EtherChannel" : "Gigabit Ethernet"}, address is ${macOf(d, n)} (bia ${biaOf(d, n)})`,
      ...(i.desc ? [`  Description: ${i.desc}`] : []), ...(i.ip ? [`  Internet address is ${i.ip}/${m2p(i.mask)}`] : []),
      /^Loop/.test(n) ? "  MTU 1514 bytes, BW 8000000 Kbit/sec, DLY 5000 usec," : `  MTU ${i.mtu || 1500} bytes, BW ${bw} Kbit/sec, DLY ${/^Serial/.test(n) ? 20000 : fast ? 100 : 10} usec,`,
      ...(/^(Loop|Vlan|Port)/.test(n) ? [] : [`  ${L.duplex === "half" ? "Half" : "Full"}-duplex, ${L.speed}Mb/s, media type is ${fast ? "10/100BaseTX" : "10/100/1000BaseTX"}`]),
      `  5 minute input rate 2000 bits/sec, 3 packets/sec`, `     1523 packets input, 210431 bytes, 0 no buffer`, `     ${L.crc ? 12 : 0} runts, 0 giants, 0 throttles`,
      `     ${L.crc ? "38 input errors, 26" : "0 input errors, 0"} CRC, 0 frame, 0 overrun, 0 ignored`, `     1490 packets output, 198211 bytes, 0 underruns`, `     0 output errors, ${L.late ? 211 : 0} collisions, 0 interface resets`, `     0 babbles, ${L.late ? 87 : 0} late collision, 0 deferred`];
  }
  function showIntStatus(d) {
    const rows = Object.entries(d.ifs).filter(([n]) => !/^(Vlan|Loopback|Tunnel)/.test(n)).map(([n, i]) => {
      // an access port whose VLAN was deleted passes no traffic: IOS lists it as inactive
      const gone = d.vlans && !i.routed && i.mode !== "trunk" && !d.vlans[i.vlan || 1];
      const err = i.err ? "err-disabled" : !i.up ? "disabled" : gone ? "inactive" : i.proto && !farDown(d, n) ? "connected" : "notconnect";
      const vl = i.routed ? "routed" : i.mode === "trunk" ? "trunk" : i.vlan;
      const live = i.proto && i.up && !i.err && !farDown(d, n), L = linkRun(d, n), dup = i.duplex ? i.duplex : live ? "a-" + L.duplex : "auto", spd = i.speed ? i.speed : live ? "a-" + L.speed : "auto";
      return `${pad(short(n), 10)}${pad(i.desc.slice(0, 18), 19)}${pad(err, 13)}${pad(vl, 11)}${pad(dup, 7)}${pad(spd, 7)}${/^Fa/.test(short(n)) ? "10/100BaseTX" : /^Po/.test(short(n)) ? "" : "10/100/1000BaseTX"}`.trimEnd();
    });
    return ["Port      Name               Status       Vlan       Duplex  Speed  Type", ...rows];
  }
  function showVlanBrief(d) {
    const lines = ["VLAN Name                             Status    Ports", "---- -------------------------------- --------- -------------------------------"];
    for (const [v, name] of Object.entries(d.vlans).sort((a, b) => a[0] - b[0])) {
      const ports = Object.entries(d.ifs).filter(([n, i]) => !/^(Vlan|Port-channel|Loopback|Tunnel)/.test(n) && !i.routed && i.mode === "access" && i.vlan === +v && !i.chan).map(([n]) => short(n));
      const chunks = []; for (let k = 0; k < ports.length; k += 4) chunks.push(ports.slice(k, k + 4).join(", "));
      lines.push(`${pad(v, 5)}${pad(name, 33)}${pad("active", 10)}${chunks[0] || ""}`.trimEnd());
      chunks.slice(1).forEach(c => lines.push(`${" ".repeat(48)}${c}`));
    }
    [1002, 1003, 1004, 1005].forEach((v, k) => lines.push(`${pad(v, 5)}${pad(["fddi-default", "token-ring-default", "fddinet-default", "trnet-default"][k], 33)}act/unsup`));
    return lines;
  }
  const LEVELS = ["emergencies", "alerts", "critical", "errors", "warnings", "notifications", "informational", "debugging"];
  const levelName = x => /^\d$/.test(String(x)) ? LEVELS[+x] : LEVELS.find(l => l.startsWith(String(x).toLowerCase())) || String(x);
  // a type 7 'encrypted' password, as service password-encryption writes it (reversible, which is why type 7 is weak)
  const type7 = p => { const k = "dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87"; let s = "08"; for (let j = 0; j < p.length; j++) s += ((p.charCodeAt(j) ^ k.charCodeAt((8 + j) % k.length)) & 255).toString(16).toUpperCase().padStart(2, "0"); return s; };
  function showRun(d) {
    const L = ["Building configuration...", "", "Current configuration : 1532 bytes", "!", "version 15.2", "service timestamps log datetime msec"];
    if (d.pwEnc) L.push("service password-encryption"); if (d.noDhcp) L.push("no service dhcp");
    L.push("!", `hostname ${d.host}`, "!");
    if (d.boot) L.push(`boot system ${d.boot}`);
    if (d.secret) L.push(`enable secret ${d.secret.type || 5} ${fakeHash(d.secret.type || 5, d.secret.pw || "")}`);
    if (d.enablePw) L.push(d.pwEnc ? `enable password 7 ${type7(d.enablePw)}` : `enable password ${d.enablePw}`);
    for (const u of d.users || []) L.push(`username ${u.name}${u.priv ? " privilege " + u.priv : ""} ${u.kind === "password" ? (d.pwEnc ? "password 7 " + type7(u.pw) : "password 0 " + u.pw) : `secret ${u.type || 5} ${fakeHash(u.type || 5, u.pw || u.name)}`}`);
    if (d.aaa) L.push("aaa new-model", "!", ...d.aaa.lines, ...(d.aaa.lines.length ? ["!"] : []), "aaa session-id common");
    if (d.tz) L.push(`clock timezone ${d.tz.name} ${d.tz.off}`);
    if (d.domain && d.domainSet) L.push(`ip domain name ${d.domain}`);
    for (const [h, ip] of Object.entries(d.hosts || {})) if (d.hostsSet) L.push(`ip host ${h} ${ip}`);
    if (d.nsSet) L.push(`ip name-server ${d.ns.join(" ")}`);
    if (d.lookup === false) L.push("no ip domain lookup");
    if (d.dnsServer) L.push("ip dns server");
    for (const [a, b] of (d.dhcp || {}).excl || []) L.push(`ip dhcp excluded-address ${a}${b ? " " + b : ""}`);
    for (const name of (d.dhcp || {}).order || []) { const p = d.dhcp.pools[name]; L.push("!", `ip dhcp pool ${name}`); if (p.net) L.push(` network ${p.net} ${p.mask}`); if (p.gw) L.push(` default-router ${p.gw}`); if (p.dns) L.push(` dns-server ${p.dns}`); if (p.domain) L.push(` domain-name ${p.domain}`); if (p.lease) L.push(` lease ${p.lease}`); }
    if (d.v6routingSet) L.push("ipv6 unicast-routing");
    if (d.kind === "switch") { for (const [v, n] of Object.entries(d.vlans)) if (+v !== 1) L.push("!", `vlan ${v}`, ` name ${n}`); if (d.stp.mode === "rapid-pvst") L.push("spanning-tree mode rapid-pvst"); for (const [v, p] of Object.entries(d.stp.prio)) L.push(`spanning-tree vlan ${v} priority ${p}`); }
    if (d.stp && d.stp.pfDefault) L.push("spanning-tree portfast default"); if (d.stp && d.stp.bpduDefault) L.push("spanning-tree portfast bpduguard default");
    if (d.vtp && /^(transparent|off)$/.test(d.vtp.mode)) L.push(`vtp domain ${d.vtp.domain}`, `vtp mode ${d.vtp.mode}`);   // in the other modes VTP lives in vlan.dat
    if (d.snoop && !d.snoop.seed) { if (d.snoop.vlans.length) L.push(`ip dhcp snooping vlan ${vlanText(new Set(d.snoop.vlans))}`); if (!d.snoop.opt82) L.push("no ip dhcp snooping information option"); if (d.snoop.on) L.push("ip dhcp snooping"); }
    if (d.dai && !d.dai.seed) { if (d.dai.vlans.length) L.push(`ip arp inspection vlan ${vlanText(new Set(d.dai.vlans))}`); if (d.dai.validate.length) L.push(`ip arp inspection validate ${d.dai.validate.join(" ")}`); }
    for (const [n, c] of Object.entries(d.qos.cmaps)) { L.push("!", `class-map ${c.type} ${n}`); if (c.match) L.push(` match ${c.match}`); }
    for (const [n, x] of Object.entries(d.qos.pmaps)) { L.push("!", `policy-map ${n}`); for (const c of x.classes) L.push(` class ${c.name}`, ...c.actions.map(a => "  " + a)); }
    L.push("!");
    for (const [n, i] of ifEntries(d)) {
      L.push(`interface ${n}`); if (i.desc) L.push(` description ${i.desc}`);
      if (i.tun) { if (i.tun.src) L.push(` tunnel source ${i.tun.src}`); if (i.tun.dst) L.push(` tunnel destination ${i.tun.dst}`); }
      if (/\./.test(n) && i.dot1q) L.push(` encapsulation dot1Q ${i.dot1q}${i.native ? " native" : ""}`);
      if (d.kind === "switch" && !isRouted(n)) {
        if (i.routed) L.push(" no switchport");
        else if (i.mode === "trunk" || i.admin) {
          if (i.encap) L.push(" switchport trunk encapsulation dot1q");
          { if (i.native && i.native !== 1) L.push(` switchport trunk native vlan ${i.native}`); if (i.allowed) L.push(` switchport trunk allowed vlan ${vlanText(i.allowed)}`); }
          if (i.vlan && i.vlan !== 1) L.push(` switchport access vlan ${i.vlan}`);
          if (i.voice) L.push(` switchport voice vlan ${i.voice}`);
          L.push(` switchport mode ${i.admin === "trunk" ? "trunk" : i.admin && i.admin.startsWith("dynamic") ? i.admin : "access"}`);
          if (i.noneg) L.push(" switchport nonegotiate");
        }
        if (i.ps) { if (i.ps.max > 1) L.push(` switchport port-security maximum ${i.ps.max}`); if (i.ps.viol !== "shutdown") L.push(` switchport port-security violation ${i.ps.viol}`);
          if (i.ps.on !== false) L.push(" switchport port-security"); for (const m of i.ps.macs || []) L.push(` switchport port-security mac-address ${m}`);
          if (i.ps.sticky) { L.push(" switchport port-security mac-address sticky"); if (i.up && i.proto && !i.err && !(i.ps.macs || []).length) L.push(` switchport port-security mac-address sticky ${hostMac(d, n)}`); } }
        if (i.ps && i.ps.aging) L.push(` switchport port-security aging time ${i.ps.aging}`);
        for (const [v, c] of Object.entries(i.stpCost || {})) L.push(` spanning-tree vlan ${v} cost ${c}`);
        if (i.daiTrust) L.push(" ip arp inspection trust"); if (i.daiRate) L.push(` ip arp inspection limit rate ${i.daiRate}`); if (i.snoopTrust) L.push(" ip dhcp snooping trust"); if (i.snoopRate) L.push(` ip dhcp snooping limit rate ${i.snoopRate}`);
        if (i.chan) L.push(` channel-group ${i.chan.g} mode ${i.chan.mode}`);
      }
      for (const ty of ["broadcast", "multicast", "unicast"]) if (i.storm && i.storm[ty]) L.push(i.storm[ty].unit ? ` storm-control ${ty} level ${i.storm[ty].unit} ${i.storm[ty].up}${i.storm[ty].down !== i.storm[ty].up ? " " + i.storm[ty].down : ""}` : ` storm-control ${ty} level ${i.storm[ty].up.toFixed(2)}${i.storm[ty].down !== i.storm[ty].up ? " " + i.storm[ty].down.toFixed(2) : ""}`);
      if (i.storm && i.storm.action) L.push(` storm-control action ${i.storm.action}`); if (i.raguard) L.push(` ipv6 nd raguard attach-policy ${i.raguard}`);
      if (i.poeAdmin && i.poeAdmin !== "auto") L.push(` power inline ${i.poeAdmin}`);
      if (i.portfast) L.push(" spanning-tree portfast"); if (i.bpduguard) L.push(" spanning-tree bpduguard enable"); if (i.rootGuard) L.push(" spanning-tree guard root"); if (i.loopGuard) L.push(" spanning-tree guard loop");
      // a DHCP client shows the command, not the leased address (that is in show ip interface brief, method DHCP)
      if (i.mac) L.push(` mac-address ${i.mac}`);
      if (i.dhcp) L.push(" ip address dhcp"); else if (i.ip) L.push(` ip address ${i.ip} ${i.mask}`); else if (d.kind === "router" || isRouted(n) || i.routed) L.push(" no ip address");
      if (i.helper) L.push(` ip helper-address ${i.helper}`);
      if (i.acl && i.acl.in) L.push(` ip access-group ${i.acl.in} in`); if (i.acl && i.acl.out) L.push(` ip access-group ${i.acl.out} out`);
      if (i.nat) L.push(` ip nat ${i.nat}`);
      for (const a of i.v6 || []) if (!a.seed) L.push(` ipv6 address ${a.a}/${a.p}${a.eui ? " eui-64" : ""}`);
      if (i.ll) L.push(` ipv6 address ${i.ll} link-local`);
      if (i.ospfArea != null) L.push(` ip ospf ${d.ospf.pid} area ${i.ospfArea}`);
      for (const [g, h] of Object.entries(d.hsrp[n] || {})) { if (d.hsrpVer[n]) L.push(` standby version ${d.hsrpVer[n]}`); if (h.vip) L.push(` standby ${g} ip ${h.vip}`); if (h.pri) L.push(` standby ${g} priority ${h.pri}`); if (h.pre) L.push(` standby ${g} preempt`); }
      if (i.v6en) L.push(" ipv6 enable"); if (i.ospf3Area != null) L.push(` ipv6 ospf ${(d.ospf3 || { pid: 1 }).pid} area ${i.ospf3Area}`);
      if (i.ospfNet && i.ospfNet !== netDefault(n)) L.push(` ip ospf network ${i.ospfNet}`);
      if (i.hello && i.hello !== 10) L.push(` ip ospf hello-interval ${i.hello}`); if (i.dead && i.dead !== 4 * (i.hello || 10)) L.push(` ip ospf dead-interval ${i.dead}`);
      if (i.ospfPri != null && i.ospfPri !== 1) L.push(` ip ospf priority ${i.ospfPri}`); if (i.ospfCost) L.push(` ip ospf cost ${i.ospfCost}`);
      for (const [g, v] of Object.entries(d.vrrp[n] || {})) { if (v.vip) L.push(` vrrp ${g} ip ${v.vip}`); if (v.pre === false) L.push(` no vrrp ${g} preempt`); if (v.pri) L.push(` vrrp ${g} priority ${v.pri}`); }
      if (i.duplex) L.push(` duplex ${i.duplex}`); if (i.speed) L.push(` speed ${i.speed}`); if (i.nocdp) L.push(" no cdp enable");
      if (i.policy) L.push(` service-policy ${i.policy.dir} ${i.policy.name}`); for (const x of i.extra || []) L.push(" " + x);
      if (!i.up) L.push(" shutdown");
      L.push("!");
    }
    if (d.ospf && d.ospf.on && (d.ospf.nets.length || d.ospf.rid || d.ospfSet)) { L.push(`router ospf ${d.ospf.pid}`); if (d.ospf.rid) L.push(` router-id ${d.ospf.rid}`); if (d.ospf.ref !== 100) L.push(` auto-cost reference-bandwidth ${d.ospf.ref}`); d.ospf.passive.forEach(p => L.push(` passive-interface ${p}`)); d.ospf.nets.forEach(x => L.push(` network ${x.net} ${x.wc} area ${x.area}`)); if (d.ospf.def) L.push(" default-information originate"); L.push("!"); }
    if (d.eigrp && !d.eigrp.seed) { L.push(`router eigrp ${d.eigrp.as}`); d.eigrp.nets.forEach(x => L.push(` network ${x.net} ${x.wc}`)); d.eigrp.passive.forEach(p => L.push(` passive-interface ${p}`)); if (d.eigrp.rid) L.push(` eigrp router-id ${d.eigrp.rid}`); L.push("!"); }
    if (d.kind === "switch" && d.routing) L.push("ip routing");
    if (d.kind === "switch" && d.gwSet) L.push(`ip default-gateway ${d.gw}`);
    if (d.nat && !d.nat.seed) { for (const [nm, p] of Object.entries(d.nat.pools)) L.push(`ip nat pool ${nm} ${p.start} ${p.end} ${p.plen ? "prefix-length " + p.plen : "netmask " + p.mask}`); for (const r of d.nat.rules) L.push(`ip nat inside source list ${r.acl} ${r.pool ? "pool " + r.pool : "interface " + r.iface}${r.overload ? " overload" : ""}`); for (const s of d.nat.statics) L.push(`ip nat inside source static ${s.local} ${s.global}`); }
    for (const r of d.routes.filter(r => r.code.startsWith("S"))) L.push(`ip route ${r.net} ${p2m(r.p)}${r.sOut ? " " + r.sOut : ""}${r.via ? " " + r.via : ""}${r.ad !== 1 ? " " + r.ad : ""}`);
    for (const r of (d.v6routes || []).filter(r => !r.seed)) L.push(`ipv6 route ${v6(r.net)}/${r.p}${r.out ? " " + r.out : ""}${r.via ? " " + v6(r.via) : ""}${r.ad && r.ad !== 1 ? " " + r.ad : ""}`);
    for (const [name, a] of Object.entries(d.acls || {})) { if (a.seed) continue; if (a.named) { L.push(`ip access-list ${a.type.toLowerCase()} ${name}`, ...a.lines.map(l => ` ${l.typed}`)); } else L.push(...a.lines.map(l => `access-list ${name} ${l.typed}`)); }
    for (const sv of (d.aaa && d.aaa.servers) || []) L.push("!", `${sv.kind} server ${sv.name}`, ...sv.lines.map(l => ` ${l.startsWith("key") && d.pwEnc ? "key 7 " + type7(l.split(" ").pop()) : l}`));
    if (d.ospf3) { L.push("!", `ipv6 router ospf ${d.ospf3.pid}`); if (d.ospf3.rid) L.push(` router-id ${d.ospf3.rid}`); d.ospf3.passive.forEach(x => L.push(` passive-interface ${x}`)); }
    if (d.scp) L.push("ip scp server enable"); if (d.sshSet && d.ssh.ver) L.push(`ip ssh version ${d.ssh.ver}`);
    if (d.cdp === false) L.push("no cdp run"); if (d.lldp && d.lldpSet) L.push("lldp run"); for (const x of d.extra || []) L.push(x);
    for (const [name, pol] of Object.entries(d.raguard || {})) L.push("!", `ipv6 nd raguard policy ${name}`, ` device-role ${pol.role}`);
    for (const [n2, sn] of Object.entries(d.span || {})) { for (const x of sn.src) L.push(`monitor session ${n2} source interface ${x.n}${x.dir !== "both" ? " " + x.dir : ""}`); if (sn.dst) L.push(`monitor session ${n2} destination interface ${sn.dst}`); }
    // logging to a server and SNMP, where IOS prints them: after the routes and ACLs, before the lines
    if (d.log && d.log.buffered) L.push(`logging buffered ${d.log.buffered.size}${d.log.buffered.level && d.log.buffered.level !== "debugging" ? " " + d.log.buffered.level : ""}`);
    if (d.log && d.log.console && d.log.console !== "debugging") L.push(`logging console ${d.log.console}`);
    if (d.log && d.log.trap && d.log.trap !== "informational") L.push(`logging trap ${d.log.trap}`);
    for (const h of (d.log && d.log.hosts) || []) L.push(`logging host ${h}`);
    for (const l of d.snmp || []) L.push(l);
    L.push("!", "line con 0");
    if (d.linePw.con) L.push(d.pwEnc ? ` password 7 ${type7(d.linePw.con)}` : ` password ${d.linePw.con}`);
    const idle = v => v ? [` exec-timeout ${v}`] : [];   // the default, 10 0, is not printed
    L.push(...idle(d.conIdle)); if (d.logsync) L.push(" logging synchronous");
    if (d.conLogin) L.push(d.conLogin === "local" ? " login local" : " login");
    const vtyLines = (v, pw) => [...(v.acl ? [` access-class ${v.acl} in`] : []), ...idle(v.idle), ...(pw ? [d.pwEnc ? ` password 7 ${type7(pw)}` : ` password ${pw}`] : []),
      v.login === "local" ? " login local" : v.login === "none" ? " no login" : " login", ...(v.transport ? [` transport input ${v.transport}`] : [])];
    const hi = d.vtyHi || { acl: null, transport: null, login: null, pw: null };
    L.push("line vty 0 4", ...vtyLines(d.vty, d.linePw.vty), "line vty 5 15", ...vtyLines(hi, hi.pw));
    L.push("!");
    for (const s of (d.ntp || {}).servers || []) L.push(`ntp server ${s}`); if (d.ntp && d.ntp.master != null) L.push(`ntp master${d.ntp.master === 8 && !d.ntp.masterSet ? "" : " " + d.ntp.master}`);
    L.push("end");
    return L.filter(x => x !== "");
  }
  function showVersion(d) {
    const s = d.kind === "switch", m = d.model === 3560;
    return [`Cisco IOS Software, ${s ? (m ? "C3560 Software (C3560-IPSERVICESK9-M)" : "C2960 Software (C2960-LANBASEK9-M)") : "C2900 Software (C2900-UNIVERSALK9-M)"}, Version ${s ? "15.0(2)SE11, RELEASE SOFTWARE (fc3)" : "15.2(4)M5, RELEASE SOFTWARE (fc2)"}`, "",
      `${d.host} uptime is 2 hours, 14 minutes`, `System image file is "flash:${s ? (m ? "c3560-ipservicesk9-mz.150-2.SE11.bin" : "c2960-lanbasek9-mz.152-2.SE4.bin") : "c2900-universalk9-mz.SPA.152-4.M5.bin"}"`, "",
      `${s ? (m ? "cisco WS-C3560-24PS" : d.poe ? "cisco WS-C2960-24PC-L" : "cisco WS-C2960-24TT-L") : "Cisco CISCO2911/K9"} (revision 1.0) with 524288K bytes of memory.`, ...ifCounts(d), "Configuration register is 0x2102"];
  }
  // show version counts each interface type on its own line, as IOS does: "24 FastEthernet interfaces"
  function ifCounts(d) {
    const n = re => Object.keys(d.ifs).filter(x => re.test(x)).length, out = [];
    const fa = n(/^FastEthernet/), gi = n(/^GigabitEthernet/), se = n(/^Serial/);
    if (fa) out.push(`${fa} FastEthernet interface${fa > 1 ? "s" : ""}`);
    if (gi) out.push(`${gi} Gigabit Ethernet interface${gi > 1 ? "s" : ""}`);
    if (se) out.push(`${se} Serial interface${se > 1 ? "s" : ""}`);
    return out;
  }
  function showMac(d) {
    // the table empties on clear mac address-table, and fills again as soon as hosts send frames (any traffic in the drill)
    if (d.macsCleared != null && d.w.traffic > d.macsCleared) { d.macs = d.seedMacs.slice(); d.macsCleared = null; }
    const ms = d.macs || [];
    return ["          Mac Address Table", "-------------------------------------------", "", "Vlan    Mac Address       Type        Ports", "----    -----------       --------    -----",
      ...ms.map(([v, m, p]) => `${pad(" " + v, 8)}${pad(m, 18)}${pad("DYNAMIC", 12)}${p}`), `Total Mac Addresses for this criterion: ${ms.length}`];
  }
  // a stand in for a secret's hash: the right shape for its type, the same for the same password, never reversible
  function fakeHash(type, pw) {
    const abc = "./0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"; let h = 2166136261, out = "";
    for (let k = 0; k < (type === 5 ? 26 : 57); k++) { h = Math.imul(h ^ (pw.charCodeAt(k % Math.max(pw.length, 1)) || 7) ^ k, 16777619) >>> 0; out += abc[h % 64]; }
    return type === 5 ? `$1$${out.slice(0, 4)}$${out.slice(4)}` : `$${type}$${out.slice(0, 14)}$${out.slice(14, 57)}`;
  }
  function showArp(d) {
    const own = Object.entries(d.ifs).filter(([n, i]) => i.ip && lineUp(d, n)).map(([n, i]) => [i.ip, macOf(d, n), n, "-"]);
    const learned = (d.arp || []).filter(a => Object.entries(d.ifs).some(([n, i]) => n === a[2] && lineUp(d, n)));
    const inc = (d.incomplete || []).map(ip => `Internet  ${pad(ip, 17)}${pad(lpad("0", 4), 11)}${pad("Incomplete", 16)}ARPA`);
    return ["Protocol  Address          Age (min)  Hardware Addr   Type   Interface", ...[...own, ...learned.map(a => [a[0], a[1], a[2], a[3] || "4"])].sort((a, b) => ip2n(a[0]) - ip2n(b[0])).map(([ip, mac, n, age]) => `Internet  ${pad(ip, 17)}${pad(lpad(age, 4), 11)}${pad(mac, 16)}ARPA   ${n}`), ...inc];
  }

  /* spanning tree: the root is the lowest bridge ID (priority + VLAN, then MAC). In a drill with one switch, the root is
     another switch (priority 24576, MAC 000a.1111.1100) on Gi0/1; in a drill with several, it is elected among them. */
  const bridgeMac = d => macAt("switch", d.n, 0).replace(/\.0000$/, ".0000");
  const prioOf = (d, v) => d.stp.prio[v] != null ? d.stp.prio[v] : 32768;
  function stpRoot(d, v) {
    const sws = d.w.devs.filter(x => x.kind === "switch");
    if (sws.length < 2) { const me = prioOf(d, v); return me < 24576 ? { me: true, prio: me, mac: bridgeMac(d), dev: d } : { me: false, prio: 24576, mac: "000a.1111.1100", dev: null }; }
    const best = sws.map(x => ({ prio: prioOf(x, v), mac: bridgeMac(x), dev: x })).sort((a, b) => a.prio - b.prio || (a.mac < b.mac ? -1 : 1))[0];
    return { ...best, me: best.dev === d };
  }
  const stpCost = (d, n, v) => { const i = d.ifs[n]; return (i.stpCost && i.stpCost[v]) || (/^Fast/.test(n) ? 19 : 4); };
  // SW1, SW2 and SW3 together are a triangle: cabled as labs 20 and 21 draw it: SW1 and SW2 meet on Gi0/1, SW3's Gi0/1 goes to SW1 and its Gi0/2 to SW2
  const TRI = { SW1: { SW2: 0, SW3: 1 }, SW2: { SW1: 0, SW3: 1 }, SW3: { SW1: 0, SW2: 1 } };
  const triPort = (d, to) => to && ["SW1", "SW2", "SW3"].every(h => find(d.w, h)) && TRI[d.names[0]] ? TRI[d.names[0]][to.names[0]] : null;
  // an EtherChannel that has formed is one port to spanning tree: its Port-channel interface, not its members
  const stpBundle = (d, n) => { const g = d.ifs[n] && d.ifs[n].chan && Object.keys(d.chan || {}).find(k => d.chan[k].ports.includes(n)), c = g && d.chan[g];
    if (!c || !d.ifs["Port-channel" + g]) return null; const up = c.ports.filter(p => chanFlag(d, g, p) === "P"); return up.length ? { n: "Port-channel" + g, g: +g, cost: up.length > 1 ? 3 : 4 } : null; };
  const stpNum = (d, n) => /^Port-channel/.test(n) ? 55 + +n.replace(/\D/g, "") : Object.keys(d.ifs).indexOf(n) + 1;
  function stpPorts(d, v) {
    let r = stpRoot(d, v); const ports = [];
    const up = n => d.ifs[n] && d.ifs[n].up && d.ifs[n].proto && !d.ifs[n].routed;
    const [g1, g2] = d.up;
    let rootPort = null, cost = 0, inc = null;
    if (!r.me) {
      const straight = triPort(d, r.dev) === 1 ? g2 : g1, more = n => n === straight ? 0 : 4;   // the other way round goes through one more switch
      const c1 = up(g1) ? stpCost(d, g1, v) + more(g1) : Infinity, c2 = up(g2) && d.ifs[g2].mode === "trunk" ? stpCost(d, g2, v) + more(g2) : Infinity;
      rootPort = c2 < c1 ? g2 : g1; cost = Math.min(c1, c2);
      const b = stpBundle(d, rootPort); if (b) { rootPort = b.n; cost = b.cost; }
      if (d.ifs[rootPort] && d.ifs[rootPort].rootGuard) { inc = rootPort; rootPort = null; cost = 0; r = { ...r, me: true, prio: prioOf(d, v), mac: bridgeMac(d) }; }
    }
    for (const [n, i] of Object.entries(d.ifs)) {
      if (/^(Vlan|Loopback|Tunnel|Port-channel)/.test(n) || !up(n) || i.chan) continue;
      if (i.mode === "access" && i.vlan !== v) continue; if (i.mode === "trunk" && !allowedSet(i).has(v)) continue;
      let role = "Desg", sts = "FWD";
      if (n === inc) { ports.push({ n, role, sts: "BKN*", cost: stpCost(d, n, v), id: "128." + (Object.keys(d.ifs).indexOf(n) + 1), inc: true }); continue; }
      if (n === rootPort) role = "Root";
      else if (!r.me && i.mode === "trunk" && (n === g1 || n === g2)) {
        // the other uplink leads to the other non-root switch: the switch with the higher bridge ID blocks it
        const others = d.w.devs.filter(x => x.kind === "switch" && x !== d && x !== r.dev), them = others[0];
        const iLose = !them || prioOf(d, v) > prioOf(them, v) || (prioOf(d, v) === prioOf(them, v) && bridgeMac(d) > bridgeMac(them));
        if (iLose) { role = "Altn"; sts = "BLK"; }
      }
      ports.push({ n, role, sts, cost: stpCost(d, n, v), id: "128." + (Object.keys(d.ifs).indexOf(n) + 1), edge: i.portfast || (d.stp.pfDefault && i.mode === "access") });
    }
    for (const g of Object.keys(d.chan || {})) { const b = stpBundle(d, d.chan[g].ports[0]), i = b && d.ifs[b.n];
      if (b && !i.routed && !d.ifs[d.chan[g].ports[0]].routed && (i.mode === "trunk" ? allowedSet(i).has(v) : (i.vlan || 1) === v)) ports.push({ n: b.n, role: b.n === rootPort ? "Root" : "Desg", sts: "FWD", cost: b.cost, id: "128." + stpNum(d, b.n) }); }
    return { r, rootPort, cost, ports };
  }
  function showStp(d, vlan) {
    const v = vlan || 1, { r, rootPort, cost, ports } = stpPorts(d, v), me = prioOf(d, v) + v;
    return [`VLAN${String(v).padStart(4, "0")}`, `  Spanning tree enabled protocol ${d.stp.mode === "rapid-pvst" ? "rstp" : "ieee"}`,
      `  Root ID    Priority    ${r.prio + v}`, `             Address     ${r.mac}`, ...(r.me ? ["             This bridge is the root"] : [`             Cost        ${cost}`, `             Port        ${stpNum(d, rootPort)} (${rootPort})`]),
      `             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec`, "", `  Bridge ID  Priority    ${me}  (priority ${me - v} sys-id-ext ${v})`, `             Address     ${bridgeMac(d)}`, `             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec`, `             Aging Time  300 sec`, "",
      "Interface           Role Sts Cost      Prio.Nbr Type", "------------------- ---- --- --------- -------- --------------------------------",
      ...ports.map(p => `${pad(short(p.n), 20)}${pad(p.role, 5)}${p.sts.length > 3 ? p.sts : pad(p.sts, 4)}${pad(p.cost, 10)}${pad(p.id, 9)}P2p${p.edge ? " Edge" : ""}${p.inc ? " *ROOT_Inc" : ""}`)];
  }
  function showTrunk(d, only) {
    const t = Object.entries(d.ifs).filter(([n, i]) => (!only || n === only) && i.mode === "trunk" && !i.routed && i.up && i.proto && !i.chan).map(([n, i]) => [short(n), i]);
    if (!t.length) return [];
    const active = i => new Set([...allowedSet(i)].filter(v => d.vlans[v]));
    // a VLAN that spanning tree blocks on a port is missing from that port's last line
    const forwarding = (s, i) => new Set([...active(i)].filter(v => !stpPorts(d, v).ports.some(p => short(p.n) === s && p.sts !== "FWD")));
    return ["Port        Mode             Encapsulation  Status        Native vlan", ...t.map(([s, i]) => `${pad(s, 12)}${pad(i.admin === "trunk" ? "on" : i.admin === "dynamic desirable" ? "desirable" : i.admin === "dynamic auto" ? "auto" : "on", 17)}${pad("802.1q", 15)}${pad("trunking", 14)}${i.native || 1}`), "",
      "Port        Vlans allowed on trunk", ...t.map(([s, i]) => `${pad(s, 12)}${i.allowed ? vlanText(i.allowed) : "1-4094"}`), "",
      "Port        Vlans allowed and active in management domain", ...t.map(([s, i]) => `${pad(s, 12)}${vlanText(active(i))}`), "",
      "Port        Vlans in spanning tree forwarding state and not pruned", ...t.map(([s, i]) => `${pad(s, 12)}${vlanText(forwarding(s, i))}`)];
  }
  // the best route for one address, as show ip route A.B.C.D prints it
  function routeFor(d, ip) {
    const all = [...connected(d), ...installed(d)].filter(r => r.p > 0 && inNet(ip, r.net, p2m(r.p))).sort((a, b) => b.p - a.p);
    const r = all[0]; if (!r) return ["% Network not in table"];
    const dyn = r.code === "O" || r.code === "D", from = r.code === "O" ? nbrRid(d) : r.via;
    const known = r.code === "C" || r.code === "L" ? "connected" : r.code.startsWith("S") ? "static" : r.code === "O" ? `ospf ${d.ospf.pid}` : `eigrp ${d.eigrp ? d.eigrp.as : 100}`;
    if (r.sOut && !r.via) return [`Routing entry for ${r.net}/${r.p}`, `  Known via "static", distance ${r.ad}, metric 0 (connected)`, "  Routing Descriptor Blocks:", `  * directly connected, via ${r.sOut}`, "      Route metric is 0, traffic share count is 1"];
    if (r.code === "C" || r.code === "L") return [`Routing entry for ${r.net}/${r.p}`, `  Known via "${known}", distance 0, metric 0 (connected, via interface)`, "  Routing Descriptor Blocks:", `  * directly connected, via ${r.out}`, "      Route metric is 0, traffic share count is 1"];
    return [`Routing entry for ${r.net}/${r.p}`, `  Known via "${known}", distance ${r.ad}, metric ${r.metric || 0}${r.code === "O" ? ", type intra area" : ""}`, ...(dyn ? [`  Last update from ${r.via} on ${r.out}, 00:12:41 ago`] : []), "  Routing Descriptor Blocks:",
      `  * ${r.via}${dyn ? `, from ${from}, 00:12:41 ago, via ${r.out}` : r.sOut ? `, via ${r.sOut}` : ""}`, `      Route metric is ${r.metric || 0}, traffic share count is 1`];
  }
  const filterMac = (d, f) => { const lines = showMac(d), head = lines.slice(0, 5), body = lines.slice(5, -1).filter(l => l.toLowerCase().includes(f.toLowerCase())); return [...head, ...body, `Total Mac Addresses for this criterion: ${body.length}`]; };
  function switchportOf(d, ifn) {
    const i = d.ifs[ifn.long] || {}, trunk = i.mode === "trunk";
    if (i.routed) return [`Name: ${ifn.short}`, "Switchport: Disabled"];
    return [`Name: ${ifn.short}`, "Switchport: Enabled", `Administrative Mode: ${i.admin === "trunk" ? "trunk" : i.admin && i.admin.startsWith("dynamic") ? i.admin : "static access"}`, `Operational Mode: ${!lineUp(d, ifn.long) ? "down" : trunk ? "trunk" : "static access"}`,
      `Administrative Trunking Encapsulation: ${i.encap || d.model !== 3560 ? "dot1q" : "negotiate"}`, ...(trunk ? ["Operational Trunking Encapsulation: dot1q"] : []),
      `Negotiation of Trunking: ${i.noneg || i.admin === "access" ? "Off" : "On"}`, `Access Mode VLAN: ${i.vlan || 1} (${d.vlans && !d.vlans[i.vlan || 1] ? "Inactive" : vlanName(d, i.vlan || 1)})`, `Trunking Native Mode VLAN: ${i.native || 1} (${(i.native || 1) === 1 ? "default" : vlanName(d, i.native)})`,
      `Voice VLAN: ${i.voice ? i.voice + " (" + vlanName(d, i.voice) + ")" : "none"}`, `Trunking VLANs Enabled: ${i.allowed ? vlanText(i.allowed) : "ALL"}`];
  }
  function showOspfIf(d, only) {
    const xs = ospfIfs(d).filter(x => !only || x.n === only); if (only && !xs.length) return [`%OSPF: OSPF not enabled on ${only}`];
    return xs.flatMap(x => {
      const t = ospfType(x.n, x.i), role = ospfRole(d, x), nb = ospfNbrs(d).filter(y => y.n === x.n).length, seen = ospfNbrsAll(d).filter(y => y.n === x.n).length, h = x.i.hello || 10, dd = x.i.dead || h * 4;
      return [`${x.n} is ${statusOf(d, x.n)}, line protocol is ${yes(lineUp(d, x.n))}`, `  Internet Address ${x.i.ip}/${m2p(x.i.mask)}, Area ${x.area}, Attached via ${x.how}`,
        `  Process ID ${d.ospf.pid}, Router ID ${d.ospf.active}, Network Type ${t}, Cost: ${ospfCost(d, x.n, x.i)}`,
        ...(t === "LOOPBACK" ? ["  Loopback interface is treated as a stub Host"] : [`  Transmit Delay is 1 sec, State ${t === "POINT_TO_POINT" ? "POINT_TO_POINT" : role === "DROTH" ? "DROTHER" : role}${t === "POINT_TO_POINT" ? "" : ", Priority " + (x.i.ospfPri != null ? x.i.ospfPri : 1)}`,
          `  Timer intervals configured, Hello ${h}, Dead ${dd}, Wait ${dd}, Retransmit 5`, ...(d.ospf.passive.includes(x.n) ? ["    No Hellos (Passive interface)"] : []), `  Neighbor Count is ${seen}, Adjacent neighbor count is ${nb}`])];
    });
  }
  function showOspfBrief(d) {
    return ["Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C", ...ospfIfs(d).map(x => { const nb = ospfNbrs(d).filter(y => y.n === x.n).length;
      return `${pad(short(x.n), 13)}${pad(d.ospf.pid, 6)}${pad(x.area, 16)}${pad(x.i.ip + "/" + m2p(x.i.mask), 19)}${pad(ospfCost(d, x.n, x.i), 6)}${pad(ospfRole(d, x), 6)}${nb}/${nb}`; })];
  }
  // HSRP: the higher priority wins (then the higher IP); a router without preempt stays standby until the active one fails
  // the virtual IP must be in the interface's subnet; otherwise the group stays in Init ("wrong subnet for this interface")
  const vipOk = (d, n, vip) => { const i = d.ifs[n] || {}; return !!(i.ip && i.mask && vip && inNet(vip, i.ip, i.mask)); };
  function hsrpState(d, n, g) {
    const me = d.hsrp[n][g], myIp = (d.ifs[n] || {}).ip || "0.0.0.0", pri = me.pri || 100;
    if (!vipOk(d, n, me.vip)) return { active: false, init: true, why: "virtual IP in wrong subnet", peer: { ip: null } };
    // a group on an interface that is down is Init and drops out: the other router takes over (and logs it)
    if (!lineUp(d, n)) return { active: false, init: true, why: "interface down", peer: { ip: null } };
    const peers = d.w.devs.filter(x => x !== d && x.hsrp).flatMap(x => Object.entries(x.hsrp).filter(([pn, gs]) => gs[g] && gs[g].vip === me.vip && vipOk(x, pn, gs[g].vip) && lineUp(x, pn)).map(([pn, gs]) => { const o = gs[g], oip = (x.ifs[pn] || {}).ip, opri = o.pri || 100; return { ip: oip, pri: opri, t: o.t, pre: !!o.pre, better: opri > pri || (opri === pri && ip2n(oip || "0.0.0.0") > ip2n(myIp)) }; }));
    const peer = peers[0];
    if (!peer) return { active: true, peer: { ip: null } };
    const better = pri > peer.pri || (pri === peer.pri && ip2n(myIp) > ip2n(peer.ip || "0.0.0.0"));
    // the router that was in the group first is active; a later one takes over only if it is better and preempts
    return { active: me.t < peer.t ? !(peer.better && peer.pre) : better && !!me.pre, peer };
  }
  // VRRP: the master is elected among the routers whose interface is up with the group's address in its subnet. The
  // address owner (its own interface address) has priority 255. VRRP preempts by default: a better router takes over
  // unless it was set with no vrrp N preempt. Routers are taken in the order they joined, as with HSRP.
  function vrrpState(d, n, g) {
    const me = d.vrrp[n][g], i = d.ifs[n] || {};
    if (!vipOk(d, n, me.vip) || !lineUp(d, n)) return { init: true, master: false, pri: me.vip === i.ip ? 255 : me.pri || 100, peer: null };
    const cands = [];
    for (const x of d.w ? d.w.devs : [d]) for (const [pn, gs] of Object.entries(x.vrrp || {})) {
      const o = gs[g]; if (!o || o.vip !== me.vip || !vipOk(x, pn, o.vip) || !lineUp(x, pn)) continue;
      const ip = x.ifs[pn].ip; cands.push({ x, n: pn, ip, pri: o.vip === ip ? 255 : o.pri || 100, pre: o.pre !== false, t: o.t || 0 });
    }
    cands.sort((a, b) => a.t - b.t);
    const better = (a, b) => a.pri > b.pri || (a.pri === b.pri && ip2n(a.ip) > ip2n(b.ip));
    let m = cands[0];
    for (const c of cands.slice(1)) if ((better(c, m) && c.pre) || c.pri === 255) m = c;
    const mine = cands.find(c => c.x === d && c.n === n);
    return { init: false, master: m === mine, pri: mine.pri, owner: mine.pri === 255, masterIp: m.ip, masterPri: m.pri };
  }
  function showVrrpBrief(d) {
    const head = "Interface          Grp Pri Time  Own Pre State   Master addr     Group addr";
    if (!Object.keys(d.vrrp).length) return [head, "Gi0/1              1   110 3570       Y  Master  192.168.1.1     192.168.1.254"];   // the drill's premise
    return [head, ...Object.entries(d.vrrp).flatMap(([n, gs]) => Object.entries(gs).filter(([, v]) => v.vip).map(([g, v]) => { const st = vrrpState(d, n, g);
      return `${pad(short(n), 19)}${pad(g, 4)}${pad(st.pri, 4)}${pad(Math.round((256 - st.pri) * 1000 / 256 + 3000), 6)}${pad(st.owner ? "Y" : "", 5)}${pad(v.pre === false ? "N" : "Y", 3)}${pad(st.init ? "Init" : st.master ? "Master" : "Backup", 8)}${pad(st.init ? "0.0.0.0" : st.masterIp, 16)}${v.vip}`; }))];
  }
  // show vrrp: each group in full, from the same election as the brief form, as IOS 15 prints it. The master down
  // interval is 3 advertisements plus a skew of (256 - priority) / 256 seconds; a backup shows it with its timer running
  // the last word typed is not an interface here: IOS marks the first character it cannot take, the number of an interface
  // the device lacks (the line's last character) or the start of a word that is no interface at all
  const noSuchIf = (d, isIf) => { const raw = String(d.rawLine).trimEnd(); return [" ".repeat(d.host.length + 1 + (isIf ? raw.length - 1 : raw.search(/\S+$/))) + "^", "% Invalid input detected at '^' marker."]; };
  function showVrrp(d, only) {
    const out = [];
    for (const [n, gs] of Object.entries(d.vrrp)) { if (only && n !== only) continue;
      for (const [g, v] of Object.entries(gs)) { if (!v.vip) continue;
        const st = vrrpState(d, n, g), down = (3 + (256 - st.pri) / 256).toFixed(3);
        out.push(`${n} - Group ${g}`, `  State is ${st.init ? "Init" : st.master ? "Master" : "Backup"}`, `  Virtual IP address is ${v.vip}`,
          `  Virtual MAC address is 0000.5e00.01${(+g).toString(16).padStart(2, "0")}`, "  Advertisement interval is 1.000 sec",
          `  Preemption ${v.pre === false && !st.owner ? "disabled" : "enabled"}`, `  Priority is ${st.pri}`,
          st.init ? "  Master Router is unknown, priority is unknown" : `  Master Router is ${st.masterIp}${st.master ? " (local)" : ""}, priority is ${st.masterPri}`,
          `  Master Advertisement interval is ${st.init ? "unknown" : "1.000 sec"}`,
          `  Master Down interval is ${st.init ? "unknown" : down + " sec" + (st.master ? "" : ` (expires in ${(down - 0.508).toFixed(3)} sec)`)}`);
      } }
    return out;
  }
  // each FHRP group's state on a device, so a change on one router is logged on the others
  const fhrpStates = x => [...Object.entries(x.hsrp || {}).flatMap(([n, gs]) => Object.entries(gs).filter(([, h]) => h.vip).map(([g]) => { const s = hsrpState(x, n, g); return ["HSRP", n, g, s.init ? "Init" : s.active ? "Active" : "Standby"]; })),
    ...Object.entries(x.vrrp || {}).flatMap(([n, gs]) => Object.entries(gs).filter(([, v]) => v.vip).map(([g]) => { const s = vrrpState(x, n, g); return ["VRRP", n, g, s.init ? "Init" : s.master ? "Master" : "Backup"]; }))];
  // the log lines a state change prints: HSRP gives up Active through Speak, VRRP goes straight from Master to Backup
  const fhrpLogs = (kind, n, g, from, to) => from === "Init" && to !== "Init"
    ? (kind === "HSRP" ? [`${now()}: %HSRP-5-STATECHANGE: ${n} Grp ${g} state Speak -> Standby`, ...(to === "Active" ? [`${now()}: %HSRP-5-STATECHANGE: ${n} Grp ${g} state Standby -> Active`] : [])]
      : [`${now()}: %VRRP-6-STATECHANGE: ${n} Grp ${g} state Init -> Backup`, ...(to === "Master" ? [`${now()}: %VRRP-6-STATECHANGE: ${n} Grp ${g} state Backup -> Master`] : [])])
    : kind === "HSRP"
    ? (from === "Active" && to === "Standby" ? [`${now()}: %HSRP-5-STATECHANGE: ${n} Grp ${g} state Active -> Speak`, `${now()}: %HSRP-5-STATECHANGE: ${n} Grp ${g} state Speak -> Standby`] : [`${now()}: %HSRP-5-STATECHANGE: ${n} Grp ${g} state ${from} -> ${to}`])
    : [`${now()}: %VRRP-6-STATECHANGE: ${n} Grp ${g} state ${from} -> ${to}`];
  function showStandbyBrief(d) {
    const head = ["                     P indicates configured to preempt.", "                     |", "Interface   Grp  Pri P State   Active          Standby         Virtual IP"];
    const rows = Object.entries(d.hsrp).flatMap(([n, gs]) => Object.entries(gs).filter(([, h]) => h.vip).map(([g, h]) => { const s = hsrpState(d, n, g);
      return `${pad(short(n), 12)}${pad(g, 5)}${pad(h.pri || 100, 4)}${h.pre ? "P" : " "} ${pad(s.init ? "Init" : s.active ? "Active" : "Standby", 8)}${pad(s.init ? "unknown" : s.active ? "local" : s.peer.ip, 16)}${pad(s.init ? "unknown" : s.active ? s.peer.ip || "unknown" : "local", 16)}${h.vip}`; }));
    return [...head, ...(rows.length ? rows : Object.keys(d.hsrp).length ? [] : ["Gi0/1       1    100   Active  local           192.168.1.3     192.168.1.254"])];
  }
  // show standby: each group in full, worked out from both routers by hsrpState, as IOS 15 prints it
  function showStandby(d, only) {
    const el = t => { const x = Math.max(0, CLOCK - t), f = v => String(v).padStart(2, "0"); return `${f(Math.floor(x / 3600))}:${f(Math.floor(x / 60) % 60)}:${f(x % 60)}`; };
    const out = [];
    for (const [n, gs] of Object.entries(d.hsrp)) { if (only && n !== only) continue;
      for (const [g, h] of Object.entries(gs)) { if (!h.vip) continue;
        const s = hsrpState(d, n, g), v2 = d.hsrpVer[n] === 2, st = s.init ? "Init" : s.active ? "Active" : "Standby";
        const mac = v2 ? `0000.0c9f.f${(+g).toString(16).padStart(3, "0")}` : `0000.0c07.ac${(+g).toString(16).padStart(2, "0")}`;
        const chg = h.chg != null ? h.chg : s.init ? 0 : s.active ? 2 : 1, pri = h.pri || 100, peer = s.peer || {};
        out.push(`${n} - Group ${g}${v2 ? " (version 2)" : ""}`, `  State is ${st}${s.init ? ` (${s.why})` : ""}`,
          `    ${chg} state change${chg === 1 ? "" : "s"}, last state change ${chg && h.at != null ? el(h.at) : chg ? "00:00:31" : "never"}`,
          `  Virtual IP address is ${h.vip}`,
          `  Active virtual MAC address is ${s.init && !peer.ip ? "unknown" : mac} (MAC ${s.active ? "In Use" : "Not In Use"})`,
          `    Local virtual MAC address is ${mac} (v${v2 ? 2 : 1} default)`,
          `  Hello time 3 sec, hold time 10 sec`, ...(s.init ? [] : [`    Next hello sent in ${(1 + (+g % 2) + 0.536).toFixed(3)} secs`]),
          `  Preemption ${h.pre ? "enabled" : "disabled"}`,
          `  Active router is ${s.init ? "unknown" : s.active ? "local" : `${peer.ip}, priority ${peer.pri} (expires in 8.928 sec)`}`,
          `  Standby router is ${s.init ? "unknown" : s.active ? (peer.ip ? `${peer.ip}, priority ${peer.pri} (expires in 9.472 sec)` : "unknown") : "local"}`,
          `  Priority ${pri} (${h.pri ? "configured" : "default"} ${pri})`,
          `  Group name is "hsrp-${short(n)}-${g}" (default)`);
      } }
    return out;
  }
  function showV6Brief(d) {
    return Object.keys(d.ifs).flatMap(n => [`${pad(n, 23)}[${!d.ifs[n].up ? "administratively down/down" : lineUp(d, n) ? "up/up" : "down/down"}]`,
      ...(v6on(d, n) ? [`    ${llOf(d, n)}`, ...v6globals(d, n).map(a => `    ${a.a}`)] : ["    unassigned"])]);
  }
  function showV6If(d, n) {
    const i = d.ifs[n]; if (!i) return null;
    const head = `${n} is ${statusOf(d, n)}, line protocol is ${yes(lineUp(d, n))}`;
    if (!v6on(d, n)) return [head, "  IPv6 is not enabled"];
    const gl = v6globals(d, n), ll = llOf(d, n);
    const groups = ["FF02::1", ...(d.v6routing ? ["FF02::2"] : []), ...new Set([ll, ...gl.map(a => a.a)].map(a => { const g = v6expand(a); return v6text([0xff02, 0, 0, 0, 0, 1, 0xff00 | (g[6] & 0xff), g[7]]); }))];
    return [head, `  IPv6 is enabled, link-local address is ${ll}`, "  No Virtual link-local address(es):", "  Global unicast address(es):", ...gl.map(a => `    ${a.a}, subnet is ${v6net(a.a, a.p)}/${a.p}${a.eui ? " [EUI]" : ""}`),
      "  Joined group address(es):", ...groups.map(g => `    ${g}`), "  MTU is 1500 bytes"];
  }
  // show ipv6 route as IOS 15 prints it: every entry in address order (::/0 first, FF00::/8 last), each in two lines; for
  // one prefix only the routes with the lowest AD are installed, so a floating static stays out until it is needed. The
  // entry count is the whole table's, also when only the static routes are listed.
  // OSPFv3: a neighbor on a link where both ends run ipv6 ospf in the same area, with IPv6 on, the link up, neither
  // end passive, and different router IDs. A lab without R2 assumes a matching neighbor (as peerOspf does for OSPFv2).
  const ospf3Rid = x => (x.ospf3 && x.ospf3.rid) || (x.ospf && (x.ospf.rid || x.ospf.active)) || bestRid(x);
  function ospf3Nbrs(d) {
    if (d.kind !== "router" || !d.ospf3 || d.v6routing === false) return [];
    const out = [];
    for (const [n, i] of Object.entries(d.ifs)) {
      if (i.ospf3Area == null || !nbrFacing(d, n) || !lineUp(d, n) || d.ospf3.passive.includes(n) || !v6on(d, n)) continue;
      const pe = peerEnd(d, n);
      if (!pe) { out.push({ n, rid: d.n === 1 ? "2.2.2.2" : "1.1.1.1", peer: null }); continue; }
      const p = pe.dev;
      if (p.kind !== "router" || !p.ospf3 || p.v6routing === false || pe.i.ospf3Area == null || String(pe.i.ospf3Area) !== String(i.ospf3Area) || p.ospf3.passive.includes(pe.n) || !v6on(p, pe.n)) continue;
      if (ospf3Rid(p) === ospf3Rid(d)) continue;
      out.push({ n, rid: ospf3Rid(p), peer: p, pn: pe.n });
    }
    return out;
  }
  function showV6Route(d, only) {
    const key = (net, p) => v6expand(v6net(net, p)).map(x => x.toString(16).padStart(4, "0")).join("") + String(p).padStart(3, "0");
    const all = [], best = {};
    for (const r of d.v6routes || []) { const k = v6net(r.net, r.p) + "/" + r.p, ad = r.ad || 1; if (!best[k] || ad < best[k]) best[k] = ad; }
    for (const r of d.v6routes || []) { const k = v6net(r.net, r.p) + "/" + r.p, ad = r.ad || 1; if (ad !== best[k]) continue;
      all.push({ code: "S", k: r.p === 0 ? "0" : key(r.net, r.p), rows: [`S   ${v6net(r.net, r.p)}/${r.p} [${ad}/0]`, `     via ${r.via ? v6(r.via) + (r.out ? ", " + r.out : "") : r.out + ", directly connected"}`] }); }
    for (const n of Object.keys(d.ifs)) if (lineUp(d, n)) for (const a of v6globals(d, n)) {
      all.push({ code: "C", k: key(a.a, a.p), rows: [`C   ${v6net(a.a, a.p)}/${a.p} [0/0]`, `     via ${n}, directly connected`] });
      all.push({ code: "L", k: key(a.a, 128), rows: [`L   ${a.a}/128 [0/0]`, `     via ${n}, receive`] });
    }
    // OSPFv3 routes: each neighbor's other OSPFv3 prefixes, via its link-local address (a prefix this router has connected is not learned)
    const mine = new Set(Object.keys(d.ifs).filter(n => lineUp(d, n)).flatMap(n => v6globals(d, n).map(a => key(a.a, a.p))));
    for (const nb of ospf3Nbrs(d)) {
      const learned = nb.peer ? Object.entries(nb.peer.ifs).filter(([pn, pi]) => pi.ospf3Area != null && pn !== nb.pn && lineUp(nb.peer, pn)).flatMap(([pn]) => v6globals(nb.peer, pn))
        : [{ a: "2001:db8:0:2::", p: 64 }];   // the assumed neighbor's LAN
      const via = nb.peer ? llOf(nb.peer, nb.pn) : "FE80::2";
      for (const a of learned) { const k = key(a.a, a.p); if (mine.has(k) || all.some(x => x.k === k)) continue; all.push({ code: "O", k, rows: [`O   ${v6net(a.a, a.p)}/${a.p} [110/2]`, `     via ${via}, ${nb.n}`] }); }
    }
    all.push({ k: "z", rows: ["L   FF00::/8 [0/0]", "     via Null0, receive"] });
    all.sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : 0);
    return [`IPv6 Routing Table - default - ${all.length} entries`,
      "Codes: C - Connected, L - Local, S - Static, U - Per-user Static route", "       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1",
      "       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP", "       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination",
      "       NDr - Redirect, O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1", "       OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1, ON2 - OSPF NSSA ext 2", "       a - Application",
      ...all.filter(x => !only || x.code === only).flatMap(x => x.rows)];
  }
  function showAcls(d) {
    const names = Object.keys(d.acls || {}).sort((a, b) => /^\d+$/.test(a) && /^\d+$/.test(b) ? a - b : /^\d+$/.test(a) ? -1 : /^\d+$/.test(b) ? 1 : 0);
    return names.flatMap(nm => { const a = d.acls[nm]; return [`${a.type} IP access list ${nm}`, ...a.lines.filter(l => !l.remark).map(l => `    ${l.seq} ${l.text}${l.hits ? ` (${l.hits} match${l.hits > 1 ? "es" : ""})` : ""}`)]; });
  }
  function showNatTrans(d) {
    const head = "Pro Inside global      Inside local       Outside local      Outside global";
    if (!d.nat || d.nat.seed) return [head, "tcp 203.0.113.1:1024   192.168.1.10:51544 8.8.8.8:443        8.8.8.8:443", "--- 203.0.113.5        192.168.1.20       ---                ---"];   // PAT through pool PUBLIC, and one static entry
    const rows = d.nat.statics.map(s => `${pad("---", 4)}${pad(s.global, 19)}${pad(s.local, 19)}${pad("---", 19)}---`);
    const outside = Object.entries(d.ifs).filter(([, i]) => i.nat === "outside").map(([n]) => n), inside = Object.values(d.ifs).filter(i => i.nat === "inside" && i.ip);
    for (const r of d.nat.rules) {
      const host = aclHost(d, r.acl); if (!host) continue;
      if (!(r.iface ? outside.includes(r.iface) : outside.length) || !inside.some(i => inNet(host, i.ip, i.mask))) continue;
      const g = r.pool ? poolFirst(d.nat.pools[r.pool]) : ((d.ifs[r.iface] || {}).ip || "203.0.113.2");
      rows.push(r.overload || r.iface ? `${"icmp "}${pad(g + ":1", 19)}${pad(host + ":1", 19)}${pad("8.8.8.8:1", 19)}8.8.8.8:1` : `${pad("---", 4)}${pad(g, 19)}${pad(host, 19)}${pad("---", 19)}---`);
    }
    return [head, ...rows];
  }
  // the first inside host an ACL matches (a sample of the traffic that triggers a translation)
  function aclHost(d, name) { const a = (d.acls || {})[name]; const l = a && a.lines.find(x => /^permit/.test(x.text)); if (!l) return null; const m = l.text.match(/(\d+\.\d+\.\d+\.\d+)/); return m ? n2ip(ip2n(m[1]) + 10) : "192.168.1.10"; }
  function poolFirst(p) { if (!p) return "0.0.0.0"; const mask = p.mask || p2m(p.plen || 24), s = ip2n(p.start); return n2ip(((s & ip2n(mask)) >>> 0) === s ? s + 1 : s); }
  function showNatStats(d) {
    if (!d.nat || d.nat.seed) return ["Total active translations: 2 (1 static, 1 dynamic; 1 extended)", "Outside interfaces:", "  GigabitEthernet0/0", "Inside interfaces:", "  GigabitEthernet0/1", "Hits: 1290  Misses: 14", "Dynamic mappings:", "-- Inside Source",
      "[Id: 1] access-list 1 pool PUBLIC overload refcount 1", " pool PUBLIC: netmask 255.255.255.248", "\tstart 203.0.113.1 end 203.0.113.4", "\ttype generic, total addresses 4, allocated 1 (25%), misses 0"];
    const tr = showNatTrans(d).length - 1, st = d.nat.statics.length, ext = d.nat.rules.filter(r => r.overload || r.iface).length;
    const ins = Object.entries(d.ifs).filter(([, i]) => i.nat === "inside").map(([n]) => "  " + n), outs = Object.entries(d.ifs).filter(([, i]) => i.nat === "outside").map(([n]) => "  " + n);
    const maps = d.nat.rules.flatMap((r, k) => { const p = r.pool && d.nat.pools[r.pool]; if (!p) return [`[Id: ${k + 1}] access-list ${r.acl} interface ${r.iface}${r.overload ? " overload" : ""} refcount 1`];
      const mask = p.mask || p2m(p.plen), total = ip2n(p.end) - ip2n(p.start) + 1;
      return [`[Id: ${k + 1}] access-list ${r.acl} pool ${r.pool}${r.overload ? " overload" : ""} refcount 1`, ` pool ${r.pool}: netmask ${mask}`, `\tstart ${p.start} end ${p.end}`, `\ttype generic, total addresses ${total}, allocated 1 (${Math.round(100 / total)}%), misses 0`]; });
    return [`Total active translations: ${tr} (${st} static, ${tr - st} dynamic; ${ext} extended)`, "Outside interfaces:", ...outs, "Inside interfaces:", ...ins, `Hits: ${7 * (tr - st)}  Misses: ${tr - st}`, ...(maps.length ? ["Dynamic mappings:", "-- Inside Source", ...maps] : [])];
  }
  function showPortSec(d) {
    const ps = Object.entries(d.ifs).filter(([, i]) => i.ps);
    return ["Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action", "                (Count)       (Count)          (Count)", "---------------------------------------------------------------------------",
      ...ps.map(([n, i]) => `${lpad(short(n), 11)}${lpad(i.ps.max, 15)}${lpad(i.proto ? 1 : 0, 13)}${lpad(0, 19)}${lpad(i.ps.viol[0].toUpperCase() + i.ps.viol.slice(1), 18)}`),
      "---------------------------------------------------------------------------", `Total Addresses in System (excluding one mac per port)     : 0`, "Max Addresses limit in System (excluding one mac per port) : 4096"];
  }
  // the host on an access port: its MAC, as the MAC address table has it (PC on Fa0/5 is 0050.7966.6805)
  const hostMac = (d, n) => "0050.7966.68" + String(Object.keys(d.ifs).indexOf(n) + 1).padStart(2, "0");
  // a violation: the host's MAC is not one the port allows (the allowed list is full of other MACs). shutdown err
  // disables the port; restrict drops, logs and counts; protect drops silently
  function psCheck(d, n) {
    const i = d.ifs[n], p = i.ps; if (!p || !p.on || i.err || !i.up || !i.proto || i.mode !== "access") return [];
    const mac = hostMac(d, n), macs = p.macs || [];
    if (macs.includes(mac) || macs.length < p.max) return [];
    p.count = (p.count || 0) + 1; p.last = mac;
    const viol = () => `${now()}: %PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${mac} on port ${n}.`;
    if (p.viol === "protect") { p.count--; return []; }
    if (p.viol === "restrict") return [viol()];
    i.err = "psecure-violation";
    // in time order, as IOS logs them: the err disable, then the violation, then the link going down
    const first = `${now()}: %PM-4-ERR_DISABLE: psecure-violation error detected on ${short(n)}, putting ${short(n)} in err-disable state`;
    return [first, viol(),
      `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to down`, `${now()}: %LINK-3-UPDOWN: Interface ${n}, changed state to down`];
  }
  function showPortSecIf(d, n) {
    const i = d.ifs[n] || {}, p = i.ps;
    if (!p) return ["Port Security              : Disabled", "Port Status                : Secure-down", "Violation Mode             : Shutdown", "Aging Time                 : 0 mins", "Aging Type                 : Absolute", "SecureStatic Address Aging : Disabled", "Maximum MAC Addresses      : 1", "Total MAC Addresses        : 0", "Configured MAC Addresses   : 0", "Sticky MAC Addresses       : 0", "Last Source Address:Vlan   : 0000.0000.0000:0", "Security Violation Count   : 0"];
    const on = i.up && i.proto;
    return ["Port Security              : Enabled", `Port Status                : ${i.err ? "Secure-shutdown" : on ? "Secure-up" : "Secure-down"}`, `Violation Mode             : ${p.viol[0].toUpperCase() + p.viol.slice(1)}`, `Aging Time                 : ${p.aging || 0} mins`, "Aging Type                 : Absolute", "SecureStatic Address Aging : Disabled",
      `Maximum MAC Addresses      : ${p.max}`, `Total MAC Addresses        : ${(p.macs || []).length || (on && !i.err ? 1 : 0)}`, `Configured MAC Addresses   : ${(p.macs || []).length}`, `Sticky MAC Addresses       : ${on && !i.err && p.sticky && !(p.macs || []).length ? 1 : 0}`, `Last Source Address:Vlan   : ${on || p.last ? hostMac(d, n) + ":" + (i.vlan || 1) : "0000.0000.0000:0"}`, `Security Violation Count   : ${p.count || 0}`];
  }
  // show ip dhcp snooping, as IOS 15.0 prints it: the VLANs, option 82 and its checks, then the trusted or rate limited ports
  function showSnoop(d) {
    const s = d.snoop, seed = !s || s.seed, on = seed || s.on, vlans = seed ? [10, 20] : s.vlans, opt82 = seed ? true : s.opt82;
    const rows = seed ? ["GigabitEthernet0/1         yes        yes             unlimited", "FastEthernet0/1            no         no              15"]
      : Object.entries(d.ifs).filter(([, i]) => i.snoopTrust || i.snoopRate).map(([n, i]) => `${pad(n, 27)}${pad(i.snoopTrust ? "yes" : "no", 11)}${pad(i.snoopTrust ? "yes" : "no", 16)}${i.snoopRate || "unlimited"}`);
    const live = vlans.filter(v => on && (!d.vlans || d.vlans[v]));
    return [`Switch DHCP snooping is ${on ? "enabled" : "disabled"}`, "DHCP snooping is configured on following VLANs:", vlans.length ? vlanText(new Set(vlans)) : "none",
      "DHCP snooping is operational on following VLANs:", live.length ? vlanText(new Set(live)) : "none", "DHCP snooping is configured on the following L3 Interfaces:", "",
      `Insertion of option 82 is ${opt82 ? "enabled" : "disabled"}`, "   circuit-id default format: vlan-mod-port", `   remote-id: ${bridgeMac(d)} (MAC)`,
      "Option 82 on untrusted port is not allowed", "Verification of hwaddr field is enabled", "Verification of giaddr field is enabled",
      "DHCP snooping trust/rate is configured on the following Interfaces:", "",
      "Interface                  Trusted    Allow option    Rate limit (pps)", "-----------------------    -------    ------------    ----------------", ...rows];
  }

  function showSnoopBinding(d) {
    const s = d.snoop, vl = s && !s.seed ? s.vlans : [10];
    const b = Object.entries(d.ifs).filter(([n, i]) => /^Fast/.test(n) && i.mode === "access" && vl.includes(i.vlan) && i.up && i.proto && !i.snoopTrust).slice(0, 4)
      .map(([n, i], k) => `${pad("00:50:79:66:68:" + String(k + 1).padStart(2, "0"), 20)}${pad(`192.168.${i.vlan}.${11 + k}`, 17)}${pad(86112 - k * 14, 12)}${pad("dhcp-snooping", 15)}${pad(i.vlan, 6)}${n}`);
    return ["MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface", "------------------  ---------------  ----------  -------------  ----  --------------------", ...b, `Total number of bindings: ${b.length}`];
  }
  function showDai(d, only) {
    const a = d.dai, vl = a && !a.seed ? a.vlans : [10], val = a && !a.seed ? a.validate : [];
    const vs = only ? [+only] : vl;
    return [`Source Mac Validation      : ${val.includes("src-mac") ? "Enabled" : "Disabled"}`, `Destination Mac Validation : ${val.includes("dst-mac") ? "Enabled" : "Disabled"}`, `IP Address Validation      : ${val.includes("ip") ? "Enabled" : "Disabled"}`, "",
      " Vlan     Configuration    Operation   ACL Match          Static ACL", " ----     -------------    ---------   ---------          ----------", ...vs.map(v => `${lpad(v, 5)}     ${pad(vl.includes(v) ? "Enabled" : "Disabled", 17)}${vl.includes(v) ? "Active" : "Inactive"}`), "",
      " Vlan     ACL Logging      DHCP Logging      Probe Logging", " ----     -----------      ------------      -------------", ...vs.map(v => `${lpad(v, 5)}     Deny             Deny              Off`),
      ...(only ? [] : ["", ...daiStats(d, vs)])];
  }
  const daiStats = (d, vs) => [" Vlan      Forwarded        Dropped     DHCP Drops      ACL Drops", " ----      ---------        -------     ----------      ---------", ...vs.map(v => { const on = !d.dai || d.dai.seed || d.dai.vlans.includes(v); return `${lpad(v, 5)}${lpad(on ? 211 : 0, 15)}${lpad(on ? 3 : 0, 15)}${lpad(on ? 3 : 0, 15)}${lpad(0, 15)}`; })];
  // every switch port: trusted ports have no rate limit; untrusted ones 15 packets per second, burst interval 1 second
  // show storm-control: each port with a level for that traffic type, its state and the thresholds (no storm here, so Forwarding)
  function showStorm(d, only, type) {
    const ty = String(type || "broadcast").toLowerCase(), want = only && ifName(only) ? ifName(only).long : null;
    const rows = Object.entries(d.ifs).filter(([n, i]) => (!want || n === want) && i.storm && i.storm[ty]).map(([n, i]) => `${pad(short(n), 11)}${pad("Forwarding", 15)}${["up", "down"].map(k => lpad(i.storm[ty].unit ? `${i.storm[ty][k]} ${i.storm[ty].unit}` : i.storm[ty][k].toFixed(2) + "%", 11)).join("  ")}  ${lpad(i.storm[ty].unit ? "0 " + i.storm[ty].unit : "0.00%", 10)}`);
    if (want && !rows.length) rows.push(`${pad(short(want), 11)}${pad("inactive", 15)}${lpad("100.00%", 11)}  ${lpad("100.00%", 11)}  ${lpad("0.00%", 10)}`);
    return ["Interface  Filter State   Upper        Lower        Current", "---------  -------------  -----------  -----------  ----------", ...rows];
  }
  function showRag(d, name) {
    const pol = (d.raguard || {})[name]; if (!pol) return [`Policy ${name} not found`];
    const on = Object.entries(d.ifs).filter(([, i]) => i.raguard === name).map(([n]) => `${pad(short(n), 21)}PORT  ${pad(name, 21)}RA guard       vlan all`);
    return [`RA guard policy ${name} configuration:`, `  device-role ${pol.role}`, ...(on.length ? [`Policy ${name} is applied on the following targets:`, "Target               Type  Policy               Feature        Target range", ...on] : [])];
  }
  function showSpan(d, k) {
    const sn = (d.span || {})[k]; if (!sn) return [`No SPAN configuration is present in the system.`];
    const by = dir => sn.src.filter(x => x.dir === dir).map(x => x.n).join(",");
    return [`Session ${k}`, "---------", "Type                   : Local Session", "Source Ports           :", ...["both", "rx", "tx"].filter(by).map(dir => `    ${pad(dir === "both" ? "Both" : dir.toUpperCase(), 19)}: ${by(dir)}`),
      `Destination Ports      : ${sn.dst || ""}`, ...(sn.dst ? ["    Encapsulation      : Native", "          Ingress      : Disabled"] : [])];
  }
  const hasPoe = d => d.kind === "switch" && (d.poe || d.model === 3560);
  const poePorts = d => Object.keys(d.ifs).filter(n => /^FastEthernet0\/\d+$/.test(n));
  // a powered device: the phone on Fa0/1, if its port gives power and is not shut down
  const poeDevice = (d, n) => n === "FastEthernet0/1" ? { name: "IP Phone 7960", w: 6.3, cls: "n/a" } : null;
  const poeOn = (d, n) => { const i = d.ifs[n]; return !!poeDevice(d, n) && i.up && (i.poeAdmin || "auto") !== "never"; };
  function showPoe(d, only) {
    const want = only && ifName(only) ? ifName(only).long : null, ports = poePorts(d).filter(n => !want || n === want);
    if (want && !ports.length) return [" ".repeat(18) + "^", "% Invalid input detected at '^' marker."];
    const used = poePorts(d).filter(n => poeOn(d, n)).reduce((t, n) => t + poeDevice(d, n).w, 0), total = 370;
    const row = n => { const i = d.ifs[n], on = poeOn(d, n), pd = poeDevice(d, n), adm = (i.poeAdmin || "auto") === "never" ? "off" : (i.poeAdmin || "auto");
      return `${pad(short(n), 10)}${pad(adm, 7)}${pad(on ? "on" : "off", 11)}${pad(on ? pd.w.toFixed(1) : "0.0", 8)}${pad(on ? pd.name : "n/a", 20)}${pad(on ? pd.cls : "n/a", 6)}15.4`; };
    return [...(want ? [] : [`Available:${total.toFixed(1)}(w)  Used:${used.toFixed(1)}(w)  Remaining:${(total - used).toFixed(1)}(w)`, ""]),
      "Interface Admin  Oper       Power   Device              Class Max", "                            (Watts)", "--------- ------ ---------- ------- ------------------- ----- ----", ...ports.map(row)];
  }
  function showDaiIfs(d) {
    return [" Interface        Trust State     Rate (pps)    Burst Interval", " ---------------  -----------     ----------    --------------",
      ...Object.entries(d.ifs).filter(([n, i]) => /^(Fast|Gigabit)/.test(n) && !i.routed).map(([n, i]) => ` ${pad(short(n), 17)}${pad(i.daiTrust ? "Trusted" : "Untrusted", 16)}${lpad(i.daiTrust ? "None" : (i.daiRate || 15), 10)}${lpad(i.daiTrust ? "N/A" : 1, 18)}`)];
  }
  // the DHCP server's leases: the first free address of each pool (a PC), plus any device in the drill that leased one
  function leasesOf(d) {
    const out = [];
    for (const name of d.dhcp.order) { const p = d.dhcp.pools[name]; if (!p.net) continue;
      const ifc = Object.entries(d.ifs).find(([n, i]) => i.ip && inNet(p.net, i.ip, i.mask)), via = ifc ? ifc[0] : "Unknown";
      const a = nextFree(d, p, []); if (a) out.push([a, "0100.5079.6668.10", via]);
      for (const l of d.w.leases.filter(x => x.server === d && x.pool === name)) out.push([l.ip, l.cid, via]); }
    return out;
  }
  function nextFree(d, p, taken) {
    const net = ip2n(p.net), size = 2 ** (32 - m2p(p.mask));
    for (let k = 1; k < size - 1; k++) { const ip = n2ip(net + k); if (d.dhcp.excl.some(([a, b]) => ip2n(ip) >= ip2n(a) && ip2n(ip) <= ip2n(b || a))) continue; if (p.gw === ip || taken.includes(ip)) continue; return ip; }
    return null;
  }
  // show ip protocols, for OSPF as IOS 15 prints it: the router ID, the areas, how each network is enabled, the passive
  // interfaces, and the neighbors routes are learned from
  function showIpProtocols(d) {
    const out = ["*** IP Routing is NSF aware ***", ""];
    if (d.kind !== "router" || !d.ospf || !d.ospf.on) return out;
    const ifs = ospfIfs(d), areas = [...new Set(ifs.map(x => String(x.area)))], byIf = ifs.filter(x => x.how === "Interface Enable");
    out.push(`Routing Protocol is "ospf ${d.ospf.pid}"`, "  Outgoing update filter list for all interfaces is not set", "  Incoming update filter list for all interfaces is not set",
      ...(d.ospf.def ? ["  It is an autonomous system boundary router", " Redistributing External Routes from,"] : []),
      `  Router ID ${d.ospf.active || d.ospf.rid || bestRid(d)}`, `  Number of areas in this router is ${areas.length}. ${areas.length} normal 0 stub 0 nssa`, "  Maximum path: 4",
      "  Routing for Networks:", ...d.ospf.nets.map(x => `    ${x.net} ${x.wc} area ${x.area}`),
      ...areas.flatMap(a => { const l = byIf.filter(x => String(x.area) === a); return l.length ? [`  Routing on Interfaces Configured Explicitly (Area ${a}):`, ...l.map(x => `    ${x.n}`)] : []; }),
      ...(d.ospf.passive.length ? ["  Passive Interface(s):", ...d.ospf.passive.map(n => `    ${n}`)] : []),
      "  Routing Information Sources:", "    Gateway         Distance      Last Update", ...ospfNbrs(d).map(x => `    ${pad(x.rid, 16)}${lpad(110, 8)}      00:12:41`),
      "  Distance: (default is 110)", "");
    return out;
  }
  // show ip dhcp pool: each pool's size, its leases and the next address it will offer
  function showDhcpPool(d) {
    return d.dhcp.order.filter(nm => d.dhcp.pools[nm].net).flatMap(nm => {
      const p = d.dhcp.pools[nm], net = ip2n(p.net), size = 2 ** (32 - m2p(p.mask)) - 2, first = nextFree(d, p, []);
      const leased = [...(first ? [first] : []), ...d.w.leases.filter(x => x.server === d && x.pool === nm).map(l => l.ip)];
      const nextIp = nextFree(d, p, leased) || "0.0.0.0";
      return [`Pool ${nm} :`, " Utilization mark (high/low)    : 100 / 0", " Subnet size (first/next)       : 0 / 0", ` Total addresses                : ${size}`, ` Leased addresses               : ${leased.length}`,
        " Pending event                  : none", " 1 subnet is currently in the pool :", " Current index        IP address range                    Leased addresses",
        ` ${pad(nextIp, 21)}${pad(n2ip(net + 1), 17)}- ${pad(n2ip(net + size), 18)}${leased.length}`];
    });
  }
  function showDhcpBinding(d) {
    const ls = d.dhcp.order.length ? leasesOf(d) : [["192.168.1.10", "0100.5079.6668.10", "GigabitEthernet0/1"], ["192.168.1.11", "0100.5079.6668.11", "GigabitEthernet0/1"]];
    return ["Bindings from all pools not associated with VRF:", "IP address      Client-ID/              Lease expiration        Type       State      Interface", "                Hardware address/", "                User name", ...ls.map(([ip, cid, n]) => `${pad(ip, 16)}${pad(cid, 24)}${pad("Dec 22 2026 10:01 AM", 24)}${pad("Automatic", 11)}${pad("Active", 11)}${n}`)];
  }
  function showHosts(d) {
    return [d.domain ? `Default domain is ${d.domain}` : "Default domain is not set", `Name/address lookup uses ${d.lookup === false ? "static mappings" : "domain service"}`, `Name servers are ${d.ns.length ? d.ns.join(", ") : "255.255.255.255"}`, "",
      "Codes: UN - unknown, EX - expired, OK - OK, ?? - revalidate", "       temp - temporary, perm - permanent", "       NA - Not Applicable None - Not defined", "",
      "Host                      Port  Flags      Age Type   Address(es)", ...Object.entries(d.hosts).map(([h, ip]) => `${pad(h, 26)}${pad("None", 6)}${pad("(perm, OK)", 11)}${pad(0, 4)}${pad("IP", 7)}${ip}`)];
  }
  // NTP: a server's stratum plus one. A server the drill does not configure is stratum 2; another device in the drill that
  // serves time has the stratum it works out itself; ntp master alone serves its own clock at the stratum given.
  function ntpStratum(d, seen) {
    seen = seen || new Set(); if (seen.has(d)) return 16; seen.add(d);
    const n = d.ntp; if (!n) return 16;
    const viaServer = n.servers.length ? Math.min(...n.servers.map(s => { const other = ntpServerDev(d, s); return other ? ntpStratum(other, seen) : 2; })) + 1 : 16;
    return Math.min(viaServer, n.master != null ? n.master : 16);
  }
  function ntpServerDev(d, s) {
    const owner = d.w.devs.find(x => x !== d && x.ifs && Object.values(x.ifs).some(i => i.ip === s)); if (owner) return owner;
    const masters = d.w.devs.filter(x => x !== d && x.ntp && x.ntp.master != null); return masters.length === 1 ? masters[0] : null;
  }
  function showNtpStatus(d) {
    const n = d.ntp; if (!n || (n.seed && !n.servers.length && n.master == null)) return ["Clock is synchronized, stratum 3, reference is 10.0.0.1", "nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**24"];
    if (!n.servers.length && n.master == null) return ["%NTP is not enabled."];
    const st = ntpStratum(d), ref = n.servers.length && (st < (n.master != null ? n.master : 16) || n.master == null) ? n.servers[0] : "127.127.1.1";
    return [`Clock is synchronized, stratum ${st}, reference is ${ref}`, "nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**24"];
  }
  function showNtpAssoc(d) {
    const n = d.ntp, head = "  address         ref clock       st   when   poll reach  delay  offset   disp", foot = " * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured";
    if (!n || (n.seed && !n.servers.length && n.master == null)) return [head, "*~10.0.0.1        192.0.2.10       2     36     64   377  1.012  -0.204  0.951", foot];
    const mySt = ntpStratum(d), peer = n.servers.length && (mySt < (n.master != null ? n.master : 16) || n.master == null) ? n.servers[0] : "127.127.1.1";
    const rows = n.servers.map(s => { const o = ntpServerDev(d, s), st = o ? ntpStratum(o) : 2, ref = o ? (o.ntp.servers.length && ntpStratum(o) <= (o.ntp.master != null ? o.ntp.master : 16) ? o.ntp.servers[0] : ".LOCL.") : ".GPS.";
      return `${s === peer ? "*" : "+"}~${pad(s, 16)}${pad(ref, 16)}${lpad(st, 2)}     36     64   377  1.012  -0.204  0.951`; });
    if (n.master != null) rows.push(`${peer === "127.127.1.1" ? "*" : " "}~${pad("127.127.1.1", 16)}${pad(".LOCL.", 16)}${lpad(n.master - 1, 2)}     12     16   377  0.000   0.000  0.240`);
    return [head, ...rows, foot];
  }
  function showLogging(d) {
    const l = d.log;
    return ["Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)", "",
      `    Console logging: level ${l.console}, 34 messages logged, xml disabled,`, "                     filtering disabled", "    Monitor logging: level debugging, 0 messages logged, xml disabled,",
      l.buffered ? `    Buffer logging:  level ${l.buffered.level}, 20 messages logged, xml disabled,` : "    Buffer logging:  disabled, xml disabled,",
      `    Trap logging: level ${l.trap}, 25 message lines logged`, ...l.hosts.flatMap(h => [`        Logging to ${h}  (udp port 514, audit disabled,`, "              link up),", "              1 message lines logged,"]),
      ...(l.buffered ? ["", `Log Buffer (${l.buffered.size} bytes):`, "*Dec 21 10:01:12.441: %LINK-3-UPDOWN: Interface GigabitEthernet0/1, changed state to up", "*Dec 21 10:01:13.441: %LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/1, changed state to up", "*Dec 21 10:05:40.112: %SYS-5-CONFIG_I: Configured from console by console"] : [])];
  }
  function showPolicy(d, n) {
    const i = d.ifs[n] || {}, bw = bwOf(n);
    const pm = i.policy && d.qos.pmaps[i.policy.name];
    if (!pm) { if (d.qos.seed && n === "GigabitEthernet0/0") return [` ${n}`, "", "  Service-policy output: WAN-OUT", "", "    Class-map: VOICE (match-any)", "      1543 packets, 246880 bytes", "      Match: dscp ef (46)", `      Priority: 20% (${bw * 0.2} kbps), burst bytes 50000, b/w exceed drops: 0`, "", "    Class-map: class-default (match-any)", "      8811 packets, 5012332 bytes", "      Queueing", "      Fair-queue: per-flow queue limit 16 packets"]; return [` ${n}`, "", "  no service policy configured"]; }
    const out = [` ${n}`, "", `  Service-policy ${i.policy.dir}: ${i.policy.name}`];
    for (const c of pm.classes) {
      const cm = d.qos.cmaps[c.name] || { type: "match-any", match: c.name === "class-default" ? "any" : "" };
      out.push("", `    Class-map: ${c.name} (${c.name === "class-default" ? "match-any" : cm.type})`, "      0 packets, 0 bytes", `      Match: ${c.name === "class-default" ? "any" : cm.match.replace(/^dscp ef$/i, "dscp ef (46)")}`);
      for (const a of c.actions) { const pm2 = a.match(/^priority percent (\d+)/i), pk = a.match(/^priority (\d+)/i), bwp = a.match(/^bandwidth percent (\d+)/i);
        if (pm2) out.push(`      Priority: ${pm2[1]}% (${bw * pm2[1] / 100} kbps), burst bytes ${Math.round(bw * pm2[1] / 100 * 25)}, b/w exceed drops: 0`);
        else if (pk) out.push(`      Priority: ${pk[1]} kbps, burst bytes ${pk[1] * 25}, b/w exceed drops: 0`);
        else if (bwp) out.push("      Queueing", `      bandwidth ${bwp[1]}% (${bw * bwp[1] / 100} kbps)`);
        else if (/^fair-queue/i.test(a)) out.push("      Queueing", "      Fair-queue: per-flow queue limit 16 packets"); else out.push(`      ${a}`); }
    }
    return out;
  }
  // each member's state, as IOS decides it. The far end is SW2's same port when SW2 is in the lab, else a switch set up to
  // match. LACP forms if at least one end is active, PAgP if at least one is desirable, on only with on; a negotiating
  // end facing a different protocol, or on, stands alone (I), while an on end bundles blindly. A member whose settings
  // differ from the first member's is suspended (s); a member whose link is down is D.
  const bpduIn = (d, n) => d.kind === "switch" && (d.up || []).includes(n) && !!d.ifs[n] && d.ifs[n].up && d.ifs[n].proto && !d.ifs[n].routed;
  const guarded = (d, n) => { const i = d.ifs[n]; return !!i && (i.bpduguard || (d.stp && d.stp.bpduDefault && (i.portfast || (d.stp.pfDefault && i.mode !== "trunk")))); };
  function tripBpdu(d, n) {
    const i = d.ifs[n]; if (i.err || !guarded(d, n) || !bpduIn(d, n)) return [];
    i.err = "bpduguard";
    return [`${now()}: %SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${short(n)} with BPDU Guard enabled. Disabling port.`,
      `${now()}: %PM-4-ERR_DISABLE: bpduguard error detected on ${short(n)}, putting ${short(n)} in err-disable state`,
      `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to down`, `${now()}: %LINK-3-UPDOWN: Interface ${n}, changed state to down`];
  }
  function farEnd(d, n) {
    if (d.kind !== "switch" || !(d.up || []).includes(n) || !d.ifs[n] || !d.ifs[n].proto) return { admin: "access", host: true };
    const peer = find(d.w, `SW${d.n === 1 ? 2 : 1}`), pi = peer && peer.ifs && peer.ifs[n];
    return pi ? { admin: pi.admin || "dynamic auto", noneg: !!pi.noneg } : { admin: "trunk" };
  }
  function dtpMode(d, n) {
    const i = d.ifs[n], me = i.admin || "dynamic auto";
    if (me === "trunk") return "trunk"; if (me === "access") return "access";
    const far = farEnd(d, n); if (far.host || far.admin === "access") return "access";
    if (far.admin === "trunk") return far.noneg ? "access" : "trunk";
    return me === "dynamic desirable" || far.admin === "dynamic desirable" ? "trunk" : "access";
  }
  // after a change at either end, both ends of each uplink settle again
  function settleDtp(w) {
    for (const x of w.devs.filter(x => x.kind === "switch" && x.ifs)) for (const n of x.up || [])
      if (x.ifs[n] && /^dynamic/.test(x.ifs[n].admin || "") && !x.ifs[n].chan) x.ifs[n].mode = dtpMode(x, n);
  }
  function chanFlag(d, g, n) {
    const c = d.chan[g], i = d.ifs[n], mine = (i.chan && i.chan.mode) || "on";
    if (!lineUp(d, n) && (!(i.up && i.proto) || farDown(d, n))) return "D";
    const first = d.ifs[c.ports[0]], same = (a, b) => (a || null) === (b || null);
    if (n !== c.ports[0] && !(same(i.speed, first.speed) && same(i.duplex, first.duplex) && same(i.mode, first.mode) && (i.vlan || 1) === (first.vlan || 1) &&
      same(i.allowed && [...i.allowed].join(), first.allowed && [...first.allowed].join()) && (i.native || 1) === (first.native || 1) && !!i.routed === !!first.routed)) return "s";
    const peer = d.kind === "switch" ? find(d.w, `SW${d.n === 1 ? 2 : 1}`) : null, pi = peer && peer.ifs && peer.ifs[n];
    const theirs = pi && pi.chan ? pi.chan.mode : peer && pi ? "none" : { active: "active", passive: "active", desirable: "desirable", auto: "desirable", on: "on" }[mine];
    const proto = m => /^(active|passive)$/.test(m) ? "LACP" : /^(desirable|auto)$/.test(m) ? "PAgP" : m === "on" ? "on" : "none";
    if (mine === "on") return "P";
    if (proto(theirs) !== proto(mine)) return "I";
    const lead = proto(mine) === "LACP" ? "active" : "desirable";
    return mine === lead || theirs === lead ? "P" : "I";
  }
  function showEtherchannel(d) {
    const head = ["Flags:  D - down        P - bundled in port-channel", "        I - stand-alone s - suspended", "        H - Hot-standby (LACP only)", "        R - Layer3      S - Layer2", "        U - in use      f - failed to allocate aggregator", "", "        M - not in use, minimum links not met", "        u - unsuitable for bundling", "        w - waiting to be aggregated", "        d - default port", ""];
    const groups = Object.entries(d.chan || {});
    const rows = groups.length ? groups.map(([g, c]) => { const l3 = c.ports.some(p => d.ifs[p].routed), fl = c.ports.map(p => chanFlag(d, g, p));
      return `${pad(g, 7)}${pad("Po" + g + "(" + (l3 ? "R" : "S") + (fl.includes("P") ? "U" : "D") + ")", 16)}${pad(c.proto, 10)}${c.ports.map((p, k) => short(p) + "(" + fl[k] + ")").join("    ")}`; }) : d.chanSeed ? ["1      Po1(SU)         LACP      Gi0/1(P)    Gi0/2(P)"] : [];
    return [...head, `Number of channel-groups in use: ${rows.length}`, `Number of aggregators:           ${rows.length}`, "", "Group  Port-channel  Protocol    Ports", "------+-------------+-----------+-----------------------------------------------", ...rows];
  }
  function showSpanSummary(d) {
    const vs = Object.keys(d.vlans).map(Number).filter(v => v < 1002), roots = vs.filter(v => stpRoot(d, v).me);
    // as IOS 15.0 prints it: the settings, then one row per VLAN and the totals
    const on = x => x ? "enabled" : "disabled", rule = "---------------------- -------- --------- -------- ---------- ----------";
    const rows = vs.map(v => { const ps = stpPorts(d, v).ports, blk = ps.filter(p => p.sts !== "FWD").length; return [v, blk, ps.length - blk, ps.length]; });
    const row = (name, b, f, a) => `${pad(name, 23)}${lpad(b, 8)}${lpad(0, 10)}${lpad(0, 9)}${lpad(f, 11)}${lpad(a, 11)}`, sum = k => rows.reduce((t, x) => t + x[k], 0);
    return [`Switch is in ${d.stp.mode} mode`, `Root bridge for: ${roots.length ? roots.map(v => "VLAN" + String(v).padStart(4, "0")).join(", ") : "none"}`,
      "Extended system ID           is enabled", `Portfast Default             is ${on(d.stp.pfDefault)}`, `PortFast BPDU Guard Default  is ${on(d.stp.bpduDefault)}`,
      "Portfast BPDU Filter Default is disabled", "Loopguard Default            is disabled", "EtherChannel misconfig guard is enabled", "UplinkFast                   is disabled",
      "BackboneFast                 is disabled", "Configured Pathcost method used is short", "",
      "Name                   Blocking Listening Learning Forwarding STP Active", rule,
      ...rows.map(([v, b2, f, a2]) => row("VLAN" + String(v).padStart(4, "0"), b2, f, a2)), rule, row(`${rows.length} vlan${rows.length === 1 ? "" : "s"}`, sum(1), sum(2), sum(3))];
  }
  function showIpInt(d, only) {
    return ifEntries(d).filter(([n]) => !only || n === only).flatMap(([n, i]) => [`${n} is ${statusOf(d, n)}, line protocol is ${yes(lineUp(d, n))}`,
      ...(i.ip ? [`  Internet address is ${i.ip}/${m2p(i.mask)}`, `  Broadcast address is 255.255.255.255`, "  MTU is 1500 bytes", i.helper ? `  Helper address is ${i.helper}` : "  Helper address is not set",
        `  Outgoing access list is ${(i.acl && i.acl.out) || "not set"}`, `  Inbound  access list is ${(i.acl && i.acl.in) || "not set"}`, "  Proxy ARP is enabled", ...(i.nat ? [`  Network address translation is enabled, interface in domain ${i.nat}`] : [])] : ["  Internet protocol processing disabled"])]);
  }
  const noCdp = d => ["% CDP is not enabled"];
  function showCdp(d, detail) {
    if (!d.cdp) return noCdp(d);
    const s = d.kind === "switch", n = s ? d.up[0] : "GigabitEthernet0/0";
    const far = peerEnd(d, n);
    if (d.ifs[n] && (d.ifs[n].nocdp || !lineUp(d, n) || (far && (!far.dev.cdp || far.i.nocdp)))) return detail ? [] : ["Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge", "                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone", "", "Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID"];
    const peer = s ? `SW${d.n === 1 ? 2 : 1}` : `R${d.peer}`, peerIp = s ? `192.168.1.${d.n === 1 ? 3 : 2}` : peerIpOf(d);
    if (detail) return ["-------------------------", `Device ID: ${peer}`, "Entry address(es):", `  IP address: ${peerIp}`, `Platform: ${s ? "cisco WS-C2960-24TT-L" : "Cisco CISCO2911/K9"},  Capabilities: ${s ? "Switch IGMP" : "Router Switch IGMP"}`,
      `Interface: ${n},  Port ID (outgoing port): ${n}`, "Holdtime : 151 sec", "", "Version :", s ? "Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE11, RELEASE SOFTWARE (fc3)" : "Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.2(4)M5, RELEASE SOFTWARE (fc2)", "", "Native VLAN: 1", "Duplex: full"];
    return ["Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge", "                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone", "", "Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID",
      s ? `${pad(peer, 17)}${pad("Gig " + short(n).slice(2), 18)}163            S I      WS-C2960  ${"Gig " + short(n).slice(2)}` : `${pad(peer, 17)}Gig 0/0           151            R S I    CISCO2911 Gig 0/0`];
  }
  function showLldp(d) {
    if (!d.lldp) return ["% LLDP is not enabled"];
    const s = d.kind === "switch", ln = s ? d.up[0] : "GigabitEthernet0/0", far = peerEnd(d, ln);
    if (!lineUp(d, ln) || (far && !far.dev.lldp)) return ["Capability codes:", "    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device", "    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other", "", "Device ID           Local Intf     Hold-time  Capability      Port ID", "", "Total entries displayed: 0"];
    return ["Capability codes:", "    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device", "    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other", "", "Device ID           Local Intf     Hold-time  Capability      Port ID",
      s ? `${pad("SW" + (d.n === 1 ? 2 : 1), 20)}${pad(short(d.up[0]), 15)}120        B               ${short(d.up[0])}` : `${pad("R" + d.peer, 20)}Gi0/0          120        R               Gi0/0`, "", "Total entries displayed: 1"];
  }
  const SHOW = [
    ["show ip route static", d => showIpRoute(d, r => r.code[0] === "S")], ["show ip route connected", d => showIpRoute(d, r => r.code === "C" || r.code === "L")], ["show ip route eigrp", d => showIpRoute(d, r => r.code[0] === "D")], ["show ip route ospf", d => showIpRoute(d, r => r.code[0] === "O")],
    ["show ip route <ip>", (d, c) => isIp(c[0]) ? (d.kind === "switch" && !d.routing ? showIpRoute(d) : routeFor(d, c[0])) : null],
    ["show mac address-table interface <if>", (d, c) => { const f = ifName(c[0]); return f ? filterMac(d, f.short) : null; }], ["show mac address-table address <mac>", (d, c) => filterMac(d, c[0])],
    // one port's rows; a port that is not trunking is left unmodelled (IOS lists it as not-trunking)
    ["show interfaces <if> trunk", (d, c) => { const f = ifName(c[0]), o = f && d.kind === "switch" ? showTrunk(d, f.long) : []; return o.length ? o : null; }],
    ["show interfaces <if> switchport", (d, c) => { const f = ifName(c[0]); return f ? switchportOf(d, f) : null; }],
    ["show interfaces status err-disabled", d => ["Port      Name               Status       Reason               Err-disabled Vlans", ...(Object.entries(d.ifs).filter(([, i]) => i.err).map(([n, i]) => `${pad(short(n), 10)}${pad((i.desc || "").slice(0, 18), 19)}${pad("err-disabled", 13)}${i.err}`))]],
    ["show ip eigrp neighbors", d => d.eigrp ? [`EIGRP-IPv4 Neighbors for AS(${d.eigrp.as})`, "H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq", "                                                   (sec)         (ms)       Cnt Num", ...eigrpNbrs(d).map((x, k) => `${pad(k, 4)}${pad(x.ip, 24)}${pad(short(x.n), 23)}${pad(12, 5)}${pad("00:21:07", 9)}${pad(1, 7)}${pad(100, 5)}${pad(0, 3)}9`)] : []],
    ["show ip ospf interface brief", d => showOspfBrief(d)],
    ["show ip ospf interface <if>", (d, c) => { const f = ifName(c[0]); return f ? showOspfIf(d, f.long) : null; }], ["show ip ospf interface", d => showOspfIf(d)],
    ["show ip ospf neighbor", d => !ospfNbrsAll(d).length ? [] : ["Neighbor ID     Pri   State           Dead Time   Address         Interface", ...ospfNbrsAll(d).map(x => `${pad(x.rid, 18)}${pad(x.pri, 4)}${pad(x.state, 16)}${pad("00:00:36", 12)}${pad(x.ip, 16)}${x.n}`)]],
    ["show ip ospf database", d => [`            OSPF Router with ID (${d.ospf ? d.ospf.active : "1.1.1.1"}) (Process ID ${d.ospf ? d.ospf.pid : 1})`, "", "                Router Link States (Area 0)", "", "Link ID         ADV Router      Age         Seq#       Checksum Link count", `${pad(d.ospf ? d.ospf.active : "1.1.1.1", 16)}${pad(d.ospf ? d.ospf.active : "1.1.1.1", 16)}312         0x80000004 0x00A1B2 2`, `${pad(nbrRid(d), 16)}${pad(nbrRid(d), 16)}298         0x80000003 0x00C3D4 2`, "", "                Net Link States (Area 0)", "", "Link ID         ADV Router      Age         Seq#       Checksum", `${pad(d.peerIp || "10.0.12." + d.peer, 16)}${pad(nbrRid(d), 16)}298         0x80000001 0x00E5F6`]],
    ["show ipv6 route static", d => showV6Route(d, "S")], ["show ipv6 route ospf", d => showV6Route(d, "O")], ["show ipv6 route", d => showV6Route(d, null)],
    ["show ipv6 neighbors", d => { const n = "GigabitEthernet0/0", mac = macAt("router", d.peer || 2, 1), rows = [];
      if (d.ifs[n] && lineUp(d, n) && v6on(d, n)) { for (const a of v6globals(d, n)) { const g = v6expand(a.a).slice(0, 4); rows.push(v6text([...g, 0, 0, 0, a.eui ? 1 : (v6expand(a.a)[7] === 2 ? 1 : 2)])); } rows.push("FE80::" + (d.peer || 2)); }
      return ["IPv6 Address                              Age Link-layer Addr State Interface", ...rows.map(a => `${pad(a, 42)}${lpad(0, 3)} ${pad(mac, 16)}REACH ${short(n)}`)]; }],
    ["show storm-control <if>", (d, c) => showStorm(d, c[0], "broadcast")], ["show storm-control <if> <x>", (d, c) => showStorm(d, c[0], c[1])], ["show storm-control", d => showStorm(d, null, "broadcast")],
    ["show ipv6 nd raguard policy <x>", (d, c) => showRag(d, c[0])], ["show monitor session <n>", (d, c) => showSpan(d, c[0])], ["show monitor", d => Object.keys(d.span || {}).flatMap(k => showSpan(d, k))],
    ["show ipv6 ospf neighbor", d => d.ospf3 ? [`            OSPFv3 Router with ID (${ospf3Rid(d)}) (Process ID ${d.ospf3.pid})`, "", "Neighbor ID     Pri   State           Dead Time   Interface ID    Interface",
      ...ospf3Nbrs(d).map(x => `${pad(x.rid, 16)}  1   ${pad(ip2n(x.rid) > ip2n(ospf3Rid(d)) ? "FULL/DR" : "FULL/BDR", 16)}00:00:35    4               ${x.n}`)] : []],
    ["show ipv6 interface brief", d => showV6Brief(d)],
    ["show ipv6 interface <if>", (d, c) => { const f = ifName(c[0]); return f ? showV6If(d, f.long) : null; }],
    ["show cdp", d => d.cdp === false ? ["% CDP is not enabled"] : ["Global CDP information:", "        Sending CDP packets every 60 seconds", "        Sending a holdtime value of 180 seconds", "        Sending CDPv2 advertisements is  enabled"]],
    ["show spanning-tree interface <if> portfast", (d, c) => { const f = ifName(c[0]), i = f && d.ifs[f.long]; if (!i || d.kind !== "switch") return null;
      const on = !!(i.portfast || (d.stp && d.stp.pfDefault && i.mode !== "trunk")); return (i.mode === "trunk" ? [1, 10, 20] : [i.vlan || 1]).map(v => `${pad("VLAN" + String(v).padStart(4, "0"), 20)}${on ? "enabled" : "disabled"}`); }],
    ["show cdp neighbors detail", d => showCdp(d, true)], ["show cdp neighbors", d => showCdp(d, false)], ["show lldp neighbors", d => showLldp(d)],
    ["show ntp associations", d => showNtpAssoc(d)], ["show ntp status", d => showNtpStatus(d)],
    ["show ip dhcp binding", d => showDhcpBinding(d)], ["show ip dhcp pool", d => showDhcpPool(d)], ["show ip protocols", d => showIpProtocols(d)],
    ["show ip nat statistics", d => showNatStats(d)], ["show ip nat translations", d => showNatTrans(d)],
    ["show ip dhcp snooping binding", d => showSnoopBinding(d)], ["show ip dhcp snooping", d => showSnoop(d)],
    ["show ip arp inspection vlan <n>", (d, c) => showDai(d, c[0])], ["show ip arp inspection interfaces", d => showDaiIfs(d)],
    ["show ip arp inspection statistics", d => daiStats(d, d.dai && !d.dai.seed ? d.dai.vlans : [10])], ["show ip arp inspection", d => showDai(d)],
    ["show vrrp brief", d => showVrrpBrief(d)],
    ["show power inline <if>", (d, c) => showPoe(d, c[0])], ["show power inline", d => showPoe(d)],
    // optics are reported only for SFP ports with a module in them: this lab's 2960-24TT-L switches and 2911 routers have
    // copper ports only, so IOS prints nothing (an optic reading on a copper port would be invented)
    ["show interfaces transceiver", () => []],
    ["show ip access-lists", d => showAcls(d)], ["show access-lists", d => showAcls(d)],
    ["show hosts", d => showHosts(d)],
    ["show policy-map interface <if>", (d, c) => { const f = ifName(c[0]); return f ? showPolicy(d, f.long) : null; }],
    ["show port-security interface <if>", (d, c) => { const f = ifName(c[0]); return f ? showPortSecIf(d, f.long) : null; }], ["show port-security", d => showPortSec(d)],
    ["show ip interface brief", d => showIpIntBrief(d)], ["show ip route", d => showIpRoute(d)],
    ["show running-config", d => showRun(d)], ["show startup-config", d => d.saved ? (d.startupSnap || showRun(d)).slice(1).map(l => l.replace("Current configuration", "Using 1532 out of 262144 bytes")) : ["startup-config is not present"]],   // what was last saved
    ["show version", d => showVersion(d)], ["show interfaces status", d => showIntStatus(d)], ["show interfaces trunk", d => showTrunk(d)],
    ["show interfaces description", d => ["Interface                      Status         Protocol Description", ...ifEntries(d).map(([n, i]) => `${pad(short(n), 31)}${pad(!i.up ? "admin down" : physUp(d, n) ? "up" : "down", 15)}${pad(yes(lineUp(d, n)), 9)}${i.desc}`.trimEnd())]],
    ["show interfaces <if>", (d, c) => { const f = ifName(c[0]); return f ? showInterface(d, f) : null; }], ["show interfaces vlan <n>", (d, c) => /^\d+$/.test(c[0]) ? showInterface(d, ifName("vlan" + c[0])) : null], ["show vlan brief", d => showVlanBrief(d)], ["show vlan", d => showVlanBrief(d)],
    ["show mac address-table", d => showMac(d)], ["show mac address-table dynamic", d => showMac(d)], ["show arp", d => showArp(d)], ["show ip arp", d => showArp(d)],
    ["show spanning-tree summary", d => showSpanSummary(d)], ["show spanning-tree", d => Object.keys(d.vlans).map(Number).filter(v => v < 1002 && stpPorts(d, v).ports.length).flatMap((v, k) => [...(k ? [""] : []), ...showStp(d, v)])], ["show spanning-tree vlan <n>", (d, c) => showStp(d, +c[0])],
    ["show standby brief", d => showStandbyBrief(d)], ["show standby", d => showStandby(d)], ["show standby <if>", (d, c) => { const f = ifName(c[0]); return f && d.ifs[f.long] ? showStandby(d, f.long) : noSuchIf(d, !!f); }], ["show vrrp", d => showVrrp(d)],
    ["show vrrp interface <if>", (d, c) => { const f = ifName(c[0]); return f && d.ifs[f.long] ? showVrrp(d, f.long) : noSuchIf(d, !!f); }],   /* IOS: show standby Gi0/1, but show vrrp interface Gi0/1 */
    ["show clock", d => { const sec = CLOCK + 1, hh = (Math.floor(sec / 3600) + (d.tz ? d.tz.off : 0) + 24) % 24, mm = Math.floor(sec / 60) % 60, ss = sec % 60;
      return [`${d.ntp && (d.ntp.servers.length || d.ntp.master != null) ? "" : "*"}${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}.123 ${d.tz ? d.tz.name : "UTC"} Mon Dec 21 2026`]; }],
    ["show flash:", d => ["-#- --length-- -----date/time------ path", `1   ${d.kind === "switch" ? "15990784" : "33591768"} Dec 1 2026 09:12:30 +00:00 ${d.kind === "switch" ? "c2960-lanbasek9-mz.152-2.SE4.bin" : "c2900-universalk9-mz.SPA.152-4.M5.bin"}`, ...d.flash.map((f, k) => `${k + 2}   ${f.size} Dec 21 2026 10:${String(31 + k).padStart(2, "0")}:12 +00:00 ${f.name}`), "", `${221798400 - d.flash.reduce((a, f) => a + f.size, 0)} bytes available (${33591768 + d.flash.reduce((a, f) => a + f.size, 0)} bytes used)`]],
    ["show vtp status", d => ["VTP Version capable             : 1 to 3", "VTP version running             : 2", `VTP Domain Name                 : ${d.vtp.domain}`, "VTP Pruning Mode                : Disabled", `VTP Operating Mode              : ${d.vtp.mode[0].toUpperCase() + d.vtp.mode.slice(1)}`, `Number of existing VLANs        : ${Object.keys(d.vlans).length + 4}`, `Configuration Revision          : ${d.vtp.mode === "transparent" ? 0 : d.vtp.rev}`]],
    ["show etherchannel summary", d => showEtherchannel(d)],
    ["show logging", d => showLogging(d)],
    ["show ip ssh", d => d.ssh.key ? [`SSH Enabled - version ${d.ssh.ver === 2 ? "2.0" : "1.99"}`, "Authentication timeout: 120 secs; Authentication retries: 3", "Minimum expected Diffie Hellman key size : 2048 bits"] : [`SSH Disabled - version ${d.ssh.ver === 2 ? "2.0" : "1.99"}`, "%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2)."]]
  ];
  const SWITCH_ONLY = /^show (ip dhcp snooping binding|vlan|mac address-table|spanning-tree|interfaces status|interfaces trunk|interfaces <if> switchport|vtp|etherchannel|port-security|ip dhcp snooping|ip arp inspection|power inline)/;
  function show(d, toks) {
    const full = SHOW.find(([pat]) => match(toks, pat));
    if (d.kind !== "switch" && full && SWITCH_ONLY.test(full[0])) return [" ".repeat(5) + "^", "% Invalid input detected at '^' marker.", "(that is a switch command; this device is a router)"];
    if (d.kind === "switch" && !hasPoe(d) && /^pow/i.test(toks[1] || "")) return [" ".repeat(`${d.host}#show `.length) + "^", "% Invalid input detected at '^' marker.", "(this WS-C2960-24TT-L has no PoE)"];
    if (match(toks, "show ip interface")) return showIpInt(d);
    if (toks.length === 4 && /^run/i.test(toks[1]) && /^int/i.test(toks[2]) && ifName(toks[3])) {
      const n = ifName(toks[3]).long, all = showRun(d), k = all.indexOf(`interface ${n}`); if (k < 0) return ["                               ^", "% Invalid input detected at '^' marker."];
      let j = k + 1; while (j < all.length && /^ /.test(all[j])) j++;
      return ["Building configuration...", "", `Current configuration : ${all.slice(k, j).join("\n").length + 4} bytes`, "!", ...all.slice(k, j), "end"];
    }
    // show interfaces fa0/1 status: the heading and that port's row of show interfaces status
    if (toks.length === 4 && /^int/i.test(toks[1]) && /^stat/i.test(toks[3]) && ifName(toks[2])) {
      const all = showIntStatus(d), want = short(ifName(toks[2]).long);
      return [all[0], ...all.slice(1).filter(l => l.split(/\s+/)[0] === want)];
    }
    // show access-lists 10 (or a name): just that list, as IOS prints it; an unknown name prints nothing
    if (toks.length === 3 && /^acc/i.test(toks[1]) && kw(toks[0], "show") || toks.length === 4 && kw(toks[1], "ip") && /^acc/i.test(toks[2])) {
      const nm = toks[toks.length - 1]; if (nm !== "|") { const all = showAcls(d), out = []; let on = false;
        for (const l of all) { if (!/^\s/.test(l)) on = new RegExp(`access list ${nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i").test(l); if (on) out.push(l); }
        return out; }
    }
    const one = match(toks, "show ip interface <if>"); if (one && ifName(one[0]) && one[0] !== "brief") return showIpInt(d, ifName(one[0]).long);
    for (const [pat, fn] of SHOW) { const c = match(toks, pat); if (c) { const out = fn(d, c); if (out) return out; } }
    // "show running-config | include x": filter the output, as IOS does
    const pipe = toks.indexOf("|");
    if (pipe > 0) { const typed = String(d.rawLine || "").match(/\|\s*\S+\s+(.*)$/), base = show(d, toks.slice(0, pipe)), how = (toks[pipe + 1] || "").toLowerCase(), pat = (typed ? typed[1].trim() : toks.slice(pipe + 2).join(" ")).toLowerCase();
      // IOS reads the pattern as a regular expression ("include enable|service" matches either word); one that is not
      // valid as one is matched as plain text
      let re = null; try { re = new RegExp(pat, "i"); } catch (e) { re = null; }
      const hit = l => re ? re.test(l) : l.toLowerCase().includes(pat);
      if (base && base.sim !== false) { if (how.startsWith("s")) { const out = []; let on = false; for (const l of base) { if (!/^\s/.test(l)) on = hit(l); if (on) out.push(l); } return out; } if (how.startsWith("b")) { const k = base.findIndex(hit); return k < 0 ? [] : base.slice(k); } return base.filter(l => how.startsWith("e") ? !hit(l) : hit(l)); } }
    return Object.assign([`(this lab does not model the output of "${toks.join(" ")}" yet)`], { sim: false });
  }

  /* the line you typed, run on the model: returns the lines the device prints */
  let CLOCK = 10 * 3600 + 30 * 60, HSRP_T = 0;   // log timestamps move forward a few seconds per message, like a real clock
  const now = () => { CLOCK += 2 + (CLOCK % 3); const h = Math.floor(CLOCK / 3600), m = Math.floor(CLOCK / 60) % 60, sec = CLOCK % 60; return `*Dec 21 ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(100 + (CLOCK * 37) % 900)}`; };
  // prompt: the prompt the line is typed at, so a lab that moves between R1, R2 and a PC runs each line on the right device
  let DEPTH = 0;
  function snapOthers(d) {
    return ((d.w && d.w.devs) || []).filter(x => x !== d && (x.kind === "router" || x.kind === "switch") && x.ifs).map(x => {
      const ifs = (x.kind === "router" ? ["GigabitEthernet0/0"] : (x.up || []).slice(0, 1)).filter(n => x.ifs[n]);
      return { x, links: ifs.map(n => [n, lineUp(x, n)]), nbrs: x.kind === "router" && x.ospf && x.ospf.on ? ospfNbrs(x).map(y => [y.n, y.rid]) : [], fhrp: x.kind === "router" ? fhrpStates(x) : [] };
    });
  }
  // HSRP and VRRP groups whose interface was down, before a command: if it comes up, the router rejoins as the newest
  // member, so it takes the active role back only with preemption (HSRP) or by default (VRRP)
  function fhrpUps(d) {
    /* every device belongs to a world (device() sets w), and every router has hsrp and vrrp objects */
    return d.w.devs.filter(x => x.kind === "router").flatMap(x => [...Object.keys(x.hsrp), ...Object.keys(x.vrrp)].filter((n, i, a) => a.indexOf(n) === i).map(n => [x, n, lineUp(x, n)]));
  }
  function rejoin(ups) { for (const [x, n, was] of ups) if (!was && lineUp(x, n)) for (const grp of [...Object.values(x.hsrp[n] || {}), ...Object.values(x.vrrp[n] || {})]) grp.t = ++HSRP_T; }
  // count each group's state changes from the lines logged for it, with the time of the last one, for show standby
  function noteFhrp(x, lines) {
    for (const l of lines) { const m = typeof l === "string" && l.match(/%HSRP-5-STATECHANGE: (\S+) Grp (\d+) state/); if (!m) continue;
      const h = (x.hsrp[m[1]] || {})[m[2]]; if (h) { h.chg = (h.chg || 0) + 1; h.at = CLOCK; } }
  }
  function run(d0, mode, line, prompt, opts) {
    if (!d0) return [];
    if (opts && opts.quiet) { const ups = fhrpUps(d0); let o; DEPTH++; try { o = runOne(d0, mode, line, prompt); } finally { DEPTH--; } rejoin(ups); if (Array.isArray(o) && d0.kind === "router") noteFhrp(d0, o); return o; }
    let d = d0;
    if (prompt && d0.w) { const h = hostOf(prompt); d = find(d0.w, h) || device(d0.w, h); }
    if (DEPTH > 0) return runOne(d0, mode, line, prompt);
    // every device the lab names exists from its first command, so a change on one is seen (and logged) on the others
    if (d.w && d.w.prompts && !d.w.made) { d.w.made = true; for (const h of new Set(d.w.prompts.map(hostOf))) labDev(d.w, h); }
    const before = d.kind === "router" || d.kind === "switch" ? snapOthers(d) : [];
    const tw = words(line), ridBefore = d.ospf && d.ospf.active;
    const curOspf = d.cur && d.ifs && d.ifs[d.cur], netNow = curOspf ? (curOspf.ospfNet || netDefault(d.cur)) : null, netTo = starts(tw, "ip ospf network") ? (kw(tw[3] || "", "point-to-point") ? "point-to-point" : "broadcast") : null;
    const clearing = d.kind === "router" && !!d.ospf && (match(tw, "clear ip ospf process") || (!!netTo && netTo !== netNow));
    const mineBefore = d.kind === "router" && d.ospf && d.ospf.on ? ospfNbrs(d).map(y => [y.n, y.rid]) : [];
    const fhrpBefore = d.kind === "router" ? fhrpStates(d) : [];
    // any configuration command makes the running config differ from the startup config (reload then asks to save);
    // the startup config keeps what was saved, so it is noted before the first change
    if ((d.kind === "router" || d.kind === "switch") && /^config/.test(mode || "") && !/^\s*(end|exit|do\s|show\s)|\?\s*$/i.test(String(line))) {
      if (d.saved && !d.startupSnap) d.startupSnap = showRun(d); d.modified = true; }
    const ups = fhrpUps(d);
    let out; DEPTH++; try { out = runOne(d0, mode, line, prompt); } finally { DEPTH--; }
    rejoin(ups);
    if (d.kind === "router" && Array.isArray(out)) {
      const said = out.join("\n"), add = [];
      for (const [k, n, g, was] of fhrpBefore) { const is = (fhrpStates(d).find(f => f[0] === k && f[1] === n && f[2] === g) || [])[3];
        if (is && was !== is && !said.includes(`Grp ${g} state`)) add.push(...fhrpLogs(k, n, g, was, is)); }
      if (add.length) { const sim = out.sim; out = Object.assign([...out, ...add], sim === false ? { sim } : {}); }
      noteFhrp(d, out);
    }
    const key = a => a[0] + "@" + a[1];
    if (d.kind === "router" && d.ospf && Array.isArray(out)) {
      const mineAfter = d.ospf.on ? ospfNbrs(d).map(y => [y.n, y.rid]) : [], said = out.join("\n"), add = [];
      for (const a of mineBefore) if (!mineAfter.some(z => key(z) === key(a)) && !said.includes(`Nbr ${a[1]} on ${a[0]} from FULL to DOWN`)) add.push(`${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${a[1]} on ${a[0]} from FULL to DOWN, Neighbor Down: ${lineUp(d, a[0]) ? "Dead timer expired" : "Interface down or detached"}`);
      for (const a of mineAfter) if (!mineBefore.some(z => key(z) === key(a)) && !said.includes(`Nbr ${a[1]} on ${a[0]} from LOADING to FULL`)) add.push(`${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${a[1]} on ${a[0]} from LOADING to FULL, Loading Done`);
      if (add.length) { const sim = out.sim; out = Object.assign([...out, ...add], sim === false ? { sim } : {}); }
    }
    for (const b of before) {
      const x = b.x, q = x.pending = x.pending || [];
      for (const [k, n, g, was] of b.fhrp) { const now2 = (fhrpStates(x).find(f => f[0] === k && f[1] === n && f[2] === g) || [])[3]; if (now2 && was !== now2) { const ls = fhrpLogs(k, n, g, was, now2); q.push(...ls); noteFhrp(x, ls); } }
      for (const [n, was] of b.links) { const is = lineUp(x, n);
        if (was !== is) q.push(`${now()}: %LINK-3-UPDOWN: Interface ${n}, changed state to ${is ? "up" : "down"}`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${is ? "up" : "down"}`); }
      const after = x.kind === "router" && x.ospf && x.ospf.on ? ospfNbrs(x).map(y => [y.n, y.rid]) : [];
      const adj = (a, to) => `${now()}: %OSPF-5-ADJCHG: Process ${x.ospf.pid}, Nbr ${a[1]} on ${a[0]} ${to}`;
      for (const a of b.nbrs) {
        const kept = after.some(z => key(z) === key(a)), fromD = clearing && a[1] === ridBefore;
        if (kept && !fromD) continue;
        if (fromD && d.ospf.active === (x.ospf.active || x.ospf.rid)) { q.push(`${now()}: %OSPF-4-DUP_RTRID_NBR: OSPF detected duplicate router-id ${d.ospf.active} from ${(d.ifs[a[0]] || {}).ip} on interface ${a[0]}`, adj(a, "from FULL to DOWN, Neighbor Down: Dead timer expired")); continue; }
        if (fromD && lineUp(x, a[0])) { q.push(adj(a, "from FULL to INIT, 1-Way")); const back = after.find(z => z[0] === a[0]); if (back) q.push(adj(back, "from LOADING to FULL, Loading Done")); continue; }
        q.push(adj(a, `from FULL to DOWN, Neighbor Down: ${lineUp(x, a[0]) ? "Dead timer expired" : "Interface down or detached"}`));
      }
      for (const a of after) if (!b.nbrs.some(z => key(z) === key(a)) && !(clearing && b.nbrs.some(z => z[0] === a[0] && z[1] === ridBefore))) q.push(adj(a, "from LOADING to FULL, Loading Done"));
    }
    if (d.pending && d.pending.length) { const sim = out && out.sim; out = Object.assign([...d.pending, ...(out || [])], sim === false ? { sim } : {}); d.pending = []; }
    return out;
  }
  function runOne(d0, mode, line, prompt) {
    let d = d0;
    if (prompt && d0.w) { const h = hostOf(prompt); d = find(d0.w, h) || device(d0.w, h); }
    const t = words(line); if (!t.length) return [];
    if (d.kind === "pc") return pc(d, t);
    if (d.kind === "linux") return linux(d, t);
    d.rawLine = line;   // the line as typed, for free text such as a description or a filter pattern
    // s, co, con... are ambiguous on a real router (show, ssh, setup; configure, connect, copy): IOS asks for more letters
    { const root = /^(exec|user)$/.test(mode) ? 0 : kw(t[0], "do") && t[0].length >= 2 ? 1 : -1;
      if (root >= 0 && t[root] && typeof IOS_MIN !== "undefined" && Object.keys(IOS_MIN).some(w => tooShort(t[root], w))) return [`% Ambiguous command:  "${t.slice(0, root + 1).join(" ")}"`]; }
    if (kw(t[0], "do") && t.length > 1 && /^(config|dhcp)/.test(mode)) return run(d, "exec", String(line).trim().replace(/^\S+\s+/, ""));
    // show is an EXEC command: in a configuration mode IOS rejects it at its first letter (use do show ...)
    if (starts(t, "show") && /^(config|dhcp)/.test(mode)) return [" ".repeat((prompt || "R1(config)#").length) + "^", "% Invalid input detected at '^' marker.", ""];
    if (starts(t, "show")) return show(d, t);
    if (mode === "user" && match(t, "enable")) return [];
    if (match(t, "configure terminal")) return ["Enter configuration commands, one per line.  End with CNTL/Z."];
    if (match(t, "end")) { d.cur = null; d.range = null; return [`${now()}: %SYS-5-CONFIG_I: Configured from console by console`]; }
    if (match(t, "exit") || match(t, "disable")) { if (/^config-(if|subif|if-range)$/.test(mode)) { d.cur = null; d.range = null; } return []; }
    if (match(t, "copy running-config startup-config") || match(t, "write memory") || match(t, "write")) { d.saved = true; d.modified = false; d.startupSnap = null; return ["Destination filename [startup-config]?", "Building configuration...", "[OK]"].slice(match(t, "write") || match(t, "write memory") ? 1 : 0); }
    if (starts(t, "copy")) return copy(d, String(line).trim().split(/\s+/));
    if (match(t, "reload")) return [...(d.modified ? ["System configuration has been modified. Save? [yes/no]: no"] : []), "Proceed with reload? [confirm]"];
    if (match(t, "erase startup-config") || match(t, "write erase")) { d.saved = false; d.startupSnap = null; return ["Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]", "[OK]", "Erase of nvram: complete"]; }
    if (kw(t[0], "ping") && !t[1]) return ["Protocol [ip]: ", "Target IP address: ", "% Bad IP address"];
    if (starts(t, "ping")) { d.w.traffic++; return ping(d, t); }
    if (kw(t[0], "traceroute") && !t[1]) return ["Protocol [ip]: ", "Target IP address: ", "% Bad IP address"];
    if (starts(t, "traceroute") && isIp(t[1] || "") && d.kind === "router" && pathBlocked(d, t[1], (d.ifs["GigabitEthernet0/0"] || {}).ip, { proto: "udp", src: (d.ifs["GigabitEthernet0/0"] || {}).ip, dst: t[1], sport: 49152, dport: 33434 })) {
      d.w.traffic++; return ["Type escape sequence to abort.", `Tracing the route to ${t[1]}`, "VRF info: (vrf in name/id, vrf out name/id)", `  1 ${d.peerIp || "10.0.12." + (d.peer || 2)} !A  *  !A `]; }
    if (starts(t, "traceroute")) { d.w.traffic++; return ["Type escape sequence to abort.", `Tracing the route to ${t[1]}`, "VRF info: (vrf in name/id, vrf out name/id)", `  1 ${d.peerIp || "10.0.12." + (d.peer || 2)} 1 msec 1 msec 0 msec`, `  2 ${t[1]} 1 msec 1 msec *`]; }
    if (match(t, "debug ip ospf hello") && d.kind === "router") {
      const out = ["OSPF hello debugging is on"];
      for (const x of (d.ospf && d.ospf.on ? ospfIfs(d) : []).filter(x => nbrFacing(d, x.n) && lineUp(d, x.n) && !d.ospf.passive.includes(x.n))) {
        const me = timersOf(x.i), them = peerTimers(d, x.n), ip = peerIpOf(d), sn = short(x.n), po = peerOspf(d, x.n);
        if (po && (!po.x || po.passive)) continue;
        out.push(`${now()}: OSPF-${d.ospf.pid} HELLO ${sn}: Rcv hello from ${nbrRid(d, x.n)} area ${po ? po.x.area : x.area} ${ip}`);
        if (me.hello !== them.hello || me.dead !== them.dead) out.push(`${now()}: OSPF-${d.ospf.pid} HELLO ${sn}: Mismatched hello parameters from ${ip}`,
          `${now()}: OSPF-${d.ospf.pid} HELLO ${sn}: Dead R ${them.dead} C ${me.dead}, Hello R ${them.hello} C ${me.hello} Mask R ${x.i.mask} C ${x.i.mask}`);
      }
      return out;
    }
    if (match(t, "undebug all") || match(t, "no debug all")) return ["All possible debugging has been turned off"];
    if (starts(t, "clear mac address-table")) { d.macs = []; d.macsCleared = d.w.traffic; return []; }
    if (match(t, "clear ip ospf process") && d.ospf) {
      const was = ospfNbrs(d);
      // a restart re-forms every adjacency: the MTU is compared again, and each link elects its DR again (both ends)
      for (const [n, i] of Object.entries(d.ifs)) { const pe = peerEnd(d, n); delete i.mtuHeld; delete i.ospfPriElected; if (pe) { delete pe.i.mtuHeld; delete pe.i.ospfPriElected; } }
      d.ospf.active = d.ospf.rid || bestRid(d);
      const po = peerOspf(d, "GigabitEthernet0/0"), dup = po && po.x && po.rid === d.ospf.active;
      return ["Reset ALL OSPF processes? [no]: yes", ...was.map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from FULL to DOWN, Neighbor Down: Interface down or detached`),
        ...(dup ? [`${now()}: %OSPF-4-DUP_RTRID_NBR: OSPF detected duplicate router-id ${d.ospf.active} from ${d.peerIp || "10.0.12." + d.peer} on interface GigabitEthernet0/0`]
          : ospfNbrs(d).map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from LOADING to FULL, Loading Done`))];
    }
    if (starts(t, "clear")) return [];
    if (match(t, "terminal monitor")) return [];
    return config(d, mode, t);
  }
  // with a source given, IOS says which address the packets carry, right after the Sending line
  function ping(d, t) {
    const out = pingLines(d, t), s = t.find((x, k) => kw(t[k - 1] || "", "source")), f = s && ifName(s), ip = f && d.ifs[f.long] ? d.ifs[f.long].ip : isIp(s) ? s : null, k = out.findIndex(x => /^Sending /.test(x));
    if (ip && k >= 0 && / to [\d.]+,/.test(out[k])) out.splice(k + 1, 0, `Packet sent with a source address of ${ip} `);
    return out;
  }
  // an IPv6 destination whose best route names only an Ethernet interface: no router answers for it there (no proxy ND)
  function attachedOnly(d, ip) {
    if (!/:/.test(ip || "") || Object.values(d.ifs).some(i => (i.v6 || []).some(a => v6net(a.a, a.p) === v6net(ip, a.p)))) return false;
    const best = (d.v6routes || []).filter(r => v6net(r.net, r.p) === v6net(ip, r.p)).sort((a, b) => b.p - a.p || (a.ad || 1) - (b.ad || 1))[0];
    return !!best && !best.via && /^(Gigabit|Fast)?Ethernet/.test(best.out || "");
  }
  function pingLines(d, t) {
    const target = t.slice(1).find(x => !/^(source|repeat|size|df-bit|timeout|\d+$)/i.test(x)) || t[1];
    const name = !isIp(target) && !/:/.test(target) ? target : null, ip = name ? resolve(d, name) : target;
    const big = (t.find((x, k) => kw(t[k - 1] || "", "size") && /^\d+$/.test(x)) || 100), n = +(t.find((x, k) => kw(t[k - 1] || "", "repeat") && /^\d+$/.test(x)) || 5);
    const out = [];
    // with ip domain lookup off, the router does not ask a DNS server: no "Translating" line
    if (name) { if (!ip) return [...(d.lookup === false ? [] : [`Translating "${name}"...domain server (${d.ns[0] || "255.255.255.255"})`]), `% Unrecognized host or address, or protocol not running.`]; { const local = d.hosts && Object.keys(d.hosts).some(h => h.toLowerCase() === name.toLowerCase());   // ip host: no DNS query
      if (!local) out.push(`Translating "${name}"...domain server (${d.ns[0] || "255.255.255.255"}) [OK]`, ""); } }
    let ok = d.kind !== "router" || (isIp(ip) ? canReach(d, ip) : !attachedOnly(d, ip)), mark = ok ? "!" : ".", first = "";
    const srcIf = t.find((x, k) => kw(t[k - 1] || "", "source")), sf = srcIf && ifName(srcIf), src = sf && d.ifs[sf.long] && d.ifs[sf.long].ip ? d.ifs[sf.long].ip : (d.ifs["GigabitEthernet0/0"] || {}).ip;
    if (ok && isIp(ip) && d.kind === "router") { const back = Object.entries(d.ifs).find(([n, i]) => i.ip && inNet(ip, i.ip, i.mask)) || (lanOf(d, ip) ? null : ["GigabitEthernet0/0", d.ifs["GigabitEthernet0/0"]]);
      if (back && back[1] && back[1].acl && back[1].acl.in && !aclPermits(d, back[1].acl.in, { proto: "icmp", icmp: "echo-reply", src: ip, dst: src })) { ok = false; mark = "."; } }
    if (ok && isIp(ip) && pathBlocked(d, ip, src)) return [...out, "Type escape sequence to abort.", `Sending ${n}, ${big}-byte ICMP Echos to ${ip}, timeout is 2 seconds:`, "U.U.U".repeat(Math.ceil(n / 5)).slice(0, n), `Success rate is 0 percent (0/${n})`];
    // on a LAN whose hosts this world defines, a first ping waits for ARP (.!!!!), and an address nobody holds gets
    // no ARP reply: five timeouts and an Incomplete entry
    const lan = d.kind === "router" && isIp(ip) && ok && lanOf(d, ip);
    if (lan) {
      d.arp = d.arp || []; d.incomplete = d.incomplete || [];
      if (!lanHost(d, ip)) { ok = false; mark = "."; if (!d.incomplete.includes(ip)) d.incomplete.push(ip); }
      else if (!d.arp.some(a => a[0] === ip) && ip !== d.ifs[lan].ip) { first = "."; d.arp.push([ip, lanMac(d.w, ip), lan, "0"]); d.incomplete = d.incomplete.filter(x => x !== ip); }
    }
    const got = ok ? n - first.length : 0;
    if (lan) return [...out, "Type escape sequence to abort.", `Sending ${n}, ${big}-byte ICMP Echos to ${ip}, timeout is 2 seconds:`, (first + mark.repeat(n - first.length)).slice(0, 70),
      got ? `Success rate is ${Math.floor(100 * got / n)} percent (${got}/${n}), round-trip min/avg/max = 1/1/2 ms` : `Success rate is 0 percent (0/${n})`];
    return [...out, "Type escape sequence to abort.", `Sending ${n}, ${big}-byte ICMP Echos to ${/:/.test(ip) ? v6(ip) : ip}, timeout is 2 seconds:`, ...(t.some(x => /^df-bit$/i.test(x)) ? ["Packet sent with the DF bit set"] : []), mark.repeat(Math.min(n, 70)), ...(n > 70 ? [mark.repeat(n - 70)] : []),
      ok ? `Success rate is 100 percent (${n}/${n}), round-trip min/avg/max = 1/1/2 ms` : `Success rate is 0 percent (0/${n})`];
  }
  // a router reaches an address on its own up interfaces' networks, or through a route in its table
  // R1's and R2's LANs (192.168.1.0/24 and 192.168.2.0/24): the interface on that LAN, if the address is on it
  function lanOf(d, ip) {
    const e = Object.entries(d.ifs).find(([n, i]) => i.ip && i.mask === "255.255.255.0" && /^192\.168\.[12]\.\d+$/.test(i.ip) && inNet(ip, i.ip, i.mask) && lineUp(d, n));
    return e && e[0];
  }
  // who is on those LANs: the gateway, the two switches, the two PCs, any address a device in the session holds, an
  // address this router leased or knows by name
  function lanHost(d, ip) {
    const h = +ip.split(".")[3];
    if ([1, 2, 3, 10, 11].includes(h)) return true;
    if (d.w.devs.some(x => x.ifs && Object.values(x.ifs).some(i => i.ip === ip))) return true;
    if ((d.arp || []).some(a => a[0] === ip)) return true;
    if (d.hosts && Object.values(d.hosts).includes(ip)) return true;
    return !!(d.dhcp && d.dhcp.order && d.dhcp.order.length && leasesOf(d).some(l => l[0] === ip));
  }
  function aclSpec(w, k) {   // any | host A | A wildcard: returns [test, words used]
    if (/^any$/i.test(w[k] || "")) return [() => true, 1];
    if (/^host$/i.test(w[k] || "")) { const a = w[k + 1]; return [ip => ip === a, 2]; }
    if (isIp(w[k] || "") && isIp(w[k + 1] || "")) { const a = ip2n(w[k]), m = ip2n(w[k + 1]); return [ip => ((ip2n(ip) ^ a) & ~m) >>> 0 === 0, 2]; }
    if (isIp(w[k] || "")) { const a = w[k]; return [ip => ip === a, 1]; }
    return [() => false, 1];
  }
  const PORTNO = { www: 80, http: 80, https: 443, domain: 53, telnet: 23, ftp: 21, "ftp-data": 20, smtp: 25, pop3: 110, tftp: 69, snmp: 161, snmptrap: 162, ntp: 123, bootps: 67, bootpc: 68, syslog: 514, ssh: 22, isakmp: 500 };
  const portNo = x => /^\d+$/.test(x || "") ? +x : PORTNO[String(x || "").toLowerCase()];
  function aclPort(w, k) {   // eq | neq | gt | lt N, or range A B: [test, words used]
    const o = (w[k] || "").toLowerCase(), v = portNo(w[k + 1]);
    if (o === "eq") return [p => p === v, 2]; if (o === "neq") return [p => p !== v, 2]; if (o === "gt") return [p => p > v, 2]; if (o === "lt") return [p => p < v, 2];
    if (o === "range") { const hi = portNo(w[k + 2]); return [p => p >= v && p <= hi, 3]; }
    return [null, 0];
  }
  function aclPermits(d, name, pkt) {
    const a = (d.acls || {})[name]; if (!a || !a.lines.some(l => !l.remark)) return true;   // a list that does not exist, or is empty, filters nothing
    for (const l of a.lines) {
      const w = String(l.typed || l.text).replace(/, wildcard bits/, "").replace(/^\d+\s+/, "").trim().split(/\s+/), act = w[0].toLowerCase();
      if (act !== "permit" && act !== "deny") continue;
      let hit;
      if (a.type === "Standard") hit = aclSpec(w, 1)[0](pkt.src);
      else {
        const proto = (w[1] || "").toLowerCase();
        let k = 2; const [sOk, sn] = aclSpec(w, k); k += sn; const [sPort, sp] = aclPort(w, k); k += sp;
        const [dOk, dn] = aclSpec(w, k); k += dn; const [dPort, dp] = aclPort(w, k); k += dp;
        const icmpType = proto === "icmp" && w[k] && !/^(log|log-input)$/i.test(w[k]) ? w[k].toLowerCase() : null;
        hit = (proto === "ip" || proto === pkt.proto) && sOk(pkt.src) && dOk(pkt.dst)
          && (!sPort || (pkt.sport != null && sPort(pkt.sport))) && (!dPort || (pkt.dport != null && dPort(pkt.dport)))
          && (!icmpType || icmpType === pkt.icmp);
      }
      if (hit) return act === "permit";
    }
    return false;
  }
  // a ping from this router through the neighbor (when it is in the lab): its ACLs in on the link and out toward the
  // destination. Denied, the neighbor answers ICMP unreachable (administratively prohibited): IOS prints U
  function pathBlocked(d, ip, src, pk) {
    const far = d.kind === "router" ? peerEnd(d, "GigabitEthernet0/0") : null; if (!far || far.dev.kind !== "router") return false;
    const p = far.dev, pkt = pk || { proto: "icmp", icmp: "echo", src, dst: ip }, own = Object.values(d.ifs).some(i => i.ip && inNet(ip, i.ip, i.mask) && i !== d.ifs["GigabitEthernet0/0"]);
    if (own) return false;
    const inAcl = far.i.acl && far.i.acl.in; if (inAcl && !aclPermits(p, inAcl, pkt)) return true;
    const out = Object.entries(p.ifs).find(([, i]) => i.ip && inNet(ip, i.ip, i.mask)); if (out && out[1].acl && out[1].acl.out && out[1] !== far.i && !aclPermits(p, out[1].acl.out, pkt)) return true;
    return false;
  }
  function pcPath(d, ip, proto, dport) {
    // R1 is the PC's gateway, so it is in every lab the PC is in, named or not (a lab may only show the PC and R2)
    const w = d.w, r1 = w && (find(w, "R1") || device(w, "R1")); if (!r1 || !r1.ifs || inNet(ip, "192.168.1.0", "255.255.255.0")) return null;
    const gi = r1.ifs["GigabitEthernet0/1"]; if (!gi) return null;
    const src = "192.168.1.10", gw = gi.ip || "192.168.1.1", pkt = { proto, src, dst: ip, sport: 50000, dport, icmp: "echo" };
    if (gi.acl && gi.acl.in && !aclPermits(r1, gi.acl.in, pkt)) return { deny: gw, hop: 1 };
    if (Object.values(r1.ifs).some(i => i.ip === ip)) { const rep = { proto, src: ip, dst: src, sport: dport, dport: 50000, icmp: "echo-reply" };
      return gi.acl && gi.acl.out && !aclPermits(r1, gi.acl.out, rep) ? { drop: true } : null; }
    const conn = Object.entries(r1.ifs).find(([n, i]) => i.ip && inNet(ip, i.ip, i.mask) && lineUp(r1, n));
    const eg = conn || (canReach(r1, ip) ? ["GigabitEthernet0/0", r1.ifs["GigabitEthernet0/0"]] : null);
    if (eg && eg[1] && eg[1].acl && eg[1].acl.out && !aclPermits(r1, eg[1].acl.out, pkt)) return { deny: gw, hop: 2 };
    if (eg && eg[0] === "GigabitEthernet0/0" && !conn && pathBlocked(r1, ip, src, pkt)) return { deny: peerIpOf(r1), hop: 2 };
    const rep = { proto, src: ip, dst: src, sport: dport, dport: 50000, icmp: "echo-reply" };
    if (eg && eg[1] && eg[1].acl && eg[1].acl.in && !aclPermits(r1, eg[1].acl.in, rep)) return { drop: true };
    if (gi.acl && gi.acl.out && !aclPermits(r1, gi.acl.out, rep)) return { drop: true };
    return null;
  }
  function canReach(d, ip) {
    return Object.entries(d.ifs).some(([n, i]) => i.ip && inNet(ip, i.ip, i.mask) && lineUp(d, n)) || [...connected(d), ...installed(d)].some(r => inNet(ip, r.net, p2m(r.p)));
  }
  // a name: this device's ip host entries, then any DNS server in the drill that knows it
  // the DNS the PC's resolver (8.8.8.8, as ipconfig /all says) answers from: names under example.com, the documentation
  // domain; anything else does not exist (NXDOMAIN)
  const ZONE = { "example.com": "93.184.216.34", "www.example.com": "93.184.216.34", "mail.example.com": "203.0.113.25", "app.example.com": "203.0.113.80", "dns.google": "8.8.8.8" };
  const PTR = { "93.184.216.34": "example.com", "203.0.113.25": "mail.example.com", "203.0.113.80": "app.example.com", "8.8.8.8": "dns.google" };
  const MX = { "example.com": "mail.example.com" };
  function resolve(d, name) {
    const look = x => x.hosts && Object.entries(x.hosts).find(([h]) => h.toLowerCase() === name.toLowerCase());
    const own = look(d); if (own) return own[1];
    for (const x of d.w.devs) { const f = look(x); if (f) return f[1]; }
    return ZONE[String(name).toLowerCase().replace(/\.$/, "")] || null;
  }
  // copy: the prompts IOS asks, with file names kept exactly as typed (t is the raw words of the line)
  function copy(d, t) {
    const fs = x => /^(tftp|ftp|scp|sftp)$/i.test(x || "") ? x + ":" : x || "", src = fs(t[1]), dst = fs(t[2]), url = x => x.match(/^(tftp|ftp|scp|sftp):(?:\/\/(?:([^@/]+)@)?([^/]+)\/(.+))?$/i);
    const su = url(src), du = url(dst), base = p => String(p).split("/").pop(), secure = u => u && /^s/i.test(u[1]);
    const img = (d.w.lines.join("\n").match(/boot system flash:?(\S+)/) || [, "c2900-universalk9-mz.SPA.155-3.M4a.bin"])[1];
    const bang = "!".repeat(39), size = 97794040;
    if (su && /^flash/i.test(dst)) {   // an image from a server into flash
      const server = su[3] || "10.0.0.9", file = su[4] || img, name = base(file), proto = su[1].toLowerCase();
      d.flash.push({ name, size });
      return [...(su[3] ? [] : [`Address or name of remote host []? ${server}`, `Source filename []? ${file}`]), `Destination filename [${name}]? `,
        ...(secure(su) ? ["Password: ", ` Sending file modes: C0644 ${size} ${name}`, bang] : [`Accessing ${proto}://${server}/${file}...`, `Loading ${file} from ${server} (via GigabitEthernet0/0): ${bang}`, `[OK - ${size} bytes]`, ""]),
        `${size} bytes copied in 84.212 secs (1161262 bytes/sec)`];
    }
    if (/^(running-config|startup-config|flash:)/i.test(src) && du) {   // a config or file to a server
      const server = du[3] || "10.0.0.9", file = du[4] || (/^flash:/i.test(src) ? src.replace(/^flash:\/?/i, "") : `${d.host.toLowerCase()}-confg`);
      return [`Address or name of remote host [${du[3] || ""}]? ${du[3] ? "" : server}`.trimEnd(), ...(secure(du) ? [`Destination username [${du[2] || "admin"}]? `] : []), `Destination filename [${file}]? `,
        ...(secure(du) ? [`Writing ${file} `, "Password: ", `! Sink: C0644 1532 ${base(file)}`] : ["!!"]), "1532 bytes copied in 0.512 secs (2992 bytes/sec)"];
    }
    if (su && /^running-config/i.test(dst)) return [`Destination filename [running-config]? `, ...(secure(su) ? ["Password: "] : [`Accessing ${su[1].toLowerCase()}://${su[3] || "10.0.0.9"}/${su[4] || "R1-confg"}...`]), "!!", "1532 bytes copied in 0.488 secs (3139 bytes/sec)"];
    return [];
  }
  // the MAC of the device that has an address on the PC's LAN: R1's G0/1 for .1, a switch's VLAN 1 for .2 to .9, otherwise a PC
  function lanMac(w, ip) {
    for (const x of w.devs) if (x.ifs) for (const [n, i] of Object.entries(x.ifs)) if (i.ip === ip) return macOf(x, n);
    const h = +ip.split(".")[3];
    return h === 1 ? macAt("router", 1, 2) : h <= 9 ? macAt("switch", h - 1, 27) : h < 100 ? "0050.7966.68" + String(h).padStart(2, "0") : "0050.7966.6" + h;
  }
  /* a Windows PC */
  function pc(d, t) {
    const c = t.join(" ").toLowerCase(), w = d.w;
    // its address: leased (192.168.1.10), typed (netsh), or the one Windows gives itself when no DHCP server answers
    const A = d.addr = d.addr || { ip: "192.168.1.10", mask: "255.255.255.0", gw: "192.168.1.1", how: "dhcp" };
    const nic = all => { const tag = all ? "(Preferred)" : "", none = d.released, auto = A.how === "auto";
      return ["Windows IP Configuration", "", ...(all ? ["   Host Name . . . . . . . . . . . . : PC1", ""] : []), "Ethernet adapter Ethernet0:", "", ...(none || auto ? ["   Connection-specific DNS Suffix  . :"] : []),
        ...(all ? ["   Physical Address. . . . . . . . . : 00-50-79-66-68-10", `   DHCP Enabled. . . . . . . . . . . : ${A.how === "typed" ? "No" : "Yes"}`, ...(auto ? ["   Autoconfiguration Enabled . . . . : Yes"] : [])] : []),
        ...(none ? [] : [`   ${auto ? "Autoconfiguration IPv4 Address. . " : "IPv4 Address. . . . . . . . . . . "}: ${A.ip}${tag}`, `   Subnet Mask . . . . . . . . . . . : ${A.mask}`]), `   Default Gateway . . . . . . . . . :${none || auto || !A.gw ? "" : " " + A.gw}`,
        ...(all && !none && A.how === "dhcp" ? ["   DHCP Server . . . . . . . . . . . : 192.168.1.1"] : []), ...(all && !none && !auto ? ["   DNS Servers . . . . . . . . . . . : 8.8.8.8"] : [])]; };
    const stats = (ip, got) => ["", `Ping statistics for ${ip}:`, `    Packets: Sent = 4, Received = ${got}, Lost = ${4 - got} (${got ? 0 : 100}% loss),`];
    if (/^ipconfig \/all/.test(c)) return nic(true);
    if (/^ipconfig \/release/.test(c)) { if (A.how !== "typed") d.released = true; return nic(false); }
    if (/^ipconfig \/renew/.test(c)) {
      if (A.how === "typed") return ["Windows IP Configuration", "", "The operation failed as no adapter is in the state permissible for", "this operation."];
      const r1 = labDev(w, "R1"), g = r1 && r1.ifs && r1.ifs["GigabitEthernet0/1"]; d.released = false;
      if (r1 && (r1.noDhcp || (g && !g.up))) { Object.assign(A, { ip: "169.254.10.1", mask: "255.255.0.0", gw: null, how: "auto" });
        return ["Windows IP Configuration", "", "An error occurred while renewing interface Ethernet0 : unable to contact", "your DHCP server. Request has timed out."]; }
      Object.assign(A, { ip: "192.168.1.10", mask: "255.255.255.0", gw: "192.168.1.1", how: "dhcp" }); return nic(false);
    }
    // netsh interface ip set address "Ethernet0" static IP MASK GATEWAY types an address in; ... dhcp goes back to a lease
    if (/^netsh interface (ip|ipv4) set address /.test(c)) {
      const m = c.match(/ (?:name=)?"?ethernet0"? (?:static (\d[\d.]*) (\d[\d.]*)(?: (\d[\d.]*))?|(?:source=)?dhcp)$/); if (!m || (m[1] && ![m[1], m[2], ...(m[3] ? [m[3]] : [])].every(isIp))) return ["The syntax supplied for this command is not valid. Check help for the correct syntax."];
      d.released = false; Object.assign(A, m[1] ? { ip: m[1], mask: m[2], gw: m[3] || null, how: "typed" } : { ip: "192.168.1.10", mask: "255.255.255.0", gw: "192.168.1.1", how: "dhcp" }); return [];
    }
    // what stops a packet before it leaves the PC: no usable address, or a gateway that nobody on the LAN answers for
    const gwOk = !!A.gw && inNet(A.gw, A.ip, A.mask) && (A.gw === "192.168.1.1" || w.devs.some(x => x.ifs && (Object.values(x.ifs).some(i => i.ip === A.gw) || [x.hsrp, x.vrrp].some(h => JSON.stringify(h || {}).includes(`"${A.gw}"`)))));
    const stuck = ip => d.released || A.how === "auto" ? "off" : A.how !== "typed" ? null : !inNet(A.ip, "192.168.1.0", "255.255.255.0") ? "far" : inNet(ip, A.ip, A.mask) || gwOk ? null : A.gw ? "far" : "off";
    if (/^ping /.test(c)) {
      const q = t[t.length - 1], ip = isIp(q) ? q : "8.8.8.8", why = stuck(ip);
      if (why && !isIp(q)) return [`Ping request could not find host ${q}. Please check the name and try again.`];
      if (why) return ["", `Pinging ${q} with 32 bytes of data:`, ...Array(4).fill(why === "off" ? "PING: transmit failed. General failure." : `Reply from ${A.ip}: Destination host unreachable.`), ...stats(q, why === "off" ? 0 : 4)];
    }
    if (/^tracert /.test(c) && stuck(isIp(t[1] || "") ? t[1] : "8.8.8.8")) return isIp(t[1] || "") ? ["", `Tracing route to ${t[1]} over a maximum of 30 hops`, "", stuck(t[1]) === "off" ? "Transmit error: code 1231." : `  1  PC1 [${A.ip}]  reports: Destination host unreachable.`, "", "Trace complete."] : [`Unable to resolve target system name ${t[1]}.`];
    if (/^nslookup /.test(c) && stuck("8.8.8.8")) return ["DNS request timed out.", "    timeout was 2 seconds.", "Server:  UnKnown", "Address:  8.8.8.8", "", "DNS request timed out.", "    timeout was 2 seconds.", "*** Request to UnKnown timed-out"];
    if (/^ipconfig \/flushdns/.test(c)) return ["Windows IP Configuration", "", "Successfully flushed the DNS Resolver Cache."];
    if (/^ipconfig \/displaydns/.test(c)) return ["Windows IP Configuration", "", "    www.example.com", "    ----------------------------------------", "    Record Name . . . . . : www.example.com", "    Record Type . . . . . : 1", "    Time To Live  . . . . : 3412", "    A (Host) Record . . . : 93.184.216.34"];
    if (/^ipconfig/.test(c)) return nic(false);
    if (/^arp -a/.test(c)) return ["", `Interface: ${A.ip} --- 0x4`, "  Internet Address      Physical Address      Type", ...d.arp.map(([ip, mac]) => `  ${pad(ip, 22)}${pad(mac, 22)}dynamic`), "  192.168.1.255         ff-ff-ff-ff-ff-ff     static"];
    if (/^arp -d/.test(c)) { d.arp = []; return []; }
    if (/^ping /.test(c)) {
      w.traffic++;
      const target = t[t.length - 1], dnsBlocked = !isIp(target) && pcPath(d, "8.8.8.8", "udp", 53), ip = isIp(target) ? target : dnsBlocked ? null : resolve(d, target);
      if (!ip) return [`Ping request could not find host ${target}. Please check the name and try again.`];
      const via = pcPath(d, ip, "icmp");
      if (!inNet(ip, "192.168.1.0", "255.255.255.0") && !d.arp.some(a => a[0] === "192.168.1.1")) d.arp.unshift(["192.168.1.1", winMac(macAt("router", 1, 2))]);   // off the LAN: the gateway's MAC first
      if (via && via.deny) return ["", `Pinging ${isIp(target) ? ip : `${target} [${ip}]`} with 32 bytes of data:`, ...Array(4).fill(`Reply from ${via.deny}: Destination net unreachable.`), "", `Ping statistics for ${ip}:`, "    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),"];
      if (via && via.drop) return ["", `Pinging ${isIp(target) ? ip : `${target} [${ip}]`} with 32 bytes of data:`, ...Array(4).fill("Request timed out."), "", `Ping statistics for ${ip}:`, "    Packets: Sent = 4, Received = 0, Lost = 4 (100% loss),"];
      // an address on the PC's own LAN is learned by ARP; Cisco devices answer with TTL 255, Windows hosts with 128, less one per router crossed
      const local = inNet(ip, "192.168.1.0", "255.255.255.0"), cisco = /\.(1|2|254)$/.test(ip);
      if (local && !d.arp.some(a => a[0] === ip)) d.arp.push([ip, winMac(lanMac(w, ip))]);
      const ttl = local ? (cisco ? 255 : 128) : cisco ? 254 : 126;
      return ["", `Pinging ${isIp(target) ? ip : `${target} [${ip}]`} with 32 bytes of data:`, ...Array(4).fill(`Reply from ${ip}: bytes=32 time=1ms TTL=${ttl}`), "", `Ping statistics for ${ip}:`, "    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),", "Approximate round trip times in milli-seconds:", "    Minimum = 1ms, Maximum = 1ms, Average = 1ms"];
    }
    if (/^tracert /.test(c) && isIp(t[1] || "")) { const via = pcPath(d, t[1], "icmp");
      if (via && via.deny) { w.traffic++; const hops = via.hop === 1 ? [] : ["  1    <1 ms    <1 ms    <1 ms  192.168.1.1", ...(via.deny !== "192.168.1.1" ? ["  2     1 ms     1 ms     1 ms  " + via.deny] : [])];
        return ["", `Tracing route to ${t[1]} over a maximum of 30 hops`, "", ...hops, `  ${hops.length + 1}  ${via.deny}  reports: Destination net unreachable.`, "", "Trace complete."]; }
      if (via && via.drop) { w.traffic++;
        const r1 = labDev(w, "R1"), gi = r1.ifs["GigabitEthernet0/1"], e0 = r1.ifs["GigabitEthernet0/0"], te = { proto: "icmp", icmp: "time-exceeded", src: "10.0.12.2", dst: "192.168.1.10" };
        const r2back = (!e0 || !e0.acl || !e0.acl.in || aclPermits(r1, e0.acl.in, te)) && (!gi.acl || !gi.acl.out || aclPermits(r1, gi.acl.out, te));
        const local = Object.values(r1.ifs).some(i => i.ip && inNet(t[1], i.ip, i.mask)), hops = ["  1    <1 ms    <1 ms    <1 ms  192.168.1.1", ...(local ? [] : [r2back ? "  2     1 ms     1 ms     1 ms  10.0.12.2" : "  2     *        *        *     Request timed out."])];
        return ["", `Tracing route to ${t[1]} over a maximum of 30 hops`, "", ...hops, ...Array.from({ length: 30 - hops.length }, (_, k) => `${String(hops.length + k + 1).padStart(3)}     *        *        *     Request timed out.`), "", "Trace complete."]; } }
    if (/^tracert /.test(c)) { w.traffic++; return ["", `Tracing route to ${t[1]} over a maximum of 30 hops`, "", "  1    <1 ms    <1 ms    <1 ms  192.168.1.1", "  2     1 ms     1 ms     1 ms  10.0.12.2", `  3     2 ms     2 ms     2 ms  ${t[1]}`, "", "Trace complete."]; }
    // nslookup asks the PC's DNS server, 8.8.8.8 (dns.google): an A record, an MX record (-type=mx) or a PTR (an address).
    // A query an ACL blocks on the way (UDP 53) times out
    if (/^nslookup /.test(c) && pcPath(d, "8.8.8.8", "udp", 53)) return ["DNS request timed out.", "    timeout was 2 seconds.", "Server:  UnKnown", "Address:  8.8.8.8", "", "DNS request timed out.", "    timeout was 2 seconds.", `*** Request to UnKnown timed-out`];
    const SRV = ["Server:  dns.google", "Address:  8.8.8.8", ""], nx = q => [...SRV, `*** dns.google can't find ${q}: Non-existent domain`];
    if (/^nslookup -type=mx /i.test(c)) { const dom = t[2].toLowerCase();
      return MX[dom] ? [...SRV, "Non-authoritative answer:", `${dom}\tMX preference = 10, mail exchanger = ${MX[dom]}`] : ZONE[dom] ? [...SRV, `*** No mail exchanger (MX) records available for ${dom}`] : nx(dom); }
    if (/^nslookup \d+\.\d+\.\d+\.\d+/.test(c)) { const ip = t[1], rev = ip.split(".").reverse().join(".") + ".in-addr.arpa";
      return PTR[ip] ? [...SRV, `Name:    ${PTR[ip]}`, `Address:  ${ip}`] : nx(rev); }
    if (/^nslookup /.test(c)) { const ip = resolve(d, t[1]); return ip ? [...SRV, "Non-authoritative answer:", `Name:    ${t[1]}`, `Address:  ${ip}`] : nx(t[1]); }
    if (/^route print|^netstat -r/.test(c)) return ["IPv4 Route Table", "===========================================================================", "Active Routes:", "Network Destination        Netmask          Gateway       Interface  Metric", ...(d.released || !A.gw ? [] : [`          0.0.0.0          0.0.0.0${A.gw.padStart(17)}${A.ip.padStart(17)}     25`]), ...(d.released ? [] : [`${n2ip((ip2n(A.ip) & ip2n(A.mask)) >>> 0).padStart(17)}${A.mask.padStart(17)}         On-link ${A.ip.padStart(17)}    281`]), "===========================================================================" ];
    if (/^netstat/.test(c)) return ["", "Active Connections", "", "  Proto  Local Address          Foreign Address        State", "  TCP    192.168.1.10:51544     10.2.2.80:443          ESTABLISHED", "  TCP    192.168.1.10:51552     10.2.2.80:22           ESTABLISHED"];
    return [];
  }
  /* a Linux host */
  function linux(d, t) {
    const c = t.join(" ");
    if (/^(ip (a|addr|address)( show)?|ifconfig)\b/.test(c)) return /^ifconfig/.test(c) ? ["eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500", "        inet 192.168.1.50  netmask 255.255.255.0  broadcast 192.168.1.255", "        ether 00:50:79:66:68:32  txqueuelen 1000  (Ethernet)"] : ["1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000", "    inet 127.0.0.1/8 scope host lo", "2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000", "    link/ether 00:50:79:66:68:32 brd ff:ff:ff:ff:ff:ff", "    inet 192.168.1.50/24 brd 192.168.1.255 scope global eth0"];
    if (/^(ip (r|route)|netstat -rn|route -n)\b/.test(c)) return /^ip/.test(c) ? ["default via 192.168.1.1 dev eth0 proto dhcp metric 100", "192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.50 metric 100"] : ["Kernel IP routing table", "Destination     Gateway         Genmask         Flags   MSS Window  irtt Iface", "0.0.0.0         192.168.1.1     0.0.0.0         UG        0 0          0 eth0", "192.168.1.0     0.0.0.0         255.255.255.0   U         0 0          0 eth0"];
    if (/^cat \/etc\/resolv\.conf$/.test(c)) return ["# Generated by NetworkManager", "search lab.local", "nameserver 8.8.8.8"];
    if (/^traceroute /.test(c)) return [`traceroute to ${t[1]} (${t[1]}), 30 hops max, 60 byte packets`, " 1  192.168.1.1 (192.168.1.1)  0.512 ms  0.488 ms  0.471 ms", " 2  10.0.12.2 (10.0.12.2)  1.204 ms  1.188 ms  1.172 ms", ` 3  ${t[1]} (${t[1]})  2.311 ms  2.297 ms  2.284 ms`];
    if (/^ip neigh/.test(c)) return ["192.168.1.1 dev eth0 lladdr 00:11:22:33:44:01 REACHABLE"];
    if (/^curl /.test(c)) return ['{"response": [{"hostname": "SW1", "managementIpAddress": "192.168.1.2", "platformId": "WS-C2960-24TT-L"}, {"hostname": "R1", "managementIpAddress": "10.0.12.1", "platformId": "CISCO2911/K9"}], "version": "1.0"}'];
    if (/^ansible-playbook /.test(c)) return ["", "PLAY [Back up router configs] **************************************************", "", "TASK [Run show running-config] *************************************************", "ok: [R1]", "ok: [R2]", "", "PLAY RECAP *********************************************************************", "R1                         : ok=1    changed=0    unreachable=0    failed=0", "R2                         : ok=1    changed=0    unreachable=0    failed=0"];
    if (/^ansible /.test(c)) return ["R1 | SUCCESS => {", '    "changed": false,', '    "stdout_lines": [', '        [', '            "Interface              IP-Address      OK? Method Status                Protocol",', '            "GigabitEthernet0/0     10.0.12.1       YES manual up                    up"', "        ]", "    ]", "}"];
    return [];
  }
  // after a change, any OSPF neighbor that has just come up prints its adjacency message
  function ospfUpMsgs(d, change, before) {
    before = before || []; if (!d.ospf) return [];
    return ospfNbrs(d).filter(x => !before.includes(x.n) && !(d.ospfUp || []).includes(x.n)).map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from LOADING to FULL, Loading Done`);
  }
  // configuration: change the model; print only what IOS prints
  /* What IOS refuses: a command with its value missing, a number out of range, and an address with an octet over 255. */
  const NEEDS = [["switchport access vlan", 4], ["switchport voice vlan", 4], ["switchport trunk native vlan", 5], ["switchport trunk allowed vlan", 5], ["switchport mode", 3], ["router ospf", 3], ["router eigrp", 3], ["ipv6 router ospf", 4],
    ["auto-cost reference-bandwidth", 3], ["ntp server", 3], ["clock timezone", 4], ["ip dhcp pool", 4], ["ip dhcp excluded-address", 4], ["ip default-gateway", 3], ["ip name-server", 3], ["ip host", 4], ["ip route", 5], ["ip nat inside source static", 7],
    ["ip nat inside source list", 8], ["ip nat pool", 8], ["enable secret", 3], ["ip helper-address", 3], ["ip access-group", 4], ["ip ospf cost", 4], ["ip ospf priority", 4], ["ip ospf hello-interval", 4], ["ip ospf dead-interval", 4], ["ip mtu", 3], ["logging trap", 3], ["policy-map", 2],
    ["spanning-tree mode", 3], ["channel-group", 4], ["vtp domain", 3], ["ip ssh version", 4], ["exec-timeout", 2], ["tunnel source", 3], ["tunnel destination", 3], ["encapsulation dot1q", 3], ["ip dhcp snooping vlan", 5], ["ip arp inspection vlan", 5], ["ip dhcp snooping limit rate", 6]];
  const RANGES = [["switchport access vlan", 3, 1, 4094], ["switchport voice vlan", 3, 1, 4094], ["switchport trunk native vlan", 4, 1, 4094], ["vlan", 1, 1, 4094], ["encapsulation dot1q", 2, 1, 4094], ["router ospf", 2, 1, 65535], ["router eigrp", 2, 1, 65535],
    ["auto-cost reference-bandwidth", 2, 1, 4294967], ["ip ospf cost", 3, 1, 65535], ["ip ospf priority", 3, 0, 255], ["ip ospf hello-interval", 3, 1, 65535], ["ip ospf dead-interval", 3, 1, 65535], ["switchport port-security maximum", 3, 1, 8192], ["exec-timeout", 1, 0, 35791]];
  function refused(d, mode, t) {
    const raw = String(d.rawLine || t.join(" ")), caret = k => { let at = 0, n = -1; raw.replace(/\S+/g, (w, i) => { if (++n === k) at = i; return w; }); return [" ".repeat(`${d.host}(${mode})#`.length + at) + "^", "% Invalid input detected at '^' marker.", ""]; };
    if (!/\b(remark|description|banner|hostname|password|secret|key|username)\b/i.test(raw)) { const k = t.findIndex(x => /^\d+\.\d+\.\d+\.\d+$/.test(x) && x.split(".").some(o => +o > 255)); if (k >= 0) return caret(k); }
    for (const [c, n] of NEEDS) if (starts(t, c) && t.length < n && !(c === "switchport voice vlan" && t[3])) return ["% Incomplete command."];
    if (starts(t, "network") && mode === "config-router" && (t.length < 2 || (d.rp === "ospf" && t.length < 5))) return ["% Incomplete command."];
    if (/^service-/i.test(t[0]) && starts(t, "service-policy") && !t[2]) return ["% Incomplete command."];
    if (starts(t, "spanning-tree vlan") && kw(t[3] || "", "cost") && !t[4]) return ["% Incomplete command."];
    if (starts(t, "storm-control") && kw(t[2] || "", "level")) { if (!t[3]) return ["% Incomplete command."]; const unit = /^(pps|bps)$/i.test(t[3]);   // level pps 2k 1k: a rate, where k, m and g are allowed; without the word, a percentage
      if (unit && !t[4]) return ["% Incomplete command."];
      for (const k of unit ? [4, 5] : [3, 4]) if (t[k] != null && !(unit ? /^\d+(\.\d+)?[kmg]?$/i.test(t[k]) : +t[k] >= 0 && +t[k] <= 100)) return caret(k); }
    if ((kw(t[0], "standby") || kw(t[0], "vrrp")) && /^\d+$/.test(t[1] || "")) { if (kw(t[2] || "", "priority")) { if (!t[3]) return ["% Incomplete command."]; const lo = kw(t[0], "vrrp") ? 1 : 0, hi = lo ? 254 : 255; if (!/^\d+$/.test(t[3]) || +t[3] < lo || +t[3] > hi) return caret(3); } else if (!t[2]) return ["% Incomplete command."]; }
    for (const [c, k, lo, hi] of RANGES) if (starts(t, c) && /^\d+$/.test(t[k] || "") && (+t[k] < lo || +t[k] > hi)) return caret(k);
    return null;
  }
  /* no <command>: the setting goes back to its default. The forms with side effects of their own (no ip route, no router ospf, no vlan...)
     stay with their command in config(). tests/unit/ios-no.test.js types no before every command the app teaches. */
  function undo(d, mode, t, tg) {
    const u = t.slice(1), is = c => starts(u, c), only = c => match(u, c), inIf = /^config-(if|subif|if-range)$/.test(mode), cur = d.cur && d.ifs[d.cur], arg = u[u.length - 1];
    const each = f => { tg().forEach(([n, i]) => f(i, n)); return []; }, drop = k => each(i => { delete i[k]; });
    if (is("interface") && u[1]) { const f = ifName(u.slice(1).join("")); if (!f || !d.ifs[f.long]) return [];
      if (!/^(Loopback|Tunnel|Vlan|Port-channel)/.test(f.long) && !/\./.test(f.long)) return ["% Removal of physical interfaces is not permitted."];
      const was = lineUp(d, f.long); delete d.ifs[f.long]; delete d.hsrp[f.long]; delete d.vrrp[f.long]; if (d.cur === f.long) d.cur = null;
      if (/\./.test(f.long)) return ["% Not all config may be removed and may reappear after reactivating the sub-interface"];
      return /^Loopback/.test(f.long) && was ? [`${now()}: %LINK-5-CHANGED: Interface ${f.long}, changed state to administratively down`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${f.long}, changed state to down`] : []; }
    if (inIf && cur) {
      if (is("ip address")) { if (isIp(u[2]) && u[2] !== cur.ip) return ["% Invalid address"]; return each(i => { i.ip = null; i.mask = null; delete i.dhcp; }); }
      if (is("ipv6 address")) { const a = (u[2] || "").split("/")[0]; if (!a || (kw(u[3] || "", "link-local") && cur.ll === v6(a))) delete cur.ll; if (!kw(u[3] || "", "link-local")) cur.v6 = (cur.v6 || []).filter(x => a && !(v6(x.a) === v6(a) || (kw(a, "autoconfig") && x.eui))); return []; }
      if (only("ipv6 enable")) return drop("v6en");
      if (is("description")) return each(i => { i.desc = ""; });
      if (is("speed")) return each(i => { i.speed = null; }); if (is("duplex")) return each(i => { i.duplex = null; });
      if (is("switchport trunk encapsulation")) return drop("encap");
      if (is("switchport mode")) { each((i, n) => { i.admin = "dynamic auto"; i.mode = dtpMode(d, n); }); if (d.w) settleDtp(d.w); return []; }
      if (only("switchport nonegotiate")) { drop("noneg"); if (d.w) settleDtp(d.w); return []; }
      if (is("switchport access vlan")) return each(i => { i.vlan = 1; }); if (is("switchport voice vlan")) return drop("voice");
      if (is("switchport trunk native vlan")) return each(i => { i.native = 1; });
      if (is("switchport port-security")) return each(i => { const w = u.slice(2); if (!i.ps) return;
        if (!w.length) i.ps.on = false; else if (kw(w[0], "maximum")) i.ps.max = 1; else if (kw(w[0], "violation")) i.ps.viol = "shutdown"; else if (kw(w[0], "aging")) i.ps.aging = 0;
        else if (kw(w[1] || "", "sticky")) i.ps.sticky = false; else if (kw(w[0], "mac-address")) i.ps.macs = (i.ps.macs || []).filter(m => m !== (w[1] || "").toLowerCase());
        if (!i.ps.on && i.ps.max === 1 && i.ps.viol === "shutdown" && !i.ps.sticky && !i.ps.aging && !(i.ps.macs || []).length) delete i.ps; });
      if (is("spanning-tree portfast")) return each(i => { i.portfast = false; });
      if (is("spanning-tree vlan")) return each(i => { if (i.stpCost) delete i.stpCost[+u[2]]; });
      if (is("channel-group")) return each((i, n) => { if (i.chan && d.chan[i.chan.g]) d.chan[i.chan.g].ports = d.chan[i.chan.g].ports.filter(x => x !== n); delete i.chan; });
      if (is("ip ospf cost")) return drop("ospfCost"); if (is("ip ospf priority")) return drop("ospfPri"); if (is("ip ospf network")) return drop("ospfNet");
      if (is("ip ospf") && kw(u[3] || "", "area")) return drop("ospfArea"); if (is("ipv6 ospf") && kw(u[3] || "", "area")) return drop("ospf3Area");
      if (is("standby version")) { delete d.hsrpVer[d.cur]; return []; }
      if ((kw(u[0], "standby") || (kw(u[0], "vrrp") && !kw(u[2] || "", "preempt"))) && /^\d+$/.test(u[1] || "")) { const all = kw(u[0], "standby") ? d.hsrp : d.vrrp, gs = all[d.cur] || {}, g = gs[u[1]]; if (!g) return [];
        if (!u[2]) delete gs[u[1]]; else if (kw(u[2], "ip")) delete g.vip; else if (kw(u[2], "priority")) delete g.pri; else if (kw(u[2], "preempt")) delete g.pre;
        if (gs[u[1]] && g.vip == null && g.pri == null && g.pre == null) delete gs[u[1]]; if (!Object.keys(gs).length) delete all[d.cur]; return []; }
      if (only("ip nat inside") || only("ip nat outside")) { if (cur.nat === (kw(u[2], "inside") ? "inside" : "outside")) delete cur.nat; return []; }
      if (is("storm-control") && u[1]) return each(i => { if (!i.storm) return; if (kw(u[1], "action")) delete i.storm.action; else delete i.storm[u[1].toLowerCase()]; if (!Object.keys(i.storm).length) delete i.storm; });
      if (is("ipv6 nd raguard")) return drop("raguard"); if (is("power inline")) return config(d, mode, ["power", "inline", "auto"]);
      if (is("tunnel source") && cur.tun) { delete cur.tun.src; return []; } if (is("tunnel destination") && cur.tun) { delete cur.tun.dst; return []; }
      if (is("encapsulation dot1q")) { delete cur.dot1q; delete cur.native; return []; }
      if (only("cdp enable") && !cur.nocdp) return null;
      if (is("service-policy")) return drop("policy");
      if (only("ip dhcp snooping trust")) return drop("snoopTrust"); if (is("ip dhcp snooping limit rate")) return drop("snoopRate");
      if (only("ip arp inspection trust")) return drop("daiTrust"); if (is("ip arp inspection limit")) return drop("daiRate");
    }
    if (mode === "config-line") {
      const lo = !d.vtySel || d.vtySel.lo, hi = !!d.vtySel && d.vtySel.hi, vty = (k, v) => { if (lo) d.vty[k] = v; if (hi) d.vtyHi[k] = v; return []; };
      if (is("password")) { if (d.line !== "vty" || lo) delete d.linePw[d.line || "con"]; if (d.line === "vty" && hi) d.vtyHi.pw = null; return []; }
      if (is("login")) { if (d.line === "vty") return vty("login", kw(u[1] || "", "local") ? null : "none"); d.conLogin = null; return []; }
      if (is("transport input")) return vty("transport", null); if (is("access-class")) return vty("acl", null);
      if (is("logging synchronous")) { d.logsync = false; return []; }
      if (is("exec-timeout")) { if (d.line === "vty") return vty("idle", "0 0"); d.conIdle = "0 0"; return []; }   // no exec-timeout: never log out
    }
    if (/^config-(router|rtr)$/.test(mode)) { const o = mode === "config-rtr" ? d.ospf3 : d.rp === "eigrp" ? d.eigrp : d.ospf; if (!o) return null;
      if (is("router-id") || is("eigrp router-id")) { o.rid = null; return []; }
      if (is("passive-interface") && mode === "config-rtr") { const f = ifName(u[1] || ""); if (f) o.passive = o.passive.filter(n => n !== f.long); return []; }
      if (is("auto-cost")) { o.ref = 100; return []; } if (is("default-information originate")) { o.def = false; return []; } }
    if (/^config-(std|ext)-nacl$/.test(mode) && d.curAcl && /^(permit|deny|remark)/i.test(u[0] || "")) { const a = d.acls[d.curAcl], x = aceText(u, a.type === "Extended"); a.lines = a.lines.filter(l => l.text !== x); return []; }
    if (mode === "dhcp-config" && d.curPool) { const p = d.dhcp.pools[d.curPool]; if (is("network")) { delete p.net; delete p.mask; return []; } for (const [c, k] of [["default-router", "gw"], ["dns-server", "dns"], ["domain-name", "domain"], ["lease", "lease"]]) if (is(c)) { delete p[k]; return []; } }
    if (mode === "config-cmap" && is("match") && d.curCmap) { d.qos.cmaps[d.curCmap].match = ""; return []; }
    if (/^config-pmap/.test(mode) && d.curPmap && is("class")) { const p = d.qos.pmaps[d.curPmap]; p.classes = p.classes.filter(c => c.name !== u[1]); return []; }
    if (mode === "config-pmap-c" && d.curClass) { d.curClass.actions = d.curClass.actions.filter(a => a !== u.join(" ")); return []; }
    if (mode === "config-vlan" && is("name") && d.curVlan) { d.vlans[d.curVlan] = "VLAN" + String(d.curVlan).padStart(4, "0"); return []; }
    if (/^config-(server-tacacs|radius-server)$/.test(mode) && d.curServer) { for (const k of ["address", "key"]) if (is(k)) { d.curServer.lines = d.curServer.lines.filter(x => !x.startsWith(k)); return []; } }
    if (mode === "config-nd-raguard" && is("device-role") && d.curRag) { d.raguard[d.curRag].role = "host"; return []; }
    // global commands
    if (is("hostname")) { d.host = d.kind === "switch" ? "Switch" : "Router"; if (!d.names.includes(d.host)) d.names.push(d.host); return []; }
    if (is("enable secret")) { d.secret = false; return []; } if (is("enable password")) { d.enablePw = null; return []; }
    if (is("username") && u[1]) { d.users = (d.users || []).filter(x => x.name !== u[1]); return ["This operation will remove all username related configurations with same name.Do you want to continue? [confirm]"]; }
    if (only("service password-encryption")) { d.pwEnc = false; return []; }
    if (is("crypto key generate rsa")) return ["% Use 'crypto key zeroize rsa' to delete signature keys."];
    if (is("ip ssh version")) { d.ssh.ver = null; return []; }
    if (only("ipv6 unicast-routing")) { d.v6routing = false; d.v6routingSet = false; return []; } if (is("ipv6 router ospf")) { delete d.ospf3; for (const i of Object.values(d.ifs)) delete i.ospf3Area; return []; }
    if (is("router eigrp") && d.kind === "router") { d.eigrp = null; d.routes = d.routes.filter(x => x.proto !== "eigrp"); return []; }
    if (only("ip routing") && d.kind === "switch") { d.routing = false; return []; } if (is("ip default-gateway")) { d.gw = null; d.gwSet = false; return []; }
    if (is("spanning-tree portfast bpduguard")) { d.stp.bpduDefault = false; return []; } if (is("spanning-tree portfast default")) { d.stp.pfDefault = false; return []; }
    if (is("spanning-tree mode") && d.stp) { d.stp.mode = "pvst"; return []; } if (is("spanning-tree vlan") && d.stp && u[3]) { for (const v of parseVlans(u[2])) delete d.stp.prio[v]; return []; }
    if (is("vtp mode") && d.vtp) { d.vtp.mode = "server"; return ["Resetting device to VTP SERVER mode."]; }
    if (is("clock timezone")) { d.tz = null; return []; } if (only("ip dns server")) { d.dnsServer = false; return []; }
    if (is("ip name-server")) { d.ns = u[2] ? d.ns.filter(x => !u.slice(2).includes(x)) : []; d.nsSet = d.ns.length > 0; return []; } if (is("ip host")) { delete d.hosts[u[2]]; return []; }
    if (is("ip dhcp excluded-address")) { d.dhcp.excl = d.dhcp.excl.filter(([a, b]) => !(a === u[3] && (b || null) === (u[4] || null))); return []; }
    if (is("ip dhcp pool") && u[3]) { delete d.dhcp.pools[u[3]]; d.dhcp.order = d.dhcp.order.filter(x => x !== u[3]); return []; }
    if (is("ip access-list") && u[3]) { delete d.acls[u[3]]; return []; }
    if (is("ip nat inside source static") && d.nat) { d.nat.statics = d.nat.statics.filter(x => !(x.local === u[5] && x.global === u[6])); return []; } if (is("ip nat pool") && d.nat) { delete d.nat.pools[u[3]]; return []; }
    if (only("ip scp server enable")) { d.scp = false; return []; } if (is("boot system")) { d.boot = null; return []; }
    if (only("aaa new-model")) { d.aaa = null; return []; } if (is("aaa") && d.aaa && u[1]) { const head = u.slice(0, 4).join(" "); d.aaa.lines = d.aaa.lines.filter(x => !x.startsWith(head)); return []; }
    if ((is("tacacs server") || is("radius server")) && d.aaa) { const k = kw(u[0], "tacacs") ? "tacacs" : "radius"; d.aaa.servers = (d.aaa.servers || []).filter(x => !(x.kind === k && x.name === u[2])); return []; }
    if (is("ipv6 nd raguard policy") && d.raguard) { delete d.raguard[u[4]]; return []; } if (is("monitor session") && d.span) { delete d.span[u[2]]; return []; }
    if (is("logging buffered")) { d.log.buffered = null; return []; } if (is("logging trap")) { d.log.trap = "informational"; return []; } if (only("logging console")) { d.log.console = null; return []; }
    if (is("logging host") || (kw(u[0], "logging") && isIp(u[1]))) { d.log.hosts = d.log.hosts.filter(x => x !== arg); return []; }
    if (is("class-map")) { delete d.qos.cmaps[arg]; return []; } if (is("policy-map")) { delete d.qos.pmaps[arg]; return []; }
    if (only("ip dhcp snooping") && d.snoop) { d.snoop.on = false; return []; } if (is("ip dhcp snooping vlan") && d.snoop) { const x = new Set(parseVlans(u[4])); d.snoop.vlans = d.snoop.vlans.filter(v => !x.has(v)); return []; }
    if (is("ip arp inspection vlan") && d.dai) { const x = new Set(parseVlans(u[4])); d.dai.vlans = d.dai.vlans.filter(v => !x.has(v)); return []; } if (is("ip arp inspection validate") && d.dai) { d.dai.validate = []; return []; }
    const kept = KEEP.find(k => starts(u, k)); if (kept) { const gone = (kept + " " + u.slice(kept.split(" ").length).join(" ")).trim().toLowerCase(); for (const b of inIf ? tg().map(([, i]) => i) : [d]) b.extra = (b.extra || []).filter(x => !x.toLowerCase().startsWith(gone)); return []; }
    return null;
  }
  const KEEP = ["ntp source", "ntp update-calendar", "ntp authenticate", "ntp authentication-key", "ntp trusted-key", "errdisable recovery cause", "errdisable recovery interval", "ip ftp username", "ip ftp password", "logging facility",
    "mls qos trust", "mls qos", "port-channel load-balance", "arp access-list", "ip arp inspection filter"];
  function config(d, mode, t) {
    if (/^config-(if|if-range)$/.test(mode) && !d.cur && d.ifs) d.cur = defaultIf(d);
    const one = ifOf(t), rng = rangeOf(t);
    // the interfaces the next commands apply to: the one selected, or every port in an interface range
    const tg = () => (d.range && mode === "config-if-range" ? d.range : d.cur ? [d.cur] : []).map(n => [n, d.ifs[n]]).filter(([, i]) => i);
    const cur = d.cur && d.ifs[d.cur];
    { const bad = refused(d, mode, kw(t[0], "no") ? ["no"] : t) || (kw(t[0], "no") && t[1] ? undo(d, mode, t, tg) : null); if (bad) return bad; }
    if (starts(t, "hostname") && t[1]) { d.host = t[1]; if (!d.names.includes(t[1])) d.names.push(t[1]); return []; }
    if (rng) { d.range = rng; rng.forEach(n => { d.ifs[n] = d.ifs[n] || newIf(d, n); }); d.cur = rng[0]; return []; }
    if (one) {
      d.range = null;
      const fresh = !d.ifs[one]; if (fresh) d.ifs[one] = newIf(d, one);
      d.cur = one;
      if (fresh && /^Loopback/.test(one)) return [`${now()}: %LINK-3-UPDOWN: Interface ${one}, changed state to up`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${one}, changed state to up`];
      if (fresh && /^Tunnel/.test(one)) return [`${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${one}, changed state to down`];
      return [];
    }
    if (starts(t, "default interface")) { const f = ifName(t[2] || ""); if (f && d.ifs[f.long]) { d.ifs[f.long] = newIf(d, f.long); d.ifs[f.long].up = true; } return f ? [`Interface ${f.long} set to default configuration`] : []; }
    if (isNoShut(t) && tg().length) {
      const out = [];
      for (const [n, i] of tg()) { if (i.up) continue; const before = lineUp(d, n); i.up = true; if (i.err) i.err = null;
        if (/^Vlan/.test(n)) { if (lineUp(d, n)) out.push(`${now()}: %LINK-3-UPDOWN: Interface ${n}, changed state to up`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to up`); continue; }
        if (!/\./.test(n)) out.push(`${now()}: %LINK-3-UPDOWN: Interface ${n}, changed state to up`);
        if (lineUp(d, n) && !before) out.push(`${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to up`);
        out.push(...tripBpdu(d, n), ...psCheck(d, n)); }
      return out;
    }
    if (isShut(t) && tg().length) {
      const out = [];
      for (const [n, i] of tg()) { if (!i.up) continue; const was = lineUp(d, n), nb = ospfNbrs(d).filter(x => x.n === n); i.up = false; delete i.ospfPriElected;
        out.push(`${now()}: %LINK-5-CHANGED: Interface ${n}, changed state to administratively down`);
        if (was) out.push(`${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to down`);
        nb.forEach(x => out.push(`${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${n} from FULL to DOWN, Neighbor Down: Interface down or detached`)); }
      return out;
    }
    if (starts(t, "ip address dhcp") && cur) return dhcpClient(d);
    if (starts(t, "ip address") && cur && isIp(t[2]) && !t[3] && !kw(t[2], "dhcp")) return ["% Incomplete command."];
    if (starts(t, "ip address") && cur && isIp(t[2])) {
      const mask = isIp(t[3]) ? t[3] : "255.255.255.0";
      for (const [n, i] of Object.entries(d.ifs)) if (n !== d.cur && i.ip && (inNet(t[2], i.ip, i.mask) || inNet(i.ip, t[2], mask))) return [`% ${netOf(t[2], mask)} overlaps with ${n}`];
      if (d.kind === "switch" && !isRouted(d.cur) && !cur.routed) return ["                    ^", "% Invalid input detected at '^' marker.", "(a switch port needs no switchport before it can take an IP address)"];
      if (/\./.test(d.cur) && !cur.dot1q) return ["% Configuring IP routing on a LAN subinterface is only allowed if that subinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q, or ISL vLAN."];
      cur.ip = t[2]; cur.mask = mask; delete cur.dhcp; return [];   // a static address replaces ip address dhcp
    }
    if (starts(t, "ipv6 address") && cur) {
      const a = t[2] || "";
      if (kw(t[3] || "", "link-local")) { cur.ll = v6(a); return []; }
      if (kw(a, "autoconfig")) { cur.v6 = [...(cur.v6 || []).filter(x => !x.seed), { a: "2001:db8:0:12::", p: 64, eui: true }]; return []; }
      const [addr, plen] = a.split("/"); cur.v6 = [...(cur.v6 || []).filter(x => !x.seed), { a: addr, p: +plen || 64, eui: kw(t[3] || "", "eui-64") }]; return [];
    }
    if (match(t, "ipv6 enable") && cur) { cur.v6en = true; return []; }
    if (match(t, "ipv6 unicast-routing")) { d.v6routing = true; d.v6routingSet = true; return []; }
    if (starts(t, "ipv6 route") && t[2]) {
      // ipv6 route PREFIX [INTERFACE] [NEXT-HOP] [AD]: a number at the end is the administrative distance
      const rest = t.slice(3), ad = rest.length && /^\d{1,3}$/.test(rest[rest.length - 1]) ? +rest.pop() : 1;
      const [net, p] = t[2].split("/"), hasIf = rest[0] && ifName(rest[0]) && !/:/.test(rest[0]);
      const r = { net, p: +p || 0, ad, out: hasIf ? ifName(rest[0]).long : null, via: hasIf ? rest[1] || null : rest[0] || null };
      if (r.via && /^fe80/i.test(r.via) && !r.out) return ["% Interface has to be specified for a link-local nexthop"];
      d.v6routes = d.v6routes.filter(x => !(x.seed && v6net(x.net, x.p) === v6net(r.net, r.p))); d.v6routes.push(r); return [];
    }
    if (kw(t[0], "no") && starts(t.slice(1), "ipv6 route") && t[3]) {
      const [net, p] = t[3].split("/"), rest = t.slice(4).filter(x => !/^\d{1,3}$/.test(x)), out = rest[0] && !/:/.test(rest[0]) && ifName(rest[0]) ? ifName(rest[0]).long : null, via = out ? rest[1] : rest[0], n = d.v6routes.length;
      d.v6routes = d.v6routes.filter(x => !(v6net(x.net, x.p) === v6net(net, +p || 0) && (!out || x.out === out) && (!via || (x.via && v6(x.via) === v6(via)))));
      return d.v6routes.length === n ? ["%No matching route to delete"] : [];
    }
    // mac-address H.H.H on a router interface: the address the interface uses from now on (no mac-address restores the burned in one)
    if (kw(t[0], "mac-address") && cur && d.kind === "router") { if (!/^[0-9a-f]{1,4}\.[0-9a-f]{1,4}\.[0-9a-f]{1,4}$/i.test(t[1] || "")) return ["% Incomplete command."]; d.ifs[d.cur].mac = t[1].split(".").map(x => x.padStart(4, "0")).join(".").toLowerCase(); return []; }
    if (kw(t[0], "no") && kw(t[1] || "", "mac-address") && cur && d.kind === "router") { delete d.ifs[d.cur].mac; return []; }
    if (starts(t, "description") && cur) { const raw = String(d.rawLine || "").trim().replace(/^\S+\s*/, "") || t.slice(1).join(" "); tg().forEach(([, i]) => { i.desc = raw; }); return []; }
    if (starts(t, "speed") && cur) { tg().forEach(([, i]) => { i.speed = kw(t[1], "auto") ? null : t[1]; }); return []; }
    if (starts(t, "duplex") && cur) { tg().forEach(([, i]) => { i.duplex = kw(t[1], "auto") ? null : (t[1] || "").toLowerCase().startsWith("h") ? "half" : "full"; }); return []; }
    if (match(t, "no switchport") && cur) { tg().forEach(([, i]) => { i.routed = true; i.mode = null; }); return []; }
    if (match(t, "switchport trunk encapsulation dot1q") && cur) { if (d.kind === "switch" && d.model !== 3560) return [" ".repeat(`${d.host}(${mode})#switchport trunk `.length) + "^", "% Invalid input detected at '^' marker."]; tg().forEach(([, i]) => { i.encap = true; }); return []; }
    if (starts(t, "switchport mode") && cur) {
      const m = t.slice(2).join(" ").toLowerCase(), admin = /^t/.test(m) ? "trunk" : /^a/.test(m) ? "access" : /des/.test(m) ? "dynamic desirable" : /auto/.test(m) ? "dynamic auto" : "access";
      if (admin === "trunk" && d.kind === "switch" && d.model === 3560 && !cur.encap && !d.range) return [`Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.`];
      const out = [];
      for (const [n, i] of tg()) { const before = i.mode;
        // a dynamic port trunks on an uplink to another switch (which trunks or negotiates), and stays access toward a host
        Object.assign(i, { admin }); const op = /^Port-channel/.test(n) ? (admin === "access" ? "access" : "trunk") : dtpMode(d, n);
        Object.assign(i, { mode: op }); if (i.chan) continue;
        if (before !== op && op === "trunk" && i.up && i.proto && d.kind === "switch") out.push(`${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to down`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to up`);
        if (/^Port-channel/.test(n)) for (const p of ((d.chan || {})[n.replace(/\D/g, "")] || { ports: [] }).ports) Object.assign(d.ifs[p], { admin, mode: op }); }
      if (d.w) settleDtp(d.w);
      return out;
    }
    if (match(t, "switchport nonegotiate") && cur) { tg().forEach(([, i]) => { i.noneg = true; }); if (d.w) settleDtp(d.w); return []; }
    if (starts(t, "switchport access vlan") && cur) { const v = +t[3]; tg().forEach(([, i]) => { i.vlan = v; }); if (!d.vlans[v]) { d.vlans[v] = "VLAN" + String(v).padStart(4, "0"); return ["% Access VLAN does not exist. Creating vlan " + v]; } return []; }
    if (starts(t, "switchport voice vlan") && cur) { const v = +t[3]; tg().forEach(([, i]) => { i.voice = v; }); if (!d.vlans[v]) { d.vlans[v] = "VLAN" + String(v).padStart(4, "0"); return ["% Voice VLAN does not exist. Creating vlan " + v]; } return []; }
    if (starts(t, "switchport trunk native vlan") && cur) { tg().forEach(([, i]) => { i.native = +t[4]; });
      // CDP carries each end's native VLAN: on the uplink to the other switch, a mismatch is logged, as IOS does
      const n = d.cur;
      if (d.kind === "switch" && d.cdp && !d.range && n === d.up[0] && d.ifs[n].mode === "trunk" && lineUp(d, n)) {
        const peerName = `SW${d.n === 1 ? 2 : 1}`, peer = find(d.w, peerName), pn = peer && peer.up ? peer.up[0] : n, pi = peer && peer.ifs && peer.ifs[pn];
        const theirs = (pi && pi.native) || 1, mine = d.ifs[n].native || 1;
        if (theirs !== mine) return [`${now()}: %CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on ${n} (${mine}), with ${peerName} ${pn} (${theirs}).`];
      }
      return []; }
    if (starts(t, "switchport trunk allowed vlan") && cur) {
      const op = (t[4] || "").toLowerCase(), list = t.slice(5).join("");
      for (const [, i] of tg()) {
        const now0 = new Set(allowedSet(i));
        if (kw(op, "add")) parseVlans(list).forEach(v => now0.add(v)), i.allowed = now0;
        else if (kw(op, "remove")) { parseVlans(list).forEach(v => now0.delete(v)); i.allowed = now0; }
        else if (kw(op, "except")) { const x = parseVlans(list); i.allowed = new Set([...ALL].filter(v => !x.has(v))); }
        else if (kw(op, "all")) i.allowed = null; else if (kw(op, "none")) i.allowed = new Set();
        else i.allowed = parseVlans(t.slice(4).join(","));
        if (i.allowed && i.allowed.size === 4094) i.allowed = null;
      }
      return [];
    }
    if (starts(t, "switchport port-security") && cur) {
      const rest = t.slice(2);
      for (const [n, i] of tg()) {
        if (!rest.length) { if (i.admin && i.admin.startsWith("dynamic")) return [`Command rejected: ${n} is a dynamic port.`]; i.ps = i.ps || { max: 1, viol: "shutdown", sticky: false, aging: 0 }; i.ps.on = true; continue; }
        i.ps = i.ps || { max: 1, viol: "shutdown", sticky: false, aging: 0 };
        if (kw(rest[0], "maximum")) i.ps.max = +rest[1]; else if (kw(rest[0], "violation")) i.ps.viol = ["protect", "restrict", "shutdown"].find(v => v.startsWith((rest[1] || "").toLowerCase())) || "shutdown";
        else if (kw(rest[0], "mac-address") && kw(rest[1] || "", "sticky")) i.ps.sticky = true; else if (kw(rest[0], "aging") && kw(rest[1] || "", "time")) i.ps.aging = +rest[2];
        else if (kw(rest[0], "mac-address") && /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(rest[1] || "")) { i.ps.macs = [...new Set([...(i.ps.macs || []), rest[1].toLowerCase()])]; }
      }
      return tg().flatMap(([n]) => psCheck(d, n));
    }
    if (starts(t, "vlan") && /^\d+$/.test(t[1] || "") && /^config(-vlan)?$/.test(mode)) { if (!d.vlans) return []; if (!d.vlans[t[1]]) d.vlans[t[1]] = "VLAN" + String(t[1]).padStart(4, "0"); d.curVlan = t[1]; return []; }
    if (starts(t, "name") && mode === "config-vlan" && d.curVlan) { d.vlans[d.curVlan] = t[1]; return []; }
    if (kw(t[0], "no") && kw(t[1] || "", "vlan") && /^\d+$/.test(t[2] || "") && /^config(-vlan)?$/.test(mode) && d.vlans) {
      const v = +t[2]; if (v === 1 || (v >= 1002 && v <= 1005)) return [`%Default VLAN ${v} may not be deleted.`];
      delete d.vlans[v]; return []; }
    if (starts(t, "spanning-tree portfast") && mode !== "config" && cur) { tg().forEach(([, i]) => { i.portfast = true; });
      return ["%Warning: portfast should only be enabled on ports connected to a single", " host. Connecting hubs, concentrators, switches, bridges, etc... to this", " interface  when portfast is enabled, can cause temporary bridging loops.", " Use with CAUTION", "", `%Portfast has been configured on ${d.cur} but will only`, " have effect when the interface is in a non-trunking mode."]; }
    if (starts(t, "spanning-tree guard") && cur && t[2]) { const g = (t[2] || "").toLowerCase(); tg().forEach(([, i]) => { i.rootGuard = /^r/.test(g); i.loopGuard = /^l/.test(g); }); return []; }
    if (kw(t[0], "no") && starts(t.slice(1), "spanning-tree guard") && cur) { tg().forEach(([, i]) => { i.rootGuard = false; i.loopGuard = false; }); return []; }
    if (kw(t[0], "no") && starts(t.slice(1), "spanning-tree bpduguard") && cur) { tg().forEach(([, i]) => { i.bpduguard = false; }); return []; }
    if (starts(t, "spanning-tree bpduguard enable") && cur) { tg().forEach(([, i]) => { i.bpduguard = true; }); return tg().flatMap(([n]) => tripBpdu(d, n)); }
    if (starts(t, "spanning-tree guard") && cur) { tg().forEach(([, i]) => { i.guard = t[2]; }); return []; }
    if (starts(t, "spanning-tree portfast bpduguard default")) { d.stp.bpduDefault = true; return []; }
    if (starts(t, "spanning-tree portfast default")) { d.stp.pfDefault = true; return ["%Warning: this command enables portfast by default on all interfaces. You", " should now disable portfast explicitly on switched ports leading to hubs,", " switches and bridges as they may create temporary bridging loops."]; }
    if (starts(t, "spanning-tree mode") && d.stp) { d.stp.mode = (t[2] || "").toLowerCase().startsWith("r") ? "rapid-pvst" : "pvst"; return []; }
    if (starts(t, "spanning-tree vlan") && d.stp && cur && /^config-if/.test(mode)) { const v = +t[2]; tg().forEach(([, i]) => { if (kw(t[3], "cost")) (i.stpCost = i.stpCost || {})[v] = +t[4]; }); return []; }
    if (starts(t, "spanning-tree vlan") && d.stp) {
      for (const v of parseVlans(t[2])) {
        if (kw(t[3], "priority")) { const pr = +t[4]; if (!/^\d+$/.test(t[4] || "") || pr % 4096 || pr > 61440) return ["% Bridge Priority must be in increments of 4096.", "% Allowed values are:", "  0     4096  8192  12288 16384 20480 24576 28672", "  32768 36864 40960 45056 49152 53248 57344 61440"]; d.stp.prio[v] = pr; }
        if (kw(t[3], "root")) {
          // the macro: primary goes to 24576, or 4096 below the current root if that is already lower; secondary to 28672
          const others = d.w.devs.filter(x => x.kind === "switch" && x !== d).map(x => prioOf(x, v)), low = others.length ? Math.min(...others) : 24576;
          d.stp.prio[v] = kw(t[4], "primary") ? (low <= 24576 ? Math.max(0, low - 4096) : 24576) : 28672;
        }
      }
      return [];
    }
    if (starts(t, "channel-group") && cur) {
      const g = t[1], mode2 = (t[3] || "on").toLowerCase(); d.chan = d.chan || {};
      const c = d.chan[g] = d.chan[g] || { proto: /^(active|passive)/.test(mode2) ? "LACP" : /^(desirable|auto)/.test(mode2) ? "PAgP" : "-", ports: [] }, fresh = !d.ifs["Port-channel" + g];
      // a port bundled toward the other switch is one of the two uplinks, cabled to it: its link is up
      for (const [n, i] of tg()) { if (!c.ports.includes(n)) c.ports.push(n); i.chan = { g, mode: mode2 }; if (d.kind === "switch" && (d.up || []).includes(n)) i.proto = true; }
      if (fresh) { d.ifs["Port-channel" + g] = IF({ routed: tg().some(([, i]) => i.routed), admin: (cur || {}).admin, mode: tg().some(([, i]) => i.routed) ? null : (cur || {}).mode }); return [`Creating a port-channel interface Port-channel ${g}`]; }
      return [];
    }
    if (starts(t, "vtp domain") && d.vtp) { const old = d.vtp.domain; d.vtp.domain = t[2]; return [`Changing VTP domain name from ${old} to ${t[2]}`]; }
    if (starts(t, "vtp mode") && d.vtp) { const m = ["server", "client", "transparent", "off"].find(x => x.startsWith((t[2] || "").toLowerCase())) || "server"; d.vtp.mode = m; return [`Setting device to VTP ${m[0].toUpperCase() + m.slice(1)} mode for VLANS.`]; }
    if (match(t, "ip routing")) { if (d.kind === "switch") d.routing = true; return []; }
    if (starts(t, "ip default-gateway")) { d.gw = t[2]; d.gwSet = true; return []; }
    if (starts(t, "ip route") && t.length >= 5) {
      const sOut = ifName(t[4]) && !isIp(t[4]) ? ifName(t[4]).long : null, rest = t.slice(sOut ? 5 : 4);
      const via = isIp(rest[0] || "") ? rest.shift() : null, ad = /^\d+$/.test(rest[0] || "") ? +rest[0] : 1, p = m2p(t[3]);
      if (!via && !sOut) return [];
      // your route replaces the example route to the same prefix, unless yours is a backup (a higher AD), which leaves it in place
      d.routes = d.routes.filter(r => !(r.seed && r.net === t[2] && r.p === p && ad <= r.ad) && !(r.code[0] === "S" && r.net === t[2] && r.p === p && r.via === via && (r.sOut || null) === sOut));
      d.routes.push({ code: t[2] === "0.0.0.0" ? "S*" : "S", net: t[2], p, ad, metric: 0, via, ...(sOut ? { sOut } : {}) }); return [];
    }
    if (kw(t[0], "no") && starts(t.slice(1), "ip route")) { const p = m2p(t[4] || "0.0.0.0"), o = t[5] && ifName(t[5]) && !isIp(t[5]) ? ifName(t[5]).long : null, v = o ? t[6] : t[5];
      d.routes = d.routes.filter(r => !(r.code[0] === "S" && r.net === t[3] && r.p === p && (!o || r.sOut === o) && (!v || !isIp(v) || r.via === v))); return []; }
    // HSRP and VRRP
    if (starts(t, "standby version") && cur) { d.hsrpVer[d.cur] = +t[2]; return []; }
    if (starts(t, "standby") && cur && /^\d+$/.test(t[1] || "")) {
      const g = t[1], gs = d.hsrp[d.cur] = d.hsrp[d.cur] || {}, h = gs[g] = gs[g] || {};
      if (kw(t[2], "ip")) { h.vip = t[3]; h.t = ++HSRP_T; const s = hsrpState(d, d.cur, g); if (!vipOk(d, d.cur, h.vip)) return ["% Warning: address is not within a subnet on this interface"]; if (!lineUp(d, d.cur)) return []; return [`${now()}: %HSRP-5-STATECHANGE: ${d.cur} Grp ${g} state Speak -> Standby`, ...(s.active ? [`${now()}: %HSRP-5-STATECHANGE: ${d.cur} Grp ${g} state Standby -> Active`] : [])]; }
      const wasActive = h.vip ? hsrpState(d, d.cur, g).active : false;
      if (kw(t[2], "priority")) h.pri = +t[3]; if (kw(t[2], "preempt")) h.pre = true;
      if (h.vip && !wasActive && hsrpState(d, d.cur, g).active) return [`${now()}: %HSRP-5-STATECHANGE: ${d.cur} Grp ${g} state Standby -> Active`];
      return [];
    }
    if (kw(t[0], "no") && kw(t[1] || "", "vrrp") && /^\d+$/.test(t[2] || "") && kw(t[3] || "", "preempt") && cur) { const gs = d.vrrp[d.cur] = d.vrrp[d.cur] || {}; (gs[t[2]] = gs[t[2]] || {}).pre = false; return []; }   // any vrrp N command creates the group
    if (starts(t, "vrrp") && cur && /^\d+$/.test(t[1] || "")) {
      const g = t[1], gs = d.vrrp[d.cur] = d.vrrp[d.cur] || {}, v = gs[g] = gs[g] || {};
      if (kw(t[2], "ip")) { v.vip = t[3]; v.t = ++HSRP_T; const st = vrrpState(d, d.cur, g); if (st.init) return [];
        if (st.owner) return [`${now()}: %VRRP-6-STATECHANGE: ${d.cur} Grp ${g} state Init -> Master`];
        return [`${now()}: %VRRP-6-STATECHANGE: ${d.cur} Grp ${g} state Init -> Backup`, ...(st.master ? [`${now()}: %VRRP-6-STATECHANGE: ${d.cur} Grp ${g} state Backup -> Master`] : [])]; }
      if (kw(t[2], "priority")) v.pri = +t[3]; if (kw(t[2], "preempt")) v.pre = true; return [];   // a state change is logged by run()
    }
    // passwords, users, SSH
    if (starts(t, "crypto key generate rsa")) {
      if (/^router$/i.test(d.host)) return ["% Please define a hostname other than Router."];
      if (!d.domain) return ["% Please define a domain-name first."];
      const bits = (t.find((x, k) => kw(t[k - 1] || "", "modulus")) || null), was = d.ssh.key; d.ssh.key = true;
      return [`The name for the keys will be: ${d.host}.${d.domain}`, ...(bits ? [""] : ["Choose the size of the key modulus in the range of 360 to 4096 for your", "  General Purpose Keys. Choosing a key modulus greater than 512 may take", "  a few minutes.", "", "How many bits in the modulus [512]: 2048"]), `% The key modulus size is ${bits || 2048} bits`, `% Generating ${bits || 2048} bit RSA keys, keys will be non-exportable...`, "[OK] (elapsed time was 1 seconds)", "", ...(was ? [] : [`${now()}: %SSH-5-ENABLED: SSH 1.99 has been enabled`])];
    }
    if (starts(t, "crypto key zeroize rsa")) { const was = d.ssh.key; d.ssh.key = false; if (!was) return ["% No Signature RSA Keys found in configuration."];
      return ["% All keys will be removed.", "% All router certs issued using these keys will also be removed.", "Do you really want to remove these keys? [yes/no]: yes", `${now()}: %SSH-5-DISABLED: SSH ${d.ssh.ver === 2 ? "2.0" : "1.99"} has been disabled`]; }
    if (starts(t, "ip ssh version")) { d.ssh.ver = +t[3]; d.sshSet = true; return []; }
    // enable secret: hashed; IOS 15.2(4)M makes an MD5 (type 5) hash unless an algorithm is named (scrypt 9, sha256 8)
    if (starts(t, "enable secret") || starts(t, "enable algorithm-type")) { const a = t.find((x, k) => kw(t[k - 1] || "", "algorithm-type")) || "";
      d.secret = { type: /^sc/i.test(a) ? 9 : /^sh/i.test(a) ? 8 : 5, pw: t[t.length - 1] }; return []; }
    if (starts(t, "enable password") && t[2]) { d.enablePw = t[t.length - 1]; return []; }
    if (starts(t, "username")) {
      const priv = t.find((x, k) => kw(t[k - 1] || "", "privilege")), alg = (t.find((x, k) => kw(t[k - 1] || "", "algorithm-type")) || "").toLowerCase();
      const pk = t.findIndex((x, k) => k > 1 && (kw(x, "secret") || kw(x, "password"))), raw = String(d.rawLine || "").trim().split(/\s+/), pw = pk > 0 ? raw[pk + 1] || "" : "";
      d.users = (d.users || []).filter(u => u.name !== t[1]);
      d.users.push({ name: t[1], priv, pw, kind: pk > 0 && kw(t[pk], "password") ? "password" : "secret", type: /^scr/.test(alg) ? 9 : /^sha/.test(alg) ? 8 : 5 });
      return []; }
    if (match(t, "service dhcp") || match(t, "no service dhcp")) { d.noDhcp = kw(t[0], "no"); return []; }   // the DHCP server and relay, on by default
    if (match(t, "service password-encryption")) { d.pwEnc = true; return []; }
    if (starts(t, "line console") || starts(t, "line con")) { d.line = "con"; return []; }
    if (starts(t, "line vty")) { const a = +(t[2] || 0), b = t[3] != null ? +t[3] : a; d.line = "vty"; d.vtySel = { lo: a <= 4, hi: b >= 5 }; d.vtyHi = d.vtyHi || { acl: null, transport: null, login: null, pw: null }; return []; }
    const vtyLo = !d.vtySel || d.vtySel.lo, vtyHi = !!d.vtySel && d.vtySel.hi;
    if (starts(t, "password") && mode === "config-line") { if (d.line !== "vty" || vtyLo) d.linePw[d.line || "con"] = t[1]; if (d.line === "vty" && vtyHi) d.vtyHi.pw = t[1]; return []; }
    const vtySet = (k, v) => { if (vtyLo) d.vty[k] = v; if (vtyHi) d.vtyHi[k] = v; };
    if (match(t, "login") && mode === "config-line") { if (d.line === "vty") vtySet("login", "line"); else d.conLogin = "line"; return []; }
    if (match(t, "login local") && mode === "config-line") { if (d.line === "vty") vtySet("login", "local"); else d.conLogin = "local"; return []; }
    if (starts(t, "transport input") && mode === "config-line") { vtySet("transport", t[2]); return []; }
    if (starts(t, "access-class") && mode === "config-line") { vtySet("acl", t[1]); return []; }
    if (starts(t, "exec-timeout") && mode === "config-line") { const v = `${+t[1]} ${+(t[2] || 0)}`, kept = v === "10 0" ? null : v; if (d.line === "vty") vtySet("idle", kept); else d.conIdle = kept; return []; }
    if (starts(t, "logging synchronous")) { d.logsync = true; return []; }
    if (starts(t, "aaa new-model")) { d.aaa = d.aaa || { lines: [], servers: [] }; return []; }
    // storm control: a rising (and optional falling) level in percent of the bandwidth, per traffic type; action trap or shutdown
    if (starts(t, "storm-control") && cur && t[1]) {
      for (const [, i] of tg()) { i.storm = i.storm || {};
        if (kw(t[1], "action")) i.storm.action = (t[2] || "").toLowerCase().startsWith("s") ? "shutdown" : "trap";
        else if (/^(broadcast|multicast|unicast)$/i.test(t[1]) && kw(t[2] || "", "level")) i.storm[t[1].toLowerCase()] = /^(pps|bps)$/i.test(t[3]) ? { unit: t[3].toLowerCase(), up: t[4], down: t[5] || t[4] } : { up: +t[3], down: t[4] != null ? +t[4] : +t[3] }; }
      return []; }
    // RA guard: a named policy with a device role, attached to ports
    if (starts(t, "ipv6 nd raguard policy") && t[4]) { d.raguard = d.raguard || {}; d.raguard[t[4]] = d.raguard[t[4]] || { role: "host" }; d.curRag = t[4]; return []; }
    if (starts(t, "device-role") && mode === "config-nd-raguard" && d.curRag) { d.raguard[d.curRag].role = (t[1] || "host").toLowerCase(); return []; }
    if (starts(t, "ipv6 nd raguard attach-policy") && cur) { tg().forEach(([, i]) => { i.raguard = t[4]; }); return []; }
    // SPAN: monitor session N source / destination interface
    if (starts(t, "monitor session") && /^\d+$/.test(t[2] || "")) { d.span = d.span || {}; const sn = d.span[t[2]] = d.span[t[2]] || { src: [], dst: null };
      const f = ifName(t[5] || ""); if (f && kw(t[3], "source")) { sn.src.push({ n: f.short, dir: (t[6] || "both").toLowerCase() }); return []; }
      if (f && kw(t[3], "destination")) { sn.dst = f.short; return []; } return []; }
    if (match(t, "ip scp server enable")) { d.scp = true; return []; }
    if (starts(t, "power inline") && cur && d.kind === "switch") {
      if (!hasPoe(d)) return [" ".repeat(`${d.host}(${mode})#`.length) + "^", "% Invalid input detected at '^' marker."];
      const how = (t[2] || "").toLowerCase(), adm = how.startsWith("n") ? "never" : how.startsWith("s") ? "static" : "auto", out = [];
      for (const [n, i] of tg()) { const was = poeOn(d, n); i.poeAdmin = adm; const now2 = poeOn(d, n);
        if (was && !now2 && poeDevice(d, n)) { i.proto = false; out.push(`${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to down`, `${now()}: %LINK-3-UPDOWN: Interface ${n}, changed state to down`); }
        if (!was && now2) { out.push(`${now()}: %ILPOWER-7-DETECT: Interface ${short(n)}: Power Device detected: Cisco PD`, `${now()}: %ILPOWER-5-POWER_GRANTED: Interface ${short(n)}: Power granted`);
          i.proto = true; out.push(`${now()}: %LINK-3-UPDOWN: Interface ${n}, changed state to up`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to up`); } }
      return out; }
    if (kw(t[0], "aaa") && t[1] && d.aaa) { const l = t.join(" "), head = l.split(" ").slice(0, 4).join(" "); d.aaa.lines = d.aaa.lines.filter(x => x.split(" ").slice(0, 4).join(" ") !== head); d.aaa.lines.push(l); return []; }
    // tacacs server NAME / radius server NAME: a block of its own (address ipv4 ..., key ...)
    if ((starts(t, "tacacs server") || starts(t, "radius server")) && t[2]) { d.aaa = d.aaa || { lines: [], servers: [] }; d.aaa.servers = d.aaa.servers || [];
      const kind = kw(t[0], "tacacs") ? "tacacs" : "radius"; let sv = d.aaa.servers.find(x => x.kind === kind && x.name === t[2]); if (!sv) d.aaa.servers.push(sv = { kind, name: t[2], lines: [] }); d.curServer = sv; return []; }
    if (/^config-(server-tacacs|radius-server)$/.test(mode) && d.curServer && (starts(t, "address") || starts(t, "key"))) {
      const l = String(d.rawLine || t.join(" ")).trim().replace(/\s+/g, " "), k = kw(t[0], "key") ? "key" : "address"; d.curServer.lines = d.curServer.lines.filter(x => !x.startsWith(k)); d.curServer.lines.push(l.replace(/^(\S+)/, k)); return []; }
    // names and DNS
    // ip domain lookup turns name lookups on; it must not be read as ip domain-name lookup (domain abbreviates domain-name)
    if (match(t, "ip domain lookup") || match(t, "ip domain-lookup")) { d.lookup = true; return []; }
    if (match(t, "ip domain name <x>") || match(t, "ip domain-name <x>")) { d.domain = t[t.length - 1]; d.domainSet = true; return []; }
    // no ip domain name / no ip domain-name (spelled out: "domain" alone also starts "domain lookup")
    if (kw(t[0], "no") && kw(t[1] || "", "ip") && ((/^domain-name$/i.test(t[2] || "") && t.length <= 4) || (/^domain$/i.test(t[2] || "") && kw(t[3] || "", "name") && (t[3] || "").length >= 2 && t.length <= 5))) { d.domain = null; d.domainSet = true; return []; }
    if (starts(t, "ip name-server")) { d.ns = t.slice(2); d.nsSet = true; return []; }
    if (starts(t, "ip host") && t[3]) { d.hosts[t[2]] = t[3]; d.hostsSet = true; return []; }
    if (match(t, "no ip domain-lookup") || match(t, "no ip domain lookup")) { d.lookup = false; return []; }
    if (match(t, "ip dns server")) { d.dnsServer = true; return []; }
    // DHCP server and relay
    if (starts(t, "ip dhcp excluded-address")) { d.dhcp.excl.push([t[3], t[4] || null]); return []; }
    if (starts(t, "ip dhcp pool")) { d.curPool = t[3]; if (!d.dhcp.pools[t[3]]) { d.dhcp.pools[t[3]] = {}; d.dhcp.order.push(t[3]); } return []; }
    if (mode === "dhcp-config" && d.curPool) {
      const p = d.dhcp.pools[d.curPool];
      if (starts(t, "network")) { p.net = t[1]; p.mask = isIp(t[2]) ? t[2] : p2m(+String(t[2] || "/24").replace("/", "")); return []; }
      if (starts(t, "default-router")) { p.gw = t[1]; return []; } if (starts(t, "dns-server")) { p.dns = t.slice(1).join(" "); return []; }
      if (starts(t, "domain-name")) { p.domain = t[1]; return []; } if (starts(t, "lease")) { p.lease = t.slice(1).join(" "); return []; }
    }
    if (starts(t, "ip helper-address") && cur) { cur.helper = t[2]; return []; }
    // ACLs
    // these take a dotted mask (or wildcard): IOS refuses 192.168.1.1/24 at the slash (Day 8)
    if (["ip address", "ip route", "network", "access-list", "no ip route", "no network"].some(c => starts(t, c))) {
      const m = /\b\d+\.\d+\.\d+\.\d+(?=\/\d+(?:\s|$))/.exec(String(d.rawLine || "")); if (m && mode !== "dhcp-config") return [" ".repeat(`${d.host}(${mode})#`.length + m.index + m[0].length) + "^", "% Invalid input detected at '^' marker."];
    }
    // no access-list N ... deletes the whole numbered list, even with one line after the number: a single line goes with no <sequence number>
    if (kw(t[0], "no") && starts(t.slice(1), "access-list") && /^\d+$/.test(t[2] || "")) { delete d.acls[t[2]]; return []; }
    // IOS has no port keyword for SSH or HTTPS: eq ssh is refused at the word, eq 22 is not
    const badPort = !/\bremark\b/i.test(String(d.rawLine)) && /access-list|nacl/.test(`${t[0]} ${mode}`) && /\b(?:eq|neq|gt|lt|range(?:\s+\S+)?)\s+(ssh|https|http)\b/i.exec(String(d.rawLine));
    if (badPort) return [" ".repeat(`${d.host}(${mode})#`.length + badPort.index + badPort[0].length - badPort[1].length) + "^", "% Invalid input detected at '^' marker."];
    if (starts(t, "access-list") && /^\d+$/.test(t[1] || "")) {
      const nm = t[1], ext = (+nm >= 100 && +nm <= 199) || (+nm >= 2000 && +nm <= 2699), a = d.acls[nm] = d.acls[nm] || { type: ext ? "Extended" : "Standard", lines: [] };
      const rem = kw(t[2] || "", "remark"), last = a.lines.filter(l => !l.remark).map(l => l.seq).pop() || 0;
      a.lines.push({ seq: rem ? last + 5 : last + 10, text: aceText(t.slice(2), ext), typed: t.slice(2).join(" "), remark: rem || undefined }); return [];
    }
    if (starts(t, "ip access-list") && t[3]) { const ext = kw(t[2], "extended"); d.curAcl = t[3]; d.acls[t[3]] = d.acls[t[3]] || { type: ext ? "Extended" : "Standard", lines: [], named: true }; return []; }
    if (/^config-(std|ext)-nacl$/.test(mode) && d.curAcl) {
      const a = d.acls[d.curAcl];
      if (kw(t[0], "no") && /^\d+$/.test(t[1] || "")) { a.lines = a.lines.filter(l => l.seq !== +t[1]); return []; }
      const hasSeq = /^\d+$/.test(t[0]), body = hasSeq ? t.slice(1) : t;
      if (["permit", "deny", "remark"].some(x => kw(body[0] || "", x))) {
        const rem = kw(body[0] || "", "remark"), top = Math.max(0, ...a.lines.filter(l => !l.remark).map(l => l.seq)), seq = hasSeq ? +t[0] : rem ? top + 5 : top + 10;
        a.lines.push({ seq, text: aceText(body, a.type === "Extended"), typed: (hasSeq ? t[0] + " " : "") + body.join(" "), remark: rem || undefined }); a.lines.sort((x, y) => x.seq - y.seq); return [];
      }
    }
    if (starts(t, "ip access-group") && cur) { cur.acl = cur.acl || {}; cur.acl[(t[3] || "in").toLowerCase().startsWith("o") ? "out" : "in"] = t[2]; return []; }
    // NAT
    if (starts(t, "ip nat inside source static") && d.nat) { d.nat.seed = false; d.nat.statics.push({ local: t[5], global: t[6] }); return []; }
    if (starts(t, "ip nat inside source list") && d.nat) { d.nat.seed = false; const r = { acl: t[5], overload: kw(t[t.length - 1], "overload") }; if (kw(t[6], "pool")) r.pool = t[7]; else r.iface = (ifName(t[7] || "") || { long: t[7] }).long; d.nat.rules = d.nat.rules.filter(x => x.acl !== r.acl); d.nat.rules.push(r); return []; }
    if (kw(t[0], "no") && starts(t.slice(1), "ip nat inside source list") && d.nat) { d.nat.rules = d.nat.rules.filter(x => x.acl !== t[6]); return []; }
    if (starts(t, "ip nat pool") && d.nat) { d.nat.seed = false; const p = { start: t[4], end: t[5] }; if (kw(t[6] || "", "prefix-length")) p.plen = +t[7]; else p.mask = t[7]; d.nat.pools[t[3]] = p; return []; }
    if ((match(t, "ip nat inside") || match(t, "ip nat outside")) && cur) { cur.nat = kw(t[2], "inside") ? "inside" : "outside"; if (d.nat) d.nat.seed = false; return []; }
    // OSPF and EIGRP
    // no router ospf: the process goes, with its neighbors, its networks and the interfaces' ip ospf area lines
    if (kw(t[0], "no") && starts(t.slice(1), "router ospf") && d.kind === "router" && d.ospf) {
      const was = ospfNbrs(d); Object.assign(d.ospf, { on: false, nets: [], passive: [], rid: null }); for (const i of Object.values(d.ifs)) delete i.ospfArea;
      return was.map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from FULL to DOWN, Neighbor Down: Interface down or detached`); }
    if (starts(t, "router ospf") && d.kind === "router") { d.rp = "ospf"; d.ospfSet = true; if (!d.ospf.on) { d.ospf.on = true; d.ospf.pid = +t[2]; d.ospf.active = d.ospf.rid || bestRid(d); } return []; }
    if (starts(t, "router rip")) { d.rp = "rip"; return []; }
    if (starts(t, "router eigrp")) { d.rp = "eigrp"; if (!d.eigrp || d.eigrp.seed) d.eigrp = { as: +t[2], nets: [], passive: [] }; return []; }
    if (starts(t, "network") && mode === "config-router" && isIp(t[1])) {
      if (d.rp === "eigrp" && d.eigrp) { const before = eigrpNbrs(d).length; d.eigrp.nets.push({ net: t[1], wc: isIp(t[2]) ? t[2] : classfulWc(t[1]) });
        if (!before && eigrpNbrs(d).length) { d.routes.push({ code: "D", net: "172.16.2.0", p: 24, ad: 90, metric: 3072, via: peerIpOf(d), out: "GigabitEthernet0/0", proto: "eigrp" }); const x = eigrpNbrs(d)[0]; return [`${now()}: %DUAL-5-NBRCHANGE: EIGRP-IPv4 ${d.eigrp.as}: Neighbor ${x.ip} (${x.n}) is up: new adjacency`]; }
        return []; }
      if (d.rp === "rip" || (!d.rp && !t[4])) return [];   // not an OSPF network line
      const before = ospfNbrs(d).map(x => x.n); d.ospf.on = true; d.ospf.nets.push({ net: t[1], wc: t[2], area: t[4] || "0" });
      return ospfNbrs(d).filter(x => !before.includes(x.n)).map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from LOADING to FULL, Loading Done`);
    }
    if (kw(t[0], "no") && starts(t.slice(1), "passive-interface") && mode === "config-router") {
      const f = ifName(t[2] || ""); if (!f) return [];
      if (d.rp === "eigrp" && d.eigrp) { d.eigrp.passive = d.eigrp.passive.filter(n => n !== f.long); return []; }
      const before = ospfNbrs(d).map(x => x.n); d.ospf.passive = d.ospf.passive.filter(n => n !== f.long);
      return ospfNbrs(d).filter(x => !before.includes(x.n)).map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from LOADING to FULL, Loading Done`);
    }
    if (kw(t[0], "no") && starts(t.slice(1), "network") && mode === "config-router" && isIp(t[2])) {
      const before = ospfNbrs(d).map(x => x.n);
      if (d.rp === "eigrp" && d.eigrp) { d.eigrp.nets = d.eigrp.nets.filter(x => !(x.net === t[2] && (!t[3] || x.wc === t[3]))); return []; }
      d.ospf.nets = d.ospf.nets.filter(x => !(x.net === t[2] && (!isIp(t[3]) || x.wc === t[3]) && (!t[5] || String(x.area) === String(t[5]))));
      const lost = before.filter(n => !ospfNbrs(d).some(x => x.n === n));
      return lost.map(n => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${nbrRid(d)} on ${n} from FULL to DOWN, Neighbor Down: Interface down or detached`);
    }
    if (starts(t, "passive-interface") && mode === "config-router") {
      const f = ifName(t[1] || ""); if (!f) return [];
      if (d.rp === "eigrp" && d.eigrp) { const had = eigrpNbrs(d).some(x => x.n === f.long); d.eigrp.passive.push(f.long); return had ? [`${now()}: %DUAL-5-NBRCHANGE: EIGRP-IPv4 ${d.eigrp.as}: Neighbor ${eigrpNbrs({ ...d, eigrp: { ...d.eigrp, passive: [] } })[0].ip} (${f.long}) is down: interface passive`] : []; }
      const had = ospfNbrs(d).filter(x => x.n === f.long); d.ospf.passive.push(f.long);
      return had.map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from FULL to DOWN, Neighbor Down: Interface down or detached`);
    }
    if (starts(t, "eigrp router-id") && d.eigrp) { d.eigrp.rid = t[2]; return []; }
    if (match(t, "no auto-summary")) return [];
    if (starts(t, "router-id") && mode === "config-router" && d.rp === "ospf") { d.ospf.rid = t[1]; if (ospfNbrs(d).length && d.ospf.active !== t[1]) return ["% OSPF: Reload or use \"clear ip ospf process\" command, for this to take effect"]; d.ospf.active = t[1]; return []; }
    if (starts(t, "auto-cost reference-bandwidth") && d.ospf) { d.ospf.ref = +t[2]; return ["% OSPF: Reference bandwidth is changed.", "        Please ensure reference bandwidth is consistent across all routers."]; }
    if (match(t, "default-information originate") && d.ospf) { d.ospf.def = true; return []; }
    if (starts(t, "ip ospf") && cur && kw(t[3] || "", "area")) { d.ospf.on = true; d.ospf.pid = +t[2]; const was = ospfNbrs(d), before = was.map(x => x.n); cur.ospfArea = t[4];
      const now2 = ospfNbrs(d).map(x => x.n);
      return [...was.filter(x => !now2.includes(x.n)).map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from FULL to DOWN, Neighbor Down: Interface down or detached`),
        ...ospfNbrs(d).filter(x => !before.includes(x.n)).map(x => `${now()}: %OSPF-5-ADJCHG: Process ${t[2]}, Nbr ${x.rid} on ${x.n} from LOADING to FULL, Loading Done`)]; }
    if (starts(t, "ip ospf cost") && cur) { cur.ospfCost = +t[3]; return []; }
    if (starts(t, "ip ospf priority") && cur) {
      // the election already happened if the adjacency is up: keep the priority it used until the next one
      if (cur.ospfPriElected == null && d.ospf && ospfNbrs(d).some(x => x.n === d.cur)) cur.ospfPriElected = cur.ospfPri != null ? cur.ospfPri : 1;
      cur.ospfPri = +t[3]; return [];
    }
    if (starts(t, "ip ospf network") && cur) { const was = d.ospf && d.ospf.on ? ospfNbrs(d).filter(x => x.n === d.cur) : [], to = kw(t[3] || "", "point-to-point") ? "point-to-point" : "broadcast";
      if ((cur.ospfNet || netDefault(d.cur)) === to) return []; cur.ospfNet = to; delete cur.ospfPriElected;
      return [...was.map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from FULL to DOWN, Neighbor Down: Interface down or detached`),
        ...ospfNbrs(d).filter(x => x.n === d.cur).map(x => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${x.rid} on ${x.n} from LOADING to FULL, Loading Done`)]; }
    if (kw(t[0], "no") && starts(t.slice(1), "ip ospf hello-interval") && cur) { cur.hello = null; return ospfUpMsgs(d, () => {}); }
    if (kw(t[0], "no") && starts(t.slice(1), "ip ospf dead-interval") && cur) { cur.dead = null; return ospfUpMsgs(d, () => {}); }
    if (kw(t[0], "no") && starts(t.slice(1), "ip helper-address") && cur) { cur.helper = null; return []; }
    if (kw(t[0], "no") && starts(t.slice(1), "ip access-group") && cur) { if (cur.acl) delete cur.acl[(t[4] || "in").toLowerCase().startsWith("o") ? "out" : "in"]; return []; }
    if (kw(t[0], "no") && starts(t.slice(1), "switchport trunk allowed vlan") && cur) { tg().forEach(([, i]) => { i.allowed = null; }); return []; }
    if (starts(t, "ip mtu") && cur && /^\d+$/.test(t[2] || "")) { tg().forEach(([n, i]) => { if (d.ospf && ospfNbrs(d).some(x => x.n === n)) { i.mtuHeld = true; const pe = peerEnd(d, n); if (pe) pe.i.mtuHeld = true; } i.ipMtu = +t[2]; }); return []; }
    if (kw(t[0], "no") && starts(t.slice(1), "ip mtu") && cur) { tg().forEach(([, i]) => { delete i.ipMtu; }); return []; }
    if (starts(t, "ip ospf hello-interval") && cur) { const before = ospfNbrs(d).map(x => x.n); cur.hello = +t[3];
      return before.filter(n => !ospfNbrs(d).some(x => x.n === n)).map(n => `${now()}: %OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${nbrRid(d)} on ${n} from FULL to DOWN, Neighbor Down: Dead timer expired`).concat(ospfUpMsgs(d, () => {}, before)); }
    if (starts(t, "ip ospf dead-interval") && cur) { cur.dead = +t[3]; return ospfUpMsgs(d, () => {}); }
    if (starts(t, "ipv6 router ospf")) { d.ospf3 = d.ospf3 || { pid: +t[3], rid: null, passive: [] }; return []; }
    if (starts(t, "passive-interface") && mode === "config-rtr" && d.ospf3) { const f = ifName(t[1] || ""); if (f) d.ospf3.passive.push(f.long); return []; }
    if (starts(t, "router-id") && mode === "config-rtr" && d.ospf3) { d.ospf3.rid = t[1]; return []; }
    if (starts(t, "ipv6 ospf") && cur && kw(t[3] || "", "area")) { cur.ospf3Area = t[4]; const p3 = (d.ospf3 || {}).passive || [];
      const nb = ospf3Nbrs(d).find(x => x.n === d.cur); void p3;
      return nb ? [`${now()}: %OSPFv3-5-ADJCHG: Process ${t[2]}, Nbr ${nb.rid} on ${d.cur} from LOADING to FULL, Loading Done`] : []; }
    // tunnels
    if (starts(t, "tunnel source") && cur && cur.tun) { const f = ifName(t[2] || ""); cur.tun.src = f ? f.long : t[2]; return []; }
    if (starts(t, "tunnel destination") && cur && cur.tun) { const was = lineUp(d, d.cur); cur.tun.dst = t[2]; return !was && lineUp(d, d.cur) ? [`${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${d.cur}, changed state to up`] : []; }
    // subinterfaces
    if (starts(t, "encapsulation dot1q") && cur) { cur.dot1q = +t[2]; if (kw(t[3] || "", "native")) cur.native = true; return []; }
    // CDP, LLDP
    if (match(t, "no cdp run")) { d.cdp = false; return []; } if (match(t, "cdp run")) { d.cdp = true; return []; }
    if (match(t, "no cdp enable") && cur) { cur.nocdp = true; return []; }
    if (match(t, "lldp run")) { d.lldp = true; d.lldpSet = true; return []; } if (match(t, "no lldp run")) { d.lldp = false; return []; }
    // NTP and the clock
    if (starts(t, "ntp server")) { d.ntp.seed = false; if (!d.ntp.servers.includes(t[2])) d.ntp.servers.push(t[2]); return []; }
    if (starts(t, "ntp master")) { d.ntp.seed = false; d.ntp.master = /^\d+$/.test(t[2] || "") ? +t[2] : 8; d.ntp.masterSet = !!t[2]; return []; }
    if (kw(t[0], "no") && kw(t[1] || "", "ntp") && kw(t[2] || "", "server")) { d.ntp.seed = false; d.ntp.servers = d.ntp.servers.filter(x => x !== t[3]); return []; }
    if (kw(t[0], "no") && kw(t[1] || "", "ntp") && kw(t[2] || "", "master")) { d.ntp.seed = false; d.ntp.master = null; d.ntp.masterSet = false; return []; }
    if (starts(t, "clock timezone")) { d.tz = { name: t[2], off: +t[3] }; return []; }
    // logging
    if (starts(t, "logging buffered")) { const nums = t.slice(2); d.log.buffered = { size: /^\d{4,}$/.test(nums[0] || "") ? +nums[0] : 8192, level: levelName(nums.find(x => /^\d$/.test(x) || /^[a-z]/i.test(x)) || "debugging") }; return []; }
    if (starts(t, "logging trap")) { d.log.trap = levelName(t[2]); return []; }
    // SNMP: kept as IOS writes it (a community's access in capitals), shown in the running config
    if (kw(t[0], "snmp-server") && t[1]) { d.snmp = d.snmp || [];
      const line = kw(t[1], "community") && t[2] ? `snmp-server community ${t[2]}${t[3] ? " " + t[3].toUpperCase() : ""}${t[4] ? " " + t[4] : ""}` : `snmp-server ${t.slice(1).join(" ")}`;
      const head = line.split(" ").slice(0, kw(t[1], "community") || kw(t[1], "host") ? 3 : 2).join(" ");
      d.snmp = d.snmp.filter(x => x.split(" ").slice(0, head.split(" ").length).join(" ") !== head); d.snmp.push(line); return []; }
    if (kw(t[0], "no") && kw(t[1] || "", "snmp-server") && t[2]) { const head = ["snmp-server", ...t.slice(2, kw(t[2], "community") || kw(t[2], "host") ? 4 : 3)].join(" ");
      d.snmp = (d.snmp || []).filter(x => !x.startsWith(head)); return []; }
    if (starts(t, "logging console") && t[2]) { d.log.console = levelName(t[2]); return []; }
    if ((starts(t, "logging host") && t[2]) || (kw(t[0], "logging") && isIp(t[1]))) { d.log.hosts.push(isIp(t[1]) ? t[1] : t[2]); return []; }
    // QoS
    if (starts(t, "class-map") && mode === "config") { const name = t[t.length - 1], type = t.length > 2 ? t[1].toLowerCase() : "match-all"; d.qos.cmaps[name] = { type, match: "" }; d.curCmap = name; return []; }
    if (starts(t, "match") && mode === "config-cmap" && d.curCmap) { d.qos.cmaps[d.curCmap].match = t.slice(1).join(" "); return []; }
    if (starts(t, "policy-map")) { d.curPmap = t[1]; d.qos.pmaps[t[1]] = d.qos.pmaps[t[1]] || { classes: [] }; return []; }
    if (starts(t, "class") && /^config-pmap/.test(mode) && d.curPmap) { const c = { name: t[1], actions: [] }; d.qos.pmaps[d.curPmap].classes.push(c); d.curClass = c; return []; }
    if (mode === "config-pmap-c" && d.curClass) { d.curClass.actions.push(t.join(" ")); return []; }
    if (starts(t, "service-policy") && cur) { cur.policy = { dir: kw(t[1], "input") ? "input" : "output", name: t[2] }; return []; }
    // Layer 2 security
    if (match(t, "ip dhcp snooping") && d.snoop) { d.snoop.on = true; d.snoop.seed = false; return []; }
    if (starts(t, "ip dhcp snooping vlan") && d.snoop) { d.snoop.vlans = [...new Set([...d.snoop.vlans, ...parseVlans(t[4])])]; d.snoop.seed = false; return []; }
    if (match(t, "no ip dhcp snooping information option") && d.snoop) { d.snoop.opt82 = false; return []; }
    if (match(t, "ip dhcp snooping trust") && cur) { tg().forEach(([, i]) => { i.snoopTrust = true; }); return []; }
    if (starts(t, "ip dhcp snooping limit rate") && cur) { tg().forEach(([, i]) => { i.snoopRate = +t[5]; }); return []; }
    if (starts(t, "ip arp inspection vlan") && d.dai) { d.dai.vlans = [...new Set([...d.dai.vlans, ...parseVlans(t[4])])]; d.dai.seed = false; return []; }
    if (match(t, "ip arp inspection trust") && cur) { tg().forEach(([, i]) => { i.daiTrust = true; }); return []; }
    if (starts(t, "ip arp inspection validate") && d.dai) { d.dai.validate = t.slice(4).map(x => x.toLowerCase()); d.dai.seed = false; return []; }
    if (starts(t, "ip arp inspection limit rate") && cur) { tg().forEach(([, i]) => { i.daiRate = +t[5]; }); return []; }
    if (starts(t, "boot system")) { d.boot = t.slice(2).join(" "); return []; }
    // commands that only need to be kept: show running-config lists them, and no takes them out
    if (mode === "config-arp-nacl" && d.curArp) { const at = d.extra.indexOf(d.curArp); if (at >= 0) d.extra.splice(at + 1, 0, " " + t.join(" ")); return []; }
    const kept = KEEP.find(k => starts(t, k)), box = kept && (/^config-(if|subif|if-range)$/.test(mode) ? tg().map(([, i]) => i) : mode === "config" ? [d] : []);
    if (kept) { const typed = String(d.rawLine || "").trim().split(/\s+/), line = [kept, ...typed.slice(kept.split(" ").length)].join(" "); for (const b of box) b.extra = [...(b.extra || []).filter(x => x !== line), line]; if (kept === "arp access-list") d.curArp = line; }
    return [];   // most configuration commands print nothing on a real device
  }
  // ip address dhcp: an address from a DHCP server in the drill (through a relay if need be), otherwise from the ISP
  function dhcpClient(d) {
    const n = d.cur, i = d.ifs[n];
    const server = d.w.devs.find(x => x !== d && x.dhcp && x.dhcp.order.some(p => x.dhcp.pools[p].net));
    let ip, mask;
    if (server) { const name = server.dhcp.order.find(p => server.dhcp.pools[p].net), p = server.dhcp.pools[name], taken = leasesOf(server).map(l => l[0]);
      ip = nextFree(server, p, taken); mask = p.mask; d.w.leases.push({ server, pool: name, ip, cid: "0063.6973.636f.2d" + d.host.toLowerCase().split("").map(ch => ch.charCodeAt(0).toString(16)).join(".") }); }
    else { ip = "203.0.113.2"; mask = "255.255.255.252"; }
    Object.assign(i, { ip, mask, dhcp: true }); if (!i.up) i.up = true;
    return [`${now()}: %DHCP-6-ADDRESS_ASSIGN: Interface ${n} assigned DHCP address ${ip}, mask ${mask}, hostname ${d.host}`];
  }
  // an ACL line as show access-lists prints it: 'deny   192.168.1.0, wildcard bits 0.0.0.255', well known ports by name
  const PORTS = { 80: "www", 23: "telnet", 53: "domain", 21: "ftp", 20: "ftp-data", 25: "smtp", 110: "pop3", 69: "tftp", 22: "22", 443: "443", 161: "snmp" };
  function aceText(b, ext) {
    const act = (b[0] || "").toLowerCase(), rest = b.slice(1);
    if (act === "remark") return "remark " + rest.join(" ");
    if (!ext) {
      const what = !rest.length || kw(rest[0], "any") ? "any" : kw(rest[0], "host") ? rest[1] : isIp(rest[1]) && rest[1] !== "0.0.0.0" ? `${rest[0]}, wildcard bits ${rest[1]}` : rest[0];
      return `${pad(act, 6)} ${what}`.replace(/^permit /, "permit ");
    }
    return `${act} ${rest.map((x, k) => /^\d+$/.test(x) && (/^(eq|neq|gt|lt|range)$/i.test(rest[k - 1] || "") || /^range$/i.test(rest[k - 2] || "")) ? (PORTS[x] || x) : x).join(" ")}`;
  }
  return { create, run, ifName, show, words, _match: match, _v6: v6 };
})();
if (typeof module !== "undefined") module.exports = { DEV };
