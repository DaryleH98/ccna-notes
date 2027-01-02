// Deleting access lists the way IOS does it. Cisco, IP Access List Entry Sequence Numbering: "You cannot delete an entry from a numbered
// access list; trying to do so will delete the entire access list." IP Access List Overview: when the list an interface names does not exist, or is
// empty, all packets pass.
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("../lib/load");
const sim = load("cli-lab", ["core.js", "match.js", "devsim.js"]), DEV = sim.run("DEV");
const modeOf = p => (p.match(/\(([a-z0-9-]+)\)#$/) || [, "exec"])[1], C = "R1(config)#", I = "R1(config-if)#", E = "R1#";
const run = steps => { const d = DEV.create("R1#", steps.map(s => s[1]), steps.map(s => s[0])); let o = ""; for (const [p, l] of steps) o = Array.from(DEV.run(d, modeOf(p), l, p) || []).map(x => typeof x === "string" ? x : x.t || "").join("\n"); return o; };
const LISTS = [["1", "deny host 192.168.1.50", "permit any"], ["99", "deny 10.0.0.0 0.0.0.255", "permit any"], ["1300", "deny host 192.168.1.50", "permit any"], ["100", "deny tcp any host 10.0.12.2 eq 80", "permit ip any any"], ["199", "deny icmp any any", "permit ip any any"], ["2000", "deny udp any any eq 53", "permit ip any any"]];

test("no access-list N followed by one line deletes the whole numbered list, standard and extended", () => {
  for (const [n, a, b] of LISTS) for (const last of [b, a, ""]) {
    const typed = [[C, `access-list ${n} ${a}`], [C, `access-list ${n} ${b}`]], listed = new RegExp(`IP access list ${n}\\b`);
    assert.match(run([...typed, [E, "show access-lists"]]), listed, `ACL ${n} is there first`);
    assert.doesNotMatch(run([...typed, [C, `no access-list ${n} ${last}`.trim()], [E, "show access-lists"]]), listed, `no access-list ${n} ${last}`);
    assert.doesNotMatch(run([...typed, [C, `no access-list ${n} ${last}`.trim()], [E, "show running-config"]]), new RegExp(`^access-list ${n} `, "m"));
  }
});

test("one line goes with its sequence number, and the rest stay", () => {
  for (const [n, a, b] of LISTS) { const ext = (+n >= 100 && +n <= 199) || +n >= 2000, N = `R1(config-${ext ? "ext" : "std"}-nacl)#`;
    const out = run([[C, `access-list ${n} ${a}`], [C, `access-list ${n} ${b}`], [C, `ip access-list ${ext ? "extended" : "standard"} ${n}`], [N, "no 20"], [E, "show access-lists"]]);
    assert.match(out, new RegExp(`IP access list ${n}\\n\\s+10 deny`), n); assert.doesNotMatch(out, /\b20 permit/, n); }
});

test("an interface whose list was deleted, or left empty, passes all packets, and still names the list", () => {
  const block = [[C, "access-list 1 deny any"], [C, "interface g0/0"], [I, "ip access-group 1 in"]], ping = [E, "ping 10.0.12.2"];
  assert.match(run([...block, ping]), /Success rate is 0 percent/, "the list blocks first");
  assert.match(run([...block, [C, "no access-list 1 deny any"], ping]), /Success rate is 100 percent/, "no list, so nothing is filtered");
  assert.match(run([...block, [C, "no access-list 1"], [E, "show ip interface g0/0"]]), /Inbound  access list is 1/, "the interface command is still there");
  assert.match(run([...block, [C, "ip access-list standard 1"], ["R1(config-std-nacl)#", "no 10"], ping]), /Success rate is 100 percent/, "an empty list filters nothing");
  assert.match(run([...block, [C, "no access-list 1"], [C, "access-list 1 deny host 192.168.9.9"], ping]), /Success rate is 0 percent/, "the first line typed again brings back the implicit deny");
});
