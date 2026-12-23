// Car bodywork. The base mesh is "Car Concept" (see CREDITS.txt), baked to assets/car.json
// at three levels of detail. Each car in the game reshapes it to its own length, wheelbase,
// cabin position, roof, belt line and nose; lamps, intakes, wings and kits are built on top.
import * as THREE from 'three';
import { mirror } from './reflect.js';
import { clamp, lerp, smooth } from './util.js';
import { loadMesh } from './assets.js';

let DATA = null;
const DROP = .0238, A = { zr: -1.94, zf: 2.417, f: 1.485, r: -1.314, R: .36 };
export async function loadBody(buf) {
  const dv = new DataView(buf), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n; DATA = {};
  for (const [k, list] of Object.entries(head.lods)) DATA[k] = list.map(p => {
    const q = new Int16Array(buf, o + p.p, p.n * 3), m = new Int16Array(buf, o + p.nr, p.n * 3), pos = new Float32Array(p.n * 3), nor = new Float32Array(p.n * 3);
    for (let i = 0; i < pos.length; i++) { pos[i] = q[i] / 32767 * 3 - (i % 3 === 1 && (p.tag === 'body' || p.tag === 'int') ? DROP : 0); nor[i] = m[i] / 32767; }
    return { tag: p.tag, slot: p.slot, pos, nor, idx: p.w === 2 ? new Uint16Array(buf, o + p.x, p.i) : new Uint32Array(buf, o + p.x, p.i) };
  });
}
// Detailed cars (see CREDITS.txt): one file with the rival and distance meshes, one with the close-up mesh.
export const REAL = new Set(['vesper', 'kaido', 'brute', 'corsa', 'norden', 'arc', 'strada', 'regent', 'apex', 'wraithe', 'warlord', 't_sedan', 't_hatch', 't_suv']);
const CARSET = new Map(), PENDING = new Map(), SLOT = { P: 0, G: 1, K: 12, J: 12, H: 3, T: 4, L: 13 };
export const carMesh = id => CARSET.get(id);
export const carReady = (id, hi) => !REAL.has(id) || !!CARSET.get(id)?.sets[hi ? 'hi' : 'mid'];
export function loadCar(id, hi = false, onProgress = () => {}) {
  if (carReady(id, hi)) { onProgress(1); return Promise.resolve(); } const k = id + (hi ? '-hi' : ''); if (PENDING.has(k)) return PENDING.get(k);
  const job = loadMesh(`assets/cars/${k}.json`, onProgress).then(buf => {
    const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, C = CARSET.get(id) || { ...H, sets: {} };
    for (const [name, list] of Object.entries(H.sets)) C.sets[name] = list.map(p => {
      const q = new Int16Array(buf, o + p.p, p.n * 3), m = new Int8Array(buf, o + p.q, p.n * 4), pos = new Float32Array(p.n * 3), nor = new Float32Array(p.n * 3); for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = q[i * 3 + k] / 10000; nor[i * 3 + k] = m[i * 4 + k] / 127; }
      return { s: p.s, slot: SLOT[p.s] ?? 12, pos, nor, tint: new Uint8Array(buf, o + p.c, p.n * 4), surf: new Uint8Array(buf, o + p.u, p.n * 2), idx: p.w === 2 ? new Uint16Array(buf, o + p.x, p.i) : new Uint32Array(buf, o + p.x, p.i) };
    });
    CARSET.set(id, C);
  }).finally(() => PENDING.delete(k));
  PENDING.set(k, job); return job;
}
// Per-vertex colour, metalness, roughness and baked ambient occlusion.
export function surface(s, own = false) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tint; attribute vec2 surf; varying vec4 vTint; varying vec2 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint; vSurf = surf;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint; varying vec2 vSurf;').replace('#include <aomap_fragment>', `{ float ao = vTint.a, nv = saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1., ao, .35);
    float so = saturate(pow(nv + ao, exp2(-16. * material.roughness - 1.)) - 1. + ao); reflectedLight.indirectSpecular *= so;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= saturate(ao * 1.5 - .1);
    #endif
  }`);
  if (own) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= pow(vTint.rgb, vec3(2.2));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= pow(vTint.rgb, vec3(2.2)) * 2.4;');
  if (own === 'all') s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.x;');
}
export const surfaced = (m, own, live = true) => { m.onBeforeCompile = s => { if (live) mirror(s); surface(s, own); }; m.customProgramCacheKey = () => 'surf' + own + live; return m; };
export const bodyParts = (lod, tag) => DATA[lod].filter(p => p.tag === tag);

// Monotone cubic through [x, y] points, sampled into a table.
export function curve(pts) {
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  const f = x => { if (x <= pts[0][0]) return pts[0][1] + (x - pts[0][0]) * m[0]; if (x >= pts[n - 1][0]) return pts[n - 1][1] + (x - pts[n - 1][0]) * m[n - 1]; let i = 0; while (x > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
  const a = pts[0][0] - .2, b = pts[n - 1][0] + .2, N = 800, T = new Float32Array(N + 2), s = N / (b - a); for (let i = 0; i <= N + 1; i++) T[i] = f(a + i / s);
  return x => { const u = clamp((x - a) * s, 0, N), i = u | 0; return T[i] + (T[i + 1] - T[i]) * (u - i); };
}

// Where the axles end up: the drawn wheelbase follows the base mesh's proportions, nudged by the car's own.
export function axles(sh) { const s = sh.L / 4.357; return [lerp(sh.wb[0], sh.L / 2 - .932 * s, .55), lerp(sh.wb[1], -sh.L / 2 + .626 * s, .6)]; }
export function warp(sh) {
  const [ax, bx] = axles(sh), k = sh.wr / A.R, zf = sh.L / 2, zr = -zf, a = .46, sx = sh.W / 1.112, belt = Math.max(sh.belt + .02, .75 * k + .09), [c0, r0, r1, c1] = sh.cab;
  const zb = curve([[A.zr, zr], [A.r - a, Math.max(zr + .1, bx - a * k)], [A.r, bx], [A.r + a, bx + a * k], [A.f - a, ax - a * k], [A.f, ax], [A.f + a, ax + a * k], [A.zf, zf]]);
  const zc = curve([[A.zr, zr], [-1.63, lerp(zb(-1.63), c1, .6)], [-.45, lerp(zb(-.45), r1, .8)], [.07, lerp(zb(.07), r0, .8)], [1.72, lerp(zb(1.72), c0 + .25, .7)], [A.zf, zf]]);
  const Y = curve([[0, .0], [.36, .36 * k], [.75, .75 * k], [.88, belt], [1.125, sh.H]]);
  const dn = (sh.nose - .60) * .75, dd = (sh.deck - .95) * .7, bl = sh.blunt ? .2 : 0, hn = (sh.haunch || .035) - .035;
  return (x, y, z, o) => {
    const ux = Math.abs(x), w = smooth(.64, .9, y) * (1 - smooth(.55, .95, ux) * smooth(.5, 1.2, z)); let Z = lerp(zb(z), zc(z), w), H = Y(y);
    H += smooth(.32, .75, y) * dn * smooth(1.35, 2.3, z) + smooth(.42, .9, y) * dd * smooth(-.8, -1.65, z);
    if (bl) Z += bl * smooth(1.5, 2.25, z) * (ux / 1.1) ** 2 * smooth(0, .5, y);
    let X = x * sx; if (hn) X += Math.sign(x) * hn * 1.1 * smooth(.6, 1, ux) * smooth(.1, .5, y) * Math.exp(-(((z - A.r) / .6) ** 2));
    o[0] = X; o[1] = H; o[2] = Z; return o;
  };
}
const a0 = [0, 0, 0], a1 = [0, 0, 0], a2 = [0, 0, 0], a3 = [0, 0, 0];
export function applyWarp(f, src) {
  const n = src.pos.length, P = new Float32Array(n), N = new Float32Array(n), e = .012;
  for (let i = 0; i < n; i += 3) {
    const x = src.pos[i], y = src.pos[i + 1], z = src.pos[i + 2], u = src.nor[i], v = src.nor[i + 1], w = src.nor[i + 2];
    f(x, y, z, a0); f(x + e, y, z, a1); f(x, y + e, z, a2); f(x, y, z + e, a3);
    const ax = a1[0] - a0[0], ay = a1[1] - a0[1], az = a1[2] - a0[2], bx = a2[0] - a0[0], by = a2[1] - a0[1], bz = a2[2] - a0[2], cx = a3[0] - a0[0], cy = a3[1] - a0[1], cz = a3[2] - a0[2];
    const nx = u * (by * cz - bz * cy) + v * (cy * az - cz * ay) + w * (ay * bz - az * by), ny = u * (bz * cx - bx * cz) + v * (cz * ax - cx * az) + w * (az * bx - ax * bz), nz = u * (bx * cy - by * cx) + v * (cx * ay - cy * ax) + w * (ax * by - ay * bx), l = 1 / (Math.hypot(nx, ny, nz) || 1);
    P[i] = a0[0]; P[i + 1] = a0[1]; P[i + 2] = a0[2]; N[i] = nx * l; N[i + 1] = ny * l; N[i + 2] = nz * l;
  }
  return { pos: P, nor: N };
}

// Depth maps of the outside of the body, seen from above, in front, behind and the side,
// so parts can be laid on the surface.
export class Skin {
  constructor(sh) { this.sh = sh; this.maps = {}; const L = sh.L / 2 + .1, W = sh.W + .12, H = sh.H + .1; this.spec = { top: [0, 2, 1, 1, -W, W, -L, L], front: [0, 1, 2, 1, -W, W, 0, H], back: [0, 1, 2, -1, -W, W, 0, H], side: [2, 1, 0, 1, -L, L, 0, H] }; for (const k of Object.keys(this.spec)) { const s = this.spec[k], nu = Math.ceil((s[5] - s[4]) / .02), nv = Math.ceil((s[7] - s[6]) / .02); this.maps[k] = { nu, nv, d: new Float32Array(nu * nv).fill(-9) }; } }
  add(pos, idx) {
    for (const k of Object.keys(this.spec)) {
      const [iu, iv, iw, sg, u0, , v0] = this.spec[k], { nu, nv, d } = this.maps[k], S = 50;
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ax = (pos[a + iu] - u0) * S, ay = (pos[a + iv] - v0) * S, bx = (pos[b + iu] - u0) * S, by = (pos[b + iv] - v0) * S, cx = (pos[c + iu] - u0) * S, cy = (pos[c + iv] - v0) * S, D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(D) < 1e-6) continue;
        const za = pos[a + iw] * sg, zb = pos[b + iw] * sg, zc = pos[c + iw] * sg, x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(nu - 1, Math.floor(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(nv - 1, Math.floor(Math.max(ay, by, cy)));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / D, q = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / D, r = 1 - p - q; if (p < -1e-4 || q < -1e-4 || r < -1e-4) continue; const w = p * za + q * zb + r * zc, i = y * nu + x; if (w > d[i]) d[i] = w; }
      }
    }
  }
  at(k, u, v) { // surface coordinate along the view axis
    const [, , , sg, u0, , v0] = this.spec[k], { nu, nv, d } = this.maps[k], x = clamp((u - u0) * 50, 0, nu - 1.001), y = clamp((v - v0) * 50, 0, nv - 1.001), i = x | 0, j = y | 0, a = x - i, b = y - j, q = j * nu + i; let s = 0, w = 0;
    for (const [o, f] of [[0, (1 - a) * (1 - b)], [1, a * (1 - b)], [nu, (1 - a) * b], [nu + 1, a * b]]) if (d[q + o] > -8) { s += d[q + o] * f; w += f; } return w > .01 ? s / w * sg : null;
  }
  point(k, u, v, off = 0) { const [iu, iv, iw, sg] = this.spec[k], h = .03, c = this.at(k, u, v); if (c === null) return null; const g = (a, b) => { const r = this.at(k, a, b); return r === null ? c : r; }, du = (g(u + h, v) - g(u - h, v)) / (2 * h) * sg, dv = (g(u, v + h) - g(u, v - h)) / (2 * h) * sg, l = 1 / Math.hypot(du, dv, 1), p = [0, 0, 0]; p[iu] = u - du * l * off; p[iv] = v - dv * l * off; p[iw] = c + sg * l * off; return p; }
}

// Paint, with stripes, race numbers and intake openings worked out per pixel in car space.
// flags: x stripes (1 twin, 2 single, 3 offset), y side stripe, z door number
export function bodyShader(mat, U, { flake = 0, panel = false } = {}) {
  if (panel) mat.defines = { ...mat.defines, PANEL_TOP: '' };
  mat.onBeforeCompile = s => {
    mirror(s); surface(s); Object.assign(s.uniforms, U); s.uniforms.uFlake = { value: flake };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO, vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position; vN0 = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vO, vN0; uniform vec3 uFlags, uDecal; uniform vec4 uCutF[3], uCutB[2], uDoor; uniform sampler2D uNum; uniform float uFlake, uDirt, uBurn, uZf, uTopY; uniform vec3 uTop;
      float hb(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float rb(vec2 p, vec4 b){ vec2 q = abs(vec2(abs(p.x) - b.x, p.y - b.y)) - b.zw + min(b.z, b.w) * .55; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - min(b.z, b.w) * .55; }
      float band(float x, float a, float b){ float w = fwidth(x) + 1e-5; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      if (vO.z > uZf * .55 && vN0.z > .05) for (int i = 0; i < 3; i++) if (uCutF[i].z > 0. && rb(vO.xy, uCutF[i]) < 0.) discard;
      if (vO.z < -uZf * .6 && vN0.z < -.05) for (int i = 0; i < 2; i++) if (uCutB[i].z > 0. && rb(vO.xy, uCutB[i]) < 0.) discard;
      #ifdef PANEL_TOP
 if (vO.y > uTopY) diffuseColor.rgb = uTop;
#endif
      float ax = abs(vO.x), st = 0.; if (uFlags.x == 1.) st = band(ax, .085, .285); else if (uFlags.x == 2.) st = band(ax, -1., .15) + band(ax, .19, .215); else if (uFlags.x == 3.) st = band(vO.x, .2, .46) + band(vO.x, .5, .53); st *= step(.36, vO.y);
      if (uFlags.y > 0. && abs(vN0.x) > .35) { float t = vO.y - (uDoor.y - .30) - (vO.z - uDoor.x) * .03; if (vO.z < uZf * .56 && vO.z > -uZf * .62) st = max(st, band(t, 0., .085) + band(t, .11, .13)); }
      diffuseColor.rgb = mix(diffuseColor.rgb, uDecal, clamp(st, 0., 1.));
      if (uFlags.z > 0. && abs(vN0.x) > .4) { vec2 q = vec2((vO.z - uDoor.x) * -sign(vO.x), vO.y - uDoor.y) / uDoor.z; float r = length(q), w = fwidth(r); if (r < 1.1) { vec3 nc = texture2D(uNum, vec2(.25 + q.x * .30, .5 + q.y * .60)).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.02), nc, smoothstep(.95 + w, .95 - w, r)), smoothstep(1. + w, 1. - w, r)); } }
      float low = smoothstep(.55, .08, vO.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .14, .12), low * uDirt * (.35 + .65 * hb(floor(vO * 40.))));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .028, .026), uBurn * smoothstep(.2, .9, hb(floor(vO * 9.)) * .5 + .5 * sin(vO.x * 7. + vO.z * 5.) * sin(vO.y * 11. - vO.z * 4.) + .35));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .85, clamp(low * uDirt + uBurn * .7, 0., 1.));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uFlake > 0.) { vec3 c = floor(vO * 900.); float fk = uFlake * clamp(1. - length(fwidth(vO)) * 420., 0., 1.); normal = normalize(normal + (vec3(hb(c), hb(c + 17.), hb(c + 41.)) - .5) * fk); }`);
  };
  mat.customProgramCacheKey = () => 'body' + panel; return mat;
}
// Glass keeps its reflections at full strength while the tint stays see-through.
export function glassShader(mat) {
  mat.onBeforeCompile = s => { mirror(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifndef OPAQUE\n vec3 sp = reflectedLight.directSpecular + reflectedLight.indirectSpecular; gl_FragColor.a = clamp(opacity + max(sp.r, max(sp.g, sp.b)) * 1.1, 0., 1.);\n#endif'); };
  mat.customProgramCacheKey = () => 'glass'; return mat;
}
