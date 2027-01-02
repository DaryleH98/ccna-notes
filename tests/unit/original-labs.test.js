// The CLI labs use this site's own names and addresses (January 2, 2027), and the simulator prints what each lab is about with them
const test = require("node:test"), assert = require("node:assert/strict");
const { load, CLI } = require("../lib/load"), { TOPOS } = require("../../cli-lab/topologies.js");
const sim = load("cli-lab", [...CLI, "devsim.js"]), labs = JSON.parse(sim.run(`JSON.stringify(ITEMS.filter(i => i.kind === "lab"))`));
// every step typed in order, as the CLI lab runs it
const play = id => JSON.parse(sim.run(`(() => { const s = ITEMS.find(i => i.id === "${id}").s.map(x => [x[0], alts(x[1])[0]]), d = DEV.create(s[0][0], s.map(x => x[1]), s.map(x => x[0]));
  return JSON.stringify(s.map(([p, c]) => [p + c, Array.from(DEV.run(d, (p.match(/\\(([^)]+)\\)/) || [, "exec"])[1], c, p) || []).join("\\n")])); })()`));
const last = id => play(id).at(-1)[1];

test("no lab or drawing uses names from someone else's lab files", () => {
  assert.ok(labs.length > 45);
  for (const l of labs) assert.doesNotMatch(JSON.stringify(l) + TOPOS[l.id], /jitl|jeremy/i, `Day ${l.day}`);
});

test("the tables each lab ends on are filled in", () => {
  assert.match(play("l17_h81r55").find(x => /show interfaces trunk/.test(x[0]))[1], /active in management domain\nGi0\/1 +10,20/);
  assert.match(last("l18_1rslg9w"), /10\.18\.20\.0\/24 is directly connected, Vlan20/);
  assert.match(last("l50_14huk0k"), /Total number of bindings: 4/);
  assert.match(last("l29_clsp7n"), /Standby 10\.29\.0\.1 +local +10\.29\.0\.100/); assert.doesNotMatch(play("l29_clsp7n").map(x => x[1]).join("\n"), /OSPF/);
  assert.match(last("l38_fcfemr"), /Pinging Files1 \[10\.38\.0\.41\]/);
});

test("a lab's own OSPF network moves the neighbor and its route together", () => {
  const o = play("l26_1efj2e4"); assert.match(o.find(x => /ospf neighbor/.test(x[0]))[1], /FULL\/\S+ .* 10\.26\.12\.2 /);
  assert.match(o.at(-1)[1], /^O +10\.2\.2\.0\/24 \[110\/2\] via 10\.26\.12\.2,/m);
});
