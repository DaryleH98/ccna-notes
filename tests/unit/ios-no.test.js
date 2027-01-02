// Configuration commands the way a person uses them outside a drill: typed, looked for in the running config, taken back with no,
// left half finished, or given an impossible number. The commands come from the drills, so a new drill is checked by itself.
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("../lib/load");
const sim = load("cli-lab", ["core.js", "match.js", "devsim.js", "drills.js"]), DEV = sim.run("DEV"), ITEMS = sim.get("ITEMS");
const modeOf = p => /^[A-Z]:\\>$/.test(p) ? "windows" : /\$\s*$/.test(p) ? "linux" : (p.match(/\(([a-z0-9-]+)\)#$/) || [, p.endsWith("#") ? "exec" : "user"])[1];
const text = o => Array.from(o || []).map(x => typeof x === "string" ? x : x.t || "").join("\n"), host = p => p.match(/^[A-Za-z0-9]+/)[0];
const drills = Array.from(ITEMS).map(it => Array.from(it.kind === "type" ? [[it.p, it.ans]] : it.s || []).map(s => [s[0], String(s[1]).split(" | ")[0]])).filter(s => s.length);
const make = st => DEV.create(st[0][0], st.map(s => s[1]), st.map(s => s[0]));
const type = (d, p, l) => text(DEV.run(d, modeOf(p), l, p)), runCfg = (d, p) => type(d, host(p) + "#", "show running-config");
// a device with these [prompt, line] pairs typed; returns [last output, running config]
const lab = st => { const d = make(st); let o = ""; for (const [p, l] of st) o = type(d, p, l); return [o, runCfg(d, st[0][0])]; };

test("no in front of any command the app teaches takes its line out of the running config", () => {
  let n = 0; const bad = [];
  for (const st of drills) st.forEach(([p, c], i) => {
    if (!/\((config|dhcp)/.test(p) || /^(no|interface|int|router|line|end|exit|do|shutdown)\b/i.test(c)) return;
    const d = make(st); for (const [q, l] of st.slice(0, i)) type(d, q, l);
    const a = runCfg(d, p); type(d, p, c); const b = runCfg(d, p); if (a === b) return;
    n++; type(d, p, "no " + c); if (runCfg(d, p) === b) bad.push(p + c);
  });
  assert.ok(n > 200, n + " commands"); assert.deepEqual([...new Set(bad)], []);
});

test("a half typed command or a wild value never puts undefined, NaN or null on the screen or in the running config", () => {
  const bad = [], seen = new Set(), ways = [x => x.split(" ").slice(0, -1).join(" "), x => x.replace(/\d+/, "99999"), x => x.replace(/\d+\.\d+\.\d+\.\d+/, "300.1.1.1"), x => x + " 999"];
  for (const st of drills) for (const [p, c] of st) { if (/^(C:|\$)|\$\s*$/.test(p) || seen.has(p + c)) continue; seen.add(p + c);
    for (const f of ways) { const d = make(st), out = type(d, p, f(c)) + "\n" + runCfg(d, p), m = out.match(/.*(\bundefined\b|\bNaN\b|\[object|\bnull\b).*/); if (m) bad.push(`${p}${f(c)}: ${m[0]}`); } }
  assert.ok(seen.size > 400, String(seen.size)); assert.deepEqual(bad, []);
});

const IF = ["R1(config)#", "interface g0/0"], C = "R1(config)#", I = "R1(config-if)#", S = "SW1(config)#", SI = "SW1(config-if)#", SP = ["SW1(config)#", "interface f0/10"];
test("settings show in the running config as typed, and no puts the default back", () => {
  for (const [st, line] of [
    [[IF, [I, "ip ospf cost 5"]], " ip ospf cost 5"], [[IF, [I, "ip ospf priority 0"]], " ip ospf priority 0"], [[IF, [I, "vrrp 1 ip 10.0.12.254"]], " vrrp 1 ip 10.0.12.254"],
    [[SP, [SI, "speed 100"]], " speed 100"], [[SP, [SI, "duplex full"]], " duplex full"], [[SP, [SI, "ip dhcp snooping trust"]], " ip dhcp snooping trust"], [[SP, [SI, "ip arp inspection trust"]], " ip arp inspection trust"],
    [[[S, "ip dhcp snooping vlan 10"]], "ip dhcp snooping vlan 10"], [[[S, "spanning-tree portfast default"]], "spanning-tree portfast default"], [[[C, "ntp authentication-key 1 md5 MyKey"]], "ntp authentication-key 1 md5 MyKey"],
    [[[S, "errdisable recovery cause psecure-violation"]], "errdisable recovery cause psecure-violation"], [[[C, "lldp run"]], "lldp run"], [[IF, [I, "description to the LAN"]], " description to the LAN"],
  ]) {
    assert.ok(lab(st)[1].split("\n").includes(line), line);
    const [p, l] = st[st.length - 1]; assert.ok(!lab([...st, [p, "no " + l]])[1].split("\n").includes(line), "no " + line);
  }
  assert.match(lab([IF, [I, "no ip address"]])[1], /interface GigabitEthernet0\/0\n(?: .*\n)*? no ip address/);
  const d = make([IF]); type(d, ...IF); type(d, I, "no ip address"); assert.doesNotMatch(type(d, "R1#", "show ip route"), /10\.0\.12\.0\/24 is directly/, "no address, so no connected route");
  assert.match(type(d, "R1#", "show ip interface brief"), /GigabitEthernet0\/0\s+unassigned/);
  assert.equal(lab([IF, [I, "no ip address 9.9.9.9 255.255.255.0"]])[0], "% Invalid address", "no with another address leaves yours alone");
  assert.doesNotMatch(lab([[C, "interface loopback5"], [C, "no interface loopback5"]])[1], /Loopback5/);
  assert.match(lab([[C, "no interface g0/0"]])[0], /Removal of physical interfaces is not permitted/);
});

test("IOS refuses a command with its value missing, and points at a number that is out of range", () => {
  for (const [p, l] of [[SI, "switchport access vlan"], [C, "router ospf"], [C, "ntp server"], [C, "ip dhcp pool"], [C, "ip nat inside source static 192.168.1.10"], [C, "ip route 9.9.9.0 255.255.255.0"], [I, "standby 1 priority"], [SI, "storm-control broadcast level"]])
    assert.match(lab([[p, l]])[0], /% Incomplete command\./, l);
  for (const [p, l, word] of [[SI, "switchport access vlan 5000", "5000"], [C, "router ospf 99999", "99999"], [I, "ip ospf cost 70000", "70000"], [I, "standby 1 priority 300", "300"], [C, "ip route 300.1.1.0 255.255.255.0 10.0.12.2", "300."], [S, "vlan 4095", "4095"]]) {
    const out = lab([[p, l]])[0].split("\n"); assert.match(out[1] || "", /Invalid input/, l); assert.equal(out[0].indexOf("^"), p.length + l.indexOf(word), l + ": the caret is under the bad word"); }
  for (const [p, l] of [[C, "service password-encryption"], [C, "no ip domain-lookup"], [I, "description server 300.1.1.1"], [C, "router rip"], [C, "ip ssh version 2"]]) assert.doesNotMatch(lab([[p, l]])[0], /%/, l);
});
