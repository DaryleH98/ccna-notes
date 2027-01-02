// The Packet Tracer checklists (pt-labs.js): the rows, the command check, and the pages that carry them
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../.."), { PT_LABS, ptSame, ptDay } = require("../../pt-labs.js");
const pages = fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f));

test("every checklist has its own id, a day, tasks and a first command; a day with two names both", () => {
  assert.ok(PT_LABS.length >= 29, `${PT_LABS.length} checklists`);
  assert.equal(new Set(PT_LABS.map(l => l.id)).size, PT_LABS.length, "no id twice");
  for (const l of PT_LABS) {
    assert.match(l.id, new RegExp(`^${l.day}[a-z]?$`), l.id);
    assert.ok(l.tasks.length >= 2 && l.tasks.every(t => t.trim() === t && t.length > 3), `${l.id}: tasks`);
    assert.ok(l.cmd && !/[<>`]/.test(l.cmd + l.tasks.join()), `${l.id}: plain text`);
    if (PT_LABS.filter(x => x.day === l.day).length > 1) assert.ok(l.name, `${l.id}: two on one day need names`);
  }
});

test("the script is on exactly the days that have a checklist, and in the offline copy", () => {
  let seen = 0;
  for (const f of pages) {
    const has = /<script src="pt-labs\.js\?v=[0-9a-f]{8}">/.test(fs.readFileSync(path.join(ROOT, f), "utf8")), want = PT_LABS.some(l => l.day === +f.slice(4, 6));
    assert.equal(has, want, f); seen += has;
  }
  assert.equal(seen, new Set(PT_LABS.map(l => l.day)).size);
  assert.match(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), /pt-labs\.js/);
});

test("no .pkt file is in the site", () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => /^(node_modules|\.git)$/.test(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [e.name]);
  assert.deepEqual(walk(ROOT).filter(f => /\.pk[ta]$/i.test(f)), []);
});

test("the first command may be shortened as in IOS, and nothing else passes", () => {
  for (const [a, b, ok] of [["sh ip int br", "show ip interface brief", true], ["SHOW  ip route ", "show ip route", true], ["nslookup", "nslookup", true],
    ["show ip", "show ip route", false], ["show ip route now", "show ip route", false], ["show vlan", "show ip route", false], ["", "show ip route", false], ["s i r", "show ip route", false]]) assert.equal(ptSame(a, b), ok, `${a} / ${b}`);
});

test("a study day changes at 4 am", () => {
  const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).getTime();
  assert.equal(ptDay(at(5, 23)), ptDay(at(6, 3, 59)), "past midnight is still the evening's study day");
  assert.notEqual(ptDay(at(6, 3, 59)), ptDay(at(6, 4)));
});
