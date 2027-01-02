// Applies the v2.0 study path from coach.js to the pages: skim boxes on dropped days, ★ markers, weekend lab tags,
// the Today panel and path summary on the home page, and the practice exam page. Everything it adds sits between
// <!--path--> and <!--/path--> markers, so running it again replaces its own output and changes nothing else.
// Run: node tools/study-path.js && node tools/build-bank.js && node tools/stamp.js
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8"), write = (f, s) => fs.writeFileSync(path.join(ROOT, f), s);
const { SKIM, STAR, STAR_LABS } = require("../coach.js");
const { PT_LABS } = require("../pt-labs.js");
const { objOf, OFF } = require("../anki/objectives.js");
// a knowledge check question's text, as the exam bank's tagger reads it
const kcText = h => String(h).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
// verify sheets (tools/verify-src.js): every IOS command is run through the simulator first, so none can carry an IOS error
const VERIFY = require("./verify-src.js");
{
  const { load, CLI } = require("../tests/lib/load"), sim = load("cli-lab", [...CLI, "devsim.js"]), bad = [];
  for (const [d, checks] of Object.entries(VERIFY)) for (const [dev, cmd] of checks) {
    if (/^(PC|Admin|Ops|Guest)/i.test(dev)) continue;
    // an interface the lab creates (a subinterface, a tunnel) exists by the time you verify: create it first, quietly
    const made = (cmd.match(/\b(g\d\/\d\.\d+|tunnel \d+)\b/i) || [])[1], pre = made ? [["config", "interface " + made], ...(/\./.test(made) ? [["config-subif", "encapsulation dot1q " + made.split(".")[1]]] : [])] : [];
    const out = sim.run(`(() => { const p = ${JSON.stringify(dev + "#")}, h = ${JSON.stringify(dev)}; const x = DEV.create(p, [${JSON.stringify(cmd)}], [p]);
      for (const [m, l] of ${JSON.stringify(pre)}) DEV.run(x, m, l, h + "(" + m + ")#", { quiet: true });
      return Array.from(DEV.run(x, "exec", ${JSON.stringify(cmd)}, p) || []).join("\\n"); })()`);
    // an IOS error, or a command the simulator does not know (a typo such as neighbour gets the "does not model" placeholder)
    if (/^% ?(Invalid input|Incomplete command|Ambiguous command|Unknown command)|does not model/m.test(out)) bad.push(`Day ${d}: ${dev}# ${cmd} -> ${out.split("\n").find(l => /^%/.test(l))}`);
  }
  if (bad.length) throw new Error("verify sheets:\n  " + bad.join("\n  "));
}
const verifyHTML = d => VERIFY[d] ? M(`<details class="verify"><summary>Verify it: what to check when you are done</summary><ul class="vlist">${VERIFY[d].map(([dev, cmd, see]) =>
  `<li><code class="vcmd">${esc(/^(PC|Admin|Ops|Guest)/i.test(dev) ? dev + " C:\\> " : dev + "# ")}${esc(cmd)}</code><p>${esc(see)}</p></li>`).join("")}</ul>` +
  `<p class="foot">Run each check on the device named. If Packet Tracer rejects a command, practise that line in the <a href="cli-lab/?lab=d${d}">CLI lab</a>.</p></details>`) : "";
