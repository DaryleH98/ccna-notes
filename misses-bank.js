/* The misses drill's question generators: one per topic the learner keeps missing, each making a fresh question every
   time (new addresses, MACs, priorities) with its own wrong options. Most wrong options come from the learner's own
   logged mistakes (the why says which); at most one is another plausible trap, labelled so. Original questions,
   written for this app. Text follows the app's rules: short, acronyms spelled out, no hyphens outside commands
   (commands and output go in backticks or in the exhibit).
   Every question shows its reasoning: hint is the method, more is the first step with this question's own numbers, and
   work is the full solution shown after the answer, one step each (tests check that neither hint holds the answer).
   gen(rng) returns { key, diagram, exhibit, q, hint, more, work, opts: [{ t, ok, why }], two } ("two": choose two, both needed). */
const MISS_TOPICS = (() => {
  const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const shuffle = (r, a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const distinct = (r, n, f) => { const s = new Set(); let g = 0; while (s.size < n && g++ < 500) s.add(f()); return [...s]; };
  const ip2n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0) >>> 0, n2ip = n => [24, 16, 8, 0].map(b => (n >>> b) & 255).join(".");
  const p2m = p => n2ip(p ? (0xffffffff << (32 - p)) >>> 0 : 0);
  const pad = (s, n) => String(s).padEnd(n);
  const MINE = "Your logged mistake: ", OTHER = "Not one of your logged mistakes: ";
  const brief = rows => ["Interface              IP-Address      OK? Method Status                Protocol",
    ...rows.map(([n, ip, up]) => `${pad(n, 23)}${pad(ip, 16)}YES manual ${pad(up ? "up" : "administratively down", 22)}${up ? "up" : "down"}`)].join("\n");
  const hx = (n, w) => n.toString(16).toUpperCase().padStart(w, "0");
  // an IPv6 address from 8 groups, written as IOS writes it: no leading zeros, the longest run of zero groups as ::
  function v6(g) {
    let best = [-1, 0], cur = [-1, 0];
    g.forEach((x, i) => { if (x === 0) { if (cur[0] < 0) cur = [i, 0]; cur[1]++; if (cur[1] > best[1]) best = cur.slice(); } else cur = [-1, 0]; });
    const h = g.map(x => x.toString(16).toUpperCase());
    if (best[1] < 2) return h.join(":");
    return (h.slice(0, best[0]).join(":") + "::" + h.slice(best[0] + best[1]).join(":")).replace(/^::$/, "::");
  }
  // the worked answers (work: steps, and { pre } for a small table of at most 34 characters, so it fits a phone)
  // the rows of an octet in binary, split where the wildcard's 1 bits start: the left part must match
  const bits = (blk, rows) => rows.map(([x, t]) => { const b = x.toString(2).padStart(8, "0"), k = 8 - Math.log2(blk); return `${pad(x, 4)}${b.slice(0, k)} ${b.slice(k)}  ${t}`; }).join("\n");
  const nib = x => x.toString(2).padStart(8, "0").replace(/^(....)/, "$1 ");
  // the first octet where two addresses differ, in words
  const octets = (a, b) => { const A = a.split("."), B = b.split("."), k = A.findIndex((x, i) => x !== B[i]); return `Octet ${k + 1} is the first that differs: ${A[k]} against ${B[k]}.`; };
  const JOB = ["nothing heard", "heard one way", "heard both ways", "agree who leads", "swap summaries", "ask for what is missing", "databases match"];
  const T = [];
  const topic = (id, pri, dom, name, gen) => T.push({ id, pri, dom, name, gen });

  /* ---------------- Priority 1 ---------------- */
  topic("rid", 1, 3, "OSPF router ID", r => {
    const a = ri(r, 11, 99), phys = distinct(r, 3, () => `${pick(r, [172, 10, 192])}.${ri(r, 16, 250)}.${ri(r, 1, 250)}.${ri(r, 1, 254)}`.replace(/^192\.\d+/, "192.168"));
    const loops = distinct(r, 2, () => `10.${ri(r, 1, 9)}.${ri(r, 0, 9)}.${ri(r, 1, 99)}`);
    const down = `${ri(r, 200, 223)}.${ri(r, 1, 250)}.${ri(r, 1, 250)}.254`;   // the highest address, on a shut interface
    const manual = r() < 0.3 ? `${a}.${a}.${a}.${a}` : null;
    const hiPhys = phys.slice().sort((x, y) => ip2n(y) - ip2n(x))[0], hiLoop = loops.slice().sort((x, y) => ip2n(y) - ip2n(x))[0], lo0 = loops[0];
    const rows = [["GigabitEthernet0/0", phys[0], true], ["GigabitEthernet0/1", phys[1], true], ["GigabitEthernet0/2", phys[2], true], ["GigabitEthernet0/3", down, false], ["Loopback0", loops[0], true], ["Loopback1", loops[1], true]];
    const right = manual || hiLoop;
    const opts = [{ t: right, ok: true, why: manual ? "A manual `router-id` always wins, before any interface." : "No manual router ID, so the highest loopback address wins, before any physical interface." },
      { t: hiPhys, ok: false, why: MINE + "picks the highest physical IP over a loopback. Loopbacks are checked first." },
      ...(manual ? [{ t: hiLoop, ok: false, why: MINE + "skips the first rule: a manual `router-id` beats every interface." }] : [{ t: lo0 === hiLoop ? loops[1] : lo0, ok: false, why: OTHER + "takes the lower loopback address. The highest one wins." }]),
      { t: down, ok: false, why: OTHER + "a shut interface never counts, however high its address." }];
    return { key: [manual, ...phys, ...loops].join(), diagram: null,
      exhibit: `R5#show ip interface brief\n${brief(rows)}\nR5#show running-config | section router ospf\nrouter ospf ${ri(r, 1, 99)}\n${manual ? ` router-id ${manual}\n` : ""} network 0.0.0.0 255.255.255.255 area 0`,
      q: "R5 starts OSPF (Open Shortest Path First). Which router ID does it use?", hint: "The order is: a manual router ID, then the highest loopback, then the highest active physical interface.",
      more: `First look for a \`router-id\` line under \`router ospf\`. If there is none, skip every physical interface and compare the loopbacks octet by octet, from the left.`,
      work: [
        manual ? `Is there a manual router ID? Yes: the config says \`router-id ${manual}\`. Stop here, nothing else is compared.` : 'Is there a manual router ID? No `router-id` line in the config, so go to the loopbacks.',
        manual ? `Without that line it would be the highest loopback, ${hiLoop}.` : `Compare the loopbacks from the left: ${loops[0]} and ${loops[1]}. ${octets(loops[0], loops[1])} So ${hiLoop} is higher.`,
        manual ? 'The physical interfaces would come last, and only if no loopback were up.' : `Stop. ${hiPhys} on a physical interface is not compared, even if it is higher: a loopback always beats it.`,
        'Order to remember: manual, then highest loopback, then highest physical. Interfaces that are down never count.'],
      opts };
  });

  topic("wildcard", 1, 3, "OSPF wildcard masks", r => {
    const o1 = pick(r, [10, 172]), o2 = o1 === 172 ? ri(r, 16, 31) : ri(r, 0, 250), blk = pick(r, [2, 4, 8, 16]), base = blk * ri(r, 1, Math.floor(200 / blk));
    const inside = [base + ri(r, 0, blk - 1), base + ri(r, 0, blk - 1)], outside = [base + blk + ri(r, 0, 3), Math.max(0, base - ri(r, 1, 3))];
    const ifs = shuffle(r, [...inside.map(x => [x, true]), ...outside.map(x => [x, false])]).map(([x, inn], k) => ({ n: "G0/" + k, ip: `${o1}.${o2}.${x}.${ri(r, 1, 254)}`, inn }));
    if (new Set(ifs.map(i => i.ip.split(".")[2])).size < 4 || !ifs.some(i => i.inn) || !ifs.some(i => !i.inn)) return null;
    const set = f => ifs.filter(f).map(i => i.n).join(" and ") || "None of them";
    const wc = `0.0.${blk - 1}.255`;
    const opts = [{ t: set(i => i.inn), ok: true, why: `${wc} lets the last ${Math.log2(blk) + 8} bits vary: third octet ${base} to ${base + blk - 1}, any fourth octet.` },
      { t: "None of them", ok: false, why: MINE + "reads 255 as must match. 255 means ignore: any fourth octet is fine." },
      { t: set(() => true), ok: false, why: OTHER + `lets the third octet be anything, 0 to 255. That would need 255 in the wildcard. Here it is ${blk - 1}, so only ${base} to ${base + blk - 1} match.` },
      { t: set(i => +i.ip.split(".")[2] === base), ok: false, why: OTHER + `reads the ${blk - 1} as must match, so only ${base} fits. Only a 0 means must match. ${blk - 1} allows ${blk} values, ${base} to ${base + blk - 1}.` }];
    if (new Set(opts.map(o => o.t)).size < 4) return null;
    return { key: [o1, o2, blk, base, ...ifs.map(i => i.ip)].join(), diagram: null,
      exhibit: `R1#show ip interface brief\n${brief(ifs.map(i => ["GigabitEthernet" + i.n.slice(1), i.ip, true]))}\nR1#show running-config | section router ospf\nrouter ospf 1\n network ${o1}.${o2}.${base}.0 ${wc} area 0`,
      q: "OSPF runs on each interface whose address matches the `network` line. Which of R1's interfaces match?", hint: `In a wildcard, a 0 bit must match and a 1 bit can be anything. So 0 means this octet must match, 255 means any value. Only the third octet needs working out.`,
      more: `Block size is the wildcard octet plus 1: ${blk - 1} + 1 = ${blk}. Start at ${base} and count ${blk} values, ${base} included. Then check each interface's third octet.`,
      work: [
        `Split the wildcard ${wc}. 0.0 means the first two octets must be ${o1}.${o2}: all four interfaces pass. 255 means the last octet can be anything. That leaves the third octet.`,
        `Write the third octet in binary. ${blk - 1} has ${Math.log2(blk)} bit${blk > 2 ? 's' : ''} set to 1, so the last ${blk > 2 ? Math.log2(blk) + ' bits' : 'bit'} can be anything. The bits on the left must be the same as in ${base}:`,
        { pre: bits(blk, [[blk - 1, 'wildcard'], [base, 'network'], ...ifs.map(i => [+i.ip.split('.')[2], i.n + (i.inn ? ' match' : ' no match')])]) },
        `The same thing without binary: the block is ${blk - 1} + 1 = ${blk} values, so the range is ${base} to ${base} + ${blk} − 1 = ${base + blk - 1}.`,
        ifs.map(i => { const x = +i.ip.split('.')[2]; return `${i.n}: ${x} is ${i.inn ? 'inside' : x < base ? 'below ' + base + ', so outside' : 'above ' + (base + blk - 1) + ', so outside'}.`; }).join(' '),
        `OSPF runs on ${set(i => i.inn)}.`],
      opts };
  });

  topic("states", 1, 3, "OSPF neighbor states", r => {
    const ORDER = ["Down", "Init", "2 Way", "ExStart", "Exchange", "Loading", "Full"], rid = `${ri(r, 1, 9)}.${ri(r, 1, 9)}.${ri(r, 1, 9)}.${ri(r, 1, 9)}`, ip = `10.${ri(r, 0, 99)}.${ri(r, 0, 99)}.${ri(r, 2, 6)}`;
    if (r() < 0.5) {
      const k = ri(r, 1, 4), now = ORDER[k], next = ORDER[k + 1], st = now.toUpperCase().replace(" ", "");
      const exh = `R1#show ip ospf neighbor\n\nNeighbor ID     Pri   State           Dead Time   Address         Interface\n${pad(rid, 16)}  1   ${pad(st + (k >= 2 ? "/DR" : "/DROTHER"), 16)}00:00:3${ri(r, 1, 9)}    ${pad(ip, 16)}GigabitEthernet0/0`;
      const wrong = [...new Set(["Full", "ExStart", "2 Way", "Loading", "Exchange"].filter(s => s !== next && s !== now))].slice(0, 3);
      const why = s => s === "Full" ? MINE + "puts Full too early. Full comes last, after Loading." : s === "ExStart" || s === "2 Way" ? MINE + "puts ExStart before 2 Way. The order is Down, Init, 2 Way, ExStart." : OTHER + "skips a state. The order is Down, Init, 2 Way, ExStart, Exchange, Loading, Full.";
      return { key: "next" + [rid, ip, k].join(), diagram: null, exhibit: exh, q: `The neighbor is in ${now}. Which state comes next if the adjacency keeps forming?`, hint: "Hellos first (Init, 2 Way), then the database description exchange (ExStart, Exchange), then the requests (Loading).",
      more: `Three pairs, then the end: Init and 2 Way are hellos, ExStart and Exchange swap summaries of the database, Loading fetches what is missing. Which job comes after ${now}?`,
      work: [
        { pre: ORDER.map((x, n) => `${n + 1} ${pad(x, 9)}${JOB[n]}${x === now ? '  < now' : ''}`).join('\n') },
        `${now} is step ${k + 1}, so step ${k + 2} is next: ${next}.`,
        'To remember the order: say hello (Init, 2 Way), agree who leads (ExStart), swap summaries (Exchange), ask for what is missing (Loading), done (Full).'],
      opts: [{ t: next, ok: true, why: `After ${now} comes ${next}.` }, ...wrong.map(s => ({ t: s, ok: false, why: why(s) }))] };
    }
    const right = ORDER.join(", "), swap = (a, i, j) => { const b = a.slice(); [b[i], b[j]] = [b[j], b[i]]; return b.join(", "); };
    return { key: "order" + rid, diagram: null, exhibit: null, q: "In which order does an OSPF neighbor move through its states?", hint: "It starts with hellos and ends when the databases match.",
      more: `Ask what each step needs first. The routers must see each other (2 Way) before they can compare databases, and must compare (Exchange) before they know what to request (Loading).`,
      work: [
        { pre: ORDER.map((x, n) => `${n + 1} ${pad(x, 9)}${JOB[n]}`).join('\n') },
        '2 Way comes before ExStart: both routers must hear each other before they agree who leads the exchange.',
        'Exchange comes before Loading: the summaries show what is missing, then Loading requests it.',
        'Full is always last: the databases match.'],
      opts: [{ t: right, ok: true, why: "Down, Init, 2 Way, ExStart, Exchange, Loading, Full." }, { t: swap(ORDER, 2, 3), ok: false, why: MINE + "puts ExStart before 2 Way. Two way hellos come before any database exchange." },
        { t: ["Down", "Init", "Full", "2 Way", "ExStart", "Exchange", "Loading"].join(", "), ok: false, why: MINE + "puts Full early. Full is the last state." }, { t: swap(ORDER, 4, 5), ok: false, why: OTHER + "swaps Exchange and Loading. Loading requests what the exchange showed was missing." }] };
  });

  topic("emptytable", 1, 3, "Empty OSPF neighbor table", r => {
    const o2 = ri(r, 1, 99), blk = pick(r, [2, 4]), base = blk * ri(r, 2, 40), link = base + blk + ri(r, 0, 1);
    const wc = `0.0.${blk - 1}.255`, h = ri(r, 0, 15) * 4;
    return { key: [o2, blk, base, link, h].join(),
      diagram: ` R1  G0/0 10.${o2}.${link}.${h + 1}/30
  │
  │
 R2  G0/0 10.${o2}.${link}.${h + 2}/30`,
      exhibit: `R1#show ip ospf neighbor\nR1#show running-config | section router ospf\nrouter ospf 1\n network 10.${o2}.${base}.0 ${wc} area 0\nR1#show ip interface brief | include 0/0\n${brief([["GigabitEthernet0/0", `10.${o2}.${link}.${h + 1}`, true]]).split("\n")[1]}`,
      q: "Why is R1's OSPF neighbor table empty?", hint: "Work out the range the network command covers, then check G0/0's address against it.",
      more: `Block size is the wildcard octet plus 1: ${blk - 1} + 1 = ${blk}. Count ${blk} values from ${base}. Is G0/0's third octet, ${link}, one of them?`,
      work: [
        `An empty table means R1 never saw a valid hello. First check: does OSPF run on G0/0 at all? It does only if the address matches the \`network\` line.`,
        `The wildcard is ${wc}, so the third octet decides. Block size ${blk - 1} + 1 = ${blk}, so it covers ${base} to ${base + blk - 1}.`,
        { pre: bits(blk, [[blk - 1, 'wildcard'], [base, 'network'], [link, 'G0/0 no match']]) },
        `G0/0 is 10.${o2}.${link}.${h + 1}. ${link} is above ${base + blk - 1}, so OSPF is off on G0/0: no hellos sent, no neighbor.`,
        `Fix: \`network 10.${o2}.${link}.${h} 0.0.0.3 area 0\`. The link is a /30, and its wildcard is 255 − 252 = 3.`],
      opts: [{ t: `The network command does not cover 10.${o2}.${link}.${h + 1}, so G0/0 never runs OSPF.`, ok: true, why: `${wc} covers 10.${o2}.${base}.0 to 10.${o2}.${base + blk - 1}.255. ${link} is outside it.` },
        { t: "R1 has no `router-id` command, so OSPF cannot start.", ok: false, why: MINE + "blames a missing router ID. OSPF picks one by itself." },
        { t: `The wildcard ${wc} makes the last octet match only 255.`, ok: false, why: MINE + "reads 255 as must match. It means ignore." },
        { t: "R2 is the DR (Designated Router), so R1 stays in 2 Way and is not listed.", ok: false, why: OTHER + "a neighbor in 2 Way is still listed in the table." }] };
  });

  topic("ad", 1, 3, "Administrative distance", r => {
    const SRC = [["connected", 0, "C"], ["static", 1, "S"], ["EIGRP (Enhanced Interior Gateway Routing Protocol)", 90, "D"], ["OSPF", 110, "O"], ["RIP (Routing Information Protocol)", 120, "R"]];
    // pairs where the learner's swaps change the answer: connected 0 and static 1; EIGRP 90 and RIP 120 (with OSPF 110 between)
    const pairs = [[0, 1], [2, 4], [2, 3], [3, 4]], [i, j] = pick(r, pairs), a = SRC[i], b = SRC[j];
    const net = `172.${ri(r, 16, 31)}.${ri(r, 0, 255)}.0/24`, swapPair = (i === 0 && j === 1) || (i === 2 && j === 4);
    if (r() < 0.5) {
      const ask = pick(r, SRC.slice(1)), alt = { 1: 0, 90: 120, 120: 90, 110: 90 }[ask[1]];
      return { key: "val" + ask[1] + net, diagram: null, exhibit: null, q: `What is the default administrative distance of ${ask[0]}?`, hint: `Administrative distance is how far the router distrusts a source. Order them from most to least trusted: connected, static, EIGRP, OSPF, RIP.`,
      more: `The five values in order are 0, 1, 90, 110 and 120. Match them to the five sources.`,
      work: [
        { pre: SRC.map(x => `${pad(x[1], 5)}${pad(x[0].split(' (')[0], 11)}${x[1] === ask[1] ? '< this one' : ''}`).join('\n') },
        'Why this order: the router is on a connected network itself, a static route is your own word, and the protocols follow.',
        'To keep EIGRP and RIP apart: RIP is the oldest and only counts hops, so it is trusted least of the five, at 120.'],
      opts: [{ t: String(ask[1]), ok: true, why: `${ask[0].split(" (")[0]} is ${ask[1]}.` }, { t: String(alt), ok: false, why: ask[1] === 110 ? OTHER + "90 is EIGRP. OSPF is 110." : MINE + "swaps connected 0 with static 1, or EIGRP 90 with RIP 120." },
          ...distinct(r, 2, () => String(pick(r, [20, 100, 115, 170, 200, 5].filter(x => x !== ask[1] && x !== alt)))).map(x => ({ t: x, ok: false, why: OTHER + "not a default distance for this source." }))] };
    }
    return { key: [i, j, net].join(), diagram: null, exhibit: null, q: `R1 learns ${net} from both ${a[0]} and ${b[0]}. Which route does it install?`, hint: "Lower administrative distance wins.",
      more: `Write the distance next to each source first. The five values are 0, 1, 90, 110 and 120, and the source that only counts hops is trusted least.`,
      work: [
        { pre: SRC.map(x => `${pad(x[1], 5)}${pad(x[0].split(' (')[0], 11)}${x === a ? '< wins' : x === b ? '< loses' : ''}`).join('\n') },
        `Same network and same mask from two sources, so the distance decides: ${a[1]} is lower than ${b[1]}.`,
        `The ${a[0].split(' (')[0]} route goes in the table. The ${b[0].split(' (')[0]} route waits, and is used only if the first one goes away.`,
        'Metric never enters into it: it compares routes from one source, not from two.'],
      opts: [{ t: `The ${a[0].split(" (")[0]} route, distance ${a[1]}`, ok: true, why: `${a[1]} is lower than ${b[1]}.` },
        { t: `The ${b[0].split(" (")[0]} route, distance ${b[1]}`, ok: false, why: MINE + (swapPair ? "swaps connected 0 with static 1, or EIGRP 90 with RIP 120." : "swaps EIGRP 90 with RIP 120, which puts OSPF 110 on the wrong side.") },
        { t: "Both, sharing the traffic", ok: false, why: OTHER + "routes from different sources never share; only the lowest distance is installed." },
        { t: "The one with the lower metric", ok: false, why: OTHER + "metrics only compare routes from the same source." }] };
  });

  topic("hsrp", 1, 3, "HSRP failover", r => {
    const g = ri(r, 1, 200), net = `172.${ri(r, 16, 31)}.${ri(r, 0, 255)}`, vip = `${net}.1`, r2 = `${net}.3`, pri = ri(r, 101, 150), v2 = r() < 0.5;
    const vmac = v2 ? `0000.0c9f.f${g.toString(16).padStart(3, "0")}` : `0000.0c07.ac${g.toString(16).padStart(2, "0")}`;
    return { key: [g, net, pri, v2].join(),
      diagram: `        Hosts (gateway ${vip})\n                 │\n      ┌──────────┴──────────┐\n R1 Gi0/1 .2           R2 Gi0/1 .3`,
      exhibit: `R1#show standby brief\n                     P indicates configured to preempt.\n                     |\nInterface   Grp  Pri P State   Active          Standby         Virtual IP\nGi0/1       ${pad(g, 5)}${pad(pri, 4)}P Active  local           ${pad(r2, 16)}${vip}`,
      q: "R1's Gi0/1 fails. What happens next?", hint: "Which role exists so that the hosts never notice?",
      more: `The hosts only know ${vip}. Some router must answer for that address. The Standby column shows who is next.`,
      work: [
        `Before: R1 is Active and owns ${vip}. R2 (${r2}) is Standby and hears R1's hellos.`,
        'Gi0/1 fails, so the hellos stop. R2 waits for the hold time, 10 seconds by default, then becomes Active.',
        `R2 now answers for the same virtual IP ${vip} and the same virtual MAC ${vmac}. The hosts' gateway and ARP (Address Resolution Protocol) entry stay correct, so they change nothing.`,
        `The MAC itself: group ${g} in hex is ${g.toString(16).toUpperCase()}, at the end of the HSRP version ${v2 ? 2 : 1} prefix \`${v2 ? '0000.0c9f.f' : '0000.0c07.ac'}\`.`,
        'Preempt matters later: when R1 comes back, its higher priority and preempt let it take Active again.'],
      opts: [{ t: `R2, the Standby router, becomes Active and answers for ${vip} with the same virtual MAC.`, ok: true, why: `R2 takes over the virtual IP and the virtual MAC ${vmac} (HSRP version ${v2 ? 2 : 1}, group ${g}).` },
        { t: `The virtual IP ${vip} takes over forwarding by itself.`, ok: false, why: MINE + "says the VIP takes over. A virtual IP forwards nothing; a router must own it." },
        { t: `The hosts change their default gateway to ${r2}.`, ok: false, why: OTHER + "the hosts keep the same gateway. That is the point of HSRP (Hot Standby Router Protocol)." },
        { t: "Nothing changes until R1 returns, because R1 is set to preempt.", ok: false, why: OTHER + "preempt only decides who takes Active back later, not the failover." }] };
  });

  topic("eui64", 1, 1, "Modified EUI 64", r => {
    const mac = Array.from({ length: 6 }, (_, k) => k === 0 ? ri(r, 0, 127) & 0xfc : ri(r, 0, 255));
    const pre = [0x2001, 0xdb8, ri(r, 1, 0xffff), ri(r, 0, 0xff)];
    const id = (m, flip) => { const b = m.slice(); b[0] ^= flip; return [(b[0] << 8) | b[1], (b[2] << 8) | 0xff, 0xfe00 | b[3], (b[4] << 8) | b[5]]; };
    const macTxt = mac.map(x => hx(x, 2).toLowerCase()).reduce((s, x, k) => s + x + (k % 2 && k < 5 ? "." : ""), "");
    const right = v6([...pre, ...id(mac, 0x02)]);
    const bit6 = v6([...pre, ...id(mac, 0x04)]), noflip = v6([...pre, ...id(mac, 0)]);
    const wrongPlace = v6([...pre, 0xfffe, (mac[0] ^ 2) << 8 | mac[1], (mac[2] << 8) | mac[3], (mac[4] << 8) | mac[5]]);
    if (new Set([right, bit6, noflip, wrongPlace]).size < 4) return null;
    return { key: macTxt + pre.join(":"), diagram: null,
      exhibit: `R1#show interfaces g0/0 | include address\n  Hardware is CN Gigabit Ethernet, address is ${macTxt} (bia ${macTxt})\nR1(config-if)#ipv6 address ${v6(pre.concat([0, 0, 0, 0]))}/64 eui-64`,
      q: "Which global address does G0/0 get?", hint: "Split the MAC in half, put FFFE in the middle, flip the seventh bit of the first byte, and write it in hex.",
      more: `Halves: ${macTxt.replace(/\./g, '').slice(0, 6)} and ${macTxt.replace(/\./g, '').slice(6)}. The first byte is ${hx(mac[0], 2)}, in binary ${nib(mac[0])}. Flip the seventh digit, the one worth 2.`,
      work: [
        `Split the MAC (Media Access Control address) in half: \`${macTxt.replace(/\./g, '').slice(0, 6)}\` and \`${macTxt.replace(/\./g, '').slice(6)}\`.`,
        `Put FFFE in the middle: \`${[...mac.slice(0, 3).map(x => hx(x, 2)), 'FF', 'FE', ...mac.slice(3).map(x => hx(x, 2))].join(' ')}\`.`,
        `Flip the seventh bit of the first byte, ${hx(mac[0], 2)}. It is the bit worth 2:`,
        { pre: `        8421 8421\n${hx(mac[0], 2)}   =  ${nib(mac[0])}\n${hx(mac[0] ^ 2, 2)}   =  ${nib(mac[0] ^ 2)}\n               ^ bit 7` },
        `Write it in groups of four hex digits: \`${id(mac, 2).map(x => hx(x, 4)).join(':')}\`.`,
        `Put the /64 prefix in front and drop leading zeros: \`${right}\`.`],
      opts: [{ t: right, ok: true, why: "MAC split, FFFE in the middle, bit 7 (value 2) of the first byte flipped." },
        { t: bit6, ok: false, why: MINE + "flips bit 6 (value 4). The universal/local bit is bit 7, value 2." },
        { t: noflip, ok: false, why: OTHER + "forgets to flip bit 7 at all." },
        { t: wrongPlace, ok: false, why: MINE + "splits in the wrong place. FFFE goes in the middle of the MAC, after its first 3 bytes." }] };
  });

  topic("vlsm", 1, 1, "VLSM next subnet", r => {
    const o3 = ri(r, 0, 254), net = `192.168.${o3}`, first = pick(r, [25, 26]), sz = p => 2 ** (32 - p);
    const second = first + ri(r, 1, 2), third = Math.min(30, second + ri(r, 0, 2));
    const a = 0, b = a + sz(first), c = b + sz(second);
    if (c % sz(third) || c + sz(third) > 256) return null;
    const hosts = sz(third) - 2 - ri(r, 0, Math.max(0, sz(third) / 4 - 1));
    const overlap = b + (c - b > sz(third) ? sz(third) : 0), misaligned = c + sz(third) / 2, skipped = c + sz(third);
    const opts = [{ t: `${net}.${c}/${third}`, ok: true, why: `${net}.${b}/${second} ends at .${c - 1}, so the next /${third} block starts at .${c}.` },
      { t: `${net}.${overlap}/${third}`, ok: false, why: MINE + `overlaps LAN B, which uses .${b} to .${c - 1}.` },
      { t: `${net}.${misaligned}/${third}`, ok: false, why: OTHER + `a /${third} must start on a multiple of ${sz(third)}.` },
      { t: `${net}.${skipped}/${third}`, ok: false, why: OTHER + `valid, but it skips the free block at .${c}. Use the next one in order.` }];
    if (new Set(opts.map(o => o.t)).size < 4 || skipped + sz(third) > 256) return null;
    return { key: [o3, first, second, third, hosts].join(), diagram: null,
      exhibit: `Plan for ${net}.0/24, biggest first:\n  LAN A  ${net}.${a}/${first}\n  LAN B  ${net}.${b}/${second}\n  LAN C  needs ${hosts} hosts`,
      q: `Which subnet should LAN C get next?`, hint: `Two jobs: find the block size LAN C needs (hosts plus 2, rounded up to a power of 2), then find where LAN B ends.`,
      more: `${hosts} + 2 = ${hosts + 2} addresses, so a block of ${sz(third)}. LAN B is a /${second}: 2 to the power of (32 − ${second}) = ${sz(second)} addresses, starting at .${b}.`,
      work: [
        `Size: ${hosts} hosts + network + broadcast = ${hosts + 2} addresses. ${sz(third) / 2} is too small, ${sz(third)} fits.`,
        `Prefix: ${sz(third)} is 2 to the power of ${32 - third}, so ${32 - third} host bits. 32 − ${32 - third} = /${third}.`,
        `Where LAN B ends: a /${second} has ${sz(second)} addresses. ${b} + ${sz(second)} = ${c}, so it uses .${b} to .${c - 1}.`,
        `Next free address: .${c}. Is it a multiple of ${sz(third)}? ${c} ÷ ${sz(third)} = ${c / sz(third)}, a whole number, so the block may start there.`,
        { pre: [['LAN A', a, b - 1, first], ['LAN B', b, c - 1, second], ['LAN C', c, c + sz(third) - 1, third]].map(x => `${x[0]}  .${pad(x[1], 4)}to .${pad(x[2], 4)} /${x[3]}`).join('\n') },
        `LAN C's hosts are .${c + 1} to .${c + sz(third) - 2}.`],
      opts };
  });

  topic("trunk", 1, 2, "Trunk allowed VLANs", r => {
    const v = ri(r, 11, 99), others = distinct(r, 2, () => ri(r, 100, 400)).sort((x, y) => x - y), list = [1, ...others].join(","), port = pick(r, ["Gi0/1", "Gi0/2", "Fa0/24"]);
    return { key: [v, ...others, port].join(), diagram: ` PC1 (VLAN ${v})
  │
 SW1
  ║ ${port}: trunk
 SW2
  │
 PC2 (VLAN ${v})`,
      exhibit: `SW1#show vlan brief | include ^${v} \n${pad(v, 5)}${pad("SALES" + v, 33)}active    Fa0/${ri(r, 1, 9)}, Fa0/${ri(r, 10, 20)}\nSW1#show interfaces trunk\nPort        Mode             Encapsulation  Status        Native vlan\n${pad(port, 12)}on               802.1q         trunking      1\n\nPort        Vlans allowed on trunk\n${pad(port, 12)}${list}\n\nPort        Vlans allowed and active in management domain\n${pad(port, 12)}${list}\n\nPort        Vlans in spanning tree forwarding state and not pruned\n${pad(port, 12)}${list}`,
      q: `PC1 cannot reach PC2 in VLAN ${v}. Why?`, hint: "Read both outputs: does the VLAN exist, and which VLANs may cross the trunk?",
      more: `Look for ${v} in the first output: it is there, active. Now look for ${v} in the list after "Vlans allowed on trunk".`,
      work: [
        `Does VLAN ${v} exist on SW1? Yes: \`show vlan brief\` lists it as active.`,
        `Is the trunk up? Yes: ${port} says trunking.`,
        `May VLAN ${v} cross it? The allowed list is ${list}. ${v} is not in it, so SW1 drops the frames at ${port}.`,
        `Fix: \`switchport trunk allowed vlan add ${v}\`. Keep the word \`add\`: without it, the list becomes only ${v}. Check SW2's end too.`],
      opts: [{ t: `VLAN ${v} is missing from the trunk's allowed list.`, ok: true, why: `The trunk allows only ${list}. Add it with \`switchport trunk allowed vlan add ${v}\`.` },
        { t: `VLAN ${v} does not exist on SW1.`, ok: false, why: MINE + `show vlan brief lists VLAN ${v} as active. It exists; the trunk does not carry it.` },
        { t: "The trunk is down.", ok: false, why: OTHER + "the Status column says trunking." },
        { t: "The native VLANs do not match.", ok: false, why: OTHER + "native VLAN 1 is shown, and a mismatch would not block only one VLAN." }] };
  });

  topic("arp", 1, 1, "ARP table: the dash", r => {
    const net = `10.${ri(r, 0, 99)}.${ri(r, 0, 99)}`, own = `${net}.1`, hosts = distinct(r, 3, () => `${net}.${ri(r, 2, 250)}`);
    const mac = () => `00${hx(ri(r, 0, 255), 2)}.${hx(ri(r, 0, 65535), 4)}.${hx(ri(r, 0, 65535), 4)}`.toLowerCase();
    const rows = shuffle(r, [[own, "-"], [hosts[0], "0"], [hosts[1], String(ri(r, 1, 30))], [hosts[2], String(ri(r, 31, 200))]]).sort((a, b) => ip2n(a[0]) - ip2n(b[0]));
    return { key: [net, ...hosts].join(), diagram: null,
      exhibit: `R1#show arp\nProtocol  Address          Age (min)  Hardware Addr   Type   Interface\n${rows.map(([ip, age]) => `Internet  ${pad(ip, 17)}${pad(age, 11)}${mac()}  ARPA   GigabitEthernet0/1`).join("\n")}`,
      q: "Which address belongs to R1 itself?", hint: "Look at the Age column. Which entry does R1 never need to learn?",
      more: `A number is how many minutes ago an entry was learned. One row has no number.`,
      work: [
        'The Age column counts minutes since the entry was learned or refreshed from another device.',
        `${hosts[0]} has age 0: learned less than a minute ago. ${hosts[1]} and ${hosts[2]} are older. All three are other devices.`,
        `${own} has a dash. R1 did not learn it: it is R1's own interface, so there is nothing to age out.`],
      opts: [{ t: own, ok: true, why: "A dash in the Age column marks the router's own interface address: it is never learned, so it never ages." },
        { t: hosts[0], ok: false, why: OTHER + "age 0 means learned less than a minute ago, from another host." },
        { t: hosts[1], ok: false, why: OTHER + "a number of minutes is the age of a learned entry." },
        { t: hosts[2], ok: false, why: OTHER + "the oldest learned entry is still another host." }].map((o, k) => k === 1 ? { ...o, why: MINE + "reads the dash wrong. A dash means R1's own address; 0 means just learned." } : o) };
  });

  /* ---------------- Priority 2 ---------------- */
  topic("rootport", 2, 2, "STP root port tie breakers", r => {
    const pr = pick(r, [32768, 28672, 24576]), macs = distinct(r, 2, () => `00${hx(ri(r, 16, 255), 2)}.${hx(ri(r, 0, 65535), 4)}.${hx(ri(r, 0, 65535), 4)}`.toLowerCase()).sort();
    const byCost = r() < 0.5, [good, bad] = shuffle(r, ["Gi0/1", "Gi0/2"]);
    // the losing port's neighbor always has the lowest MAC, so jumping to the MAC picks the wrong port
    const rows = [{ p: bad, c: byCost ? 8 : 4, b: `${byCost ? pr : pr + 4096} ${macs[0]}`, n: "128." + ri(r, 1, 24) }, { p: good, c: 4, b: `${pr} ${macs[1]}`, n: "128." + ri(r, 1, 24) }].sort((x, y) => x.p < y.p ? -1 : 1);
    return { key: [pr, ...macs, byCost, good].join(), diagram: null,
      exhibit: `SW3 ports toward the root:\n${rows.map(x => `${x.p}\n  root cost      ${x.c}\n  neighbor bridge ${x.b}\n  neighbor port   ${x.n}`).join("\n")}`,
      q: "Which port becomes SW3's root port?", hint: "Lowest root cost first. Only on a tie: lowest neighbor bridge ID (priority, then MAC). Then lowest neighbor port ID.",
      more: `Compare the two root costs first. ${byCost ? 'Are they equal?' : 'They tie, so compare the priority, the first number of the neighbor bridge ID.'}`,
      work: [
        `Root cost: ${rows.map(x => `${x.p} ${x.c}`).join(', ')}. ${byCost ? `4 is lower, so ${good} wins. Stop here.` : 'A tie, so go to the next step.'}`,
        byCost ? 'The neighbor bridge ID and port ID are only tie breakers. They are not looked at.' : `Neighbor bridge ID, priority first: ${pr} against ${pr + 4096}. ${pr} is lower, so ${good} wins.`,
        `The trap: ${bad}'s neighbor has the lower MAC address, ${macs[0]}. It does not matter, because ${byCost ? 'cost' : 'priority'} already decided.`,
        'Order to remember: root cost, neighbor bridge ID (priority, then MAC), neighbor port ID. The lowest wins every time.'],
      opts: [{ t: good, ok: true, why: byCost ? "Root cost decides first: 4 beats 8." : "Root cost ties, so the lower neighbor bridge ID wins, and priority comes before MAC." },
        { t: bad, ok: false, why: MINE + "jumps to the MAC address. " + (byCost ? "Root cost comes first." : "Root cost, then the priority part of the bridge ID, come first.") },
        { t: "Both, sharing the load", ok: false, why: OTHER + "a switch has exactly one root port." }, { t: "Neither: SW3 is the root", ok: false, why: OTHER + "a switch with ports toward the root is not the root." }] };
  });

  topic("stptimers", 2, 2, "STP timers", r => {
    const T2 = [["hello time", 2], ["forward delay", 15], ["max age", 20]], [n, v] = pick(r, T2), vlan = ri(r, 1, 999);
    return { key: n + vlan, diagram: null, exhibit: null,   /* show spanning-tree prints all three timers, so an exhibit would give the answer */
      q: `In classic STP (Spanning Tree Protocol), what is the default ${n}?`, hint: `Think of what each one does. Hello: how often the root speaks. Forward delay: how long a port spends in listening, and again in learning. Max age: how long old information is kept.`,
      more: `A port spends 30 seconds in listening plus learning, and max age is 10 hellos. The hello is the shortest of the three.`,
      work: [
        { pre: 'hello time     2 s\nforward delay 15 s\nmax age       20 s' },
        'Hello 2: the root sends a BPDU (Bridge Protocol Data Unit) every 2 seconds.',
        'Max age 20: 10 hellos missed, 10 × 2 = 20, and the old root information is thrown away.',
        'Forward delay 15 is used twice: 15 listening + 15 learning = 30 seconds.',
        'Worst case to recover: 20 + 15 + 15 = 50 seconds.'],
      opts: [{ t: v + " seconds", ok: true, why: `The ${n} is ${v} seconds by default.` }, ...T2.filter(x => x[0] !== n).map(x => ({ t: x[1] + " seconds", ok: false, why: OTHER + `that is the ${x[0]}.` })),
        { t: (n === "max age" ? 30 : 50) + " seconds", ok: false, why: OTHER + (n === "max age" ? "30 is two forward delays, listening plus learning." : "50 is max age plus two forward delays, the worst case convergence.") }] };
  });

  topic("stpcost", 2, 2, "STP port costs", r => {
    const C = [["10 Mbps", 100], ["100 Mbps", 19], ["1 Gbps", 4], ["10 Gbps", 2]], path = Array.from({ length: ri(r, 2, 3) }, () => C[ri(r, 0, 3)]);
    const sum = path.reduce((s, x) => s + x[1], 0), swapped = path.reduce((s, x) => s + (x[1] === 19 ? 4 : x[1] === 4 ? 19 : x[1]), 0);
    const opts = [{ t: String(sum), ok: true, why: path.map(x => `${x[0]} costs ${x[1]}`).join(", ") + `: ${sum}.` },
      { t: String(swapped), ok: false, why: OTHER + "swaps the 100 Mbps cost (19) with the 1 Gbps cost (4)." },
      { t: String(path.length), ok: false, why: OTHER + "counts links, not costs." }, { t: String(Math.round(10 * path.reduce((s, x) => s + 1000 / parseFloat(x[0]) / (/G/.test(x[0]) ? 1000 : 1), 0)) / 10), ok: false, why: OTHER + "uses the old formula, 1000 divided by Mbps." }];
    if (new Set(opts.map(o => o.t)).size < 4 || swapped === sum) return null;
    return { key: path.map(x => x[0]).join(), diagram: " SW" + (path.length + 1) + path.map((x, k) => `
  │ ${x[0]}
 ${k === path.length - 1 ? "Root" : "SW" + (path.length - k)}`).join(""), exhibit: null, q: `What is SW${path.length + 1}'s root path cost along this path?`, hint: `Each link has a cost, and the faster the link, the lower the cost. Look up each link on the path, then add them.`,
      more: `The costs: 10 Mbps 100, 100 Mbps 19, 1 Gbps 4, 10 Gbps 2. This path has ${path.length} links, so add ${path.length} numbers.`,
      work: [
        { pre: path.map(x => `${pad(x[0], 10)}${String(x[1]).padStart(4)}`).join('\n') + `\n${pad('total', 10)}${String(sum).padStart(4)}` },
        `${path.map(x => x[1]).join(' + ')} = ${sum}.`,
        'The cost is added on the port that receives the BPDU (Bridge Protocol Data Unit), once for each link. The root itself advertises 0.'],
      opts };
  });

  topic("bridgeprio", 2, 2, "Bridge priority and the VLAN ID", r => {
    const v = ri(r, 2, 999), base = 4096 * ri(r, 1, 7);
    return { key: [v, base].join(), diagram: null, exhibit: `SW2#show spanning-tree vlan ${v}\n\nVLAN${String(v).padStart(4, "0")}\n  Spanning tree enabled protocol ieee\n  Root ID    Priority    ${base + v}\n             This bridge is the root`,   /* the Bridge ID line prints "(priority N sys-id-ext V)", the answer */
      q: `SW2 is the root for VLAN ${v}. Which command set its priority?`, hint: "The shown priority is the configured value plus the VLAN ID. The configured value is a multiple of 4096.",
      more: `Take the VLAN ID away from the priority shown: ${base + v} − ${v}.`,
      work: [
        `The priority field has two parts: the value you configure, and the VLAN ID (the extended system ID). The switch adds them.`,
        `Undo the addition: ${base + v} − ${v} = ${base}.`,
        `Check: ${base} ÷ 4096 = ${base / 4096}, a whole number, so IOS accepts it. The default is 32768, which is 8 × 4096.`],
      opts: [{ t: `\`spanning-tree vlan ${v} priority ${base}\``, ok: true, why: `${base} plus VLAN ${v} gives ${base + v}.` },
        { t: `\`spanning-tree vlan ${v} priority ${base + v}\``, ok: false, why: OTHER + "IOS only accepts multiples of 4096; the VLAN ID is added by the switch." },
        { t: `\`spanning-tree vlan ${v} priority ${base + 4096}\``, ok: false, why: OTHER + "one step of 4096 too high." },
        { t: `\`spanning-tree vlan ${v} priority ${v}\``, ok: false, why: OTHER + "that is only the VLAN ID part." }] };
  });

  topic("rootports", 2, 2, "The root bridge has no root port", r => {
    const v = ri(r, 1, 999), n = ri(r, 2, 5);
    return { key: [v, n].join(), diagram: null, exhibit: `SW1#show spanning-tree vlan ${v}\n  Root ID    Priority    ${24576 + v}\n             This bridge is the root\n...\nInterface           Role Sts Cost      Prio.Nbr Type\n${Array.from({ length: n }, (_, k) => `Gi0/${k + 1}               Desg FWD 4         128.${k + 1}    P2p`).join("\n")}`,
      q: "How many root ports does SW1 have?", hint: "A root port is the best path toward the root bridge.",
      more: `Read the line under Root ID, then ask: does this switch need a path to the root?`,
      work: [
        'The output says "This bridge is the root".',
        'A root port is the one port with the cheapest path to the root. SW1 is the root, so its cost is 0 and it needs no path.',
        `The Role column agrees: all ${n} ports say Desg (designated), none says Root.`,
        'Every other switch has exactly one root port in each VLAN.'],
      opts: [{ t: "0", ok: true, why: "SW1 is the root: it has no path toward itself, so every port is designated." }, { t: "1", ok: false, why: OTHER + "every other switch has one root port; the root has none." },
        { t: String(n), ok: false, why: OTHER + "these are designated ports." }, { t: "One for each VLAN", ok: false, why: OTHER + "this is one VLAN, and the root has none in it." }] };
  });

  topic("bpduguard", 2, 2, "BPDU Guard and PortFast", r => {
    const p = `Fa0/${ri(r, 1, 24)}`, v = ri(r, 2, 400);
    return { key: [p, v].join(), diagram: ` SW1 ${p}
  │
 a switch someone plugged in`, exhibit: `SW1#show running-config interface ${p}\ninterface ${p.replace("Fa", "FastEthernet")}\n switchport access vlan ${v}\n switchport mode access\n spanning-tree portfast\n spanning-tree bpduguard enable`,
      q: `${p} receives a BPDU (Bridge Protocol Data Unit). What happens?`, hint: "BPDU Guard protects PortFast ports, which are meant for end hosts only.",
      more: `Only a switch sends BPDUs. This port promised to have no switch on it. What does the word guard do to a port that breaks the promise?`,
      work: [
        `The config has \`spanning-tree portfast\` and \`spanning-tree bpduguard enable\`: ${p} is meant for a PC or a printer.`,
        'PCs do not send BPDUs. Switches do. So a BPDU here means someone plugged in a switch.',
        `BPDU Guard reacts to the first BPDU: ${p} goes to err disabled and carries no traffic.`,
        'To recover: unplug the switch, then `shutdown` and `no shutdown` on the port.',
        'Keep them apart: BPDU Guard shuts the port on any BPDU. Root guard only blocks it while a better (superior) BPDU keeps coming.'],
      opts: [{ t: `${p} is error disabled.`, ok: true, why: "BPDU Guard error disables the port as soon as a BPDU arrives." }, { t: `${p} goes to blocking until the BPDUs stop.`, ok: false, why: OTHER + "that is root guard, not BPDU Guard." },
        { t: "The BPDU is ignored, because PortFast is on.", ok: false, why: OTHER + "PortFast skips listening and learning; BPDU Guard reacts to the BPDU." }, { t: `${p} becomes a root port.`, ok: false, why: OTHER + "BPDU Guard shuts the port before any role is chosen." }] };
  });

  topic("rstplink", 2, 2, "RSTP link types", r => {
    const a = ri(r, 1, 12), b = ri(r, 13, 24);
    return { key: [a, b].join(), diagram: null, exhibit: `SW1#show spanning-tree\nInterface           Role Sts Cost      Prio.Nbr Type\nFa0/${pad(a, 16)}Desg FWD 19        128.${a}    P2p Edge\nFa0/${pad(b, 16)}Desg FWD 19        128.${b}    P2p\nGi0/1               Root FWD 4         128.25   P2p`,
      q: `What does the Type of Fa0/${a} tell you?`, hint: `The Type column can hold two words. One describes the link, the other describes the port.`,
      more: `Compare the two lines: Fa0/${a} says P2p Edge, Fa0/${b} says only P2p. What does the extra word add?`,
      work: [
        'P2p is the link type: point to point, full duplex. Shr would be shared, half duplex.',
        `Edge is the extra word on Fa0/${a}: PortFast is on, so the port goes straight to forwarding.`,
        `Fa0/${b} is P2p without Edge: a normal spanning tree port, such as a link to another switch.`],
      opts: [{ t: "It is an edge port: PortFast, for an end host.", ok: true, why: "P2p Edge marks a PortFast port." }, { t: "It is only a point to point link to another switch.", ok: false, why: MINE + "picks point to point. Edge is what matters here: a PortFast port." },
        { t: "It is a shared link to a hub.", ok: false, why: OTHER + "shared links show Shr." }, { t: "It is a root port.", ok: false, why: OTHER + "the Role column says Desg." }] };
  });

  topic("echannel", 2, 2, "EtherChannel group numbers", r => {
    const a = ri(r, 1, 6), b = ri(r, 7, 48);
    return { key: [a, b].join(), diagram: ` SW1 Gi0/1, Gi0/2
  ║ two links
 SW2 Gi0/1, Gi0/2`, exhibit: `SW1(config-if-range)#channel-group ${a} mode active\nSW2(config-if-range)#channel-group ${b} mode active`,
      q: "Does the EtherChannel form?", hint: "Is the channel group number sent to the other switch?",
      more: `SW1 uses ${a}, SW2 uses ${b}. What the switches do compare is the mode. Can active and active form a channel?`,
      work: [
        `The number only names the port channel on its own switch: Po${a} on SW1, Po${b} on SW2. It does not have to match.`,
        'Check the modes instead. LACP (Link Aggregation Control Protocol) needs at least one active side:',
        { pre: 'active  + active   forms\nactive  + passive  forms\npassive + passive  no' },
        'Active and active forms. Inside each switch, the member ports must also match: speed, duplex, and access or trunk settings.'],
      opts: [{ t: "Yes: the group number is local to each switch.", ok: true, why: `Po${a} on SW1 and Po${b} on SW2 bundle with each other. LACP (Link Aggregation Control Protocol) does not compare group numbers.` },
        { t: "No: the group numbers must match.", ok: false, why: OTHER + "only the modes and the port settings must be compatible." }, { t: "No: active and active cannot form.", ok: false, why: OTHER + "active and active form; passive and passive do not." },
        { t: "Only on SW1.", ok: false, why: OTHER + "a channel is either up on both ends or on neither." }] };
  });

  topic("addrtype", 2, 1, "Network, broadcast or host address", r => {
    const c = pick(r, [["/8", 8], ["/16", 16]]), o1 = c[1] === 8 ? 10 : `172.${ri(r, 16, 31)}`, kind = ri(r, 0, 2);
    const ip = c[1] === 8 ? [`10.0.0.0`, `10.255.255.255`, `10.${pick(r, [0, 255])}.${pick(r, [0, 255])}.${pick(r, [0, 255])}`][kind] : [`${o1}.0.0`, `${o1}.255.255`, `${o1}.${pick(r, [0, 255])}.${pick(r, [0, 255])}`][kind];
    const n = ip2n(ip), mask = ip2n(p2m(c[1])), isNet = (n & mask) >>> 0 === n, isBc = (n | (~mask >>> 0)) >>> 0 === n, right = isNet ? 0 : isBc ? 1 : 2;
    const T3 = ["The network address", "The broadcast address", "A usable host address", "Not valid in this network"];
    return { key: ip + c[0], diagram: null, exhibit: null, q: `In ${c[1] === 8 ? "10.0.0.0/8" : o1 + ".0.0/16"}, what is ${ip}?`, hint: "Only all host bits 0 is the network, and only all host bits 1 is the broadcast. One .0 or .255 octet is not enough.",
      more: `The prefix is ${c[0]}, so the first ${c[1] / 8 === 1 ? 'octet is' : '2 octets are'} the network. The host part is ${ip.split('.').slice(c[1] / 8).join('.')}. Is all of it 0, or all of it 255?`,
      work: [
        `${c[0]} means the first ${c[1]} bits are the network. 32 − ${c[1]} = ${32 - c[1]} host bits, the last ${(32 - c[1]) / 8} octets.`,
        `The host part of ${ip} is ${ip.split('.').slice(c[1] / 8).join('.')}.`,
        'All 0 is the network address. All 255 is the broadcast address. Anything else is a host.',
        `Here it is ${isNet ? 'all 0, so this is the network address' : isBc ? 'all 255, so this is the broadcast address' : 'a mix, so this is a usable host, even with a 0 or a 255 in it'}.`],
      opts: T3.map((t, k) => ({ t, ok: k === right, why: k === right ? `The host part is ${c[1] === 8 ? "the last three octets" : "the last two octets"}: ${isNet ? "all 0" : isBc ? "all 1" : "neither all 0 nor all 1"}.` :
        OTHER + [`the network address needs every host bit 0${/\.0$/.test(ip) ? "; a .0 at the end is not enough" : ""}.`, `the broadcast address needs every host bit 1${/\.255$/.test(ip) ? "; a .255 at the end is not enough" : ""}.`, `every host bit is ${isNet ? "0" : "1"}, so it is reserved, not a host.`, "it is inside the network."][k] })) };
  });

  topic("subnetting", 2, 1, "Subnetting: block, broadcast, last usable, prefix", r => {
    const p = ri(r, 19, 29), ip = `10.${ri(r, 0, 255)}.${ri(r, 0, 255)}.${ri(r, 0, 255)}`, n = ip2n(ip), m = ip2n(p2m(p)), net = (n & m) >>> 0, bc = (net | (~m >>> 0)) >>> 0, ask = ri(r, 0, 2);
    // the octet the prefix ends in: its mask value, the block size, the host's value there, and where its block starts
    const io = Math.floor((p - 1) / 8), mo = +p2m(p).split(".")[io], bs = 256 - mo, ho = +ip.split(".")[io], so = Math.floor(ho / bs) * bs;
    if (ask === 0) return { key: ip + p + ask, diagram: null, exhibit: null, q: `Host ${ip}/${p}. What is its broadcast address?`, hint: "Find the block size in the interesting octet, then the subnet the host falls in.",
      more: `/${p} ends in octet ${io + 1}, where the mask is ${mo}. Block size: 256 − ${mo} = ${bs}. ${bs === 1 ? `So octet ${io + 1} stays ${ho} in the whole subnet. Which octets are left to fill?` : `Which multiple of ${bs} is at or just below ${ho}?`}`,
      work: [
        `/${p} ends in octet ${io + 1}, where the mask is ${mo}. Block size: 256 − ${mo} = ${bs}.`,
        bs === 1 ? `A block size of 1 means octet ${io + 1} cannot change inside the subnet: it stays ${ho}. Only the octets after it do.` : `Octet ${io + 1} of the host is ${ho}. Count in ${bs}s: ${Math.floor(ho / bs)} × ${bs} = ${so} fits, ${Math.floor(ho / bs) + 1} × ${bs} = ${so + bs} is past it. So the block runs from ${so} to ${so} + ${bs} − 1 = ${so + bs - 1}.`,
        { pre: `network    ${n2ip(net)}\nfirst host ${n2ip(net + 1)}\nlast host  ${n2ip(bc - 1)}\nbroadcast  ${n2ip(bc)}` },
        io < 3 ? `The broadcast is the last address of the block: octet ${io + 1} is ${so + bs - 1}, and every octet after it is 255.` : `The broadcast is the last address of the block, .${so + bs - 1}.`],
      opts: [{ t: n2ip(bc), ok: true, why: `Subnet ${n2ip(net)}/${p}, so the broadcast is ${n2ip(bc)}.` }, { t: n2ip(bc - 1), ok: false, why: OTHER + "that is the last usable host." }, { t: n2ip(net), ok: false, why: OTHER + "that is the network address." }, { t: n2ip((bc + 2 ** (32 - p)) >>> 0), ok: false, why: OTHER + "that is the next subnet's broadcast." }] };
    if (ask === 1) return { key: ip + p + ask, diagram: null, exhibit: null, q: `Host ${ip}/${p}. What is the last usable address in its subnet?`, hint: `Find the block the host is in. Its last address is the broadcast, and the last usable host is one below that.`,
      more: `/${p} ends in octet ${io + 1}, where the mask is ${mo}. Block size: 256 − ${mo} = ${bs}. ${bs === 1 ? `So octet ${io + 1} stays ${ho} in the whole subnet. Which octets are left to fill?` : `Which multiple of ${bs} is at or just below ${ho}?`}`,
      work: [
        `/${p} ends in octet ${io + 1}, where the mask is ${mo}. Block size: 256 − ${mo} = ${bs}.`,
        bs === 1 ? `A block size of 1 means octet ${io + 1} cannot change inside the subnet: it stays ${ho}. Only the octets after it do.` : `Octet ${io + 1} of the host is ${ho}. Count in ${bs}s: ${Math.floor(ho / bs)} × ${bs} = ${so} fits, ${Math.floor(ho / bs) + 1} × ${bs} = ${so + bs} is past it. So the block runs from ${so} to ${so} + ${bs} − 1 = ${so + bs - 1}.`,
        { pre: `network    ${n2ip(net)}\nfirst host ${n2ip(net + 1)}\nlast host  ${n2ip(bc - 1)}\nbroadcast  ${n2ip(bc)}` },
        `The broadcast is ${n2ip(bc)}. One below it is the last usable host: ${n2ip(bc - 1)}.`],
      opts: [{ t: n2ip(bc - 1), ok: true, why: `Broadcast ${n2ip(bc)}, so the last usable is ${n2ip(bc - 1)}.` }, { t: n2ip(bc), ok: false, why: OTHER + "that is the broadcast." }, { t: n2ip(net + 1), ok: false, why: OTHER + "that is the first usable." }, { t: n2ip(bc - 2), ok: false, why: OTHER + "one too low." }] };
    return { key: ip + p + ask, diagram: null, exhibit: null, q: `Which mask is /${p}?`, hint: "Count the 1 bits from the left, 8 per octet.",
      more: `${Math.floor(p / 8)} full octets use ${Math.floor(p / 8) * 8} bits. ${p} − ${Math.floor(p / 8) * 8} = ${p % 8} bit${p % 8 === 1 ? '' : 's'} left for the next octet. Add their values from the left: 128, 64, 32, 16, 8, 4, 2, 1.`,
      work: [
        `${Math.floor(p / 8)} × 8 = ${Math.floor(p / 8) * 8}, so ${Math.floor(p / 8)} full octets of 255. Left over: ${p} − ${Math.floor(p / 8) * 8} = ${p % 8} bit${p % 8 === 1 ? '' : 's'}.`,
        p % 8 ? `Add the first ${p % 8} bit value${p % 8 > 1 ? 's' : ''} from the left: ${[128, 64, 32, 16, 8, 4, 2].slice(0, p % 8).join(' + ')} = ${[128, 64, 32, 16, 8, 4, 2].slice(0, p % 8).reduce((x, y) => x + y, 0)}.` : 'Nothing left over, so the next octet is 0.',
        `Any octets left are 0. The mask is ${p2m(p)}.`],
      opts: [{ t: p2m(p), ok: true, why: `${p} bits of 1 give ${p2m(p)}.` }, { t: p2m(p - 1), ok: false, why: OTHER + `that is /${p - 1}.` }, { t: p2m(p + 1), ok: false, why: OTHER + `that is /${p + 1}.` }, { t: n2ip((~m) >>> 0), ok: false, why: OTHER + "that is the wildcard, the inverse of the mask." }] };
  });

  topic("addrvsroute", 2, 3, "ip address or ip route", r => {
    const a = ri(r, 1, 250), b = ri(r, 0, 255), nh = `192.168.${b}.2`;
    return { key: [a, b].join(), diagram: ` R1  G0/0 192.168.${b}.1
  │
 R2  192.168.${b}.2
  │
 10.${a}.0.0/16`, exhibit: null, q: `Which command tells R1 how to reach 10.${a}.0.0/16 through R2?`, hint: "ip address says who an interface is. ip route says where to send traffic.",
      more: `R1 is not in 10.${a}.0.0/16. It needs a line with three parts: where to, which mask, and who to hand the traffic to.`,
      work: [
        `The network is behind R2, so R1 needs a route, not an address.`,
        { pre: `to      10.${a}.0.0\nmask    255.255.0.0  (/16)\nvia     ${nh}` },
        `The next hop is R2's address on the link R1 shares with it, ${nh}, not R1's own 192.168.${b}.1.`,
        '`ip address` goes under an interface and gives the router its own address. `ip route` goes in global configuration.'],
      opts: [{ t: `\`ip route 10.${a}.0.0 255.255.0.0 ${nh}\``, ok: true, why: "A static route: destination, mask, next hop." }, { t: `\`ip address 10.${a}.0.1 255.255.0.0\``, ok: false, why: OTHER + "that gives an interface an address in that network; it does not route to it." },
        { t: `\`ip default-gateway ${nh}\``, ok: false, why: OTHER + "only used by a device that does not route, such as a Layer 2 switch." }, { t: `\`network 10.${a}.0.0 0.0.255.255 area 0\``, ok: false, why: OTHER + "that enables OSPF on matching interfaces; it is not a route." }] };
  });

  topic("routecodes", 2, 3, "Route codes C, L, S, S*", r => {
    const a = ri(r, 1, 250), b = ri(r, 0, 255), code = pick(r, ["C", "L", "S", "S*"]);
    const lines = { "S*": `S*    0.0.0.0/0 [1/0] via 192.168.${b}.2`, C: `C        10.${a}.1.0/24 is directly connected, GigabitEthernet0/1`, L: `L        10.${a}.1.1/32 is directly connected, GigabitEthernet0/1`, S: `S        172.${ri(r, 16, 31)}.0.0/16 [1/0] via 192.168.${b}.2` };
    const mean = { C: "a network on one of the router's own interfaces", L: "the router's own interface address, as a /32", S: "a static route to a remote network", "S*": "a static default route, the gateway of last resort" };
    return { key: [a, b, code].join(), diagram: null, exhibit: `R1#show ip route\n...\nGateway of last resort is 192.168.${b}.2 to network 0.0.0.0\n\n${lines["S*"]}\n      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks\n${lines.C}\n${lines.L}\n${lines.S}\n      192.168.${b}.0/24 is variably subnetted, 2 subnets, 2 masks\nC        192.168.${b}.0/24 is directly connected, GigabitEthernet0/0\nL        192.168.${b}.1/32 is directly connected, GigabitEthernet0/0`,
      q: `What does the ${code} line mean?`, hint: `Look at the end of the line. Directly connected means the router is on that network; via means another router is the next hop. Then look at the mask.`,
      more: `The line: \`${lines[code].replace(/\s+/g, ' ')}\`. ${/via/.test(lines[code]) ? 'It has a next hop, so the network is not on R1. Is it one network or 0.0.0.0/0?' : 'It is directly connected. Is the mask /32, one single address, or a whole network?'}`,
      work: [
        `The line is \`${lines[code].replace(/\s+/g, ' ')}\`.`,
        ({ C: 'Directly connected with a network mask, /24: the whole network on that interface.', L: 'Directly connected with a /32: one single address, the one typed on the interface.', S: 'It has a next hop and [1/0]: distance 1 is a static route. The network is a specific one.', 'S*': '0.0.0.0/0 matches every address, so it is the default route. The asterisk marks it as the candidate for the gateway of last resort.' })[code],
        { pre: 'C   connected network\nL   own address, /32\nS   static route\nS*  static default route' },
        'C and L come in pairs: each interface that is up with an address adds both.'],
      opts: Object.entries(mean).map(([k, t]) => ({ t, ok: k === code, why: k === code ? `${code} is ${t}.` : OTHER + `that is what ${k} means.` })) };
  });

  /* ---------------- Priority 3 ---------------- */
  topic("unknownunicast", 3, 2, "Unknown unicast", r => {
    const v = ri(r, 2, 400), mac = `0050.79${hx(ri(r, 0, 255), 2).toLowerCase()}.${hx(ri(r, 0, 65535), 4).toLowerCase()}`;
    return { key: [v, mac].join(), diagram: null, exhibit: `SW1#show mac address-table address ${mac}\n          Mac Address Table\n-------------------------------------------\n\nVlan    Mac Address       Type        Ports\n----    -----------       --------    -----\nTotal Mac Addresses for this criterion: 0`,
      q: `A frame for ${mac} arrives on a VLAN ${v} port. What does SW1 do?`, hint: "The MAC is not in the table. A switch does not drop what it does not know.",
      more: `Total 0 means SW1 does not know the port. The frame must still have a chance to arrive. Where could the host be, given its VLAN?`,
      work: [
        `SW1 looks up the destination ${mac}. The table answers 0 entries: unknown.`,
        `It cannot pick one port, so it sends a copy out every port in VLAN ${v} except the one the frame came in on. The host is behind one of them.`,
        'VLANs are separate, so no copy goes to another VLAN.',
        'When the host answers, SW1 learns its MAC from the source field, and the next frame goes out one port only.'],
      opts: [{ t: `Floods it out every other port in VLAN ${v}.`, ok: true, why: "An unknown unicast is flooded within its VLAN, except out the port it came in on." }, { t: "Drops it.", ok: false, why: OTHER + "a switch floods unknown unicasts; it does not drop them." },
        { t: "Floods it out every port in every VLAN.", ok: false, why: OTHER + "flooding stays inside the frame's VLAN." }, { t: "Sends an ARP (Address Resolution Protocol) request for it.", ok: false, why: OTHER + "ARP is for IP to MAC, by hosts; a switch learns MACs from frames." }] };
  });

  topic("macflap", 3, 2, "MAC flapping", r => {
    const mac = `0050.79${hx(ri(r, 0, 255), 2).toLowerCase()}.${hx(ri(r, 0, 65535), 4).toLowerCase()}`, v = ri(r, 2, 400), a = ri(r, 1, 12), b = ri(r, 13, 24);
    return { key: [mac, v, a, b].join(), diagram: null, exhibit: `%SW_MATM-4-MACFLAP_NOTIF: Host ${mac} in vlan ${v} is flapping between port Fa0/${a} and port Fa0/${b}`,
      q: "What does this message mean?", hint: "Flapping means it keeps moving.",
      more: `A MAC address belongs to one host, and a host sits behind one port. Here the switch keeps seeing it behind two. How can one frame arrive on both?`,
      work: [
        `A switch learns from the source MAC of each frame: ${mac} came in on Fa0/${a}, so the table says Fa0/${a}.`,
        `Then the same MAC came in on Fa0/${b}, so the entry moved. Then back again. That is the flapping.`,
        'A host does not move that fast. The usual cause is a loop: copies of one frame come back on another port.',
        'Next step: check spanning tree and the cabling behind both ports.'],
      opts: [{ t: `The switch keeps learning ${mac} on Fa0/${a}, then Fa0/${b}, and back: often a loop.`, ok: true, why: "One MAC moving between ports is MAC flapping; a Layer 2 loop is the usual cause." }, { t: `Fa0/${a} and Fa0/${b} keep going up and down.`, ok: false, why: OTHER + "that would be link up and down messages." },
        { t: "Two hosts have the same IP address.", ok: false, why: OTHER + "that is a duplicate IP; this message is about one MAC." }, { t: `Port security shut Fa0/${b}.`, ok: false, why: OTHER + "port security logs a violation, not a flap." }] };
  });

  topic("dot1q", 3, 2, "802.1Q tagging", r => {
    const v = ri(r, 2, 4094);
    return { key: String(v), diagram: ` SW1 ═══ trunk ═══ SW2
 (a frame from VLAN ${v})`, exhibit: null, q: `What does SW1 add to a VLAN ${v} frame before sending it over the 802.1Q trunk?`, hint: "A trunk works at Layer 2.",
      more: `SW2 gets frames from many VLANs on one cable. What does it need in each frame to know this one is VLAN ${v}?`,
      work: [
        `One trunk carries many VLANs, so each frame needs a label saying which VLAN it is in.`,
        '802.1Q puts a 4 byte tag inside the Ethernet header, between the source MAC and the type field:',
        { pre: 'dst MAC | src MAC | TAG | type' },
        `12 bits of the tag hold the VLAN ID, here ${v}. 12 bits give 4096 values, and 1 to 4094 can be used.`,
        'SW2 reads the tag, then removes it before sending the frame out an access port. Frames in the native VLAN carry no tag.'],
      opts: [{ t: `A 4 byte tag holding VLAN ID ${v}.`, ok: true, why: "802.1Q inserts a 4 byte tag with a 12 bit VLAN ID." }, { t: "An IP address for the VLAN.", ok: false, why: OTHER + "a trunk adds a VLAN tag, not an IP address." },
        { t: "A new Ethernet header with SW2's MAC.", ok: false, why: OTHER + "the frame keeps its own MAC addresses." }, { t: "Nothing: the trunk sends it untagged.", ok: false, why: OTHER + `only the native VLAN goes untagged, and ${v} is not marked native.` }] };
  });

  topic("gateway", 3, 1, "Destination IP or default gateway", r => {
    const o = ri(r, 0, 250), p = pick(r, [24, 25, 26]), host = ri(r, 2, 40), gw = 1, same = r() < 0.5, dst = same ? `10.${o}.0.${ri(r, 41, (2 ** (32 - p)) - 3)}` : `10.${o + 1}.0.${ri(r, 2, 200)}`;
    return { key: [o, p, host, dst].join(), diagram: ` PC  10.${o}.0.${host}/${p}
     gateway 10.${o}.0.${gw}`, exhibit: null, q: `The PC sends a packet to ${dst}. Whose MAC does it put in the frame?`, hint: "Compare the destination with the PC's own subnet first.",
      more: `The PC is a /${p}, so its block is 256 − ${256 - 2 ** (32 - p)} = ${2 ** (32 - p)} addresses: 10.${o}.0.0 to 10.${o}.0.${2 ** (32 - p) - 1}. Is ${dst} in it?`,
      work: [
        `The PC's subnet: /${p} is ${2 ** (32 - p)} addresses, so 10.${o}.0.0 to 10.${o}.0.${2 ** (32 - p) - 1}.`,
        `Is ${dst} in that range? ${same ? 'Yes, so it is on the same subnet.' : 'No, so it is on another subnet.'}`,
        same ? `The PC sends an ARP (Address Resolution Protocol) request for ${dst} itself, and puts that MAC in the frame. The gateway is not used.` : `The PC sends an ARP (Address Resolution Protocol) request for its gateway, 10.${o}.0.${gw}, and puts that MAC in the frame.`,
        same ? 'So the destination IP and the destination MAC belong to the same host.' : `The destination IP stays ${dst} all the way. Only the MAC changes at each router.`],
      opts: [{ t: same ? `${dst}'s own MAC` : `The default gateway's MAC (10.${o}.0.${gw})`, ok: true, why: same ? "Same subnet: the PC sends straight to the host." : "Different subnet: the frame goes to the gateway; the IP header keeps the real destination." },
        { t: same ? `The default gateway's MAC (10.${o}.0.${gw})` : `${dst}'s own MAC`, ok: false, why: OTHER + (same ? "the gateway is only for other subnets." : "a host on another subnet cannot be reached by ARP.") },
        { t: "The broadcast MAC, ffff.ffff.ffff", ok: false, why: OTHER + "broadcast is only for the ARP request, not the data." }, { t: "The switch's MAC", ok: false, why: OTHER + "a Layer 2 switch is not addressed by the frame." }] };
  });

  topic("ttl", 3, 1, "TTL", r => {
    const start = pick(r, [64, 128, 255]), routers = ri(r, 1, 4), switches = ri(r, 2, 3);   /* two or more, so no two options are equal */
    return { key: [start, routers, switches].join(), diagram: ` PC─${Array.from({ length: switches }, (_, k) => "SW" + (k + 1)).join("─")}─${Array.from({ length: routers }, (_, k) => "R" + (k + 1)).join("─")}─Server`, exhibit: null,
      q: `The PC sends with TTL (Time to Live) ${start}. What TTL reaches the server?`, hint: "Only routers lower the TTL. Switches do not read the IP header.",
      more: `Count only the devices named R on the path, not the ones named SW.`,
      work: [
        `Routers on the path: ${Array.from({ length: routers }, (_, k) => 'R' + (k + 1)).join(', ')}. That is ${routers}.`,
        `Each router takes 1 off: ${start} − ${routers} = ${start - routers}.`,
        `The ${switches} switches work at Layer 2 and do not read the IP header, so they take nothing off. The server only receives.`,
        'If a router brings the TTL to 0, it drops the packet and tells the sender. That stops endless loops, and it is what traceroute uses.'],
      opts: [{ t: String(start - routers), ok: true, why: `${routers} router${routers > 1 ? "s" : ""}, one less each.` }, { t: String(start - routers - switches), ok: false, why: OTHER + "Layer 2 switches do not change the TTL." },
        { t: String(start), ok: false, why: OTHER + "every router lowers it by 1." }, { t: String(start - routers - 1), ok: false, why: OTHER + "the server does not lower it before reading it." }] };
  });

  topic("ihl", 3, 1, "IPv4 header: version and IHL", r => {
    const ihl = ri(r, 5, 15), b = `0x4${ihl.toString(16).toUpperCase()}`;   /* IHL 5 (20 bytes) to 15 (60 bytes) */
    return { key: b, diagram: null, exhibit: `IPv4 header, first byte: ${b}`, q: "What do the two halves of this byte mean?", hint: "The first 4 bits are the version, the next 4 the header length in 4 byte words.",
      more: `Split the byte: 4 and ${ihl.toString(16).toUpperCase()}. The second digit in decimal is ${ihl}. It counts words of 4 bytes.`,
      work: [
        `One hex digit is 4 bits, so ${b} is two fields: \`4\` and \`${ihl.toString(16).toUpperCase()}\`.`,
        `The first is the version: 4. The second is the IHL (Internet Header Length): ${ihl.toString(16).toUpperCase()} in hex is ${ihl}.`,
        `The IHL counts 4 byte words: ${ihl} × 4 = ${ihl * 4} bytes.`,
        `The smallest header is 5 × 4 = 20 bytes, no options. ${ihl === 5 ? 'This is that one.' : `This one has ${ihl * 4} − 20 = ${ihl * 4 - 20} bytes of options.`}`],
      opts: [{ t: `Version 4, header ${ihl * 4} bytes`, ok: true, why: `IHL (Internet Header Length) ${ihl} times 4 bytes is ${ihl * 4}.` }, { t: `Version 4, header ${ihl} bytes`, ok: false, why: OTHER + "IHL counts 4 byte words, not bytes." },
        { t: `Version ${ihl}, header 4 words`, ok: false, why: OTHER + "the version comes first." }, { t: `Header ${parseInt(b, 16)} bytes`, ok: false, why: OTHER + "the byte holds two separate 4 bit fields." }] };
  });

  topic("classes", 3, 1, "Address classes", r => {
    const C = [["A", 1, 126], ["B", 128, 191], ["C", 192, 223], ["D (multicast)", 224, 239], ["E (reserved)", 240, 254]], k = ri(r, 0, 4), o = ri(r, C[k][1], C[k][2]);
    return { key: String(o), diagram: null, exhibit: null, q: `Which class is ${o}.${ri(r, 0, 255)}.${ri(r, 0, 255)}.${ri(r, 1, 254)}?`, hint: `Only the first octet matters. Think of the values where each class starts: 1, 128, 192, 224, 240.`,
      more: `The steps between the starts halve: 128, then + 64 = 192, then + 32 = 224, then + 16 = 240. Between which two does ${o} fall?`,
      work: [
        { pre: C.map((c, j) => `${c[0][0]}  ${pad(c[1] + ' to ' + c[2], 12)}${j === k ? '< ' + o : ''}`).join('\n') },
        'The starts come from the first bits: A is 0, B is 10, C is 110, D is 1110. Each added 1 is worth 128, 64, 32, 16, so the starts are 0, 128, 192, 224, 240.',
        `${o} is between ${C[k][1]} and ${C[k][2]}, so class ${C[k][0][0]}.`,
        '127 is missing from class A because it is loopback.'],
      opts: shuffle(r, C.filter((_, j) => j !== k)).slice(0, 3).map(c => ({ t: "Class " + c[0], ok: false, why: OTHER + `class ${c[0][0]} is ${c[1]} to ${c[2]}.` })).concat([{ t: "Class " + C[k][0], ok: true, why: `${o} is in ${C[k][1]} to ${C[k][2]}.` }]) };
  });

  topic("diagram", 3, 2, "Reading the right device and port", r => {
    const a = ri(r, 1, 3), b = ri(r, 1, 3), sw = pick(r, ["Fa0/" + ri(r, 1, 24), "Gi0/" + ri(r, 1, 2)]);
    if (a === b || (/^Gi/.test(sw) && [a, b].includes(+sw.split("/")[1]))) return null;   // every option a different port
    return { key: [a, b, sw].join(), diagram: ` R1 G0/${a} ──────────── ${sw} SW2\n                         │\n                       G0/${b}\n                        R3`, exhibit: null,
      q: "You want to set the speed on SW2's end of the link to R1. Where do you type it?", hint: "Each port label sits next to the device it belongs to.",
      more: `Two choices: first the device (SW2), then the label on SW2's side of the line to R1. The label at the other end belongs to R1.`,
      work: [
        'Which device? The question says SW2, so the prompt is SW2.',
        `Which link? The one to R1. It has two labels: G0/${a} next to R1, and ${sw} next to SW2.`,
        `Each label belongs to the device it touches, so SW2's port is ${sw}. G0/${b} is on R3's side of the other link.`],
      opts: [{ t: `SW2(config)#interface ${sw.toLowerCase()}`, ok: true, why: `${sw} is SW2's port on that link.` }, { t: `SW2(config)#interface g0/${a}`, ok: false, why: OTHER + `G0/${a} is R1's port, on the other end.` },
        { t: `R1(config)#interface g0/${a}`, ok: false, why: OTHER + "that is R1's end, not SW2's." }, { t: `SW2(config)#interface g0/${b}`, ok: false, why: OTHER + `G0/${b} is R3's port.` }] };
  });

  topic("choosetwo", 3, 3, "Choose two: OSPF neighbor requirements", r => {
    const pid = distinct(r, 2, () => ri(r, 1, 99)), net = `10.${ri(r, 0, 99)}.${ri(r, 0, 99)}`;
    return { key: [...pid, net].join(), two: true, diagram: ` R1  router ospf ${pid[0]}
  │ ${net}.0/30
 R2  router ospf ${pid[1]}`, exhibit: null,
      q: "Which two must match for R1 and R2 to become OSPF neighbors? (Choose two.)", hint: "Some values are only local to each router.",
      more: `For each option ask: is it about the link the two routers share, or only about one router? The ones about the link must match.`,
      work: [
        'Ask of each value: does it describe the link, or only the router?',
        { pre: 'area ID          link    match\nhello and dead   link    match\nsubnet and mask  link    match\nauthentication   link    match\nprocess ID       router  free\nrouter ID        router  unique' },
        `The process IDs ${pid[0]} and ${pid[1]} never leave their routers, so they may differ.`,
        'Router IDs must be different. Two routers with the same one do not become neighbors.'],
      opts: [{ t: "The area ID", ok: true, why: "Both ends of the link must be in the same area." }, { t: "The hello and dead timers", ok: true, why: "Hello and dead intervals must match." },
        { t: "The process ID", ok: false, why: OTHER + `the process ID is local: ${pid[0]} and ${pid[1]} work together.` }, { t: "The router ID", ok: false, why: OTHER + "router IDs must be different." }] };
  });

  topic("verify", 3, 3, "Verify with a show command", r => {
    const v = ri(r, 2, 400), p = `Fa0/${ri(r, 1, 24)}`;
    return { key: [v, p].join(), diagram: null, exhibit: `SW1(config)#interface ${p.toLowerCase()}\nSW1(config-if)#switchport mode access\nSW1(config-if)#switchport access vlan ${v}`,
      q: `Which command best proves ${p} is now in VLAN ${v}?`, hint: "Pick the output that lists ports by VLAN.",
      more: `You changed the VLAN of an access port. The proof must show the port name and the VLAN number together.`,
      work: [
        `What changed? ${p} is an access port in VLAN ${v}.`,
        `What would prove it? A line with both ${v} and ${p}. \`show vlan brief\` has one line for each VLAN, with its access ports at the end.`,
        `If ${p} is still listed under VLAN 1, the command went to the wrong port. If it is under no VLAN, check whether the port is a trunk: trunks are not listed there.`],
      opts: [{ t: "`show vlan brief`", ok: true, why: `It lists ${p} under VLAN ${v}.` }, { t: "`show interfaces trunk`", ok: false, why: OTHER + "it lists trunks, and this is an access port." },
        { t: "`show ip interface brief`", ok: false, why: OTHER + "it shows addresses and status, not VLAN membership." }, { t: "`show running-config | include hostname`", ok: false, why: OTHER + "that only shows the switch's name." }] };
  });
  return T;
})();
/* The schedule. A miss comes back the next day. A clean right answer (no hint, answered Sure) moves the topic on:
   3 days, then 7, then 14, then a check every 30. A right answer with a hint or a guess comes back the next day and does
   not move it on. Mastered: clean right on 3 different days, and the last answer clean. State per topic:
   { hist: [{ at, ok, hint, sure }], step, due }. Days are calendar days on this device. */
