// Serves the repository over https at /ccna-notes/, the same layout as GitHub Pages, so relative links,
// cookie paths and service workers (which the sub apps only register over https) behave as they do live.
const https = require("https"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), os = require("os");
const ROOT = path.resolve(__dirname, "..", ".."), BASE = "/ccna-notes/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".md": "text/markdown" };
function cert() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ccna-cert-")), key = path.join(dir, "k.pem"), crt = path.join(dir, "c.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt, "-days", "2", "-subj", "/CN=localhost"], { stdio: "ignore" });
  return { key: fs.readFileSync(key), cert: fs.readFileSync(crt) };
}
// plain http is for browsers that cannot be told to accept a test certificate (Safari through safaridriver);
// http://localhost still counts as a secure origin there
function start(port = 0, { plain = false } = {}) {
  let down = false, delay = 0, edit = null;
  const handler = (req, res) => {
    if (down) { req.socket.destroy(); return; }   // "offline": the connection just fails, as with no signal
    if (delay) { setTimeout(() => serve(req, res), delay); return; }   // a weak signal: every answer is late
    serve(req, res);
  };
  const serve = (req, res) => {
    const u = new URL(req.url, "https://localhost");
    if (u.pathname === "/ccna-notes") { res.writeHead(301, { Location: BASE }); return res.end(); }
    if (!u.pathname.startsWith(BASE)) { res.writeHead(404); return res.end("not found"); }
    let rel = decodeURIComponent(u.pathname.slice(BASE.length));
    let file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || rel.split("/").some(p => p.startsWith(".")) ) { res.writeHead(404); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!u.pathname.endsWith("/")) { res.writeHead(301, { Location: u.pathname + "/" }); return res.end(); }
      file = path.join(file, "index.html");
    }
    if (!fs.existsSync(file)) { res.writeHead(404, { "Content-Type": "text/html" }); return res.end("<h1>404</h1>"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    if (edit) { const t = edit(rel, file); if (t != null) return res.end(t); }   // a newer version of one file, as after a push
    fs.createReadStream(file).pipe(res);
  };
  const srv = plain ? require("http").createServer(handler) : https.createServer(cert(), handler);
  return new Promise(r => srv.listen(port, "127.0.0.1", () => r({ srv, setDown: v => { down = !!v; }, setDelay: ms => { delay = ms; }, setEdit: f => { edit = f; }, url: `${plain ? "http" : "https"}://localhost:${srv.address().port}${BASE}`, close: () => new Promise(c => { srv.closeAllConnections(); srv.close(c); }) })));
}
module.exports = { start, ROOT };
if (require.main === module) start(+process.argv[2] || 8443).then(s => console.log("serving", s.url));
