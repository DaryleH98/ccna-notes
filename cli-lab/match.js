/* IOS style matching: keywords may be shortened (sh ip int br, conf t, no shut), values must be exact, interface names in any form */
const IFN = [[/^(g|gi|gig|giga|gigabit|gigabitethernet)$/, "gigabitethernet"], [/^(f|fa|fas|fast|fastethernet)$/, "fastethernet"], [/^(e|et|eth|ethernet)$/, "ethernet"], [/^(s|se|ser|serial)$/, "serial"],
  [/^(te|ten|tengig|tengigabitethernet)$/, "tengigabitethernet"], [/^(po|port-channel)$/, "port-channel"], [/^(lo|loop|loopback)$/, "loopback"], [/^(tu|tun|tunnel)$/, "tunnel"]];
function norm(s) {
  s = s.trim().replace(/\s+/g, " ").replace(/(\d)\s*-\s*(\d)/g, "$1 - $2").replace(/\s*,\s*/g, ",");
  return s.replace(/(^|\s)([A-Za-z][A-Za-z-]*) ?(\d+(?:\/\d+)*(?:\.\d+)?)(?=\s|$)/g, (m, sp, a, n) => { for (const [r, f] of IFN) if (r.test(a.toLowerCase())) return sp + f + n; return m; });
}
// the fewest letters IOS accepts for an EXEC command that shares its first letters with others (show, ssh, setup,
// send...; configure, connect, copy...). Fewer is "% Ambiguous command", so con t is not conf t.
const IOS_MIN = { show: 2, configure: 4, connect: 4, copy: 3, clear: 3, clock: 3, telnet: 3, terminal: 3, disable: 4, debug: 3, delete: 3, reload: 3, write: 2, ping: 2 };
const tooShort = (tok, word) => !!IOS_MIN[word] && tok.length < IOS_MIN[word] && tok.toLowerCase() !== word && word.startsWith(tok.toLowerCase());
function matchOne(typed, expected) {
  const u = norm(typed).split(" "), e = norm(expected).split(" ");
  if (u.length !== e.length) return false;
  return e.every((et, i) => {
    if (/[A-Z]/.test(et)) return u[i] === et;   // names and passwords such as SALES or Cisco123 are case sensitive, as in IOS
    const ut = u[i].toLowerCase(), el = et.toLowerCase();
    if (ut === el) return true;
    const keyword = /^[a-z][a-z-]*$/.test(et) && !/^(fe80|ffff)/.test(el);   // keywords may be shortened, values must be exact
    if (i === 0 && tooShort(ut, el)) return false;
    return keyword && el.startsWith(ut) && ut.length >= Math.min(i === 0 ? 2 : 1, el.length);
  });
}
// " | " separates accepted answers, except before an IOS output modifier such as "| include" or "| section"
const alts = a => a.split(/ \| (?!(?:include|exclude|section|begin|count|i|e|s|b|inc|exc|sec|beg)\b)/).map(s => s.trim());
const accepts = (typed, answers) => alts(answers).some(a => matchOne(typed, a));
/* Answers with blanks: capitalised words you fill in yourself, such as hostname NAME or ip address IP MASK.
   Each blank accepts only a sensible value (a real address, a valid mask, a number), then the line is matched as usual. */
