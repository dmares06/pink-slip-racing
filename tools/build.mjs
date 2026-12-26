// Copies the game into _site, ready to host, and gives the service worker its file list: node tools/build.mjs
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, '_site'), SKIP = new Set(['assets/car.bin']); // Only the test pages use car.bin.
const files = ['index.html', 'style.css', 'manifest.webmanifest', 'CREDITS.txt', 'thumb.jpg'];
const walk = d => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) walk(f); else if (!SKIP.has(f)) files.push(f); } }; for (const d of ['js', 'icons', 'vendor', 'assets']) walk(d);
fs.rmSync(out, { recursive: true, force: true }); const list = {}; let size = 0;
for (const f of files.sort()) { const b = fs.readFileSync(path.join(root, f)), to = path.join(out, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b); size += b.length; if (f !== 'thumb.jpg') list[f] = crypto.createHash('sha256').update(b).digest('hex').slice(0, 12); }
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), mark = '{/*files*/}'; if (!sw.includes(mark)) throw new Error('sw.js has lost its file list marker'); fs.writeFileSync(path.join(out, 'sw.js'), sw.replace(mark, JSON.stringify(list)));
console.log(`_site: ${files.length + 1} files, ${(size / 1e6).toFixed(1)} MB`);
