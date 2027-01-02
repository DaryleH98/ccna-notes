// The IPv4 classes worked out from their leading bits: a 1 adds the number above it, the first 0 stops, and the range ends
// one below the next class's start. blank: every box covered, for the question side; a tap uncovers one (anki/app.js).
function classChart(blank) {
  const rows = [["A", "0000", 0, 127, "/8"], ["B", "1000", 128, 191, "/16"], ["C", "1100", 192, 223, "/24"], ["D", "1110", 224, 239, ""], ["E", "1111", 240, 255, ""]], place = [128, 64, 32, 16];
  const box = (cls, v, what) => blank ? `<button type="button" class="cb" data-v="${v}" data-c="${cls}" aria-label="${what}: covered, tap to check">?</button>` : `<span class="cb ${cls}">${v}</span>`;
  return `<div class="cc"><span></span>${place.map(p => `<b>${p}</b><i></i>`).join("")}<b>Start</b><b>End</b><b>Mask</b>` +
    rows.map(([k, bits, a, z, m], r) => `<b class="k">${k}</b>` + [...bits].map((b, n) => box(b === "1" ? "add" : n === r ? "stop" : "free", b, `Class ${k}, the ${place[n]} bit`) + `<i>${n < 3 ? "+" : "="}</i>`).join("") +
      box("add", a, `Class ${k} start`) + box("end", z, `Class ${k} end`) + (m ? box("mask", m, `Class ${k} default mask`) : '<span class="cb free">none</span>')).join("") + "</div>" +
    (blank ? "" : `<p class="ck"><span class="nw"><span class="cb add">1</span> add the number above</span> <span class="nw"><span class="cb stop">0</span> first 0: stop</span> <span class="nw"><span class="cb free">0</span> free bit</span></p>`) +
    `<p class="ck"><b>Start</b>: add the numbers above the 1s. <b>End</b>: the next class's start, minus 1 (E is last, so 255).</p>`;
}
// Administrative distance and metric by route source (v2.0 topic 3.1). The first three are what v2.0 has you work with; it
// does not name EIGRP, RIP or BGP, but their codes can stand in a routing table, so they follow as background.
function adChart(blank) {
  const rows = [["C", "Connected", 0, "0"], ["S", "Static", 1, "0"], ["O", "OSPF", 110, "cost"], ["B", "eBGP", 20, ""], ["D", "EIGRP", 90, "bandwidth, delay"], ["R", "RIP", 120, "hop count"], ["D EX", "EIGRP external", 170, "bandwidth, delay"], ["B", "iBGP", 200, ""]];
  // the rest of Cisco's default distances (document 15986, plus NHRP and the DHCP default route): shown on the answer only
  const rare = [["D", "EIGRP summary", 5, "a route to Null0"], ["I", "IGRP", 100, "retired"], ["i", "IS&#8209;IS", 115, "used by large providers"], ["E", "EGP", 140, "retired"], ["o", "ODR", 160, "routes carried by CDP"], ["H", "NHRP", 250, "DMVPN tunnels"], ["S*", "DHCP default", 254, "gateway from a DHCP server"], ["", "Unknown", 255, "never installed"]];
  const box = (cls, v, what) => blank ? `<button type="button" class="cb" data-v="${v}" data-c="${cls}" aria-label="${what}: covered, tap to check">?</button>` : `<span class="cb ${cls}">${v}</span>`;
  const line = ([code, name, ad, metric]) => `<b class="k">${code}</b><span class="s">${name}</span>${box(ad < 2 || ad === 110 ? "add" : rare.some(r => r[2] === ad) ? "free" : "end", ad, name + " administrative distance")}<span class="s m">${metric || "path attributes"}</span>`;
  return `<div class="ad"><b>Code</b><b>Source</b><b>AD</b><b>Metric</b>${rows.slice(0, 3).map(line).join("")}<b class="all">Background: not named in v2.0</b>${rows.slice(3).map(line).join("")}${blank ? "" : `<b class="all">Rare: recognize, do not memorize</b>${rare.map(line).join("")}`}</div>
  <p class="ck"><b>AD</b>: trust in the source. Lowest wins, between routes to the same prefix. <b>Metric</b>: the best path within one source.</p>${blank ? "" : '<p class="ck">In <code>[110/2]</code>, 110 is the AD and 2 the metric.</p>'}`;
}
// fiber optics, one column each: which fiber, which light, how far. The same numbers as the Day 2 cards and the glossary
function fiberChart(blank) {
  const O = [["SX", "Multi", 850, "550 m"], ["LX", "Single", 1310, "5 km"], ["SR", "Multi", 850, "400 m"], ["LR", "Single", 1310, "10 km"], ["ER", "Single", 1550, "40 km"]];
  const box = (cls, v, what) => blank ? `<button type="button" class="cb" data-v="${v}" data-c="${cls}" aria-label="${what}: covered, tap to check">?</button>` : `<span class="cb ${cls}">${v}</span>`;
  const row = (label, f) => `<b>${label}</b>${O.map(f).join("")}`;
  return `<div class="ft"><b>Speed</b><b class="g g1">1 Gbps</b><b class="g g2">10 Gbps</b>${row("Type", o => `<b class="k">${o[0]}</b>`)}${row("Fiber", o => box(o[1] === "Multi" ? "add" : "end", o[1], o[0] + " fiber"))}${row("Light<br>in nm", o => box("free", o[2], o[0] + " light"))}${row("Up to", o => box("free", o[3], o[0] + " distance"))}</div>
  ${blank ? "" : '<p class="ck"><b>S</b> = Short: multimode. <b>L</b> = Long, <b>E</b> = Extended: single mode. S never means single mode.</p><p class="ck"><b>nm</b> (nanometer) = a billionth of a meter: the wavelength, or color, of the light, not a distance. Both ends must use the same light and the same fiber.</p><p class="ck">Learn the fiber and the distance first. Topic 1.1 does not name the nm values. Rare: ZR, single mode, 1550 nm, 80 km.</p>'}`;
}
// speed and duplex, one link a row (both ports 10/100): the speed and the duplex each end is set to, what SW2 ends up
// running, and the link. Speed and duplex always stand in their own columns
function duplexChart(blank) {
  const L = [["auto", "auto", "auto", "auto", "100", "full", "Up"], ["100", "full", "100", "full", "100", "full", "Up"], ["100", "full", "auto", "auto", "100", "half", "Up, errors"], ["100", "full", "100", "half", "100", "half", "Up, errors"], ["100", "full", "10", "full", "none", "none", "Down"]];
  const cls = v => /half|errors/.test(v) ? "stop" : /none|Down/.test(v) ? "end" : v === "Up" ? "add" : "free";
  const box = (v, what) => blank ? `<button type="button" class="cb" data-v="${v}" data-c="${cls(v)}" aria-label="${what}: covered, tap to check">?</button>` : `<span class="cb ${cls(v)}">${v}</span>`;
  return `<div class="ft dx"><b class="g g1">SW1 set to</b><b class="g g1">SW2 set to</b><b class="g g1">SW2 runs at</b><b class="g">Link</b>${"<b>Speed</b><b>Duplex</b>".repeat(3)}<b></b>${L.map(([s1, d1, s2, d2, s, d, link], r) => [s1, d1, s2, d2].map(v => `<b class="k">${v}</b>`).join("") + box(s, `Row ${r + 1}, SW2 speed`) + box(d, `Row ${r + 1}, SW2 duplex`) + box(link, `Row ${r + 1}, link`)).join("")}</div>
  ${blank ? "" : '<p class="ck"><b>1. Speed</b> set by hand on both ends and different: link down.</p><p class="ck"><b>2.</b> One end set, the other auto: the auto end senses the speed but not the duplex. At 10 or 100 it takes half; at 1000, full.</p><p class="ck"><b>3. Duplex</b> full against half is a mismatch: link up, speed still 100, but frames are damaged and dropped. Half side: late collisions. Full side: CRC errors and runts.</p><p class="ck"><b>Speed</b> is how fast each frame goes out. <b>Throughput</b> is how much data arrives. A mismatch cuts the throughput, most under heavy traffic; a few pings can still pass.</p><p class="ck"><b>Fix:</b> the same on both ends. <code>speed auto</code> and <code>duplex auto</code>, or <code>speed 100</code> and <code>duplex full</code>.</p><p class="ck">Both ports here are 10/100. At 10 Gbps and faster, Ethernet is full duplex only.</p>'}`;
}
// every IPv6 address type, grouped by who gets the packet: what it starts with and how far it reaches
function v6Chart(blank) {
  const V = [["Unicast", "one interface", [["Global unicast", "2000::/3", "The Internet", "Public"], ["Unique local", "FC00::/7", "Your company", "Private, 10.x"], ["Link local", "FE80::/10", "This link only", "169.254.<wbr>x.x"], ["Loopback", "::1", "The device itself", "127.0.0.1"], ["Unspecified", "::", "No address yet", "0.0.0.0"]]], ["Multicast", "every member of a group", [["Multicast", "FF00::/8", "The group", "224 to 239"]]], ["Anycast", "the nearest of several devices", [["Anycast", "No prefix of its own", "The nearest one", "Anycast"]]], ...(blank ? [] : [["Broadcast", "everyone", [["Broadcast", "None in IPv6", "Use FF02::1", "255.255.<wbr>255.255"]]], ["A route, not an address", "anything with no better match", [["Default route", "::/0", "Any network", "0.0.0.0/0"]]]])];
  const box = (v, c, what) => blank ? `<button type="button" class="cb" data-v="${v}" data-c="${c}" aria-label="${what}: covered, tap to check">?</button>` : `<span class="cb ${c}">${v}</span>`;
  return `<div class="pair"><div><div class="ft v6${blank ? "" : " v6ip"}"><b>Type</b><b>Starts with</b><b>Reaches</b>${blank ? "" : "<b>Like IPv4</b>"}${V.map(([k, who, rows]) => `<b class="g">${k}: to ${who}</b>` + rows.map(([n, s, r, v4]) => `<b class="k">${n}</b>` + box(s, n === "Broadcast" ? "stop" : n === "Link local" ? "add" : "free", n + ", starts with") + box(r, n === "Broadcast" ? "add" : "free", n + ", reaches") + (blank ? "" : `<span class="v4">${v4}</span>`)).join("")).join("")}</div>
  ${blank ? "" : '</div><div><p class="ck"><b>Spot it by the first digits</b></p><p class="ck"><b>2 or 3:</b> global, like a public IPv4 address.</p><p class="ck"><b>FD:</b> unique local, like 10.x. FC00::/7 covers FC and FD; real ones use FD.</p><p class="ck"><b>FE80:</b> link local. Every IPv6 interface has one. Hook: F<b>E</b> = stays on the <b>E</b>thernet link.</p><p class="ck"><b>FF:</b> multicast, <b>not broadcast</b>. Hook: FF = <b>F</b>or <b>F</b>olks in a group. (FF:FF:FF:FF:FF:FF is the Ethernet broadcast MAC.)</p><p class="ck"><b>Anycast:</b> a normal unicast address put on several devices. The prefix does not show it.</p><p class="ck"><b>No broadcast in IPv6.</b> Groups do that job: FF02::1 all nodes, FF02::2 all routers, FF02::5 and ::6 OSPFv3.</p><p class="ck"><b>::/0:</b> the default route, like 0.0.0.0/0. A router uses it when no other route matches. Not the same as <b>::</b>, which means no address yet.</p><p class="ck"><b>On R1:</b> <code>ipv6 route ::/0 2001:db8:0:12::2</code></p><p class="ck"><b>On v2.0:</b> the unicast types are an objective. Multicast and anycast are background.</p>'}</div></div>`;
}
// one link, R3 sends: which devices take in a packet to each IPv6 group, and what the scope digit says
function v6Groups(blank) {
  const H = ["R1 DR", "R2 BDR", "R4 other", "PC"], G = [["FF02::1", "1111"], ["FF02::2", "1110"], ["FF02::5", "1110"], ["FF02::6", "1100"]], N = ["all nodes", "all routers", "all OSPFv3", "DR and BDR"];
  const box = (on, what) => { const v = on ? "Yes" : "No", c = on ? "add" : "free"; return blank ? `<button type="button" class="cb" data-v="${v}" data-c="${c}" aria-label="${what}: covered, tap to check">?</button>` : `<span class="cb ${c}">${v}</span>`; };
  return `<div class="pair"><div><p class="ck"><b>One link. R3 sends to a group: who takes it in?</b></p><div class="ft v6g"><b>Group</b>${H.map(h => `<b>${h.replace(" ", "<br>")}</b>`).join("")}${G.map(([g, on], i) => `<b class="k">${g}${blank ? "" : `<small>${N[i]}</small>`}</b>` + H.map((h, j) => box(on[j] === "1", `${g}, ${h}`)).join("")).join("")}</div>
  ${blank ? "" : '</div><div><p class="ck"><b>::5 or ::6?</b> Both reach the DR and BDR. Only ::6 leaves out the other routers.</p><p class="ck"><b>How OSPFv3 uses them:</b> R3 sends an update to ::6. The DR sends it on to ::5, so every OSPF router gets it. Hellos go to ::5.</p><p class="ck"><b>FF is multicast, not broadcast.</b> IPv6 has no broadcast. FF02::1 comes closest: every device on the link. (FF:FF:FF:FF:FF:FF is the Ethernet broadcast MAC, not an IPv6 address.)</p><p class="ck"><b>Same endings as IPv4:</b> 224.0.0.1, .2, .5 and .6.</p><p class="ck"><b>4th digit = how far it travels:</b> FF0<b>2</b> this link, FF0<b>5</b> the site. Routers never forward FF02.</p>'}</div></div>`;
}
// the three spanning tree guards, one a row: what sets each off, the state the port goes to, and whether it comes back alone
function guardChart(blank) {
  const G = [["Root guard", "Better BPDU", "Root inconsistent", "Yes"], ["BPDU guard", "Any BPDU", "Err disabled", "No, by hand"], ["Loop guard", "BPDUs stop", "Loop inconsistent", "Yes"]];
  const cls = v => /^Yes/.test(v) ? "add" : /inconsistent/.test(v) ? "stop" : /^(No|Err)/.test(v) ? "end" : "free";
  const box = (v, what) => blank ? `<button type="button" class="cb" data-v="${v}" data-c="${cls(v)}" aria-label="${what}: covered, tap to check">?</button>` : `<span class="cb ${cls(v)}">${v}</span>`;
  return `<div class="pair"><div><div class="ft gd"><b>Guard</b><b>Set off by</b><b>Port goes</b><b>Recovers itself?</b>${G.map(([g, by, to, back]) => `<b class="k">${g}</b>` + box(by, g + ", set off by") + box(to, g + ", port goes") + box(back, g + ", recovers itself")).join("")}</div>
  ${blank ? "" : '<p class="ck"><b>Root guard:</b> ports to switches that must never be root. I should hear <b>nothing better</b>.</p><p class="ck"><b>BPDU guard:</b> ports to PCs, with PortFast. I should hear <b>nothing</b>.</p><p class="ck"><b>Loop guard:</b> root and alternate ports. I should <b>never stop</b> hearing.</p><p class="ck"><b>By hand:</b> unplug the switch, then <code>shutdown</code> and <code>no shutdown</code>. One port cannot run root guard and loop guard together.</p></div><div><p class="ck"><b>What the switch prints</b>, trimmed:</p><div class="gt"><p><b>BPDU guard:</b> <code>show interfaces status</code></p><pre>Gi0/5  <mark>err-disabled</mark>  10</pre><p><b>Root guard:</b> <code>show spanning-tree</code></p><pre>Gi0/2  Desg <mark>BKN*</mark>4  P2p <mark>*ROOT_Inc</mark></pre><p><b>Loop guard:</b> <code>show spanning-tree</code></p><pre>Gi0/1  Desg <mark>BKN*</mark>4  P2p <mark>*LOOP_Inc</mark></pre></div><p class="ck"><code>BKN*4</code> is two columns: state BKN* (broken, so blocked), cost 4. An inconsistent port still says connected in <code>show interfaces status</code>.</p>'}</div></div>`;
}
// Every diagram is drawn 300 wide, the room inside a card on an upright iPhone, and grows on a wider screen. Letters are never
// under 9.5. T: text at x, y (the baseline). B: a box with its text centered. tests/e2e/edges.test.js measures each one.
const DIAG = (() => {
  const T = (x, y, s, c = "", size = 11, anchor = "") => `<text x="${x}" y="${y}" font-size="${size}"${c ? ` class="${c}"` : ""}${anchor ? ` text-anchor="${anchor}"` : ""}>${s}</text>`;
  const R = (c, x, y, w, h, extra = "") => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"${extra}/>`;
  const B = (c, x, y, w, h, s, size = 11, tc = "") => R(c, x, y, w, h) + T(x + w / 2, y + h / 2 + size * .36, s, tc, size, "middle");
  const B2 = (c, x, y, w, h, a, b, size = 11) => R(c, x, y, w, h) + T(x + w / 2, y + h / 2 - 3, a, "", size, "middle") + T(x + w / 2, y + h / 2 + 11, b, "m", 10, "middle");
  const L = (c, x1, y1, x2, y2, w = 1.5) => `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${w}"/>`;
  const svg = (h, label, ...body) => `<svg viewBox="0 0 300 ${h}" role="img" aria-label="${label}">${body.flat().join("")}</svg>`;
  const pow = (n, rest) => `2<tspan dy="-4" font-size="9.5">${n}</tspan><tspan dy="4">${rest}</tspan>`;
  return {
osi: svg(262, "OSI and TCP/IP layers with the name of the data at each",
  T(2, 12, "OSI", "m"), T(134, 12, "TCP/IP", "m"), T(226, 12, "Data is a", "m"),
  [["7","Application","Data"],["6","Presentation","Data"],["5","Session","Data"],["4","Transport","Segment,"],["3","Network","Packet"],["2","Data Link","Frame"],["1","Physical","Bits"]].map((r, i) => { const y = 20 + i * 34; return R(i < 3 ? "boxa" : "box", 1, y, 126, 29) + T(8, y + 19, "L" + r[0], "ac", 12) + T(28, y + 19, r[1], "", 11) + (i === 3 ? T(226, y + 13, r[2], "am") + T(226, y + 26, "datagram", "am") : T(226, y + 19, r[2], "am")); }),
  B("boxa", 133, 20, 86, 97, "Application"), B("box", 133, 122, 86, 29, "Transport"), B("box", 133, 156, 86, 29, "Internet"), R("box", 133, 190, 86, 63), T(176, 217, "Link", "", 11, "middle"), T(176, 232, "(Network", "m", 10, "middle"), T(176, 244, "Access)", "m", 10, "middle")),

encap: svg(182, "Encapsulation: each layer adds its header, and Layer 2 adds a trailer too",
  T(1, 12, "Going down, each layer adds a header.", "m"),
  T(1, 42, "Data", "ac"), B("boxa", 180, 24, 72, 28, "Data"),
  T(1, 76, "Segment", "ac"), B("box", 136, 58, 44, 28, "L4 hdr", 10), B("boxa", 180, 58, 72, 28, "Data"),
  T(1, 110, "Packet", "ac"), B("box", 92, 92, 44, 28, "L3 hdr", 10), B("box", 136, 92, 116, 28, "Segment"),
  T(1, 144, "Frame", "ac"), B("boxm", 48, 126, 44, 28, "L2 hdr", 10), B("box", 92, 126, 160, 28, "Packet"), B("boxm", 252, 126, 46, 28, "FCS", 10),
  T(1, 174, "Only Layer 2 adds a trailer: the FCS.", "am")),

pins: svg(206, "Straight through and crossover cable pinouts",
  T(1, 12, "Straight through", "ac"), T(1, 26, "PC to switch", "m", 10), T(160, 12, "Crossover", "am"), T(160, 26, "PC to PC, or", "m", 10), T(160, 38, "switch to switch", "m", 10),
  [1, 2, 3, 6].map((p, i) => T(4, 62 + i * 27, p, "", 12) + T(124, 62 + i * 27, p, "", 12) + L("lna", 18, 58 + i * 27, 118, 58 + i * 27, 2) + T(163, 62 + i * 27, p, "", 12) + T(286, 62 + i * 27, p, "", 12)),
  [[0, 2], [1, 3], [2, 0], [3, 1]].map(([a, b]) => L("lnm", 177, 58 + a * 27, 280, 58 + b * 27, 2)),
  T(1, 174, "PC, router: send on 1,2; receive on 3,6", "m"), T(1, 192, "Switch: send on 3,6; receive on 1,2", "m")),

frame: svg(150, "Ethernet frame fields and their sizes",
  B2("boxm", 1, 2, 72, 40, "Preamble", "7 B"), B2("boxm", 77, 2, 44, 40, "SFD", "1 B"), B2("boxa", 125, 2, 85, 40, "Dest MAC", "6 B"), B2("boxa", 214, 2, 85, 40, "Src MAC", "6 B"),
  B2("boxa", 1, 52, 76, 40, "Type/Len", "2 B"), B2("box", 81, 52, 150, 40, "Packet (payload)", "46 to 1500 B"), B2("boxm", 235, 52, 64, 40, "FCS", "4 B"),
  T(1, 112, "Header 14 B + trailer 4 B = 18 B.", "am"), T(1, 128, "The preamble and SFD are not counted.", "m"), T(1, 144, "Read left to right, then the next row.", "m")),

arp: svg(176, "ARP request is a broadcast, the reply is a unicast",
  T(1, 12, "1. Request: BROADCAST", "am"), T(1, 26, "to FFFF.FFFF.FFFF", "am"), T(1, 40, '"Who has 192.168.1.3? Tell 192.168.1.1"', "m", 10),
  '<path class="lnm" d="M64 54 L238 54" stroke-width="2" marker-end="url(#ah)"/>',
  B("box", 1, 64, 62, 34, "PC1", 12), B("boxa", 119, 64, 62, 34, "SW1", 12), B("box", 237, 64, 62, 34, "PC3", 12), L("ln", 63, 81, 119, 81), L("ln", 181, 81, 237, 81),
  T(1, 112, "192.168.1.1", "m", 10), T(299, 112, "192.168.1.3", "m", 10, "end"),
  '<path class="lna" d="M236 126 L62 126" stroke-width="2" marker-end="url(#ah2)"/>',
  T(1, 148, "2. Reply: UNICAST", "ac"), T(1, 162, "straight back to PC1's MAC", "ac"),
  '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="am"/></marker><marker id="ah2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="ac"/></marker></defs>'),

classes: classChart(),

ad: adChart(),

fiber: fiberChart(),
// the same table twice: duplexerr has no covered version, because on those cards the table would name the cause
duplex: duplexChart(), duplexerr: duplexChart(),
// guardsans has no covered version: on a which feature card the three names would be a list to pick from
guards: guardChart(), guardsans: guardChart(),
// v6typesans has no covered version: its row names would answer a which type card
v6types: v6Chart(), v6typesans: v6Chart(), v6groups: v6Groups(), v6groupsans: v6Groups(),

// three routers in a row: whose address is the next hop from each side, both commands, and why a ping needs a route each way
v6static: `<div class="pair"><div>${svg(104, "Routers A, B and C in a row: network 1 joins A and B, network 2 joins B and C",
  T(94, 11, "Network 1", "ac", 11, "middle"), T(206, 11, "Network 2", "am", 11, "middle"), T(94, 24, "2001:DB8:1::/64", "m", 9.5, "middle"), T(206, 24, "2001:DB8:2::/64", "m", 9.5, "middle"),
  L("lna", 38, 46, 262, 46, 2.5), L("lnm", 168, 46, 262, 46, 2.5), B("box", 2, 31, 36, 30, "A", 13), B("box", 132, 31, 36, 30, "B", 13), B("box", 262, 31, 36, 30, "C", 13),
  T(43, 60, "::1"), T(127, 60, "::2", "", 11, "end"), T(173, 60, "::1"), T(257, 60, "::2", "", 11, "end"),
  T(2, 84, "A hands to B at", "", 10.5), T(2, 99, "2001:DB8:1::2", "ac", 10.5), T(298, 84, "C hands to B at", "", 10.5, "end"), T(298, 99, "2001:DB8:2::1", "am", 10.5, "end"))}
  <p class="ck"><b>The command:</b> <code>ipv6 route WHERE WHO</code></p><p class="ck"><b>WHERE:</b> the whole network, such as 2001:DB8:2::/64.</p><p class="ck"><b>WHO:</b> the next router's address on the cable I share.</p>
  <div class="gt"><p><b>On A</b>, to reach network 2:</p><pre>ipv6 route 2001:DB8:2::/64 2001:DB8:1::2</pre><p><b>On C</b>, to reach network 1:</p><pre>ipv6 route 2001:DB8:1::/64 2001:DB8:2::1</pre></div><p class="ck"><b>B needs no route:</b> it is plugged into both networks.</p></div>
  <div><p class="ck"><b>A ping needs both routes: there and back.</b> With only A's route, the ping reaches C, but C has no route to network 1 and drops its reply.</p><p class="ck"><b>Read an address:</b> network + the number at the router's end. 2001:DB8:2 and ::1 make 2001:DB8:2::1.</p><p class="ck"><b>Turn on routing:</b> <code>ipv6 unicast-routing</code></p><p class="ck"><b>Check it:</b> <code>show ipv6 route static</code></p><p class="ck"><b>Default route:</b> WHERE is ::/0. <b>One device only:</b> WHERE ends in /128.</p><p class="ck"><b>FE80 next hop:</b> name the exit interface first: <code>ipv6 route ::/0 g0/0 fe80::2</code></p></div></div>`,
macflow: svg(196, "How a switch learns MAC addresses, forwards and floods",
  [[1, "PC1", "G0/1"], [78, "PC2", "G0/2"], [155, "PC3", "G0/3"], [232, "PC4", "G0/4"]].map(([x, n, g]) => L("ln", x + 33, 82, 150, 34) + B2("box", x, 82, 67, 38, n, g, 12)), B("boxa", 105, 2, 90, 32, "SW1", 12),
  T(1, 144, "1. Learn the SOURCE MAC and its port.", "am"), T(1, 162, "2. Known destination: forward it.", "ac"), T(1, 180, "3. Unknown: flood, but not back out", "ac"), T(19, 194, "the port it came in on.", "ac")),

classbits: svg(232, "Network and host bits in classes A, B and C",
  [["A", 1, 8, "0", pow(7, " = 128 networks"), pow(24, " − 2 = 16,777,214 hosts")], ["B", 2, 16, "10", pow(14, " = 16,384 networks"), pow(16, " − 2 = 65,534 hosts")], ["C", 3, 24, "110", pow(21, " = 2,097,152 networks"), pow(8, " − 2 = 254 hosts")]].map((r, i) => { const y = 2 + i * 68, u = 8.8, x = 18, a = r[1] * u, n = r[2] * u; return T(1, y + 18, r[0], "ac", 14) + B("boxa", x + a, y, n - a, 26, "network", 10) + B("box", x + n, y, 281 - n, 26, "host", 10) + B("boxm", x, y, a, 26, r[3], 9.5) + T(x, y + 42, r[4], "m") + T(x, y + 57, r[5], "m"); }),
  T(1, 212, "Amber: the fixed leading bits that", "am"), T(1, 226, "define the class. They cannot vary.", "am")),

ifstatus: svg(192, "Interface status and protocol: what each pair means",
  T(1, 12, "Status (Layer 1) / Protocol (Layer 2)", "m"),
  [["administratively down / down", "Shut down. Fix: no shutdown", "boxm"], ["down / down", "Layer 1: cable, or the far end is off", "box"], ["up / down", "Layer 2: encapsulation or keepalives", "box"], ["up / up", "Working", "boxa"]].map((r, i) => R(r[2], 1, 20 + i * 43, 298, 38) + T(9, 36 + i * 43, r[0], "ac") + T(9, 51 + i * 43, r[1], "", 10.5))),

domains: svg(186, "A hub is one collision domain, a switch has one per port",
  T(1, 12, "HUB: one shared", "am"), T(1, 26, "collision domain", "am"), T(157, 12, "SWITCH: one", "ac"), T(157, 26, "domain per port", "ac"),
  `<rect x="1" y="34" width="142" height="112" rx="8" class="lnm" stroke-dasharray="6 4"/>`, [26, 72, 118].map(x => L("lnm", x, 108, 72, 72)), B("boxm", 34, 42, 76, 30, "Hub (L1)"), [6, 52, 98].map(x => B("box", x, 108, 40, 28, "PC", 12)),
  [178, 228, 278].map(x => L("lna", x, 108, 228, 72, 2)), B("boxa", 183, 42, 90, 30, "Switch (L2)"), [158, 208, 258].map(x => B("box", x, 108, 40, 28, "PC", 12)),
  T(1, 164, "Half duplex only.", "m", 10), T(1, 178, "CSMA/CD manages it.", "m", 10), T(157, 164, "Full duplex works.", "m", 10), T(157, 178, "No collisions.", "m", 10)),

sizes: svg(116, "Ethernet frame size limits",
  B("boxm", 1, 2, 56, 32, "runts"), B("boxa", 61, 2, 172, 32, "valid frames"), B("boxm", 237, 2, 62, 32, "giants"),
  T(1, 50, "under", "am", 10), T(1, 63, "64 B", "am", 10), T(61, 50, "64 B", "ac", 10), T(233, 50, "1518 B", "ac", 10, "end"), T(245, 50, "over", "am", 10), T(245, 63, "1518 B", "am", 10),
  T(1, 88, "1518 = 14 header + 1500 payload + 4 FCS", "m"), T(1, 106, "Not drawn to scale.", "m")),

hdr: svg(262, "IPv4 header fields and their sizes in bits",
  [[["Version", 4, "box", 52], ["IHL", 4, "box", 38], ["DSCP", 6, "box", 44], ["ECN", 2, "box", 38], ["Total Length", 16, "box", 126]], [["Identification", 16, "boxm", 120], ["Flags", 3, "boxm", 52], ["Fragment Offset", 13, "boxm", 126]], [["TTL", 8, "boxa", 64], ["Protocol", 8, "boxa", 90], ["Header Checksum", 16, "boxa", 144]], [["Source IP Address", 32, "boxa", 298]], [["Destination IP Address", 32, "boxa", 298]]].map((row, i) => { let x = 1; return row.map(f => { const o = B2(f[2], x, 1 + i * 41, f[3], 37, f[0], f[1] + " b", 10.5); x += f[3]; return o; }).join(""); }),
  R("box", 1, 206, 298, 26, ' stroke-dasharray="5 3"') + T(9, 223, "Options + padding (only if IHL is over 5)", "", 10.5), T(1, 246, "Amber: fragmentation. Blue: forwarding.", "am", 10.5), T(1, 260, "b = bits. Widths are not to scale.", "m", 10)),

frag: svg(290, "A 3,000 byte payload split into three IPv4 fragments",
  B("boxm", 1, 2, 30, 26, "20", 10), B("boxa", 31, 2, 268, 26, "3,000 B of data, MTU 1,500"),
  [["Fragment 1", 206, "1,480", "0", "1", "1,500"], ["Fragment 2", 206, "1,480", "185", "1", "1,500"], ["Fragment 3", 40, "40", "370", "0", "60"]].map((f, i) => { const y = 42 + i * 68; return B("boxm", 1, y, 30, 24, "20", 10) + B("box", 31, y, f[1], 24, f[2] + " B", 10) + T(1, y + 39, `${f[0]}: total length ${f[5]}`) + T(1, y + 53, `offset <tspan class="ac">${f[3]}</tspan> · MF <tspan class="am">${f[4]}</tspan>`, "m"); }),
  T(1, 254, "20 = the IP header, one on each.", "m"), T(1, 270, "All three carry the same Identification.", "m"), T(1, 286, "Offset counts 8 B units: 185 × 8 = 1,480", "am")),

rt: svg(240, "show ip route: what each code means",
  R("box", 1, 1, 298, 202), T(8, 17, "R1#show ip route", "ac"), T(8, 34, "Gateway of last resort is 192.168.1.1", "m", 10), T(8, 47, "to network 0.0.0.0", "m", 10),
  [["C", 68, ["192.168.1.0/24 is directly connected,", "G0/0"], "connected network"], ["L", 110, ["192.168.1.254/32 is directly connected,", "G0/0"], "local: R1's own address, a /32"], ["S", 152, ["10.0.0.0/8 [1/0] via 192.168.1.1"], "static, through a next hop"], ["S*", 181, ["0.0.0.0/0 [1/0] via 192.168.1.1"], "static default route"]].map(([code, y, lines, what]) => T(6, y, code, "am", 10) + lines.map((l, i) => T(24, y + i * 12, l, "", 10)).join("") + T(24, y + lines.length * 12, what, "m", 10)),
  T(1, 220, "[1/0]: administrative distance 1,", "m"), T(1, 234, "metric 0.", "m")),

lpm: svg(206, "Longest prefix match: which route wins",
  T(1, 13, "Packet to 10.1.1.5: which route wins?", "ac", 12),
  [["10.0.0.0/8", "match, prefix 8", 1, 0], ["10.1.0.0/16", "match, prefix 16", 1, 0], ["10.1.1.0/24", "match, prefix 24: WINS", 1, 1], ["10.1.2.0/24", "no match", 0, 0], ["0.0.0.0/0", "match, prefix 0", 1, 0]].map((r, i) => R(r[3] ? "boxa" : "box", 1, 23 + i * 33, 298, 28) + T(9, 41 + i * 33, r[0], "", 12) + T(112, 41 + i * 33, r[1], r[3] ? "ac" : r[2] ? "am" : "m")),
  T(1, 202, "The longest prefix wins, not list order.", "m")),

hops: svg(262, "A packet crossing two routers: the MACs change on each link, the IPs do not",
  T(1, 12, "From PC5, through RA and RB, to PC6.", "m"), T(1, 26, "MACs: last four digits.", "m", 10),
  [["PC5 → RA", "5555 → a1a1"], ["RA → RB", "a0a0 → b0b0"], ["RB → PC6", "b1b1 → 6666"]].map((r, i) => { const y = 36 + i * 64; return R("box", 1, y, 298, 58) + T(8, y + 34, r[0], "", 11) + R("boxm", 72, y + 5, 222, 22) + T(79, y + 20, "MAC " + r[1]) + R("boxa", 72, y + 31, 222, 22) + T(79, y + 46, "IP 172.16.1.10 → 172.16.2.20"); }),
  T(1, 242, "Amber: new MACs on every link.", "am"), T(1, 257, "Blue: the same IPs to the end (no NAT).", "ac")),

sub26: svg(212, "192.168.1.0/24 split into four /26 subnets",
  T(1, 12, "192.168.1.0/24 into four /26 subnets", "ac"), T(1, 26, "mask octet .192, size 64", "m"),
  [["0", "63"], ["64", "127"], ["128", "191"], ["192", "255"]].map((r, i) => { const x = 1 + (i % 2) * 151, y = 34 + (i >> 1) * 66; return R(i % 2 ? "boxa" : "box", x, y, 147, 60) + T(x + 8, y + 17, "network ." + r[0], "ac") + T(x + 8, y + 34, `use .${+r[0] + 1} to .${+r[1] - 1}`) + T(x + 8, y + 51, "broadcast ." + r[1], "am"); }),
  T(1, 180, "Next network: add 64 each time.", "m"), T(1, 194, "Broadcast: the next network, minus 1.", "m"), T(1, 208, "Usable: 64 − 2 = 62 in each.", "am")),

chart: svg(190, "Subnet chart: block size, mask octet and the prefixes in each octet",
  [["Block", [128, 64, 32, 16, 8, 4, 2, 1], "boxm", ""], ["Mask", [128, 192, 224, 240, 248, 252, 254, 255], "boxa", ""], ["Octet 4", [25, 26, 27, 28, 29, 30, 31, 32], "box", "/"], ["Octet 3", [17, 18, 19, 20, 21, 22, 23, 24], "box", "/"], ["Octet 2", [9, 10, 11, 12, 13, 14, 15, 16], "box", "/"]].map((r, i) => T(1, 18 + i * 28, r[0], i < 2 ? "am" : "m", 10) + r[1].map((v, j) => B(r[2], 48 + j * 31.5, 1 + i * 28, 29, 24, r[3] + v, 10.5)).join("")),
  T(1, 156, "Find your prefix, then read straight up:", "m"), T(1, 170, "its mask octet and block size.", "m"), T(1, 184, "The row says which octet they go in.", "m")),

vlans: svg(220, "One switch split into three VLANs, joined by a router",
  [0, 1, 2].map(i => L("lna", 130 + i * 20, 32, 130 + i * 20, 66, 2)), B("boxa", 105, 2, 90, 30, "R1", 12),
  [[1, "VLAN 10", "Eng .0/26", "boxm"], [102, "VLAN 20", "HR .64/26", "boxa"], [203, "VLAN 30", "Sales .128/26", "box"]].map(([x, a, b, c]) => L("ln", x + 48, 124, 150, 96) + B2(c, x, 124, 96, 40, a, b)), B("box", 100, 66, 100, 30, "SW1", 12),
  T(1, 184, "One router interface for each VLAN.", "m"), T(1, 199, "Broadcasts stay inside their VLAN.", "am"), T(1, 214, "Between VLANs: through R1.", "ac")),

trunk: svg(214, "An 802.1Q trunk carrying tagged frames and the untagged native VLAN",
  L("lna", 61, 20, 239, 20, 3), T(150, 13, "trunk (802.1Q)", "ac", 11, "middle"), B("boxa", 1, 2, 60, 36, "SW1", 12), B("boxa", 239, 2, 60, 36, "SW2", 12),
  [["tag 10", "SW2 puts it in VLAN 10", "m"], ["tag 20", "SW2 puts it in VLAN 20", "m"], ["", "no tag: SW2's native VLAN", "am"]].map((r, i) => { const y = 52 + i * 30; return (r[0] ? B("boxm", 1, y, 50, 24, r[0], 10) : "") + B("box", 51, y, 48, 24, "frame", 10) + T(106, y + 16, r[1], r[2]); }),
  T(1, 160, "Access ports: no tag. Trunks: tagged,", "m"), T(1, 174, "except the native VLAN (1 by default).", "m"), T(1, 192, "The native VLAN must match at both ends,", "am"), T(1, 206, "or frames land in the wrong VLAN.", "am"))
  };
})();
// the diagrams that can be worked out on the question side: the same chart with its boxes covered
const DIAG_BLANK = { classes: () => ["Work it out: fill in the chart, then tap a box to check it", classChart(true)], ad: () => ["Work it out: say each AD, then tap to check it", adChart(true)], fiber: () => ["Work it out: say the fiber, light and distance, then tap to check", fiberChart(true)], duplex: () => ["Work it out: say SW2's speed, its duplex and the link, then tap to check", duplexChart(true)], guards: () => ["Work it out: say what sets each guard off, the port state and the recovery, then tap to check", guardChart(true)], v6types: () => ["Work it out: say what each type starts with and how far it reaches, then tap to check", v6Chart(true)], v6groups: () => ["Work it out: say who gets each packet, then tap to check", v6Groups(true)] };