const { load } = require("../tests/lib/load");
const DAYS = load("anki", ["core.js"]).get("DAYS");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const M = s => `<!--path-->${s}<!--/path-->`;
// CSS gets CSS comment markers: an HTML comment inside <style> is read as part of a selector and drops the rule after it
const strip = s => s.replace(/<!--path-->[\s\S]*?<!--\/path-->/g, () => "").replace(/\/\*path\*\/[\s\S]*?\/\*\/path\*\//g, "");
const MC = s => `/*path*/${s}/*/path*/`;
const file = d => DAYS[d][2] + ".html";

// PC screens: nearly the whole width, in columns so that lines stay short. The same rules go into misses.html (written by hand)
// The end of WIDE_CSS scales a question on screen (exam.html and misses.html): no page title above it; on a PC a question with no output beside it stays narrow and
// larger, so Next is near the answers; on a phone held sideways the choices stand two by two
const WIDE_CSS = `/*wide*/@media (prefers-color-scheme:light){:root{--ok:#177541}}@media (prefers-color-scheme:dark){.check:not(.alt),.lt-tiers .chip.chip[aria-pressed=true]{color:#0e1420}}pre.wl.wl{white-space:pre-wrap;overflow-wrap:anywhere}pre.wl .tl{white-space:pre}@media (min-width:861px) and (max-width:959px){.wrap{max-width:none}}.two,.two>div{display:contents}@media (min-width:1200px),(min-width:900px) and (max-height:1100px) and (hover:hover) and (pointer:fine){.two.labq{display:grid;gap:28px;grid-template-columns:minmax(0,5fr) minmax(0,7fr);align-items:start}.labq>div{display:block!important;min-width:0}.two .termlog{max-height:max(140px,calc(100vh - 400px))}}@media (min-width:1200px){.wrap{max-width:min(94vw,2400px)}.wrap:has(.qcard,.mq)>.hero{display:none}.two>div>:first-child{margin-top:0}
main:has(>.examcard),main:has(>.mstart+section){display:grid;gap:0 16px;grid-template-columns:repeat(2,minmax(0,1fr))}main>.gatebox,main>.resume{grid-column:1/-1}}
@media (min-width:1500px){.two:not(.labq){display:grid;gap:28px;grid-template-columns:minmax(0,7fr) minmax(0,5fr);align-items:start}.two>div{display:block;min-width:0}.two>div:first-child{position:sticky;top:12px;max-height:calc(100vh - 90px);overflow:auto}
.two.sim{grid-template-columns:minmax(0,5fr) minmax(0,7fr)!important}.two.sim>div:last-child{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 24px;align-items:start}.two .exhibit{line-height:1.28}.wrap:has(.qcard,.mq){padding-top:10px}
.daylist{grid-template-columns:repeat(4,minmax(0,1fr))}.index .wrap,.wrap:has(>#notes){display:grid;gap:0 16px;align-content:start}.index .wrap>*,.wrap:has(>#notes)>*{grid-column:1/-1;min-width:0}
.index .wrap{grid-template-columns:repeat(3,minmax(0,1fr))}.index .wrap>*{order:3}.index .wrap>.hero{order:0}.index .wrap>:is(.today,.v2,.path){grid-column:auto;order:1}.index .wrap>.apps{order:2;grid-template-columns:repeat(4,minmax(0,1fr))}.index .v2 .grid2{grid-template-columns:minmax(0,1fr)}
.wrap:has(>#notes){grid-template-columns:repeat(2,minmax(0,1fr))}#notes{display:contents}.wrap>#notes>section,.wrap:has(>#notes)>:is(.exam,.devexs,#commands){grid-column:auto;min-width:0}.lab .tasks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 44px}.quiz{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px}.quiz>*{grid-column:1/-1}.quiz>.q{grid-column:auto;min-width:0}}
@media (hover:hover) and (pointer:fine){html:has(.qcard){scroll-padding-bottom:80px}.qcard .qnav{position:sticky;bottom:0;background:var(--card);padding:10px 0;z-index:2}}.wrap:has(:is(.qcard,.mq))>.hero{display:none}@media (min-width:960px) and (min-height:501px){:is(.qcard,.mq){font-size:1.1rem}:is(.qcard,.mq):not(:has(.two)){max-width:1080px;margin-left:auto;margin-right:auto;font-size:1.15rem}:is(.qcard,.mq):not(:has(.two)) .qt{font-size:1.3rem;max-width:none;margin-bottom:14px}:is(.qcard,.mq):not(:has(.two)) .opt{padding:13px 16px;align-items:center}:is(.qcard,.mq):not(:has(.two)) .opts{gap:10px}}@media (min-width:640px) and (max-height:500px){:is(.qcard,.mq) .opts{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (min-width:1500px){:is(.qcard,.mq) .two:not(.sim) .exhibit{font-size:13.5px}}@media (hover:none){.opt:not(.picked):not([disabled]):hover{border-color:var(--line)}}/*/wide*/`;
const PATH_CSS = `@media (min-width:960px){.wrap{max-width:1240px}main p,main li,.lede,.qt{max-width:84ch}.daylist{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:12px}}@media (min-width:1600px){.wrap{max-width:1440px}.daylist{grid-template-columns:repeat(3,minmax(0,1fr))}}
.badge{display:inline-block;font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 8px;margin-left:6px;vertical-align:1px;white-space:nowrap}.badge.star{background:var(--warnbg);color:var(--warn)}.badge.skim{background:var(--line);color:var(--muted)}
.chip.star{background:var(--warnbg);color:var(--warn);font-weight:600}.labmeta .wk{border-color:var(--warn);color:var(--warn);font-weight:600}
.badge.bgq{background:var(--line);color:var(--muted);margin:0 6px 0 2px}.skimbox{border-left:5px solid var(--muted)}.skimbox ul{margin:6px 0}.small{font-size:13px}
${WIDE_CSS}`;
const HOME_CSS = `.backupbox .backup{border:1px solid var(--line);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:12px;margin-top:12px;scroll-margin-top:80px;max-width:520px}.bk-h{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;justify-content:space-between}.bk-h h3,.bk-ask h4{margin:0}.bk-b{display:grid;grid-template-columns:1fr 1fr;gap:10px}.bk-b .btn{min-height:44px;justify-content:center;text-align:center;position:relative}.bk-file{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}.bk-b label:focus-within{outline:2px solid var(--accent);outline-offset:2px}.bk-say:empty{display:none}.bk-say p,.bk-note{margin:0}.bk-note{font-size:.82rem;color:var(--muted)}.bk-ask{display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--line);padding-top:12px}.bk-rows{display:grid;grid-template-columns:1fr auto auto;gap:6px 16px;font-variant-numeric:tabular-nums}.bk-rows b{text-align:right}.bk-rows i{font-style:normal;font-size:.78rem;color:var(--muted);text-align:right}.bk-warn{border-left:3px solid var(--warn);padding-left:10px}.bk-ok{font-weight:600}.backupbox .btn{display:inline-flex;align-items:center;font:inherit;font-size:14px;font-weight:600;border:1.5px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:6px 12px;cursor:pointer}.backupbox .btn.primary{background:var(--accent);border-color:var(--accent);color:var(--card)}.backupage{font-size:13px;color:var(--muted)}.backupage.stale{color:var(--warn)}
.today .budget{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.bbtn{font:inherit;font-weight:600;border:1.5px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:6px 14px;cursor:pointer}.bbtn[aria-pressed=true]{border-color:var(--accent);background:var(--accent2);color:var(--accent)}
.plan{list-style:none;padding:0;display:grid;gap:8px;margin:10px 0 4px}.step{border:1px solid var(--line);border-radius:10px;padding:9px 12px;background:var(--bg);margin:0}.step.weak{border-color:var(--warn);background:var(--warnbg)}.slinks{display:flex;gap:14px;flex-wrap:wrap;font-size:14px;margin-top:4px}
.course{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}.course input{width:72px;font:inherit;padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)}.course .check{margin-top:0}
.path ul{list-style:none;padding:0}.path li{margin:8px 0}`;
const { TOPO } = require("../topo.js");
const EXAM_CSS = TOPO.CSS + `.matchq{display:grid;gap:8px;margin:10px 0}.mrow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:10px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:8px 10px}.mleft{font-weight:600}.mrow select{font:inherit;font-size:15px;color:var(--ink);background:var(--card);border:1.5px solid var(--line);border-radius:8px;padding:6px 8px;width:100%;min-width:0}
@media (max-width:600px){.mrow{grid-template-columns:1fr}}
.ordered{background:var(--bg);border-radius:10px;padding:8px 8px 8px 32px;margin:8px 0}.opt:disabled{opacity:.45;cursor:default}
.simq{border-top:1px dashed var(--line);padding-top:6px;margin-top:10px}
.labterm{background:var(--code);color:#d7e3f4;border-radius:10px;padding:10px 12px;font-family:var(--mono);font-size:13.5px}.termlog{background:none;color:inherit;padding:0;margin:0;max-height:min(55vh,460px);overflow:auto;white-space:pre;-webkit-overflow-scrolling:touch;font-size:13px}
.termrow{display:flex;gap:6px;align-items:center;margin-top:4px}.termp{white-space:nowrap;color:#8fb5ff}.termrow input{flex:1;min-width:0;font:inherit;color:#fff;background:transparent;border:0;outline:0;padding:4px 0;font-size:16px}
.topobox{margin:6px 0}.topobox summary{cursor:pointer;font-size:13px;color:var(--muted);font-weight:600}.topobox .topo svg{max-height:min(42vh,360px)}.retakebox .topics{padding-left:20px}.retakebox .topics li{margin:4px 0}.devtabs{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.devbtn{font:inherit;font-size:14px;font-weight:600;color:var(--ink);background:var(--card);border:1.5px solid var(--line);border-radius:999px;padding:4px 14px;cursor:pointer}.devbtn.on{border-color:var(--accent);background:var(--accent2);color:var(--accent)}
.askexam .row{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:6px}
.steps li.right{color:var(--ok)}.steps li.wrong{color:var(--bad)}
.gatebox.met,.score-hero.met{border-color:var(--ok);background:var(--okbg)}.qmeta{display:flex;justify-content:space-between;font-weight:600;color:var(--muted);font-size:14px}.clock{font-variant-numeric:tabular-nums}.clock.low{color:var(--bad)}
.qprog{height:4px;background:var(--line);border-radius:4px;margin:8px 0 12px;overflow:hidden}.qprog i{display:block;height:100%;background:var(--accent)}
.exhibit{font-size:12.5px;white-space:pre;overflow-x:auto;-webkit-overflow-scrolling:touch;margin-bottom:4px}.x-sw,.x-p{display:none}@media (max-width:640px){.xh .x-t{display:none}.x-p{display:block;font-family:var(--mono);font-size:.8rem;line-height:1.45;padding:10px 12px;border-radius:10px;background:var(--code);color:#d7e3f4}.x-sw{display:flex;align-items:center;gap:8px;min-height:44px;font-size:.85rem;color:var(--muted);cursor:pointer}.x-sw input{width:20px;height:20px;margin:0}.xh:has(.x-sw input:checked) .x-t{display:block}.xh:has(.x-sw input:checked) .x-p{display:none}}.dl{white-space:pre-wrap;overflow-wrap:anywhere;padding-left:2ch;text-indent:-2ch;min-height:1.4em}.dr{display:flex;flex-wrap:wrap;gap:1px 12px;padding:5px 0;border-top:1px dashed rgba(215,227,244,.18)}.dt{margin:2px 0 6px;border-bottom:1px dashed rgba(215,227,244,.18)}.dc i{font-style:normal;color:#8ea4bd;font-size:.86em;margin-right:4px}.dr .dc:first-child{font-weight:600}@media (max-width:640px){.xh+.swipe{display:none}}.exwrap{position:relative;margin:10px 0}.exwrap.wide::after{content:"";position:absolute;top:0;right:0;bottom:4px;width:28px;border-radius:0 10px 10px 0;background:linear-gradient(90deg,transparent,rgba(15,23,36,.9));pointer-events:none}.exwrap.wide.end::after{display:none}.swipe{display:none;font-size:12.5px;color:var(--muted);margin:0 0 8px}.exwrap.wide+.swipe{display:block}.qnav{display:flex;justify-content:space-between;align-items:center;margin-top:12px}.qnav .check{margin-top:0;min-width:110px}
.dbars{display:grid;gap:12px}.dl{display:flex;justify-content:space-between;gap:8px;font-size:14.5px}.track{position:relative;height:10px;background:var(--line);border-radius:6px;margin:4px 0 2px}.track i{display:block;height:100%;background:var(--ok);border-radius:6px}.dbar.low .track i{background:var(--bad)}.track s{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--ink);opacity:.45}
.exlabel{margin:12px 0 2px;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}.revopts .wo{display:block;font-size:13.5px;color:var(--muted);margin:2px 0 4px}.rev ol.steps{padding-left:22px}.rev ol.steps li{margin:3px 0}.rev.got summary{color:var(--ok)}
.score-hero h2{font-size:34px;margin:2px 0}.revisit li{margin:6px 0}.rev{border-bottom:1px solid var(--line);padding:8px 0}.rev summary{color:var(--ink);font-weight:600;font-size:15px}.revopts{padding-left:20px}.revopts li.right{color:var(--ok);font-weight:600}.revopts li.wrong{color:var(--bad)}
.keyhint{display:none}@media (hover:hover) and (pointer:fine){.keyhint{display:block}}.hist{font-size:14px}.hist td,.hist th{padding:6px 4px}@media (max-width:480px){.hist{font-size:13px}.hist td,.hist th{padding:6px 3px;overflow-wrap:anywhere}}.qt em{font-weight:400;color:var(--muted)}#endx{min-height:44px;padding:0 10px 0 6px}
.dbar .dl{padding:0;text-indent:0;min-height:0}.dbar .dl b{white-space:nowrap}@media (min-width:1200px){main>.pracbox{grid-column:1/-1}}.check.alt{background:none;color:var(--accent);box-shadow:inset 0 0 0 1.5px var(--accent)}.pracbox .devbtn{min-height:44px;border-radius:12px;text-align:left}.pracbox .devbtn .small{font-weight:400;display:inline-block}.praccont{border:1.5px solid var(--accent);border-radius:10px;padding:10px 14px;margin:10px 0}.praccont p{margin:0 0 4px}.qcard.practice .opt:disabled{opacity:1}.qcard.practice .opt .wo{display:block;font-size:.87em;margin-top:2px}.pracfb{border-left:4px solid var(--ok);background:var(--okbg);border-radius:8px;padding:8px 14px;margin:12px 0}.pracfb.wrong{border-color:var(--bad);background:var(--badbg)}.pracfb p{margin:6px 0}`;
const addCss = (s, css) => s.replace("</style>", () => MC("\n" + css + "\n") + "</style>");

const ICON = M('<link rel="icon" type="image/png" href="icon-192.png">');
const addIcon = s => s.replace('<link rel="manifest"', () => ICON + '<link rel="manifest"');
/* ---------- day pages ---------- */
// acronyms in the notes: underlined, hover or tap for the meaning (notes-ac.js, with the apps' glossary)
const AC_CSS = `table.tight{font-size:13px}@media (max-width:480px){table.cmds td:first-child{width:46%}}@media (max-width:640px){table.byos thead{display:none}table.byos,table.byos tbody,table.byos tr{display:block;width:100%}table.byos tr{padding:10px 0;border-bottom:1px solid var(--line)}table.byos td{display:block;width:auto!important;border:0;padding:3px 0 3px 82px;position:relative}table.byos td:first-child{padding-left:0;font-weight:600}table.byos td[data-os]::before{content:attr(data-os);position:absolute;left:0;color:var(--muted);font-size:13px}}table.tight th,table.tight td{padding-left:4px;padding-right:4px}pre.wide:not(.atend){-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 34px),rgba(0,0,0,.25));mask-image:linear-gradient(90deg,#000 calc(100% - 34px),rgba(0,0,0,.25))}.moretip{font-size:12.5px;color:var(--muted);margin:-4px 0 12px}.verify{border:1px solid var(--line);border-radius:10px;padding:8px 12px;margin:12px 0}.verify summary{cursor:pointer;font-weight:600}.vlist{list-style:none;padding:0;margin:8px 0}.vlist li{margin:10px 0}.vcmd{display:block;color:#d7e3f4;white-space:pre-wrap;word-break:break-word;font-family:var(--mono);background:var(--code);padding:6px 8px;border-radius:6px}.vlist p{margin:4px 0 0}.cllink{font-size:14px}.labtrack{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:10px 0}.lt-tiers{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.lt-tiers .chip{font:inherit;font-size:14px;padding:5px 10px;border-radius:999px;border:1px solid var(--line);background:none;color:inherit;cursor:pointer}.lt-tiers .chip[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}.labtrack .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.lt-wrong{margin-top:8px}.lt-wrong summary{cursor:pointer;font-weight:600}.lt-f{display:block;margin:8px 0}.lt-f input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:8px;font:inherit;border:1px solid var(--line);border-radius:8px;background:var(--card);color:inherit}.lt-cards{padding-left:18px}.lt-cards li{margin:4px 0}@media (max-width:640px){table.stack,table.stack tbody,table.stack tr,table.stack td,table.stack th{display:block;width:auto}table.stack{overflow:visible}table.stack thead,table.stack tr.hd{display:none}table.stack tr{border:1px solid var(--line);border-radius:10px;margin:8px 0;padding:8px 12px}table.stack td,table.stack th{border:0;padding:3px 0;text-align:left}table.stack tr>:first-child{font-weight:600;padding-bottom:4px}table.stack td[data-label]:not(:first-child)::before{content:attr(data-label) ": ";color:var(--muted);font-weight:400}table.stack td:empty{display:none}}.devex{border:1px solid var(--line);border-radius:10px;margin:10px 0;overflow:hidden}.devex summary{cursor:pointer;padding:9px 12px;font-weight:600;font-size:.95rem}.devex-k{color:var(--muted);font-weight:500}.devex-t{margin:0;padding:10px 12px;overflow-x:auto;white-space:pre;font-family:var(--mono);font-size:.78rem;line-height:1.4;background:var(--code);color:#d7e3f4}.devex .devex-n{margin:8px 12px 10px;white-space:pre-line;font-size:.92rem}.devex-sw,.devex-p{display:none}.dl{white-space:pre-wrap;overflow-wrap:anywhere;padding-left:2ch;text-indent:-2ch;min-height:1.4em}.dr{display:flex;flex-wrap:wrap;gap:1px 12px;padding:5px 0;border-top:1px dashed rgba(215,227,244,.18)}.dt{margin:2px 0 6px;border-bottom:1px dashed rgba(215,227,244,.18)}.dc i{font-style:normal;color:#8ea4bd;font-size:.86em;margin-right:4px}.dr .dc:first-child{font-weight:600}@media (max-width:640px){.devex-p{display:block;padding:8px 12px;font-family:var(--mono);font-size:.8rem;line-height:1.45;background:var(--code);color:#d7e3f4}.devex-t{display:none}.devex-sw{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;font-size:.85rem;color:var(--muted);cursor:pointer}.devex-sw input{width:20px;height:20px;margin:0}.devex:has(.devex-sw input:checked) .devex-t{display:block}.devex:has(.devex-sw input:checked) .devex-p{display:none}}
/* the Packet Tracer checklists (pt-labs.js) */
.ptlab .pt{border-top:1px solid var(--line);padding:10px 0 4px;margin-top:12px}.pt-tasks{list-style:none;padding:0;margin:12px 0}.pt-tasks li{margin:0}.pt-tasks label{display:flex;gap:10px;align-items:flex-start;min-height:44px;padding:9px 0;cursor:pointer;color:var(--ink);font-size:1rem;line-height:1.5}.pt-tasks input{flex:none;width:20px;height:20px;margin:2px 0 0}.pt-done{border-left:3px solid var(--ok);padding-left:10px}.pt-ask input{max-width:520px}.pt-ask .check{margin-top:8px}.ptlab [data-finish]:disabled{opacity:.6;cursor:default}
#acpop .mistake{border-left:3px solid var(--warn);padding-left:8px;margin:8px 0}abbr.mode{text-decoration:underline dotted;text-underline-offset:3px;text-decoration-thickness:1.5px;cursor:help}
.exam p.bg{color:var(--muted);border-top:1px dashed var(--line);padding-top:10px;margin-top:12px;font-size:.95em}.exam li.bg{color:var(--muted)}.exam p.v2note{color:var(--muted);font-size:.95em;margin:0 0 6px}
abbr.ac{text-decoration:underline dotted;text-underline-offset:3px;text-decoration-thickness:1.5px;cursor:help;border-radius:3px}
abbr.ac:hover,abbr.ac:focus-visible{background:color-mix(in srgb,var(--accent) 16%,transparent);outline:none}
#acpop{position:absolute;z-index:50;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:12px 14px;box-shadow:0 8px 28px rgba(0,0,0,.28);font-size:15px;line-height:1.45}
#acpop .acpop-h b{font-size:17px}#acpop .acpop-h span{color:var(--muted)}#acpop p{margin:6px 0}#acpop .acpop-f{font-size:13.5px;color:var(--muted)}
#acpop .acclose{margin-top:8px;font:inherit;font-size:13px;background:none;border:1px solid var(--line);color:var(--ink);border-radius:8px;padding:4px 10px;cursor:pointer}
@media (hover:hover) and (pointer:fine){#acpop .acclose{display:none}}`;
const dayFiles = {}; for (const d of Object.keys(DAYS).map(Number)) dayFiles[d] = [file(d), DAYS[d][0]];
{
  write("notes-ac.js", read("notes-ac.js").replace(/\/\*days\*\/[\s\S]*?\/\*\/days\*\//, () => "/*days*/" + JSON.stringify(dayFiles) + "/*/days*/"));
}
// device examples (tools/examples.js): each day's sessions, after its Exam focus box
const { EXAMPLES_BY_DAY, exampleHTML } = require("../anki/examples.js");
const devicesSection = d => (EXAMPLES_BY_DAY[d] || []).length ? M(`<section class="devexs" id="device"><h2>See it on the device</h2><p class="small">Each session ends with the show command that proves the change worked: build the habit of verifying. Tap any prompt to see its mode.</p>${EXAMPLES_BY_DAY[d].map(k => exampleHTML(k)).join("")}</section>`) : "";
const AC_JS = M('<script src="anki/glossary.js?v=0"></script><script src="anki/modes.js?v=0"></script><script src="coach.js?v=0"></script><script src="notes-ac.js?v=0"></script>');
for (const d of Object.keys(DAYS).map(Number)) {
  let s = addIcon(strip(read(file(d))));
  s = addCss(addCss(s, PATH_CSS), AC_CSS);
  s = s.replace("</body>", () => AC_JS + (PT_LABS.some(l => l.day === d) ? M('<script src="pt-labs.js?v=0"></script>') : "") + "</body>");
  if (devicesSection(d)) s = s.replace(/(<section class="exam" id="exam">[\s\S]*?<\/section>)/, m => m + devicesSection(d));
  if (STAR[d]) s = s.replace(/(<div class="chips">)/, m => m + M(`<span class="chip star">★ High value: ${esc(STAR[d])}</span>`));
  if (SKIM[d]) {
    const k = SKIM[d], next = d < 68 ? `<a href="${file(d + 1)}">Next: Day ${d + 1}, ${esc(DAYS[d + 1][0])} →</a>` : "";
    const see = k.see.length ? `<p>Where this is tested: ${k.see.map(x => `<a href="${file(x)}">Day ${x}, ${esc(DAYS[x][0])}</a>`).join(" · ")}.</p>` : "";
    s = s.replace("</header>", "</header>" + M(`<section class="skimbox" id="skim"><h2><span class="num">Skim</span> 10 minutes: not on the v2.0 exam</h2><p>Cisco dropped this day's topics. Keep only this:</p><ul>${k.keep.map(x => `<li>${esc(x)}</li>`).join("")}</ul>${see}<p class="muted">${k.lab ? "The full notes and knowledge check below are optional background. The lab is on v2.0: " + esc(k.lab) + "." : "The full notes, lab and knowledge check below are optional background."}</p><p>${next}</p></section>`));
    s = s.replace(/(<div class="labmeta">)/, m => m + M(`<span>${k.lab ? "On v2.0: " + esc(k.lab) : "Optional: not on v2.0"}</span>`));   // lab: a dropped day whose lab still practices a tested topic
  }
  // a knowledge check question on a topic v2.0 dropped, on a day that is otherwise tested: say so on the question
  // (the same tagger keeps these out of the practice exams; a skim day's whole page is already marked)
  if (!SKIM[d]) s = s.replace(/(<div class="q"[\s\S]*?<p class="qt"><span class="qn">\d+\.<\/span>)([\s\S]*?<div class="why"[^>]*>[\s\S]*?<\/div><\/div>)/g, (m, head, rest) => {
    const opts = [...rest.matchAll(/<span class="key">[A-Z]<\/span><span>([\s\S]*?)<\/span>/g)].map(x => x[1]).join(" ");
    return objOf(d, kcText(rest.split("</p>")[0] + " " + opts + " " + (rest.match(/<div class="why"[^>]*>([\s\S]*?)<\/div><\/div>$/) || [])[1])) === OFF ? head + M('<span class="badge bgq">Background, not on v2.0</span>') + rest : m;
  });
  // the lab's verify sheet after its tasks, and a link that opens this day's lab in the CLI lab
  if (VERIFY[d]) s = s.replace(/(<section class="lab" id="lab">[\s\S]*?<\/ol>)/, m => m + verifyHTML(d));
  s = s.replace(/(<span>CLI Lab app: lab d(\d+)<\/span>)/, (m, a, n) => a + M(`<a class="cllink" href="cli-lab/?lab=d${+n}">Open in the CLI lab →</a>`));
  if (STAR_LABS.includes(d)) s = s.replace(/(<div class="labmeta">)/, m => m + M('<span class="wk">★ Weekend lab</span>'));
  // a skimmed day's exam focus lists what the v1.1 exam asked: say so where you read it
  if (SKIM[d]) s = s.replace('<section class="exam" id="exam"><h2>Exam focus</h2>', () => '<section class="exam" id="exam"><h2>Exam focus</h2>' + M('<p class="v2note">These were this day\'s points on the v1.1 exam. v2.0 dropped the topic: read them as background (see the box at the top for the one or two things to keep).</p>'));
  // in two columns an odd number of boxes would leave a hole beside the last one: it takes the whole row
  const boxes = (s.match(/<main id="notes">[\s\S]*?<\/main>/)[0].match(/<section/g) || []).length + [/<section class="exam/, /<section class="devexs/, /<section id="commands"/].filter(r => r.test(s)).length;
  if (boxes % 2) s = addCss(s, `@media (min-width:1500px){.wrap>${s.includes('<section id="commands"') ? "#commands" : devicesSection(d) ? ".devexs" : ".exam"}{grid-column:1/-1!important}}`);
  write(file(d), s);
}

/* ---------- home page ---------- */
let h = strip(read("index.html"));
h = addIcon(addCss(addCss(h, PATH_CSS), HOME_CSS));
h = h.replace('<a href="cli-lab/">', () => M('<a href="exam.html"><b>Practice exams →</b><span>Diagnostic and full mock, weighted like v2.0, with labs, drag and drop and the other exam formats</span></a><a href="misses.html"><b>Misses drill →</b><span>Questions built from the mistakes you keep making, fresh numbers every time, with a dashboard</span></a>') + '<a href="cli-lab/">');
h = h.replace("</header>", () => "</header>" + M('<section class="today" id="today"><h2>Today</h2><p class="muted">Loading your plan…</p></section>'));
const nStar = Object.keys(STAR).length, nSkim = Object.keys(SKIM).length;
h = h.replace('<ol class="daylist">', () => M(`<section class="path" id="path"><h2>Your v2.0 study path</h2><p>Keep Jeremy's order: each day builds on the one before. What changes is how much time each day gets.</p><ul>
<li><span class="badge star">★</span> <b>${nStar} high value days.</b> Most exam weight per hour, mostly in the two 25% domains. Give them your full attention and their knowledge check.</li>
<li><span class="badge skim">Skim</span> <b>${nSkim} days Cisco dropped.</b> 10 minutes each: a short box at the top says what v2.0 still needs, and the rest is optional.</li>
<li><b>${STAR_LABS.length} weekend labs</b> marked ★ Weekend lab. Do one or two in a weekend block instead of a lab every day.</li>
<li><b><a href="exam.html">Practice exams</a></b> tell you when you are ready: two full mocks in a row at 85%+ with no domain under 75%.</li></ul></section>`) + '<ol class="daylist">');
h = h.replace(/(<span class="dn">(\d\d)<\/span><span class="dt">)([^<]+)(<\/span>)/g, (m, a, n, t, b) => { const d = +n; return a + t + (STAR[d] ? M('<span class="badge star">★</span>') : "") + (SKIM[d] ? M('<span class="badge skim">Skim · 10 min</span>') : "") + b; });
// the home page's scripts run after it draws (defer keeps their order), so a slow download never holds up the first paint
h = h.replace("<script>if('serviceWorker' in navigator)", () => M('<script src="anki/core.js?v=0" defer></script><script src="coach.js?v=0" defer></script><script src="today.js?v=0" defer></script>') + "<script>if('serviceWorker' in navigator)");
// how this open went, as Safari measured it: when the page drew after loading began, whether the offline cache was in
// charge, and whether it was opened as the home screen app. Seconds of black before a fast "drawn" mean iOS was
// starting the app; a slow "drawn" means the page or the network.
h = h.replace("<p class=\"tip-line\">Unofficial", () => M('<p class="tip-line" id="loadtiming"></p>') + "<p class=\"tip-line\">Unofficial");
h = h.replace("</body>", () => M(`<script>addEventListener("load", function () { setTimeout(function () {
  var el = document.getElementById("loadtiming"); if (!el || !window.performance || !performance.getEntriesByType) return;
  var n = performance.getEntriesByType("navigation")[0] || {}, p = performance.getEntriesByName("first-contentful-paint")[0];
  var s = function (ms) { return (Math.max(0, ms) / 1000).toFixed(2) + " s"; };
  el.textContent = "This open: drawn " + (p ? s(p.startTime) : "(not measured)") + " after loading began, page arrived after " + s(n.responseStart || 0) +
    " · offline cache in charge: " + (navigator.serviceWorker && navigator.serviceWorker.controller ? "yes" : "no") +
    " · home screen app: " + (navigator.standalone || matchMedia("(display-mode: standalone)").matches ? "yes" : "no");
}, 300); });</script>`) + "</body>");
write("index.html", h);

/* ---------- practice exam page, built from the home page's head so it looks the same ---------- */
const head = h.slice(0, h.indexOf("<body")).replace(/<title>[^<]*<\/title>/, () => "<title>Practice exams | CCNA notes</title>");
const foot = h.match(/<footer>[\s\S]*?<\/footer>/)[0].replace("Scores are kept on this device only.", () => "Exam results are kept on this device only.");
write("exam.html", addCss(head, EXAM_CSS) + `<body class="practice"><div class="wrap">
<nav class="pager"><a href="index.html">← All days</a><a href="anki/">Anki</a><a href="cli-lab/">CLI lab</a></nav>
<header class="hero"><p class="kicker">CCNA 200-301 v2.0 · Practice exams</p><h1>Practice exams</h1>
<p class="lede">Practice one topic at a time, or take questions weighted like the real exam, with a score for each domain and the days to revisit.</p></header>
<main id="exam"><section><p class="muted">Loading…</p></section></main>
${foot}</div>
<script src="anki/core.js?v=0"></script><script src="anki/iostables.js?v=0"></script><script src="anki/objectives.js?v=0"></script><script src="scenario-bank.js?v=0"></script><script src="exam-bank.js?v=0"></script><script src="format-bank.js?v=0"></script><script src="cli-lab/match.js?v=0"></script><script src="cli-lab/devsim.js?v=0"></script><script src="exam-lab.js?v=0"></script><script src="topo.js?v=0"></script><script src="coach.js?v=0"></script><script src="exam.js?v=0"></script>
<script>if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js');}</script></body></html>
`);
write("misses.html", read("misses.html").replace(/\/\*wide\*\/[\s\S]*?\/\*\/wide\*\//, () => WIDE_CSS));
console.log("study path applied:", nStar, "high value days,", nSkim, "skim days,", STAR_LABS.length, "weekend labs");