const BLANK = {
  NAME: t => /^[A-Za-z][\w-]*$/.test(t), PASS: t => /^\S+$/.test(t), X: t => /^\S+$/.test(t), N: t => /^\d+$/.test(t),
  IP: t => blankIp(t), NET: t => blankIp(t), NEXTHOP: t => blankIp(t), NEXT: t => blankIp(t),
  MASK: t => blankIp(t) && (() => { const n = t.split(".").reduce((a, o) => a * 256 + +o, 0), inv = 4294967295 - n; return ((inv + 1) & inv) === 0 || inv === 4294967295; })()
};
const blankIp = t => /^\d{1,3}(\.\d{1,3}){3}$/.test(t) && t.split(".").every(o => +o <= 255);
const SAMPLE = { NAME: "BRANCH1", PASS: "Cisco123", X: "cisco", N: "10", IP: "10.1.1.1", NET: "10.2.2.0", NEXTHOP: "10.0.0.2", NEXT: "10.0.0.2", MASK: "255.255.255.0", TEXT: "Link to R2" };
const hasBlank = a => /(^|\s)(NAME|PASS|X|N|IP|NET|NEXTHOP|NEXT|MASK|TEXT)(\s|$)/.test(a) || /^banner motd # text #$/i.test(a.trim());
// the answer with every blank replaced by an example value (for checking a drill and for Peek)
const sampleOf = a => /^banner motd # text #$/i.test(a.trim()) ? "banner motd # Authorized access only #" : a.replace(/(^|\s)(NAME|PASS|X|N|IP|NET|NEXTHOP|NEXT|MASK|TEXT)(?=\s|$)/g, (m, sp, b) => sp + SAMPLE[b]);
// the answer with its blanks filled from what was typed, or null when a blank got an unsuitable value
function fillBlanks(typed, answer) {
  if (/^banner motd # text #$/i.test(answer.trim())) { const m = norm(typed).match(/^(\S+) (\S+) (\S)(.+)\3$/); return m && /^ban/i.test(m[1]) && /^motd$/i.test(m[2]) && m[4].trim() ? `banner motd ${m[3]}${m[4]}${m[3]}` : null; }
  const u = norm(typed).split(" "), e = answer.trim().split(/\s+/), out = [];
  for (let i = 0, j = 0; i < e.length; i++) {
    if (e[i] === "TEXT" && i === e.length - 1) { const rest = u.slice(j).join(" "); if (!rest) return null; out.push(rest); j = u.length; continue; }
    if (j >= u.length) return null;
    if (BLANK[e[i]]) { if (!BLANK[e[i]](u[j])) return null; out.push(u[j]); } else out.push(e[i]);
    j++;
    if (i === e.length - 1 && j !== u.length) return null;
  }
  return out.join(" ");
}
// accepts() for answers that may have blanks
const acceptsFilled = (typed, answers) => alts(answers).some(a => hasBlank(a) ? (f => !!f && (f === norm(typed) || matchOne(typed, f)))(fillBlanks(typed, a)) : matchOne(typed, a));
// when the command is right but a value in a blank is not (ip address 10.1.1.1 255.255.255.7), say which value and why
const BLANK_LABEL = { NAME: "name (letters, digits and -)", PASS: "password", X: "word", N: "number", IP: "IPv4 address (four numbers 0 to 255)", NET: "network address", NEXTHOP: "next hop address", NEXT: "next hop address", MASK: "subnet mask (1s then 0s, like 255.255.255.0)" };
function blankHint(typed, answers) {
  for (const a of alts(answers)) {
    if (!hasBlank(a) || /^banner/i.test(a)) continue;
    const u = norm(typed).split(" "), e = a.trim().split(/\s+/);
    for (let i = 0; i < e.length && i < u.length; i++) {
      if (e[i] === "TEXT") break;
      if (BLANK[e[i]]) { if (!BLANK[e[i]](u[i])) return `The command is right, but ${u[i]} is not a valid ${BLANK_LABEL[e[i]]}.`; }
      else if (!matchOne(u[i], e[i])) break;
    }
    if (u.length < e.length && e.slice(0, u.length).every((x, i) => BLANK[x] ? BLANK[x](u[i]) : matchOne(u[i], x))) return `Almost: the line is missing its ${e.slice(u.length).map(x => BLANK_LABEL[x] ? BLANK_LABEL[x].split(" (")[0] : x).join(" and ")}.`;
  }
  return null;
}
if (typeof module !== "undefined") module.exports = { norm, matchOne, alts, accepts, fillBlanks, acceptsFilled, sampleOf, hasBlank, blankHint };
