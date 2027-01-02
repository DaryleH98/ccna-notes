// An IPv6 static route with only an exit interface. Cisco's IPv6 static routing guide shows IOS taking it on GigabitEthernet ("the packet
// destination is used as the next-hop address"). On Ethernet no router answers for a remote destination (no proxy ND), so it forwards nothing there.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { load, ROOT } = require("../lib/load");
const sim = load("cli-lab", ["core.js", "match.js", "devsim.js"]), DEV = sim.run("DEV"), C = "R1(config)#", E = "R1#";
const modeOf = p => (p.match(/\(([a-z0-9-]+)\)#$/) || [, "exec"])[1];
const run = steps => { const d = DEV.create("R1#", steps.map(s => s[1]), steps.map(s => s[0])); let o = ""; for (const [p, l] of steps) o = Array.from(DEV.run(d, modeOf(p), l, p) || []).map(x => typeof x === "string" ? x : x.t || "").join("\n"); return o; };
const OUT = [C, "ipv6 route 2001:db8:7::/64 g0/0"], ping = [E, "ping 2001:db8:7::1"];

test("the simulator takes the route and lists it, but a ping through it fails until a next hop is given", () => {
  assert.doesNotMatch(run([OUT]), /%/); assert.match(run([OUT, [E, "show ipv6 route"]]), /S\s+2001:DB8:7::\/64 \[1\/0\]\n\s+via GigabitEthernet0\/0, directly connected/);
  assert.match(run([OUT, ping]), /\n\.\.\.\.\.\nSuccess rate is 0 percent \(0\/5\)/);
  assert.match(run([[C, "ipv6 route 2001:db8:7::/64 2001:db8:0:12::2"], ping]), /Success rate is 100 percent/, "next hop");
  assert.match(run([[C, "ipv6 route 2001:db8:7::/64 g0/0 fe80::2"], ping]), /Success rate is 100 percent/, "interface and next hop");
  assert.match(run([OUT, [C, "ipv6 route 2001:db8:7::1/128 2001:db8:0:12::2"], ping]), /Success rate is 100 percent/, "a longer prefix with a next hop wins");
  assert.match(run([OUT, [E, "ping 2001:db8:0:12::2"]]), /Success rate is 100 percent/, "the neighbor on the link itself is not affected");
  assert.match(run([[C, "ip route 10.7.0.0 255.255.0.0 g0/0"], [E, "ping 10.7.0.1"]]), /Success rate is 100 percent/, "IPv4 has proxy ARP, so the same form works there");
});

test("Day 33's notes, its example and the card all say it: accepted, but give a next hop on Ethernet", () => {
  const plain = s => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), page = plain(fs.readFileSync(path.join(ROOT, fs.readdirSync(ROOT).find(f => f.startsWith("day-33"))), "utf8"));
  const card = load("anki", ["glossary.js", "cards.js"]).get("BUILT_IN").find(c => /with no next hop create/.test(c.q)), ex = require("../../anki/examples.js").DEVICE_EXAMPLES["ipv6-directly-attached"];
  for (const [where, t] of [["notes", page.slice(page.indexOf("A link-local next hop must"), page.indexOf("Exam focus", page.indexOf("A link-local next hop must")))], ["example", ex.note], ["card", plain(card.a)]]) {
    assert.match(t, /IOS (accepts and )?installs it/, where); assert.match(t, /proxy ND/, where); assert.match(t, /give a next hop/i, where); assert.doesNotMatch(t, /not allowed/, where); }
});
