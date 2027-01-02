// Tight wording (CLAUDE.md rule 9). A hedge ("usually", "in practice", "e.g.") often hides the exception that should be
// named. Every answer with one was read; a new or edited one needs the same look, then its id and fingerprint go in
// reviewed-hedges.json. Diagrams inside an answer must fit a phone.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { load } = require("../lib/load");
const L = load("anki", ["core.js", "cards.js", "memorize.js"]);
const ALL = JSON.parse(L.run(`JSON.stringify([...BUILT_IN, ...MEMO_NEW].map(x => ({ id: x.id || "k" + x.day + "_" + hash(x.kind + x.q), q: x.q, html: x.a, a: plainText(x.a) })))`));
const fp = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
const HEDGE = /\b(usually|generally|typically|normally|often|mostly|basically|something|somehow|in practice|e\.g\.|etc|kind of|sort of|roughly|probably|some|may|might|quite|fairly)\b/i;

test("every answer with a hedge word has been read for the exception it hides", () => {
  const reviewed = JSON.parse(fs.readFileSync(path.join(__dirname, "reviewed-hedges.json"), "utf8"));
  const hedged = ALL.filter(c => HEDGE.test(c.a));
  assert.ok(ALL.length > 1000 && hedged.length > 10, `read ${ALL.length} answers, ${hedged.length} with a hedge`);
  assert.ok(!HEDGE.test("Metcalf, someone, mayor"), "a hedge inside a longer word does not count");
  assert.deepEqual(hedged.filter(c => reviewed[c.id] !== fp(c.a)).map(c => `${c.id}: ${c.a.slice(0, 100)}`), [], "name the exception instead of hedging, or record the card in reviewed-hedges.json");
});

test("a diagram in an answer fits a phone: 34 characters a line", () => {
  const dias = ALL.flatMap(c => [...c.html.matchAll(/<span class="dia">([\s\S]*?)<\/span>/g)].map(m => [c.id, m[1]]));
  assert.ok(dias.length >= 1, "the check found the diagrams");
  for (const [id, d] of dias) for (const line of d.split("\n")) assert.ok(line.length <= 34, `${id}: ${line.length} characters: ${line}`);
});

test("the class chart's numbers follow from its bits: Start adds the place values, End is one below the next Start", () => {
  const D = load("anki", ["core.js", "diag.js"]), html = D.run("classChart()"), cells = [...html.split('class="ck"')[0].matchAll(/<span class="cb (\w+)">([^<]*)<\/span>/g)].map(m => [m[1], m[2]]), rows = [0, 1, 2, 3, 4].map(r => cells.slice(r * 7, r * 7 + 7));
  assert.equal(cells.length, 35); const start = r => [128, 64, 32, 16].reduce((n, p, k) => n + p * +rows[r][k][1], 0);
  rows.forEach((row, r) => { assert.equal(+row[4][1], start(r)); assert.equal(+row[5][1], r < 4 ? start(r + 1) - 1 : 255); assert.equal(row.slice(0, 4).filter(c => c[1] === "1").length, r); assert.equal(row.findIndex(c => c[0] === "stop"), r < 4 ? r : -1); });
  assert.deepEqual(rows.map(r => r[6][1]), ["/8", "/16", "/24", "none", "none"]);
  const blank = D.run("classChart(true)"); assert.equal((blank.match(/data-v=/g) || []).length, 33); assert.doesNotMatch(blank.replace(/<[^>]+>/g, " "), /191|223|\/16/, "nothing shown before a tap");
});

test("the AD table: the default distances, what v2.0 names first, and the same numbers as the card and the simulator", () => {
  const D = load("anki", ["core.js", "diag.js"]), html = D.run("adChart()"), read = h => Object.fromEntries([...h.matchAll(/<b class="k">([^<]*)<\/b><span class="s">([^<]+)<\/span><span class="cb \w+">(\d+)</g)].map(m => [m[2], +m[3]])), [main, rest] = html.split("Rare"), ad = read(main);
  assert.deepEqual(read(rest), { "EIGRP summary": 5, IGRP: 100, "IS&#8209;IS": 115, EGP: 140, ODR: 160, NHRP: 250, "DHCP default": 254, Unknown: 255 }, "the rest of Cisco's list");
  assert.deepEqual(ad, { Connected: 0, Static: 1, OSPF: 110, eBGP: 20, EIGRP: 90, RIP: 120, "EIGRP external": 170, iBGP: 200 });
  assert.deepEqual([...html.split("Background")[0].matchAll(/class="s">([^<]+)</g)].map(m => m[1]), ["Connected", "Static", "OSPF"], "topics 3.1 to 3.3; EIGRP, RIP and BGP are not named in v2.0");
  const card = ALL.find(c => c.q.startsWith("List the default ADs")).a.toLowerCase();
  for (const [k, v] of Object.entries(ad)) assert.ok(card.includes(`${k === "EIGRP external" ? "external eigrp" : k.toLowerCase()} ${v}`), `${k} ${v} on the card`);
  assert.doesNotMatch(D.run("adChart(true)").replace(/<[^>]+>/g, " "), /\b(1|20|90|110|120|170|200)\b/, "nothing shown before a tap");
});

