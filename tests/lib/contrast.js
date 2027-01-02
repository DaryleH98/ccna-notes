// runs in the page: every visible text whose color is too close to what is behind it (WCAG AA: 4.5, or 3 for large text).
// Left out: disabled controls, half transparent text, SVG, and text over a picture or gradient.
module.exports = () => {
  const P = x => { const m = x.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] == null ? 1 : m[3]]; };
  const L = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const over = (c, o) => [0, 1, 2].map(i => c[i] * c[3] + o[i] * (1 - c[3]));
  const back = e => { const st = []; for (; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== "none") return null; const c = P(s.backgroundColor); if (c[3] > 0) { st.push(c); if (c[3] === 1) break; } } return st.reverse().reduce((o, c) => over(c, o), [255, 255, 255]); };
  const low = {};
  for (const e of document.querySelectorAll("body *")) {
    if (e.closest("svg,:disabled,script,style") || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 2 || r.height < 2 || s.visibility === "hidden" || !/^rgb/.test(s.color)) continue;
    let op = 1; for (let x = e; x; x = x.parentElement) op *= +getComputedStyle(x).opacity; if (op < 1) continue;
    const b = back(e); if (!b) continue;
    const a = L(over(P(s.color), b)), q = L(b), k = (Math.max(a, q) + .05) / (Math.min(a, q) + .05), px = parseFloat(s.fontSize);
    if (k < (px >= 24 || (px >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5)) { const id = `${e.tagName}.${e.className} in ${e.parentElement.className || e.parentElement.tagName}`; low[id] = low[id] || `${id}: ${k.toFixed(2)} "${e.textContent.trim().slice(0, 40)}"`; }
  }
  return Object.values(low);
};
