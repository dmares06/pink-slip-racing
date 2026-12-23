// Cars: shared base bodywork reshaped per model, plus lamps, intakes, wings, kits and
// wheels built on its surface. The whole shell can be dented vertex by vertex in a crash.
// Car space: +z forward, +y up, wheels touch y = 0.
import * as THREE from 'three'; import { mirror } from './reflect.js';
import { clamp, lerp, smooth, makeRng, TAU } from './util.js';
import { GLOWS } from './data.js';
import { bodyParts, warp, applyWarp, axles, Skin, bodyShader, glassShader, carMesh, surfaced } from './body.js';

export const M = { PAINT: 0, GLASS: 1, TRIM: 2, HEAD: 3, TAIL: 4, CHROME: 5, DECAL: 6, NUMBER: 7, PANEL: 8, LEATHER: 9, CABIN: 10, MESH: 11, PART: 12, LENS: 13 };

class Shell {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = Array.from({ length: 14 }, () => []); }
  // Grid of points → shared-vertex surface. matOf(i, j) picks the material of a quad.
  grid(rows, matOf, flip = false, uvs = null) {
    const nr = rows.length, nc = rows[0].length, base = this.pos.length / 3;
    const N = new Float32Array(nr * nc * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const P = (i, j) => rows[i][j];
    const tri = (p, q, r) => {
      const A = P(...p), B = P(...q), C = P(...r);
      a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); b.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]); c.crossVectors(a, b);
      for (const [i, j] of [p, q, r]) { const k = (i * nc + j) * 3; N[k] += c.x; N[k + 1] += c.y; N[k + 2] += c.z; }
    };
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], m = matOf(i, j);
      const T = flip ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]];
      for (const t of T) {
        tri(q[t[0]], q[t[1]], q[t[2]]);
        if (m >= 0) this.idx[m].push(...t.map(k => base + q[k][0] * nc + q[k][1]));
      }
    }
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      const k = (i * nc + j) * 3, l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1;
      this.pos.push(...P(i, j)); this.nor.push(N[k] / l, N[k + 1] / l, N[k + 2] / l);
      this.uv.push(...(uvs ? uvs(i / (nr - 1), j / (nc - 1)) : [0, 0]));
    }
  }
  add(geo, m, matrix) {
    const g = matrix ? geo.clone().applyMatrix4(matrix) : geo, base = this.pos.length / 3, p = g.attributes.position;
    this.pos.push(...p.array); this.nor.push(...g.attributes.normal.array); this.uv.push(...(g.attributes.uv?.array || new Array(p.count * 2).fill(0)));
    if (g.index) for (const i of g.index.array) this.idx[m].push(base + i); else for (let i = 0; i < p.count; i++) this.idx[m].push(base + i);
  }
  box(m, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    this.add(new THREE.BoxGeometry(w, h, d), m, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  }
  cyl(m, r0, r1, h, x, y, z, rx = 0, rz = 0, seg = 12) {
    this.add(new THREE.CylinderGeometry(r0, r1, h, seg), m, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)));
  }
  // parts: ready-made pieces { pos, nor, idx, slot } joined in front of what was built here.
  build(parts = []) {
    const g = new THREE.BufferGeometry(), n0 = parts.reduce((a, p) => a + p.pos.length, 0), P = new Float32Array(n0 + this.pos.length), N = new Float32Array(P.length), U = new Float32Array(P.length / 3 * 2), T = new Uint8Array(P.length / 3 * 4).fill(255), F = new Uint8Array(P.length / 3 * 2).fill(100), all = []; let o = 0; const lists = this.idx.map(l => l.map(i => i + n0 / 3));
    for (const p of parts) { P.set(p.pos, o); N.set(p.nor, o); if (p.tint) { T.set(p.tint, o / 3 * 4); F.set(p.surf, o / 3 * 2); } const b = o / 3, L = lists[p.slot]; for (let i = 0; i < p.idx.length; i++) L.push(p.idx[i] + b); o += p.pos.length; }
    P.set(this.pos, o); N.set(this.nor, o); U.set(this.uv, n0 / 3 * 2);
    lists.forEach((list, m) => { if (list.length) { g.addGroup(all.length, list.length, m); for (const i of list) all.push(i); } });
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('tint', new THREE.BufferAttribute(T, 4, true)); g.setAttribute('surf', new THREE.BufferAttribute(F, 2, true)); g.setIndex(all); return g;
  }
}

// ---- body ----------------------------------------------------------------------
const baseCache = new Map();
// Warped base mesh for one set of proportions.
function base(sh, lod) {
  const key = lod + JSON.stringify(sh); if (baseCache.has(key)) return baseCache.get(key);
  const f = warp(sh), parts = [...bodyParts(lod, 'body'), ...bodyParts(lod, 'int')].map(p => ({ ...applyWarp(f, p), idx: p.idx, slot: p.tag === 'int' && p.slot === 2 ? M.CABIN : p.slot })), skin = new Skin(sh);
  for (const p of parts) if ([M.PAINT, M.PANEL, M.GLASS, M.TAIL].includes(p.slot)) skin.add(p.pos, p.idx);
  const [ax, bx] = axles(sh), o = [0, 0, 0], at = (x, y, z) => f(x, y, z, o).slice();
  const S = { ax, bx, ra: sh.wr * 1.12, zf: sh.L / 2, zr: -sh.L / 2, W: sh.W, c0: at(0, .83, 1.70)[2], r0: at(0, 1.12, .07)[2], r1: at(0, 1.12, -.45)[2], c1: at(0, 1, -1.63)[2], top: (z, x = 0) => skin.at('top', x, z) ?? sh.belt };
  const r = { parts, skin, S }; baseCache.set(key, r); return r;
}
// The same landmarks measured off a detailed car.
function realBase(id, sh, lod) {
  const key = id + lod; if (baseCache.has(key)) return baseCache.get(key); const C = carMesh(id), parts = C.sets[lod], skin = new Skin(sh); for (const p of parts) skin.add(p.pos, p.idx);
  const g = parts.find(p => p.s === 'G').pos; let c0 = -9, c1 = 9, belt = 9; for (let i = 0; i < g.length; i += 3) { if (Math.abs(g[i]) < .3) { c0 = Math.max(c0, g[i + 2]); c1 = Math.min(c1, g[i + 2]); } if (Math.abs(g[i + 2] - .1) < .5) belt = Math.min(belt, g[i + 1]); }
  let r0 = -9, r1 = 9, tm = 0; for (let z = Math.max(c1, -1); z < Math.min(c0, 1); z += .04) tm = Math.max(tm, skin.at('top', 0, z) ?? 0); for (let z = c1; z < c0; z += .02) if ((skin.at('top', 0, z) ?? 0) > tm * .975) { r0 = Math.max(r0, z); r1 = Math.min(r1, z); }
  c0 = Math.min(c0, r0 + 1.3);
  const lamp = (s, sg) => { const p = parts.find(q => q.s === s); if (!p) return null; let x = 0, y = 0, n = 0, z = sg * -9; for (let i = 0; i < p.pos.length; i += 3) if (p.pos[i] > .2 && p.pos[i + 2] * sg > sh.L * .32) { x += p.pos[i]; y += p.pos[i + 1]; z = sg > 0 ? Math.max(z, p.pos[i + 2]) : Math.min(z, p.pos[i + 2]); n++; } return n ? [x / n, y / n, z] : null; };
  const S = { real: C, ax: C.F.z, bx: C.R.z, ra: sh.wr * 1.12, zf: C.zf, zr: C.zr, W: sh.W, c0, c1, r0, r1, belt, top: (z, x = 0) => skin.at('top', x, z) ?? sh.belt, headAt: lamp('H', 1) || lamp('L', 1), tailAt: lamp('T', -1) };
  const r = { parts, skin, S }; baseCache.set(key, r); return r;
}
const orient = (rows, axis, sg) => { const a = rows[0][0], b = rows[rows.length - 1][0], c = rows[rows.length - 1][rows[0].length - 1], u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; return n[axis] * sg < 0; };

