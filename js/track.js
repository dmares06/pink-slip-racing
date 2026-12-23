// Course generator. A seed grows a cluster of map cells; the outline of the
// cluster becomes a closed road, so a course can never cross itself.
import { makeRng, makeNoise, clamp, lerp, mod, smooth, TAU } from './util.js';
import { locById, diffById } from './data.js';

const DS = 4; // metres between samples

function outline(rng, count, compact) {
  for (let tries = 0; ; tries++) {
    const cells = new Set(['0,0']), list = [[0, 0]], has = (x, y) => cells.has(x + ',' + y);
    let guard = 0;
    while (list.length < count && guard++ < 600) {
      const [cx, cy] = rng.pick(list), [dx, dy] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), x = cx + dx, y = cy + dy; if (has(x, y)) continue;
      if (Math.abs(x) > 4 || Math.abs(y) > 3) continue;
      const n4 = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([a, b]) => has(x + a, y + b)).length; if (rng() < (compact ? (n4 < 2 ? .45 : 0) : (n4 > 1 ? .8 : 0))) continue;
      // The new cell must meet the cluster along one unbroken run, or it would leave a hole or pinch.
      const ring = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([a, b]) => has(x + a, y + b));
      let runs = 0; for (let i = 0; i < 8; i++) if (ring[i] && !ring[(i + 7) % 8]) runs++; if (runs !== 1) continue;
      cells.add(x + ',' + y); list.push([x, y]);
    }
    if (list.length < count && tries < 40) continue;
    const edges = new Map(); for (const [x, y] of list) { if (!has(x, y - 1)) edges.set(`${x},${y}`, [x + 1, y]); if (!has(x + 1, y)) edges.set(`${x + 1},${y}`, [x + 1, y + 1]); if (!has(x, y + 1)) edges.set(`${x + 1},${y + 1}`, [x, y + 1]); if (!has(x - 1, y)) edges.set(`${x},${y + 1}`, [x, y]); }
    const start = [...edges.keys()][0], pts = []; let k = start; do { pts.push(k.split(',').map(Number)); k = edges.get(k).join(','); } while (k !== start && pts.length < 200);
    if (rng.chance(.5)) pts.reverse();
    return pts;
  }
}

