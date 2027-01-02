// The Which command? drills (cli-lab/which.js): the output is the simulator's, each right device shows the deciding
// field, and no wording gives away a later step.
const test = require("node:test"), assert = require("node:assert/strict");
const { load, CLI } = require("../lib/load");
const L = load("cli-lab", [...CLI, "cmdinfo.js", "devsim.js"]);
L.run("globalThis.IOSDB = buildIosDb(ITEMS)");
const WHICH = JSON.parse(L.run("JSON.stringify(WHICH)"));
const judge = (id, host, lines) => JSON.parse(L.run(`(() => { const it = WHICH.find(x => x.id === ${JSON.stringify(id)}), d = WHICHLAB.start(it); return JSON.stringify(${JSON.stringify(lines)}.map(l => WHICHLAB.judge(it, d, ${JSON.stringify(host)}, l))); })()`));
const alts = a => a.split(" | "), marked = j => j.marks.map(m => j.lines[m.i].slice(m.a, m.b)).join(" / ");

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
    const out = JSON.parse(L.run(`(() => { const it = WHICH.find(x => x.id === ${JSON.stringify(w.id)}), d = DEV.create(it.pre[0][0], it.pre.map(s => s[1]), it.pre.map(s => s[0])); return JSON.stringify(it.pre.map(([p, l]) => Array.from(DEV.run(d, (p.match(/\\(([a-z0-9-]+)\\)#$/) || [, "exec"])[1], l, p) || []).map(x => x.t || x).join("\\n"))); })()`));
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
    w45_natinside: ["R1", ["sh ip nat stat", "sh run int g0/1", "sh run | inc interface|nat"], ["sh ip nat trans", "sh run | inc interface", "sh run | inc nat", "sh run int g0/2", "sh access-lists"]]
  };
  for (const w of WHICH) {
    const [h, good, bad] = T[w.id];
    judge(w.id, h, good).forEach((j, k) => assert.ok(j.ok, `${w.id}: ${good[k]}`));
    judge(w.id, h, bad).forEach((j, k) => assert.ok(!j.ok && !j.free && (j.why || j.ios), `${w.id}: ${bad[k]}`));
    judge(w.id, h, w.near.flatMap(n => alts(n[0].replace(/ \| include/g, "§")).map(c => c.replace("§", " | include")))).forEach(j => assert.ok(!j.ok, `${w.id}: a command listed as wrong shows the answer`));
  }
});
test("a command this lab cannot show costs no try", () => {
  assert.ok(judge("w45_natinside", "R1", ["show ip interface g0/1"])[0].free); assert.ok(judge("w17_trunkvlan", "SW1", ["show interfaces"])[0].free);
});
test("neither the clue nor a reason gives away the command or the field", () => {
  const COMMON = /^(show|ip|vlans?|ospf|on|the|g0\/\d|a|of)$/, words = s => s.toLowerCase().match(/[a-z0-9\/]+/g);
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
