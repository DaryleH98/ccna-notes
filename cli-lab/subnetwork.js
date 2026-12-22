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
    return `<table class="octmap" aria-label="Network and host bits by octet"><tr>${vals.map((v, i) => `<td class="${cell(i)[0]}"><b>${v}</b><span>8 bits</span><span>${cell(i)[1]}</span></td>`).join("")}</tr></table>` +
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
    size: "range size = 2<sup>h</sup>", wild: "wildcard = 255.255.255.255 − mask"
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

  /* reading the question: which kinds of work it needs, most specific first */
  const num = s => +String(s).replace(/,/g, "");
  function tasks(text) {
    const t = String(text).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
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
    // hosts needed: "300 hosts", "30 hosts plus a router interface", VLSM lists "LAN A needs 100 hosts, LAN B 50"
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
      case "range": return rangeWork(task.lo, task.hi);
    }
  }
  // the box under an answer: empty when the question has no subnetting math in it
  function html(text, { open = true } = {}) {
    const ws = tasks(text).map(work); if (!ws.length) return "";
    return `<details class="math"${open ? " open" : ""}><summary>Show the math</summary>${ws.map(w => `<div class="mtask"><div class="mtitle">${w.title}</div><ol class="msteps">${w.steps.map(s => `<li>${s}</li>`).join("")}</ol></div>`).join("")}</details>`;
  }
  return { tasks, work, html, prefixFacts, addressWork, prefixWork, maskWork, hostsWork, subnetsWork, splitWork, rangeWork };
})();
if (typeof module !== "undefined") module.exports = { SW };
