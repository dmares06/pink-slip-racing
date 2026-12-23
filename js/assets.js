// Fetches the car body and photo textures, with progress, and keeps them for the session.
import * as THREE from 'three';

const T = new Map(), GROUND = { city: ['asphalt', 'concrete', 'turf'], harbor: ['concrete', 'asphalt'], mountain: ['turf', 'trail', 'duff', 'rock', 'asphalt', 'concrete'], desert: ['sand', 'dirt', 'rocky', 'rock', 'asphalt', 'concrete'], forest: ['leaves', 'duff', 'turf', 'rock', 'asphalt', 'concrete'], beach: ['turf', 'dirt', 'sand', 'rock', 'asphalt', 'concrete'] };
const PLANTS = { city: ['maple', 'oak', 'bush', 'grass'], harbor: [], mountain: ['spruce', 'spruce2', 'pine', 'bush', 'grass'], desert: ['sage', 'grass', 'bush'], forest: ['oak', 'maple', 'spruce', 'bush', 'grass'], beach: ['palm', 'maple', 'bush', 'grass'] };
const WALLS = { city: ['glass', 'office', 'brick', 'deco', 'slate'], harbor: ['shed', 'office'], beach: ['stucco'] };
let half = false; export const setHalf = v => { half = v; };

async function bytes(url, onBytes) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const total = +r.headers.get('content-length') || 0; if (!r.body || !total) { const b = await r.arrayBuffer(); onBytes(1); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(Math.min(1, n / total)); } const o = new Uint8Array(n); n = 0; for (const p of parts) { o.set(p, n); n += p.length; } onBytes(1); return o.buffer;
}
async function image(blob, w, h) { // Off-thread decode where the browser can, plain <img> where it can't.
  const shrink = half && w >= 1024; try { return [await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(shrink ? { resizeWidth: w >> 1, resizeHeight: h >> 1, resizeQuality: 'medium' } : {}) }), false]; } catch { const i = new Image(); i.src = URL.createObjectURL(blob); await i.decode(); return [i, true]; }
}
const isPlant = n => Object.values(PLANTS).some(l => l.includes(n.replace(/_n$/, '')));
async function one(n, onBytes) {
  if (T.has(n)) return onBytes(1); const b = await bytes(`assets/tex/${n}.webp`, onBytes), blob = new Blob([b], { type: 'image/webp' }), plant = isPlant(n), [im, flip] = await image(blob, plant ? 3000 : 1024, plant ? 640 : 1024).catch(() => { throw new Error(n); });
  const t = new THREE.Texture(im); t.flipY = flip; t.wrapS = t.wrapT = plant ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; if (!/_[nm]$/.test(n)) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = plant ? 2 : 8; t.needsUpdate = true; T.set(n, t);
}
export const photo = n => { const t = T.get(n); if (!t) throw new Error(`texture ${n} not loaded`); return t; };
export const has = n => T.has(n);
// Everything a location needs. Plant sheets are big, so the previous place's are let go first.
export async function loadPlace(loc, onProgress = () => {}) {
  const want = [...GROUND[loc].flatMap(n => [n, n + '_n']), ...PLANTS[loc].flatMap(n => [n, n + '_n']), ...(WALLS[loc] || []).flatMap(n => ['f_' + n, `f_${n}_n`, `f_${n}_m`]), 'water_n'];
  for (const [n, t] of T) if (isPlant(n) && !want.includes(n)) { t.dispose(); t.image?.close?.(); T.delete(n); }
  const p = want.map(() => 0); let q = 0; const work = async () => { while (q < want.length) { const i = q++; await one(want[i], v => { p[i] = v; onProgress(p.reduce((a, b) => a + b, 0) / want.length); }); } }; await Promise.all([work(), work(), work(), work(), work(), work()]);
}
export const loadBin = (url, onProgress) => bytes(url, onProgress);

// The mesh travels as base64 in JSON, which every host serves inline.
export async function loadMesh(url, onProgress) { const s = JSON.parse(new TextDecoder().decode(await loadBin(url, onProgress))), b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; }
