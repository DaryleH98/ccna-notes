// What counts as CCNA v2.0, checked against the official exam topics (Cisco Public PDF, 2026): the objective list and
// weights, questions the tagger once sent off topic by a word in a wrong option, and the background marks on the pages.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../.."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const { OBJ, OFF, objOf } = require("../../anki/objectives.js"), { WEIGHTS, SKIM } = require("../../coach.js");

test("the 29 v2.0 exam topics and the 25/25/20/20/10 weights, as the official PDF lists them", () => {
  const want = { 1: 7, 2: 5, 3: 4, 4: 7, 5: 6 };
  for (const [d, n] of Object.entries(want)) assert.equal(Object.keys(OBJ).filter(k => k.startsWith(d + ".")).length, n, `domain ${d}`);
  assert.deepEqual(WEIGHTS, { 1: 25, 2: 25, 3: 20, 4: 20, 5: 10 });
});

test("v2.0 topics are not dropped because a wrong option or the explanation mentions something off topic", () => {
  const rows = [
    [31, "Why can :: appear only once? It is reserved for multicast. Otherwise you could not tell how many zero groups each one stands for.", "1.4"],
    [33, "Which ICMPv6 message does a host send to find routers? RS (133) Router Solicitation, type 133, to FF02::2.", "1.4"],
    [54, "How do VMs on one host connect to the physical network? Through a virtual switch in the hypervisor. Through a VRF.", "1.2"],
    [48, "An attacker sends many DHCP requests with random MACs to exhaust the pool. DHCP starvation.", "4.7"],
    [56, "Which AP mode keeps a branch AP switching traffic locally if the WLC link fails? FlexConnect. Monitor.", "2.2"],
  ];
  for (const [d, t, o] of rows) assert.equal(objOf(d, t), o, t.slice(0, 50));
  // and what is truly off stays off
  for (const [d, t] of [[33, "Which IPv6 header field replaces the IPv4 TTL? Hop Limit"], [29, "Which FHRP load balances across several routers in one group? GLBP"], [58, "On a Cisco WLC, which QoS profile is for voice? Platinum"], [43, "Which ports does FTP use in active mode? 20 and 21"]])
    assert.equal(objOf(d, t), OFF, t.slice(0, 50));
});

test("on a day v2.0 still tests, each knowledge check question on a dropped topic says so, and no other does", () => {
  const txt = h => h.replace(/<!--path-->[\s\S]*?<!--\/path-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  let marked = 0;
  for (const f of fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f))) {
    const d = +f.slice(4, 6);
    for (const m of read(f).matchAll(/<div class="q"[\s\S]*?<p class="qt">([\s\S]*?)<\/p>([\s\S]*?)<div class="why"[^>]*>([\s\S]*?)<\/div><\/div>/g)) {
      const has = /badge bgq/.test(m[1]), opts = [...m[2].matchAll(/<span class="key">[A-Z]<\/span><span>([\s\S]*?)<\/span>/g)].map(x => x[1]).join(" ");
      const off = !SKIM[d] && objOf(d, txt(m[1]) + " " + txt(opts) + " " + txt(m[3])) === OFF;
      assert.equal(has, off, `Day ${d}: ${txt(m[1]).slice(0, 70)}`); if (has) marked++;
    }
  }
  assert.ok(marked >= 40 && marked <= 50, `marked ${marked}: a big change means the tagger changed, look before accepting it`);
});

test("no tagger rule matches inside a longer word unless that word is on the reviewed list (persona in personal, ipv6 route in ipv6 router, ip addr in ip address)", () => {
  // words a rule may match as a stem: each reviewed, the same meaning as the rule. A new word fails until someone looks at it.
  const STEMS = new Set(["abrs", "access points", "access ports", "ansible_connection", "ansible_network_os", "containers", "declaratively", "idempotency", "idempotent",
    "ios images", "ip phones", "leaking", "leaks", "leased", "leases", "management approaches", "management planes", "control plane nodes", "passwords", "pings", "playbooks",
    "prompt components", "pulling", "pulls", "pushes", "risks", "rogues", "router advertisements", "severity levels", "static routes", "trusted", "untrusted", "usernames",
    "virtual machines", "virtual nics", "vpns", "vrfs"]);
  const L = require("../lib/load").load("anki", ["core.js", "objectives.js", "cards.js"]), plain = L.get("plainText"), RULES = L.get("RULES");
  const bank = JSON.parse(read("exam-bank.js").replace(/^[^\[]*/, "").replace(/;\s*(if \(typeof[\s\S]*)?$/, ""));
  const texts = [...L.get("BUILT_IN").map(c => [c.day, plain(c.q + " " + c.a)]), ...bank.map(q => [q.day, plain(q.q + " " + q.o.join(" ") + " " + (q.why || ""))])];
  const bad = new Set(); let matches = 0;
  RULES.forEach(([days, re]) => {
    if (re.source === ".*") return;
    const g = new RegExp(re.source, re.flags + "g");
    for (const [d, t] of texts) { if (days && !days.includes(d)) continue; for (const m of t.matchAll(g)) {
      matches++;
      const s = m.index, e = s + m[0].length, pre = /\w/.test(m[0][0]) && /\w/.test(t[s - 1] || " "), post = /\w/.test(m[0].slice(-1)) && /\w/.test(t[e] || " ");
      if (!pre && !post) continue;
      const start = pre ? t.slice(0, s).search(/\w+$/) : s, end = e + t.slice(e).match(/^[\w-]*/)[0].length, word = t.slice(start, end).toLowerCase();
      if (!STEMS.has(word)) bad.add(`${re} matched "${word}" in "${t.slice(Math.max(0, s - 15), e + 15)}"`);
    } }
  });
  assert.ok(matches > 500, `the scan examined ${matches} matches`);
  assert.deepEqual([...bad].slice(0, 6), []);
});
