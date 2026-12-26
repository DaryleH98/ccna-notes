// CLI lab command cards as typing drills: answers with blanks, which cards become typed, and at which prompt.
const test = require("node:test"), assert = require("node:assert/strict");
const { load, CLI } = require("../lib/load");
const plain = x => JSON.parse(JSON.stringify(x));
const cli = load("cli-lab", CLI);
const { acceptsFilled, fillBlanks, sampleOf, hasBlank, blankHint } = cli.run("({ acceptsFilled, fillBlanks, sampleOf, hasBlank, blankHint })");
const typed = plain(cli.run(`(() => { const db = buildIosDb(ITEMS); return ITEMS.filter(i => i.kind === "recall").map(it => ({ q: it.q, a: it.a, sec: it.sec, steps: typedSteps(it, db) })); })()`));
const card = re => typed.find(c => re.test(c.q));

test("blanks accept your own valid values and reject bad ones", () => {
  const yes = [["host BRANCH1", "hostname NAME"], ["hostname R9", "hostname NAME"], ["ip add 10.1.1.1 255.255.255.0", "ip address IP MASK"], ["ip address 192.168.5.1 255.255.255.252", "ip address IP MASK"],
    ["desc Link to the core switch", "description TEXT"], ["banner motd # Authorized only #", "banner motd # text #"], ["banner motd $ Keep out $", "banner motd # text #"],
    ["ip route 0.0.0.0 0.0.0.0 10.0.0.2", "ip route 0.0.0.0 0.0.0.0 NEXT"], ["ip route 172.16.0.0 255.255.0.0 10.0.0.2", "ip route NET MASK NEXTHOP"],
    ["spanning-tree vlan 10 cost 19", "spanning-tree vlan 10 cost N"], ["enable secret Cisco123", "enable secret PASS"], ["password cisco", "password X"], ["ping 8.8.8.8", "ping IP"],
    ["conf t", "configure terminal"], ["sh ip int br", "show ip interface brief"]];
  for (const [t, a] of yes) assert.ok(acceptsFilled(t, a), `"${t}" should match "${a}"`);
  const no = [["hostname", "hostname NAME"], ["hostname R1 extra", "hostname NAME"], ["ip address 10.1.1.1 255.255.255.7", "ip address IP MASK"], ["ip address 10.1.1.300 255.255.255.0", "ip address IP MASK"],
    ["ip address 10.1.1.1", "ip address IP MASK"], ["banner motd # unfinished", "banner motd # text #"], ["banner motd ##", "banner motd # text #"], ["spanning-tree vlan 10 cost abc", "spanning-tree vlan 10 cost N"],
    ["ping", "ping IP"], ["ip route 0.0.0.0 0.0.0.0", "ip route 0.0.0.0 0.0.0.0 NEXT"], ["description", "description TEXT"], ["ip address IP MASK", "ip address IP MASK"]];   // a literal blank that is not a valid value
  for (const [t, a] of no) assert.ok(!acceptsFilled(t, a), `"${t}" should not match "${a}"`);
  assert.equal(fillBlanks("host BRANCH1", "hostname NAME"), "hostname BRANCH1");
});

test("every answer without blanks behaves exactly as before", () => {
  const { accepts } = cli.run("({ accepts })"), items = plain(cli.get("ITEMS")).filter(i => i.kind === "type");
  for (const it of items) for (const t of [it.ans.split(" | ")[0], "nonsense command", it.ans.split(" | ")[0] + " extra"]) assert.equal(acceptsFilled(t, it.ans), accepts(t, it.ans), `${t} vs ${it.ans}`);
});

test("about 80 command cards become typing drills, and every step accepts its own example answer", () => {
  const t = typed.filter(c => c.steps);
  assert.ok(t.length >= 78, `${t.length} typed`);
  const bad = [];
  for (const c of t) for (const [p, a] of c.steps) {
    if (!acceptsFilled(sampleOf(a), a)) bad.push(`${c.q}: own example "${sampleOf(a)}" rejected`);
    if (!/^(R1|SW1)(>|#|\([a-z-]+\)#)$|^C:\\>$/.test(p)) bad.push(`${c.q}: odd prompt ${p}`);
  }
  assert.deepEqual(bad, []);
});

test("cards that ask what something means stay flashcards", () => {
  for (const re of [/^Router> means/, /^Route code C/, /^Mask for \/24/, /^Default VLAN on every port/, /^A PC can't reach its gateway: what do you check first/, /runs at which prompt/, /^Default bridge priority/, /^Root port/])
    assert.equal(card(re) && card(re).steps, null, String(re));
});

test("the right device and mode for each command", () => {
  const at = re => card(re).steps.map(s => s[0]).join(" → ");
  assert.equal(at(/^Enter privileged EXEC/), "R1>");
  assert.equal(at(/^Enter global config/), "R1#");
  assert.equal(at(/^Name the device BRANCH1/), "R1(config)#");
  assert.equal(at(/^Bring an interface up/), "R1(config-if)#");
  assert.equal(at(/^Pick the console line/), "R1(config)#");
  assert.equal(at(/^Subinterface for VLAN 20 on R1/), "R1(config)#");
  assert.equal(at(/^Tag a subinterface/), "R1(config-subif)#");
  assert.equal(at(/^Turn on routing on a Layer 3 switch/), "SW1(config)#");
  assert.equal(at(/^Put the port in VLAN 10/), "SW1(config-if)#");
  assert.equal(at(/^Allow only VLANs 10 and 20/), "SW1(config-if)#");
  assert.equal(at(/^Windows IP settings/), "C:\\>");
  assert.equal(at(/^Give G0\/0 the address 10.0.12.1\/24 and turn it on/), "R1(config)# → R1(config-if)# → R1(config-if)#");
  assert.equal(at(/^Console password ccna, required/), "R1(config)# → R1(config-line)# → R1(config-line)#");
  assert.equal(at(/^Create VLAN 10 named SALES/), "SW1(config)# → SW1(config-vlan)#");
  assert.deepEqual(card(/^Fix it, to save/).steps, [["R1#", "copy run start"]], "the note in brackets is not typed");
});

test("every typed step is a real command in its mode (by the lab's own command tree)", () => {
  const bad = plain(cli.run(`(() => { const db = buildIosDb(ITEMS), out = [];
    for (const it of ITEMS.filter(i => i.kind === "recall")) { const st = typedSteps(it, db); if (!st) continue;
      for (const [p, a] of st) { const m = modeOf(p); if (!isIos(m)) continue; const r = parseLine(db, m, sampleOf(a)).st;
        if (r !== "ok" && !/^(erase|banner|spanning-tree vlan \\d+ port-priority|switchport trunk allowed)/.test(a)) out.push(it.q + ": " + a + " at " + p + " is " + r); } }
    return out; })()`));
  assert.deepEqual(bad, []);
});

test("a right command with a wrong value says which value is wrong", () => {
  assert.match(blankHint("ip address 10.1.1.1 255.255.255.7", "ip address IP MASK"), /255\.255\.255\.7 is not a valid subnet mask/);
  assert.match(blankHint("ip add 10.1.1.300 255.255.255.0", "ip address IP MASK"), /10\.1\.1\.300 is not a valid IPv4 address/);
  assert.match(blankHint("spanning-tree vlan 10 cost abc", "spanning-tree vlan 10 cost N"), /abc is not a valid number/);
  assert.match(blankHint("ip address 10.1.1.1", "ip address IP MASK"), /missing its subnet mask/);
  assert.equal(blankHint("show ip route", "ip address IP MASK"), null, "a different command gets the usual hint");
  assert.equal(blankHint("conf t", "configure terminal"), null);
});