test("the speed and duplex table follows the autonegotiation rules, and never names the cause before the answer", () => {
  const { load } = require("../lib/load"), D = load("anki", ["core.js", "diag.js", "cards.js"]), html = D.run("duplexChart()"), cells = [...html.matchAll(/<b class="k">([^<]+)<\/b>|<span class="cb \w+">([^<]+)<\/span>/g)].map(m => m[1] || m[2]), rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7)); assert.equal(rows.length, 5); assert.equal((html.match(/<b>Speed<\/b><b>Duplex<\/b>/g) || []).length, 3, "speed and duplex each have a column, for each end and for the outcome");
  for (const [s1, d1, s2, d2, s, d, link] of rows) {   // worked out from the rules, for two 10/100 ports
    const down = s1 !== "auto" && s2 !== "auto" && s1 !== s2, sp = s2 !== "auto" ? s2 : s1 === "auto" ? "100" : s1, du = d2 !== "auto" ? d2 : s1 === "auto" ? "full" : "half", near = d1 === "auto" ? "full" : d1;
    assert.deepEqual([s, d, link], down ? ["none", "none", "Down"] : [sp, du, near === du ? "Up" : "Up, errors"], `${s1} ${d1} with ${s2} ${d2}`); }
  assert.equal((D.run("duplexChart(true)").match(/data-v=/g) || []).length, 15); assert.doesNotMatch(D.run("duplexChart(true)").replace(/data-\w="[^"]*"/g, ""), /mismatch|errors|none|Down/i, "nothing given away");
  assert.deepEqual(D.run("JSON.stringify(BUILT_IN.filter(c => /duplex mismatch/i.test(c.q + c.a) && /\\bslow/.test(c.a)).map(c => c.q))"), "[]", "a mismatch leaves the speed alone: say throughput, not a slow link"); assert.match(html, /speed still 100/);
  const on = k => D.run(`BUILT_IN.filter(c => c.diag === '${k}').length`); assert.equal(on("duplex"), 4); assert.equal(on("duplexerr"), 4);
  assert.equal(D.run("DIAG_BLANK.duplexerr"), undefined, "a covered table on a find the cause card would be a hint");
});

