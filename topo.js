// Network diagrams in the style of the day pages' hand drawn topologies (the same shapes and the t- and i- classes):
// routers are blue circles, switches teal boxes, PCs and servers grey, the internet a cloud. topoSVG(spec) returns a
// <figure class="topo"> with an SVG. spec: { cap, nodes: [{ id, type, x, y, name, sub, sub2 }], links: [{ a, b, pa, pb, note }] }
// type is router, switch, pc, server or cloud; pa and pb label the port at each end of a link; note labels the link's middle.
const TOPO = (() => {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const icon = n => {
    const { x, y } = n;
    switch (n.type) {
      case "router": return `<circle cx="${x}" cy="${y}" r="20" class="i-router"/><path d="M${x - 11} ${y - 4}h22M${x + 6} ${y - 9}l5 5-5 5M${x + 11} ${y + 4}h-22M${x - 6} ${y - 1}l-5 5 5 5" class="i-line"/>`;
      case "switch": return `<rect x="${x - 24}" y="${y - 14}" width="48" height="28" rx="4" class="i-switch"/><path d="M${x - 14} ${y - 5}h28M${x + 9} ${y - 9}l5 4-5 4M${x + 14} ${y + 5}h-28M${x - 9} ${y + 1}l-5 4 5 4" class="i-line"/>`;
      case "server": return `<rect x="${x - 14}" y="${y - 20}" width="28" height="40" rx="3" class="i-pc"/><path d="M${x - 8} ${y - 10}h16M${x - 8} ${y - 2}h16M${x - 8} ${y + 6}h16" class="i-dark"/>`;
      case "cloud": return `<ellipse cx="${x}" cy="${y}" rx="34" ry="18" class="i-cloud"/>`;
      default: return `<rect x="${x - 16}" y="${y - 15}" width="32" height="22" rx="2" class="i-pc"/><path d="M${x - 9} ${y + 13}h18M${x} ${y + 7}v6" class="i-dark"/>`;
    }
  };
  const below = n => n.type === "router" ? 34 : n.type === "switch" ? 30 : n.type === "server" ? 36 : n.type === "cloud" ? 34 : 30;
  function topoSVG(spec) {
    const by = Object.fromEntries(spec.nodes.map(n => [n.id, n]));
    const ys = spec.nodes.map(n => n.y);
    const half = n => Math.ceil(Math.max(80, ...[n.name, n.sub, n.sub2].map(t => (t || "").length * 3.7)));   // room for the longest line under a device
    const x0 = Math.min(...spec.nodes.map(n => n.x - half(n))), x1 = Math.max(...spec.nodes.map(n => n.x + half(n)), ...spec.links.filter(l => l.note && by[l.a] && by[l.b] && Math.abs(by[l.b].y - by[l.a].y) > Math.abs(by[l.b].x - by[l.a].x)).map(l => Math.round((by[l.a].x + by[l.b].x) / 2) + 30 + Math.ceil(l.note.length * 7.2))), y0 = Math.min(...ys) - 34, y1 = Math.max(...ys) + 66, w = x1 - x0, h = y1 - y0;
    const links = [], labels = [];
    for (const l of spec.links) {
      const a = by[l.a], b = by[l.b]; if (!a || !b) continue;
      links.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="t-link"/>`);
      // a port label sits a little way along the link from its device, nudged off the line
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len * 11, ny = dx / len * 11;
      // a link leaving a device downward passes its name and address, so its port label goes further out to clear them
      // (a sloping one too); a longer label sits further out, so it clears the device's icon
      const at = (n, txt) => { if (!txt) return; const s = n === a ? 1 : -1, ux = dx / len * s, uy = dy / len * s, down = uy > 0.2;
        const d = Math.min(len * 0.45, down ? 92 : Math.max(42, 30 + txt.length * 3.6));
        labels.push(`<text x="${Math.round(n.x + ux * d + (down ? 0 : nx * s))}" y="${Math.round(n.y + uy * d + (down ? 0 : ny * s) + 4)}" class="t-port">${esc(txt)}</text>`); };
      at(a, l.pa); at(b, l.pb);
      const steep = Math.abs(dy) > Math.abs(dx), side = 14 + (l.note || "").length * 3.5;   // on a link going down, the note stands beside it, clear of the port labels on it
      const up = (l.note || "").length * 7.4 > len - 150 ? 2.6 : 1.4;   // a note long enough to reach the port labels sits a line higher
      if (l.note) labels.push(`<text x="${Math.round(steep ? a.x + dx / 2 + side + 10 : a.x + dx / 2 - nx * 1.4)}" y="${Math.round(a.y + dy / 2 - (steep ? 0 : ny * up) + 4)}" class="t-note">${esc(l.note)}</text>`);
    }
    const names = spec.nodes.map(n => { const y = n.y + below(n);
      return `<text x="${n.x}" y="${y}" class="t-name">${esc(n.name)}</text>${n.sub ? `<text x="${n.x}" y="${y + 14}" class="t-sub">${esc(n.sub)}</text>` : ""}${n.sub2 ? `<text x="${n.x}" y="${y + 28}" class="t-sub">${esc(n.sub2)}</text>` : ""}`; });
    return `<figure class="topo"><svg viewBox="${x0} ${y0} ${w} ${h}" style="max-width:${w}px" role="img" aria-label="${esc(spec.cap)}">${links.join("")}${spec.nodes.map(icon).join("")}${labels.join("")}${names.join("")}</svg><figcaption>${esc(spec.cap)}</figcaption></figure>`;
  }
  // the styles the diagrams use, for a page that does not have them (the day pages do)
  const CSS = `.topo{margin:8px 0;text-align:center}.topo svg{width:100%;height:auto}.topo figcaption{font-size:13px;color:var(--muted)}.t-link{stroke:var(--muted);stroke-width:2}.t-name{font:600 13px system-ui,sans-serif;fill:var(--ink);text-anchor:middle}.t-note{font:12px system-ui,sans-serif;fill:var(--muted);text-anchor:middle}.t-port,.t-sub{font:11px var(--mono,ui-monospace,monospace);fill:var(--muted);text-anchor:middle}.t-port,.t-name,.t-sub,.t-note{paint-order:stroke;stroke:var(--card);stroke-width:7px;stroke-linejoin:round}.i-ap{fill:#e09f1f}.i-cloud{fill:#dfe6f1;stroke:#7d8aa3;stroke-width:1.5}.i-dark{stroke:#7d8aa3;stroke-width:2;fill:none}.i-fw{fill:#c4513b}.i-l3{fill:#6a4bc4}.i-line{stroke:#fff;stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round}.i-pc{fill:#dfe6f1;stroke:#7d8aa3;stroke-width:1.5}.i-router{fill:#2f6fd6}.i-switch{fill:#2a9d8f}.i-txt{font:700 11px system-ui;fill:#fff;text-anchor:middle}.i-wave{stroke:#e09f1f;stroke-width:2.5;fill:none;stroke-linecap:round}`;
  return { topoSVG, CSS };
})();
if (typeof module !== "undefined") module.exports = { TOPO };
