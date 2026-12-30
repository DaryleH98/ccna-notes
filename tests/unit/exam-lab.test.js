// The practice exam labs (exam-lab.js): the prompt follows what is typed, as on a router, and grading replays the lines
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("../lib/load");
const ctx = load(".", ["cli-lab/core.js", "cli-lab/match.js", "cli-lab/devsim.js", "exam-lab.js"]);
const LAB = ctx.run("LAB"), words = l => ctx.run(`DEV.words(${JSON.stringify(l)})`);
const next = (mode, line) => LAB.nextMode(mode, words(line));

test("the prompt's mode after each kind of line, as IOS moves between modes", () => {
  const rows = [
    ["user", "en", "exec"], ["user", "show version", "user"], ["exec", "conf t", "config"], ["exec", "configure", "config"], ["exec", "disable", "user"], ["exec", "show run", "exec"],
    ["config", "interface g0/1", "config-if"], ["config", "int range g0/1 - 2", "config-if-range"], ["config", "interface g0/0.10", "config-subif"],
    ["config", "router ospf 1", "config-router"], ["config", "router eigrp 100", "config-router"], ["config", "router rip", "config-router"], ["config", "ipv6 router ospf 1", "config-rtr"],
    ["config", "line vty 0 4", "config-line"], ["config", "vlan 10", "config-vlan"], ["config", "ip access-list extended WEB", "config-ext-nacl"],
    ["config", "ip access-list standard MGMT", "config-std-nacl"], ["config", "ip access-list resequence X 10 10", "config"], ["config", "ip dhcp pool LAN", "dhcp-config"],
    ["config", "class-map VOICE", "config-cmap"], ["config", "policy-map WAN", "config-pmap"], ["config-pmap", "class VOICE", "config-pmap-c"],
    ["config-pmap-c", "exit", "config-pmap"], ["config-if", "exit", "config"], ["config", "exit", "exec"], ["config-if", "end", "exec"], ["config-if", "do show ip int br", "config-if"],
    ["config", "router bgp 65000", "config"], ["config", "", "config"],
  ];
  assert.deepEqual(rows.filter(([m, l, want]) => next(m, l) !== want).map(([m, l, want]) => `${m} + "${l}": ${next(m, l)}, not ${want}`), []);
});

test("a lab terminal: the prompt follows the lines, hostname renames it, and a command the model lacks says so", () => {
  const st = LAB.terminal({ dev: "R1#", sol: ["configure terminal", "hostname EDGE", "interface g0/1"] });
  assert.equal(st.prompt(), "R1#");
  st.step("configure terminal"); assert.equal(st.prompt(), "R1(config)#");
  st.step("hostname EDGE"); assert.equal(st.prompt(), "EDGE(config)#");
  st.step("interface g0/1"); assert.equal(st.prompt(), "EDGE(config-if)#");
  assert.deepEqual(JSON.parse(JSON.stringify(st.step("   "))), { prompt: "EDGE(config-if)#", out: [] }, "an empty line changes nothing");
  st.step("end");
  assert.match(st.step("show nothing here").out[0], /^% This practice lab does not model "show nothing here"\.$/);
  // saved lines are replayed when the page comes back
  const back = LAB.terminal({ dev: "R1#", sol: [] }, ["configure terminal", "hostname EDGE"]);
  assert.equal(back.prompt(), "EDGE(config)#");
});

test("grading replays the lines on a fresh device and runs each check, a not check passing when the output lacks it", () => {
  const q = { dev: "R1#", sol: ["configure terminal", "interface g0/1", "description LAN users"],
    checks: [{ show: "show running-config interface g0/1", re: "description LAN users" }, { show: "show running-config interface g0/1", re: "shutdown", not: true }] };
  assert.deepEqual(Array.from(LAB.grade(q, ["configure terminal", "interface g0/1", "description LAN users"])), [true, true]);
  assert.deepEqual(Array.from(LAB.grade(q, ["configure terminal", "interface g0/1", "shutdown"])), [false, false]);
  assert.deepEqual(Array.from(LAB.grade(q, [])), [false, true]);
});

