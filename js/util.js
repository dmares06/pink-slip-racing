// Small maths, random and geometry helpers shared by every module.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapPi = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
export const mod = (a, n) => ((a % n) + n) % n;
export const TAU = Math.PI * 2;

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Seeded generator, so a course is identical every time it is loaded.
export function makeRng(seed) {
  let a = (typeof seed === 'string' ? hashStr(seed) : seed) >>> 0;
  const r = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + r() * (hi - lo);
  r.int = (lo, hi) => Math.floor(lo + r() * (hi - lo + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  return r;
}

// Seeded 2D gradient noise in roughly [-1, 1].
export function makeNoise(seed) {
  const rng = makeRng(seed), perm = new Uint8Array(512), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const g = (h, x, y) => { const a = h / 256 * TAU; return Math.cos(a) * x + Math.sin(a) * y; };
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const n = (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, xi = X & 255, yi = Y & 255;
    const u = fade(fx), v = fade(fy), A = perm[xi] + yi, B = perm[xi + 1] + yi;
    return 1.5 * lerp(lerp(g(perm[A], fx, fy), g(perm[B], fx - 1, fy), u),
      lerp(g(perm[A + 1], fx, fy - 1), g(perm[B + 1], fx - 1, fy - 1), u), v);
  };
  n.fbm = (x, y, oct = 4) => { let s = 0, a = .5, f = 1; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); f *= 2.03; a *= .5; } return s; };
  n.ridge = (x, y, oct = 4) => { let s = 0, a = .5, f = 1; for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(n(x * f, y * f))); f *= 2.03; a *= .5; } return s; };
  return n;
}

// ---- geometry -------------------------------------------------------------
const _c = new THREE.Color();
export function tint(geo, color) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
}
// Coloured primitives that merge into one draw call.
export const box = (w, h, d, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  tint(new THREE.BoxGeometry(w, h, d).applyMatrix4(mat4(x, y, z, rx, ry, rz)), color);
export const cyl = (r0, r1, h, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8) =>
  tint(new THREE.CylinderGeometry(r0, r1, h, seg).applyMatrix4(mat4(x, y, z, rx, ry, rz)), color);
export const ball = (r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 8) =>
  tint(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)).applyMatrix4(mat4(x, y, z, 0, 0, 0, sx, sy, sz)), color);
export function merge(list) {
  const flat = list.flat().map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k); return n; });
  return mergeGeometries(flat, false);
}
// Lumpy version of a sphere, for rocks and tree crowns.
export function blob(r, color, seed, amount = .25, detail = 1, sy = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const h = hashStr(seed + v.x.toFixed(2) + v.y.toFixed(2) + v.z.toFixed(2)) / 4294967296;
    v.multiplyScalar(1 + (h - .5) * 2 * amount); p.setXYZ(i, v.x, v.y * sy, v.z);
  }
  g.computeVertexNormals();
  return tint(g, color);
}

// Instances grouped by map cell, so distant or off-screen groups are culled.
export class Scatter {
  constructor(cell = 160) { this.cell = cell; this.kinds = new Map(); }
  define(key, geo, material, opt = {}) { this.kinds.set(key, { geo, material, opt, cells: new Map() }); }
  add(key, x, y, z, ry = 0, s = 1, sy = s, color = null, rx = 0, rz = 0) {
    const k = this.kinds.get(key), c = k.opt.cell || this.cell, id = Math.floor(x / c) + ',' + Math.floor(z / c);
    if (!k.cells.has(id)) k.cells.set(id, []);
    k.cells.get(id).push([mat4(x, y, z, rx, ry, rz, s, sy, s), color]);
  }
  build(group) {
    for (const { geo, material, opt, cells } of this.kinds.values()) for (const list of cells.values()) {
      const m = new THREE.InstancedMesh(geo, material, list.length);
      list.forEach(([mat, color], i) => { m.setMatrixAt(i, mat); if (color !== null) m.setColorAt(i, _c.set(color)); });
      m.castShadow = opt.shadow !== false; m.receiveShadow = !!opt.receive;
      if (opt.init) opt.init(m); if (material.userData?.depth) m.customDepthMaterial = material.userData.depth;
      m.computeBoundingSphere();
      if (opt.pad) m.boundingSphere.radius += opt.pad;
      m.userData.far = opt.far || 900; m.userData.near = opt.near || 0; m.userData.cullable = true;
      group.add(m);
    }
  }
}

export const fmtMoney = n => '$' + Math.round(n).toLocaleString('en-US');
export const fmtTime = t => { if (!isFinite(t)) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };

// Lumpy boulder with box-projected texture coordinates.
export function rockGeo(seed, flat = .8) {
  const n = makeNoise(seed), rng = makeRng(seed), g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, cuts = Array.from({ length: 11 }, () => { const a = rng() * TAU, y = rng() * 1.5 - .5, r = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.cos(a) * r, y, Math.sin(a) * r, .62 + rng() * .3]; }), v = new THREE.Vector3(), nn = new Float32Array(p.count * 3), map = new Map();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let k = 1 + n(v.x * 1.4 + 9, v.y * 1.4 + v.z * 1.1) * .25; for (const [a, b, c, d] of cuts) { const q = v.x * a + v.y * b + v.z * c; if (q > 0) k = Math.min(k, d / q); } k += n(v.x * 4 + v.y * 3, v.z * 4 - v.y * 2) * .07 + n(v.x * 11 + v.y * 7, v.z * 11) * .025; p.setXYZ(i, v.x * k, v.y * k * flat + .25, v.z * k); }
  g.computeVertexNormals(); const N = g.attributes.normal, key = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const k = key(i), a = map.get(k) || map.set(k, [0, 0, 0]).get(k); a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); } const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = map.get(key(i)); v.set(...a).normalize(); nn.set([v.x, v.y, v.z], i * 3); } for (let i = 0; i < p.count; i += 3) { const ax = Math.abs(nn[i * 3]), ay = Math.abs(nn[i * 3 + 1]), az = Math.abs(nn[i * 3 + 2]); for (let k = i; k < i + 3; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); uv.setXY(k, ...(ay > ax && ay > az ? [x * .45, z * .45] : ax > az ? [z * .45, y * .45] : [x * .45, y * .45])); } } g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); return tint(g, '#fff');
}
