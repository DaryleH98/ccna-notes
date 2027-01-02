// A day must not disagree with itself: its notes, lab, knowledge check, exam focus, device examples, Anki cards, CLI lab drills and the simulator.
// A machine cannot understand prose, so the rules are: every command taught is typed into the simulator; every claim that IOS refuses or accepts
// something has its proof below, typed into the simulator; and every fact in FACTS has one value wherever that day states it. A new refusal claim
// with no proof fails. Reading a day's claims side by side: node tests/lib/day-text.js 34 "access-list"
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("../lib/load"), { dayText, commands, pageOf, NEXT } = require("../lib/day-text");
const DEV = load("cli-lab", ["core.js", "match.js", "devsim.js"]).run("DEV"), ALL = dayText();
const modeOf = p => (p.match(/\(([a-z0-9-]+)\)#$/) || [, p.endsWith(">") ? "user" : "exec"])[1];
const type = (d, p, l) => Array.from(DEV.run(d, modeOf(p), l, p) || []).map(x => typeof x === "string" ? x : x.t || "").join("\n");
const run = (steps, bare) => { const d = DEV.create(steps[0][0], bare ? [] : steps.map(s => s[1]), bare ? [] : steps.map(s => s[0])); let o = ""; for (const [p, l] of steps) o = type(d, p, l); return o; };
const REFUSED = /^%\s*(Invalid input|Incomplete command|Ambiguous command|Unknown command|Unrecognized|Error)|does not model|\n\s*\^\n/m;
const R = "R1(config)#", RI = "R1(config-if)#", RE = "R1#", S = "SW1(config)#", SI = "SW1(config-if)#", SE = "SW1#";

test("every command the notes and labs teach is one the simulator takes", () => {
  // the simulator says it does not model these; they never print something wrong
  const GAPS = new Set(["5 show mac address-table aging-time", "21 show errdisable recovery", "54 show ip route vrf CUST1", "54 ping vrf CUST1 10.0.0.2", "67 show monitor capture CAP buffer brief"]);
  const FIRST = { 17: [R, "interface g0/0.10"], 38: [R, "ip host web.lab.local 10.0.2.80"], 53: [R, "interface tunnel 0"], 67: [R, "interface g0/1.10"] };   // a check that needs its lab done
  const bad = []; let n = 0;
  for (let day = 1; day <= 68; day++) {
    const html = pageOf(day);
    for (const block of commands(html)) { const d = DEV.create(block[0][0], block.map(s => s[1]), block.map(s => s[0])); if (FIRST[day] && /^R1/.test(block[0][0])) type(d, ...FIRST[day]);
      for (const [p, l] of block) { n++; const o = type(d, p, l); if (REFUSED.test(o) && !GAPS.has(`${day} ${l}`)) bad.push(`${day} ${p} ${l}: ${o.split("\n").find(x => /%|model/.test(x))}`); } }
    // a lab answer with no prompts: each line in the mode the line before it leads to
    for (const a of html.matchAll(/<details class="sol">([\s\S]*?)<\/details>/g)) for (const b of a[1].matchAll(/<pre>([\s\S]*?)<\/pre>/g)) {
      const lines = b[1].replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").split("\n").map(l => l.replace(/\s*!.*$/, "").trim()).filter(Boolean);
      if (day >= 59 || lines.some(l => /^[\w-]+(\([a-z-]+\))?[#>]|^Interface |^R\d$|^D?SW\d:?|<|^enable$/.test(l))) continue;
      const host = lines.some(l => /^(no )?(switchport|vlan \d|spanning-tree|channel-group|ip (dhcp snooping|arp inspection)|interface (vlan|f))/.test(l)) ? "SW1" : "R1"; let mode = "config";
      const d = DEV.create(`${host}(config)#`, lines, lines.map(() => `${host}(config)#`));
      for (const l of lines) { n++; if (/^(show|copy|clear) /.test(l)) { type(d, `${host}#`, l); continue; }
        let o = type(d, `${host}(${mode})#`, l); if (REFUSED.test(o)) o = type(d, `${host}(${mode = "config"})#`, l);
        if (REFUSED.test(o)) bad.push(`${day} ${host}(${mode})# ${l}: ${o.trim().split("\n").pop()}`);
        const nx = NEXT.find(([re]) => re.test(l)); if (nx) mode = nx[1]; }
    }
  }
  console.log(`commands typed: ${n}`); assert.ok(n > 500, `${n}`); assert.deepEqual(bad, []);
});

// [days, subject, where a sentence states it (the groups are the value), the value, where the simulator prints it: steps and the same groups]
const nets = [[R, "router ospf 1"], ["R1(config-router)#", "network 10.0.12.0 0.0.0.255 area 0"]], hsrp = [[R, "interface g0/1"], [RI, "standby 1 ip 192.168.1.254"], [RE, "show standby"]], vrrp = [[R, "interface g0/1"], [RI, "vrrp 1 ip 192.168.1.254"], [RE, "show vrrp"]], psec = [[S, "interface f0/5"], [SI, "switchport mode access"], [SI, "switchport port-security"], [SE, "show port-security interface f0/5"]];
const port = (name, n, days) => [days, `${name} port`, new RegExp(`(?<![\\w/])${name}(?: \\([^)]*\\))?,?(?: uses| is| runs over| server| \\|)*(?: port)?(?: \\|)? (?:(?:TCP|UDP)(?: port)? )(\\d+)`, "g"), n];
const FACTS = [
  [[11, 24, 25], "AD of a static route", /(?:Static route AD is|Static routes have AD|static route \(AD|S marks a static route, \[1\/0\] is AD|no number at the end has AD|static 10\.1\.0\.0\/16 \(AD) (\d+)/g, "1"],
  [[11, 24, 25, 26, 64], "AD of OSPF", /OSPF(?:'s)?(?: route| AD is| is| 10\.1\.1\.0\/24)? ?\(?(?:internal )?(?:has )?(?:AD )?(\d\d\d)\b(?!\.\d)/g, "110", [[...nets, [RE, "show ip protocols"]], /default is (\d+)/]],
  [[24, 25], "AD of EIGRP", /EIGRP(?:'s)?(?: route)?[ :(]+(?:internal AD |its AD of |AD )?(\d\d)\b/g, "90"],
  [[25], "AD of external EIGRP", /external(?: EIGRP routes have AD)? (1\d\d)\b/gi, "170"],
  [[24, 25], "AD of RIP", /RIP(?:: hop count, max 15, AD)? \(?(\d\d\d)\b/g, "120"],
  [[5], "MAC aging time", /(\d+) seconds(?! each)/g, "300"],
  [[21, 49], "err-disable recovery interval", /(?:interval(?: is| defaults to)?|after) (\d{2,}) ?s(?:econds)?(?: by default|\b(?! automatically|,))/g, "300"],
  [[21], "STP timers", /hello 2(?: s)?, forward delay (\d+)(?: s)?, max age (\d+)/gi, "15 20", [[[SE, "show spanning-tree vlan 1"]], /Max Age 20 sec +Forward Delay (\d+) sec/, "15"]],
  [[27, 64], "OSPF timers on broadcast", /hello (?:and dead timers are still |is |10 s, dead )?(\d+)(?: s| seconds)?(?:,| and| and the dead interval) (?:dead )?(40)/gi, "10 40", [[...nets, [RE, "show ip ospf interface g0/0"]], /Hello (\d+), Dead (\d+)/]],
  [[29, 64], "HSRP timers", /hello (\d+)(?: s)?(?:,| and) hold (\d+)/gi, "3 10", [hsrp, /Hello time (\d+) sec, hold time (\d+) sec/]],
  [[29, 64], "HSRP default priority", /(?:Default priority(?: is)?|priority \(default|default priority) (\d+)/gi, "100", [hsrp, /Priority \d+ \(default (\d+)\)/]],
  [[27, 28], "OSPF default priority", /(?:priority wins \(default|priority \(default) (\d+)/gi, "1", [[...nets, [RE, "show ip ospf interface g0/0"]], /Priority (\d+)/]],
  [[20], "STP default priority", /default (\d{5}) plus/g, "32768", [[[SE, "show spanning-tree vlan 1"]], /priority (\d+) sys-id-ext/]],
  [[29], "preemption defaults", /off by default in (HSRP)[^.]*on by default in (VRRP)/g, "HSRP VRRP", [hsrp, /Preemption (disabled)/, "disabled"], [vrrp, /Preemption (enabled)/, "enabled"]],
  [[49], "port security defaults", /maximum (\d+) MAC, violation (?:mode )?(shutdown)/gi, "1 shutdown", [psec, /Violation Mode +: (Shutdown)[\s\S]*Maximum MAC Addresses +: (\d+)/, "Shutdown 1"]],
  [[22], "RSTP loses a neighbor after", /(?:\((\d) s\)|missed hellos, (\d) seconds)/g, "6"],
  [[34, 35], "standard ACL numbers", /(\d+) to (99|1999)\b/g, ["1 99", "1300 1999"]], [[34, 35], "extended ACL numbers", /(\d+) to (199|2699)\b/g, ["100 199", "2000 2699"]],
  [[34], "where a standard ACL goes", /close(?:st)? to the (source|destination)/gi, "destination"], [[35], "where an extended ACL goes", /close(?:st)? to the (source|destination)/gi, "source"],
  [[25, 26, 27, 28], "OSPF multicast", /OSPF(?:: link state, open standard, AD 110, metric cost, multicast| routers use|,? multicast)? (224\.0\.0\.\d+)/g, "224.0.0.5"], [[25, 28], "DR and BDR multicast", /(?:DR\/BDR use|send updates to) (224\.0\.0\.\d+)/g, "224.0.0.6"],
  [[25], "EIGRP multicast", /(?:EIGRP|AD 90, multicast|something changes, to multicast) (224\.0\.0\.\d+)/g, "224.0.0.10"], [[25], "RIPv2 multicast", /(?:RIPv2|AD 120, multicast|VLSM and uses multicast) (224\.0\.0\.\d+)/g, "224.0.0.9"],
  [[29, 64], "HSRP version 1 MAC", /(0000\.0c07\.ac)XX(?: \(v1\)|,| with XX)|HSRPv1 (0000\.\S{4}\.\S\S)/g, "0000.0c07.ac", [hsrp, /MAC address is (0000\.\w{4}\.\w\w)\d+ \(v1/]], [[29, 64], "HSRP version 2 MAC", /(0000\.\S{4}\.f)XXX/g, "0000.0c9f.f"], [[29, 64], "VRRP MAC", /(0000\.5e00\.\d\d)/g, "0000.5e00.01", [vrrp, /MAC address is (0000\.\w{4}\.\w\w)/]],
  [[41], "syslog levels", /0 emergency, (\d) alert, (\d) critical, (\d) error, (\d) warning, (\d) notification, (\d) informational, (\d) debugging/g, "1 2 3 4 5 6 7"],
  [[47], "DSCP of EF", /EF[ (]+(?:DSCP )?(\d\d)/g, "46"], [[47], "DSCP of AF41", /AF41[ =(]+(\d\d)/g, "34"],
  [[33], "NDP types", /RS\)?(?:,? type| \|)? (13\d)/g, "133"], [[33], "RA type", /RA\)?(?:,? type| \|)? (13\d)/g, "134"], [[33], "NS type", /NS\)?(?:,? type| \|)? (13\d)/g, "135"], [[33], "NA type", /NA\)?(?:,? type| \|)? (13\d)/g, "136"],
  [[42], "SSHv2 needs a key of at least", /at least (\d+)(?: bits)?/g, "768"],
  [[2], "how far 10GBASE-T reaches on Cat 6", /(?:Cat 6 it reaches about (\d+)|about (\d+) m on Cat 6\b|^(\d+) m is about how far 10GBASE-T)/g, "55"],
  port("Telnet", "23", [30, 35, 42]), port("SSH", "22", [30, 42, 66]), port("TFTP", "69", [30, 43, 66]), port("NTP", "123", [37]), port("Syslog", "514", [41]), [[3, 10, 35], "HTTP port", /(?:HTTP is TCP port|destination port|eq www =) (80)\b/g, "80"], port("(?:Queries are small and use|DNS uses)", "53", [30, 38]),
  [[38, 39], "DHCP ports", /server(?: port)? UDP (\d+), client(?: port)? UDP (\d+)/gi, "67 68"], [[40], "SNMP ports", /(?:Agents listen on UDP (\d+)|Traps and Informs on UDP (?=162)(\d+))/g, ["161", "162"]], [[48], "RADIUS ports", /UDP (\d{4})(?: \(auth\), |\/)(\d{4})/g, "1812 1813"], [[48], "TACACS+ port", /TCP (\d+)/g, "49"], [[43, 66], "FTP ports", /(?:TCP 20\/(21)|TCP (21) control|control on TCP (21))/g, "21"], [[56], "CAPWAP ports", /UDP (5\d{3}) (?:for )?control[^.]*?(5\d{3})/g, "5246 5247"],
];
const valuesIn = (day, days, re) => ALL.filter(x => days.includes(x.day)).flatMap(x => [...x.t.matchAll(re)].map(m => [x, m.slice(1).filter(Boolean).join(" ")]));
test("every fact has one value wherever its day states it, and the simulator prints the same one", () => {
  const bad = []; let said = 0;
  for (const [days, what, re, is, ...sims] of FACTS) {
    const hits = valuesIn(0, days, re), ok = [].concat(is); said += hits.length;
    if (hits.length + sims.length < 2) bad.push(`${what}: stated ${hits.length} times, so nothing is compared; fix the pattern`);
    for (const [x, v] of hits) if (!ok.includes(v)) bad.push(`${what} is ${ok.join(" or ")}, but Day ${x.day} ${x.src} says ${v}: ${x.t.slice(0, 160)}`);
    for (const [steps, sre, sv] of sims) { const m = run(steps).match(sre), v = m && m.slice(1).join(" "); if (v !== (sv || is)) bad.push(`${what} is ${is}, but the simulator prints ${v}`); }
  }
  console.log(`facts: ${FACTS.length}, stated ${said} times`); assert.deepEqual(bad, []);
});

// Claims that IOS refuses or accepts something: [day, which sentences, what to type, what the last line must print]. null: not about a
// command. bare: a stock 2960, not the switch the lab's own lines call for.
const sub = [[R, "interface g0/0.20"], ["R1(config-subif)#", "ip address 10.0.20.1 255.255.255.0"]], NO = /^%|\^/m;
const CLAIMS = [
  [2, /mode|cable/i, null], [4, /% ?Invalid|show is an EXEC|config mode/i, [[R, "show running-config"]], NO], [8, /\/24 is not accepted|IOS rejects it/, [[R, "interface g0/0"], [RI, "ip address 192.168.1.1/24"]], NO],
  [16, /cannot be deleted|be deleted/, [[S, "no vlan 1"]], /cannot be deleted|may not be deleted/i],
  [17, /encapsulation (auto|dot1q)|support both ISL/, [[S, "interface f0/1"], [SI, "switchport trunk encapsulation dot1q"]], NO, "bare"], [17, /Without it IOS refuses the IP|encapsulation must come before|subinterface must be told/, sub, NO],
  [18, /refuses an IP address until/, [["DSW1(config)#", "interface g1/0/1"], ["DSW1(config-if)#", "ip address 10.0.0.2 255.255.255.252"]], NO],
  [33, /link[ -]local|Without the interface IOS|valid/i, [[R, "ipv6 route 2001:db8:5::/64 fe80::2"]], NO], [33, /IOS (accepts and )?installs it/, [[R, "ipv6 route 2001:db8:7::/64 g0/0"], [RE, "show ipv6 route"]], /2001:DB8:7::\/64 \[1\/0\]/],
  [42, /IOS refuses/, [["Router(config)#", "crypto key generate rsa modulus 2048"]], /^%.*(hostname|domain)/mi], [49, /rejected on a port|is refused on a port/, [[S, "interface f0/5"], [SI, "switchport mode dynamic auto"], [SI, "switchport port-security"]], /dynamic port/i],
  [34, /deletes the whole list|all of ACL 1 is gone/, [[R, "access-list 1 deny host 192.168.1.50"], [R, "access-list 1 permit any"], [R, "no access-list 1 permit any"], [RE, "show access-lists"]], /^(?![\s\S]*IP access list 1)/],
];
// refusals that are not about a typed command: a protocol, a login, a frame, a trusted port, or the reader's own choice
const OTHER = /Packet Tracer rejects|prove Telnet is refused|MTU|VTP client|Reject recommendations|rejects the password|password is final|Which .{0,40}must be|thrown away|command rejected|DHCP messages are accepted|Reject it and find out|VLAN \d+ (is not|must be) allowed|allowed VLANs/i;
const SAYS = /\b(not allowed|refus(e|es|ed)|reject(s|ed)?|not accepted|(is|are) accepted|IOS accepts|IOS (accepts and )?installs|(not|in)valid|cannot be deleted|deletes the whole|does not accept)\b/i;
test("every claim that IOS refuses or accepts something has a proof typed into the simulator", () => {
  const bad = [], used = new Set(); let n = 0;
  for (const x of ALL) { if (!SAYS.test(x.t) || OTHER.test(x.t) || !/IOS|%|command|rout(e|er)|interface|VLAN|port\b|mask|key|access-list|config|encapsulation/i.test(x.t)) continue;
    const c = CLAIMS.find(([day, re]) => day === x.day && re.test(x.t)); n++; if (c) used.add(c); else bad.push(`Day ${x.day} ${x.src}: no proof for "${x.t.slice(0, 200)}"`); }
  for (const [day, , steps, want, bare] of CLAIMS) if (steps) { const o = run(steps, bare); if (!want.test(o)) bad.push(`Day ${day}: after "${steps[steps.length - 1][1]}" the simulator prints ${JSON.stringify(o.slice(0, 200))}`); }
  console.log(`claims of a refusal or acceptance: ${n}, proofs typed: ${CLAIMS.filter(c => c[2]).length}`); assert.ok(n >= 20, `${n}`); assert.deepEqual(bad, []);
});