export class Track {
  constructor(course) {
    this.course = course; const loc = this.loc = locById(course.loc), diff = this.diff = diffById(course.diff), rng = makeRng(course.seed), C = loc.cell;
    this.half = diff.half; this.lanes = diff.lanes; this.shoulder = loc.style === 'grid' ? 1.6 : 3.2; this.wall = this.half + this.shoulder;
    this.noise = makeNoise(course.seed + 'h');
    const corners = outline(rng, diff.cells + rng.int(0, 1), diff.id === 'easy'); let raw = [];
    if (loc.style === 'grid') {
      const n = corners.length, turn = corners.filter((p, i) => { const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0; }), m = turn.length;
      this.corners = turn.map(p => [p[0] * C, p[1] * C]);
      for (let i = 0; i < m; i++) {
        const p = this.corners[i], a = this.corners[(i + m - 1) % m], b = this.corners[(i + 1) % m], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
        const r = { easy: 44, medium: 34, hard: 26 }[diff.id] * rng.range(.9, 1.25), ua = [(p[0] - a[0]) / la, (p[1] - a[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
        const c = [p[0] - ua[0] * r + ub[0] * r, p[1] - ua[1] * r + ub[1] * r];
        for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI / 2; raw.push([c[0] - ub[0] * r * Math.cos(t) + ua[0] * r * Math.sin(t), c[1] - ub[1] * r * Math.cos(t) + ua[1] * r * Math.sin(t)]); }
      }
    } else {
      const j = { easy: .17, medium: .23, hard: .27 }[diff.id] * C, ctl = []; const pts = corners.map(p => [p[0] * C + rng.range(-j, j), p[1] * C + rng.range(-j, j)]);
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; ctl.push(p); const w = { easy: .05, medium: .13, hard: .19 }[diff.id] * C, k = rng.range(-w, w), dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); ctl.push([(p[0] + q[0]) / 2 - dy / l * k, (p[1] + q[1]) / 2 + dx / l * k]); });
      raw = ctl; for (let it = 0; it < 4; it++) { const o = []; raw.forEach((p, i) => { const q = raw[(i + 1) % raw.length]; o.push([p[0] * .75 + q[0] * .25, p[1] * .75 + q[1] * .25], [p[0] * .25 + q[0] * .75, p[1] * .25 + q[1] * .75]); }); raw = o; }
    }
    // Even spacing, then relax anything tighter than the car can turn.
    let P = this.resample(raw); const minR = loc.style === 'grid' ? 0 : { easy: 52, medium: 38, hard: 29 }[diff.id];
    for (let it = 0; it < 1600 && minR; it++) { let hit = 0; const Q = P.map(p => [...p]), n = P.length; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], p = P[i], dx = (a[0] + b[0]) / 2 - p[0], dy = (a[1] + b[1]) / 2 - p[1], sg = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 || .1, k = Math.hypot(dx, dy) * 2 / (sg * sg); if (k > 1 / minR) { hit++; for (let q = -3; q <= 3; q++) { const u = mod(i + q, n), A = P[mod(u - 1, n)], B = P[(u + 1) % n]; Q[u][0] = P[u][0] + ((A[0] + B[0]) / 2 - P[u][0]) * .8; Q[u][1] = P[u][1] + ((A[1] + B[1]) / 2 - P[u][1]) * .8; } } } P = Q; if (!hit) break; if (it % 25 === 24) P = this.resample(P); }
    P = this.resample(P); const n = this.n = P.length; this.length = n * DS; this.ds = DS;
    this.x = new Float32Array(n); this.z = new Float32Array(n); this.y = new Float32Array(n); this.tx = new Float32Array(n); this.tz = new Float32Array(n); this.k = new Float32Array(n); this.slope = new Float32Array(n); this.tunnel = new Uint8Array(n);
    const curv = i => { const a = P[mod(i - 2, n)], p = P[mod(i, n)], b = P[mod(i + 2, n)]; const h0 = Math.atan2(p[0] - a[0], p[1] - a[1]), h1 = Math.atan2(b[0] - p[0], b[1] - p[1]); let d = h1 - h0; d = mod(d + Math.PI, TAU) - Math.PI; return d / (DS * 2); };
    let k0 = P.map((_, i) => curv(i)); for (let it = 0; it < 2; it++) k0 = k0.map((v, i) => (k0[mod(i - 1, n)] + v * 2 + k0[(i + 1) % n]) / 4);
    // Start line: the straightest 200 m.
    let best = 1e9, s0 = 0; for (let i = 0; i < n; i++) { let s = 0; for (let j = -26; j < 26; j++) s += Math.abs(k0[mod(i + j, n)]) * (j < -18 ? .5 : 1); if (s < best) { best = s; s0 = i; } }
    for (let i = 0; i < n; i++) { const p = P[(i + s0) % n]; this.x[i] = p[0]; this.z[i] = p[1]; this.k[i] = k0[(i + s0) % n]; }
    for (let i = 0; i < n; i++) { const a = mod(i - 1, n), b = (i + 1) % n, dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz); this.tx[i] = dx / l; this.tz[i] = dz / l; }
    this.minX = Math.min(...this.x); this.maxX = Math.max(...this.x); this.minZ = Math.min(...this.z); this.maxZ = Math.max(...this.z); this.shore = this.maxX + (loc.id === 'beach' ? 34 : 48);
    // Elevation follows the land, smoothed to a drivable grade.
    let h = Array.from({ length: n }, (_, i) => this.low(this.x[i], this.z[i])); const pass = loc.relief > 20 ? 34 : 14;
    for (let it = 0; it < pass; it++) h = h.map((_, i) => { let s = 0; for (let j = -3; j <= 3; j++) s += h[mod(i + j, n)]; return s / 7; });
    if (loc.id === 'forest' || loc.id === 'desert') h = h.map((v, i) => v + Math.sin(i / n * TAU * Math.round(n * DS / 230)) * (loc.id === 'forest' ? 1.7 : .9));
    const flat = i => smooth(14, 80, Math.min(i, n - i)); const hs = h[0]; h = h.map((v, i) => lerp(hs, v, flat(i)));
    this.y.set(h); for (let i = 0; i < n; i++) this.slope[i] = (h[(i + 1) % n] - h[mod(i - 1, n)]) / (DS * 2);
    this.placeTunnels(rng); this.placeLine();
  }
  resample(pts) {
    const n = pts.length, cum = [0]; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const L = cum[n], m = Math.round(L / DS), out = []; let j = 0; for (let i = 0; i < m; i++) { const s = i / m * L; while (cum[j + 1] < s) j++; const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), a = pts[j], b = pts[(j + 1) % n]; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } return out;
  }
  // Broad shape of the land, before cliffs and detail.
  low(x, z) {
    const r = this.loc.relief || 0, n = this.noise; if (!r) return 0;
    if (this.loc.id === 'beach') return 4.5 + (n(x / 420, z / 420) * .5 + .5) * r * smooth(this.shore - 40, this.shore - 420, x) * 2.4;
    return n(x / 460, z / 460) * r + n(x / 190 + 7, z / 190) * r * .3 + r * .5;
  }
  placeTunnels(rng) {
    const want = { city: 1, mountain: 2, harbor: 1, beach: 0, desert: 1, forest: 1 }[this.loc.id], len = this.loc.id === 'forest' ? 9 : 34; this.tunnels = [];
    for (let t = 0, tries = 0; t < want && tries < 60; tries++) { const a = rng.int(50, this.n - 60 - len); let ok = true; for (let i = a - 4; i < a + len + 4; i++) if (Math.abs(this.k[i]) > .012 || this.tunnel[i]) ok = false; if (!ok) continue; for (let i = a; i < a + len; i++) this.tunnel[i] = 1; this.tunnels.push([a, a + len]); t++; }
  }
  // Racing line (lateral offset) and cornering profile.
  placeLine() {
    const n = this.n, room = this.half - 1.7; let l = Float32Array.from(this.k, k => clamp(-k * 260, -1, 1) * room);
    for (let it = 0; it < 14; it++) l = l.map((v, i) => (l[mod(i - 1, n)] + l[(i + 1) % n] + v) / 3);
    // Set up on the outside of the next bend.
    this.line = l.map((v, i) => { const a = l[(i + 16) % n]; return clamp(v - a * .45 * (1 - Math.min(1, Math.abs(v) / room * 1.6)), -room, room); });
    this.vk = this.k.map(k => 1 / Math.sqrt(Math.max(Math.abs(k) * .92, 1e-4)));
  }
  // Lateral offset is positive to the driver's right.
  at(s, lat = 0, out = {}) {
    const f = mod(s / DS, this.n), i = Math.floor(f), j = (i + 1) % this.n, t = f - i; const tx = lerp(this.tx[i], this.tx[j], t), tz = lerp(this.tz[i], this.tz[j], t), l = Math.hypot(tx, tz);
    out.tx = tx / l; out.tz = tz / l; out.x = lerp(this.x[i], this.x[j], t) - out.tz * lat; out.z = lerp(this.z[i], this.z[j], t) + out.tx * lat; out.y = lerp(this.y[i], this.y[j], t); out.yaw = Math.atan2(out.tx, out.tz); out.slope = lerp(this.slope[i], this.slope[j], t); out.i = i; return out;
  }
  // Nearest point on the centre line. hint keeps the search local.
  near(x, z, hint = -1, out = {}) {
    const n = this.n; let bi = 0, bd = 1e18; const test = i => { const dx = x - this.x[i], dz = z - this.z[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } };
    if (hint >= 0) for (let k = -9; k <= 9; k++) test(mod(hint + k, n)); else for (let i = 0; i < n; i++) test(i);
    const u = (x - this.x[bi]) * this.tx[bi] + (z - this.z[bi]) * this.tz[bi]; out.i = bi; out.s = mod(bi * DS + u, this.length); const p = this.at(out.s, 0, out); out.lat = (x - p.x) * -p.tz + (z - p.z) * p.tx; return out;
  }
  heightAt(q) { return q.y + (Math.abs(q.lat) > this.half ? .06 : 0); }
}
