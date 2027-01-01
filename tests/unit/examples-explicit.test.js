// Device examples, read by someone new to the topic: every value has a source. An address, mask, prefix or MAC typed in an
// example's commands appears in one of its cards or is explained in its note, and a MAC that a card names shows up in the
// example's output (or the note says why not). The EUI-64 example once used 2001:db8:1::/64 with no word on where it came
// from, and the router's own MAC instead of the card's.
const NOT_ON_SCREEN = new Set(["ipv6-default-route 0.0.0.0", "acl-wildcard-20 255.255.240.0", "acl-wildcard-20 172.16.47.255"]);   /* addresses that are general facts, not values of the example */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), vm = require("vm"), path = require("path");
const { load } = require("../lib/load");
const ROOT = path.resolve(__dirname, "../..");
const { EXAMPLES } = require("../../tools/examples-src.js");
const L = load("anki", ["core.js", "cards.js"]);
L.run(`this.ALL = BUILT_IN.filter(x => DAYS[x.day]).map(x => ({ ...x, id: "k" + x.day + "_" + hash(x.kind + x.q) }))`);
const byId = new Map(L.get("ALL").map(x => [x.id, x])), plain = L.get("plainText");
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, "anki/examples.js"), "utf8"), ctx);
const BUILT = vm.runInContext("DEVICE_EXAMPLES", ctx);
const known = ex => [ex.note || "", ex.title || "", ...(ex.cards || []).map(id => byId.get(id)).filter(Boolean).map(c => plain(c.q + " " + c.a))].join(" ").toLowerCase();

test("every value typed in an example comes from its cards or its note", () => {
  const VAL = /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d+)?\b|\b[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){2,7}(?:\/\d+)?|\b[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}\b/gi;
  let n = 0; const bad = [];
  for (const ex of EXAMPLES) {
    const k = known(ex), typed = ex.steps.filter(([, c]) => !/^(show|ping|traceroute|tracert|nslookup|ipconfig|debug|clear|copy|end|exit|configure)/i.test(c)).map(([, c]) => c).join(" ");
    for (const v of new Set((typed.match(VAL) || []).filter(v => /[.:]/.test(v) && !/^\d+\.\d+$/.test(v)))) {
      n++; if (!k.includes(v.toLowerCase().replace(/\/\d+$/, "")) && !k.includes(v.toLowerCase())) bad.push(`${ex.key}: ${v}`);
    }
  }
  assert.ok(n > 80, `the check read ${n} values`);
  assert.deepEqual(bad, [], "say in the note where each value comes from (Where the values come from: ...)");
});

test("a MAC that a card names shows up in its example's output, or the note says why not", () => {
  const eui = m => { const b = m.replace(/\./g, "").match(/../g).map(x => parseInt(x, 16)); b[0] ^= 2; return [(b[0] << 8) | b[1], (b[2] << 8) | 0xff, 0xfe00 | b[3], (b[4] << 8) | b[5]].map(x => x.toString(16)).join(":"); };
  const WELL_KNOWN = /^(ffff\.ffff\.ffff|0100\.5e|3333\.)/i;
  let n = 0; const bad = [];
  for (const ex of EXAMPLES) {
    const out = (BUILT[ex.key] || { lines: [] }).lines.join("\n").toLowerCase(), note = (ex.note || "").toLowerCase();
    for (const id of ex.cards || []) { const c = byId.get(id); if (!c) continue;
      for (const m of new Set((plain(c.q + " " + c.a).match(/\b[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}\b/gi) || []).map(x => x.toLowerCase()))) {
        if (WELL_KNOWN.test(m)) continue; n++;
        if (!out.includes(m) && !out.includes(eui(m)) && !note.includes(m)) bad.push(`${ex.key}: card ${id} names ${m}`);
      } }
  }
  assert.ok(n >= 3, `the check read ${n} card MACs`);   /* the EUI-64, MAC table and HSRP cards */
  assert.deepEqual(bad, [], "use the card's MAC in the example (mac-address on a router interface), explain it in the note, or tie the card elsewhere");
});

// The STP example said "SW2 is root" but never showed SW2, so a learner could not tell which switch the root's MAC was.
test("a device the note names is shown in the example, or is only a neighbor introduced by its address", () => {
  const D = require("../../anki/examples.js").DEVICE_EXAMPLES;
  // read by hand: the note gives the unseen device's address or router ID, and nothing else is claimed about it
  const NEIGHBOR = ["ospf-neighbor-full", "ospf-dr-no-preempt", "ipv6-default-route", "dhcp-pool", "switch-management-ip", "static-next-hop", "static-longest-match", "static-default", "static-exit-interface", "ad-floating-static", "ad-static-beats-ospf"];
  let named = 0; const unseen = [];
  for (const [k, e] of Object.entries(D)) for (const x of new Set((e.note || "").match(/\b(?:SW|R|PC|DSW|ASW|SRV)\d+\b/g) || [])) {
    named++; if (!new RegExp("\\b" + x + "\\b").test(e.title + "\n" + e.lines.join("\n")) && !NEIGHBOR.includes(k)) unseen.push(`${k}: ${x}`);
  }
  assert.ok(named > 30, `the check read ${named} device names`);
  assert.deepEqual(unseen, [], "add a step on that device, or its address if it is only a next hop");
  assert.match(D["stp-roles"].lines.join("\n"), /SW2#[\s\S]*This bridge is the root[\s\S]*SW3#/);
});

// Whether a screen holds enough for a beginner to reach the note's conclusion is a judgment no pattern can make: 24 of 120
// examples failed it when they were first read that way. So each one is read, and its fingerprint recorded; a new or changed
// example fails here until someone has read it asking: from this screen alone, could a beginner conclude what the note says?
test("every example was read as a beginner sees it, after its last change", () => {
  const D = require("../../anki/examples.js").DEVICE_EXAMPLES, was = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "reviewed-examples.json"), "utf8"));
  const fp = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
  assert.ok(Object.keys(D).length >= 120);
  assert.deepEqual(Object.keys(D).filter(k => was[k] !== fp(D[k].title + D[k].lines.join("\n").replace(/\d\d:\d\d:\d\d(\.\d+)?/g, "") + D[k].note)), [],
    "read each one on screen (before and after shown? the device it names shown? the ACL applied? nothing left over from elsewhere?), then record it: node tools/reviewed.js examples");
});

