// IOS prompts (anki/modes.js, the same file in cli-lab/): which text is a prompt, and what each mode is said to be.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { PROMPTS } = require("../../anki/modes.js");
const found = s => [...s.matchAll(PROMPTS.RE)].map(m => (m[2] || "") + m[3]).filter(PROMPTS.isPrompt);

test("prompts are found where IOS prints them, and ordinary text is left alone", () => {
  const cases = {
    "R1(config-if)# standby version 2": ["R1(config-if)#"], "SW1(config-if-range)#switchport mode access": ["SW1(config-if-range)#"],
    "Router>enable": ["Router>"], "R1#show ip route": ["R1#"], "ASW1#show etherchannel summary": ["ASW1#"],
    "(config)# global config, (config-if)# interface config": ["(config)#", "(config-if)#"], "R1(dhcp-config)#network 10.1.1.0": ["R1(dhcp-config)#"],
    "enable password > enable secret": [], "a > b and x#y": [], "10.1.1.0/24 > 10.2.0.0": [], "the # prompt": [], "C:\\>ipconfig": []
  };
  for (const [s, want] of Object.entries(cases)) assert.deepEqual(found(s), want, s);
});

test("each mode names itself, the device, how you got there and how to leave", () => {
  const i = PROMPTS.info("R1(config-if)#", "R1(config)#interface g0/0\n");
  assert.equal(i.name, "Interface configuration mode"); assert.equal(i.kind, "router"); assert.equal(i.here, "g0/0");
  assert.match(i.what, /IP address/); assert.match(i.reach, /interface NAME/); assert.match(i.leave, /end returns straight to R1#/);
  assert.match(PROMPTS.info("SW1(config-if)#", "").what, /switch port/, "on a switch, config-if is a switch port");
  assert.equal(PROMPTS.info("DSW1(config-if)#", "").kind, "switch");
  assert.equal(PROMPTS.info("R1>", "").name, "User EXEC mode"); assert.match(PROMPTS.info("R1#", "").name, /Privileged EXEC/);
  assert.equal(PROMPTS.info("R1(config-subif)#", "interface g0/0.10\n").here, "g0/0.10");
  assert.equal(PROMPTS.info("SW1(config-if-range)#", "interface range f0/1 - 4, f0/7\n").here, "f0/1 - 4, f0/7");
  assert.equal(PROMPTS.info("SW1(config-if)#", "interface vlan 10\n").here, "vlan 10");
  assert.equal(PROMPTS.info("R1(config-if)#", "Entering interface GigabitEthernet0/0, so you can").here, "GigabitEthernet0/0");
  for (const k of Object.keys(PROMPTS.LIST)) {
    const p = k.length > 1 ? `R1(${k})#` : "R1" + k, e = PROMPTS.LIST[k];
    assert.ok(PROMPTS.info(p, ""), p); assert.ok(e[0] && (e[1] || e[2]) && e[3], k + " has a name, a meaning and how to get there");
  }
});

test("every prompt the CLI lab, the notes and the cards use is explained", () => {
  const ROOT = path.resolve(__dirname, "../.."), seen = new Set();
  const files = [...fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f)), "cli-lab/drills.js", "anki/cards.js"];
  for (const f of files) for (const m of fs.readFileSync(path.join(ROOT, f), "utf8").matchAll(/[A-Za-z][\w-]*\(([a-z][\w-]*)\)#/g)) seen.add(m[1]);
  const missing = [...seen].filter(k => !PROMPTS.LIST[k]);
  assert.deepEqual(missing, [], "add these modes to anki/modes.js");
  assert.equal(fs.readFileSync(path.join(ROOT, "anki/modes.js"), "utf8"), fs.readFileSync(path.join(ROOT, "cli-lab/modes.js"), "utf8"));
});

test("every mode has an example prompt, example commands and a common mistake, and the CLI lab's reference sheet lists them all", () => {
  for (const k of Object.keys(PROMPTS.LIST)) {
    const m = PROMPTS.MORE[k];
    assert.ok(m && m.eg && m.cmds && m.mistake.length > 30, k);
    assert.deepEqual(found(m.eg), [m.eg], k + ": the example is a prompt the app marks");
    assert.equal(PROMPTS.info(m.eg, "").key, k, k + ": and it means this mode");
  }
  assert.match(PROMPTS.info("R1(config-if)#", "").mistake, /ip address belongs here/);
  assert.match(PROMPTS.info("R1(config-if)#", "").leave, /^interface NAME moves straight to another interface/);
  global.PROMPTS = PROMPTS;
  delete require.cache[require.resolve("../../cli-lab/refs.js")];
  const { REF_SHEETS } = require("../../cli-lab/refs.js");
  const sheet = REF_SHEETS.find(r => r.id === "modes");
  assert.ok(sheet && sheet.rows.length === Object.keys(PROMPTS.LIST).length && sheet.head.length === 5);
  assert.ok(sheet.rows.every(r => r.length === 5 && r.every(Boolean)));
});