test("a troubleshooting ticket: its fault is set up quietly, there are several devices, and checks name theirs", () => {
  const q = { dev: "R1#", devs: ["R1#", "R2#"], pre: [["R2(config)#", "interface g0/0"], ["R2(config-if)#", "shutdown"], ["R2(config)#", "nonsense line here"]],
    checks: [{ dev: "R2", show: "show ip interface brief", re: "^GigabitEthernet0/0 +10\\.0\\.12\\.2 +YES \\w+ +up +up" }] };
  const st = LAB.terminal(q);
  assert.equal(st.multi, true);
  assert.doesNotMatch(st.step("show ip interface brief").out.join("\n"), /%LINK/, "the fault's log lines are not shown: they would give it away");
  st.use("R2"); assert.equal(st.prompt(), "R2#");
  st.use("R9"); assert.equal(st.prompt(), "R2#", "a device the ticket does not have is ignored");
  assert.deepEqual(Array.from(LAB.grade(q, [])), [false], "R2's link is still down");
  assert.deepEqual(Array.from(LAB.grade(q, [["R2", "configure terminal"], ["R2", "interface g0/0"], ["R2", "no shutdown"]])), [true]);
});

test("a global command typed in a submode: IOS runs it in global configuration, so the prompt goes back to (config)#", () => {
  const rows = [
    ["config-if", "hostname EDGE", "config"], ["config-line", "service password-encryption", "config"], ["config-router", "ip route 0.0.0.0 0.0.0.0 10.0.0.1", "config"],
    ["config-if", "access-list 10 permit any", "config"], ["config-if", "no ip domain-lookup", "config"], ["config-if", "ntp server 10.0.0.1", "config"],
    ["config-if", "spanning-tree mode rapid-pvst", "config"], ["config-if", "cdp run", "config"], ["config-if", "ipv6 unicast-routing", "config"],
    ["config-if", "ip nat inside source list 1 interface g0/0 overload", "config"], ["config-if", "ip dhcp excluded-address 10.0.0.1", "config"],
    // the same first words as submode commands stay in the submode
    ["config-line", "logging synchronous", "config-line"], ["config-if", "clock rate 64000", "config-if"], ["config-if", "cdp enable", "config-if"],
    ["config-if", "spanning-tree portfast", "config-if"], ["config-if", "ip address 10.0.0.1 255.255.255.0", "config-if"], ["config-if", "ip nat inside", "config-if"],
    ["config-if", "ip helper-address 10.0.0.5", "config-if"], ["config-if", "service-policy output WAN", "config-if"], ["config-if", "ip dhcp snooping trust", "config-if"],
    ["config", "hostname EDGE", "config"], ["config", "tacacs server T1", "config-server-tacacs"], ["config", "radius server R1", "config-radius-server"],
  ];
  assert.deepEqual(rows.filter(([m, l, want]) => next(m, l) !== want).map(([m, l, want]) => `${m} + "${l}": ${next(m, l)}, not ${want}`), []);
});

test("the lab terminal runs such a line in global configuration and shows (config)# after it", () => {
  const st = LAB.terminal({ dev: "R1#", sol: [] });
  st.step("configure terminal"); st.step("interface g0/1");
  assert.equal(st.prompt(), "R1(config-if)#");
  const r = st.step("hostname EDGE");
  assert.equal(r.prompt, "R1(config-if)#", "typed at the interface prompt");
  assert.equal(st.prompt(), "EDGE(config)#", "renamed, and back in global configuration");
  st.step("end");
  assert.match(st.step("show running-config | include hostname").out.join("\n"), /^hostname EDGE$/m);
  // grading replays the same way, so the line counts
  const q = { dev: "R1#", sol: [], checks: [{ show: "show running-config | include hostname", re: "^hostname EDGE$" }] };
  assert.deepEqual(Array.from(LAB.grade(q, ["configure terminal", "interface g0/1", "hostname EDGE"])), [true]);
});
