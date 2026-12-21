/* IOS style matching: keywords may be shortened (sh ip int br, conf t, no shut), values must be exact, interface names in any form */
const IFN = [[/^(g|gi|gig|giga|gigabit|gigabitethernet)$/, "gigabitethernet"], [/^(f|fa|fas|fast|fastethernet)$/, "fastethernet"], [/^(e|et|eth|ethernet)$/, "ethernet"], [/^(s|se|ser|serial)$/, "serial"],
  [/^(te|ten|tengig|tengigabitethernet)$/, "tengigabitethernet"], [/^(po|port-channel)$/, "port-channel"], [/^(lo|loop|loopback)$/, "loopback"], [/^(tu|tun|tunnel)$/, "tunnel"]];
function norm(s) {
  s = s.trim().replace(/\s+/g, " ").replace(/(\d)\s*-\s*(\d)/g, "$1 - $2").replace(/\s*,\s*/g, ",");
  return s.replace(/(^|\s)([A-Za-z][A-Za-z-]*) ?(\d+(?:\/\d+)*(?:\.\d+)?)(?=\s|$)/g, (m, sp, a, n) => { for (const [r, f] of IFN) if (r.test(a.toLowerCase())) return sp + f + n; return m; });
}
function matchOne(typed, expected) {
  const u = norm(typed).split(" "), e = norm(expected).split(" ");
  if (u.length !== e.length) return false;
  return e.every((et, i) => {
    if (/[A-Z]/.test(et)) return u[i] === et;   // names and passwords such as SALES or Cisco123 are case sensitive, as in IOS
    const ut = u[i].toLowerCase(), el = et.toLowerCase();
    if (ut === el) return true;
    const keyword = /^[a-z][a-z-]*$/.test(et) && !/^(fe80|ffff)/.test(el);   // keywords may be shortened, values must be exact
    return keyword && el.startsWith(ut) && ut.length >= Math.min(i === 0 ? 2 : 1, el.length);
  });
}
// " | " separates accepted answers, except before an IOS output modifier such as "| include" or "| section"
const alts = a => a.split(/ \| (?!(?:include|exclude|section|begin|count|i|e|s|b|inc|exc|sec|beg)\b)/).map(s => s.trim());
const accepts = (typed, answers) => alts(answers).some(a => matchOne(typed, a));
if (typeof module !== "undefined") module.exports = { norm, matchOne, alts, accepts };
