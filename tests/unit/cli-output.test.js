// CLI lab: what the device prints back (devsim.js), what each command does (cmdinfo.js) and ? help text (help.js).
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const { load, CLI, ROOT } = require("../lib/load");
const plain = x => JSON.parse(JSON.stringify(x));
const cli = load("cli-lab", CLI);
for (const f of ["cmdinfo.js", "devsim.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "cli-lab", f), "utf8"), cli, { filename: f });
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
  assert.match(text(pc, "windows", "arp -a"), /192\.168\.1\.1\s+00-11-22-33-44-01\s+dynamic/);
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
