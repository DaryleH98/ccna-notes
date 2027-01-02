// The Which command? drills (cli-lab/which.js): the output is the simulator's, each right device shows the deciding
// field, and no wording gives away a later step.
const test = require("node:test"), assert = require("node:assert/strict");
const { load, CLI } = require("../lib/load");
const L = load("cli-lab", [...CLI, "cmdinfo.js", "devsim.js"]);
L.run("globalThis.IOSDB = buildIosDb(ITEMS)");
const WHICH = JSON.parse(L.run("JSON.stringify(WHICH)"));
const judge = (id, host, lines) => JSON.parse(L.run(`(() => { const it = WHICH.find(x => x.id === ${JSON.stringify(id)}), d = WHICHLAB.start(it); return JSON.stringify(${JSON.stringify(lines)}.map(l => WHICHLAB.judge(it, d, ${JSON.stringify(host)}, l))); })()`));
const { alts } = require("../../cli-lab/match.js"), marked = j => j.marks.map(m => j.lines[m.i].slice(m.a, m.b)).join(" / ");

test("every drill is complete: one id, a v2.0 topic, devices, four fields and a reason for each wrong choice", () => {
  const OBJ = L.get("OBJ"), ids = L.run("ITEMS.map(i => i.id).filter(Boolean)");
  for (const w of WHICH) {
    assert.equal([...ids].filter(i => i === w.id).length, 1, w.id); assert.ok(OBJ[w.obj], w.id + " topic");
    for (const d of w.dev) assert.equal([w.at.includes(d), (w.far || []).includes(d), !!w.no[d]].filter(Boolean).length, 1, `${w.id}: ${d} needs exactly one role`);
    assert.equal(new Set(w.f.map(f => f[0])).size, 4, w.id); w.f.slice(1).forEach(f => assert.ok(f[1], `${w.id}: why not ${f[0]}`));
  }
});
test("the setup lines are accepted by the simulator", () => {
  for (const w of WHICH) {
    const out = JSON.parse(L.run(`(() => { const it = WHICH.find(x => x.id === ${JSON.stringify(w.id)}), d = DEV.create(it.pre[0][0], it.pre.map(s => s[1]), it.pre.map(s => s[0])); return JSON.stringify(it.pre.map(([p, l]) => Array.from(DEV.run(d, p === "C:\\\\>" ? "windows" : (p.match(/\\(([a-z0-9-]+)\\)#$/) || [, "exec"])[1], l, p) || []).map(x => x.t || x).join("\\n"))); })()`));
    out.forEach((o, k) => assert.doesNotMatch(o, /% (Invalid|Incomplete|Ambiguous)|does not model|rejected/i, `${w.id}: ${w.pre[k].join("")}`));
  }
});
test("each right device shows the deciding field for every taught command; the healthy far end never does", () => {
  for (const w of WHICH) {
    for (const h of w.at) judge(w.id, h, alts(w.a)).forEach((j, k) => assert.ok(j.ok && marked(j), `${w.id} ${h}: ${alts(w.a)[k]}`));
    for (const h of w.far || []) judge(w.id, h, alts(w.a)).forEach((j, k) => assert.ok(!j.ok, `${w.id}: ${h} shows the fault too, so it is a right device: ${alts(w.a)[k]}`));
  }
});
test("other commands that truly answer are right, and ones that do not are wrong with a reason", () => {
  const T = {
    w17_trunkvlan: ["SW1", ["sh int tr", "show interfaces g0/1 trunk", "sh int g0/1 switchport", "sh run int g0/1", "sh run | inc allowed"], ["sh vlan br", "sh int status", "sh run int g0/2", "sh run | inc native", "conf t", "sh foo", "show ip protocols"]],
    w26_ospfempty: ["R1", ["sh ip ospf int g0/0", "sh ip protocols", "sh run | sec ospf", "sh run | inc passive"], ["sh ip ospf nei", "sh ip ospf int br", "sh run int g0/0", "ping 10.0.12.2"]],
    w45_natinside: ["R1", ["sh ip nat stat", "sh run int g0/1", "sh run | inc interface|nat", "sh ip int g0/1"], ["sh ip nat trans", "sh run | inc interface", "sh run | inc nat", "sh run int g0/2", "sh access-lists"]],
    w09_portdown: ["SW1", ["sh int stat", "sh ip int br", "sh int f0/3", "sh run int f0/3"], ["sh vlan br", "sh int f0/4", "sh run int f0/4", "sh mac add"]],
    w09_duplex: ["SW1", ["sh int g0/1", "sh int status"], ["sh int g0/2", "sh int tr", "sh ip int br", "sh run int g0/1"]],
    w39_apipa: ["PC1", ["ipconfig", "ipconfig /all", "route print"], ["ping 192.168.1.1", "arp -d", "show ip interface brief", "netstat"]],
    w39_relay: ["R1", ["sh ip int g0/2", "sh run int g0/2", "sh run", "sh ip int"], ["sh ip int g0/1", "sh run int g0/1", "sh run | inc helper", "sh ip int br", "sh ip ro"]],
    w67_gateway: ["PC1", ["ipconfig", "ipconfig /all", "route print"], ["arp -a", "ping 10.2.2.80", "tracert 10.2.2.80"]],
    w16_wrongvlan: ["SW1", ["sh vlan br", "sh vlan", "sh int status", "sh run int f0/2", "sh int f0/2 switchport"], ["sh run int f0/1", "sh int tr", "sh int f0/1 switchport"]],
    w18_svidown: ["SW1", ["sh vlan br", "sh vlan", "sh int status"], ["sh ip int br", "sh int vlan 30", "sh ip ro", "sh run int vlan 30"]],
    w18_norouting: ["SW1", ["sh ip ro", "sh run | inc routing"], ["sh ip int br", "sh vlan br", "sh run int f0/1"]],
    w20_blocked: ["SW3", ["sh spanning-tree vlan 10", "sh span", "sh int tr", "sh int g0/1 trunk"], ["sh spanning-tree vlan 20", "sh int status", "sh cdp nei"]],
    w23_bundle: ["SW1", ["sh etherchannel sum", "sh int status", "sh int g0/2", "sh run int g0/2"], ["sh int g0/1", "sh int tr", "sh ip int br"]],
    w24_path: ["R1", ["sh ip ro 10.1.1.55", "sh ip ro", "sh ip ro static", "sh run | inc ip route"], ["sh ip int br", "sh ip ro 10.1.2.55", "sh ip proto"]],
    w11_mask: ["R1", ["sh ip ro static", "sh ip ro", "sh run | inc ip route", "sh ip ro 10.50.0.3"], ["sh ip ro 10.50.0.50", "sh ip int br", "sh ip proto"]],
    w27_timers: ["R2", ["sh ip ospf int", "sh ip ospf int g0/0", "sh run int g0/0"], ["sh ip ospf nei", "sh ip ospf int br", "sh ip proto", "sh run | sec ospf"]],
    w27_samerid: ["R2", ["sh ip proto", "sh ip ospf int", "sh run | sec ospf"], ["sh ip ospf nei", "sh ip int br", "sh run int g0/0"]],
    w33_nexthop: ["R1", ["sh ipv6 ro", "sh ipv6 ro static", "sh run | inc ipv6 route"], ["sh ipv6 int br", "sh ip ro", "sh ipv6 nei"]],
    w29_preempt: ["R1", ["sh stand br", "sh stand", "sh run int g0/1"], ["sh ip int br", "sh ip ro", "sh run int g0/0"]],
    w42_sshrefused: ["SW1", ["sh run | sec vty", "sh run", "sh run | inc transport"], ["sh ip ssh", "sh access-lists", "sh run | inc username"]],
    w50_rogue: ["SW1", ["sh ip dhcp snoop", "sh run | inc snooping"], ["sh ip dhcp snooping binding", "sh vlan br", "sh int tr"]]
  };
  for (const w of WHICH) {
    const [h, good, bad] = T[w.id];
    judge(w.id, h, good).forEach((j, k) => assert.ok(j.ok, `${w.id}: ${good[k]}`));
    judge(w.id, h, bad).forEach((j, k) => assert.ok(!j.ok && !j.free && (j.why || j.ios), `${w.id}: ${bad[k]}`));
    judge(w.id, h, w.near.flatMap(n => alts(n[0]))).forEach(j => assert.ok(!j.ok, `${w.id}: a command listed as wrong shows the answer`));
  }
});
test("every field offered in step 3 is in the output shown, whichever right command was typed", () => {
  let n = 0;
  for (const w of WHICH) {
    const lines = [...alts(w.a), ...alts(w.also || ""), "show running-config", "show ip protocols", "show interfaces status", "route print"].filter(Boolean);
    for (const h of w.at) judge(w.id, h, lines).forEach((j, k) => {
      if (!j.ok) { assert.ok(k >= alts(w.a).length + alts(w.also || "").filter(Boolean).length, `${w.id}: ${lines[k]} is listed as right`); return; }
      n++; assert.ok(j.marks && j.marks.length, `${w.id} ${lines[k]}: nothing marked`);
      assert.equal(w.f.length, 4); for (const f of w.f) assert.ok(f[2] && j.lines.some(l => l.includes(f[2])), `${w.id} ${lines[k]}: "${f[0]}" is offered but not in the output`);
      if (k < alts(w.a).length) assert.ok(!j.via, `${w.id}: ${lines[k]} is a taught command, so its own output must hold all four`);
    });
  }
  assert.ok(n > 60, "checked " + n);
});
test("show ip protocols answers the passive interface drill, which then reads show ip ospf interface", () => {
  const [j] = judge("w26_ospfempty", "R1", ["show ip protocols"]); assert.equal(j.via, "show ip ospf interface");
  const t = j.lines.join("\n"); assert.match(t, /Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5\n +No Hellos \(Passive interface\)/); assert.match(marked(j), /No Hellos/);
});
test("a command this lab cannot show costs no try", () => { assert.ok(judge("w17_trunkvlan", "SW1", ["show interfaces"])[0].free); });
test("only the deciding cells are marked: the wrong VLAN and its port, the VLAN with its empty Ports cell", () => {
  assert.equal(marked(judge("w16_wrongvlan", "SW1", ["show vlan brief"])[0]), "20 / Fa0/2");
  const [j] = judge("w18_svidown", "SW1", ["show vlan brief"]), head = j.lines.find(l => /^VLAN/.test(l)); assert.equal(marked(j).trim(), "30 /"); assert.equal(j.marks[1].a, head.indexOf("Ports"));
});
test("the blocked port drill prints Rapid PVST+ and both halves of the bridge IDs, and the trunk output leaves the blocked VLAN out of its last line", () => {
  const [s, t] = judge("w20_blocked", "SW3", ["show spanning-tree vlan 10", "show interfaces trunk"]), x = s.lines.join("\n");
  assert.match(x, /enabled protocol rstp/); assert.match(x, /Bridge ID[^]*Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec\n +Aging Time  300 sec\n\nInterface/); assert.ok(t.ok);
  const k = JSON.parse(L.run(`JSON.stringify((() => { const d = WHICHLAB.start(WHICH.find(x => x.id === "w20_blocked")); return WHICHLAB.show(d, "SW3", "show interfaces trunk").lines; })())`)), part = h => k.slice(k.findIndex(l => l.includes(h)) + 1).find(l => /^Gi0\/1 /.test(l)) || "";
  assert.match(part("allowed and active"), /\b10\b/); assert.doesNotMatch(part("forwarding state").replace(/^Gi0\/1/, ""), /\b10\b/);
});
test("neither the clue nor a reason gives away the command or the field", () => {
  const COMMON = /^(show|ip|ipv6|vlans?|ospf|on|the|g0\/\d|a|of|and|in|no|id|after|all|each|10|30|address|static|\d+)$/, words = s => s.toLowerCase().match(/[a-z0-9\/]+/g);
  for (const w of WHICH) {
    const secret = [...new Set([...words(w.a), ...words(w.f[0][0])])].filter(x => !COMMON.test(x)).map(x => x.replace(/s$/, "")), clue = words(w.task).map(x => x.replace(/s$/, ""));
    assert.deepEqual(secret.filter(x => clue.includes(x)), [], `${w.id}: these words are in its clue`);
    for (const r of [...Object.values(w.no), ...w.near.map(n => n[1])]) { assert.ok(!r.toLowerCase().includes(w.f[0][0].toLowerCase()), `${w.id}: "${r}" names the field`); for (const a of alts(w.a)) assert.ok(!r.includes(a), `${w.id}: "${r}" names the command`); }
  }
});
test("they never reach the practice exams or the readiness gate", () => {
  const { EXAM_BANK } = (c => ({ EXAM_BANK: c }))(require("fs").readFileSync(require("path").join(__dirname, "../../exam-bank.js"), "utf8"));
  for (const w of WHICH) { assert.ok(!EXAM_BANK.includes(w.id)); assert.ok(!EXAM_BANK.includes(w.task.slice(0, 40))); }
});