function buildCar(sh, look, lod, id) {
  const real = !!id, { parts, skin, S } = real ? realBase(id, sh, lod) : base(sh, lod), B = new Shell(), hw = sh.W, zf = S.zf, zr = S.zr, H = sh.H;
  // Lays a sheet on the body: fn(u, v) → view coordinates.
  const lay = (k, fn, m, nu, nv, off, uvs = null) => { const rows = []; for (let i = 0; i <= nu; i++) { const r = []; for (let j = 0; j <= nv; j++) { const [a, b] = fn(i / nu, j / nv), p = skin.point(k, a, b, typeof off === 'function' ? off(i / nu, j / nv) : off); if (!p) return false; r.push(p); } rows.push(r); } const [ax, sg] = { top: [1, 1], front: [2, 1], back: [2, -1], side: [0, 1] }[k]; B.grid(rows, () => m, orient(rows, ax, sg), uvs); return true; };
  const rect = (x0, x1, y0, y1) => (u, v) => [lerp(x0, x1, u), lerp(y0, y1, v)], disc = (cx, cy, r0, r1, sy = 1) => (u, v) => { const a = u * TAU, r = lerp(r0, r1, v); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy]; };
  const pill = (cx, cy, hx, hy, g) => { const r = Math.min(hx, hy) * .55; return a => { const c = Math.cos(a), s = Math.sin(a), p = 6, m = Math.pow(Math.abs(c) ** p + Math.abs(s) ** p, -1 / p); let x = c * m * (hx + g), y = s * m * (hy + g); return [cx + x, cy + y]; }; };
  const edge = (k, lim) => { let lo = null, hi = null; for (let y = .1; y < H; y += .02) { const z = skin.at(k, .12, y); if (z !== null && Math.abs(z) > lim) { lo ??= y; hi = y; } } return [lo ?? .25, hi ?? .6]; };
  const [f0, f1] = edge('front', zf - .30), [b0, b1] = edge('back', zf - .26), fy = t => lerp(f0, f1, t), by = t => lerp(b0, b1, t), fh = f1 - f0;
  const L = sh.light, cutF = [], cutB = [], hi = lod === 'hi', both = f => { for (const s of [-1, 1]) f(s); }; let yE = sh.ex ? sh.ex[1] : .25;
  if (!real) {
  if (sh.blunt) cutF.push([0, fy(.62), hw * .60, fh * .17], [0, fy(.22), hw * .42, fh * .11], [hw * .72, fy(.24), hw * .10, fh * .13]);
  else if (sh.ev) cutF.push([0, fy(.24), hw * .46, fh * .09], [hw * .70, fy(.30), hw * .07, fh * .15]);
  else if (L === 'stack') cutF.push([hw * .52, fy(.34), hw * .20, fh * .20], [0, fy(.22), hw * .20, fh * .08]);
  else if (L === 'sweep') cutF.push([0, fy(.36), hw * .44, fh * .19], [hw * .70, fy(.27), hw * .10, fh * .12]);
  else cutF.push([0, fy(.30), hw * .38, fh * .15], [hw * .66, fy(.32), hw * .14, fh * .17]);
  if (!sh.ev) cutB.push([hw * .66, by(.36), hw * .13, .055]);
  for (const [k, list] of [['front', cutF], ['back', cutB]]) for (const [cx, cy, hx, hy] of list) for (const s of cx ? [-1, 1] : [1]) {
    lay(k, rect(s * cx - hx * 1.15, s * cx + hx * 1.15, cy - hy * 1.25, cy + hy * 1.25), M.MESH, 10, 5, -.055, (u, v) => [u * hx * 2.3 * 14, v * hy * 2.5 * 14]);
    const rim = pill(s * cx, cy, hx, hy, 0), n = hi ? 40 : 20; lay(k, (u, v) => { const p = rim(u * TAU), g = [.0, .010, .020, .024][Math.round(v * 3)], dx = p[0] - s * cx, dy = p[1] - cy, l = Math.hypot(dx, dy); return [p[0] + dx / l * g, p[1] + dy / l * g]; }, M.PANEL, n, 3, (u, v) => [-.05, .004, .008, .001][Math.round(v * 3)]);
    if (hi && hx > hw * .3) for (const t of [-.33, .33]) lay(k, rect(s * cx - hx * .97, s * cx + hx * .97, cy + hy * t - .005, cy + hy * t + .005), M.CHROME, 12, 1, -.03);
  }
  // Extra lamp signatures.
  if (L === 'bar') lay('front', rect(-hw * .56, hw * .56, fy(.80), fy(.80) + .014), M.HEAD, 26, 1, .004);
  if (L === 'round') both(s => { const y = fy(.62), x = s * hw * .60; lay('front', disc(x, y, .052, .066), M.PANEL, 24, 1, .006); lay('front', disc(x, y, .0, .05), M.HEAD, 20, 2, .008); });
  if (L === 'stack') both(s => { for (let i = 0; i < 3; i++) lay('front', rect(s * hw * .52, s * hw * .74, fy(.70) + i * .032, fy(.70) + i * .032 + .014), M.HEAD, 6, 1, .005); });
  if (L === 'slant') both(s => lay('front', (u, v) => [s * hw * lerp(.52, .80, u), fy(.60) + u * .05 + v * .016], M.HEAD, 8, 1, .005));
  const ty = by(sh.tail === 'bar' ? .80 : .74);
  if (sh.tail === 'bar') { lay('back', rect(-hw * .74, hw * .74, ty - .020, ty + .034), M.PANEL, 30, 2, .003); lay('back', rect(-hw * .72, hw * .72, ty, ty + .015), M.TAIL, 30, 1, .007); }
  else if (sh.tail === 'slit') both(s => { for (const k of [0, .045]) lay('back', (u, v) => [s * hw * lerp(.30, .76, u), ty - k + u * .02 + v * .014], M.TAIL, 10, 1, .006); });
  else both(s => { for (const k of sh.tail === 'quad' ? [.50, .72] : [.62]) { const r = sh.tail === 'quad' ? .058 : .075; lay('back', disc(s * hw * k, ty, r, r + .014), M.CHROME, 28, 1, .006); lay('back', disc(s * hw * k, ty, r * .55, r), M.TAIL, 28, 1, .008); lay('back', disc(s * hw * k, ty, 0, r * .55), M.PANEL, 20, 1, .004); } });
  // Number plate, exhausts, diffuser.
  { const y = by(.42), z = skin.at('back', 0, y) ?? zr; B.box(M.TRIM, .54, .14, .02, 0, y, z - .004); B.add(new THREE.PlaneGeometry(.50, .11).rotateY(Math.PI), M.NUMBER, new THREE.Matrix4().makeTranslation(0, y, z - .0155)); }
  yE = Math.max(.2, b0 + .03); if (!sh.ev) for (const s of [-1, 1]) for (const k of sh.tail === 'quad' ? [.40, .55] : [.46]) { const z = (skin.at('back', s * hw * k, yE) ?? zr), g = new THREE.LatheGeometry([[.030, -.14], [.040, -.14], [.044, 0], [.050, .005], [.050, -.16]].map(p => new THREE.Vector2(...p)), hi ? 24 : 12); B.add(g, M.CHROME, new THREE.Matrix4().makeTranslation(s * hw * k, yE, z - .03).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))); B.cyl(M.TRIM, .042, .042, .01, s * hw * k, yE, z + .07, Math.PI / 2, 0, 12); }
  const zb = (skin.at('back', .1, b0 + .05) ?? zr); if (hi) for (let i = -3; i <= 3; i++) if (i) { const g = new THREE.BoxGeometry(.012, .10, .34, 1, 1, 4), p = g.attributes.position; for (let j = 0; j < p.count; j++) if (p.getY(j) < 0) p.setZ(j, p.getZ(j) * .8 + .03); g.computeVertexNormals(); B.add(g, M.TRIM, new THREE.Matrix4().makeTranslation(i * hw * .17, .15, zb + .13)); }
  if (hi) for (const s of [-.34, .26]) { const z0 = S.c0 - .02, y0 = S.top(z0, s) + .012, g = new THREE.BoxGeometry(.60, .012, .016, 10, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + s, z = z0 - .05 - (p.getX(i) + .3) * .18; p.setXYZ(i, x, p.getY(i) + S.top(z, x) + .016, p.getZ(i) + z); } g.computeVertexNormals(); B.add(g, M.TRIM); }
  } else if (sh.plate) { const y = sh.plate, z = Math.min(...[[0, 0], [.25, 0], [.25, .06], [0, .06], [.25, -.06], [0, -.06]].map(([a, b]) => skin.at('back', a, y + b) ?? 9)) - .004; B.box(M.TRIM, .54, .14, .02, 0, y, z - .004); B.add(new THREE.PlaneGeometry(.50, .11).rotateY(Math.PI), M.NUMBER, new THREE.Matrix4().makeTranslation(0, y, z - .0155)); }
  // Kits.
  const kit = look.kit; if (kit !== 'stock') {
    const wide = kit === 'wide', lip = (u, v) => { const x = lerp(-hw * .9, hw * .9, u); return [x, 0]; }, rows = []; for (let i = 0; i <= 24; i++) { const x = lip(i / 24)[0], z = skin.at('front', x * .98, f0 + .06) ?? zf - .3; rows.push([[x, .105, z - .30], [x, .098, z + (wide ? .10 : .05)], [x, .118, z + (wide ? .10 : .05)], [x, .128, z - .30]]); } B.grid(rows, () => M.PANEL, orient(rows.map(r => [r[2], r[3]]), 1, 1)); B.grid(rows, () => M.PANEL, !orient(rows.map(r => [r[2], r[3]]), 1, 1));
    for (const s of [-1, 1]) { const len = S.ax - S.bx - S.ra * 2 - .02, x = skin.at('side', (S.ax + S.bx) / 2, .24) ?? hw; B.box(M.PANEL, wide ? .12 : .07, .03, len, s * (x + .0), .135, (S.ax + S.bx) / 2); if (wide) B.box(M.PANEL, .012, .09, .34, s * (x + .055), .17, S.bx + S.ra + .20); }
    if (wide) for (const s of [-1, 1]) { for (const k of [0, 1]) { const z = zf - .42 - k * .07, y = lerp(f0, f1, .42) + k * .1, x = skin.at('side', z, y) ?? hw * .9; B.box(M.PANEL, .20, .010, .13, s * (x + .06), y, z, -.28, 0, s * .12); B.box(M.PANEL, .008, .06, .14, s * (x + .155), y + .015, z, -.28); } }
  }
  // Bonnet options.
  const hz = lerp(S.c0, zf, .40);
  if (look.hood === 'vent') both(s => { for (let i = 0; i < 3; i++) { const z = hz - .16 + i * .13; lay('top', (u, v) => [s * hw * lerp(.24, .46, u), z - u * .05 + v * .07], M.MESH, 6, 2, .003, (u, v) => [u * 3, v]); lay('top', (u, v) => [s * hw * lerp(.24, .46, u), z - u * .05 + .07 + v * .025], M.PANEL, 6, 2, (u, v) => .003 + Math.sin(v * Math.PI * .5) * .016); } });
  if (look.hood === 'scoop') { const g = new THREE.BoxGeometry(.56, .12, .70, 12, 3, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getZ(i) + .35) / .7, k = smooth(-.05, .8, t), x = p.getX(i) * lerp(.7, 1, t), z = hz - .05 + p.getZ(i), up = p.getY(i) > .03, e = 1 - Math.abs(p.getX(i) / .28) ** 4 * .35; p.setXYZ(i, x, S.top(z, x) - .02 + (up ? .02 + .10 * k * e : p.getY(i) < -.03 ? 0 : .05 * k), z); } g.computeVertexNormals(); B.add(g, M.PAINT); B.box(M.MESH, .47, .06, .01, 0, S.top(hz + .3) + .035, hz + .303); }
  if (look.hood === 'blower') { const hy = S.top(hz) - .02; B.box(M.CHROME, .34, .16, .42, 0, hy + .08, hz - .05); for (let i = 0; i < 7; i++) B.box(M.TRIM, .36, .008, .43, 0, hy + .02 + i * .021, hz - .05); const g = new THREE.BoxGeometry(.44, .12, .32, 8, 4, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setZ(i, p.getZ(i) * .8); p.setX(i, p.getX(i) * .94); } g.computeVertexNormals(); B.add(g, M.CHROME, new THREE.Matrix4().makeTranslation(0, hy + .22, hz - .05)); for (const x of [-.13, 0, .13]) { B.cyl(M.CHROME, .062, .062, .02, x, hy + .22, hz + .105, Math.PI / 2, 0, 20); B.cyl(M.TRIM, .052, .052, .022, x, hy + .22, hz + .106, Math.PI / 2, 0, 20); } B.cyl(M.TRIM, .05, .05, .03, -.1, hy + .06, hz + .17, Math.PI / 2, 0, 18); B.cyl(M.TRIM, .07, .07, .03, .06, hy + .02, hz + .17, Math.PI / 2, 0, 18); }
  // Wings.
  const wing = look.wing, wz = zr + .20, wy = S.top(wz), foil = (w, c, yy, zz, m, rx) => { const rows = [], n = 18; for (let i = 0; i <= n; i++) { const x = lerp(-w / 2, w / 2, i / n), dy = -.025 * Math.abs(x / w * 2) ** 3, r = []; for (let j = 0; j <= 16; j++) { const a = j / 16 * TAU, t = (1 - Math.cos(a)) / 2, th = .062 * c * 5 * (.2969 * Math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1036 * t ** 4) * 3.2, cam = -.10 * c * 4 * t * (1 - t), y = cam + (a < Math.PI ? th : -th), z = (.5 - t) * c; r.push([x, yy + dy + y * Math.cos(rx) - z * Math.sin(rx), zz + z * Math.cos(rx) + y * Math.sin(rx)]); } rows.push(r); } B.grid(rows, () => m, false); };
  const duck = (a, h, m) => { const rows = []; for (let i = 0; i <= 28; i++) { const x = lerp(-hw * .80, hw * .80, i / 28), e = 1 - Math.abs(x / (hw * .8)) ** 5, zz = zr + .10 + .13 * Math.abs(x / hw) ** 2.2, y0 = S.top(zz + a, x) - .004, y1 = S.top(zz, x); rows.push([[x, y0, zz + a], [x, lerp(y0, y1, .5) + h * .28 * e, zz + a * .5], [x, y1 + h * .72 * e, zz + a * .16], [x, y1 + h * e + .003, zz - .02], [x, y1 + h * .7 * e, zz - .035], [x, y1 - .06, zz + .02]]); } B.grid(rows, () => m, orient(rows.map(r => [r[0], r[2]]), 1, 1)); };
  if (wing === 'lip') duck(.14, .045, M.PANEL); if (wing === 'duck') duck(.34, .12, M.PAINT);
  if (wing === 'gt' || wing === 'twin') {
    const h = wing === 'gt' ? .26 : .30, z = zr + .14; foil(hw * 1.84, .34, wy + h, z, M.PANEL, .14); if (wing === 'twin') foil(hw * 1.84, .20, wy + h + .11, z - .17, M.PAINT, .42);
    for (const s of [-1, 1]) { const x = s * hw * .46, yb = S.top(z + .10, x) - .02, g = new THREE.BoxGeometry(.016, 1, .15, 1, 8, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5; p.setXYZ(i, p.getX(i) + x, lerp(yb, wy + h + .02, t), p.getZ(i) * lerp(1.1, .8, t) + z + .10 - Math.sin(t * Math.PI) * .05 - t * .08); } g.computeVertexNormals(); B.add(g, M.TRIM); const e = new THREE.BoxGeometry(.010, wing === 'gt' ? .15 : .27, .40, 1, 4, 4), q = e.attributes.position; for (let i = 0; i < q.count; i++) if (q.getZ(i) > .1 && q.getY(i) > 0) q.setY(i, q.getY(i) - (q.getZ(i) - .1) * .5); e.computeVertexNormals(); B.add(e, M.PANEL, new THREE.Matrix4().makeTranslation(s * hw * .925, wy + h + (wing === 'gt' ? .005 : .06), z - .02)); }
  }
  return { geo: B.build(parts), S: { ...S, cutF, cutB, yE, xE: sh.ex ? sh.ex[0] : hw * .46, hood: S.top(S.c0 + .35), belt: S.belt ?? sh.belt, headAt: S.headAt || [hw * .72, f1 - .02, zf], tailAt: S.tailAt || [hw * .62, sh.deck - .08, zr] } };
}