test("the three guards: the table agrees with the cards and is never covered on a which feature card", () => {
  const { load } = require("../lib/load"), D = load("anki", ["core.js", "diag.js", "cards.js"]), html = D.run("guardChart()"), blank = D.run("guardChart(true)");
  const rows = [...html.matchAll(/<b class="k">([^<]+)<\/b><span class="cb \w+">([^<]+)<\/span><span class="cb \w+">([^<]+)<\/span><span class="cb \w+">([^<]+)</g)].map(m => m.slice(1).join("|"));
  assert.deepEqual(rows, ["Root guard|Better BPDU|Root inconsistent|Yes", "BPDU guard|Any BPDU|Err disabled|No, by hand", "Loop guard|BPDUs stop|Loop inconsistent|Yes"]);
  assert.equal((blank.match(/data-v=/g) || []).length, 9); assert.doesNotMatch(blank.replace(/data-\w="[^"]*"/g, ""), /inconsistent|disabled|better|any|stop|by hand/i, "nothing given away");
  const on = k => D.run(`BUILT_IN.filter(c => c.diag === '${k}').length`); assert.equal(on("guards"), 2); assert.equal(on("guardsans"), 8);
  for (const w of ["err-disabled", "*ROOT_Inc", "*LOOP_Inc"]) { assert.ok(html.includes(`<mark>${w}</mark>`), w); assert.ok(!blank.includes(w), w); assert.ok(D.run(`BUILT_IN.some(c => c.day === 21 && (c.out || "").includes(${JSON.stringify(w)}))`), `a Day 21 card shows ${w} as the switch prints it`); } assert.equal(D.run("DIAG_BLANK.guardsans"), undefined);
});

test("the fiber table agrees with the glossary and sits on every Day 2 fiber choice card", () => {
  const { load } = require("../lib/load"), D = load("anki", ["core.js", "diag.js", "glossary.js", "cards.js"]), html = D.run("fiberChart()"), G = D.get("GLOSSARY");
  const keys = [...html.matchAll(/<b class="k">(\w+)<\/b>/g)].map(m => m[1]), v = [...html.matchAll(/<span class="cb \w+">([^<]+)<\/span>/g)].map(m => m[1]), rows = keys.map((k, i) => [k, v[i], v[i + 5], v[i + 10]]);
  assert.deepEqual(rows.map(r => r.join("|")), ["SX|Multi|850|550 m", "LX|Single|1310|5 km", "SR|Multi|850|400 m", "LR|Single|1310|10 km", "ER|Single|1550|40 km"]);
  for (const [k, f, , far] of rows) { assert.match(G[k][1], new RegExp(f, "i"), k); assert.ok(G[k][1].includes(far), `${k}: the glossary says ${G[k][1]}`); }
  const blank = D.run("fiberChart(true)"); assert.equal((blank.match(/data-v=/g) || []).length, 15); assert.doesNotMatch(blank.replace(/data-v="[^"]*"/g, ""), /\d+ (nm|k?m)\b|multi|single/i, "nothing given away");
  assert.equal(D.run("BUILT_IN.filter(c => c.diag === 'fiber').length"), 5);
});

test("the IPv6 types table: right prefixes, agrees with the cards, and never covered on a which type card", () => {
  const { load } = require("../lib/load"), D = load("anki", ["core.js", "diag.js", "cards.js"]), html = D.run("v6Chart()"), blank = D.run("v6Chart(true)");
  const rows = [...html.matchAll(/<b class="k">([^<]+)<\/b><span class="cb \w+">([^<]+)<\/span><span class="cb \w+">([^<]+)</g)].map(m => m.slice(1).join("|"));
  assert.deepEqual(rows, ["Global unicast|2000::/3|The Internet", "Unique local|FC00::/7|Your company", "Link local|FE80::/10|This link only", "Loopback|::1|The device itself", "Unspecified|::|No address yet", "Multicast|FF00::/8|The group", "Anycast|No prefix of its own|The nearest one", "Broadcast|None in IPv6|Use FF02::1", "Default route|::/0|Any network"]);
  assert.equal((html.match(/class="v4"/g) || []).length, 9); assert.match(html, /<span class="v4">0\.0\.0\.0\/0</); assert.match(html, /ipv6 route ::\/0 2001:db8:0:12::2/); assert.doesNotMatch(blank, /Like IPv4|127\.0\.0\.1|Broadcast|Default route/); assert.match(html, /multicast, <b>not broadcast/);
  const mem = D.run('BUILT_IN.find(c => c.q.startsWith("From memory: what does each IPv6")).a').replace(/<[^>]+>/g, "");
  for (const p of ["2000::/3", "FC00::/7", "FE80::/10", "::1", "FF00::/8", "no prefix of its own"]) assert.ok(mem.includes(p), p);
  assert.equal((blank.match(/data-v=/g) || []).length, 14); assert.doesNotMatch(blank.replace(/data-\w="[^"]*"/g, ""), /::|FE80|No prefix|Internet|company/, "nothing given away");
  const on = k => D.run(`BUILT_IN.filter(c => c.diag === '${k}').length`); assert.equal(on("v6types"), 1); assert.equal(on("v6typesans"), 6); assert.equal(D.run("DIAG_BLANK.v6typesans"), undefined);
});

test("the IPv6 static route picture: each next hop is B's address on the shared cable, and its cards and the notes agree", () => {
  const { load } = require("../lib/load"), D = load("anki", ["core.js", "diag.js", "cards.js"]), fs = require("fs"), path = require("path"), root = path.join(__dirname, "../..");
  const A = "ipv6 route 2001:db8:2::/64 2001:db8:1::2", C = "ipv6 route 2001:db8:1::/64 2001:db8:2::1", low = s => s.toLowerCase();
  const pic = low(D.run("DIAG.v6static")), cards = D.run("BUILT_IN.filter(c => c.diag === 'v6static')"), page = fs.readFileSync(path.join(root, fs.readdirSync(root).find(f => f.startsWith("day-33-"))), "utf8");
  for (const c of [A, C]) { assert.ok(pic.includes(c), c); assert.ok(page.includes(c), c); assert.ok(cards.some(k => k.a.includes(c)), c); }
  assert.equal(cards.length, 6); assert.ok(cards.every(k => k.day === 33)); assert.match(pic, /there and back/); assert.match(page, /there and back/); assert.equal(D.run("DIAG_BLANK.v6static"), undefined, "a covered copy would hand over the command");
});

test("the IPv6 groups table: who takes in each packet, nothing given away when covered", () => {
  const { load } = require("../lib/load"), D = load("anki", ["core.js", "diag.js", "cards.js"]), html = D.run("v6Groups()"), blank = D.run("v6Groups(true)");
  const row = g => html.split(`<b class="k">${g}`)[1].split('<b class="k">')[0].match(/Yes|No/g).join();
  assert.equal(row("FF02::1"), "Yes,Yes,Yes,Yes"); for (const g of ["FF02::2", "FF02::5"]) assert.equal(row(g), "Yes,Yes,Yes,No");
  assert.equal(row("FF02::6"), "Yes,Yes,No,No");
  assert.equal((blank.match(/data-v=/g) || []).length, 16); assert.doesNotMatch(blank.replace(/data-\w="[^"]*"/g, ""), /Yes|No|all routers|DR and BDR/);
  const on = k => D.run(`BUILT_IN.filter(c => c.diag === '${k}').length`); assert.equal(on("v6groups"), 1); assert.equal(on("v6groupsans"), 3); assert.equal(D.run("DIAG_BLANK.v6groupsans"), undefined);
});
