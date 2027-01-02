// CLI lab: what the device prints back (devsim.js), what each command does (cmdinfo.js) and ? help text (help.js).
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const { load, CLI, ROOT } = require("../lib/load");
const plain = x => JSON.parse(JSON.stringify(x));
const cli = load("cli-lab", CLI);
for (const f of ["cmdinfo.js", "devsim.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "cli-lab", f), "utf8"), cli, { filename: "cli-lab/" + f });
cli.run("var IOSDB = buildIosDb(ITEMS);");
const { DEV, describe } = cli.run("({ DEV, describe })");
const run = (d, mode, line) => plain(DEV.run(d, mode, line));
const text = (d, mode, line) => run(d, mode, line).join("\n");

/* the device model */
test("configuring an interface changes what show prints, and no shutdown prints the link messages", () => {
  const r = DEV.create("R1(config)#", ["interface g0/2", "ip address 172.16.5.1 255.255.255.0", "no shutdown"]);
  assert.match(text(r, "exec", "sh ip int br"), /GigabitEthernet0\/2\s+unassigned\s+YES unset\s+administratively down down/, "starts shut and unaddressed");
  assert.equal(text(r, "config", "int g0/2"), "");
  assert.equal(text(r, "config-if", "ip add 172.16.5.1 255.255.255.0"), "", "most config commands print nothing, as on a real router");
  const up = run(r, "config-if", "no shut");
  assert.match(up[0], /%LINK-3-UPDOWN: Interface GigabitEthernet0\/2, changed state to up/); assert.match(up[1], /%LINEPROTO-5-UPDOWN: .*GigabitEthernet0\/2, changed state to up/);
  assert.match(text(r, "exec", "show ip interface brief"), /GigabitEthernet0\/2\s+172\.16\.5\.1\s+YES manual up\s+up/);
  const rt = text(r, "exec", "show ip route");
  assert.match(rt, /C\s+172\.16\.5\.0\/24 is directly connected, GigabitEthernet0\/2/); assert.match(rt, /L\s+172\.16\.5\.1\/32 is directly connected, GigabitEthernet0\/2/);
  assert.match(text(r, "config-if", "shutdown"), /%LINK-5-CHANGED: Interface GigabitEthernet0\/2, changed state to administratively down/);
  assert.doesNotMatch(text(r, "exec", "show ip route"), /172\.16\.5\.0/, "a shut interface's subnet leaves the routing table");
  assert.equal(text(r, "config-if", "shutdown"), "", "shutting a shut interface prints nothing");
});

test("log timestamps move forward", () => {
  const r = DEV.create("R1(config)#", ["interface g0/2", "no shutdown"]); run(r, "config", "int g0/2");
  const stamps = run(r, "config-if", "no shut").map(l => l.match(/(\d\d):(\d\d):(\d\d)/).slice(1).join(""));
  assert.ok(stamps[1] > stamps[0], stamps.join(" then "));
});

test("switch: a new VLAN, a name and an access port show up in show vlan brief", () => {
  const s = DEV.create("SW1(config)#");
  run(s, "config", "vlan 30"); run(s, "config-vlan", "name ENG"); run(s, "config", "int f0/7");
  assert.equal(text(s, "config-if", "sw acc vlan 30"), "");
  const v = text(s, "exec", "show vlan brief");
  assert.match(v, /^30\s+ENG\s+active\s+Fa0\/7$/m);
  assert.doesNotMatch(v.split("\n").find(l => /^20 /.test(l)), /Fa0\/7/, "the port left its old VLAN");
  assert.match(text(s, "config-if", "switchport access vlan 99"), /% Access VLAN does not exist\. Creating vlan 99/);
  assert.match(text(s, "config-if", "spanning-tree portfast"), /%Warning: portfast should only be enabled on ports connected to a single/);
  assert.match(text(s, "exec", "sh int f0/7 switchport"), /Access Mode VLAN: 99/);
});

test("an exact keyword is never read as a longer one (ip is not ipv6), but a shortened one still works", () => {
  const r = DEV.create("R1#");
  assert.match(text(r, "exec", "show ip route"), /^Codes: L - local/); assert.match(text(r, "exec", "show ipv6 route"), /^IPv6 Routing Table/);
  assert.match(text(r, "exec", "sh ip ro"), /^Codes: L - local/);
  assert.match(text(r, "exec", "show interface g0/1"), /^GigabitEthernet0\/1 is up/, "show interface (singular) means show interfaces");
  assert.match(text(r, "exec", "sh int g0/1"), /^GigabitEthernet0\/1 is up/);
});

test("a router refuses switch only show commands, as IOS does", () => {
  const r = DEV.create("R1#");
  for (const c of ["show vlan brief", "show mac address-table", "show spanning-tree", "show interfaces trunk", "show vtp status"]) assert.match(text(r, "exec", c), /% Invalid input detected/, c);
});

test("routes, hostname, saving, pipes, ping and the PC", () => {
  const r = DEV.create("R1(config)#");
  run(r, "config", "ip route 172.20.0.0 255.255.0.0 10.0.12.2"); run(r, "config", "hostname BRANCH1");
  assert.match(text(r, "exec", "show ip route"), /S\s+172\.20\.0\.0\/16 \[1\/0\] via 10\.0\.12\.2/);
  assert.match(text(r, "exec", "show ip route 172.20.5.5"), /Routing entry for 172\.20\.0\.0\/16\s+Known via "static"/);
  assert.match(text(r, "exec", "show run"), /^hostname BRANCH1$/m);
  const inc = run(r, "exec", "show running-config | include ip route");
  assert.ok(inc.length >= 1 && inc.every(l => /ip route/.test(l)), inc.join("|"));
  assert.match(text(r, "exec", "copy run start"), /Building configuration\.\.\.\n\[OK\]/);
  assert.match(text(r, "exec", "ping 10.2.2.2 source lo0"), /Sending 5, 100-byte ICMP Echos to 10\.2\.2\.2[\s\S]*!!!!!/);
  assert.match(text(r, "config", "do sh ip int br"), /Interface\s+IP-Address/, "do runs show from config mode");
  const pc = DEV.create("C:\\>");
  assert.match(text(pc, "windows", "ipconfig /all"), /Default Gateway[ .]*: 192\.168\.1\.1/);
  assert.match(text(pc, "windows", "arp -a"), /192\.168\.1\.1\s+00-d0-97-01-00-02\s+dynamic/);
});

test("every line of every drill runs on the model without errors, and every show command is modelled", () => {
  const r = plain(cli.run(`(() => { const fb = new Set(), err = []; let n = 0;
    for (const it of ITEMS) { const st = it.kind === "type" ? [[it.p, it.ans]] : it.kind === "recall" ? (typedSteps(it, IOSDB) || []) : (it.s || []); if (!st.length || it.kind === "output") continue;
      const d = DEV.create(st[0][0], st.map(x => sampleOf(alts(x[1])[0])));
      for (const [p, a] of st) { const l = sampleOf(alts(a)[0]); n++;
        try { const o = DEV.run(d, modeOf(p), l); if (o.sim === false) fb.add(l); if (!Array.isArray(o) || o.some(x => typeof x !== "string" || /undefined|NaN|\\[object/.test(x))) err.push(l); } catch (e) { err.push(l + ": " + e.message); } } }
    return { n, fb: [...fb], err }; })()`));
  assert.ok(r.n >= 1100, `${r.n} lines`);
  assert.deepEqual(r.err, []); assert.deepEqual(r.fb, []);
});

/* what each command does */
test("every command the drills ask you to type has a description", () => {
  const miss = plain(cli.run(`(() => { const out = [];
    for (const it of ITEMS) { const st = it.kind === "type" ? [[it.p, it.ans]] : it.kind === "recall" ? (typedSteps(it, IOSDB) || []) : (it.s || []);
      for (const [p, a] of st) { const l = sampleOf(alts(a)[0]); const d = describe(l, modeOf(p)); if (!d || !d.text || /undefined|\\$\\d/.test(d.text)) out.push(modeOf(p) + ": " + l); } }
    return out; })()`));
  assert.deepEqual(miss, []);
});

test("descriptions: shortcuts expanded, your own values kept, do explained, interface names written properly", () => {
  const d = (l, m) => plain(describe(l, m));
  assert.match(d("sw mode acc", "config-if").text, /access port/i);
  assert.equal(d("host BRANCH9", "config").text, "The device is named BRANCH9, so the prompt reads BRANCH9#");
  assert.match(d("sh ip int br", "exec").text, /One line per interface/); assert.equal(d("sh ip int br", "exec").day, 7);
  assert.match(d("do sh ip ro", "config").text, /The routing table[\s\S]*do runs it without leaving config mode/);
  assert.match(d("int g0/0", "config").text, /Selects interface GigabitEthernet0\/0/);
  assert.match(d("switchport trunk encapsulation dot1q", "config-if").text, /802\.1Q/);
  assert.match(d("exit", "config-if").text, /back one level/); assert.match(d("end", "config-router").text, /privileged EXEC/);
  assert.match(d("ipconfig /all", "windows").text, /Windows/);
  assert.equal(describe("zzz nonsense", "config"), null, "no made up description for an unknown line");
});

/* ? help */
test("? help has a description for every option the lab knows", () => {
  const blank = plain(cli.run(`(() => { const out = [];
    const walk = (node, path) => { for (const k of Object.values(node.kids)) { if (k.kw && !descOf(k, path) && !/^[\\d,.*\\/:-]+$|\\.bin$|^-\\d/.test(k.kw)) out.push((path ? path + " " : "") + k.kw); walk(k, (path ? path + " " : "") + (k.kw || k.key)); } };
    for (const n of Object.values(IOSDB.modes)) walk(n, ""); return out; })()`));
  assert.deepEqual(blank, []);
  assert.deepEqual(plain(cli.run(`iosHelp(IOSDB, "config-if", "switchport trunk encapsulation ?").lines`)), ["  dot1q  Interface uses only 802.1q trunking encapsulation when trunking"]);
  assert.match(plain(cli.run(`iosHelp(IOSDB, "config", "do show ip ?").lines.join("\\n")`)), /route\s+\S/);
});

test("every read the output and find the fault drill explains its answer", () => {
  const miss = plain(cli.run(`ITEMS.filter(i => (i.kind === "output" || i.kind === "fault") && !(i.why && i.why.trim().length >= 40)).map(i => i.q || i.task)`));
  assert.deepEqual(miss, []);
});

/* the routing table holds the best route per prefix: a floating static stays out until the better route is gone */
test("floating static: kept out of show ip route while the primary is up, installed when the primary's interface goes down", () => {
  const lines = ["ip route 0.0.0.0 0.0.0.0 203.0.113.1", "ip route 0.0.0.0 0.0.0.0 203.0.113.5 210", "do show ip route", "interface g0/0", "shutdown", "do show ip route", "no shutdown"];
  const d = DEV.create("R1(config)#", lines);
  run(d, "config", lines[0]); run(d, "config", lines[1]);
  let t = text(d, "config", "do show ip route");
  assert.match(t, /S\*\s+0\.0\.0\.0\/0 \[1\/0\] via 203\.0\.113\.1/);
  assert.doesNotMatch(t, /\[210\/0\]/, "the backup is not installed while the primary exists");
  assert.doesNotMatch(t, /via 10\.0\.12\.2/, "your default replaces the simulator's example default");
  assert.match(t, /Gateway of last resort is 203\.0\.113\.1/);
  assert.match(t, /L\s+203\.0\.113\.2\/32/, "R1's own address on the link to its next hop");
  run(d, "config", "interface g0/0"); run(d, "config-if", "shutdown");
  t = text(d, "config-if", "do show ip route");
  assert.match(t, /S\*\s+0\.0\.0\.0\/0 \[210\/0\] via 203\.0\.113\.5/, "the floating route takes over");
  assert.doesNotMatch(t, /via 203\.0\.113\.1/);
  assert.match(t, /Gateway of last resort is 203\.0\.113\.5/);
  run(d, "config-if", "no shutdown");
  assert.match(text(d, "config-if", "do show ip route"), /\[1\/0\] via 203\.0\.113\.1/, "and steps back when the primary returns");
  // equal ADs are both installed (load sharing), as on a real router
  const e = DEV.create("R1(config)#", []);
  run(e, "config", "ip route 10.9.0.0 255.255.0.0 10.0.12.2"); run(e, "config", "ip route 10.9.0.0 255.255.0.0 10.0.12.3");
  assert.equal((text(e, "config", "do show ip route").match(/10\.9\.0\.0\/16/g) || []).length, 2);
  assert.match(plain(describe("ip route 0.0.0.0 0.0.0.0 203.0.113.5 210", "config")).text, /Floating static default route .* kept out of the routing table/);
});

/* a lab is several devices: each prompt's host keeps its own state, laid out as IOS lays it out */
const lab = (steps) => { const d = DEV.create(steps[0][0], steps.map(s => s[1]), steps.map(s => s[0])); return { d, go: (p, l) => plain(DEV.run(d, (p.match(/\(([a-z0-9-]+)\)#$/) || [, p.endsWith("#") ? "exec" : /^[A-Z]:/.test(p) ? "windows" : "user"])[1], l, p)).join("\n") }; };
test("each host in a lab is its own device, and a switch named ASW1 or DSW1 is a switch", () => {
  const { go } = lab([["R1(config)#", "hostname R1"], ["R2#", "show ip interface brief"], ["ASW1#", "show vlan brief"], ["C:\\>", "ping 192.168.1.1"]]);
  go("R1(config)#", "interface g0/2"); go("R1(config-if)#", "ip address 172.16.9.1 255.255.255.0");
  assert.match(go("R1#", "show ip interface brief"), /GigabitEthernet0\/2\s+172\.16\.9\.1/);
  assert.doesNotMatch(go("R2#", "show ip interface brief"), /172\.16\.9\.1/, "R2 does not see R1's address");
  assert.match(go("R2#", "show ip interface brief"), /GigabitEthernet0\/0\s+10\.0\.12\.2/);
  assert.match(go("ASW1#", "show vlan brief"), /^10\s+SALES/m, "ASW1 runs switch commands");
  assert.match(go("C:\\>", "ping 192.168.1.1"), /Reply from 192\.168\.1\.1: bytes=32 time=1ms TTL=255/, "the PC answers in Windows format");
});
test("a new router out of the box: every port shut and unaddressed, no routes", () => {
  const { go } = lab([["Router>", "enable"], ["Router#", "show ip interface brief"]]);
  const t = go("Router#", "show ip interface brief");
  assert.doesNotMatch(t, /\d+\.\d+\.\d+\.\d+/); assert.equal((t.match(/administratively down down/g) || []).length, 4);
  assert.match(go("Router#", "show ip route"), /Gateway of last resort is not set/);
});
test("interface range, VLAN names, SVIs and trunks follow the configuration", () => {
  const { go } = lab([["SW1(config)#", "vlan 30"], ["SW1(config-vlan)#", "name VOICE"], ["SW1(config-vlan)#", "vlan 40"], ["SW1(config)#", "interface range f0/9 - 10"], ["SW1(config-if-range)#", "shutdown"], ["SW1(config)#", "interface vlan 30"], ["SW1(config-if)#", "no shutdown"]]);
  go("SW1(config)#", "vlan 30"); go("SW1(config-vlan)#", "name VOICE"); go("SW1(config-vlan)#", "vlan 40");
  const v = go("SW1#", "show vlan brief");
  assert.match(v, /^30\s+VOICE\s+active/m); assert.match(v, /^40\s+VLAN0040\s+active/m, "name went to VLAN 30, not 40");
  go("SW1(config)#", "interface range f0/9 - 10"); const off = go("SW1(config-if-range)#", "shutdown");
  assert.match(off, /FastEthernet0\/9, changed state to administratively down/); assert.match(off, /FastEthernet0\/10, changed state to administratively down/);
  assert.match(go("SW1#", "show interfaces status"), /Fa0\/10\s+disabled/);
  go("SW1(config)#", "interface vlan 30");
  assert.match(go("SW1#", "show ip interface brief"), /Vlan30\s+unassigned\s+YES unset\s+administratively down down/, "a new SVI starts shut");
  go("SW1(config)#", "interface g0/1"); go("SW1(config-if)#", "switchport trunk allowed vlan 10,30,99");
  assert.match(go("SW1#", "show interfaces trunk"), /allowed and active in management domain\nGi0\/1\s+10,30\n/, "VLAN 99 does not exist, so it is not active");
});
test("ACLs, NAT and HSRP show what was configured", () => {
  const { go } = lab([["R1(config)#", "access-list 5 deny 10.1.1.0 0.0.0.255"], ["R1(config)#", "ip access-list extended WEB"], ["R1(config)#", "ip nat inside source static 10.0.0.11 100.0.0.1"], ["R1(config-if)#", "standby 1 ip 192.168.1.254"], ["R2(config)#", "interface g0/1"], ["R2(config-if)#", "ip address 192.168.1.2 255.255.255.0"], ["R2(config-if)#", "standby 1 ip 192.168.1.254"]]);
  go("R1(config)#", "access-list 5 deny 10.1.1.0 0.0.0.255"); go("R1(config)#", "access-list 5 permit any");
  go("R1(config)#", "ip access-list extended WEB"); go("R1(config-ext-nacl)#", "permit tcp any host 10.0.0.10 eq 80");
  assert.equal(go("R1#", "show access-lists"), "Standard IP access list 5\n    10 deny   10.1.1.0, wildcard bits 0.0.0.255\n    20 permit any\nExtended IP access list WEB\n    10 permit tcp any host 10.0.0.10 eq www");
  go("R1(config)#", "ip nat inside source static 10.0.0.11 100.0.0.1");
  assert.match(go("R1#", "show ip nat translations"), /---\s+100\.0\.0\.1\s+10\.0\.0\.11/);
  go("R1(config)#", "interface g0/1"); go("R1(config-if)#", "standby 1 priority 200"); go("R1(config-if)#", "standby 1 preempt");
  assert.match(go("R1(config-if)#", "standby 1 ip 192.168.1.254"), /Standby -> Active/, "alone in the group, R1 becomes active");
  // HSRP peers share the LAN: R2's G0/1 joins 192.168.1.0/24 before it can join the group
  go("R2(config)#", "interface g0/1"); go("R2(config-if)#", "ip address 192.168.1.2 255.255.255.0"); go("R2(config-if)#", "standby 1 ip 192.168.1.254");
  assert.match(go("R2#", "show standby brief"), /Gi0\/1\s+1\s+100\s+Standby 192\.168\.1\.1\s+local\s+192\.168\.1\.254/);
});
test("spanning tree elects the root among the lab's switches, and the loser of the third link blocks", () => {
  const { go } = lab([["SW1#", "show spanning-tree vlan 1"], ["SW2#", "show spanning-tree vlan 1"], ["SW3#", "show spanning-tree vlan 1"]]);
  assert.match(go("SW1#", "show spanning-tree vlan 1"), /This bridge is the root/);
  assert.match(go("SW3#", "show spanning-tree vlan 1"), /Gi0\/1\s+Root FWD[^]*Gi0\/2\s+Altn BLK/, "SW3 has the highest bridge ID, so it blocks toward SW2 (Gi0/2); its Gi0/1 goes to the root, SW1");
  assert.match(go("SW3#", "show spanning-tree vlan 1"), /Address\s+0019\.aa01\.0000/, "MACs in lower case, as IOS prints them");
});
test("routing table headers, route lookups and IPv6 addresses are written as IOS writes them", () => {
  const { go } = lab([["R1(config)#", "ip route 192.168.24.0 255.255.255.252 10.0.12.2"], ["R1#", "show ip route 192.168.4.1"]]);
  go("R1(config)#", "ip route 192.168.24.0 255.255.255.252 10.0.12.2");
  const rt = go("R1#", "show ip route");
  assert.match(rt, /192\.168\.24\.0\/30 is subnetted, 1 subnets\nS        192\.168\.24\.0 \[1\/0\] via 10\.0\.12\.2$/m, "one mask: the header gives it, the entry leaves it off");
  assert.match(rt, /Gateway of last resort is [\d.]+ to network 0\.0\.0\.0\n\n[SO]\*\S*\s+0\.0\.0\.0\/0 /, "the default route comes first");
  assert.match(rt, /variably subnetted[^\n]*\nC {8}10\.0\.12\.0\/24 is directly connected/, "several masks: each entry keeps its own");
  assert.match(go("R1#", "show ip route 192.168.4.1"), /Routing entry for 192\.168\.4\.0\/24\n  Known via "ospf 1", distance 110, metric 2, type intra area/);
  assert.match(go("R1#", "show ip route 172.31.9.9"), /% Network not in table/, "a default route does not count");
  go("R1(config)#", "interface g0/1"); go("R1(config-if)#", "ipv6 address 2001:0db8:0000:0001::1/64");
  assert.match(go("R1#", "show ipv6 interface brief"), /GigabitEthernet0\/1\s+\[up\/up\]\n    FE80::2D0:97FF:FE01:2\n    2001:DB8:0:1::1/);
});
test("copy keeps file names as typed and asks what IOS asks", () => {
  const { go } = lab([["R1#", "copy scp://admin@10.0.0.5/images/c2900-universalk9-mz.SPA.157-3.M8.bin flash:"]]);
  const t = go("R1#", "copy scp://admin@10.0.0.5/images/c2900-universalk9-mz.SPA.157-3.M8.bin flash:");
  assert.match(t, /^Destination filename \[c2900-universalk9-mz\.SPA\.157-3\.M8\.bin\]\? /); assert.match(t, /Password: /);
  assert.match(go("R1#", "show flash:"), /c2900-universalk9-mz\.SPA\.157-3\.M8\.bin/);
});
test("explanations: RIP version 2, a trunk's add keyword, and passive interfaces for any protocol", () => {
  assert.match(describe("version 2", "config-router").text, /RIP version 2/);
  assert.match(describe("switchport trunk allowed vlan add 40", "config-if").text, /^Adds VLAN\(s\) 40/);
  assert.doesNotMatch(describe("passive-interface g0/1", "config-router").text, /OSPF/);
  assert.match(describe("ip nat inside source list 1 pool P overload", "config").text, /^PAT with a pool/);
  assert.match(describe("boot system flash:c2900-universalk9-mz.SPA.155-3.M4a.bin", "config").text, /155-3\.M4a\.bin/);
});
test("? help describes an IPv4 value the way IOS does for that command", () => {
  const h = (m, l) => plain(cli.run(`iosHelp(IOSDB, ${JSON.stringify(m)}, ${JSON.stringify(l)})`)).lines.join("\n");
  assert.match(h("config-router", "network ?"), /A\.B\.C\.D\s+Network number$/m);
  assert.match(h("config-router", "network 10.0.12.0 ?"), /wild card bits/);
  assert.match(h("config", "ip route 10.0.0.0 255.0.0.0 ?"), /Forwarding router's address/);
  assert.match(h("config-if", "ip address 10.0.0.1 ?"), /IP subnet mask/);
  assert.match(h("config", "access-list 10 deny ?"), /A\.B\.C\.D\s+Address to match/);
  assert.match(h("config-if", "standby 1 ip ?"), /Virtual IP address/);
});

test("OSPF DR election does not preempt: a priority change counts at the next election, not at once", () => {
  const { go } = lab([["R1#", "show ip ospf neighbor"], ["R1(config)#", "interface g0/0"], ["R1(config-if)#", "ip ospf priority 100"]]);
  assert.match(go("R1#", "show ip ospf neighbor"), /2\.2\.2\.2\s+1\s+FULL\/DR/, "R2 starts as DR");
  go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "ip ospf priority 100");
  assert.match(go("R1#", "show ip ospf neighbor"), /FULL\/DR/, "R2 stays DR: no preemption");
  assert.match(go("R1#", "show ip ospf interface g0/0"), /State BDR, Priority 100/, "the new priority shows at once, the role does not change");
  go("R1#", "clear ip ospf process");
  assert.match(go("R1#", "show ip ospf neighbor"), /FULL\/BDR/, "after the process restarts, R1 (priority 100) is elected DR");
  assert.match(go("R1#", "show ip ospf interface g0/0"), /State DR, Priority 100/);
  // on a LAN with no OSPF neighbor there is no election to wait for
  go("R1(config)#", "interface g0/1"); go("R1(config-if)#", "ip ospf priority 255");
  assert.match(go("R1#", "show ip ospf interface g0/1"), /State DR, Priority 255/);
});

test("with both routers in a session, OSPF routes come from the neighbor's real configuration", () => {
  const { go } = lab([["R1(config)#", "interface g0/2"], ["R2#", "show ip route ospf"]]);
  // R1's LAN (192.168.1.0/24) is what R2 learns; passive still advertises it
  go("R1(config)#", "router ospf 1"); go("R1(config-router)#", "passive-interface g0/1");
  let t = go("R2#", "show ip route ospf");
  assert.match(t, /^O\s+192\.168\.1\.0\/24 \[110\/2\] via 10\.0\.12\.1/m);
  assert.match(t, /10\.0\.0\.0\/8 is variably subnetted, 3 subnets, 2 masks/, "the header counts the whole classful network, not just the OSPF lines");
  // a default route is advertised only if R1 has one installed: a next hop R1 can reach
  go("R1(config)#", "no ip route 0.0.0.0 0.0.0.0 10.0.12.2"); go("R2(config)#", "no ip route 0.0.0.0 0.0.0.0 10.0.12.1");
  go("R1(config)#", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"); go("R1(config)#", "router ospf 1"); go("R1(config-router)#", "default-information originate");
  assert.doesNotMatch(go("R2#", "show ip route ospf"), /O\*E2/, "203.0.113.1 is not reachable from R1, so its static default is not installed");
  go("R1(config)#", "interface g0/2"); go("R1(config-if)#", "ip address 203.0.113.2 255.255.255.252"); go("R1(config-if)#", "no shutdown");
  t = go("R2#", "show ip route ospf");
  assert.match(t, /Gateway of last resort is 10\.0\.12\.1 to network 0\.0\.0\.0\n\nO\*E2  0\.0\.0\.0\/0 \[110\/1\] via 10\.0\.12\.1/);
});

test("show ipv6 route: a floating static stays out of the table, entries in address order, the whole table counted", () => {
  const { go } = lab([["R1(config)#", "ipv6 route 2001:db8:6::/64 2001:db8:0:12::2"]]);
  go("R1(config)#", "ipv6 route 2001:db8:6::/64 2001:db8:0:12::2"); go("R1(config)#", "ipv6 route 2001:db8:6::/64 g0/1 fe80::3 200");
  go("R1(config)#", "ipv6 route 2001:db8:5::10/128 2001:db8:0:12::2");
  const t = go("R1#", "show ipv6 route static"), all = go("R1#", "show ipv6 route");
  assert.equal((t.match(/^S\s+2001:DB8:6::\/64/gm) || []).length, 1, "only the AD 1 route is installed");
  assert.doesNotMatch(t, /FE80::3/, "the AD 200 route waits");
  assert.ok(t.indexOf("2001:DB8:5::10/128") < t.indexOf("2001:DB8:6::/64"), "address order");
  assert.equal(+t.match(/(\d+) entries/)[1], (all.match(/^\S+\s+\S+\/\d+ \[/gm) || []).length, "the count is the whole table's");
  assert.match(go("R1#", "show running-config"), /ipv6 route 2001:DB8:6::\/64 GigabitEthernet0\/1 FE80::3 200/i, "the AD is kept in the configuration");
});

test("show access-lists NAME lists only that ACL; a switch reports a switch software version", () => {
  const { go } = lab([["R1(config)#", "access-list 10 deny host 10.1.1.5"], ["SW1#", "show version"]]);
  go("R1(config)#", "access-list 10 deny host 10.1.1.5"); go("R1(config)#", "access-list 10 permit any");
  const t = go("R1#", "show access-lists 10");
  assert.equal(t, "Standard IP access list 10\n    10 deny   10.1.1.5\n    20 permit any");
  assert.equal(go("R1#", "show ip access-lists 10"), t);
  assert.equal(go("R1#", "show access-lists 99"), "", "an ACL that does not exist prints nothing");
  assert.match(go("SW1#", "show version"), /C2960 Software \(C2960-LANBASEK9-M\), Version 15\.0\(2\)SE11/);
  assert.doesNotMatch(go("SW1#", "show cdp neighbors detail"), /15\.2\(4\)M5/, "a 2960 neighbor does not report a router release");
});

test("the PC's nslookup asks its own DNS server, and a missing name is NXDOMAIN, matching ping", () => {
  const { go } = lab([["C:\\>", "nslookup www.example.com"]]);
  assert.match(go("C:\\>", "ipconfig /all"), /DNS Servers[ .]*: 8\.8\.8\.8/);
  assert.match(go("C:\\>", "nslookup www.example.com"), /^Server:  dns\.google\nAddress:  8\.8\.8\.8\n\nNon-authoritative answer:\nName:    www\.example\.com\nAddress:  93\.184\.216\.34$/);
  assert.match(go("C:\\>", "nslookup wwww.example.com"), /can't find wwww\.example\.com: Non-existent domain/);
  assert.match(go("C:\\>", "ping wwww.example.com"), /could not find host/, "ping agrees with nslookup");
  assert.match(go("C:\\>", "ping www.example.com"), /Pinging www\.example\.com \[93\.184\.216\.34\]/);
  assert.match(go("C:\\>", "nslookup -type=mx example.com"), /mail exchanger = mail\.example\.com/);
  assert.match(go("C:\\>", "nslookup 203.0.113.25"), /Name:    mail\.example\.com/, "a PTR answer");
  assert.match(go("C:\\>", "nslookup 10.9.9.9"), /can't find 9\.9\.9\.10\.in-addr\.arpa/, "no PTR record");
});

test("ip domain lookup is not a domain name; SNMP and logging show in the running config; PAT counts its hits", () => {
  const { go } = lab([["R1(config)#", "ip domain lookup"], ["R1(config)#", "snmp-server community Ops ro"], ["R1(config)#", "access-list 1 permit 192.168.1.0 0.0.0.255"], ["C:\\>", "ping 8.8.8.8"]]);
  go("R1(config)#", "ip domain lookup");
  assert.match(go("R1#", "show hosts"), /^Default domain is lab\.local/);
  go("R1(config)#", "snmp-server community Ops ro"); go("R1(config)#", "snmp-server community Ops rw"); go("R1(config)#", "snmp-server host 10.0.0.9 version 2c Ops");
  go("R1(config)#", "logging host 10.0.0.50"); go("R1(config)#", "logging trap 4");
  let run = go("R1#", "show running-config");
  assert.match(run, /^snmp-server community Ops RW$/m, "a second community line replaces the first");
  assert.doesNotMatch(run, /community Ops RO/);
  assert.match(run, /^logging trap warnings\nlogging host 10\.0\.0\.50\nsnmp-server community Ops RW\nsnmp-server host 10\.0\.0\.9 version 2c Ops$/m);
  go("R1(config)#", "no snmp-server community Ops");
  assert.doesNotMatch(go("R1#", "show running-config"), /community Ops/);
  go("R1(config)#", "access-list 1 permit 192.168.1.0 0.0.0.255"); go("R1(config)#", "interface g0/1"); go("R1(config-if)#", "ip nat inside");
  go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "ip nat outside"); go("R1(config)#", "ip nat inside source list 1 interface g0/0 overload");
  go("C:\\>", "ping 8.8.8.8");
  assert.match(go("R1#", "show ip nat statistics"), /Total active translations: 1 \(0 static, 1 dynamic; 1 extended\)[\s\S]*Hits: 7  Misses: 1/);
});

test("show from a config mode is rejected at its first letter; do runs it", () => {
  const { go } = lab([["R1(config)#", "do show ip interface brief"]]);
  const t = go("R1(config)#", "show running-config");
  assert.match(t, /^ {11}\^\n% Invalid input detected at '\^' marker\./, "the caret sits under the s of show");
  assert.match(go("R1(config)#", "do show ip interface brief"), /^Interface\s+IP-Address/);
});

test("enable secret is a type 5 hash on IOS 15.2; enable password shows, as type 7 once encrypted; filters are regexes", () => {
  const { go } = lab([["R1(config)#", "enable password cisco"]]);
  go("R1(config)#", "enable password cisco"); go("R1(config)#", "enable secret ccna");
  assert.match(go("R1#", "show running-config | include enable"), /^enable secret 5 \$1\$\S{4}\$\S{22}\nenable password cisco$/);
  go("R1(config)#", "service password-encryption");
  assert.match(go("R1#", "show running-config | include enable|service"), /service password-encryption[\s\S]*enable password 7 0822455D0A16/, "type 7 of cisco, as Cisco documents it");
  assert.match(go("R1#", "show version"), /^3 Gigabit Ethernet interfaces\n1 Serial interface$/m);
});

test("a router's first ping to a LAN host waits for ARP; an absent host stays Incomplete; show arp is in address order", () => {
  const { go } = lab([["R1#", "ping 192.168.1.11"]]);
  assert.match(go("R1#", "ping 192.168.1.11"), /^\.!!!!\nSuccess rate is 80 percent \(4\/5\)/m);
  assert.match(go("R1#", "ping 192.168.1.11"), /^!!!!!\nSuccess rate is 100 percent/m);
  assert.match(go("R1#", "ping 192.168.1.50"), /^\.\.\.\.\.\nSuccess rate is 0 percent \(0\/5\)/m);
  const arp = go("R1#", "show arp").split("\n").slice(1);
  assert.match(arp.join("\n"), /192\.168\.1\.11 +0 +0050\.7966\.6811  ARPA   GigabitEthernet0\/1/, "the MAC matches the DHCP client ID for .11");
  assert.match(arp.join("\n"), /192\.168\.1\.50 +0 +Incomplete +ARPA$/m);
  const ips = arp.map(l => l.split(/\s+/)[1].split(".").reduce((a, o) => a * 256 + +o, 0));
  assert.deepEqual(ips, [...ips].sort((a, b) => a - b));
  assert.match(go("R1#", "ping 10.0.12.2"), /!!!!!/, "point to point peers and routes are unchanged");
});

test("a description is kept exactly as typed; one port's status row; no optics on copper ports", () => {
  const { go } = lab([["R1(config-if)#", "description ## to R2 G0/0 ##"], ["SW1#", "show interfaces fa0/1 status"]]);
  go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "description ## to R2 G0/0 ##");
  assert.match(go("R1#", "show interfaces description"), /^Gi0\/0 +up +up +## to R2 G0\/0 ##$/m);
  assert.match(go("R1#", "show running-config"), /^ description ## to R2 G0\/0 ##$/m);
  assert.equal(go("SW1#", "show interfaces fa0/1 status").split("\n").length, 2);
  assert.equal(go("SW1#", "show interfaces transceiver"), "");
});

test("static routes out an exit interface install as directly connected; show ip route connected lists C and L", () => {
  const { go } = lab([["R1(config)#", "ip route 10.8.0.0 255.255.0.0 g0/0"]]);
  go("R1(config)#", "ip route 10.8.0.0 255.255.0.0 g0/0"); go("R1(config)#", "ip route 10.7.0.0 255.255.0.0 g0/0 10.0.12.2");
  const t = go("R1#", "show ip route static");
  assert.match(t, /^S +10\.8\.0\.0\/16 is directly connected, GigabitEthernet0\/0$/m);
  assert.match(t, /^S +10\.7\.0\.0\/16 \[1\/0\] via 10\.0\.12\.2, GigabitEthernet0\/0$/m);
  assert.match(go("R1#", "show ip route 10.8.1.1"), /\* directly connected, via GigabitEthernet0\/0/);
  assert.match(go("R1#", "show running-config"), /^ip route 10\.8\.0\.0 255\.255\.0\.0 GigabitEthernet0\/0$/m);
  go("R1(config)#", "no ip route 10.8.0.0 255.255.0.0 g0/0");
  assert.doesNotMatch(go("R1#", "show ip route static"), /10\.8\.0\.0/);
  const c = go("R1#", "show ip route connected");
  assert.match(c, /^C +10\.0\.12\.0\/24 is directly connected/m);
  assert.doesNotMatch(c, /^[SO] /m);
});

test("no vlan: ports go inactive; VLAN 1 cannot be deleted", () => {
  const { go } = lab([["SW1(config)#", "vlan 30"], ["SW1(config-if)#", "switchport access vlan 30"]]);
  go("SW1(config)#", "vlan 30"); go("SW1(config)#", "interface fa0/7"); go("SW1(config-if)#", "switchport access vlan 30");
  go("SW1(config)#", "no vlan 30");
  assert.doesNotMatch(go("SW1#", "show vlan brief"), /^30 /m);
  assert.match(go("SW1#", "show interfaces fa0/7 status"), /^Fa0\/7 +inactive +30 /m);
  assert.match(go("SW1#", "show interfaces fa0/7 switchport"), /Access Mode VLAN: 30 \(Inactive\)/);
  assert.match(go("SW1(config)#", "no vlan 1"), /Default VLAN 1 may not be deleted/);
});

test("trunks: native mismatch logged by CDP; 2960 rejects encapsulation under its first letter; filters keep the typed pattern", () => {
  // a lab whose own lines use switchport trunk encapsulation is modeled as a 3560, which needs it: keep it out to get a 2960
  const { go } = lab([["SW1(config-if)#", "switchport trunk native vlan 99"]]);
  go("SW1(config)#", "interface g0/1");
  assert.match(go("SW1(config-if)#", "switchport trunk native vlan 99"), /%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet0\/1 \(99\), with SW2 GigabitEthernet0\/1 \(1\)\./);
  assert.match(go("SW1#", "show version"), /C2960/);
  const e = go("SW1(config-if)#", "switchport trunk encapsulation dot1q").split("\n")[0];
  assert.equal(e.indexOf("^"), "SW1(config-if)#switchport trunk ".length);
  assert.match(go("SW1(config-if)#", "do show interfaces trunk | include Gi0/1"), /^Gi0\/1 +on +802\.1q/m, "Gi0/1 in the pattern is not expanded");
});

test("subinterfaces are listed right after their parent", () => {
  const { go } = lab([["R1(config-subif)#", "encapsulation dot1q 10"]]);
  go("R1(config)#", "interface g0/2.20"); go("R1(config-subif)#", "encapsulation dot1q 20"); go("R1(config-subif)#", "ip address 10.10.20.1 255.255.255.0");
  go("R1(config)#", "interface g0/2.10"); go("R1(config-subif)#", "encapsulation dot1q 10"); go("R1(config-subif)#", "ip address 10.10.10.1 255.255.255.0");
  const names = go("R1#", "show ip interface brief").split("\n").slice(1).map(l => l.split(/\s+/)[0]);
  assert.deepEqual(names, ["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2", "GigabitEthernet0/2.10", "GigabitEthernet0/2.20", "Serial0/0/0"]);
});

test("DTP is worked out from both ends", () => {
  const run = (sw2, sw1) => { const { go } = lab([["SW2(config-if)#", sw2], ["SW1(config-if)#", sw1]]);
    go("SW2(config)#", "interface g0/1"); go("SW2(config-if)#", sw2); go("SW1(config)#", "interface g0/1"); go("SW1(config-if)#", sw1);
    return go("SW1#", "show interfaces g0/1 switchport").match(/Operational Mode: (.*)/)[1]; };
  assert.equal(run("switchport mode dynamic auto", "switchport mode dynamic auto"), "static access", "auto with auto never trunks");
  assert.equal(run("switchport mode dynamic desirable", "switchport mode dynamic auto"), "trunk");
  assert.equal(run("switchport mode trunk", "switchport mode dynamic auto"), "trunk");
  assert.equal(run("switchport mode access", "switchport mode dynamic desirable"), "static access");
  const { go } = lab([["SW1(config-if)#", "switchport mode dynamic auto"]]);
  go("SW1(config)#", "interface g0/2"); go("SW1(config-if)#", "switchport mode dynamic auto");
  assert.match(go("SW1#", "show interfaces g0/2 switchport"), /Operational Mode: down/, "no cable, no operational mode");
});

test("BPDU guard err disables only a port that hears BPDUs, with IOS's messages; recovery needs the cause gone", () => {
  const { go } = lab([["SW1(config-if)#", "spanning-tree bpduguard enable"]]);
  assert.equal(go("SW1#", "show interfaces status err-disabled"), "Port      Name               Status       Reason               Err-disabled Vlans", "nothing err disabled: just the heading");
  go("SW1(config)#", "interface fa0/5"); assert.equal(go("SW1(config-if)#", "spanning-tree bpduguard enable"), "", "a PC sends no BPDUs");
  go("SW1(config)#", "interface g0/1");
  const t = go("SW1(config-if)#", "spanning-tree bpduguard enable");
  assert.match(t, /%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port Gi0\/1 with BPDU Guard enabled\. Disabling port\.[\s\S]*%PM-4-ERR_DISABLE: bpduguard error detected on Gi0\/1, putting Gi0\/1 in err-disable state/);
  assert.match(go("SW1#", "show interfaces status err-disabled"), /^Gi0\/1 +uplink to SW2 +err-disabled bpduguard$/m);
  go("SW1(config-if)#", "shutdown"); assert.match(go("SW1(config-if)#", "no shutdown"), /BLOCK_BPDUGUARD/, "BPDUs still arrive: err disabled again");
  go("SW1(config-if)#", "no spanning-tree bpduguard enable"); go("SW1(config-if)#", "shutdown"); go("SW1(config-if)#", "no shutdown");
  assert.match(go("SW1#", "show interfaces status"), /^Gi0\/1 +uplink to SW2 +connected/m);
});

test("STP: priority in steps of 4096; root guard blocks a superior BPDU as ROOT_Inc; the summary as IOS 15.0 prints it", () => {
  const { go } = lab([["SW1(config)#", "spanning-tree vlan 10 root primary"], ["SW2#", "show spanning-tree"], ["SW3#", "show spanning-tree"]]);
  assert.match(go("SW1(config)#", "spanning-tree vlan 20 priority 5000"), /^% Bridge Priority must be in increments of 4096\./);
  go("SW1(config)#", "spanning-tree vlan 10 root primary"); go("SW1(config)#", "interface g0/1"); go("SW1(config-if)#", "spanning-tree guard root");
  go("SW2(config)#", "spanning-tree vlan 10 priority 0");
  const t = go("SW1#", "show spanning-tree vlan 10");
  assert.match(t, /This bridge is the root/);
  assert.match(t, /^Gi0\/1 +Desg BKN\*4 +128\.25 +P2p \*ROOT_Inc$/m);
  const sm = go("SW1#", "show spanning-tree summary").split("\n");
  assert.deepEqual(sm.slice(2, 11).map(l => l.split(/ +is /)[0]), ["Extended system ID", "Portfast Default", "PortFast BPDU Guard Default", "Portfast BPDU Filter Default", "Loopguard Default", "EtherChannel misconfig guard", "UplinkFast", "BackboneFast", "Configured Pathcost method used"]);
  assert.match(sm[sm.length - 1], /^\d+ vlans +\d+ +0 +0 +\d+ +\d+$/, "a totals row");
});

test("EtherChannel: each member's flag comes from both ends' modes and the member's own settings", () => {
  // SW2 is in the lab only when its end is set; without it, the far end is assumed to match
  const sum = (sw2mode, extra) => { const { go } = lab([...(sw2mode ? [["SW2(config-if-range)#", "channel-group 1 mode " + sw2mode]] : []), ["SW1(config-if-range)#", "channel-group 1 mode active"]]);
    if (sw2mode) { go("SW2(config)#", "interface range g0/1 - 2"); go("SW2(config-if-range)#", "channel-group 1 mode " + sw2mode); go("SW2(config-if-range)#", "interface port-channel 1"); go("SW2(config-if)#", "switchport mode trunk"); }
    go("SW1(config)#", "interface range g0/1 - 2"); go("SW1(config-if-range)#", "channel-group 1 mode " + (extra && extra.mine || "active")); go("SW1(config-if-range)#", "interface port-channel 1"); go("SW1(config-if)#", "switchport mode trunk");
    if (extra && extra.after) for (const [p, l] of extra.after) go(p, l);
    return go("SW1#", "show etherchannel summary").split("\n").pop(); };
  assert.match(sum(null), /Po1\(SU\) +LACP +Gi0\/1\(P\) +Gi0\/2\(P\)/);
  assert.match(sum("passive", { mine: "passive" }), /Po1\(SD\) +LACP +Gi0\/1\(I\) +Gi0\/2\(I\)/, "passive with passive never bundles");
  assert.match(sum("desirable"), /Po1\(SD\) +LACP +Gi0\/1\(I\) +Gi0\/2\(I\)/, "LACP against PAgP");
  assert.match(sum(null, { after: [["SW1(config)#", "interface g0/2"], ["SW1(config-if)#", "speed 100"]] }), /Gi0\/1\(P\) +Gi0\/2\(s\)/, "a member that does not match is suspended");
});

test("show running-config interface; a lab that routes on a switch gets a Layer 3 switch", () => {
  const { go } = lab([["SW1(config)#", "ip routing"], ["SW1(config-if)#", "no switchport"]]);
  go("SW1(config)#", "interface g0/2"); go("SW1(config-if)#", "no switchport"); go("SW1(config-if)#", "ip address 10.0.99.2 255.255.255.252");
  assert.match(go("SW1#", "show running-config interface g0/2"), /^Building configuration\.\.\.\n\nCurrent configuration : \d+ bytes\n!\ninterface GigabitEthernet0\/2\n no switchport\n ip address 10\.0\.99\.2 255\.255\.255\.252\nend$/);
  assert.match(go("SW1#", "show version"), /C3560/);
});

test("port security: sticky MACs are written to the config; a violation follows the mode; no shutdown only helps once fixed", () => {
  const { go } = lab([["SW1(config-if)#", "switchport port-security"]]);
  go("SW1(config)#", "interface fa0/5"); go("SW1(config-if)#", "switchport mode access"); go("SW1(config-if)#", "switchport port-security"); go("SW1(config-if)#", "switchport port-security mac-address sticky");
  assert.match(go("SW1#", "show running-config interface fa0/5"), / switchport port-security mac-address sticky\n switchport port-security mac-address sticky 0050\.7966\.6805\n/);
  go("SW1(config)#", "interface fa0/1"); go("SW1(config-if)#", "switchport mode access"); go("SW1(config-if)#", "switchport port-security mac-address 0050.7966.6899");
  const t = go("SW1(config-if)#", "switchport port-security");
  assert.match(t, /%PM-4-ERR_DISABLE: psecure-violation error detected on Fa0\/1[\s\S]*%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address 0050\.7966\.6801 on port FastEthernet0\/1\./);
  const times = t.split("\n").map(l => l.match(/(\d\d:\d\d:\d\d\.\d+)/)[1]); assert.deepEqual(times, [...times].sort(), "the messages are in time order");
  assert.match(go("SW1#", "show port-security interface fa0/1"), /Port Status +: Secure-shutdown[\s\S]*Security Violation Count +: 1/);
  go("SW1(config-if)#", "shutdown"); assert.match(go("SW1(config-if)#", "no shutdown"), /PSECURE_VIOLATION/, "still the wrong MAC: err disabled again");
  go("SW1(config)#", "interface fa0/2"); go("SW1(config-if)#", "switchport mode access"); go("SW1(config-if)#", "switchport port-security violation restrict"); go("SW1(config-if)#", "switchport port-security mac-address 0050.7966.6899");
  go("SW1(config-if)#", "switchport port-security");
  assert.match(go("SW1#", "show port-security interface fa0/2"), /Port Status +: Secure-up[\s\S]*Violation Mode +: Restrict[\s\S]*Security Violation Count +: 1/);
});

test("AAA method lists and server blocks are kept in the running config", () => {
  const { go } = lab([["R1(config)#", "aaa new-model"]]);
  go("R1(config)#", "aaa new-model"); go("R1(config)#", "tacacs server TAC1"); go("R1(config-server-tacacs)#", "address ipv4 10.0.0.5"); go("R1(config-server-tacacs)#", "key Cisco123");
  go("R1(config)#", "aaa authentication login default group tacacs+ local");
  const run = go("R1#", "show running-config");
  assert.match(run, /^aaa new-model\n!\naaa authentication login default group tacacs\+ local\n!\naaa session-id common$/m);
  assert.match(run, /^tacacs server TAC1\n address ipv4 10\.0\.0\.5\n key Cisco123$/m);
});

test("DAI, DHCP snooping, storm control, RA guard and SPAN show what was configured, in IOS's layouts", () => {
  const { go } = lab([["SW1(config)#", "ip arp inspection vlan 10"], ["SW1(config)#", "ip dhcp snooping"]]);
  go("SW1(config)#", "ip arp inspection vlan 10"); go("SW1(config)#", "interface g0/1"); go("SW1(config-if)#", "ip arp inspection trust"); go("SW1(config-if)#", "ip dhcp snooping trust");
  const v = go("SW1#", "show ip arp inspection vlan 10");
  assert.match(v, / Vlan +ACL Logging +DHCP Logging +Probe Logging/); assert.doesNotMatch(v, /Forwarded/, "the counters belong to show ip arp inspection statistics");
  assert.match(go("SW1#", "show ip arp inspection interfaces"), /^ Gi0\/1 +Trusted +None +N\/A$/m);
  go("SW1(config)#", "ip dhcp snooping"); go("SW1(config)#", "ip dhcp snooping vlan 10");
  assert.match(go("SW1#", "show ip dhcp snooping"), /DHCP snooping is operational on following VLANs:\n10[\s\S]*Verification of hwaddr field is enabled[\s\S]*GigabitEthernet0\/1 +yes +yes +unlimited/);
  go("SW1(config)#", "interface fa0/5"); go("SW1(config-if)#", "storm-control broadcast level 5 3");
  assert.match(go("SW1#", "show storm-control fa0/5"), /^Fa0\/5 +Forwarding +5\.00% +3\.00% +0\.00%$/m);
  assert.match(go("SW1#", "show running-config interface fa0/5"), / storm-control broadcast level 5\.00 3\.00/);
  go("SW1(config)#", "ipv6 nd raguard policy HOSTS"); go("SW1(config-nd-raguard)#", "device-role host"); go("SW1(config)#", "interface fa0/5"); go("SW1(config-if)#", "ipv6 nd raguard attach-policy HOSTS");
  assert.match(go("SW1#", "show ipv6 nd raguard policy HOSTS"), /device-role host[\s\S]*^Fa0\/5 +PORT +HOSTS +RA guard/m);
  go("SW1(config)#", "monitor session 1 source interface fa0/1"); go("SW1(config)#", "monitor session 1 destination interface fa0/24");
  assert.match(go("SW1#", "show monitor session 1"), /Both +: Fa0\/1\nDestination Ports +: Fa0\/24/);
});

test("PoE: the 24TT-L has none; a PoE lab gets the 24PC-L, whose budget adds up and whose phone power never cuts off", () => {
  const plain2960 = lab([["SW1#", "show vlan brief"]]);
  assert.match(plain2960.go("SW1#", "show power inline"), /^ {9}\^\n% Invalid input detected/);
  plain2960.go("SW1(config)#", "interface fa0/1"); assert.match(plain2960.go("SW1(config-if)#", "power inline never"), /Invalid input/);
  assert.match(plain2960.go("SW1#", "show version"), /WS-C2960-24TT-L/);
  const { go } = lab([["SW1#", "show power inline"]]);
  assert.match(go("SW1#", "show version"), /WS-C2960-24PC-L/);
  const t = go("SW1#", "show power inline");
  assert.match(t, /^Available:370\.0\(w\)  Used:6\.3\(w\)  Remaining:363\.7\(w\)$/m, "Used is what the ports draw");
  assert.equal((t.match(/^Fa0\/\d+ /gm) || []).length, 24, "every PoE port is listed");
  go("SW1(config)#", "interface fa0/1");
  assert.match(go("SW1(config-if)#", "power inline never"), /Interface FastEthernet0\/1, changed state to down/);
  assert.match(go("SW1#", "show power inline"), /Used:0\.0\(w\)[\s\S]*^Fa0\/1 +off +off +0\.0/m);
  assert.match(go("SW1#", "show interfaces status"), /^Fa0\/1 .*notconnect/m, "the phone, and the PC behind it, lost the link");
  assert.match(go("SW1#", "show running-config interface fa0/1"), / power inline never/);
  assert.match(go("SW1(config-if)#", "power inline auto"), /%ILPOWER-7-DETECT: Interface Fa0\/1: Power Device detected: Cisco PD\n.*%ILPOWER-5-POWER_GRANTED: Interface Fa0\/1: Power granted/);
  assert.match(lab([["R1#", "show power inline"]]).go("R1#", "show power inline"), /switch command/, "a router has none");
});

test("OSPF hello timers are compared with the neighbor's real settings; debug ip ospf hello shows both, R and C", () => {
  const { go } = lab([["R1(config-if)#", "ip ospf hello-interval 5"], ["R2#", "show ip ospf neighbor"]]);
  go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "ip ospf hello-interval 5");
  assert.equal(go("R1#", "show ip ospf neighbor"), "", "no neighbor: IOS prints nothing, not an empty heading");
  assert.match(go("R1#", "show ip ospf interface g0/0"), /Hello 5, Dead 20/, "the dead timer follows the hello, four times it");
  assert.match(go("R2#", "show ip ospf interface g0/0"), /Hello 10, Dead 40/);
  const dbg = go("R1#", "debug ip ospf hello");
  assert.match(dbg, /^OSPF hello debugging is on/);
  assert.match(dbg, /OSPF-1 HELLO Gi0\/0: Mismatched hello parameters from 10\.0\.12\.2\n.*OSPF-1 HELLO Gi0\/0: Dead R 40 C 20, Hello R 10 C 5 Mask R 255\.255\.255\.0 C 255\.255\.255\.0$/m);
  assert.equal(go("R1#", "undebug all"), "All possible debugging has been turned off");
  // the same change on R2: the timers agree again, and so do the routers
  go("R2(config)#", "interface g0/0"); go("R2(config-if)#", "ip ospf hello-interval 5");
  assert.match(go("R1#", "show ip ospf neighbor"), /^2\.2\.2\.2 +1 +FULL/m);
  assert.doesNotMatch(go("R1#", "debug ip ospf hello"), /Mismatched/);
});

test("the far end counts: what R2 or SW2 does changes what R1 or SW1 sees, as on real devices", () => {
  const two = () => lab([["R1#", "show ip ospf neighbor"], ["R2#", "show ip ospf neighbor"]]);
  const full = go => /^2\.2\.2\.2 +1 +FULL/m.test(go("R1#", "show ip ospf neighbor"));
  // a command's own output, without the log lines waiting on that console (they print before it)
  const q = s => s.split("\n").filter(l => !/^\*\w{3} \d+ [\d:.]+: %/.test(l)).join("\n");
  let { go } = two(); assert.ok(full(go), "both ends as seeded: FULL");
  ({ go } = two()); go("R2(config)#", "interface g0/0"); assert.match(go("R2(config-if)#", "ip ospf 1 area 1"), /FULL to DOWN/); assert.equal(q(go("R1#", "show ip ospf neighbor")), "", "area mismatch");
  ({ go } = two()); go("R2(config)#", "no router ospf 1"); assert.equal(q(go("R1#", "show ip ospf neighbor")), "", "no OSPF on R2");
  ({ go } = two()); go("R2(config)#", "router ospf 1"); go("R2(config-router)#", "passive-interface g0/0"); assert.equal(q(go("R1#", "show ip ospf neighbor")), "", "R2 passive");
  ({ go } = two()); go("R2(config)#", "interface g0/0"); go("R2(config-if)#", "shutdown");
  assert.match(go("R1#", "show ip interface brief"), /^GigabitEthernet0\/0 +10\.0\.12\.1 +YES manual down +down$/m, "the far end shut: this end's link is down");
  assert.match(go("R1#", "ping 10.0.12.2"), /\.\.\.\.\.\nSuccess rate is 0 percent/); assert.doesNotMatch(go("R1#", "show cdp neighbors"), /^R2 /m);
  ({ go } = two()); go("R2(config)#", "router ospf 1"); go("R2(config-router)#", "router-id 1.1.1.1");
  assert.ok(full(go), "a new router ID waits for the restart: until then R2 is still 2.2.2.2");
  assert.match(go("R2#", "clear ip ospf process"), /%OSPF-4-DUP_RTRID_NBR: OSPF detected duplicate router-id 1\.1\.1\.1 from 10\.0\.12\.1 on interface GigabitEthernet0\/0/);
  assert.equal(q(go("R1#", "show ip ospf neighbor")), "");
  ({ go } = two()); go("R2(config)#", "interface g0/0"); go("R2(config-if)#", "ip mtu 1400");
  assert.ok(full(go), "an MTU changed under a FULL adjacency is not checked until it forms again");
  go("R2#", "clear ip ospf process");
  assert.match(go("R1#", "show ip ospf neighbor"), /^2\.2\.2\.2 +1 +EXCHANGE\/DR/m, "the larger MTU end: EXCHANGE");
  assert.match(go("R2#", "show ip ospf neighbor"), /^1\.1\.1\.1 +1 +EXSTART\/BDR/m, "the smaller: EXSTART");
  assert.match(go("R2#", "show ip ospf interface g0/0"), /Router ID 2\.2\.2\.2/, "the router ID survives the restart (it is configured)");
  ({ go } = two()); go("R2(config)#", "no cdp run"); assert.doesNotMatch(go("R1#", "show cdp neighbors"), /^R2 /m, "CDP off at the far end");
  ({ go } = two()); go("R2(config)#", "access-list 101 deny icmp any any"); go("R2(config)#", "access-list 101 permit ip any any"); go("R2(config)#", "interface g0/0"); go("R2(config-if)#", "ip access-group 101 in");
  assert.match(go("R1#", "ping 10.2.2.80"), /^U\.U\.U\nSuccess rate is 0 percent/m, "R2's ACL denies the ping: U");
  const sw = lab([["SW1#", "show cdp neighbors"], ["SW2#", "show cdp neighbors"]]);
  sw.go("SW1(config)#", "lldp run"); assert.match(sw.go("SW1#", "show lldp neighbors"), /Total entries displayed: 0/, "LLDP off on SW2: no neighbor");
  sw.go("SW2(config)#", "lldp run"); assert.match(sw.go("SW1#", "show lldp neighbors"), /^SW2 /m);
  sw.go("SW2(config)#", "interface g0/1"); sw.go("SW2(config-if)#", "shutdown");
  assert.match(sw.go("SW1#", "show interfaces status"), /^Gi0\/1 +uplink to SW2 +notconnect/m);
});

test("every CLI lab lab, build and typing drill: its model answer, typed into the simulator, prints no IOS error", () => {
  const c2 = load("cli-lab", ["core.js", "match.js", "devsim.js", "drills.js"]);
  const res = JSON.parse(c2.run(`(() => {
    const alts = a => String(a).split(/ \\| (?!(?:include|exclude|section|begin|count|i|e|s|b|inc|exc|sec|beg)\\b)/).map(s => s.trim());
    const modeOf = p => /^[A-Z]:\\\\>$/.test(p) ? "windows" : /\\$\\s*$/.test(p) ? "linux" : (p.match(/\\(([a-z0-9-]+)\\)#$/) || [, p.endsWith("#") ? "exec" : "user"])[1];
    const ERR = /^%\\s*(Invalid input|Incomplete command|Ambiguous command|Unknown command|Unrecognized)|this lab does not model/m;
    const out = []; let steps = 0;
    for (const it of ITEMS) {
      const s = it.s ? it.s.map(x => [x[0], alts(x[1])[0]]) : it.kind === "type" && it.p && it.ans && !/[A-Z]{2,}/.test(alts(it.ans)[0]) ? [[it.p, alts(it.ans)[0]]] : null;
      if (!s) continue;
      const d = DEV.create(s[0][0], s.map(x => x[1]), s.map(x => x[0]));
      for (const [p, l] of s) { steps++; const o = DEV.run(d, modeOf(p), l, p).map(x => typeof x === "string" ? x : x.t || "").join("\\n"); if (ERR.test(o)) out.push((it.id || it.task) + ": " + p + l); }
    }
    return JSON.stringify({ steps, out });
  })()`));
  assert.ok(res.steps > 900, "the answers were replayed");
  assert.deepEqual(res.out, []);
});

test("the other consoles: a change on R2 is logged on R1, and the lines wait at R1's prompt", () => {
  const { go } = lab([["R1#", "show ip ospf neighbor"], ["R2#", "show ip ospf neighbor"]]);
  go("R2(config)#", "interface g0/0"); go("R2(config-if)#", "shutdown");
  const r1 = go("R1#", "show ip ospf neighbor").split("\n");
  assert.match(r1[0], /%LINK-3-UPDOWN: Interface GigabitEthernet0\/0, changed state to down$/, "R1's own link went down when R2 shut its end");
  assert.match(r1.join("\n"), /%OSPF-5-ADJCHG: Process 1, Nbr 2\.2\.2\.2 on GigabitEthernet0\/0 from FULL to DOWN, Neighbor Down: Interface down or detached/);
  assert.equal(go("R1#", "show ip ospf neighbor"), "", "printed once: the next command has only its own output");
  const up = go("R2(config-if)#", "no shutdown");
  assert.match(up, /Nbr 1\.1\.1\.1 on GigabitEthernet0\/0 from LOADING to FULL/, "R2 logs its own neighbor coming back");
  const times = up.split("\n").map(l => (l.match(/(\d\d:\d\d:\d\d\.\d+)/) || [])[1]).filter(Boolean); assert.deepEqual(times, [...times].sort());
  assert.match(go("R1#", "show ip interface brief"), /from LOADING to FULL[\s\S]*^GigabitEthernet0\/0 +10\.0\.12\.1 +YES manual up +up$/m);
  // R1 changes its timers: R2's console logs the neighbor lost
  go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "ip ospf hello-interval 5");
  assert.match(go("R2#", "show clock"), /Nbr 1\.1\.1\.1 on GigabitEthernet0\/0 from FULL to DOWN, Neighbor Down: Dead timer expired\n\*10:\d\d:\d\d\.123 UTC/, "and the clock reads after the log, not a fixed time");
});

test("with no R2 in the lab, R1's neighbor is still a router with known settings: the checks run both ways", () => {
  let { go } = lab([["R1#", "show ip ospf neighbor"]]);
  go("R1(config)#", "router ospf 1"); go("R1(config-router)#", "router-id 2.2.2.2");
  assert.match(go("R1#", "clear ip ospf process"), /%OSPF-4-DUP_RTRID_NBR: OSPF detected duplicate router-id 2\.2\.2\.2 from 10\.0\.12\.2/, "R2's ID is 2.2.2.2");
  ({ go } = lab([["R1#", "show ip ospf neighbor"]])); go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "ip mtu 1400"); go("R1#", "clear ip ospf process");
  assert.match(go("R1#", "show ip ospf neighbor"), /EXSTART/, "R2's MTU is 1500");
  ({ go } = lab([["R1#", "show ip ospf neighbor"]])); go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "ip ospf network point-to-point");
  assert.match(go("R1#", "show ip ospf neighbor"), /FULL\/  -/, "the hellos still agree: FULL");
  assert.doesNotMatch(go("R1#", "show ip route ospf"), /^O /m, "but R2 is broadcast: no route through the link");
});

test("ACLs filter what the PC sends through R1 and R2, and the replies coming back; a router's own ping and traceroute too", () => {
  const acl = (lines, on, dir) => { const { go } = lab([["R1#", "show access-lists"], ["R2#", "show access-lists"], ["C:\\>", "ping 10.2.2.80"]]);
    for (const l of lines) go(l[0], l[1]); go(on[0] + "(config)#", "interface " + on[1]); go(on[0] + "(config-if)#", "ip access-group " + on[2] + " " + dir); return go; };
  let go = acl([["R1(config)#", "access-list 110 deny icmp any host 10.2.2.80"], ["R1(config)#", "access-list 110 permit ip any any"]], ["R1", "g0/1", "110"], "in");
  assert.match(go("C:\\>", "ping 10.2.2.80"), /(Reply from 192\.168\.1\.1: Destination net unreachable\.\n){4}\nPing statistics[\s\S]*Received = 4, Lost = 0/, "Windows counts unreachables as received");
  assert.match(go("C:\\>", "ping 10.0.12.2"), /Reply from 10\.0\.12\.2: bytes=32/, "only that host is denied");
  assert.match(go("C:\\>", "tracert 10.2.2.80"), /^  1  192\.168\.1\.1  reports: Destination net unreachable\.$/m);
  go = acl([["R1(config)#", "access-list 11 deny host 10.2.2.80"], ["R1(config)#", "access-list 11 permit any"]], ["R1", "g0/1", "11"], "out");
  assert.match(go("C:\\>", "ping 10.2.2.80"), /(Request timed out\.\n){4}[\s\S]*Lost = 4 \(100% loss\)/, "the replies are dropped on the way back: timeouts, no unreachable");
  go = acl([["R1(config)#", "ip access-list extended WEB"], ["R1(config-ext-nacl)#", "permit tcp 192.168.1.0 0.0.0.255 any eq 443"]], ["R1", "g0/1", "WEB"], "in");
  assert.match(go("C:\\>", "nslookup www.example.com"), /DNS request timed out/, "DNS (UDP 53) is not permitted: the implicit deny");
  assert.match(go("C:\\>", "ping www.example.com"), /could not find host/);
  go = acl([["R2(config)#", "access-list 120 deny udp any any"], ["R2(config)#", "access-list 120 permit ip any any"]], ["R2", "g0/0", "120"], "in");
  assert.match(go("R1#", "traceroute 10.2.2.80"), /^  1 10\.0\.12\.2 !A  \*  !A/m, "a router's traceroute (UDP) denied: !A");
  assert.match(go("R1#", "ping 10.2.2.80"), /!!!!!/, "ICMP is still permitted");
  go = acl([["R1(config)#", "access-list 130 deny icmp any any echo-reply"], ["R1(config)#", "access-list 130 permit ip any any"]], ["R1", "g0/0", "130"], "in");
  assert.match(go("R1#", "ping 10.0.12.2"), /^\.\.\.\.\.$/m, "R1's own inbound ACL drops the echo replies");
});

test("a restart or a new network type resets the adjacency: the router logs it down and up, its neighbor logs 1-Way", () => {
  let { go } = lab([["R1#", "show ip ospf neighbor"], ["R2#", "show ip ospf neighbor"]]);
  const c = go("R2#", "clear ip ospf process");
  assert.match(c, /Nbr 1\.1\.1\.1 on GigabitEthernet0\/0 from FULL to DOWN, Neighbor Down: Interface down or detached\n.*Nbr 1\.1\.1\.1 on GigabitEthernet0\/0 from LOADING to FULL/, "the restarted router: its own lines, in order");
  const r1 = go("R1#", "show ip ospf neighbor");
  assert.match(r1, /Nbr 2\.2\.2\.2 on GigabitEthernet0\/0 from FULL to INIT, 1-Way\n.*Nbr 2\.2\.2\.2 on GigabitEthernet0\/0 from LOADING to FULL/, "the neighbor: 1-Way, not a dead timer");
  ({ go } = lab([["R1#", "show ip ospf neighbor"], ["R2#", "show ip ospf neighbor"]]));
  go("R1(config)#", "interface g0/0");
  assert.match(go("R1(config-if)#", "ip ospf network point-to-point"), /FULL to DOWN, Neighbor Down: Interface down or detached[\s\S]*LOADING to FULL/);
  assert.equal(go("R1(config-if)#", "ip ospf network point-to-point"), "", "setting the type it already has resets nothing");
  assert.match(go("R2#", "show ip route ospf"), /FULL to INIT, 1-Way/);
  assert.doesNotMatch(go("R2#", "show ip route ospf"), /^O /m, "one end point to point, the other broadcast: no route through the link");
  ({ go } = lab([["R1#", "show ip ospf neighbor"], ["R2#", "show ip ospf neighbor"]]));
  go("R2(config)#", "interface g0/0"); go("R2(config-if)#", "ip mtu 1400"); go("R2#", "clear ip ospf process");
  assert.match(go("R1#", "show ip ospf interface g0/0"), /Neighbor Count is 1, Adjacent neighbor count is 0/, "seen but stuck: a neighbor, not adjacent");
});

test("the exam lab's grader runs its show commands quietly: the learner's waiting console lines stay for the learner", () => {
  const { d, go } = lab([["R1#", "show ip ospf neighbor"], ["R2#", "show ip ospf neighbor"]]);
  go("R2(config)#", "interface g0/0"); go("R2(config-if)#", "shutdown");
  const r = DEV.run(d, "exec", "show ip ospf neighbor", "R1#", { quiet: true });
  assert.equal(r.length, 0, "the grader sees only the command's output");
  assert.match(go("R1#", "show ip ospf neighbor"), /changed state to down[\s\S]*FULL to DOWN/, "and the learner still gets the lines");
});

test("ACLs: a PC's traffic to the router itself meets only the inbound ACL where it arrives", () => {
  const { go } = lab([["R1#", "show access-lists"], ["C:\\>", "ping 10.0.12.1"]]);
  go("R1(config)#", "access-list 12 deny any"); go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "ip access-group 12 out");
  assert.match(go("C:\\>", "ping 10.0.12.1"), /Reply from 10\.0\.12\.1: bytes=32/, "R1's own G0/0 address: not routed out, so G0/0's outbound ACL does not apply");
  assert.match(go("C:\\>", "ping 10.2.2.80"), /Destination net unreachable/, "traffic routed out G0/0 meets it");
});

test("OSPF priority 0 at both ends of a broadcast link: no DR, so the routers stay 2WAY and install no routes", () => {
  const { go } = lab([["R1#", "show ip ospf neighbor"], ["R2#", "show ip ospf neighbor"]]);
  for (const h of ["R1", "R2"]) { go(h + "(config)#", "interface g0/0"); go(h + "(config-if)#", "ip ospf priority 0"); go(h + "#", "clear ip ospf process"); }
  assert.match(go("R1#", "show ip ospf neighbor"), /^2\.2\.2\.2 +0 +2WAY\/DROTHER/m);
  assert.match(go("R2#", "show ip ospf neighbor"), /^1\.1\.1\.1 +0 +2WAY\/DROTHER/m);
  assert.match(go("R1#", "show ip ospf interface g0/0"), /Neighbor Count is 1, Adjacent neighbor count is 0/);
  assert.doesNotMatch(go("R1#", "show ip route ospf"), /^O /m);
  go("R2(config)#", "interface g0/0"); go("R2(config-if)#", "ip ospf priority 1");
  assert.match(go("R1#", "show ip ospf neighbor"), /^2\.2\.2\.2 +1 +FULL\/DR/m, "one router able to be DR: it is elected and both go FULL");
});

// Configure, then read it back: every line the running config can print is reached from the command that sets it.
// A handler whose pattern never matches (the aaa lesson) fails here, because its line never shows up.
test("round trip: what you configure is what show running-config prints, in IOS's own form", () => {
  const R = "R1(config)#", RI = "R1(config-if)#", S = "SW1(config)#", SI = "SW1(config-if)#";
  const rows = [
    // [lab text that picks the device, steps, lines that must appear]
    ["", [[R, "boot system flash:c2900.bin"]], ["boot system flash:c2900.bin"]],
    ["", [[R, "clock timezone EST -5"]], ["clock timezone EST -5"]],
    ["", [[R, "ip host SRV1 10.0.0.9"], [R, "ip name-server 8.8.8.8"], [R, "no ip domain lookup"], [R, "ip dns server"]], ["ip host SRV1 10.0.0.9", "ip name-server 8.8.8.8", "no ip domain lookup", "ip dns server"]],
    ["", [[R, "ip dhcp pool LAN"], ["R1(dhcp-config)#", "domain-name example.com"], ["R1(dhcp-config)#", "lease 7"]], ["ip dhcp pool LAN", " domain-name example.com", " lease 7"]],
    ["", [[R, "interface tunnel 0"], ["R1(config-if)#", "tunnel source g0/0"], ["R1(config-if)#", "tunnel destination 203.0.113.2"]], ["interface Tunnel0", " tunnel source GigabitEthernet0/0", " tunnel destination 203.0.113.2"]],
    ["", [[R, "interface g0/1"], [RI, "ip helper-address 10.0.0.5"], [RI, "ip access-group 10 in"], [RI, "ip access-group 20 out"]], [" ip helper-address 10.0.0.5", " ip access-group 10 in", " ip access-group 20 out"]],
    ["", [[R, "interface g0/1"], [RI, "ip address dhcp"]], [" ip address dhcp"]],
    ["", [[R, "interface g0/1"], [RI, "ipv6 address fe80::1 link-local"]], [" ipv6 address FE80::1 link-local"]],
    ["", [[R, "interface g0/1"], [RI, "standby version 2"], [RI, "standby 1 ip 192.168.1.254"]], [" standby version 2", " standby 1 ip 192.168.1.254"]],
    ["", [[R, "router ospf 1"], ["R1(config-router)#", "default-information originate"], ["R1(config-router)#", "auto-cost reference-bandwidth 10000"], ["R1(config-router)#", "passive-interface g0/1"]], [" default-information originate", " auto-cost reference-bandwidth 10000", " passive-interface GigabitEthernet0/1"]],
    ["", [[R, "router eigrp 100"], ["R1(config-router)#", "network 10.0.0.0 0.255.255.255"]], ["router eigrp 100", " network 10.0.0.0 0.255.255.255"]],
    ["", [[R, "ip nat inside source static 192.168.1.10 203.0.113.10"], [R, "ip nat pool POOL 203.0.113.20 203.0.113.30 netmask 255.255.255.0"]], ["ip nat inside source static 192.168.1.10 203.0.113.10", "ip nat pool POOL 203.0.113.20 203.0.113.30 netmask 255.255.255.0"]],
    ["", [[R, "ip access-list extended WEB"], ["R1(config-ext-nacl)#", "permit tcp any any eq 443"]], ["ip access-list extended WEB", " permit tcp any any eq 443"]],
    ["", [[R, "logging trap warnings"], [R, "logging host 10.0.0.50"], [R, "ntp server 10.0.0.1"], [R, "ntp master"]], ["logging trap warnings", "logging host 10.0.0.50", "ntp server 10.0.0.1", "ntp master"]],
    // switches
    ["", [[S, "ip default-gateway 192.168.1.1"], [S, "spanning-tree mode rapid-pvst"], [S, "spanning-tree vlan 10 priority 4096"]], ["ip default-gateway 192.168.1.1", "spanning-tree mode rapid-pvst", "spanning-tree vlan 10 priority 4096"]],
    ["switchport trunk encapsulation dot1q", [[S, "interface g0/1"], [SI, "switchport trunk encapsulation dot1q"], [SI, "switchport mode trunk"], [SI, "switchport trunk allowed vlan 10,20"], [SI, "switchport trunk native vlan 99"], [SI, "switchport nonegotiate"]],
      [" switchport trunk encapsulation dot1q", " switchport trunk allowed vlan 10,20", " switchport trunk native vlan 99", " switchport nonegotiate"]],
    ["", [[S, "interface fa0/5"], [SI, "switchport mode access"], [SI, "switchport voice vlan 150"], [SI, "switchport port-security"], [SI, "switchport port-security violation restrict"], [SI, "switchport port-security mac-address 0050.7966.6810"]],
      [" switchport voice vlan 150", " switchport port-security violation restrict", " switchport port-security mac-address 0050.7966.6810"]],
    ["", [[S, "interface fa0/5"], [SI, "storm-control broadcast level 20.00"], [SI, "storm-control action shutdown"], [SI, "spanning-tree portfast"], [SI, "spanning-tree bpduguard enable"]],
      [" storm-control broadcast level 20.00", " storm-control action shutdown", " spanning-tree portfast", " spanning-tree bpduguard enable"]],
    ["", [[S, "interface g0/1"], [SI, "spanning-tree guard root"]], [" spanning-tree guard root"]],
    ["", [[S, "interface g0/1"], [SI, "spanning-tree guard loop"]], [" spanning-tree guard loop"]],
    ["power inline", [[S, "interface fa0/1"], [SI, "power inline never"]], [" power inline never"]],
    ["", [[S, "ipv6 nd raguard policy HOSTS"], ["SW1(config-ra-guard)#", "device-role host"], [S, "interface fa0/5"], [SI, "ipv6 nd raguard attach-policy HOSTS"]], ["ipv6 nd raguard policy HOSTS", " device-role host", " ipv6 nd raguard attach-policy HOSTS"]],
    ["", [[S, "monitor session 1 source interface fa0/5"], [S, "monitor session 1 destination interface fa0/10"]], ["monitor session 1 source interface Fa0/5", "monitor session 1 destination interface Fa0/10"]],
  ];
  for (const [text, steps, want] of rows) {
    const host = steps[0][0].slice(0, 3);
    const { go } = lab([[host + "#", "show running-config"], [host + "#", text || "show running-config"]]);
    for (const [p, l] of steps) { const o = go(p, l); assert.doesNotMatch(o, /^% (Invalid input|Incomplete command|Ambiguous command|Unknown command)|does not model/m, `${l}: ${o}`); }
    const run = go(host + "#", "show running-config").split("\n");
    for (const w of want) assert.ok(run.includes(w), `${steps.map(s => s[1]).join(" ; ")}\n  missing: "${w}"`);
  }
});

test("HSRP: the virtual IP must be in the interface's subnet, or the group stays in Init", () => {
  let { go } = lab([["R1#", "show standby brief"]]);
  go("R1(config)#", "interface g0/0");
  assert.equal(go("R1(config-if)#", "standby 1 ip 10.1.1.1"), "% Warning: address is not within a subnet on this interface", "G0/0 is 10.0.12.1/24: no state change logged");
  assert.match(go("R1#", "show standby brief"), /^Gi0\/0 +1 +100 +Init +unknown +unknown +10\.1\.1\.1$/m);
  ({ go } = lab([["R1#", "show standby brief"]]));
  go("R1(config)#", "interface g0/0"); go("R1(config-if)#", "ip address 10.1.1.2 255.255.255.0");
  assert.match(go("R1(config-if)#", "standby 1 ip 10.1.1.1"), /Grp 1 state Standby -> Active/);
  assert.match(go("R1#", "show standby brief"), /^Gi0\/0 +1 +100 +Active +local +unknown +10\.1\.1\.1$/m);
});

test("ip address dhcp: the running config shows the command, and a static address replaces it", () => {
  const { go } = lab([["R1#", "show running-config"]]);
  go("R1(config)#", "interface g0/1"); go("R1(config-if)#", "ip address dhcp");
  assert.match(go("R1#", "show running-config interface g0/1"), /^ ip address dhcp$/m);
  assert.match(go("R1#", "show ip interface brief"), /^GigabitEthernet0\/1 +\S+ +YES DHCP /m);
  go("R1(config)#", "interface g0/1"); go("R1(config-if)#", "ip address 192.168.1.1 255.255.255.0");
  assert.match(go("R1#", "show running-config interface g0/1"), /^ ip address 192\.168\.1\.1 255\.255\.255\.0$/m);
  assert.match(go("R1#", "show ip interface brief"), /^GigabitEthernet0\/1 +192\.168\.1\.1 +YES manual /m);
});

test("a lab's premise holds: the far network it pings, the LAN its HSRP group is on, LLDP it reads", () => {
  // Day 12 lab: PC, SW1, R1, R2, then 192.168.4.0/24. With R2 in the lab, R1 still learns the far network from it
  let { go } = lab([["C:\\>", "ping 192.168.4.1"], ["R1#", "show ip route 192.168.4.1"], ["R2#", "show arp"]]);
  assert.match(go("R1#", "show ip route 192.168.4.1"), /Routing entry for 192\.168\.4\.0\/24\n  Known via "ospf 1"/);
  assert.match(go("R2#", "show arp"), /192\.168\.2\.10 +4 +0050\.7966\.6820/, "R2's LAN host has its own MAC, not PC1's 0050.7966.6810");
  // a lab that adds the route itself starts without it
  ({ go } = lab([["R1(config)#", "ip route 192.168.4.0 255.255.255.0 10.0.12.2"], ["R1#", "show ip route 192.168.4.1"]]));
  assert.match(go("R1#", "show ip route 192.168.4.1"), /% Network not in table/);
  // "HSRP on R1 G0/0, VIP 10.1.1.1": G0/0 is on 10.1.1.0/24 in that drill
  ({ go } = lab([["R1(config-if)#", "standby 1 ip 10.1.1.1"]]));
  assert.match(go("R1(config-if)#", "standby 1 ip 10.1.1.1"), /Standby -> Active/);
  assert.match(go("R1(config-if)#", "standby 2 ip 172.16.9.1"), /% Warning: address is not within a subnet on this interface/, "a virtual IP the drill did not set up still gets the warning");
  // LLDP is off by default; a drill that reads it without teaching lldp run starts with it on
  ({ go } = lab([["SW1#", "show lldp neighbors"]]));
  assert.match(go("SW1#", "show lldp neighbors"), /^SW2 +Gi0\/1 +120/m);
  ({ go } = lab([["SW1(config)#", "lldp run"], ["SW1#", "show lldp neighbors"]]));
  assert.match(go("SW1#", "show lldp neighbors"), /% LLDP is not enabled/, "a drill that teaches lldp run starts without it");
});

test("the device runs the command every command card asks for: no switch command at a router's prompt", () => {
  const bad = JSON.parse(load("cli-lab", ["core.js", "match.js", "help.js", "ios.js", "iostables.js", "devsim.js", "drills.js"]).run(`JSON.stringify((() => { const db = buildIosDb(ITEMS), out = []; let n = 0;
    for (const it of ITEMS) { const st = it.kind === "recall" ? typedSteps(it, db) : null; if (!st) continue; n++;
      const line = s => { const a = alts(s[1])[0]; return hasBlank(a) ? sampleOf(a) : a; }, dev = DEV.create(st[0][0], st.map(line), st.map(s => s[0]));
      for (const s of st) if (DEV.run(dev, modeOf(s[0]), line(s), s[0]).some(l => /Invalid input|Ambiguous command|Incomplete command/.test(l))) out.push(s[0] + line(s)); }
    return n > 60 ? out : ["only " + n + " cards checked"]; })())`));
  assert.deepEqual(bad, []);
});
