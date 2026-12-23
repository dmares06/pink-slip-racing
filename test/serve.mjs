// Tiny static server: node test/serve.mjs [port]
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])), p = f.endsWith('/') ? f + 'index.html' : f; if (!p.startsWith(root)) return r.writeHead(403).end(); fs.readFile(p, (e, d) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(d)); }).listen(+process.argv[2] || 8080, () => console.log('http://localhost:' + (process.argv[2] || 8080)));
