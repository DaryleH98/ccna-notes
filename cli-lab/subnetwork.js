/* Worked subnetting: reads a subnetting question and shows the math step by step: the powers of 2, which octet the
   prefix breaks in (the octet index), the bit row 128 64 32 16 8 4 2 1, the block size and the block the address
   falls in. Every number is computed here, so the steps always match the question. Shared by the Anki app and the
   CLI lab (keep the two copies identical; a test checks). */
const SW = (() => {
  const ip2n = s => s.split(".").reduce((a, o) => (a * 256 + +o) >>> 0, 0);
  const n2ip = n => [24, 16, 8, 0].map(b => (n >>> b) & 255).join(".");
  const maskN = p => p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
  const fmt = n => Number(n).toLocaleString("en-US");
  const ORD = ["1st", "2nd", "3rd", "4th"];
  const BITS = [128, 64, 32, 16, 8, 4, 2, 1];
  const sup = n => `2<sup>${n}</sup>`;
  const ipOk = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split(".").every(o => +o <= 255);
  const maskOk = s => { if (!ipOk(s)) return false; const inv = (~ip2n(s)) >>> 0; return ((inv + 1) & inv) === 0; };
  const prefixOfMask = s => { const n = ip2n(s); let p = 0; while (p < 32 && (n >>> (31 - p)) & 1) p++; return p; };

  // the facts about a prefix: where it breaks, the bits in that octet, the block size
  function prefixFacts(p) {
    const boundary = p % 8 === 0, k = boundary ? Math.min(3, p / 8) : Math.floor(p / 8);   // 0-based octet index
    const nbits = boundary ? (p === 32 ? 8 : 0) : p % 8;                                   // network bits inside that octet
    const block = boundary ? (p === 32 ? 1 : 256) : 2 ** (8 - nbits), octet = boundary && p < 32 ? p / 8 : k;
    const mask = n2ip(maskN(p)), h = 32 - p;
    return { p, h, mask, wild: n2ip((~maskN(p)) >>> 0), boundary, k: boundary && p < 32 ? p / 8 : k, nbits, block, maskOctet: 256 - block === 256 ? 0 : 256 - block, octet,
      size: 2 ** h, usable: p >= 31 ? (p === 31 ? 2 : 1) : 2 ** h - 2 };
  }
  // the 8 bits of the octet where the prefix breaks, with the network bits marked
  function bitRow(f) {
    if (f.boundary && f.p < 32) return "";
    const on = BITS.map((b, i) => i < f.nbits);
    return `<table class="bits" aria-label="Bits of the ${ORD[f.k]} octet"><tr><th>bit</th>${BITS.map((b, i) => `<td class="${on[i] ? "on" : ""}${i === f.nbits - 1 ? " last" : ""}">${b}</td>`).join("")}</tr>` +
      `<tr><th>mask</th>${on.map(x => `<td class="${x ? "on" : ""}">${x ? 1 : 0}</td>`).join("")}</tr></table>`;
  }
  // the four octets side by side: 8 bits each, which are network and which are host (the picture that makes /24 click)
  function octetMap(f, ip) {
    const vals = ip ? ip.split(".") : ["x", "x", "x", "x"];
    const cell = i => { const net = Math.max(0, Math.min(8, f.p - 8 * i)); return net === 8 ? ["net", "network"] : net === 0 ? ["host", "host"] : ["split", `${net} net + ${8 - net} host`]; };
    // a split octet: the words on two short lines (they never wrap mid phrase on a phone) and a bar of 8 bits, n of them filled
    const td = (v, i) => { const n = Math.max(0, Math.min(8, f.p - 8 * i)), [cls, words] = cell(i);
      const text = cls === "split" ? `<span>${n} net</span><span>${8 - n} host</span>` : `<span>${words}</span>`;
      const bar = cls === "split" ? `<i class="bitbar" aria-hidden="true">${Array.from({ length: 8 }, (_, k) => `<i class="${k < n ? "on" : ""}"></i>`).join("")}</i>` : "";
      return `<td class="${cls}"><b>${v}</b><span>8 bits</span>${text}${bar}</td>`; };
    return `<table class="octmap" aria-label="Network and host bits by octet"><tr>${vals.map(td).join("")}</tr></table>` +
      `<span class="small">${f.p} network bits + ${f.h} host bits = 32</span>`;
  }
  // network, first host, …, last host, broadcast: why it is 2^h − 2
  function listing(net, bc, p) {
    if (p >= 31) return "";
    const n2 = x => n2ip(x >>> 0), rows = [[n2(net), "network (can't use)"], [n2(net + 1), "first host"], ["…", ""], [n2(bc - 1), "last host"], [n2(bc), "broadcast (can't use)"]];
    return `<table class="listing">${rows.map(([a, l]) => `<tr><td>${a}</td><td>${l ? "← " + l : ""}</td></tr>`).join("")}</table>`;
  }
  const EXAMPLE = p => p >= 24 ? "192.168.1.0" : p >= 16 ? "172.16.0.0" : "10.0.0.0";
  function maskSteps(f) {
    const ones = [8, 8, 8, 8].map((_, i) => Math.max(0, Math.min(8, f.p - 8 * i)));
    const steps = [`<span class="mk">Octets</span>an address is 4 octets of 8 bits. /${f.p} means the first ${f.p} bits are network:${octetMap(f, f.ip)}`,
      `<span class="mk">Mask</span>/${f.p} is ${f.p} ones, filled 8 per octet: ${ones.join(" + ")} → <b>${f.mask}</b>`];
    if (f.boundary && f.p < 32) steps.push(`<span class="mk">Octet index</span>/${f.p} ends exactly on an octet: ${f.p / 8} whole octet${f.p === 8 ? " is" : "s are"} network (${Array(f.p / 8).fill(8).join(" + ")} = ${f.p}), and the ${ORD.slice(f.p / 8).join(", ").replace(/, ([^,]*)$/, " and $1")} octet${f.p === 24 ? " is" : "s are"} all host bits.`);
    else steps.push(`<span class="mk">Octet index</span>${ORD[f.k]} octet: ${f.p} − ${8 * f.k} = ${f.nbits} network bit${f.nbits > 1 ? "s" : ""} in it.${bitRow(f)}${BITS.slice(0, f.nbits).join(" + ")} = <b>${f.maskOctet || 255}</b>`,
      `<span class="mk">Block size</span>the last network bit is worth <b>${f.block}</b> (and 256 − ${f.maskOctet || 255} = ${f.block}${f.p === 32 ? ", a single address" : ""}), so subnets go up in steps of ${f.block} in the ${ORD[f.k]} octet.`);
    return steps;
  }
  // the powers of 2 ladder: 2^1 upward, at least to 2^8, with the rung you need highlighted
  function powers(h) {
    const top = Math.min(32, Math.max(8, h));
    return `<div class="ladder" aria-label="Powers of 2">${Array.from({ length: top }, (_, i) => i + 1).map(x => `<span class="${x === h ? "hi" : x < h ? "below" : ""}">${sup(x)} = ${fmt(2 ** x)}</span>`).join("")}</div>`;
  }
  // your subnet chart, with the prefix found in its octet row and its column read straight up
  function chart(p) {
    if (p < 9 || p > 32) return "";
    const col = (p - 1) % 8, row = p >= 25 ? 0 : p >= 17 ? 1 : 2, ROWS = ["4th octet", "3rd octet", "2nd octet"], base = [24, 16, 8];
    const td = (v, on, strong) => `<td class="${strong ? "pick" : on ? "col" : ""}">${v}</td>`;
    return `<table class="schart" aria-label="Subnet chart"><tr><th>Block size</th>${BITS.map((b, i) => td(b, i === col, false)).join("")}</tr>` +
      `<tr><th>Mask octet</th>${BITS.map((b, i) => td(256 - b, i === col, false)).join("")}</tr>` +
      ROWS.map((n, r) => `<tr><th>${n}</th>${BITS.map((_, i) => td("/" + (base[r] + i + 1), false, r === row && i === col)).join("")}</tr>`).join("") + `</table>`;
  }
  function chartStep(p) {
    if (p < 9) return [];
    const col = (p - 1) % 8, block = BITS[col], mask = 256 - block, row = p >= 25 ? "4th" : p >= 17 ? "3rd" : "2nd";
    return [`<span class="mk">Subnet chart</span>find /${p} in the ${row} octet row and read straight up: mask octet <b>${mask}</b>, block size <b>${block}</b>${block === 1 ? ` (the ${row} octet is all network, so every octet after it is hosts)` : ""}.${chart(p)}`];
  }
  // the formulas each kind of question uses
  const F = {
    h: "h = 32 − prefix (host bits)", usable: "usable hosts = 2<sup>h</sup> − 2", block: "block size = 256 − mask octet",
    net: "network = ⌊octet ÷ block⌋ × block", bc: "broadcast = network + block − 1", subnets: "subnets = 2<sup>borrowed bits</sup>",
    need: "smallest h with 2<sup>h</sup> − 2 ≥ hosts needed", needS: "smallest s with 2<sup>s</sup> ≥ subnets needed",
    size: "range size = 2<sup>h</sup>", wild: "wildcard = 255.255.255.255 − mask", wildmask: "mask = 255.255.255.255 − wildcard",
    place: "binary place values: 128 64 32 16 8 4 2 1", ospf: "OSPF cost = reference bandwidth ÷ interface bandwidth (whole number, minimum 1)",
    stp: "STP root cost = sum of the port costs on the path to the root", bid: "bridge priority = priority (multiple of 4,096) + VLAN ID",
    mac: "tie on priority → the lower MAC address wins", lpm: "the longest prefix that contains the address wins", v6: "IPv6 addresses = 2<sup>128 − prefix</sup>",
    eui: "EUI-64 = MAC split in half + FFFE in the middle, then flip the 7th bit",
    order: "VLSM: largest first, each subnet starting where the last one ended (always on a multiple of its own block size)",
    nets: "networks = 2<sup>network bits not fixed by the class</sup>"
  };
  const formulas = keys => `<span class="mk">Formulas</span><ul class="formulas">${keys.map(k => `<li>${F[k]}</li>`).join("")}</ul>`;
  function hostSteps(f, net, bc) {
    if (f.p === 32) return [`<span class="mk">Hosts</span>/32 has 0 host bits: one address, used for a single host route or a loopback.`];
    if (f.p === 31) return [`<span class="mk">Hosts</span>/31 has 1 host bit: ${sup(1)} = 2 addresses, both usable on a point to point link.`];
    if (net == null) { net = ip2n(EXAMPLE(f.p)) & maskN(f.p); bc = (net | (~maskN(f.p) >>> 0)) >>> 0; }
    return [`<span class="mk">Hosts</span>h = 32 − ${f.p} = <b>${f.h}</b> host bits → ${sup(f.h)} = ${fmt(f.size)} addresses → ${fmt(f.size)} − 2 = <b>${fmt(f.usable)}</b> usable (minus the network and broadcast).${powers(f.h)}`,
      `<span class="mk">Why minus 2</span>${f.p === 24 || !f.ip ? `for example ${n2ip(net)}/${f.p}: ` : ""}the first address names the subnet and the last is its broadcast:${listing(net, bc, f.p)}`];
  }

  /* the five kinds of question */
  function addressWork(ip, p) {
    const f = { ...prefixFacts(p), ip }, o = ip.split(".").map(Number), net = (ip2n(ip) & maskN(p)) >>> 0, bc = (net | (~maskN(p) >>> 0)) >>> 0;
    const steps = [formulas(["h", "usable", "block", "net", "bc"]), ...chartStep(p), ...maskSteps(f)];
    if (!(f.boundary && p < 32) && p < 32) {
      const v = o[f.k], start = Math.floor(v / f.block) * f.block;
      const around = [start - f.block, start, start + f.block].filter(x => x >= 0 && x < 256);
      steps.push(`<span class="mk">Find the block</span>${ORD[f.k]} octet is ${v}: ${v} ÷ ${f.block} = ${Math.floor(v / f.block)} remainder ${v % f.block} → ${Math.floor(v / f.block)} × ${f.block} = <b>${start}</b>. Blocks: ${around.map(x => x === start ? `<b>${x}</b>` : x).join(", ")}…, so ${v} sits in ${start} to ${start + f.block - 1}.`);
    }
    steps.push(`<span class="mk">Network</span><b>${n2ip(net)}</b>${p < 32 ? `: keep the octets before the ${f.boundary ? "host part" : ORD[f.k] + " octet"}, ${f.boundary ? "" : "bring " + o[f.k] + " down to " + ((net >>> (8 * (3 - f.k))) & 255) + ", "}set every octet after it to 0.` : "."}`);
    if (p < 32) steps.push(`<span class="mk">Broadcast</span><b>${n2ip(bc)}</b>${f.boundary ? ": every host octet set to 255." : `: next block ${((net >>> (8 * (3 - f.k))) & 255) + f.block} − 1 = ${((bc >>> (8 * (3 - f.k))) & 255)}, and every octet after it 255.`}`);
    steps.push(...hostSteps(f, net, bc));
    if (p <= 30) steps.push(`<span class="mk">Range</span>first host ${n2ip(net + 1)} (network + 1), last host ${n2ip(bc - 1)} (broadcast − 1).`);
    return { title: `${ip}/${p}`, steps, result: { net: n2ip(net), bc: n2ip(bc), first: p <= 30 ? n2ip(net + 1) : n2ip(net), last: p <= 30 ? n2ip(bc - 1) : n2ip(bc), usable: f.usable, mask: f.mask, p } };
  }
  function prefixWork(p) {
    const f = prefixFacts(p);
    return { title: `/${p}`, steps: [formulas(["h", "usable", "block", "wild"]), ...chartStep(p), ...maskSteps(f), ...hostSteps(f), `<span class="mk">Wildcard</span>255.255.255.255 − ${f.mask} = <b>${f.wild}</b>`], result: { mask: f.mask, usable: f.usable, block: f.block, wild: f.wild, p } };
  }
  function maskWork(mask) {
    const p = prefixOfMask(mask), f = prefixFacts(p), parts = mask.split(".").map(Number);
    const counted = parts.map(x => { let n = 0; for (const b of BITS) if (x & b) n++; return n; });
    const k = parts.findIndex(x => x !== 255), odd = k >= 0 && parts[k] !== 0 ? k : -1;
    const steps = [`<span class="mk">Count the ones</span>${parts.map((x, i) => `${x} = ${counted[i]}`).join(", ")} → ${counted.join(" + ")} = <b>/${p}</b>` +
      (odd >= 0 ? `<br>${parts[odd]} = ${BITS.filter(b => parts[odd] & b).join(" + ")}${bitRow(f)}` : "")];
    if (odd >= 0) steps.push(`<span class="mk">Block size</span>256 − ${parts[odd]} = <b>${f.block}</b> in the ${ORD[odd]} octet (the octet index).`);
    return { title: mask, steps: [formulas(["block", "h", "usable"]), ...steps, ...chartStep(p), ...hostSteps(f)], result: { p, usable: f.usable, block: f.block } };
  }
  function hostsWork(n, plus) {
    const need = n + (plus ? 1 : 0);
    let h = 2; while (2 ** h - 2 < need) h++;
    const rows = []; for (let x = Math.max(2, h - 2); x <= h; x++) rows.push(`<tr class="${x === h ? "hi" : ""}"><td>${sup(x)} − 2</td><td>${fmt(2 ** x - 2)}</td><td>${2 ** x - 2 >= need ? "✓ fits" : "too small"}</td></tr>`);
    return { title: `${fmt(need)} host${need > 1 ? "s" : ""}${plus ? ` (${fmt(n)} + the gateway)` : ""}`, steps: [formulas(["need", "h"]),
      `<span class="mk">Powers of 2</span>climb the ladder to the smallest h where ${sup("h")} − 2 ≥ ${fmt(need)}:${powers(h)}<table class="pwt">${rows.join("")}</table>`,
      `<span class="mk">Prefix</span>h = ${h} host bits → 32 − ${h} = <b>/${32 - h}</b> (${prefixFacts(32 - h).mask}), ${fmt(2 ** h - 2)} usable.${h > 2 ? ` /${33 - h} would give only ${fmt(2 ** (h - 1) - 2)}.` : ""}`,
      ...chartStep(32 - h)
    ], result: { p: 32 - h, usable: 2 ** h - 2 } };
  }
  function subnetsWork(n, base) {
    let s = 0; while (2 ** s < n) s++;
    const rows = []; for (let x = Math.max(0, s - 2); x <= s; x++) rows.push(`<tr class="${x === s ? "hi" : ""}"><td>${sup(x)}</td><td>${fmt(2 ** x)}</td><td>${2 ** x >= n ? "✓ enough" : "too few"}</td></tr>`);
    const steps = [formulas(["needS", "subnets", "h", "usable"]), `<span class="mk">Powers of 2</span>borrow s bits: climb the ladder to the smallest s where ${sup("s")} ≥ ${fmt(n)} subnets:${powers(s)}<table class="pwt">${rows.join("")}</table>`];
    const result = { s };
    if (base != null) {
      const p = base + s; result.p = p;
      steps.push(`<span class="mk">Prefix</span>/${base} + ${s} borrowed = <b>/${p}</b>, ${fmt(2 ** s)} subnets.`);
      if (p <= 32) { const f = prefixFacts(p); steps.push(...chartStep(p), ...maskSteps(f), ...hostSteps(f)); result.mask = f.mask; result.usable = f.usable; }
    }
    return { title: `${fmt(n)} subnets${base != null ? ` from a /${base}` : ""}`, steps, result };
  }
  // VLSM: give each LAN (and each router link, a /30) the smallest subnet that fits, largest first, packed from the base
  function vlsmWork(ip, base, needs, links) {
    const start = (ip2n(ip) & maskN(base)) >>> 0, end = start + 2 ** (32 - base), short = base >= 24;
    const show = n => short ? "." + (n & 255) : n2ip(n);
    const all = [...needs.map((x, i) => ({ ...x, i })), ...Array.from({ length: links }, (_, k) => ({ name: links > 1 ? `Link ${k + 1}` : "Router link", n: 2, link: true, i: needs.length + k }))];
    const sorted = [...all].sort((a, b) => b.n - a.n || a.i - b.i);
    let at = start; const rows = [];
    for (const x of sorted) {
      let h = 2; while (2 ** h - 2 < x.n) h++;
      const size = 2 ** h, net = Math.ceil((at - start) / size) * size + start, bc = net + size - 1, fits = bc < end;
      rows.push({ name: x.name, n: x.n, link: !!x.link, h, p: 32 - h, size, usable: size - 2, net: n2ip(net), bc: n2ip(bc), lo: net, hi: bc, fits });
      at = bc + 1;
    }
    const ok = rows.every(r => r.fits), left = end - at;
    const table = `<table class="pwt vlsm"><tr><th>Need</th><th>Hosts</th><th>Block</th><th>Subnet and range</th></tr>${rows.map(r =>
      `<tr${r.fits ? "" : ' class="bad"'}><td>${r.name}</td><td>${fmt(r.n)}</td><td>${fmt(r.size)}</td><td><b>${show(r.lo)}/${r.p}</b><small>${show(r.lo)} to ${show(r.hi)}</small></td></tr>`).join("")}</table>`;
    return { title: `VLSM from ${n2ip(start)}/${base}`, steps: [formulas(["need", "h", "order"]),
      `<span class="mk">Largest first</span>${sorted.map(x => `${x.name} (${fmt(x.n)})`).join(" → ")}. A big block must start on a multiple of its size, so placing small subnets first can leave gaps a big one cannot use.`,
      `<span class="mk">Size each</span>climb the ladder to the smallest h where ${sup("h")} − 2 fits each need:<span class="vneed">${rows.map(r => `<span>${r.name}: ${fmt(r.n)} → ${sup(r.h)} − 2 = ${fmt(r.usable)} ≥ ${fmt(r.n)} → <b>/${r.p}</b></span>`).join("")}</span>${powers(Math.max(...rows.map(r => r.h)))}`,
      ...chartStep(rows[0].p).map(c => rows.length > 1 ? c.replace(/(block size <b>\d+<\/b>)/, `$1 for ${rows[0].name}. The others the same way: ${rows.slice(1).filter((r, i, a) => a.findIndex(x => x.p === r.p) === i).map(r => `/${r.p} → block ${fmt(r.size)}`).join(", ")}`) : c),
      `<span class="mk">Place them</span>start at ${n2ip(start)}; each subnet starts the address after the last one's broadcast:${table}`,
      `<span class="mk">Check</span>${ok ? `${rows.map(r => short ? `${r.lo & 255} is a multiple of ${fmt(r.size)}` : `${n2ip(r.lo)} starts ${fmt(r.lo - start)} addresses in, a multiple of ${fmt(r.size)}`).join(", ")}${short ? " (last octet)" : ""}. ${left > 0 ? `${fmt(left)} addresses are left over: ${show(at)} to ${show(end - 1)}.` : "The /" + base + " is used up exactly."}` : `<b>It does not fit</b>: the plan needs ${fmt(at - start)} addresses and the /${base} has ${fmt(end - start)}.`}`
    ], result: { rows: rows.map(({ name, p, net, bc }) => ({ name, p, net, bc })), left, ok } };
  }
  function rangeWork(lo, hi) {
    const a = ip2n(lo), b = ip2n(hi), size = b - a + 1, h = Math.log2(size), ok = Number.isInteger(h) && (a & (size - 1)) === 0;
    if (!ok) return { title: `${lo} to ${hi}`, steps: [`<span class="mk">Size</span>${fmt(size)} addresses is not a power of 2 starting on a block, so no single wildcard matches it exactly.`], result: {} };
    const p = 32 - h, f = prefixFacts(p);
    return { title: `${lo} to ${hi}`, steps: [formulas(["size", "h", "wild"]),
      `<span class="mk">Size</span>${hi} − ${lo} + 1 = <b>${fmt(size)}</b> addresses = ${sup(h)}, so h = ${h} host bits.${powers(h)}`,
      `<span class="mk">Prefix</span>32 − ${h} = <b>/${p}</b>, mask ${f.mask}.`, ...chartStep(p), ...maskSteps(f).slice(1),
      `<span class="mk">Wildcard</span>255.255.255.255 − ${f.mask} = <b>${f.wild}</b> (the host bits as 1s).`
    ], result: { p, wild: f.wild, size } };
  }
  function splitWork(ip, base, p) {
    const f = prefixFacts(p), s = p - base, net = (ip2n(ip) & maskN(base)) >>> 0, step = 2 ** (32 - p), count = 2 ** s;
    const list = Array.from({ length: Math.min(count, 8) }, (_, i) => `${i + 1}. ${n2ip((net + i * step) >>> 0)}`);
    return { title: `${n2ip(net)}/${base} into /${p}s`, steps: [formulas(["subnets", "block", "h", "usable"]),
      `<span class="mk">Bits borrowed</span>${p} − ${base} = ${s} → ${sup(s)} = <b>${fmt(count)}</b> subnets.${powers(s)}`, ...chartStep(p), ...maskSteps(f),
      `<span class="mk">The subnets</span>count up by the block size: ${list.join(" · ")}${count > 8 ? " …" : ""}`, ...hostSteps(f)
    ], result: { count, list: Array.from({ length: Math.min(count, 64) }, (_, i) => n2ip((net + i * step) >>> 0)) } };
  }

  /* ---------- other CCNA math: wildcards, binary, classes, OSPF and STP costs, STP priority, MACs, longest match, IPv6, EUI-64 ---------- */
  const hex2 = n => n.toString(16).toUpperCase().padStart(2, "0");
  const bin8 = n => n.toString(2).padStart(8, "0");
  const placeTable = (n, label) => `<table class="bits"><tr><th>bit</th>${BITS.map(b => `<td class="${n & b ? "on" : ""}">${b}</td>`).join("")}</tr><tr><th>${label}</th>${BITS.map(b => `<td class="${n & b ? "on" : ""}">${n & b ? 1 : 0}</td>`).join("")}</tr></table>`;
  function wildcardWork(w, base) {
    const o = w.split(".").map(Number), m = o.map(x => 255 - x).join("."), p = prefixOfMask(m), f = prefixFacts(p), h = 32 - p;
    const lo = base ? n2ip((ip2n(base) & maskN(p)) >>> 0) : null, hi = base ? n2ip(((ip2n(base) & maskN(p)) | (~maskN(p) >>> 0)) >>> 0) : null;
    const odd = o.findIndex(x => x !== 0 && x !== 255);
    return { title: `wildcard ${w}`, steps: [formulas(["wildmask", "size", "h"]),
      `<span class="mk">Invert</span>255 − each octet: ${o.map(x => `255 − ${x} = ${255 - x}`).join(", ")} → mask <b>${m}</b> = <b>/${p}</b>`,
      ...(odd >= 0 ? [`<span class="mk">The 1s</span>${o[odd]} = ${bin8(o[odd])}: the 1s are the bits that may be anything (host bits).${placeTable(o[odd], "wild")}`] : []),
      `<span class="mk">How many</span>${h} host bits → ${sup(h)} = <b>${fmt(2 ** h)}</b> addresses${h <= 30 ? ` (a /${p} block)` : ""}.${powers(h)}`,
      ...(lo ? [`<span class="mk">Range</span>${base} ${w} matches <b>${lo} to ${hi}</b>: every address whose bits under the wildcard's 0s match ${base}.`] : []), ...chartStep(p)
    ], result: { p, size: 2 ** h, mask: m, lo, hi } };
  }
  function binaryWork(bits) {
    const n = parseInt(bits, 2), parts = BITS.filter(b => n & b);
    return { title: `${bits} to decimal`, steps: [formulas(["place"]), `<span class="mk">Place values</span>add the values under each 1:${placeTable(n, "bits")}${parts.join(" + ")} = <b>${n}</b>`], result: { n } };
  }
  function decimalWork(n) {
    let left = n; const rows = BITS.map(b => { const take = left >= b; const before = left; if (take) left -= b; return `<tr><td>${b}</td><td>${before} ≥ ${b}?</td><td>${take ? `yes → 1, ${before} − ${b} = ${left}` : "no → 0"}</td></tr>`; });
    return { title: `${n} to binary`, steps: [formulas(["place"]), `<span class="mk">Subtract</span>go down the place values, writing 1 when it fits:<table class="pwt">${rows.join("")}</table>`, `<span class="mk">Result</span>${n} = <b>${bin8(n)}</b>${placeTable(n, "bits")}`], result: { bin: bin8(n) } };
  }
  function classWork(c) {
    const p = { A: 8, B: 16, C: 24 }[c], f = prefixFacts(p), first = { A: "0", B: "10", C: "110" }[c], range = { A: "1 to 126", B: "128 to 191", C: "192 to 223" }[c];
    const nbits = p - first.length, nets = 2 ** nbits;
    return { title: `Class ${c}`, steps: [formulas(["h", "usable", "nets"]), `<span class="mk">Class ${c}</span>first octet ${range} (leading bits ${first}), default mask /${p} = ${f.mask}.`,
      `<span class="mk">Networks</span>${p} network bits − ${first.length} fixed leading bit${first.length > 1 ? "s" : ""} (${first}) = ${nbits} → ${sup(nbits)} = <b>${fmt(nets)}</b> class ${c} networks.`, ...hostSteps(f)], result: { p, usable: f.usable, nets } };
  }
  const SPEEDS = { 10: ["Ethernet", "10 Mbps"], 100: ["Fast Ethernet", "100 Mbps"], 1000: ["Gigabit Ethernet", "1 Gbps"], 10000: ["10 Gigabit Ethernet", "10 Gbps"], 40000: ["40 Gigabit Ethernet", "40 Gbps"], 100000: ["100 Gigabit Ethernet", "100 Gbps"] };
  // OSPF cost as x over y, a row per link: always the four Ethernet speeds, and any other speed the card names
  function ospfCostWork(speeds) {
    const sp = [...new Set([10, 100, 1000, 10000, ...speeds])].sort((a, b) => a - b), fix = Math.max(10000, ...sp), cost = (ref, bw) => Math.max(1, Math.floor(ref / bw));
    const named = bw => SPEEDS[bw] || [bw + " Mbps link", bw + " Mbps"];
    const convert = `<div class="oc oc3"><span class="oc-h">Link</span><span class="oc-h">Convert to Mbps</span><span class="oc-h">y</span>${sp.map(bw => { const [name, speed] = named(bw); return `<span class="oc-l"><b>${name}</b><span class="oc-s">${speed}</span></span><span class="oc-r">${/Gbps/.test(speed) ? `${fmt(bw / 1000)} × 1,000` : "already Mbps"}</span><b class="oc-y">${fmt(bw)}</b>`; }).join("")}</div>`;
    const row = (ref, bw) => { const [name] = named(bw), raw = ref / bw, shown = raw < 1 ? String(+raw.toFixed(4)) : fmt(Math.floor(raw));
      return `<span class="oc-l"><b>${name}</b><span class="oc-s">${fmt(bw)} Mbps</span></span><span class="oc-f" role="img" aria-label="${fmt(ref)} divided by ${fmt(bw)}"><span class="oc-x">${fmt(ref)}</span><span class="oc-y">${fmt(bw)}</span></span><span class="oc-r">= ${shown}</span><b class="oc-c${raw < 1 ? " up" : ""}">${fmt(cost(ref, bw))}</b>`; };
    const grid = ref => `<div class="oc"><span class="oc-h">Link</span><span class="oc-h">x / y</span><span class="oc-h">Result</span><span class="oc-h">Cost</span>${sp.map(bw => row(ref, bw)).join("")}</div>`;
    return { title: "OSPF cost = x ÷ y", steps: [
      `<span class="mk">Plug in</span><b class="oc-x">x</b> = reference bandwidth, in Mbps. The same for every link.<br><b class="oc-y">y</b> = the link's bandwidth, in Mbps. For Gbps, multiply by 1,000:${convert}`,
      `<span class="mk">Default</span><b class="oc-x">x = 100</b>${grid(100)}<b class="oc-c up">1</b> The result was below 1, so the cost becomes 1. Everything from 100 Mbps up costs 1, so OSPF cannot tell those links apart.`,
      `<span class="mk">The fix</span><b class="oc-x">x = ${fmt(fix)}</b>, set on every router with <code>auto-cost reference-bandwidth ${fix}</code>${grid(fix)}Every link now has its own cost.`,
      `<span class="mk">Path</span>Add the cost of each outgoing interface along the path. The lowest total wins.`
    ], result: { costs: sp.map(bw => cost(100, bw)), fixed: sp.map(bw => cost(fix, bw)) } };
  }
  // link speed and cost, side by side: STP's costs are a fixed table, OSPF's are worked out (100 Mb/s reference by default)
  const LINKS = [["Ethernet", "10 Mb/s", 100, 10], ["Fast Ethernet", "100 Mb/s", 19, 1], ["Gigabit Ethernet", "1 Gb/s", 4, 1], ["10 Gigabit Ethernet", "10 Gb/s", 2, 1]];
  const costTable = () => `<table class="pwt costs"><tr><th>Link</th><th>Speed</th><th>STP cost</th><th>OSPF cost</th></tr>${LINKS.map(([n, sp, stp, ospf]) => `<tr><td>${n}</td><td class="nw">${sp}</td><td><b>${stp}</b></td><td>${ospf}</td></tr>`).join("")}</table>` +
    `<span class="costnote">STP: say it as 100, 19, 4, 2, slowest to fastest. Bits, not bytes: Gigabit is 1,000 Mb/s. OSPF: 100 Mb/s ÷ speed, never below 1, so everything from 100 Mb/s up costs 1 until you raise the reference bandwidth. Cisco's long STP costs (<code>spanning-tree pathcost method long</code>) are 2,000,000, 200,000, 20,000 and 2,000.</span>`;
  function stpTieWork() {
    const rounds = [["1", "Total cost to the root (the sum of the port costs along the path)", "Lowest cost"], ["2", "The neighbor's bridge ID: priority first, then MAC address", "Lowest bridge ID"], ["3", "The neighbor's port ID: port priority, then port number", "Lowest port ID"], ["4", "Your own port ID (only when two of your ports reach the same neighbor port, for example through a hub)", "Lowest port ID"]];
    return { title: "STP: choosing the root port", steps: [
      `<span class="mk">The rule</span>compare round by round and stop at the first difference. Lowest wins every round. Equal cost means round 1 already tied, so the answer starts at round 2.<table class="pwt rounds"><tr><th>#</th><th>Compare (lowest wins)</th></tr>${rounds.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join("")}</table>`,
      `<span class="mk">Neighbor</span>the switch at the other end of the cable, the one sending the BPDU. Never compare your own bridge ID here. Round 2 only ties when both cables go to the same neighbor; then its port numbers decide.`,
      `<span class="mk">Costs</span>round 1 adds these up along the path:${costTable()}`
    ], result: { rounds: rounds.length } };
  }
  function stpCostWork() {
    return { title: "STP port cost", steps: [formulas(["stp"]),
      `<span class="mk">Cost table</span>a lookup (IEEE 802.1D short costs), not a division:${costTable()}The old formula, 1,000 ÷ Mb/s, would make Gigabit cost 1 and leave nothing for faster links, so it was replaced by this table.`,
      `<span class="mk">Root cost</span>add the cost of each link on the way to the root: for example a 100 Mb/s link then a 1 Gb/s link = 19 + 4 = <b>23</b>. The lowest total picks the root port.`
    ], result: {} };
  }
  function stpPriorityWork(nums) {
    const steps = [formulas(["bid"]), `<span class="mk">The field</span>the bridge priority is 16 bits: 4 bits you set, then 12 bits for the VLAN ID (the extended system ID). The 12 bits give ${sup(12)} = 4,096 VLAN values, so each step of the 4 bits is worth <b>4,096</b>: 0, 4096, 8192 … 61440 (${sup(4)} = 16 values).`];
    for (const n of nums) { const base = n - (n % 4096), v = n % 4096; steps.push(`<span class="mk">${n}</span>${n} ÷ 4,096 = ${Math.floor(n / 4096)} remainder ${v} → configured priority <b>${base}</b> + VLAN <b>${v}</b>${v ? "" : " (no VLAN part: a value you type)"}.`); }
    return { title: "STP bridge priority", steps, result: { parts: nums.map(n => [n - (n % 4096), n % 4096]) } };
  }
  function macCompareWork(a, b) {
    const da = a.replace(/\./g, "").toUpperCase(), db = b.replace(/\./g, "").toUpperCase();
    let i = 0; while (i < 12 && da[i] === db[i]) i++;
    const lower = i === 12 ? null : parseInt(da[i], 16) < parseInt(db[i], 16) ? a : b;
    return { title: "Lowest MAC wins the tie", steps: [formulas(["mac"]),
      `<span class="mk">Compare</span>hex digit by digit from the left: ${a} vs ${b}. ${i === 12 ? "They are equal." : `The first difference is digit ${i + 1}: <b>${da[i]}</b> (${parseInt(da[i], 16)}) vs <b>${db[i]}</b> (${parseInt(db[i], 16)}). Hex A to F mean 10 to 15.`}`,
      `<span class="mk">Result</span>${lower ? `<b>${lower}</b> is lower, so it wins.` : "No winner."}`], result: { lower } };
  }
  function lpmWork(dest, routes) {
    const d = ip2n(dest), rows = routes.map(([ip, p]) => { const ok = ((d ^ ip2n(ip)) & maskN(p)) >>> 0 === 0; return { ip, p, ok }; });
    const best = rows.filter(r => r.ok).sort((x, y) => y.p - x.p)[0];
    return { title: `Longest match for ${dest}`, steps: [formulas(["lpm"]),
      `<span class="mk">Which match</span>keep the routes whose network contains ${dest}:<table class="pwt">${rows.map(r => `<tr class="${best && r === best ? "hi" : ""}"><td>${r.ip}/${r.p}</td><td>${r.ok ? `covers ${n2ip((ip2n(r.ip) & maskN(r.p)) >>> 0)} to ${n2ip(((ip2n(r.ip) & maskN(r.p)) | (~maskN(r.p) >>> 0)) >>> 0)} ✓` : "does not contain it"}</td></tr>`).join("")}</table>`,
      `<span class="mk">Longest wins</span>${best ? `<b>${best.ip}/${best.p}</b>: the most network bits (/${best.p}) is the most specific match. AD and metric only matter between routes of the same length.` : "No route matches: the default route, if any, is used."}`], result: { best: best ? `${best.ip}/${best.p}` : null } };
  }
  function ipv6SizeWork(p) {
    const h = 128 - p;
    return { title: `IPv6 /${p}`, steps: [formulas(["v6"]), `<span class="mk">Host bits</span>128 − ${p} = <b>${h}</b> → ${sup(h)} = <b>${h <= 40 ? fmt(2 ** h) : "about " + (2 ** h).toExponential(2)}</b> addresses.`,
      `<span class="mk">No minus 2</span>IPv6 has no broadcast address, so ${h <= 3 ? "all of them are usable" : "you do not subtract 2"}.`], result: { size: h <= 40 ? 2 ** h : null } };
  }
  // the first byte as its two hex digits, each opened into its 4 bits, with bit 7 (worth 2, in the second digit) marked
  function nibbleTable(b, f) {
    const bits = n => [7, 6, 5, 4, 3, 2, 1, 0].map(i => (n >> i) & 1), H = hex2(b), F = hex2(f), cell = (v, k) => `<td class="${k === 6 ? "on" : ""}${k === 4 ? " sep" : ""}">${v}</td>`;
    const row = (label, vals) => `<tr><th>${label}</th>${vals.map(cell).join("")}</tr>`;
    return `<table class="bits nib"><tr><th>hex digit</th><td colspan="4">${H[0]}</td><td colspan="4" class="sep">${H[1]}</td></tr>` +
      row("bit", [1, 2, 3, 4, 5, 6, 7, 8]) + row("worth", [8, 4, 2, 1, 8, 4, 2, 1]) + row("before", bits(b)) + row("after", bits(f)) +
      `<tr><th>hex digit</th><td colspan="4">${F[0]}</td><td colspan="4" class="sep on">${F[1]}</td></tr></table>`;
  }
  function eui64Work(mac) {
    const d = mac.replace(/[.:-]/g, "").toUpperCase(), b1 = parseInt(d.slice(0, 2), 16), f1 = b1 ^ 2;
    const id = (hex2(f1) + d.slice(2, 6) + "FFFE" + d.slice(6)).match(/.{4}/g).join(":");
    return { title: `EUI-64 from ${mac}`, steps: [formulas(["eui"]),
      `<span class="mk">Split</span>${d.slice(0, 6)} | ${d.slice(6)} (24 bits each), insert FFFE in the middle → ${d.slice(0, 6)}FFFE${d.slice(6)}`,
      `<span class="mk">Hex digits</span>one hex digit is 4 bits. It counts 0 to 9, then A = 10, B = 11, C = 12, D = 13, E = 14, F = 15 (the most 4 bits can hold). A MAC is 12 hex digits: 12 × 4 = 48 bits.`,
      `<span class="mk">Where bit 7 is</span>the first byte is 8 bits, so it is the first <b>two</b> hex digits, <b>${d[0]}</b> and <b>${d[1]}</b>. Bits 1 to 4 are the first digit, bits 5 to 8 the second, so bit 7 falls inside the <b>second</b> digit, where it is worth 2.${nibbleTable(b1, f1)}`,
      `<span class="mk">Flip bit 7</span>only the second digit changes: add 2 if its 2 bit is 0, take 2 away if it is 1. ${d[1]} → <b>${hex2(f1)[1]}</b>, so ${d.slice(0, 2)} becomes <b>${hex2(f1)}</b>. The pairs: 0↔2, 1↔3, 4↔6, 5↔7, 8↔A, 9↔B, C↔E, D↔F.`,
      `<span class="mk">Why this bit</span>in a MAC, bit 7 says who assigned it: 0 = the maker (globally unique), 1 = set locally. IPv6 reads the bit the other way round (1 = globally unique), so EUI-64 flips it.`,
      `<span class="mk">Interface ID</span><b>${id}</b>`], result: { id } };
  }

  /* reading the question: which kinds of work it needs, most specific first */
  const num = s => +String(s).replace(/,/g, "");
  function otherTasks(t, day) {
    const out = [], v6 = /IPv6|::|\bFE80|2001:/i.test(t);
    const mac = [...t.matchAll(/\b([0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4})\b/g)].map(m => m[1]);
    if (/EUI/i.test(t) && mac.length) out.push({ kind: "eui64", mac: mac[0] });
    else if (mac.length >= 2 && /root|lower|wins|elect/i.test(t)) out.push({ kind: "maccmp", a: mac[0], b: mac[1] });
    const wild = t.match(/(?:\b(\d{1,3}(?:\.\d{1,3}){3}) )?\b(0\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/);
    if (wild && /wildcard|network \d|access-list|permit|deny/i.test(t) && maskOk(wild[2].split(".").map(x => 255 - x).join("."))) out.push({ kind: "wildcard", w: wild[2], base: wild[1] && ipOk(wild[1]) && !/^0\./.test(wild[1]) ? wild[1] : null });
    for (const m of t.matchAll(/\b([01]{8})\b/g)) out.push({ kind: "binary", bits: m[1] });
    const dec = t.match(/Convert (\d{1,3}) to binary/i); if (dec && +dec[1] <= 255) out.push({ kind: "decimal", n: +dec[1] });
    for (const m of t.matchAll(/\bClass ([ABC])\b/g)) if (/hosts?|how many|usable/i.test(t)) out.push({ kind: "class", c: m[1] });
    if (/Which class allows/i.test(t)) for (const c of "ABC") if (!out.some(x => x.c === c)) out.push({ kind: "class", c });
    // the card's day says which protocol a bare "cost" or "priority" is about
    const ospf = (/OSPF|reference bandwidth|auto-cost/i.test(t) || [26, 27, 28].includes(day)) && /cost/i.test(t), stp = /\bSTP\b|spanning|root cost|port cost|\bRSTP\b/i.test(t) || [20, 21, 22].includes(day);
    const speeds = [...t.matchAll(/\b(10|40|100)\s?(?:Gbps|Gb\/s|Gig(?:abit)?|G)\b|\b(10|100|1000)\s?(?:Mbps|Mb\/s)\b|\b(1)\s?(?:Gbps|Gb\/s)\b/gi)].map(m => m[1] ? +m[1] * 1000 : m[2] ? +m[2] : 1000);
    if (/\bGigabit\b/i.test(t) && !speeds.includes(1000)) speeds.unshift(1000);
    if (/FastEthernet|Fast Ethernet/i.test(t) && !speeds.includes(100)) speeds.unshift(100);
    // cost math only when the question is about working a cost out, not about what happens on a tie
    if (ospf && (speeds.length || /reference|calculat|bandwidth/i.test(t))) out.push({ kind: "ospfcost", speeds: [...new Set(speeds)].sort((a, b) => a - b) });
    else if (!ospf && stp && /\bcosts?\b/i.test(t.replace(/Role\s+Sts\s+Cost/g, "")) && !/tie/i.test(t)) out.push({ kind: "stpcost" });
    // root port questions, and ties: the rounds of the election, with the cost table
    if (!ospf && stp && (/tie.?break|\btie\b|equal cost|which port becomes|\belect|blocks?\b|blocking/i.test(t) || /root port/i.test(t) && /cost|path/i.test(t)) && !/HSRP|VRRP|OSPF|EtherChannel|parallel [^.]*links[^.]*blocks|\b(?:root|loop|BPDU|which) guard\b/i.test(t)) out.push({ kind: "stptie" });
    const pri = [...t.matchAll(/\b(\d{4,5})\b/g)].map(m => +m[1]).filter(n => n > 4096 && n <= 65535 && n % 4096 !== 0);   // displayed values like 32769: priority + VLAN
    if (/priority|4096|extended system ID|sys-id/i.test(t) && (stp || /4096|bridge|root/i.test(t)) && !/HSRP|VRRP|OSPF|DR\b/.test(t)) out.push({ kind: "stpprio", nums: [...new Set(pri)] });
    const routes = [...t.matchAll(/\b(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})\b/g)].filter(m => ipOk(m[1])).map(m => [m[1], +m[2]]);
    const dest = t.match(/(?:goes to|destined (?:for|to)|packet (?:for|to)) (\d{1,3}(?:\.\d{1,3}){3})\b(?!\/)/i);
    if (dest && ipOk(dest[1]) && routes.length >= 2) out.push({ kind: "lpm", dest: dest[1], routes });
    const v6p = t.match(/\/(1[01]\d|12[0-8]|[4-9]\d)\b/);
    if (v6 && v6p && /how many|usable|addresses/i.test(t)) out.push({ kind: "ipv6size", p: +v6p[1] });
    if (/bits in each group/i.test(t)) out.push({ kind: "ipv6group" });
    return out;
  }
  function tasks(text, opts = {}) {
    const t = String(text).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
    const other = otherTasks(t, opts.day);
    // IPv6 questions and the other kinds of math are not read as IPv4 subnetting
    if (/IPv6|::|\bFE80|2001:/i.test(t) || other.some(x => ["lpm", "wildcard", "eui64", "ospfcost"].includes(x.kind))) return other.slice(0, 4);
    // "What wildcard matches X/20?": the prefix work, which ends with the wildcard
    const sub = subnetTasks(t).map(x => x.kind === "address" && /wildcard/i.test(t) ? { kind: "prefix", p: x.p } : x);
    // outside the subnetting days, IPv4 subnet math only when the question asks about it
    const asks = opts.sub !== false || /subnet|network address|broadcast|host range|usable|valid host|first host|last host|how many hosts|prefix length|CIDR|wildcard|which mask|\bmask\b/i.test(t);
    return [...(asks ? sub : []), ...other].slice(0, 4);
  }
  function subnetTasks(t) {
    const out = [], used = new Set();
    const range = t.match(/\b(\d{1,3}(?:\.\d{1,3}){3}) to (\d{1,3}(?:\.\d{1,3}){3})\b/);
    if (range && ipOk(range[1]) && ipOk(range[2]) && ip2n(range[2]) >= ip2n(range[1])) return [{ kind: "range", lo: range[1], hi: range[2] }];
    const ipps = [...t.matchAll(/\b(\d{1,3}(?:\.\d{1,3}){3}) ?\/ ?(\d{1,2})\b/g)].filter(m => ipOk(m[1]) && +m[2] <= 32);
    const baseP = ipps.length ? +ipps[0][2] : (t.match(/(?:from|in|of) an? \/(\d{1,2})\b/i) || [])[1];
    // subnets needed: "14 subnets", "into 4 subnets", "500 subnets"
    for (const m of t.matchAll(/(?<![\/\d.,])\b(\d[\d,]*) (?:equal )?subnets\b/gi)) {   // not the 27 of "/27 subnets"
      const n = num(m[1]); if (n >= 2 && n <= 1 << 22) { out.push({ kind: "subnets", n, base: baseP != null ? +baseP : null }); }
    }
    // "split X/24 into /27s", "How many /27 subnets fit in a /24"
    const into = t.match(/into \/(\d{1,2})s?\b/i), fit = t.match(/\/(\d{1,2}) subnets fit in an? \/(\d{1,2})/i);
    if (fit) out.push({ kind: "split", ip: "0.0.0.0", base: +fit[2], p: +fit[1] });
    else if (into && ipps.length && +into[1] > +ipps[0][2]) { out.push({ kind: "split", ip: ipps[0][1], base: +ipps[0][2], p: +into[1] }); used.add(ipps[0][0]); }
    // a VLSM plan: a base network and two or more LANs with host counts ("LAN A needs 100 hosts, LAN B 50"), maybe router links
    const lans = [...t.matchAll(/\bLAN ([A-Z]) (?:needs )?(\d[\d,]*)\b/g)].map(m => ({ name: "LAN " + m[1], n: num(m[2]) }));
    if (lans.length >= 2 && ipps.length) {
      const lk = t.match(/\b(\d+|a|an|one|two|three) (?:router |point to point |WAN |serial )?links?\b/i);
      const links = lk ? ({ a: 1, an: 1, one: 1, two: 2, three: 3 }[lk[1].toLowerCase()] || +lk[1]) : 0;
      return [{ kind: "vlsm", ip: ipps[0][1], base: +ipps[0][2], needs: lans, links }];
    }
    // hosts needed: "300 hosts", "30 hosts plus a router interface"
    // "plus a router interface", or a LAN of PCs, whose gateway (the router) needs an address of its own too
    const plus = /plus (?:its |a |the )?(?:gateway|router)/i.test(t) || /\bLAN has \d[\d,]* PCs\b/i.test(t);
    const hostNums = [...t.matchAll(/\b(\d[\d,]*) (?:usable )?(?:hosts|PCs)\b/gi)].map(m => num(m[1]));
    for (const m of t.matchAll(/\bLAN [A-Z] (?:needs )?(\d[\d,]*)\b/g)) if (!hostNums.includes(num(m[1]))) hostNums.push(num(m[1]));
    for (const n of hostNums) if (n >= 1 && n <= (1 << 30)) out.push({ kind: "hosts", n, plus: plus && hostNums.length === 1 });
    const hasNeed = out.length > 0;
    // address with prefix: the full worked method (skipped when it is only the parent of a split or a need)
    for (const m of ipps) if (!used.has(m[0]) && !(hasNeed && m === ipps[0] && /\.0$/.test(m[1]))) out.push({ kind: "address", ip: m[1], p: +m[2] });
    // a prefix on its own
    if (!hasNeed) for (const m of t.matchAll(/(?:^|[\s(,:])\/(\d{1,2})\b/g)) { const p = +m[1]; if (p <= 32 && !out.some(x => x.p === p)) out.push({ kind: "prefix", p }); }
    // a dotted mask
    for (const m of t.matchAll(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/g)) if (maskOk(m[1]) && /^255\./.test(m[1]) && !ipps.some(x => x[1] === m[1])) out.push({ kind: "mask", mask: m[1] });
    return out.slice(0, 4);
  }
  function work(task) {
    switch (task.kind) {
      case "address": return addressWork(task.ip, task.p);
      case "prefix": return prefixWork(task.p);
      case "mask": return maskWork(task.mask);
      case "hosts": return hostsWork(task.n, task.plus);
      case "subnets": return subnetsWork(task.n, task.base);
      case "split": return splitWork(task.ip, task.base, task.p);
      case "vlsm": return vlsmWork(task.ip, task.base, task.needs, task.links);
      case "range": return rangeWork(task.lo, task.hi);
      case "wildcard": return wildcardWork(task.w, task.base);
      case "binary": return binaryWork(task.bits);
      case "decimal": return decimalWork(task.n);
      case "class": return classWork(task.c);
      case "ospfcost": return ospfCostWork(task.speeds);
      case "stpcost": return stpCostWork();
      case "stptie": return stpTieWork();
      case "stpprio": return stpPriorityWork(task.nums);
      case "maccmp": return macCompareWork(task.a, task.b);
      case "lpm": return lpmWork(task.dest, task.routes);
      case "ipv6size": return ipv6SizeWork(task.p);
      case "ipv6group": return { title: "IPv6 groups", steps: [formulas(["v6"]), `<span class="mk">Divide</span>128 bits ÷ 8 groups = <b>16</b> bits per group = 4 hex digits (each hex digit is 4 bits: 4 × 4 = 16).`], result: { bits: 16 } };
      case "eui64": return eui64Work(task.mac);
    }
  }
  // the box under an answer: empty when the question has no subnetting math in it
  function html(text, { open = true, sub = true, day } = {}) {
    const ws = tasks(text, { sub, day }).map(work); if (!ws.length) return "";
    return `<details class="math"${open ? " open" : ""}><summary>Show the math</summary>${ws.map(w => `<div class="mtask"><div class="mtitle">${w.title}</div><ol class="msteps">${w.steps.map(s => `<li>${s}</li>`).join("")}</ol></div>`).join("")}</details>`;
  }
  return { tasks, work, html, prefixFacts, wildcardWork, binaryWork, decimalWork, classWork, ospfCostWork, stpCostWork, stpPriorityWork, macCompareWork, lpmWork, ipv6SizeWork, eui64Work, addressWork, prefixWork, maskWork, hostsWork, subnetsWork, splitWork, rangeWork, vlsmWork, stpTieWork };
})();
if (typeof module !== "undefined") module.exports = { SW };