const MISS_SCHED = (() => {
  const DAY = 864e5, GAPS = [3, 7, 14, 30];
  const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const later = (t, days) => { const d = new Date(dayStart(t)); d.setDate(d.getDate() + days); return d.getTime(); };
  function record(st, id, ok, hint, sure, now) {
    const e = st[id] = st[id] || { hist: [], step: 0 };
    e.hist.push({ at: now, ok: !!ok, hint: !!hint, sure: !!sure });
    if (!ok) { e.step = 0; e.due = later(now, 1); }
    else if (hint || !sure) e.due = later(now, 1);
    else { e.step = Math.min(e.step + 1, GAPS.length); e.due = later(now, GAPS[e.step - 1]); }
    return e;
  }
  const clean = h => h.ok && !h.hint && h.sure;
  function mastered(e) {
    if (!e || !e.hist.length || !clean(e.hist[e.hist.length - 1])) return false;
    return new Set(e.hist.filter(clean).map(h => dayStart(h.at))).size >= 3;
  }
  const isDue = (e, now) => !e || e.due == null || e.due <= now;
  // a session: the topics due, Priority 1 first, mixed within each priority, at most max; mastered topics only at their check
  function session(topics, st, now, max, rnd) {
    const r = rnd || Math.random, due = topics.filter(t => isDue(st[t.id], now));
    const by = p => due.filter(t => t.pri === p).map(t => [r(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    return [...by(1), ...by(2), ...by(3)].slice(0, max || 15);
  }
  const dueCount = (topics, st, now) => topics.filter(t => isDue(st[t.id], now)).length;
  return { DAY, GAPS, dayStart, later, record, mastered, isDue, session, dueCount, clean };
})();
if (typeof module !== "undefined") module.exports = { MISS_TOPICS, MISS_SCHED };