// ---- wheels ------------------------------------------------------------------
const wheelCache = new Map();
// detail: true for the player, false for traffic, 'mid' for rivals.
export function wheelGeo(style, r, w = .27, hi = true) {
  const key = style + r + w + hi; if (wheelCache.has(key)) return wheelCache.get(key);
  const B = new Shell(), full = hi === true, seg = full ? 56 : hi ? 28 : 18, rr = r * .74, h = w / 2, RZ = new THREE.Matrix4().makeRotationZ(-Math.PI / 2), lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg);
  { // Tyre: rounded shoulders, grooves cut into the tread on the detailed one. v runs across the profile.
    const side = [[rr, .78], [r * .80, .93], [r * .88, 1.0], [r * .945, .97], [r * .982, .88], [r, .74]], tread = full ? [[1, .50], [.976, .47], [.976, .41], [1, .38], [1, .10], [.976, .07], [.976, -.07], [1, -.10], [1, -.38], [.976, -.41], [.976, -.47], [1, -.50]].map(([k, y]) => [r * k, y]) : [];
    const g = lathe([...side.map(([a, b]) => [a, -b * h]), ...tread.map(([a, b]) => [a, -b * h]), ...side.slice().reverse().map(([a, b]) => [a, b * h])]), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const rad = Math.hypot(p.getX(i), p.getZ(i)), y = p.getY(i) / h; u.setXY(i, u.getX(i) * 4, Math.abs(y) > .75 || rad < r * .965 ? (1 - rad / r) / .26 * .5 : .5 + (y * .5 + .5) * .5); } B.add(g, 0, RZ); }
  B.add(lathe([[rr * 1.012, h * .80], [rr * 1.005, h * .86], [rr * .975, h * .86], [rr * .955, h * .70], [rr * .93, h * .3], [rr * .92, -h * .8]]), 1, RZ);
  const disc = lathe([[rr * .30, .013], [rr * .80, .013], [rr * .80, -.013], [rr * .30, -.013]]).translate(0, h * .02, 0); { const p = disc.attributes.position, u = disc.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / rr * .5 + .5, p.getZ(i) / rr * .5 + .5); } B.add(disc, 2, RZ);
  B.cyl(3, rr * .93, rr * .93, .01, -h * .35, 0, 0, 0, Math.PI / 2, seg);
  // A spoke is a rounded bar swept from hub to rim. w0/w1 half-widths, x face offset, a angle, tw sweep.
  const spoke = (a, w0, w1, x0, x1, { tw = 0, d = .022, dish = 0, waist = 0 } = {}) => {
    const n = full ? 9 : 4, m = full ? 10 : 6, rows = []; for (let i = 0; i <= n; i++) { const t = i / n, q = lerp(rr * .15, rr * .955, t), wd = lerp(w0, w1, t) * (1 - waist * Math.sin(Math.PI * t)) * (1 + .5 * smooth(.86, 1, t) + .35 * smooth(.16, 0, t)), xf = lerp(x0, x1, t) - dish * Math.sin(Math.PI * t), an = a + tw * t, c = Math.cos(an), s = Math.sin(an), r2 = []; for (let j = 0; j <= m; j++) { const b = j / m * TAU, cb = Math.cos(b), sb = Math.sin(b), z = Math.sign(cb) * Math.abs(cb) ** .55 * wd * (sb > 0 ? .80 : 1), x = xf + Math.sign(sb) * Math.abs(sb) ** .5 * d; r2.push([x, q * c - z * s, q * s + z * c]); } rows.push(r2); } B.grid(rows, () => 1, false); };
  const ring = (n, f) => { for (let i = 0; i < n; i++) f(i / n * TAU, i); };
  if (style === 'five' && hi) { const k = r * .74 / .2665, kx = h / .135 * .9; for (const p of bodyParts(full ? 'hi' : 'mid', 'rim')) { let R = 0; for (let i = 0; i < p.pos.length; i += 3) R = Math.max(R, Math.hypot(p.pos[i + 1], p.pos[i + 2])); wheelCache.R = Math.max(wheelCache.R || 0, R); const s = rr * .985 / wheelCache.R, g = new THREE.BufferGeometry(), P = p.pos.slice(); for (let i = 0; i < P.length; i += 3) { P[i] = P[i] * kx * .92; P[i + 1] *= s; P[i + 2] *= s; } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 3)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); B.add(g, p.slot === 'Rim2' ? 5 : 1); } }
  else if (style === 'mesh') ring(10, a => { for (const s of [-1, 1]) spoke(a, .010, .009, h * .62, h * .74, { tw: s * .34, d: .012 }); });
  else if (style === 'split') ring(5, a => { for (const o of [-.10, .10]) spoke(a + o * .4, .019, .016, h * .60, h * .76, { tw: o * 1.6, d: .018 }); });
  else if (style === 'turbine') ring(hi ? 15 : 9, a => spoke(a, .012, .020, h * .50, h * .76, { tw: .42, d: .012 }));
  else if (style === 'dish') { ring(6, a => spoke(a, .030, .024, -h * .05, h * .10, { d: .018, waist: .3 })); ring(hi ? 24 : 0, a => B.cyl(5, .006, .006, .012, h * .80, Math.cos(a) * rr * .955, Math.sin(a) * rr * .955, 0, Math.PI / 2, 6)); }
  else if (style === 'aero') { B.add(lathe([[0, h * .80], [rr * .35, h * .82], [rr * .72, h * .79], [rr * .93, h * .72]]).applyMatrix4(new THREE.Matrix4()), 1, RZ); ring(6, a => { for (const o of [0, .16]) B.box(3, .008, rr * .34, .020, h * .81, Math.cos(a + o) * rr * .66, Math.sin(a + o) * rr * .66, a + o + .3); }); }
  else ring(5, a => spoke(a, .042, .030, h * .56, h * .78, { waist: .25, d: .02 }));
  if (style !== 'five' || !hi) { const hx = h * (style === 'dish' ? .12 : style === 'aero' ? .80 : .62); B.add(lathe([[rr * .19, -.03], [rr * .19, .0], [rr * .16, .014], [rr * .09, .018], [0, .020]]).translate(0, hx, 0), 1, RZ); B.cyl(3, rr * .07, rr * .07, .004, hx + .021, 0, 0, 0, Math.PI / 2, 16); if (hi) ring(5, a => B.cyl(5, .009, .009, .016, hx + .012, Math.cos(a) * rr * .125, Math.sin(a) * rr * .125, 0, Math.PI / 2, 6)); }
  if (hi) for (const p of bodyParts(full ? 'hi' : 'mid', 'pad')) { const s = rr / .30, g = new THREE.BufferGeometry(), P = p.pos.map((v, i) => v * (i % 3 ? s : 1)); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 3)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); B.add(g, 4, new THREE.Matrix4().makeTranslation(.03, 0, 0)); }
  const g = B.build(); wheelCache.set(key, g); return g;
}
// The wheel that came with a detailed car: one part that turns, one (caliper) that does not.
function factoryWheel(id, lod) {
  const key = 'f' + id + lod; if (wheelCache.has(key)) return wheelCache.get(key); const all = carMesh(id).sets[lod], make = list => { const B = new Shell(), g = B.build(list.map(p => ({ ...p, slot: p.s === 'R' ? 1 : 0 }))); return g; };
  const r = { spin: make(all.filter(p => p.s !== 'C')), still: all.some(p => p.s === 'C') ? make(all.filter(p => p.s === 'C')) : null }; wheelCache.set(key, r); return r;
}
function tyreTex(kind) { // lower half: sidewall (rim at v=0, shoulder at .5); upper half: tread
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), n = kind === 'n'; g.fillStyle = n ? '#808080' : '#232326'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = n ? '#303030' : '#121214'; for (let i = 0; i < 16; i++) for (const s of [0, 1]) { g.save(); g.translate(i * 32, 0); g.beginPath(); if (s) { g.moveTo(0, 0); g.lineTo(9, 0); g.lineTo(26, 66); g.lineTo(17, 66); } else { g.moveTo(17, 190); g.lineTo(26, 190); g.lineTo(9, 256); g.lineTo(0, 256); } g.fill(); g.fillRect(s ? 6 : 20, 96 + s * 34, 5, 28); g.restore(); }
  g.fillStyle = n ? '#8c8c8c' : '#2a2a2e'; for (let i = 0; i < 128; i++) g.fillRect(i * 4, 256, 2, 26); g.strokeStyle = n ? '#a0a0a0' : '#2c2c30'; g.lineWidth = 3; for (const y of [300, 470, 486]) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.fillStyle = n ? '#d0d0d0' : '#4a4a50'; g.font = '700 62px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.save(); g.translate(256, 395); g.scale(1.5, 1); g.fillText('KARST  RS', 0, 22); g.restore();
  if (n) { const s = g.getImageData(0, 0, 512, 512).data, o = g.createImageData(512, 512), H = (x, y) => s[(((y + 512) % 512) * 512 + (x + 512) % 512) * 4] / 255; for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * 2.2, dy = (H(x, y - 1) - H(x, y + 1)) * 2.2, l = 1 / Math.hypot(dx, dy, 1), i = (y * 512 + x) * 4; o.data[i] = (dx * l * .5 + .5) * 255; o.data[i + 1] = (-dy * l * .5 + .5) * 255; o.data[i + 2] = (l * .5 + .5) * 255; o.data[i + 3] = 255; } g.putImageData(o, 0, 0); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (!n) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function discTex() { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#b4b6ba'; g.fillRect(0, 0, 256, 256); for (let r = 30; r < 128; r += 1.5) { g.strokeStyle = `rgba(${Math.random() < .5 ? '30,30,34' : '255,255,255'},${Math.random() * .16})`; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); } g.fillStyle = '#17181a'; for (let i = 0; i < 30; i++) for (let k = 0; k < 4; k++) { const a = i / 30 * TAU + k * .06, r = 58 + k * 12; g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 2.2, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// ---- materials ---------------------------------------------------------------
function grilleTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#060607'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#8d9096'; g.lineWidth = 7; const h = 128 / 4; for (let r = -1; r < 5; r++) for (let q = -1; q < 5; q++) { const x = q * 32 + (r & 1) * 16, y = r * h; g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * TAU + Math.PI / 6; g.lineTo(x + Math.cos(a) * 18.4, y + Math.sin(a) * 18.4); } g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const shared = {
  trim: new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: .45, metalness: .3 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: .16, metalness: 1 }),
  tire: new THREE.MeshStandardMaterial({ map: tyreTex('c'), normalMap: tyreTex('n'), roughness: .86 }),
  disc: new THREE.MeshStandardMaterial({ map: discTex(), roughness: .32, metalness: .9 }),
  hub: new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: .9 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x8e1f22, roughness: .6 }), cabin: new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: .8 }),
  grille: new THREE.MeshStandardMaterial({ color: 0x5a5d62, roughness: .5, metalness: .7, map: grilleTex() }),
  caliper: new THREE.MeshStandardMaterial({ color: 0xd8262f, roughness: .4 }),
};
export const PARTS = surfaced(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), 'all');
const lensMat = () => glassShader(new THREE.MeshPhysicalMaterial({ color: 0x20242a, roughness: .03, transparent: true, opacity: .10, depthWrite: false, clearcoat: 1, clearcoatRoughness: .02 }));
const LENS = lensMat();
const texCache = new Map();
function plateTex(number) {
  const k = 'n' + number; if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#f7f6f2'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 210px "Barlow Condensed", Arial Narrow, sans-serif'; g.fillText(number, 128, 140);
  g.font = '800 120px "Barlow Condensed", Arial Narrow, sans-serif'; g.fillText(number, 384, 140);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(k, t); return t;
}
function regTex(number) { const k = 'r' + number; if (texCache.has(k)) return texCache.get(k); const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d'); g.fillStyle = '#eceae2'; g.fillRect(0, 0, 512, 112); g.strokeStyle = '#1b2a4a'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 100); g.fillStyle = '#1b2a4a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 84px "Barlow Condensed", Arial Narrow, sans-serif'; g.fillText('SLP · ' + String(number).padStart(3, '0'), 256, 60); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(k, t); return t; }
export function paintMaterial(look) {
  const m = new THREE.MeshPhysicalMaterial({ color: look.paint, clearcoat: 1, clearcoatRoughness: .03, roughness: .40, metalness: .28 }); { const h = {}; m.color.getHSL(h); m.color.setHSL(h.h, Math.min(1, h.s * 1.08), h.l * (1 - .22 * h.s)); }
  switch (look.finish) {
    case 'metallic': m.metalness = .72; m.roughness = .34; break;
    case 'pearl': m.metalness = .45; m.roughness = .32; m.iridescence = 1; m.iridescenceIOR = 1.7; m.iridescenceThicknessMinimum = 180; m.iridescenceThicknessMaximum = 420; break;
    case 'matte': m.clearcoat = 0; m.roughness = .78; break;
    case 'satin': m.clearcoat = .35; m.clearcoatRoughness = .45; m.roughness = .5; m.metalness = .3; break;
    case 'chrome': m.metalness = 1; m.roughness = .05; m.color.lerp(new THREE.Color('#fff'), .35); break;
  }
  return m;
}
const TINT = { light: [0x0b0f12, .04], dark: [0x030405, .04], gold: [0x7a5a1c, .06], blue: [0x0c2f58, .05] };

const shellCache = new Map();
let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(.6, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); glowTex = new THREE.CanvasTexture(c); return glowTex;
}

