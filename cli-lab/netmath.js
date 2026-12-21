/* IPv4 maths for the explainer and the speed trainer. Addresses are kept as unsigned 32-bit numbers. */
const ipOk = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split(".").every(o => +o <= 255);
const ip2n = s => s.split(".").reduce((a, o) => (a * 256 + +o) >>> 0, 0);
const n2ip = n => [24, 16, 8, 0].map(b => (n >>> b) & 255).join(".");
const prefix2mask = p => p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
const maskOk = s => { if (!ipOk(s)) return false; const n = ip2n(s), inv = (~n) >>> 0; return ((inv + 1) & inv) === 0; };
const mask2prefix = s => { const n = ip2n(s); let p = 0; while (p < 32 && (n >>> (31 - p)) & 1) p++; return p; };
const wildcardOf = mask => n2ip((~ip2n(mask)) >>> 0);
// network, broadcast, first and last host and host count for an address and prefix length
function subnet(ip, p) {
  const m = prefix2mask(p), net = (ip2n(ip) & m) >>> 0, bc = (net | (~m >>> 0)) >>> 0;
  const hosts = p >= 31 ? (p === 31 ? 2 : 1) : 2 ** (32 - p) - 2;
  return { net: n2ip(net), bc: n2ip(bc), first: n2ip(p >= 31 ? net : net + 1), last: n2ip(p >= 31 ? bc : bc - 1), hosts, mask: n2ip(m), p };
}
const sameSubnet = (a, b, p) => ((ip2n(a) ^ ip2n(b)) & prefix2mask(p)) === 0;
// does an ACL style address and wildcard match this address
const wildMatch = (addr, base, wild) => ((ip2n(addr) ^ ip2n(base)) & ~ip2n(wild)) >>> 0 === 0;
if (typeof module !== "undefined") module.exports = { ipOk, ip2n, n2ip, prefix2mask, maskOk, mask2prefix, wildcardOf, subnet, sameSubnet, wildMatch };
