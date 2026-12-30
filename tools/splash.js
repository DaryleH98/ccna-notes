// Startup screens for the home screen apps on iPhone. When iOS relaunches a home screen web app after putting it to
// sleep, it shows a plain screen (black in dark mode) until the page draws. With an apple-touch-startup-image sized
// exactly for the phone's screen, it shows this splash instead. iOS ignores any image that is not an exact match, so
// there is one per iPhone screen size. Run: node tools/splash.js (draws splash/*.png and writes the tags into the
// three start pages between <!--splash--> markers, so running it again replaces its own output).
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..");
// iPhone screens in portrait: CSS width, CSS height, device pixel ratio
const SCREENS = [
  [440, 956, 3],   // 16 Pro Max, 17 Pro Max
  [420, 912, 3],   // Air
  [402, 874, 3],   // 16 Pro, 17, 17 Pro
  [430, 932, 3],   // 14 Pro Max, 15 Plus and Pro Max, 16 Plus
  [393, 852, 3],   // 14 Pro, 15, 15 Pro, 16
  [428, 926, 3],   // 12 Pro Max, 13 Pro Max, 14 Plus
  [390, 844, 3],   // 12, 13, 14, 16e
  [375, 812, 3],   // X, XS, 11 Pro, 12 mini, 13 mini
  [414, 896, 3],   // XS Max, 11 Pro Max
  [414, 896, 2],   // XR, 11
  [414, 736, 3],   // 6 Plus to 8 Plus
  [375, 667, 2],   // 6 to 8, SE (2nd and 3rd generation)
  [320, 568, 2]    // SE (1st generation)
];
const file = ([w, h, r]) => `splash/${w * r}x${h * r}.png`;
const tags = prefix => SCREENS.map(s => `<link rel="apple-touch-startup-image" media="screen and (device-width: ${s[0]}px) and (device-height: ${s[1]}px) and (-webkit-device-pixel-ratio: ${s[2]}) and (orientation: portrait)" href="${prefix}${file(s)}">`).join("");
const PAGES = [["index.html", ""], ["anki/index.html", "../"], ["cli-lab/index.html", "../"]];
function page() {
  const icon = fs.readFileSync(path.join(ROOT, "icon-512.png")).toString("base64");
  return `<!doctype html><html><body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#10141c;color:#e7ecf3;font-family:-apple-system,system-ui,sans-serif">
    <img src="data:image/png;base64,${icon}" style="width:31vw;max-width:160px;border-radius:22%;box-shadow:0 8px 30px rgba(0,0,0,.45)">
    <div style="margin-top:22px;font-size:28px;font-weight:700;letter-spacing:.01em">CCNA notes</div>
    <div style="margin-top:6px;font-size:16px;color:#9aa6b8">200-301 v2.0</div></body></html>`;
}
async function draw() {
  const { chromium } = require("playwright");
  fs.mkdirSync(path.join(ROOT, "splash"), { recursive: true });
  const b = await chromium.launch();
  for (const s of SCREENS) {
    const p = await b.newPage({ viewport: { width: s[0], height: s[1] }, deviceScaleFactor: s[2] });
    await p.setContent(page()); await p.waitForTimeout(50);
    await p.screenshot({ path: path.join(ROOT, file(s)) });
    await p.close();
  }
  await b.close();
}
function writeTags() {
  for (const [f, prefix] of PAGES) {
    const p = path.join(ROOT, f), nl = /\r\n/.test(fs.readFileSync(p, "utf8")) ? "\r\n" : "\n";
    let s = fs.readFileSync(p, "utf8").replace(/<!--splash-->[\s\S]*?<!--\/splash-->/g, "");
    s = s.replace("</head>", `<!--splash-->${tags(prefix)}<!--/splash-->${nl}</head>`);
    fs.writeFileSync(p, s);
  }
}
module.exports = { SCREENS, file, tags, PAGES };
if (require.main === module) draw().then(() => { writeTags(); console.log("splash:", SCREENS.length, "screens"); });
