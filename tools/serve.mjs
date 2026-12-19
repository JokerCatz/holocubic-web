// Dev server: serves web/ at / and a LOCAL clone of the original repo at /src/ (for offline testing only).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const web = path.resolve('web'); const clone = path.resolve(process.argv[2] || '../holocubic-apps'); const port = +process.argv[3] || 8137;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.lua': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const [root, rel] = u.startsWith('/src/') ? [clone, u.slice(5)] : [web, u === '/' ? 'index.html' : u.slice(1)];
  const f = path.resolve(root, rel);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': types[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}/  (src -> ${clone})`));
