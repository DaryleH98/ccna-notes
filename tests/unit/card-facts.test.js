// Facts found wrong or misleading in the full read of all Anki cards, and extras that did not belong under their card.
// Each test names the fault it stops from coming back.
const { test } = require("node:test"), assert = require("node:assert/strict"), { load } = require("../lib/load");
const L = load("anki", ["core.js", "objectives.js", "subnetwork.js", "diag.js", "examples.js", "cards.js", "memorize.js", "hints.js"]);
const CARDS = JSON.parse(L.run('JSON.stringify([...BUILT_IN, ...MEMO_NEW].map(c => ({ ...c, id: c.id || "k" + c.day + "_" + hash(c.kind + c.q) })))'));
const strip = s => String(s).replace(/<[^>]+>/g, ""), card = id => CARDS.find(c => c.id.startsWith(id)), ans = id => strip(card(id).a);
const examples = id => JSON.parse(L.run(`JSON.stringify(EXAMPLES_BY_CARD["${card(id).id}"] || [])`));

test("AAA with no default list: the console is the line IOS leaves out", () => {
  assert.match(ans("k48_k1n2"), /every line except the console/);
});
test("a key needs a hostname and a domain name, on both cards that ask", () => {
  for (const id of ["k42_q9k4", "k42_1013"]) { assert.match(ans(id), /hostname/); assert.match(ans(id), /domain/); }
  assert.match(ans("k42_q9k4"), /still the default/);
});
test("a native VLAN mismatch: wrong VLAN, a CDP log, and PVST+ blocking; never 'no error stops it'", () => {
  for (const id of ["k17_o82c", "k17_i9al"]) { assert.match(ans(id), /wrong VLAN/); assert.match(ans(id), /CDP/); assert.match(ans(id), /PVST\+[^.]*blocks VLANs/); }
  for (const c of CARDS) assert.doesNotMatch(strip(c.a), /No error stops it/i, c.q);
  assert.match(ans("k17_1fdh"), /except the native VLAN/);
});
test("mask octets: 0 is valid, and a split starts at the starting network, not always 0", () => {
  assert.match(ans("k13_1w3g"), /0 is valid too/);
  assert.match(ans("k13_9tpl"), /start at the starting network's own value/);
});
test("no card or hint says every SVI starts shut; LAG mode on is the AireOS rule", () => {
  const hints = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../anki/hints.js"), "utf8");
  for (const t of [hints, ...CARDS.map(c => strip(c.a))]) assert.doesNotMatch(t, /SVIs (?:also )?start shut/i);
  assert.match(ans("k58_1ss8"), /AireOS/);
});
test("the hint for 'root whatever the others do' does not point at root primary as the answer", () => {
  const h = JSON.parse(L.run("JSON.stringify(HINTS)"));
  assert.doesNotMatch(h[card("k20_3pda").id].join(" "), /macro command for it/);
  assert.match(ans("k20_3pda"), /root primary is not enough/);
});
test("extras belong to their card: no root election under EtherChannel, no voice VLAN under a printer", () => {
  const q = card("k23_1z00").q;
  for (const d of ["anki", "cli-lab"]) { const M = load(d, ["core.js", "subnetwork.js"]);
    assert.equal(JSON.parse(M.run(`JSON.stringify(SW.tasks(${JSON.stringify(q)}, { day: 23, sub: false }))`)).filter(t => t.kind === "stptie").length, 0, d); }
  assert.ok(JSON.parse(L.run('JSON.stringify(SW.tasks("A non root switch has two equal cost paths to the root. Tie breakers for its root port?", { day: 20, sub: false }))')).some(t => t.kind === "stptie"), "real election questions keep the lesson");
  assert.deepEqual(examples("k16_18gs").sort(), ["stp-portfast", "vlan-access-port"]);
});
