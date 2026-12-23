import { registerHooks } from 'module'; import { pathToFileURL } from 'url'; import path from 'path';
const V = pathToFileURL(path.resolve('vendor/three') + '/').href;
registerHooks({ resolve(s, c, n) { if (s === 'three') return n(V + 'three.module.js', c); if (s.startsWith('three/addons/')) return n(V + s.slice(6), c); return n(s, c); } });
const { COURSES, customCourse, LOCATIONS, DIFFS } = await import('../js/data.js'); const { Track } = await import('../js/track.js');
const extra = []; for (const l of LOCATIONS) for (const d of DIFFS) for (let i = 1; i <= 15; i++) extra.push(customCourse(`x:${l.id}:${d.id}:${i}`));
let bad = 0;
for (const c of [...COURSES, ...extra]) { const t = new Track(c); let sep = 1e9, mk = 0, ms = 0; for (let i = 0; i < t.n; i += 2) { mk = Math.max(mk, Math.abs(t.k[i])); ms = Math.max(ms, Math.abs(t.slope[i])); for (let j = i + 2; j < t.n; j += 2) { const d = Math.min(j - i, t.n - j + i); if (d < 30) continue; sep = Math.min(sep, Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j])); } }
  const no = sep < t.wall * 2 + 6 || 1 / mk < t.half * 1.6 || !isFinite(t.length); if (no) bad++; if (!c.custom || no) console.log(no ? 'BAD' : 'ok ', c.id.padEnd(22), (t.length + 'm').padEnd(7), 'minR', (1 / mk).toFixed(0).padEnd(4), 'sep', sep.toFixed(0).padEnd(4), 'grade', (ms * 100).toFixed(1) + '%', 'tun', t.tunnels.length); }
console.log('bad', bad, 'of', COURSES.length + extra.length);
