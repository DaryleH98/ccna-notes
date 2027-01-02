// The labs of Days 28, 42 and 45, rewritten on January 2, 2027 from the v2.0 topics, and the simulator faults found while writing them
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../.."), { load, CLI } = require("../lib/load"), { TOPOS } = require("../../cli-lab/topologies.js");
const sim = load("cli-lab", [...CLI, "devsim.js"]);
const labs = JSON.parse(sim.run(`JSON.stringify(ITEMS.filter(i => i.kind === "lab" && [28, 42, 45].includes(i.day)))`));
// every step typed in order, as the CLI lab runs it: { "prompt command": what it printed the last time }
const play = steps => JSON.parse(sim.run(`(() => { const s = ${JSON.stringify(steps.map(([p, c]) => [p, c.split(" | ")[0]]))}, d = DEV.create(s[0][0], s.map(x => x[1]), s.map(x => x[0]));
  return JSON.stringify(s.map(([p, c]) => [p + c, Array.from(DEV.run(d, (p.match(/\\(([^)]+)\\)/) || [, "exec"])[1], c, p) || []).join("\\n")])); })()`));

test("each lab keeps its id, and draws the day page's own topology", () => {
  assert.deepEqual(labs.map(l => l.id).sort(), ["l28_171ai74", "l42_qwyemv", "l45_fo9iyc"]);
  for (const l of labs) {
    const f = fs.readdirSync(ROOT).find(x => x.startsWith(`day-${l.day}-`)), s = fs.readFileSync(path.join(ROOT, f), "utf8"), lab = s.slice(s.indexOf('id="lab"'));
    assert.equal(TOPOS[l.id], lab.slice(lab.indexOf('<figure class="topo"'), lab.indexOf("</figure>") + 9).replace(/\s*\n\s*/g, " "), `Day ${l.day}`);
    assert.match(lab, /<ol class="tasks" data-set="2">/, `Day ${l.day}: the old lab's ticks are not shown on new tasks`);
    assert.match(s, /labKey = 'lab\.' \+ day/, `Day ${l.day}`);
  }
});

test("no step is refused, and every show command prints what the lab is about", () => {
  const outs = Object.fromEntries(labs.map(l => [l.day, play(l.s)])); let n = 0;
  for (const [d, rows] of Object.entries(outs)) for (const [c, out] of rows) { n++; assert.doesNotMatch(out, /^% ?(Invalid|Incomplete|Ambiguous|Unknown)|does not model/m, `Day ${d}: ${c}`); }
  assert.ok(n > 60, `${n} steps`);
  const nbr = outs[28].filter(x => /show ip ospf neighbor/.test(x[0])).map(x => x[1]);
  assert.match(nbr[0], /^10\.28\.0\.1 .*FULL\/ {2}-.* 172\.20\.9\.1 /m, "the neighbor's address is the one typed on R1"); assert.doesNotMatch(nbr[1], /FULL/); assert.match(nbr[2], /FULL/);
  assert.match(outs[42].at(-1)[1], /SSH Enabled - version 2\.0/);
  const nat = outs[45].filter(x => /translations/.test(x[0]) && /show/.test(x[0])).map(x => x[1]);
  assert.match(nat[0], /^--- 198\.51\.100\.4 +10\.45\.10\.10/m); assert.match(nat[1], /198\.51\.100\.4:\d+ +10\.45\.10\.10/); assert.match(nat[1], /198\.51\.100\.2:\d+ +10\.45\.20\.10/);
});

test("exec-timeout is kept: shown in the running config, 10 0 is the default, no turns it off, and wrong values are refused", () => {
  const L = "SW1(config-line)#", cfg = [L, "do show running-config"], last = (...c) => play([["SW1(config)#", "line vty 0 15"], ...c.map(x => [L, x]), cfg]).at(-1)[1];
  assert.equal((last("exec-timeout 3 0").match(/^ exec-timeout 3 0$/gm) || []).length, 2, "both VTY blocks");
  assert.doesNotMatch(last("exec-timeout 3 0", "exec-timeout 10 0"), /exec-timeout/); assert.match(last("no exec-timeout"), /exec-timeout 0 0/);
  assert.match(play([["SW1(config)#", "line vty 0 15"], [L, "exec-timeout"]]).at(-1)[1], /% Incomplete command/); assert.match(play([["SW1(config)#", "line vty 0 15"], [L, "exec-timeout 99999"]]).at(-1)[1], /% Invalid input/);
  assert.match(play([["SW1(config)#", "line con 0"], [L, "exec-timeout 0 0"], cfg]).at(-1)[1], /^line con 0\n exec-timeout 0 0$/m);
});

test("deleting the RSA key turns SSH off, and a new key turns it on again", () => {
  const C = "SW1(config)#", o = play([[C, "crypto key generate rsa modulus 2048"], [C, "ip ssh version 2"], [C, "crypto key zeroize rsa"], [C, "do show ip ssh"], [C, "crypto key zeroize rsa"], [C, "crypto key generate rsa modulus 2048"], [C, "do show ip ssh"]]).map(x => x[1]);
  assert.match(o[2], /%SSH-5-DISABLED/); assert.match(o[3], /^SSH Disabled/); assert.match(o[4], /No Signature RSA Keys/); assert.match(o[6], /^SSH Enabled - version 2\.0/);
});