var under = null; // soft dark patch the car sits in
function underTex() { if (under) return under; const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), d = g.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = Math.max(0, Math.abs(x - 31.5) / 32 - .52) / .48, v = Math.max(0, Math.abs(y - 63.5) / 64 - .74) / .26, k = clamp(1 - Math.hypot(u, v), 0, 1); d.data[(y * 64 + x) * 4 + 3] = 255 * k * k * (3 - 2 * k); } g.putImageData(d, 0, 0); return under = new THREE.CanvasTexture(c); }
// A car you can drive, race against or show in the garage.
export class CarModel {
  constructor(def, look, { police = false, hero = false } = {}) {
    this.def = def; this.look = look; this.shape = def.shape; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const C = carMesh(def.id), sh = { ...def.shape, ev: def.ev }, lod = C ? hero && C.sets.hi ? 'hi' : 'mid' : hero ? 'hi' : 'mid', key = [def.id, look.wing, look.kit, look.hood, lod, !!C].join(); this.lod = lod; this.real = !!C;
    if (!shellCache.has(key)) shellCache.set(key, buildCar(sh, look, lod, C && def.id));
    const { geo, S } = shellCache.get(key); this.S = S; this.baseGeo = geo;
    const [tc, tr] = TINT[look.tint] || TINT.light, d = look.decal, v4 = (l, n) => Array.from({ length: n }, (_, i) => new THREE.Vector4(...(l[i] || [0, 0, 0, 0])));
    const U = this.U = { uFlags: { value: new THREE.Vector3(d === 'twin' || d === 'works' ? 1 : d === 'single' ? 2 : d === 'offset' ? 3 : 0, d === 'side' || d === 'works' ? 1 : 0, d === 'number' || d === 'works' ? 1 : 0) }, uDecal: { value: new THREE.Color(look.decalColor) }, uCutF: { value: v4(S.cutF, 3) }, uCutB: { value: v4(S.cutB, 2) }, uDoor: { value: new THREE.Vector3((S.ax + S.bx) / 2 + .04, S.belt * .66, .25) }, uNum: { value: plateTex(look.number) }, uDirt: { value: 0 }, uBurn: { value: 0 }, uZf: { value: sh.L / 2 }, uTop: { value: new THREE.Color(look.paint) }, uTopY: { value: sh.roof && !C ? sh.belt * .82 : 9 } };
    this.paint = bodyShader(paintMaterial(look), U, { flake: { metallic: .16, pearl: .10, satin: .05 }[look.finish] || 0 }); this.panel = bodyShader(new THREE.MeshPhysicalMaterial({ color: 0x17181b, roughness: .42, metalness: .3, clearcoat: 1, clearcoatRoughness: .05 }), U, { panel: true });
    this.head = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: .2, emissive: 0xfff4e2, emissiveIntensity: .22, roughness: .1 });
    this.tail = new THREE.MeshPhysicalMaterial({ color: 0x8a0a0e, emissive: 0xff1a14, emissiveIntensity: .5, roughness: .12, clearcoat: 1 });
    this.glass = glassShader(new THREE.MeshPhysicalMaterial({ color: tc, roughness: tr, metalness: 0, specularIntensity: 1, clearcoat: hero ? 1 : 0, clearcoatRoughness: .02, transparent: hero, opacity: { light: .42, dark: .86, gold: .62, blue: .62 }[look.tint] || .5, depthWrite: !hero, side: THREE.FrontSide }));
    this.mesh = new THREE.Mesh(geo, [this.paint, this.glass, shared.trim, this.head, this.tail, shared.chrome, shared.trim, this.plate = new THREE.MeshStandardMaterial({ map: regTex(look.number), roughness: .5 }), this.panel, shared.leather, shared.cabin, shared.grille, PARTS, LENS]);
    if (C) { this.paint.side = this.glass.side = THREE.DoubleSide; this.paint.shadowSide = this.head.shadowSide = this.tail.shadowSide = THREE.BackSide; this.head.color.set(0xffffff); this.head.metalness = .75; surfaced(this.head, true); this.tail.color.set(0xffffff); this.tail.emissive.set(0xff3a28); surfaced(this.tail, true); }
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.body.add(this.mesh);
    // Wheels.
    this.rim = new THREE.MeshStandardMaterial({ color: look.rimColor, metalness: .85, roughness: .28 });
    if (C) surfaced(this.rim, false); const fac = C && look.rim === 'five' ? factoryWheel(def.id, lod === 'hi' ? 'whi' : 'wmid') : null, wg = fac ? fac.spin : wheelGeo(look.rim, sh.wr, C ? Math.min(.3, C.R.w) : .27, hero || 'mid'), mats = fac ? [PARTS, this.rim] : [shared.tire, this.rim, shared.disc, shared.hub, shared.caliper, shared.chrome];
    this.wheels = [[1, S.ax], [-1, S.ax], [1, S.bx], [-1, S.bx]].map(([s, z], i) => {
      const steer = new THREE.Group(), spin = new THREE.Group(), m = new THREE.Mesh(wg, mats);
      if (s < 0) m.rotation.y = Math.PI; m.castShadow = true; spin.add(m); steer.add(spin);
      if (fac?.still) { const k = new THREE.Mesh(fac.still, PARTS); if (s < 0) k.rotation.y = Math.PI; steer.add(k); }
      const A = C && (i < 2 ? C.F : C.R); if (A) m.scale.setScalar(A.r / C.R.r); steer.position.set(s * (A ? A.x : sh.W * .885 - .01), A ? A.r : sh.wr, z); this.root.add(steer); return { steer, spin, s, front: i < 2, y: steer.position.y };
    });
    this.drop = { stock: 0, low: .035, slam: .065 }[look.ride] || 0; this.body.position.y = -this.drop;
    // Contact shadow, underglow, lamp flares.
    const blobM = new THREE.MeshBasicMaterial({ map: glow(), color: 0x000000, transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -9 }); blobM.map = underTex();
    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(sh.W * 2.7, sh.L * 1.18).rotateX(-Math.PI / 2), blobM); this.contact.position.y = .035; this.contact.renderOrder = 1; this.root.add(this.contact);
    const gl = GLOWS.find(g => g.id === look.glow);
    if (gl && gl.id !== 'none') { this.glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(sh.W * 4.2, sh.L * 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow(), color: gl.color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.glowMesh.position.y = .045; this.glowMesh.renderOrder = 2; this.root.add(this.glowMesh); }
    const flare = (c, x, y, z, s) => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); f.position.set(x, y, z); f.scale.setScalar(s); this.body.add(f); return f; };
    const hd = S.headAt, tl = S.tailAt;
    this.headF = [-1, 1].map(s => flare(0xfff0d8, s * hd[0], hd[1], hd[2] + .06, .9)); this.tailF = [-1, 1].map(s => flare(0xff2018, s * tl[0], tl[1], tl[2] - .10, .55));
    this.flameM = new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying float l; varying vec3 n, e; void main(){ l = -position.z; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float l; varying vec3 n, e; uniform float t, k; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 1.6), d = .72 + .28 * sin(l * 30. - t * 90.), a = f * pow(max(1. - l, 0.), 1.5) * smoothstep(0., .03, l + .02); vec3 c = mix(vec3(.55, .85, 1.6), vec3(.10, .25, 1.5), smoothstep(.0, .55, l)); c += vec3(2.2, 2.0, 1.9) * smoothstep(.30, .0, l) * f; gl_FragColor = vec4(c * a * d * k * 2.6, 1.); }' });
    this.flames = [-1, 1].map(s => { const f = new THREE.Mesh(new THREE.CylinderGeometry(.012, .058, 1, 16, 8, true).rotateX(-Math.PI / 2).translate(0, 0, -.5), this.flameM); f.position.set(s * S.xE, S.yE, S.zr - .02); f.visible = false; this.body.add(f); return f; });
    if (police) this.addLightbar();
    this.dented = false; this.spinA = 0; this.night = 0; this.brakeOn = 0;
  }
  addLightbar() {
    const y = this.shape.H - this.drop, z = (this.S.r0 + this.S.r1) / 2;
    this.bar = [[-1, 0xff2020], [1, 0x2a5cff]].map(([s, c]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.5, .1, .2), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0 })); m.position.set(s * .27, y + .05, z); const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); f.scale.setScalar(3.4); f.position.set(s * .3, y + .1, z); this.body.add(m, f); return { m, f }; });
  }
  // speed m/s, steer radians, brake 0..1, boost 0..1
  update(dt, speed, steer, brake, boost, t = 0) {
    this.spinA += speed / this.shape.wr * dt;
    for (const w of this.wheels) { w.spin.rotation.x = this.spinA; if (w.front) w.steer.rotation.y = steer; }
    this.tail.emissiveIntensity = brake > .1 ? 4 : (this.real ? .12 : .4) + this.night * 1.5;
    for (const f of this.tailF) f.material.opacity = (brake > .1 ? .5 : .16) * (.25 + this.night * .75);
    for (const f of this.headF) f.material.opacity = this.night * .75;
    this.flames.forEach((f, i) => { f.visible = boost > .05; if (f.visible) { const k = .7 + Math.sin(t * 61 + i * 2) * .2 + Math.random() * .3; f.scale.set(1 + boost * .35, 1 + boost * .35, boost * .95 * k); this.flameM.uniforms.t.value = t; this.flameM.uniforms.k.value = Math.min(1.2, boost); } });
    if (this.bar) { const p = Math.floor(t * 7) % 2; this.bar.forEach((b, i) => { const on = i === p ? 1 : 0; b.m.material.emissiveIntensity = on * 7 + .3; b.f.material.opacity = on * .9; }); }
  }
  setNight(n) { this.night = n; this.head.emissiveIntensity = lerp(this.real ? .04 : .22, this.real ? 2.2 : 4.5, n); if (this.glowMesh) this.glowMesh.material.opacity = lerp(.35, .95, n); this.contact.material.opacity = lerp(.92, .8, n); }
  // Pushes the shell in around a local-space hit point.
  dent(lx, ly, lz, depth) {
    if (!this.dented) { this.mesh.geometry = this.baseGeo.clone(); this.dented = true; }
    const p = this.mesh.geometry.attributes.position, R = .55 + depth * 1.6, len = Math.hypot(lx, lz) || 1, dx = -lx / len, dz = -lz / len, max = Math.min(depth, .34);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = Math.hypot(x - lx, (y - ly) * .7, z - lz); if (d > R) continue;
      const o = this.baseGeo.attributes.position, moved = Math.hypot(x - o.getX(i), y - o.getY(i), z - o.getZ(i)), room = clamp(1 - moved / .42, 0, 1);
      const cr = Math.sin(x * 9 + z * 7) * Math.sin(y * 11 + z * 5 + 1.3) + .25 * Math.sin(x * 21 + y * 17) * Math.sin(z * 19), k = (1 - d / R) ** 1.4 * max * room;
      p.setXYZ(i, x + dx * k + cr * k * .16, y + cr * k * .20 - k * .08, z + dz * k + cr * k * .16);
    }
    p.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
  scorch(k) { this.U.uBurn.value = k; this.paint.clearcoat = Math.min(this.paint.clearcoat, 1 - k * .6); }
  repair() { if (this.dented) { this.mesh.geometry.dispose(); this.mesh.geometry = this.baseGeo; this.dented = false; } const f = paintMaterial(this.look); this.paint.clearcoat = f.clearcoat; f.dispose(); this.U.uBurn.value = 0; }
  dispose() { if (this.dented) this.mesh.geometry.dispose(); for (const m of [this.paint, this.panel, this.head, this.tail, this.glass, this.plate, this.rim]) m.dispose(); }
}

