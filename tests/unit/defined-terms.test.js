// A beginner can look up every abbreviation an exam card uses: it is in the glossary (the dotted words), or it is listed
// below as something else (a word in capitals, a device or VLAN name, hex, a field of a log message).
const test = require("node:test"), assert = require("node:assert/strict"), { load } = require("../lib/load");
const L = load("anki", ["core.js", "objectives.js", "notes.js", "glossary.js", "cards.js"]);
const G = JSON.parse(L.run("JSON.stringify(GLOSSARY)")), known = new Set((Array.isArray(G) ? G.flatMap(x => [].concat(x.t || x.term || x[0] || [], x.also || [])) : Object.keys(G)).map(x => String(x).toUpperCase()));
const CARDS = JSON.parse(L.run('JSON.stringify(BUILT_IN.filter(c => objOf(c.day, plainText(c.q + " " + c.a + " " + (c.out || ""))) !== OFF).map(c => [c.day, plainText(c.q + " " + c.a)]))'));
const NOT_TERMS = new Set(("LAN PC ID SYS LINK FULL LINEPROTO UPDOWN FE80 FF02 FFFF FF00 FD FD00 FC FC00 FFFE FEAB AB CDEF CD DB8 XX ADJCHG SALES HR ENGINEERING USERS HOSTS BLOCK TAC1 RAD1 CAP SU " +
  "EXSTART EXCHANGE EXEC OFFER BASE PuTTY IN OUT IS OWN SOURCE DIFFERENT ALTERNATE BACKUP ALT HUB WAY ONE SERVER VLAN0030 CRIT ERR HQ LAN10 VRID AireOS MB").split(" "));
const missing = list => [...new Set(list.flatMap(([d, t]) => [...t.matchAll(/\b[A-Z][A-Za-z]*[A-Z][A-Z0-9]*s?\b/g)].map(m => m[0].replace(/s$/, "")).filter(k => !known.has(k.toUpperCase()) && !NOT_TERMS.has(k) && !/^(SW|PC|R|S)\d*$/.test(k)).map(k => `Day ${d}: ${k}`)))];

test("every abbreviation on an exam card is in the glossary", () => {
  assert.ok(known.size > 300 && CARDS.length > 800, `read ${CARDS.length} cards against ${known.size} terms`);
  assert.deepEqual(missing([[1, "A new QZX field"]]), ["Day 1: QZX"], "the check catches an unknown one");
  assert.deepEqual(missing(CARDS), [], "add the term to anki/glossary.js, or to NOT_TERMS if it is not a term");
});