test("an address or MAC the note relies on is on the screen, or the note says where it comes from", () => {
  const D = require("../../anki/examples.js").DEVICE_EXAMPLES, miss = []; let n = 0;
  for (const [k, e] of Object.entries(D)) { const [said, origin] = [e.note.split("Where the values come from")[0], e.note.split("Where the values come from")[1] || ""], scr = e.lines.join("\n").toLowerCase();
    for (const a of new Set(said.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b|\b[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}\b/gi) || [])) { n++; if (!scr.includes(a.toLowerCase()) && !origin.includes(a) && !NOT_ON_SCREEN.has(k + " " + a)) miss.push(`${k}: ${a}`); } }
  assert.ok(n > 40, `read ${n} addresses`); assert.deepEqual(miss, []);
});

test("every output and fault drill was read the same way, and its screen says which device and command it is", () => {
  const ITEMS = JSON.parse(load("cli-lab", ["core.js", "match.js", "drills.js"]).run(`JSON.stringify(ITEMS.filter(i => i.x).map(i => [i.day + " " + i.kind + " " + (i.kind === "fault" ? i.task : i.q), [i.x, i.q, i.sym || "", ...i.o, i.c, i.why].join("\\n"), i.x]))`));
  const was = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "reviewed-drills.json"), "utf8")), fp = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
  assert.ok(ITEMS.length >= 105, `read ${ITEMS.length} drills`);
  assert.deepEqual(ITEMS.filter(([k, v]) => was[k] !== fp(v)).map(([k]) => k), [], "could a beginner reach the answer from this screen, and is it the only one that fits? Then: node tools/reviewed.js drills");
  // not a command's output (log lines, a capture, JSON, a prompt), or naming the command would give the answer away
  const BARE = /^(\*?[A-Z][a-z]{2} \d|%|1 |HTTP|\{|PLAY|Agent|Prompt options|Neighbor ID[^\n]*Interface ID)/;
  assert.deepEqual(ITEMS.filter(([, , x]) => !/^(\S*[#>]|\$ |[A-Z]:\\)/m.test(x) && !BARE.test(x.trim())).map(([k]) => k), [], "start the screen with the prompt and the command");
});

test("every Anki card that shows output was read the same way", () => {
  const C = JSON.parse(load("anki", ["core.js", "cards.js", "memorize.js"]).run('JSON.stringify(BUILT_IN.filter(c => c.out).map(c => [c.id || "k" + c.day + "_" + hash(c.kind + c.q), c.out + c.q + c.a]))'));
  const was = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "reviewed-outputs.json"), "utf8")), fp = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
  assert.ok(C.length >= 42, `read ${C.length} cards`);
  assert.deepEqual(C.filter(([k, v]) => was[k] !== fp(v)).map(([k]) => k), [], "does the output prove the answer, would a device print it, and does no other answer fit? Then: node tools/reviewed.js cards");
});

// a backup that shares the main route's next hop fails with it; an owner's question led to the example that did this
test("a floating static in an example is a real backup: another next hop than the route it stands behind, and seen taking over", () => {
  const E = require("../../anki/examples.js").DEVICE_EXAMPLES; let seen = 0;
  for (const [k, e] of Object.entries(E)) for (const l of e.lines) {
    const v4 = l.match(/#ip route (\S+) \S+ (\d\S+) (\d+)$/), v6 = l.match(/#ipv6 route (\S+) (.+?) (\d+)$/), m = v4 || v6; if (!m || +m[3] < 2) continue;
    seen++;
    const main = [...e.lines.filter(x => x !== l && x.includes(`route ${m[1]} `)).map(x => x.split(" ").pop()), ...e.lines.filter(x => /Last update from/.test(x)).map(x => x.match(/from (\S+)/)[1])];
    assert.ok(main.length, `${k}: the main route is shown`); assert.ok(!main.includes(m[2]), `${k}: the backup uses the main route's next hop ${m[2]}`);
  }
  assert.ok(seen >= 2, `looked at ${seen}`);
  const t = E["ad-floating-static"].lines.join("\n");
  assert.match(t, /distance 110[\s\S]*10\.0\.13\.3 115[\s\S]*distance 110[\s\S]*shutdown[\s\S]*"static", distance 115[\s\S]*\* 10\.0\.13\.3[\s\S]*no shutdown[\s\S]*"ospf 1", distance 110/);
});
