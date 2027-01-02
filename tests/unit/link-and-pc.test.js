// The simulator's duplex mismatch, the PC that loses its address, and the PC whose gateway was typed in wrong.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { load, CLI } = require("../lib/load");
const L = load("cli-lab", [...CLI, "cmdinfo.js", "devsim.js"]);
const run = steps => JSON.parse(L.run(`(() => { const S = ${JSON.stringify(steps)}, d = DEV.create(S[0][0], S.map(s => s[1]), S.map(s => s[0]));
  return JSON.stringify(S.map(([p, l]) => Array.from(DEV.run(d, p === "C:\\\\>" ? "windows" : (p.match(/\\(([a-z0-9-]+)\\)#$/) || [, "exec"])[1], l, p) || []).map(x => x.t || x).join("\\n"))); })()`));
const PC = "C:\\>", last = a => a[a.length - 1];
const link = (one, two, ...show) => run([["SW1(config)#", "interface g0/1"], ...one.map(l => ["SW1(config-if)#", l]), ["SW2(config)#", "interface g0/1"], ...two.map(l => ["SW2(config-if)#", l]), ...show]).slice(-show.length);

test("one end fixed at 100 full, the other on auto: the auto end falls back to half and counts late collisions, the full end CRC errors", () => {
  const [a, b, sa, sb] = link([], ["speed 100", "duplex full"], ["SW1#", "show interfaces g0/1"], ["SW2#", "show interfaces g0/1"], ["SW1#", "show interfaces status"], ["SW2#", "show interfaces status"]);
  assert.match(a, /BW 100000 Kbit[^]*Half-duplex, 100Mb\/s[^]* 0 runts[^]* 0 CRC[^]*211 collisions[^]*87 late collision/);
  assert.match(b, /Full-duplex, 100Mb\/s[^]*12 runts[^]*38 input errors, 26 CRC[^]* 0 collisions[^]* 0 late collision/);
  assert.match(sa, /Gi0\/1 .*trunk +a-half a-100 /); assert.match(sb, /Gi0\/1 .*trunk +full +100 /);
});
test("ends that agree count nothing, and so does a link that is down", () => {
  for (const [x, y] of [[[], []], [["speed 100", "duplex full"], ["speed 100", "duplex full"]], [["speed 100", "duplex half"], ["speed 100", "duplex half"]], [["speed 100"], []], [["shutdown"], ["speed 100", "duplex full"]]])
    for (const o of link(x, y, ["SW1#", "show interfaces g0/1"], ["SW2#", "show interfaces g0/1"])) assert.match(o, / 0 runts[^]* 0 CRC[^]* 0 collisions[^]* 0 late collision/, JSON.stringify([x, y]));
});
test("no DHCP server answers: the PC gives itself 169.254.x.x, reaches nothing, and recovers when one does", () => {
  const o = run([["R1(config)#", "no service dhcp"], ["R1#", "show running-config"], [PC, "ipconfig /renew"], [PC, "ipconfig"], [PC, "ipconfig /all"], [PC, "ping 192.168.1.1"], [PC, "route print"], ["R1(config)#", "service dhcp"], [PC, "ipconfig /renew"], [PC, "ping 192.168.1.1"]]);
  assert.match(o[1], /^no service dhcp$/m); assert.match(o[2], /unable to contact\nyour DHCP server/);
  assert.match(o[3], /Autoconfiguration IPv4 Address\. \. : 169\.254\.10\.1\n.*255\.255\.0\.0\n +Default Gateway[ .]*:$/); assert.match(o[4], /DHCP Enabled[ .]*: Yes/); assert.doesNotMatch(o[4], /DHCP Server/);
  assert.match(o[5], /General failure[^]*Received = 0/); assert.match(o[6], /169\.254\.0\.0 +255\.255\.0\.0/); assert.doesNotMatch(o[6], / 0\.0\.0\.0 /);
  assert.match(o[8], /192\.168\.1\.10\n/); assert.match(o[9], /Reply from 192\.168\.1\.1/);
});
test("a gateway typed in wrong: the LAN answers, other networks do not; the right one fixes it", () => {
  const set = gw => [PC, `netsh interface ip set address "Ethernet0" static 192.168.1.10 255.255.255.0 ${gw}`];
  const o = run([["R1(config)#", "interface g0/1"], ["R1(config-if)#", "ip address 192.168.1.1 255.255.255.0"], set("192.168.1.11"), [PC, "ipconfig /all"], [PC, "ping 192.168.1.20"], [PC, "ping 10.2.2.80"], [PC, "tracert 10.2.2.80"], [PC, "ipconfig /renew"], set("192.168.1.1"), [PC, "ping 10.2.2.80"], [PC, "netsh interface ip set address Ethernet0 static 1"]]);
  assert.match(o[3], /DHCP Enabled[ .]*: No[^]*Default Gateway[ .]*: 192\.168\.1\.11/); assert.match(o[4], /Reply from 192\.168\.1\.20: bytes/);
  assert.match(o[5], /Reply from 192\.168\.1\.10: Destination host unreachable/); assert.match(o[6], /Destination host unreachable/); assert.match(o[7], /operation failed/);
  assert.match(o[9], /Reply from 10\.2\.2\.80: bytes/); assert.match(last(o), /not valid/);
});
test("a passive interface prints its timers and that it sends no hellos", () => {
  const o = run([["R1(config)#", "router ospf 1"], ["R1(config-router)#", "network 10.0.12.0 0.0.0.255 area 0"], ["R1(config-router)#", "passive-interface g0/0"], ["R1#", "show ip ospf interface g0/0"]]);
  assert.match(last(o), /Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5\n {4}No Hellos \(Passive interface\)\n/);
  const root = path.join(__dirname, "../.."); let n = 0;
  for (const f of ["day-26-ospf-part-1.html", "anki/examples.js", "cli-lab/examples.js"]) for (const m of fs.readFileSync(path.join(root, f), "utf8").matchAll(/No Hellos \(Passive interface\)/g)) { n++; assert.match(fs.readFileSync(path.join(root, f), "utf8").slice(Math.max(0, m.index - 160), m.index), /Retransmit 5/, f); }
  assert.ok(n >= 3, "checked " + n);
});
test("no page points at an exam dump", () => {
  const root = path.join(__dirname, "../.."), pages = fs.readdirSync(root).filter(f => f.endsWith(".html")); assert.ok(pages.length > 68);
  for (const f of pages) assert.doesNotMatch(fs.readFileSync(path.join(root, f), "utf8"), /dump sim/i, f);
});
