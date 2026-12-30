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
