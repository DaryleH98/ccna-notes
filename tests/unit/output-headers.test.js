// Output on Anki cards and CLI lab drills must look like the real device: a table always has its header row,
// and show ip interface brief rows have every column, spelled as IOS prints them.
const test = require("node:test"), assert = require("node:assert/strict");
const { load, ANKI, CLI } = require("../lib/load");
const plain = x => JSON.parse(JSON.stringify(x));
const anki = load("anki", ANKI), cli = load("cli-lab", CLI);
const snippets = [
  ...plain(anki.run(`BUILT_IN.filter(c => c.out).map(c => ({ where: "Anki day " + c.day + ": " + c.q, text: c.out }))`)),
  ...plain(cli.run(`ITEMS.filter(i => i.x).map(i => ({ where: "CLI lab day " + i.day + ": " + (i.q || i.task), text: i.x }))`)),
  ...require("../../scenario-bank.js").SCENARIO_BANK.filter(q => q.x).map(q => ({ where: "Scenario " + q.id, text: q.x }))
];
// [what kind of row, a row of that table, the header IOS prints above it]
const TABLES = [
  ["show ip interface brief", /^\S+\s+(\d+\.\d+\.\d+\.\d+|unassigned)\s+(YES|NO)\s/, /^Interface\s+IP-Address\s+OK\? Method Status\s+Protocol$/],
  ["show spanning-tree", /^\S+\s+(Root|Desg|Altn|Back)\s+(FWD|BLK|LRN|LIS|BKN)/, /^Interface\s+Role Sts Cost\s+Prio\.Nbr Type$/],
  ["show mac address-table", /^\s*\d+\s+[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}\s+(DYNAMIC|STATIC)\s/i, /^Vlan\s+Mac Address\s+Type\s+Ports$/],
  ["show vlan brief", /^\d+\s+\S+\s+(active|act\/unsup|suspended)\b/, /^VLAN Name\s+Status\s+Ports$/],
  ["show arp", /^Internet\s+\d+\.\d+\.\d+\.\d+\s/, /^Protocol\s+Address\s+Age \(min\)\s+Hardware Addr\s+Type\s+Interface$/],
  ["show interfaces status", /^\S+\s+.*\b(connected|notconnect|err-disabled|disabled)\s+\S+\s+(a-)?(full|half)\b/, /^Port\s+Name\s+Status\s+Vlan\s+Duplex\s+Speed\s+Type$/]
];

test("every output table has the header row IOS prints above it", () => {
  const bad = [];
  for (const { where, text } of snippets) {
    const lines = text.split("\n");
    for (const [cmd, rowRe, headRe] of TABLES) {
      const at = lines.findIndex(l => rowRe.test(l));
      if (at >= 0 && !lines.slice(0, at).some(l => headRe.test(l))) bad.push(`${where} (${cmd} row with no header)`);
    }
  }
  assert.deepEqual(bad, []);
});

test("show ip interface brief rows have all six columns, as IOS spells them", () => {
  const row = /^\S+\s+(\d+\.\d+\.\d+\.\d+|unassigned)\s+(YES|NO) (manual|DHCP|NVRAM|unset|TFTP|IPCP)\s+(up|down|administratively down)\s+(up|down)$/;
  const bad = [];
  for (const { where, text } of snippets) for (const l of text.split("\n")) {
    // anything that starts like a brief row (an interface then an address or unassigned) must be a complete one
    if (/^(Gi|Fa|Te|Se|Lo|Vl|Po|Tu|Et)\S*\d\s+(\d+\.\d+\.\d+\.\d+|unassigned)\s/i.test(l) && !row.test(l)) bad.push(`${where}: "${l}"`);
  }
  assert.deepEqual(bad, []);
});

test("the checks recognise the old short forms, so they cannot come back", () => {
  const full = /^\S+\s+(\d+\.\d+\.\d+\.\d+|unassigned)\s+(YES|NO) (manual|DHCP|NVRAM|unset|TFTP|IPCP)\s+(up|down|administratively down)\s+(up|down)$/;
  assert.ok(!full.test("Vlan20  10.2.2.1  YES  up  down"), "no Method column");
  assert.ok(!full.test("Gi0/2  10.1.1.1  admin down  down"), "admin down is not what IOS prints");
  assert.ok(full.test("GigabitEthernet0/2     10.1.1.1        YES manual administratively down down"));
  assert.ok(TABLES[1][1].test("Gi0/2  Altn BLK  4  128.2")); assert.ok(TABLES[1][1].test("Gi0/2               Desg BKN*4         128.2    P2p *ROOT_Inc"));
  assert.ok(TABLES[2][1].test("1  aaaa.0000.0001  DYNAMIC  Gi0/1"));
  assert.ok(TABLES[3][1].test("10 USERS  active  Gi0/1, Gi0/4"));
  assert.ok(TABLES[4][1].test("Internet  10.1.1.5  0  Incomplete"));
  assert.ok(TABLES[5][1].test("Gi0/5  connected  1  a-half  a-100"));
});
