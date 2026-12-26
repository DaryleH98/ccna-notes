/* What the device prints back. Each drill gets a small model router, switch or PC; every line you type correctly
   changes it (an address, a shutdown, a VLAN, a route) and prints what IOS prints for that command. Most
   configuration commands print nothing on a real device, so they print nothing here either; show commands print
   output built from the model, so what you configured a moment ago shows up in it. Needs match.js (norm). */
const DEV = (() => {
  const IFL = { gigabitethernet: ["GigabitEthernet", "Gi"], fastethernet: ["FastEthernet", "Fa"], ethernet: ["Ethernet", "Et"], serial: ["Serial", "Se"], loopback: ["Loopback", "Lo"], vlan: ["Vlan", "Vl"], "port-channel": ["Port-channel", "Po"], tunnel: ["Tunnel", "Tu"], tengigabitethernet: ["TenGigabitEthernet", "Te"] };
  const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
  const ip2n = s => s.split(".").reduce((a, o) => (a * 256 + +o) >>> 0, 0), n2ip = n => [24, 16, 8, 0].map(b => (n >>> b) & 255).join(".");
  const m2p = m => { let n = ip2n(m), p = 0; while (p < 32 && (n >>> (31 - p)) & 1) p++; return p; };
  const p2m = p => n2ip(p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0);
  const netOf = (ip, mask) => n2ip((ip2n(ip) & ip2n(mask)) >>> 0);
  // "gigabitethernet0/1" (from norm) → long and short names
  function ifName(tok) {
    const m = String(tok).toLowerCase().match(/^([a-z-]+?)(\d[\d/.]*)$/); if (!m) return null;
    const key = Object.keys(IFL).find(k => k === m[1] || (m[1].length >= 1 && k.startsWith(m[1])));
    return key ? { long: IFL[key][0] + m[2], short: IFL[key][1] + m[2], type: key } : null;
  }

  /* the starting devices */
  function router(host) {
    const ifs = {};
    const add = (n, ip, mask, up, desc) => ifs[n] = { ip, mask, up, desc: desc || "", proto: up };
    add("GigabitEthernet0/0", "10.0.12.1", "255.255.255.0", true, "to R2"); add("GigabitEthernet0/1", "192.168.1.1", "255.255.255.0", true, "LAN");
    add("GigabitEthernet0/2", null, null, false); add("Serial0/0/0", null, null, false);
    return { kind: "router", host, ifs, routes: [{ code: "S*", net: "0.0.0.0", p: 0, ad: 1, metric: 0, via: "10.0.12.2", seed: true }, { code: "O", net: "10.2.2.0", p: 24, ad: 110, metric: 2, via: "10.0.12.2", out: "GigabitEthernet0/0", seed: true }],
      arp: [["10.0.12.2", "0050.7966.6802", "GigabitEthernet0/0"], ["192.168.1.10", "0050.7966.6810", "GigabitEthernet0/1"]], vlans: {}, saved: true, ospf: { pid: 1, rid: "1.1.1.1" }, hsrp: {} };
  }
  function sw(host) {
    const ifs = {};
    for (let i = 1; i <= 24; i++) ifs["FastEthernet0/" + i] = { mode: "access", vlan: i <= 4 ? 10 : i <= 8 ? 20 : 1, up: true, proto: i <= 6, desc: "" };
    ifs["GigabitEthernet0/1"] = { mode: "trunk", vlan: 1, up: true, proto: true, desc: "uplink to SW2", native: 1, allowed: "1-4094" };
    ifs["GigabitEthernet0/2"] = { mode: "access", vlan: 1, up: true, proto: false, desc: "" };
    ifs["Vlan1"] = { ip: "192.168.1.2", mask: "255.255.255.0", up: true, proto: true, desc: "" };
    return { kind: "switch", host, ifs, vlans: { 1: "default", 10: "SALES", 20: "HR" }, routes: [{ code: "S*", net: "0.0.0.0", p: 0, ad: 1, metric: 0, via: "192.168.1.1", seed: true }],
      macs: [[1, "0011.2233.4401", "Gi0/1"], [10, "0050.7966.6801", "Fa0/1"], [10, "0050.7966.6802", "Fa0/2"], [20, "0050.7966.6805", "Fa0/5"]],
      arp: [["192.168.1.1", "0011.2233.4401", "Vlan1"]], saved: true, stp: { mode: "pvst", prio: { 1: 32768, 10: 32768, 20: 32768 } }, hsrp: {}, chan: {} };
  }
  // lines: the drill's answer lines. An interface the drill brings up with no shutdown starts shut and unaddressed,
  // as on a fresh router, so you see the %LINK and %LINEPROTO messages when you bring it up
  function create(prompt, lines) {
    if (/^[A-Za-z]:\\/.test(prompt)) return { kind: "pc" };
    const host = (String(prompt).match(/^([A-Za-z][\w-]*)/) || [, "R1"])[1];
    const d = /^SW/i.test(host) ? sw(host) : router(host);
    let cur = null;
    for (const l of lines || []) {
      const t = words(l), f = t.length === 2 && kw(t[0], "interface") ? ifName(t[1]) : null;
      if (f) cur = f.long; else if (kw(t[0] || "", "interface")) cur = null;
      if (cur && t.length === 2 && kw(t[0], "no") && t[1].length >= 2 && "shutdown".startsWith(t[1].toLowerCase())) {
        const i = d.ifs[cur] = d.ifs[cur] || { desc: "", mode: "access", vlan: 1 };
        Object.assign(i, { up: false, proto: true }); if (d.kind === "router") Object.assign(i, { ip: null, mask: null });
      }
    }
    if (d.kind === "router") linkNextHops(d, lines || []);
    return d;
  }
  // A static route's next hop must sit on a connected network for the route to be installed. When a drill routes via a next hop
  // the model has no network for, give the router a /30 link to it: first on an interface the drill shuts down (so a failover
  // test withdraws that route), then on free interfaces. The built in example routes through a replaced network are dropped.
  function linkNextHops(d, lines) {
    const inNet = (ip, i) => i.ip && i.mask && (((ip2n(ip) ^ ip2n(i.ip)) & ip2n(i.mask)) >>> 0) === 0;
    const shut = [], hops = []; let cur = null;
    for (const l of lines) {
      const t = words(l), f = t.length === 2 && kw(t[0], "interface") ? ifName(t[1]) : null;
      if (f) { cur = f.long; continue; } if (kw(t[0] || "", "interface")) cur = null;
      if (cur && t.length === 1 && t[0].length >= 4 && "shutdown".startsWith(t[0].toLowerCase()) && !shut.includes(cur)) shut.push(cur);
      if (starts(t, "ip route") && /^\d+\.\d+\.\d+\.\d+$/.test(t[4] || "") && !hops.includes(t[4])) hops.push(t[4]);
    }
    const free = ["GigabitEthernet0/2", "Serial0/0/0"].filter(n => d.ifs[n] && !d.ifs[n].ip);
    let linked = false;
    for (const hop of hops) {
      if (Object.values(d.ifs).some(i => inNet(hop, i))) continue;
      const n = shut.shift() || free.shift(); if (!n) continue;
      const i = d.ifs[n] = d.ifs[n] || { desc: "" }, old = i.ip ? { ...i } : null;
      const net = (ip2n(hop) & 0xfffffffc) >>> 0, mine = n2ip(((ip2n(hop) === net + 1 ? net + 2 : net + 1)) >>> 0);
      Object.assign(i, { ip: mine, mask: "255.255.255.252", up: true, proto: true });
      if (old) d.routes = d.routes.filter(r => !(r.seed && r.via && inNet(r.via, old)));
      linked = true;
    }
    // once the drill's own links are in, built in example routes through networks the router no longer has are dropped
    if (linked) d.routes = d.routes.filter(r => !r.seed || !r.via || Object.values(d.ifs).some(i => inNet(r.via, i)));
  }
  // what the routing table holds: for each prefix, the routes with the lowest AD whose next hop is reachable (equal ADs all stay).
  // A next hop on a down interface's network is unreachable; one on no known network is taken as reachable.
  function installed(d) {
    const inNet = (ip, i) => i.ip && i.mask && (((ip2n(ip) ^ ip2n(i.ip)) & ip2n(i.mask)) >>> 0) === 0;
    const reach = r => { if (!r.via) return true; const on = Object.values(d.ifs).filter(i => inNet(r.via, i)); return !on.length || on.some(i => i.up && i.proto); };
    const best = {};
    for (const r of d.routes.filter(reach)) { const k = r.net + "/" + r.p, b = best[k]; if (!b || r.ad < b[0].ad) best[k] = [r]; else if (r.ad === b[0].ad) b.push(r); }
    return Object.values(best).flat();
  }

  /* reading a typed line: each word may be shortened, as IOS allows */
  const words = line => norm(line).split(" ").filter(Boolean);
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

  /* show commands */
  const yes = b => b ? "up" : "down";
  const statusOf = i => !i.up ? "administratively down" : i.proto ? "up" : "down";
  function showIpIntBrief(d) {
    const rows = Object.entries(d.ifs).map(([n, i]) => `${pad(n, 23)}${pad(i.ip || "unassigned", 16)}YES ${pad(i.ip ? "manual" : "unset", 7)}${pad(statusOf(i), 22)}${i.up && i.proto ? "up" : "down"}`);
    return [`Interface              IP-Address      OK? Method Status                Protocol`, ...rows];
  }
  function connected(d) {
    const out = [];
    for (const [n, i] of Object.entries(d.ifs)) if (i.ip && i.up && i.proto) { const p = m2p(i.mask); out.push({ code: "C", net: netOf(i.ip, i.mask), p, out: n }, { code: "L", net: i.ip, p: 32, out: n }); }
    return out;
  }
  function showIpRoute(d, only) {
    const inst = installed(d).filter(only || (() => true)), all = [...(only ? [] : connected(d)), ...inst];
    const def = installed(d).find(r => r.p === 0);
    const lines = ["Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP", "       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area", "       * - candidate default", "",
      def ? `Gateway of last resort is ${def.via} to network 0.0.0.0` : "Gateway of last resort is not set", ""];
    const byMajor = {};
    for (const r of all) { const maj = r.p === 0 ? "0.0.0.0" : r.net.split(".")[0] + ".0.0.0"; (byMajor[maj] = byMajor[maj] || []).push(r); }
    for (const [maj, rs] of Object.entries(byMajor).sort()) {
      if (maj !== "0.0.0.0") lines.push(`      ${maj}/8 is variably subnetted, ${rs.length} subnets, ${new Set(rs.map(r => r.p)).size} masks`);
      for (const r of rs.sort((a, b) => ip2n(a.net) - ip2n(b.net) || b.p - a.p)) {
        const code = pad(r.code, 9);
        if (r.code === "C" || r.code === "L") lines.push(`${code}${r.net}/${r.p} is directly connected, ${r.out}`);
        else lines.push(`${code}${r.net}/${r.p} [${r.ad}/${r.metric}] via ${r.via}${r.out ? ", 00:12:41, " + r.out : ""}`);
      }
    }
    return lines;
  }
  function showInterface(d, ifn) {
    const i = d.ifs[ifn.long]; if (!i) return [`                                  ^`, `% Invalid input detected at '^' marker.`];
    const st = !i.up ? "administratively down" : i.proto ? "up" : "down";
    const fast = /^Fast/.test(ifn.long), bw = fast ? 100000 : 1000000;
    return [`${ifn.long} is ${st}, line protocol is ${i.up && i.proto ? "up" : "down"}${i.up && i.proto ? " (connected)" : ""}`,
      `  Hardware is ${fast ? "Fast Ethernet" : "Gigabit Ethernet"}, address is 0011.2233.44${(Object.keys(d.ifs).indexOf(ifn.long) + 1).toString(16).padStart(2, "0")}`,
      ...(i.desc ? [`  Description: ${i.desc}`] : []), ...(i.ip ? [`  Internet address is ${i.ip}/${m2p(i.mask)}`] : []),
      `  MTU 1500 bytes, BW ${bw} Kbit/sec, DLY ${fast ? 100 : 10} usec,`, `  ${i.duplex === "half" ? "Half" : "Full"}-duplex, ${i.speed ? i.speed + "Mb/s" : fast ? "100Mb/s" : "1000Mb/s"}, media type is 10/100/1000BaseTX`,
      `  5 minute input rate 2000 bits/sec, 3 packets/sec`, `     1523 packets input, 210431 bytes, 0 no buffer`, `     0 runts, 0 giants, 0 throttles`,
      `     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored`, `     1490 packets output, 198211 bytes, 0 underruns`, `     0 output errors, 0 collisions, 0 interface resets`, `     0 babbles, 0 late collision, 0 deferred`];
  }
  function showIntStatus(d) {
    const rows = Object.entries(d.ifs).filter(([n]) => !/^Vlan/.test(n)).map(([n, i]) => {
      const short = ifName(n).short, st = !i.up ? "disabled" : i.proto ? "connected" : "notconnect";
      return `${pad(short, 10)}${pad(i.desc.slice(0, 18), 19)}${pad(st, 13)}${pad(d.kind !== "switch" ? "routed" : i.mode === "trunk" ? "trunk" : i.vlan, 11)}${pad(i.proto ? (i.duplex === "half" ? "half" : "a-full") : "auto", 7)}${pad(i.proto ? (i.speed || (/^Fa/.test(short) ? "a-100" : "a-1000")) : "auto", 7)}${/^Fa/.test(short) ? "10/100BaseTX" : "10/100/1000BaseTX"}`;
    });
    return ["Port      Name               Status       Vlan       Duplex  Speed  Type", ...rows];
  }
  function showVlanBrief(d) {
    const lines = ["VLAN Name                             Status    Ports", "---- -------------------------------- --------- -------------------------------"];
    for (const [v, name] of Object.entries(d.vlans).sort((a, b) => a[0] - b[0])) {
      const ports = Object.entries(d.ifs).filter(([n, i]) => i.mode === "access" && i.vlan === +v).map(([n]) => ifName(n).short);
      const chunks = []; for (let k = 0; k < ports.length; k += 4) chunks.push(ports.slice(k, k + 4).join(", "));
      lines.push(`${pad(v, 5)}${pad(name, 33)}${pad("active", 10)}${chunks[0] || ""}`);
      chunks.slice(1).forEach(c => lines.push(`${" ".repeat(48)}${c}`));
    }
    [1002, 1003, 1004, 1005].forEach((v, k) => lines.push(`${pad(v, 5)}${pad(["fddi-default", "token-ring-default", "fddinet-default", "trnet-default"][k], 33)}act/unsup`));
    return lines;
  }
  function showRun(d) {
    const L = ["Building configuration...", "", "Current configuration : 1532 bytes", "!", "version 15.2", "service timestamps log datetime msec", `hostname ${d.host}`, "!"];
    if (d.secret) L.push(`enable secret 9 $9$${"x".repeat(20)}`);
    if (d.users) for (const u of d.users) L.push(`username ${u} secret 9 $9$${"y".repeat(20)}`);
    if (d.kind === "switch") for (const [v, n] of Object.entries(d.vlans)) if (+v !== 1) L.push(`vlan ${v}`, ` name ${n}`, "!");
    for (const [n, i] of Object.entries(d.ifs)) {
      L.push(`interface ${n}`); if (i.desc) L.push(` description ${i.desc}`);
      if (d.kind === "switch" && !/^Vlan/.test(n)) { if (i.mode === "trunk") L.push(" switchport mode trunk"); else { if (i.vlan !== 1) L.push(` switchport access vlan ${i.vlan}`); L.push(" switchport mode access"); } }
      if (i.portfast) L.push(" spanning-tree portfast");
      L.push(i.ip ? ` ip address ${i.ip} ${i.mask}` : (d.kind === "router" || /^Vlan/.test(n)) ? " no ip address" : ""); if (!i.up) L.push(" shutdown");
      L.push("!");
    }
    for (const r of d.routes.filter(r => r.code.startsWith("S"))) L.push(`ip route ${r.net} ${p2m(r.p)} ${r.via}${r.ad !== 1 ? " " + r.ad : ""}`);
    L.push("!", "line con 0", d.logsync ? " logging synchronous" : "", " login", "line vty 0 15", " login", "!", "end");
    return L.filter(x => x !== "");
  }
  function showVersion(d) {
    return [`Cisco IOS Software, ${d.kind === "switch" ? "C2960 Software (C2960-LANBASEK9-M)" : "C2900 Software (C2900-UNIVERSALK9-M)"}, Version 15.2(4)M5, RELEASE SOFTWARE (fc2)`, "",
      `${d.host} uptime is 2 hours, 14 minutes`, `System image file is "flash:${d.kind === "switch" ? "c2960-lanbasek9-mz.152-2.SE4.bin" : "c2900-universalk9-mz.SPA.152-4.M5.bin"}"`, "",
      `${d.kind === "switch" ? "cisco WS-C2960-24TT-L" : "Cisco CISCO2911/K9"} (revision 1.0) with 524288K bytes of memory.`, `${Object.keys(d.ifs).filter(n => /Ethernet/.test(n)).length} Ethernet interfaces`, "Configuration register is 0x2102"];
  }
  function showMac(d) {
    const ms = d.macs || [];
    return ["          Mac Address Table", "-------------------------------------------", "", "Vlan    Mac Address       Type        Ports", "----    -----------       --------    -----",
      ...ms.map(([v, m, p]) => `${pad(" " + v, 8)}${pad(m, 18)}${pad("DYNAMIC", 12)}${p}`), `Total Mac Addresses for this criterion: ${ms.length}`];
  }
  function showArp(d) {
    const own = Object.entries(d.ifs).filter(([, i]) => i.ip && i.up && i.proto).map(([n, i], k) => [i.ip, "0011.2233.44" + String(k + 1).padStart(2, "0"), n, "-"]);
    return ["Protocol  Address          Age (min)  Hardware Addr   Type   Interface", ...[...own, ...(d.arp || []).map(a => [...a, "4"])].map(([ip, mac, n, age]) => `Internet  ${pad(ip, 17)}${pad(lpad(age, 4), 11)}${pad(mac, 16)}ARPA   ${n}`)];
  }
  function showStp(d, vlan) {
    const v = vlan || 1, prio = (d.stp.prio[v] || 32768) + +v, root = prio <= 24576 + +v;
    return [`VLAN${String(v).padStart(4, "0")}`, `  Spanning tree enabled protocol ${d.stp.mode === "rapid-pvst" ? "rstp" : "ieee"}`,
      `  Root ID    Priority    ${root ? prio : 24576 + +v}`, `             Address     ${root ? "0011.2233.4400" : "000A.1111.1100"}`, ...(root ? ["             This bridge is the root"] : ["             Cost        4", "             Port        25 (GigabitEthernet0/1)"]),
      `             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec`, "", `  Bridge ID  Priority    ${prio}  (priority ${prio - v} sys-id-ext ${v})`, `             Address     0011.2233.4400`, "",
      "Interface           Role Sts Cost      Prio.Nbr Type", "------------------- ---- --- --------- -------- --------------------------------",
      `Gi0/1               ${root ? "Desg" : "Root"} FWD 4         128.25   P2p`, ...Object.entries(d.ifs).filter(([n, i]) => /^Fast/.test(n) && i.proto && (i.vlan === +v)).map(([n, i]) => `${pad(ifName(n).short, 20)}Desg FWD 19        128.${n.split("/")[1]}    P2p${i.portfast ? " Edge" : ""}`)];
  }
  function showTrunk(d) {
    const t = Object.entries(d.ifs).filter(([, i]) => i.mode === "trunk").map(([n, i]) => [ifName(n).short, i]);
    return ["Port        Mode             Encapsulation  Status        Native vlan", ...t.map(([s, i]) => `${pad(s, 12)}${pad("on", 17)}${pad("802.1q", 15)}${pad("trunking", 14)}${i.native || 1}`), "",
      "Port        Vlans allowed on trunk", ...t.map(([s, i]) => `${pad(s, 12)}${i.allowed || "1-4094"}`), "", "Port        Vlans allowed and active in management domain", ...t.map(([s]) => `${pad(s, 12)}${Object.keys(d.vlans).join(",")}`)];
  }
  // the best route for one address, as show ip route A.B.C.D prints it
  function routeFor(d, ip) {
    const all = [...connected(d), ...installed(d)].filter(r => ((ip2n(ip) ^ ip2n(r.net)) & ip2n(p2m(r.p))) >>> 0 === 0).sort((a, b) => b.p - a.p);
    const r = all[0]; if (!r) return ["% Network not in table"];
    const via = r.code === "C" || r.code === "L" ? `directly connected, via ${r.out}` : `${r.via}${r.out ? ", from " + r.via + ", 00:12:41 ago, via " + r.out : ""}`;
    const known = r.code === "C" ? "connected" : r.code === "L" ? "connected" : r.code.startsWith("S") ? "static" : r.code === "O" ? "ospf 1" : r.code === "D" ? "eigrp 100" : "rip";
    return [`Routing entry for ${r.net}/${r.p}`, `  Known via "${known}", distance ${r.ad || 0}, metric ${r.metric || 0}${r.code === "O" ? ", type intra area" : ""}`, "  Routing Descriptor Blocks:", `  * ${via}`, `      Route metric is ${r.metric || 0}, traffic share count is 1`];
  }
  const filterMac = (d, f) => { const lines = showMac(d), head = lines.slice(0, 5), body = lines.slice(5, -1).filter(l => l.toLowerCase().includes(f.toLowerCase())); return [...head, ...body, `Total Mac Addresses for this criterion: ${body.length}`]; };
  function switchportOf(d, ifn) {
    const i = d.ifs[ifn.long] || {}, trunk = i.mode === "trunk";
    return [`Name: ${ifn.short}`, "Switchport: Enabled", `Administrative Mode: ${trunk ? "trunk" : "static access"}`, `Operational Mode: ${trunk ? "trunk" : "static access"}`, `Administrative Trunking Encapsulation: dot1q`,
      `Negotiation of Trunking: ${trunk ? "On" : "Off"}`, `Access Mode VLAN: ${i.vlan || 1} (${(d.vlans || {})[i.vlan || 1] || "default"})`, `Trunking Native Mode VLAN: ${i.native || 1} (default)`, `Trunking VLANs Enabled: ${i.allowed || "ALL"}`, "Voice VLAN: none"];
  }
  const SHOW = [
    ["show ip route static", d => showIpRoute(d, r => r.code[0] === "S")], ["show ip route eigrp", d => showIpRoute({ ...d, routes: d.routes.filter(r => r.code[0] === "D"), ifs: {} })],
    ["show ip route <ip>", (d, c) => /^\d+\.\d+\.\d+\.\d+$/.test(c[0]) ? routeFor(d, c[0]) : null],
    ["show mac address-table interface <if>", (d, c) => { const f = ifName(c[0]); return f ? filterMac(d, f.short) : null; }], ["show mac address-table address <mac>", (d, c) => filterMac(d, c[0])],
    ["show interfaces <if> switchport", (d, c) => { const f = ifName(c[0]); return f ? switchportOf(d, f) : null; }],
    ["show interfaces status err-disabled", () => ["Port      Name               Status       Reason               Err-disabled Vlans", "Fa0/5                        err-disabled bpduguard"]],
    ["show ip eigrp neighbors", () => ["EIGRP-IPv4 Neighbors for AS(100)", "H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq", "                                                   (sec)         (ms)       Cnt Num", "0   10.0.12.2               Gi0/0                    12 00:21:07    1   100  0  9"]],
    ["show ip ospf interface", d => Object.entries(d.ifs).filter(([, i]) => i.ip).flatMap(([n, i]) => [`${n} is ${statusOf(i)}, line protocol is ${i.up && i.proto ? "up" : "down"}`, `  Internet Address ${i.ip}/${m2p(i.mask)}, Area 0, Attached via Network Statement`,
      `  Process ID 1, Router ID ${d.ospf ? d.ospf.rid : "1.1.1.1"}, Network Type BROADCAST, Cost: 1`, `  Transmit Delay is 1 sec, State ${n.endsWith("0/0") ? "BDR" : "DR"}, Priority 1`, "  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5", `  Neighbor Count is ${n.endsWith("0/0") ? 1 : 0}, Adjacent neighbor count is ${n.endsWith("0/0") ? 1 : 0}`])],
    ["show ip ospf database", d => [`            OSPF Router with ID (${d.ospf ? d.ospf.rid : "1.1.1.1"}) (Process ID 1)`, "", "                Router Link States (Area 0)", "", "Link ID         ADV Router      Age         Seq#       Checksum Link count", "1.1.1.1         1.1.1.1         312         0x80000004 0x00A1B2 2", "2.2.2.2         2.2.2.2         298         0x80000003 0x00C3D4 2", "", "                Net Link States (Area 0)", "", "Link ID         ADV Router      Age         Seq#       Checksum", "10.0.12.2       2.2.2.2         298         0x80000001 0x00E5F6"]],
    ["show ipv6 route static", () => ["IPv6 Routing Table - default - 4 entries", "Codes: C - Connected, L - Local, S - Static, O - OSPF Intra", "", "S   ::/0 [1/0]", "     via 2001:DB8:0:12::2"]],
    ["show ipv6 route", d => ["IPv6 Routing Table - default - 5 entries", "Codes: C - Connected, L - Local, S - Static, O - OSPF Intra", "", "S   ::/0 [1/0]", "     via 2001:DB8:0:12::2", "C   2001:DB8:0:12::/64 [0/0]", "     via GigabitEthernet0/0, directly connected", "L   2001:DB8:0:12::1/128 [0/0]", "     via GigabitEthernet0/0, receive", "O   2001:DB8:0:2::/64 [110/2]", "     via FE80::2, GigabitEthernet0/0"]],
    ["show ipv6 neighbors", () => ["IPv6 Address                              Age Link-layer Addr State Interface", "2001:DB8:0:12::2                            0 0050.7966.6802  REACH Gi0/0", "FE80::2                                     0 0050.7966.6802  REACH Gi0/0"]],
    ["show ipv6 ospf neighbor", () => ["            OSPFv3 Router with ID (1.1.1.1) (Process ID 1)", "", "Neighbor ID     Pri   State           Dead Time   Interface ID    Interface", "2.2.2.2           1   FULL/DR         00:00:35    4               GigabitEthernet0/0"]],
    ["show ipv6 interface <if>", (d, c) => { const f = ifName(c[0]); if (!f || f.long === "brief") return null; const i = d.ifs[f.long] || {}; return [`${f.long} is ${statusOf(i)}, line protocol is ${i.up && i.proto ? "up" : "down"}`, "  IPv6 is enabled, link-local address is FE80::211:22FF:FE33:4401", "  Global unicast address(es):", `    ${(i.v6 || "2001:DB8:0:12::1/64").toUpperCase().replace(/\/(\d+)$/, ", subnet is 2001:DB8:0:12::/$1")}`, "  Joined group address(es):", "    FF02::1", "    FF02::2", "    FF02::1:FF33:4401"]; }],
    ["show cdp neighbors detail", d => ["-------------------------", `Device ID: ${d.kind === "switch" ? "SW2" : "R2"}`, "Entry address(es):", `  IP address: ${d.kind === "switch" ? "192.168.1.3" : "10.0.12.2"}`, `Platform: ${d.kind === "switch" ? "cisco WS-C2960-24TT-L" : "Cisco ISR4331"},  Capabilities: ${d.kind === "switch" ? "Switch IGMP" : "Router Switch IGMP"}`,
      `Interface: ${d.kind === "switch" ? "GigabitEthernet0/1" : "GigabitEthernet0/0"},  Port ID (outgoing port): ${d.kind === "switch" ? "GigabitEthernet0/1" : "GigabitEthernet0/0/0"}`, "Holdtime : 151 sec", "", "Version :", "Cisco IOS Software, Version 15.2(4)M5, RELEASE SOFTWARE (fc2)", "", "Native VLAN: 1", "Duplex: full"]],
    ["show ntp associations", () => ["  address         ref clock       st   when   poll reach  delay  offset   disp", "*~10.0.0.1        192.0.2.10       2     36     64   377  1.012  -0.204  0.951", " * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured"]],
    ["show ip dhcp binding", () => ["Bindings from all pools not associated with VRF:", "IP address      Client-ID/              Lease expiration        Type       State      Interface", "                Hardware address/", "192.168.1.10    0100.5079.6668.10       Dec 22 2026 10:01 AM    Automatic  Active     GigabitEthernet0/1", "192.168.1.11    0100.5079.6668.11       Dec 22 2026 10:04 AM    Automatic  Active     GigabitEthernet0/1"]],
    ["show ip nat statistics", () => ["Total active translations: 3 (1 static, 2 dynamic; 2 extended)", "Outside interfaces:", "  GigabitEthernet0/0", "Inside interfaces:", "  GigabitEthernet0/1", "Hits: 1290  Misses: 14", "Dynamic mappings:", "-- Inside Source", "[Id: 1] access-list 1 interface GigabitEthernet0/0 refcount 2"]],
    ["show ip ospf interface <if>", (d, c) => { const f = ifName(c[0]); if (!f || /^brief$/i.test(c[0])) return null; const all = SHOW.find(x => x[0] === "show ip ospf interface")[1](d); const at = all.findIndex(l => l.startsWith(f.long + " ")); return at < 0 ? [`%OSPF: OSPF not enabled on ${f.long}`] : all.slice(at, at + 6); }],
    ["show ip dhcp snooping binding", () => ["MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface", "------------------  ---------------  ----------  -------------  ----  --------------------", "00:50:79:66:68:01   192.168.10.11    86112       dhcp-snooping   10    FastEthernet0/1", "00:50:79:66:68:02   192.168.10.12    86098       dhcp-snooping   10    FastEthernet0/2", "Total number of bindings: 2"]],
    ["show ip arp inspection vlan <n>", (d, c) => SHOW.find(x => x[0] === "show ip arp inspection")[1](d).map(l => l.replace(/^   10 /, `   ${String(c[0]).padStart(2)} `))],
    ["show ip dhcp snooping", () => ["Switch DHCP snooping is enabled", "DHCP snooping is configured on following VLANs:", "10,20", "Insertion of option 82 is enabled", "Interface                  Trusted    Allow option    Rate limit (pps)", "-----------------------    -------    ------------    ----------------", "GigabitEthernet0/1         yes        yes             unlimited", "FastEthernet0/1            no         no              15"]],
    ["show ip arp inspection", () => ["Source Mac Validation      : Disabled", "Destination Mac Validation : Disabled", "IP Address Validation      : Disabled", "", " Vlan     Configuration    Operation   ACL Match          Static ACL", " ----     -------------    ---------   ---------          ----------", "   10     Enabled          Active", "", " Vlan      Forwarded        Dropped     DHCP Drops      ACL Drops", "   10            211              3              3              0"]],
    ["show vrrp brief", d => ["Interface          Grp Pri Time  Own Pre State   Master addr     Group addr", "Gi0/1              1   110 3570       Y  Master  192.168.1.1     192.168.1.254"]],
    ["show power inline", () => ["Available:370.0(w)  Used:15.4(w)  Remaining:354.6(w)", "", "Interface Admin  Oper       Power   Device              Class Max", "                           (Watts)", "--------- ------ ---------- ------- ------------------- ----- ----", "Fa0/1     auto   on         6.3     IP Phone 7960       n/a   15.4", "Fa0/2     auto   off        0.0     n/a                 n/a   15.4"]],
    ["show interfaces transceiver", () => ["                                           Optical   Optical", "           Temperature  Voltage  Current   Tx Power  Rx Power", "Port       (Celsius)    (Volts)  (mA)      (dBm)     (dBm)", "---------  -----------  -------  --------  --------  --------", "Gi0/1        31.2       3.31     6.1      -2.4      -3.1"]],
    ["show ip access-lists", () => ["Standard IP access list 1", "    10 permit 192.168.1.0, wildcard bits 0.0.0.255 (12 matches)", "Extended IP access list 100", "    10 deny tcp any host 10.2.2.80 eq www (3 matches)", "    20 permit ip any any (57 matches)"]],
    ["show hosts", d => ["Default domain is lab.local", "Name/address lookup uses domain service", "Name servers are 8.8.8.8", "", "Host                      Port  Flags      Age Type   Address(es)", "SRV1                      None  (perm, OK)  0   IP    10.2.2.80"]],
    ["show policy-map interface <if>", (d, c) => { const f = ifName(c[0]); return f ? [` ${f.long}`, "", "  Service-policy output: WAN-OUT", "", "    Class-map: VOICE (match-any)", "      1543 packets, 246880 bytes", "      Match: dscp ef (46)", "      Priority: 20% (2000 kbps), burst bytes 50000, b/w exceed drops: 0", "", "    Class-map: class-default (match-any)", "      8811 packets, 5012332 bytes", "      Queueing", "      Fair-queue: per-flow queue limit 16 packets"] : null; }],
    ["show port-security", () => ["Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action", "                (Count)       (Count)          (Count)", "---------------------------------------------------------------------------", "      Fa0/1              1            1                  0         Shutdown", "---------------------------------------------------------------------------", "Total Addresses in System (excluding one mac per port)     : 0"]],
    ["show ip interface brief", d => showIpIntBrief(d)], ["show ip route", d => showIpRoute(d)], ["show ip route ospf", d => showIpRoute({ ...d, routes: d.routes.filter(r => r.code[0] === "O") , ifs: {} })],
    ["show running-config", d => showRun(d)], ["show startup-config", d => d.saved ? showRun(d).slice(1).map(l => l.replace("Current configuration", "Using 1532 out of 262144 bytes")) : ["startup-config is not present"]],
    ["show version", d => showVersion(d)], ["show interfaces status", d => showIntStatus(d)], ["show interfaces trunk", d => showTrunk(d)],
    ["show interfaces <if>", (d, c) => { const f = ifName(c[0]); return f ? showInterface(d, f) : null; }], ["show vlan brief", d => showVlanBrief(d)], ["show vlan", d => showVlanBrief(d)],
    ["show mac address-table", d => showMac(d)], ["show mac address-table dynamic", d => showMac(d)], ["show arp", d => showArp(d)], ["show ip arp", d => showArp(d)],
    ["show spanning-tree", d => showStp(d, 1)], ["show spanning-tree vlan <n>", (d, c) => showStp(d, +c[0])],
    ["show spanning-tree summary", d => [`Switch is in ${d.stp.mode} mode`, "Root bridge for: none", "PortFast Default            is disabled", "PortFast BPDU Guard Default is disabled", "", "Name                   Blocking Listening Learning Forwarding STP Active", "---------------------- -------- --------- -------- ---------- ----------", ...Object.keys(d.vlans).map(v => `VLAN${String(v).padStart(4, "0")}                      0         0        0          3          3`)]],
    ["show cdp neighbors", d => ["Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge", "                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone", "", "Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID",
      d.kind === "switch" ? "SW2              Gig 0/1           163            S I      WS-C2960  Gig 0/1" : "R2               Gig 0/0           151            R S I    ISR4331   Gig 0/0/0"]],
    ["show lldp neighbors", d => ["Capability codes:", "    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device", "", "Device ID           Local Intf     Hold-time  Capability      Port ID", d.kind === "switch" ? "SW2                 Gi0/1          120        B               Gi0/1" : "R2                  Gi0/0          120        R               Gi0/0/0", "", "Total entries displayed: 1"]],
    ["show ip ospf neighbor", d => ["Neighbor ID     Pri   State           Dead Time   Address         Interface", "2.2.2.2           1   FULL/DR         00:00:36    10.0.12.2       GigabitEthernet0/0"]],
    ["show ip ospf interface brief", d => ["Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C", ...Object.entries(d.ifs).filter(([, i]) => i.ip).map(([n, i]) => `${pad(ifName(n).short, 13)}${pad(1, 6)}${pad(0, 16)}${pad(i.ip + "/" + m2p(i.mask), 19)}${pad(1, 6)}${pad(n.endsWith("0/0") ? "BDR" : "DR", 6)}${n.endsWith("0/0") ? "1/1" : "0/0"}`)]],
    ["show standby brief", d => ["                     P indicates configured to preempt.", "                     |", "Interface   Grp  Pri P State   Active          Standby         Virtual IP",
      ...Object.entries(d.hsrp).map(([n, g]) => `${pad(ifName(n).short, 12)}${pad(g.grp, 5)}${pad(g.pri || 100, 4)}${g.pre ? "P" : " "} ${pad("Active", 8)}${pad("local", 16)}${pad("10.1.1.3", 16)}${g.vip}`), ...(Object.keys(d.hsrp).length ? [] : ["Gi0/1       1    100   Active  local           192.168.1.3     192.168.1.254"])]],
    ["show clock", () => ["*10:32:07.123 UTC Mon Dec 21 2026"]],
    ["show flash:", d => ["-#- --length-- -----date/time------ path", `1   ${d.kind === "switch" ? "15990784" : "33591768"} Dec 1 2026 09:12:30 +00:00 ${d.kind === "switch" ? "c2960-lanbasek9-mz.152-2.SE4.bin" : "c2900-universalk9-mz.SPA.152-4.M5.bin"}`, "", "221798400 bytes available (33591768 bytes used)"]],
    ["show vtp status", () => ["VTP Version capable             : 1 to 3", "VTP version running             : 2", "VTP Domain Name                 : LAB", "VTP Pruning Mode                : Disabled", "VTP Operating Mode              : Server", "Number of existing VLANs        : 8", "Configuration Revision          : 4"]],
    ["show etherchannel summary", d => ["Flags:  D - down        P - bundled in port-channel", "        s - suspended   U - in use      S - Layer2", "", "Group  Port-channel  Protocol    Ports", "------+-------------+-----------+-----------------------------------------------", ...(Object.keys(d.chan || {}).length ? Object.entries(d.chan).map(([g, c]) => `${pad(g, 7)}${pad("Po" + g + "(SU)", 14)}${pad(c.proto, 12)}${c.ports.map(p => p + "(P)").join(" ")}`) : ["1      Po1(SU)         LACP      Gi0/1(P)    Gi0/2(P)"])]],
    ["show access-lists", () => ["Standard IP access list 1", "    10 permit 192.168.1.0, wildcard bits 0.0.0.255 (12 matches)", "Extended IP access list 100", "    10 deny tcp any host 10.2.2.80 eq www (3 matches)", "    20 permit ip any any (57 matches)"]],
    ["show ip nat translations", () => ["Pro Inside global      Inside local       Outside local      Outside global", "tcp 203.0.113.1:1024   192.168.1.10:51544 8.8.8.8:443        8.8.8.8:443", "--- 203.0.113.5        192.168.1.20       ---                ---"]],
    ["show logging", d => ["Syslog logging: enabled (0 messages dropped)", "    Console logging: level debugging, 34 messages logged", "Log Buffer (8192 bytes):", `*Dec 21 10:01:12.441: %LINK-3-UPDOWN: Interface GigabitEthernet0/1, changed state to up`, `*Dec 21 10:01:13.441: %LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/1, changed state to up`, `*Dec 21 10:05:40.112: %SYS-5-CONFIG_I: Configured from console by console`]],
    ["show ip ssh", () => ["SSH Enabled - version 2.0", "Authentication timeout: 120 secs; Authentication retries: 3", "Minimum expected Diffie Hellman key size : 2048 bits"]],
    ["show ntp status", () => ["Clock is synchronized, stratum 3, reference is 10.0.0.1", "nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**24"]],
    ["show ipv6 interface brief", d => Object.entries(d.ifs).flatMap(([n, i]) => [`${pad(n, 23)}[${i.up && i.proto ? "up/up" : !i.up ? "administratively down/down" : "down/down"}]`, ...(i.v6 ? ["    FE80::211:22FF:FE33:4401", `    ${i.v6.toUpperCase()}`] : i.up ? ["    unassigned"] : [])])],
    ["show port-security interface <if>", (d, c) => ["Port Security              : Enabled", "Port Status                : Secure-up", "Violation Mode             : Shutdown", "Maximum MAC Addresses      : 1", "Total MAC Addresses        : 1", "Security Violation Count   : 0"]],
    ["show interfaces description", d => ["Interface                      Status         Protocol Description", ...Object.entries(d.ifs).map(([n, i]) => `${pad(ifName(n).short, 31)}${pad(!i.up ? "admin down" : yes(i.proto), 15)}${pad(yes(i.up && i.proto), 9)}${i.desc}`)]]
  ];
  const SWITCH_ONLY = /^show (ip dhcp snooping binding|vlan|mac address-table|spanning-tree|interfaces status|interfaces trunk|interfaces <if> switchport|vtp|etherchannel|port-security|ip dhcp snooping|ip arp inspection|power inline)/;
  function showIpInt(d, only) {
    return Object.entries(d.ifs).filter(([n]) => !only || n === only).flatMap(([n, i]) => [`${n} is ${statusOf(i)}, line protocol is ${i.up && i.proto ? "up" : "down"}`,
      ...(i.ip ? [`  Internet address is ${i.ip}/${m2p(i.mask)}`, `  Broadcast address is 255.255.255.255`, "  MTU is 1500 bytes", "  Helper address is not set", "  Outgoing access list is not set", "  Inbound  access list is not set", "  Proxy ARP is enabled"] : ["  Internet protocol processing disabled"])]);
  }
  function show(d, toks) {
    const full = SHOW.find(([pat]) => match(toks, pat));
    if (d.kind !== "switch" && full && SWITCH_ONLY.test(full[0])) return [" ".repeat(5) + "^", "% Invalid input detected at '^' marker.", "(that is a switch command; this device is a router)"];
    if (match(toks, "show ip interface")) return showIpInt(d);
    const one = match(toks, "show ip interface <if>"); if (one && ifName(one[0]) && one[0] !== "brief") return showIpInt(d, ifName(one[0]).long);
    for (const [pat, fn] of SHOW) { const c = match(toks, pat); if (c) { const out = fn(d, c); if (out) return out; } }
    // "show running-config | include x": filter the output, as IOS does
    const pipe = toks.indexOf("|");
    if (pipe > 0) { const base = show(d, toks.slice(0, pipe)), how = (toks[pipe + 1] || "").toLowerCase(), pat = toks.slice(pipe + 2).join(" ").toLowerCase();
      if (base && base.sim !== false) return base.filter(l => how.startsWith("e") ? !l.toLowerCase().includes(pat) : l.toLowerCase().includes(pat)); }
    return Object.assign([`(this lab does not model the output of "${toks.join(" ")}" yet)`], { sim: false });
  }

  /* the line you typed, run on the model: returns the lines the device prints */
  let CLOCK = 10 * 3600 + 30 * 60;   // log timestamps move forward a few seconds per message, like a real clock
  const now = () => { CLOCK += 2 + (CLOCK % 3); const h = Math.floor(CLOCK / 3600), m = Math.floor(CLOCK / 60) % 60, sec = CLOCK % 60; return `*Dec 21 ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(100 + (CLOCK * 37) % 900)}`; };
  function run(d, mode, line) {
    if (!d) return [];
    const t = words(line); if (!t.length) return [];
    if (d.kind === "pc") return pc(t);
    if (kw(t[0], "do") && t.length > 1 && /^(config|dhcp)/.test(mode)) return run(d, "exec", t.slice(1).join(" "));
    if (starts(t, "show")) return show(d, t);
    if (mode === "user" && match(t, "enable")) return [];
    if (match(t, "configure terminal")) return ["Enter configuration commands, one per line.  End with CNTL/Z."];
    if (match(t, "end")) return [`${now()}: %SYS-5-CONFIG_I: Configured from console by console`];
    if (match(t, "exit") || match(t, "disable")) return [];
    if (match(t, "copy running-config startup-config") || match(t, "write memory") || match(t, "write")) { d.saved = true; return ["Destination filename [startup-config]?", "Building configuration...", "[OK]"].slice(match(t, "write") || match(t, "write memory") ? 1 : 0); }
    if (match(t, "reload")) return ["Proceed with reload? [confirm]"];
    if (match(t, "erase startup-config") || match(t, "write erase")) { d.saved = false; return ["Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]", "[OK]", "Erase of nvram: complete"]; }
    if (starts(t, "ping")) return ping(t.find(x => /^\d{1,3}(\.\d{1,3}){3}$/.test(x)) || t[1]);
    if (starts(t, "traceroute")) return ["Type escape sequence to abort.", `Tracing the route to ${t[1]}`, "VRF info: (vrf in name/id, vrf out name/id)", "  1 10.0.12.2 1 msec 1 msec 0 msec", `  2 ${t[1]} 1 msec 1 msec *`];
    if (starts(t, "clear mac address-table")) { d.macs = []; return []; }
    if (starts(t, "clear")) return [];
    return config(d, mode, t);
  }
  function ping(ip) {
    return ["Type escape sequence to abort.", `Sending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:`, "!!!!!", "Success rate is 100 percent (5/5), round-trip min/avg/max = 1/1/2 ms"];
  }
  function pc(t) {
    const c = t.join(" ").toLowerCase();
    if (/^ipconfig \/all/.test(c)) return ["Windows IP Configuration", "", "Ethernet adapter Ethernet0:", "   Physical Address. . . . . . . . . : 00-50-79-66-68-10", "   DHCP Enabled. . . . . . . . . . . : Yes", "   IPv4 Address. . . . . . . . . . . : 192.168.1.10(Preferred)", "   Subnet Mask . . . . . . . . . . . : 255.255.255.0", "   Default Gateway . . . . . . . . . : 192.168.1.1", "   DHCP Server . . . . . . . . . . . : 192.168.1.1", "   DNS Servers . . . . . . . . . . . : 8.8.8.8"];
    if (/^ipconfig/.test(c)) return ["Windows IP Configuration", "", "Ethernet adapter Ethernet0:", "   IPv4 Address. . . . . . . . . . . : 192.168.1.10", "   Subnet Mask . . . . . . . . . . . : 255.255.255.0", "   Default Gateway . . . . . . . . . : 192.168.1.1"];
    if (/^arp -a/.test(c)) return ["Interface: 192.168.1.10 --- 0x4", "  Internet Address      Physical Address      Type", "  192.168.1.1           00-11-22-33-44-01     dynamic", "  192.168.1.255         ff-ff-ff-ff-ff-ff     static"];
    if (/^arp -d/.test(c)) return [];
    if (/^ping /.test(c)) { const ip = t[t.length - 1]; return [`Pinging ${ip} with 32 bytes of data:`, ...Array(4).fill(`Reply from ${ip}: bytes=32 time=1ms TTL=${/^192\.168\.1\./.test(ip) ? 255 : 254}`), "", `Ping statistics for ${ip}:`, "    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),"]; }
    if (/^tracert /.test(c)) return [`Tracing route to ${t[1]} over a maximum of 30 hops`, "", "  1    <1 ms    <1 ms    <1 ms  192.168.1.1", `  2     1 ms     1 ms     1 ms  ${t[1]}`, "", "Trace complete."];
    if (/^nslookup /.test(c)) return ["Server:  dns.lab.local", "Address:  192.168.1.53", "", `Name:    ${t[1]}`, "Address:  10.2.2.80"];
    return [];
  }
  // configuration: change the model; print only what IOS prints
  function config(d, mode, t) {
    const ifn = ifName(t[1] || ""), cur = d.cur && d.ifs[d.cur];
    if (starts(t, "hostname") && t[1]) { d.host = t[1]; return []; }
    if ((match(t, "interface <if>") || match(t, "interface range <rest>")) ) {
      if (starts(t, "interface range")) { d.cur = null; return []; }
      // a new logical interface is up; a router's physical ports start shut down, a switch's start up
      if (ifn) { if (!d.ifs[ifn.long]) { d.ifs[ifn.long] = { ip: null, mask: null, up: /^(Loopback|Vlan|Port-channel|Tunnel)/.test(ifn.long) || d.kind === "switch" || /\./.test(ifn.long), proto: true, desc: "", mode: "access", vlan: 1 };
        d.cur = ifn.long; if (/^Port-channel/.test(ifn.long)) return []; if (/^Loopback/.test(ifn.long)) return [`${now()}: %LINK-3-UPDOWN: Interface ${ifn.long}, changed state to up`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${ifn.long}, changed state to up`]; }
        d.cur = ifn.long; return []; }
    }
    if (starts(t, "no shutdown") && cur) { if (cur.up) return []; cur.up = true; cur.proto = true;
      return [`${now()}: %LINK-3-UPDOWN: Interface ${d.cur}, changed state to up`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${d.cur}, changed state to up`]; }
    if (match(t, "shutdown") && cur) { if (!cur.up) return []; cur.up = false;
      return [`${now()}: %LINK-5-CHANGED: Interface ${d.cur}, changed state to administratively down`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${d.cur}, changed state to down`]; }
    if (starts(t, "ip address") && cur && t[2] && /\./.test(t[2])) { cur.ip = t[2]; cur.mask = t[3] || "255.255.255.0"; return []; }
    if (starts(t, "ip address dhcp") && cur) return [`${now()}: %DHCP-6-ADDRESS_ASSIGN: Interface ${d.cur} assigned DHCP address 203.0.113.5, mask 255.255.255.0, hostname ${d.host}`];
    if (starts(t, "ipv6 address") && cur) { cur.v6 = t[2]; return []; }
    if (starts(t, "description") && cur) { cur.desc = t.slice(1).join(" "); return []; }
    if (starts(t, "speed") && cur) { cur.speed = t[1]; return []; }
    if (starts(t, "duplex") && cur) { cur.duplex = t[1]; return []; }
    if (starts(t, "switchport mode") && cur) { const m = (t[2] || "").toLowerCase(); cur.mode = "trunk".startsWith(m) ? "trunk" : "access";
      return cur.mode === "trunk" && d.kind === "switch" ? [`${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${d.cur}, changed state to down`, `${now()}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${d.cur}, changed state to up`] : []; }
    if (starts(t, "switchport access vlan") && cur) { const v = +t[3]; cur.vlan = v; if (!d.vlans[v]) { d.vlans[v] = "VLAN" + String(v).padStart(4, "0"); return ["% Access VLAN does not exist. Creating vlan " + v]; } return []; }
    if (starts(t, "switchport trunk native vlan") && cur) { cur.native = +t[4]; return []; }
    if (starts(t, "switchport trunk allowed vlan") && cur) { cur.allowed = t.slice(4).join(" "); return []; }
    if (starts(t, "vlan") && /^\d+$/.test(t[1] || "") && mode === "config") { if (!d.vlans[t[1]]) d.vlans[t[1]] = "VLAN" + String(t[1]).padStart(4, "0"); d.curVlan = t[1]; return []; }
    if (starts(t, "name") && mode === "config-vlan" && d.curVlan) { d.vlans[d.curVlan] = t[1]; return []; }
    if (starts(t, "spanning-tree portfast") && mode !== "config" && cur) { cur.portfast = true;
      return ["%Warning: portfast should only be enabled on ports connected to a single", " host. Connecting hubs, concentrators, switches, bridges, etc... to this", " interface  when portfast is enabled, can cause temporary bridging loops.", " Use with CAUTION", "", `%Portfast has been configured on ${d.cur} but will only`, " have effect when the interface is in a non-trunking mode."]; }
    if (starts(t, "spanning-tree portfast default")) return ["%Warning: this command enables portfast by default on all interfaces. You", " should now disable portfast explicitly on switched ports leading to hubs,", " switches and bridges as they may create temporary bridging loops."];
    if (starts(t, "spanning-tree mode") && d.stp) { d.stp.mode = (t[2] || "").toLowerCase().startsWith("r") ? "rapid-pvst" : "pvst"; return []; }
    if (starts(t, "spanning-tree vlan") && d.stp) { const v = t[2]; if (kw(t[3], "priority")) d.stp.prio[v] = +t[4]; if (kw(t[3], "root")) d.stp.prio[v] = kw(t[4], "primary") ? 24576 : 28672; return []; }
    if (starts(t, "channel-group") && cur) { const g = t[1]; d.chan = d.chan || {}; const c = d.chan[g] = d.chan[g] || { proto: /active|passive/i.test(t[3] || "") ? "LACP" : /desirable|auto/i.test(t[3] || "") ? "PAgP" : "-", ports: [] };
      c.ports.push(ifName(d.cur).short); return c.ports.length === 1 ? [`Creating a port-channel interface Port-channel ${g}`] : []; }
    if (starts(t, "ip route") && t.length >= 5) { const ad = /^\d+$/.test(t[5] || "") ? +t[5] : 1; d.routes = d.routes.filter(r => !(r.seed && r.net === t[2] && r.p === m2p(t[3]))); d.routes.push({ code: t[2] === "0.0.0.0" ? "S*" : "S", net: t[2], p: m2p(t[3]), ad, metric: 0, via: t[4] }); return []; }
    if (starts(t, "standby") && cur) { const g = d.hsrp[d.cur] = d.hsrp[d.cur] || { grp: t[1] };
      if (kw(t[2], "ip")) { g.vip = t[3]; return [`${now()}: %HSRP-5-STATECHANGE: ${d.cur} Grp ${t[1]} state Speak -> Standby`, `${now()}: %HSRP-5-STATECHANGE: ${d.cur} Grp ${t[1]} state Standby -> Active`]; }
      if (kw(t[2], "priority")) g.pri = +t[3]; if (kw(t[2], "preempt")) g.pre = true; return []; }
    if (starts(t, "vrrp") && cur && kw(t[2], "ip")) return [`${now()}: %VRRP-6-STATECHANGE: ${d.cur} Grp ${t[1]} state Init -> Backup`, `${now()}: %VRRP-6-STATECHANGE: ${d.cur} Grp ${t[1]} state Backup -> Master`];
    if (starts(t, "crypto key generate rsa")) return ["The name for the keys will be: " + d.host + ".lab.local", "", "% The key modulus size is 2048 bits", "% Generating 2048 bit RSA keys, keys will be non-exportable...", "[OK] (elapsed time was 1 seconds)", "", `${now()}: %SSH-5-ENABLED: SSH 2.0 has been enabled`];
    if (starts(t, "enable secret")) { d.secret = true; return []; }
    if (starts(t, "username")) { (d.users = d.users || []).push(t[1]); return []; }
    if (starts(t, "logging synchronous")) { d.logsync = true; return []; }
    if (starts(t, "router ospf")) return [];
    if (starts(t, "network") && mode === "config-router") return [`${now()}: %OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/0 from LOADING to FULL, Loading Done`];
    if (starts(t, "ip ospf") && kw(t[3] || "", "area")) return [`${now()}: %OSPF-5-ADJCHG: Process ${t[2]}, Nbr 2.2.2.2 on ${d.cur || "GigabitEthernet0/0"} from LOADING to FULL, Loading Done`];
    if (starts(t, "storm-control action shutdown")) return [];
    return [];   // most configuration commands print nothing on a real device
  }
  return { create, run, ifName, show, words, _match: match };
})();
if (typeof module !== "undefined") module.exports = { DEV };