// ---- traffic --------------------------------------------------------------------
const TSH = {
  sedan: { L: 4.6, W: .9, H: 1.44, belt: .98, hood: .93, nose: .72, deck: 1.05, cab: [.95, .28, -.75, -1.45], wb: [1.36, -1.34], wr: .33, tail: 'bar', light: 'slant' },
  hatch: { L: 4.0, W: .87, H: 1.5, belt: 1.0, hood: .95, nose: .74, deck: 1.02, cab: [.95, .35, -1.45, -1.86], wb: [1.22, -1.22], wr: .315, tail: 'round', light: 'sweep' },
  suv: { L: 4.7, W: .97, H: 1.76, belt: 1.16, hood: 1.12, nose: .88, deck: 1.2, cab: [.85, .3, -1.7, -2.18], wb: [1.42, -1.38], wr: .38, tail: 'bar', light: 'slant', blunt: 1 },
};
export const TRAFFIC = {
  sedan: { hl: 2.3, hw: .92, h: 1.45, mass: 1400 }, taxi: { hl: 2.3, hw: .92, h: 1.6, mass: 1450 }, hatch: { hl: 2.0, hw: .88, h: 1.5, mass: 1150 }, suv: { hl: 2.35, hw: .98, h: 1.78, mass: 1950 },
  van: { hl: 2.7, hw: 1.0, h: 2.3, mass: 2200 }, truck: { hl: 4.0, hw: 1.22, h: 3.3, mass: 6500 }, bus: { hl: 5.6, hw: 1.27, h: 3.1, mass: 9500 },
};
const trafficGeo = new Map();
function trafficCar(sh, type) {
  const { parts, skin, S } = base(sh, 'lo'), B = new Shell(), rect = (k, x0, x1, y0, y1, m, off) => { const rows = []; for (let i = 0; i <= 10; i++) rows.push([y0, y1].map(y => skin.point(k, lerp(x0, x1, i / 10), y, off) || [lerp(x0, x1, i / 10), y, (k === 'front' ? 1 : -1) * sh.L / 2])); B.grid(rows, () => m, orient(rows, 2, k === 'front' ? 1 : -1)); }, y = sh.nose;
  rect('front', -sh.W * .5, sh.W * .5, y * .42, y * .72, M.TRIM, .006); rect('back', -sh.W * .75, sh.W * .75, sh.deck * .74, sh.deck * .78, M.TAIL, .008); rect('back', -.26, .26, sh.deck * .5, sh.deck * .5 + .11, M.DECAL, .012); rect('front', -.26, .26, y * .5, y * .5 + .11, M.DECAL, .014);
  if (type === 'taxi') { const z = (S.r0 + S.r1) / 2; B.box(M.TRIM, .5, .06, .2, 0, sh.H + .01, z); B.box(M.HEAD, .44, .13, .16, 0, sh.H + .1, z); } return B.build(parts);
}
// Box with rounded edges and matching normals.
function rbox(w, h, d, r, n = 3) {
  const g = new THREE.BoxGeometry(1, 1, 1, n * 2 + 1, n * 2 + 1, n * 2 + 1), p = g.attributes.position, m = g.attributes.normal, H = [w / 2, h / 2, d / 2], N = n * 2 + 1, v = [0, 0, 0], c = [0, 0, 0];
  for (let i = 0; i < p.count; i++) { let l = 0; for (let k = 0; k < 3; k++) { const t = Math.round((p.array[i * 3 + k] + .5) * N), s = t <= n ? -1 : 1, f = t <= n ? t / n : (N - t) / n; c[k] = s * (H[k] - r); v[k] = s * Math.cos(f * Math.PI / 2); } for (let k = 0; k < 3; k++) if (Math.abs(p.array[i * 3 + k]) > .4999) v[k] = Math.sign(p.array[i * 3 + k]); l = Math.hypot(...v); for (let k = 0; k < 3; k++) { p.array[i * 3 + k] = c[k] + v[k] / l * r; m.array[i * 3 + k] = v[k] / l; } } return g;
}
function shear(g, f) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = f(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, ...q); } g.computeVertexNormals(); return g; }
function boxVehicle(type) {
  const B = new Shell(), T = TRAFFIC[type], w = T.hw * 2, L = T.hl * 2, zf = T.hl, at = (g, m, x, y, z, rx = 0, ry = 0) => B.add(g, m, new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)))), wr = type === 'van' ? .36 : .5, wz = [T.hl * .62, -T.hl * .58];
  const arches = () => { for (const z of wz) for (const s of [-1, 1]) { at(new THREE.CylinderGeometry(wr * 1.16, wr * 1.16, .5, 24, 1, false, 0, TAU).rotateZ(Math.PI / 2), M.TRIM, s * (T.hw - .245), wr, z); const ring = new THREE.TorusGeometry(wr * 1.17, .035, 6, 24, Math.PI).rotateY(Math.PI / 2); at(ring, M.TRIM, s * (T.hw + .002), wr, z); } };
  const mirrors = (y, z, h) => { for (const s of [-1, 1]) { at(rbox(.10, h, .16, .035, 2), M.TRIM, s * (T.hw + .16), y, z); B.box(M.TRIM, .2, .03, .03, s * (T.hw + .06), y + h * .3, z - .02); B.box(M.CHROME, .08, h * .8, .005, s * (T.hw + .16), y, z - .082); } };
  const lamp = (y, z, lw, lh, inset = .3) => { for (const s of [-1, 1]) { at(rbox(lw + .05, lh + .05, .06, .025, 2), M.TRIM, s * (T.hw - inset), y, z - .01); at(rbox(lw, lh, .06, .03, 2), M.HEAD, s * (T.hw - inset), y, z + .005); } }, tail = (y, lw, lh) => { for (const s of [-1, 1]) at(rbox(lw, lh, .06, .025, 2), M.TAIL, s * (T.hw - lw / 2 - .04), y, -zf - .005); }, plates = y => { for (const s of [-1, 1]) B.box(M.DECAL, .5, .11, .01, 0, y, s * (zf + .03)); };
  if (type === 'van') {
    // One hull, nose sloped into the screen.
    const prof = [[-zf, .34], [-zf, 1.2], [-zf + .05, 2.12], [-zf + .14, 2.26], [-zf + .5, 2.30], [.65, 2.30], [1.05, 2.24], [1.32, 2.10], [1.95, 1.32], [2.12, 1.20], [2.52, 1.02], [2.66, .86], [2.70, .55], [2.68, .34]], rows = prof.map(([z, y], i) => { const ny = clamp((y - 1.1) / 1.2, 0, 1), hw = T.hw - ny * .10 - (z > 2.2 ? (z - 2.2) * .16 : 0), e = i > 2 && i < 9 ? .07 : .03, r = []; for (const [k, dy] of [[-1, -e * 1.8], [-.985, -e * .7], [-.94, 0], [-.5, .012], [0, .018], [.5, .012], [.94, 0], [.985, -e * .7], [1, -e * 1.8]]) r.push([hw * k, y + (i > 3 && i < 12 ? dy : 0), z - (i < 3 && Math.abs(k) > .97 ? -.05 * (Math.abs(k) - .97) * 33 : 0)]); return r; }); B.grid(rows, i => i === 7 ? M.GLASS : M.PAINT, false);
    for (const s of [-1, 1]) { const pts = rows.map(r => r[s < 0 ? 0 : 8]), sh2 = new THREE.Shape(pts.map(p => new THREE.Vector2(p[2], p[1]))), g = new THREE.ShapeGeometry(sh2), p = g.attributes.position, q = new Float32Array(p.count * 3), nn = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { q.set(pts[i] || [0, 0, 0], i * 3); nn.set([s, .08, 0], i * 3); } g.setAttribute('position', new THREE.BufferAttribute(q, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); if (s > 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]]; } B.add(g, M.PAINT);
      const sx = s * (T.hw - .062), win = (z0, z1, z2, z3, y0, y1, m = M.GLASS, dx = .008) => { const a = [[s * (T.hw - .012 + dx), y0, z0], [s * (T.hw - .012 + dx), y0, z1], [s * (T.hw - .075 + dx), y1, z2], [s * (T.hw - .075 + dx), y1, z3]], r = [[a[0], a[3]], [a[1], a[2]]]; B.grid(r, () => m, orient(r, 0, s)); }; win(.72, 1.78, 1.30, .74, 1.30, 2.02); win(.66, 1.9, 1.36, .68, 1.26, 2.07, M.TRIM, .003); void sx;
      for (const z of [.62, -.72]) B.box(M.TRIM, .006, 1.55, .012, s * (T.hw - .028), 1.3, z, 0, 0, s * .05); B.box(M.TRIM, .02, .05, 2.6, s * (T.hw + .004), .72, -.4); B.box(M.TRIM, .03, .035, .16, s * (T.hw + .005), 1.12, .5); B.box(M.TRIM, .012, .02, 1.7, s * (T.hw - .01), 1.42, -1.6); }
    B.box(M.TRIM, .012, 1.8, .01, 0, 1.25, -zf - .004); for (const s of [-1, 1]) at(new THREE.BoxGeometry(.66, .55, .012), M.GLASS, s * .42, 1.72, -zf + .022, -.05); at(rbox(w * .98, .24, .16, .06), M.TRIM, 0, .42, zf - .02); at(rbox(w * .98, .2, .16, .06), M.TRIM, 0, .42, -zf + .02); at(rbox(.9, .16, .06, .03), M.MESH, 0, .72, zf - .02); lamp(.84, zf - .12, .34, .16, .26); tail(1.15, .13, .55); mirrors(1.42, 1.62, .24); plates(.55); B.box(M.TRIM, w * .9, .2, L * .96, 0, .28, 0);
  } else if (type === 'truck') {
    const cab = shear(rbox(w * .96, 2.15, 2.0, .16, 4), (x, y, z) => [x * (1 - Math.max(0, y) * .05), y, z - Math.max(0, y) * (z > 0 ? .16 : 0)]); at(cab, M.PAINT, 0, 1.62, zf - 1.02); const scr = [[-1.02, 1.72], [1.02, 1.72], [.92, 2.42], [-.92, 2.42]].map(([x, y]) => [x * .98, y, zf - .012 - Math.max(0, y - 1.62) * .16]), r = [[scr[0], scr[3]], [scr[1], scr[2]]]; B.grid(r, () => M.GLASS, orient(r, 2, 1)); for (const s of [-1, 1]) { const q = [[zf - 1.45, 1.75], [zf - .32, 1.75], [zf - .45, 2.38], [zf - 1.45, 2.38]].map(([z, y]) => [s * (w * .48 * (1 - Math.max(0, y - 1.62) * .05) + .006), y, z]), k = [[q[0], q[3]], [q[1], q[2]]]; B.grid(k, () => M.GLASS, orient(k, 0, s)); B.box(M.TRIM, .008, 1.7, .012, s * w * .482, 1.5, zf - 1.55); B.box(M.CHROME, .03, .03, .2, s * w * .485, 1.55, zf - 1.35); at(new THREE.CylinderGeometry(.3, .3, .9, 18).rotateX(Math.PI / 2), M.CHROME, s * (T.hw - .32), .74, .5); B.box(M.TRIM, .04, .34, 3.0, s * (T.hw - .06), .72, -1.0); }
    at(rbox(w, 2.45, L - 2.25, .03, 1), M.DECAL, 0, 2.08, -1.12); for (const s of [-1, 1]) { for (const y of [.88, 3.28]) B.box(M.CHROME, .04, .07, L - 2.25, s * (T.hw - .005), y, -1.12); } for (const x of [-T.hw + .04, 0, T.hw - .04]) B.box(M.CHROME, .05, 2.4, .03, x, 2.08, -zf - .008); at(shear(rbox(w * .8, .6, 1.2, .14, 3), (x, y, z) => [x, y - (z > 0 ? (z) * .5 : 0), z]), M.PAINT, 0, 2.85, zf - 1.3);
    at(rbox(w * .97, .36, .24, .07), M.TRIM, 0, .58, zf); at(rbox(w * .6, .34, .05, .03), M.MESH, 0, 1.12, zf + .0); for (let i = 0; i < 3; i++) B.box(M.CHROME, w * .58, .02, .06, 0, 1.02 + i * .1, zf + .005); B.box(M.TRIM, 1.0, .24, L * .96, 0, .72, 0); lamp(.86, zf + .02, .34, .18, .32); tail(.72, .4, .14); mirrors(2.1, zf - .5, .5); plates(.52); B.box(M.CHROME, w * .9, .1, .06, 0, .5, -zf + .05);
  } else {
    const hull = shear(rbox(w, 2.62, L, .15, 4), (x, y, z) => [x * (y > .3 ? 1 - (y - .3) * .045 : 1), y, z]); at(hull, M.PAINT, 0, 1.70, 0); const band = (s, z0, z1, y0, y1, m, dx) => { const q = [[z0, y0], [z1, y0], [z1, y1], [z0, y1]].map(([z, y]) => [s * (T.hw * (y - 1.7 > .3 ? 1 - (y - 2.0) * .045 : 1) + dx), y, z]), k = [[q[0], q[3]], [q[1], q[2]]]; B.grid(k, () => m, orient(k, 0, s)); };
    for (const s of [-1, 1]) { band(s, -zf + .3, zf - .45, 1.42, 2.62, M.TRIM, .004); const n = 7, a = -zf + .36, b = zf - .5, st = (b - a) / n; for (let i = 0; i < n; i++) band(s, a + i * st + .03, a + (i + 1) * st - .03, 1.47, 2.57, M.GLASS, .008); for (let i = 0; i < 6; i++) B.box(M.TRIM, .006, .7, .01, s * (T.hw + .001), .95, -zf + 1.6 + i * 1.7); band(s, -zf + 2.4, zf - 4.2, .82, 1.30, M.DECAL, .005); if (s < 0) for (const z of [zf - .95, -.4]) { band(s, z - .62, z + .62, .42, 2.5, M.TRIM, .010); for (const k of [-1, 1]) band(s, z + k * .30 - .26, z + k * .30 + .26, .55, 2.42, M.GLASS, .016); } }
    for (const [sg, y0] of [[1, 1.15], [-1, 1.6]]) { const q = [[-1.12, y0], [1.12, y0], [1.06, 2.55], [-1.06, 2.55]].map(([x, y]) => [x, y, sg * (zf + .005)]), k = [[q[0], q[3]], [q[1], q[2]]]; B.grid(k, () => M.GLASS, orient(k, 2, sg)); } B.box(M.TRIM, w * .86, .32, .02, 0, 2.78, zf - .002); B.box(M.HEAD, w * .62, .18, .01, 0, 2.78, zf + .012);
    at(rbox(w * .98, .34, .2, .08), M.TRIM, 0, .52, zf - .04); at(rbox(w * .98, .3, .2, .08), M.TRIM, 0, .52, -zf + .04); lamp(.88, zf + .0, .42, .16, .34); tail(1.1, .16, .5); mirrors(2.3, zf + .12, .42); plates(.52); for (const z of [-3, 0.6]) at(rbox(1.7, .24, 1.9, .09), M.DECAL, 0, 3.08, z); for (const x of [-.4, .4]) B.box(M.TRIM, .7, .02, .02, x, 1.2, zf + .02, 0, 0, .5); B.box(M.TRIM, w * .97, .2, L * .97, 0, .40, 0);
  }
  arches(); return B.build();
}
// Detailed traffic: which mesh each type uses, and its measurements.
const TCAR = { sedan: 't_sedan', taxi: 't_sedan', hatch: 't_hatch', suv: 't_suv' };
function trafficReal(type, lod) {
  const C = carMesh(TCAR[type]), k = type + lod; if (trafficGeo.has(k)) return trafficGeo.get(k); const B = new Shell(), R = Object.values(C.sets[lod]), y = type === 'suv' ? .82 : type === 'hatch' ? .62 : .62, skin = new Skin({ L: C.L, W: C.W, H: C.H }); for (const p of R) skin.add(p.pos, p.idx);
  for (const [v, sg] of [['back', -1], ['front', 1]]) { const h = v === 'front' ? .42 : y, z = skin.at(v, 0, h) ?? sg * C.L / 2; B.box(M.DECAL, .5, .11, .012, 0, h, z + sg * .012); }
  if (type === 'taxi') { B.box(M.TRIM, .5, .05, .2, 0, C.H + .01, -.1); B.box(M.HEAD, .44, .13, .16, 0, C.H + .09, -.1); }
  if (lod === 'xlo') for (const z of [C.F.z, C.R.z]) for (const q of [-1, 1]) { const r = C.R.r, m = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(q * C.R.x, r, z); B.add(new THREE.CylinderGeometry(r, r, .22, 12).toNonIndexed(), M.TRIM, m); B.add(new THREE.CylinderGeometry(r * .66, r * .66, .235, 10).toNonIndexed(), M.CHROME, m); }
  const g = B.build(R); trafficGeo.set(k, g); return g;
}
const shiny = m => { m.onBeforeCompile = s => mirror(s); m.customProgramCacheKey = () => 'shiny'; return m; };
export class TrafficModel {
  constructor(type, color, near = false) {
    this.type = type; const T = TRAFFIC[type], loft = TSH[type === 'taxi' ? 'sedan' : type]; this.root = new THREE.Group(); this.body = this.root;
    const C = TCAR[type] && carMesh(TCAR[type]); if (!C && !trafficGeo.has(type)) trafficGeo.set(type, loft ? trafficCar(loft, type) : boxVehicle(type));
    this.paint = shiny(new THREE.MeshPhysicalMaterial({ color: type === 'taxi' ? 0xf0b010 : color, roughness: .42, metalness: .15, clearcoat: .9, clearcoatRoughness: .05 }));
    const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d6, emissiveIntensity: .5 }), tail = new THREE.MeshStandardMaterial({ color: 0x7a0d10, emissive: 0xff1a14, emissiveIntensity: .4 }); this.head = head; this.tail = tail;
    if (C) { for (const m of [this.paint, head, tail]) { m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide; } surfaced(this.paint, false); surfaced(head, true); head.metalness = .7; head.roughness = .15; tail.color.set(0xffffff); tail.roughness = .15; surfaced(tail, true); }
    const mats = [this.paint, TrafficModel.glass, shared.trim, head, tail, shared.chrome, TrafficModel.box, shared.trim, type === 'suv' && !C ? shared.trim : this.paint, shared.trim, shared.trim, shared.grille, PARTS, TrafficModel.lens]; this.mesh = new THREE.Mesh(C ? trafficReal(type, 'lo') : trafficGeo.get(type), mats); this.mesh.castShadow = true;
    if (C && near) { const lod = new THREE.LOD(), m = new THREE.Mesh(trafficReal(type, 'mid'), mats); m.castShadow = true; lod.addLevel(m, 0); lod.addLevel(this.mesh, 30); this.root.add(lod); } else this.root.add(this.mesh);
    const wr = C ? C.R.r : loft ? loft.wr : type === 'van' ? .36 : .5, fac = C && factoryWheel(TCAR[type], near ? 'wmid' : 'wlo'), wz = C ? [C.F.z, C.R.z] : loft ? loft.wb : [T.hl * .62, -T.hl * .58], g = fac ? fac.spin : wheelGeo('five', wr, wr > .4 ? .32 : .24, false); this.wr = wr; this.wx = C ? C.R.x : T.hw - .14; this.wz = wz;
    this.axles = wz.map(z => { const a = new THREE.Group(); a.position.set(0, wr, z); for (const s of [-1, 1]) { const m = new THREE.Mesh(g, fac ? [PARTS, TrafficModel.rim] : [shared.tire, TrafficModel.rim, shared.disc, shared.hub, shared.hub, shared.chrome]); m.position.x = s * this.wx; if (s < 0) m.rotation.y = Math.PI; a.add(m); } this.root.add(a); return a; });
    const c = new THREE.Mesh(new THREE.PlaneGeometry(T.hw * 2.7, T.hl * 2.36).rotateX(-Math.PI / 2), TrafficModel.shadow); c.position.y = .03; this.root.add(c);
    const flare = (col, x, y, z, s) => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); f.position.set(x, y, z); f.scale.setScalar(s); this.root.add(f); return f; }; if (C) { head.emissive.set(0xfff0d6); }
    this.real = !!C; this.hf = [-1, 1].map(s => flare(0xfff0d8, s * T.hw * .75, .82, T.hl + .05, 1.5)); this.tf = [-1, 1].map(s => flare(0xff2018, s * T.hw * .75, .92, -T.hl - .05, .8));
  }
  setNight(n) { this.head.emissiveIntensity = lerp(this.real ? .03 : .4, this.real ? 1.8 : 4, n); this.tail.emissiveIntensity = lerp(this.real ? .1 : .4, 1.6, n); this.hf.forEach(f => f.material.opacity = n * .8); this.tf.forEach(f => f.material.opacity = n * .45); }
  update(dt, speed) { for (const a of this.axles) a.rotation.x += speed / this.wr * dt; }
  dispose() { this.paint.dispose(); this.head.dispose(); this.tail.dispose(); }
}
TrafficModel.glass = shiny(new THREE.MeshPhysicalMaterial({ color: 0x0a0e12, roughness: .05, metalness: 0, clearcoat: 1, clearcoatRoughness: .02 }));
TrafficModel.lens = lensMat();
TrafficModel.rim = surfaced(new THREE.MeshStandardMaterial({ color: 0xa9adb3, roughness: .35, metalness: .85 }), false);
TrafficModel.box = new THREE.MeshStandardMaterial({ color: 0xe9e7e1, roughness: .7 });
TrafficModel.shadow = new THREE.MeshBasicMaterial({ map: underTex(), color: 0, transparent: true, opacity: .85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

// Instancing kit for kerbside cars: body, one wheel, and where the wheels go.
export function parkedKit(type) {
  const t = new TrafficModel(type, 0xffffff), loft = TSH[type], T = TRAFFIC[type], w = t.axles[0].children[0]; for (const g of [t.mesh.geometry, w.geometry]) g.userData.keep = true; t.head.emissiveIntensity = 0; t.tail.emissiveIntensity = .1;
  const far = trafficReal(type, 'xlo'); far.userData.keep = true; return { type, far, geo: t.mesh.geometry, mats: t.mesh.material, wheel: w.geometry, wmats: w.material, r: t.wr, at: t.wz.flatMap(z => [[t.wx, z, 0], [-t.wx, z, Math.PI]]) };
}

// Interior shown in the driver's-eye view.
export class Cockpit {
  constructor(shape) {
    this.root = new THREE.Group(); const dark = new THREE.MeshStandardMaterial({ color: 0x202227, roughness: .85, emissive: 0x07080a }), soft = new THREE.MeshStandardMaterial({ color: 0x2c2f35, roughness: .7, emissive: 0x08090b }), red = new THREE.MeshStandardMaterial({ color: 0xb3212b, roughness: .6 });
    const add = (g, m, x, y, z, rx = 0, ry = 0, rz = 0, p = this.root) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
    // Eye is the origin; driver sits left of centre (car +x is the driver's left).
    const dx = -.34; const dash = new THREE.CylinderGeometry(.2, .2, 1.5, 20, 1); dash.scale(1, 1, 1.4);
    add(dash, dark, dx, -.44, .78, 0, 0, Math.PI / 2); add(new THREE.BoxGeometry(1.5, .4, .3), dark, dx, -.66, .72); add(new THREE.BoxGeometry(1.36, .012, .02), red, dx, -.36, .54);
    add(new THREE.BoxGeometry(.26, .5, .8), soft, dx, -.8, .4); const hood = new THREE.CylinderGeometry(.17, .19, .16, 24, 1, true, -Math.PI * .5, Math.PI); add(hood, soft, 0, -.30, .60, Math.PI / 2, 0, 0);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(.028, .035, .95, 8), dark, dx + s * .76, .06, .66, -.86, 0, s * .22);
    add(new THREE.BoxGeometry(1.32, .07, .5), dark, dx, .33, .16); for (const s of [-1, 1]) add(new THREE.BoxGeometry(.08, .3, 1.5), soft, dx + s * .84, -.55, .1);
    // Gauges.
    this.cv = document.createElement('canvas'); this.cv.width = 256; this.cv.height = 128; this.ctx = this.cv.getContext('2d'); this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    add(new THREE.PlaneGeometry(.32, .16), new THREE.MeshBasicMaterial({ map: this.tex }), 0, -.215, .585, .12, Math.PI, 0);
    // Wheel with gloved hands.
    this.wheel = new THREE.Group(); const tilt = new THREE.Group(); tilt.position.set(0, -.345, .43); tilt.rotation.x = -.38; tilt.add(this.wheel); this.root.add(tilt);
    add(new THREE.TorusGeometry(.165, .017, 10, 36), dark, 0, 0, 0, 0, 0, 0, this.wheel); add(new THREE.CylinderGeometry(.05, .05, .03, 20), soft, 0, 0, 0, Math.PI / 2, 0, 0, this.wheel); for (const a of [0, Math.PI, -Math.PI / 2]) add(new THREE.BoxGeometry(.13, .03, .012), soft, Math.cos(a) * .1, Math.sin(a) * .1, 0, 0, 0, a, this.wheel);
    add(new THREE.BoxGeometry(.03, .02, .036), red, 0, .165, 0, 0, 0, 0, this.wheel);
    const glove = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: .8 }); for (const s of [-1, 1]) { const h = add(new THREE.SphereGeometry(.042, 12, 10), glove, s * .165, .02, -.012, 0, 0, 0, this.wheel); h.scale.set(.8, 1.35, 1); const arm = add(new THREE.CapsuleGeometry(.038, .22, 4, 10), glove, s * .20, -.10, -.13, .9, 0, s * -.2, this.wheel); arm.scale.set(1, 1, 1); }
    // Mirror.
    this.mirror = add(new THREE.PlaneGeometry(.30, .075), new THREE.MeshBasicMaterial({ color: 0xffffff }), dx + .02, .20, .56, 0, Math.PI, 0); add(new THREE.BoxGeometry(.32, .095, .02), dark, -.21, .165, .575);
    this.mirror.position.set(-.21, .165, .56); this.root.traverse(o => { o.frustumCulled = false; if (o.isMesh) { o.renderOrder = 1000; o.material.transparent = true; o.castShadow = false; } });
    // Drawn last, over a cleared depth buffer, so the car's own shell never pokes through.
    const wipe = new THREE.Mesh(new THREE.PlaneGeometry(.001, .001), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); wipe.renderOrder = 999; wipe.frustumCulled = false; wipe.position.z = 1; wipe.onBeforeRender = r => r.clearDepth(); this.root.add(wipe);
  }
  draw(kmh, rpm, gear, nitro, unit) {
    const g = this.ctx; g.fillStyle = '#07080a'; g.fillRect(0, 0, 256, 128); g.lineWidth = 9; g.strokeStyle = '#2b2e34'; g.beginPath(); g.arc(70, 72, 46, Math.PI * .8, Math.PI * 2.2); g.stroke();
    g.strokeStyle = rpm > .88 ? '#ff3b3b' : '#f7d417'; g.beginPath(); g.arc(70, 72, 46, Math.PI * .8, Math.PI * (.8 + 1.4 * clamp(rpm, .02, 1))); g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 44px Arial Narrow, sans-serif'; g.fillText(gear, 70, 88); g.font = '700 60px Arial Narrow, sans-serif'; g.fillText(Math.round(kmh), 186, 72); g.font = '16px Arial'; g.fillStyle = '#9aa'; g.fillText(unit, 186, 92);
    g.fillStyle = '#222'; g.fillRect(136, 104, 100, 8); g.fillStyle = '#59d8ff'; g.fillRect(136, 104, 100 * nitro, 8); this.tex.needsUpdate = true;
  }
}
