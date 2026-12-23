// Signs, paint, labels and other flat artwork, drawn on canvases at load.
import * as THREE from 'three';
import { makeRng, clamp } from './util.js';
import { photo, has } from './assets.js';

const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: w <= 1024 }), w, h); return c; }
function tex(c, srgb = true, rx = 1, ry = 1) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function speckle(g, w, h, amt, rng, scale = 1) {
  const d = g.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const n = (rng() - .5) * amt * scale; a[i] += n; a[i + 1] += n; a[i + 2] += n; }
  g.putImageData(d, 0, 0);
}
// Height canvas → tangent-space normal map.
function normalFrom(c, k = 2) {
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data;
  return canvas(w, h, g => {
    const o = g.createImageData(w, h), H = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (H(x - 1, y) - H(x + 1, y)) * k, dy = (H(x, y - 1) - H(x, y + 1)) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      o.data[i] = (dx * l * .5 + .5) * 255; o.data[i + 1] = (-dy * l * .5 + .5) * 255; o.data[i + 2] = (l * .5 + .5) * 255; o.data[i + 3] = 255;
    }
    g.putImageData(o, 0, 0);
  });
}
// Tiling soft noise.
export const noiseCanvas = memo('noise', () => canvas(256, 256, (g, w) => {
  const rng = makeRng(5); g.fillStyle = '#808080'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 900; i++) { const x = rng() * w, y = rng() * w, r = 4 + rng() * 34, v = rng() > .5 ? 255 : 0; for (const ox of [-w, 0, w]) for (const oy of [-w, 0, w]) { if (x + ox + r < 0 || x + ox - r > w || y + oy + r < 0 || y + oy - r > w) continue; const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); q.addColorStop(0, `rgba(${v},${v},${v},.10)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } }
  speckle(g, w, w, 34, rng);
}));

export const detailTex = () => memo('detail', () => { const c = canvas(256, 256, (g, w) => { g.drawImage(noiseCanvas, 0, 0); const d = g.getImageData(0, 0, w, w); for (let i = 0; i < d.data.length; i += 4) { const v = clamp(200 + (d.data[i] - 128) * .85, 90, 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; } g.putImageData(d, 0, 0); }); return tex(c, false); });
export const groundNormal = () => memo('gn', () => tex(normalFrom(noiseCanvas, 3), false));

// Road paint: u across the carriageway, v along 24 m. Alpha is the paint; the tarmac itself is a photo.
export function roadTextures(lanes, worn = 0, style = 'asphalt') {
  return memo('road' + lanes + style, () => {
    const W = 1024, H = 1024, rng = makeRng(lanes * 7 + 3), color = canvas(W, H, g => {
      const lw = W / lanes; if (style === 'concrete') { g.fillStyle = 'rgba(38,37,35,.8)'; for (let y = 0; y < H; y += 256) g.fillRect(0, y, W, 5); for (let l = 1; l < lanes; l++) if (l !== lanes / 2) g.fillRect(l * lw - 1, 0, 3, H); }
      g.strokeStyle = 'rgba(17,17,19,.8)'; g.lineWidth = 3; g.lineJoin = 'round'; for (let i = 0; i < 2; i++) { let x = rng() * W, y = rng() * H; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { x += (rng() - .5) * 40; y += rng() * 34; g.lineTo(x, y); } g.stroke(); } // tar-sealed cracks
      for (let i = 0; i < 1; i++) { const x = rng() * W * .8, y = rng() * H * .7, w = 90 + rng() * 120, h = 120 + rng() * 160; g.fillStyle = 'rgba(40,40,42,.28)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(18,18,20,.5)'; g.strokeRect(x, y, w, h); }
      const paint = (x, w, y0, y1, c) => { g.clearRect(x - w / 2, y0, w, y1 - y0); g.fillStyle = c; g.fillRect(x - w / 2, y0, w, y1 - y0); };
      const m = W / (lanes === 4 ? 15 : 12), white = 'rgb(226,224,214)', yel = 'rgb(222,160,36)';
      paint(.35 * m, .15 * m, 0, H, white); paint(W - .35 * m, .15 * m, 0, H, white); paint(W / 2 - .15 * m, .12 * m, 0, H, yel); paint(W / 2 + .15 * m, .12 * m, 0, H, yel);
      if (lanes === 4) for (const x of [W * .25, W * .75]) for (const y of [0, H / 2]) paint(x, .13 * m, y + 40, y + 40 + H * .2, white);
    }), rough = canvas(512, 512, g => { g.drawImage(noiseCanvas, 0, 0, 512, 512); const d = g.getImageData(0, 0, 512, 512); for (let i = 0; i < d.data.length; i += 4) { const v = clamp((d.data[i] - 104) * 4.6, 24, 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; } g.putImageData(d, 0, 0); });
    return { map: tex(color), puddle: tex(rough, false) };
  });
}
// Multiplies cast-concrete grain into painted artwork.
const grain = (g, W, H, k = 1) => { if (!has('concrete')) return; g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = .85; for (let i = 0; i < k; i++) g.drawImage(photo('concrete').image, W / k * i, 0, W / k, H); g.restore(); };

export const barrierTex = kind => memo('bar' + kind, () => tex(canvas(512, 128, (g, W, H) => {
  const rng = makeRng(kind);
  if (kind === 'rail') { const q = g.createLinearGradient(0, 0, 0, H); [['#6f757a', 0], ['#c9ced2', .18], ['#7d8388', .36], ['#5c6165', .5], ['#c2c7cb', .68], ['#81878b', .86], ['#60656a', 1]].forEach(([c, s]) => q.addColorStop(s, c)); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(40,40,44,.5)'; g.fillRect(0, 0, 3, H); g.fillRect(256, 0, 3, H); }
  else if (kind === 'wall') { g.fillStyle = '#efe7d6'; g.fillRect(0, 0, W, H); g.fillStyle = '#d7cbb2'; g.fillRect(0, 0, W, 16); g.fillStyle = 'rgba(80,90,90,.18)'; for (let i = 0; i < 26; i++) g.fillRect(rng() * W, 20 + rng() * 40, 3, 40 + rng() * 50); g.fillStyle = '#2b9aa0'; g.fillRect(0, 88, W, 12); }
  else if (kind === 'wood') { g.fillStyle = '#5b4632'; g.fillRect(0, 0, W, H); for (const y of [4, 70]) { g.fillStyle = '#8a6d4c'; g.fillRect(0, y, W, 50); g.fillStyle = 'rgba(50,34,20,.4)'; for (let i = 0; i < 40; i++) g.fillRect(rng() * W, y + rng() * 46, 40 + rng() * 80, 2); } }
  else { g.fillStyle = '#a5a49e'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(40,40,40,.65)'; g.fillRect(0, 0, 5, H); for (let i = 0; i < 34; i++) { const x = rng() * W, h = 30 + rng() * 80, q = g.createLinearGradient(0, 8, 0, 8 + h); q.addColorStop(0, 'rgba(48,44,38,.22)'); q.addColorStop(1, 'rgba(48,44,38,0)'); g.fillStyle = q; g.fillRect(x, 8, 2 + rng() * 9, h); } for (let i = 0; i < 26; i++) { const x = rng() * W, y = 66 + rng() * 40, w = 50 + rng() * 170, q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, 'rgba(20,20,22,0)'); q.addColorStop(.3, `rgba(20,20,22,${.05 + rng() * .16})`); q.addColorStop(1, 'rgba(20,20,22,0)'); g.fillStyle = q; g.fillRect(x, y, w, 1 + rng() * 5); } if (kind === 'jersey') { g.fillStyle = '#d8d6cf'; g.fillRect(0, 0, W, 12); } }
  if (kind !== 'wood' && kind !== 'rail') grain(g, W, H, 2); speckle(g, W, H, 18, rng);
})));
export const kerbTex = () => memo('kerb', () => tex(canvas(256, 32, g => { g.fillStyle = '#c9292f'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#eceae4'; g.fillRect(128, 0, 128, 32); speckle(g, 256, 32, 40, makeRng(2)); })));
export const pavingTex = () => memo('pave', () => tex(canvas(512, 512, (g, W) => { const rng = makeRng(9); g.fillStyle = '#8f8d87'; g.fillRect(0, 0, W, W); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 134 + rng() * 22; g.fillStyle = `rgb(${v},${v - 2},${v - 7})`; g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x * 64 + 1, y * 64 + 1, 62, 2); if (rng() < .08) { g.fillStyle = 'rgba(30,28,26,.35)'; g.beginPath(); g.arc(x * 64 + rng() * 60, y * 64 + rng() * 60, 2 + rng() * 3, 0, 7); g.fill(); } } grain(g, W, W); speckle(g, W, W, 20, rng); })));

const SHOPS = ['NOODLE BAR', 'RECORDS', 'CAFÉ LUNA', 'PAWN', 'HOTEL ORSO', 'BAKERY', 'TATTOO', 'CINEMA', '24H DINER', 'FLORIST', 'BOXING', 'ARCADE', 'SURF SHOP', 'TACOS', 'BAIT & TACKLE', 'GELATO'];
// Atlas of 16 shopfronts, 4 × 4.
export const shopMat = () => memo('shop', () => {
  const pal = ['#d8323a', '#1c7f86', '#e6b422', '#2f4d8a', '#e9e3d4', '#c65a8b', '#3a7d4b', '#e06c2a'], rng = makeRng(77);
  const draw = night => canvas(2048, 1024, g => { SHOPS.forEach((n, i) => {
    const x = (i % 4) * 512, y = Math.floor(i / 4) * 256, c = pal[i % 8]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, 512, 256); g.clip();
    g.fillStyle = night ? '#000' : '#3a3531'; g.fillRect(0, 0, 512, 256); for (let k = 0; k < 3; k++) { const q = g.createLinearGradient(0, 100, 0, 240); q.addColorStop(0, night ? '#ffd9a0' : '#5d6a70'); q.addColorStop(1, night ? '#8a5a28' : '#2a3338'); g.fillStyle = q; if (k !== 1) g.fillRect(14 + k * 166, 96, 150, 136); else g.fillRect(196, 96, 120, 160); }
    for (let k = 0; k < 14; k++) { g.fillStyle = rng.pick(pal); g.globalAlpha = night ? .6 : .8; const px = rng() < .5 ? 20 + rng() * 120 : 352 + rng() * 120; g.fillRect(px, 170 + rng() * 40, 10 + rng() * 22, 16 + rng() * 30); } g.globalAlpha = 1;
    g.fillStyle = night ? '#1a1410' : c; g.fillRect(0, 0, 512, 78); g.fillStyle = night ? c : (c === '#e9e3d4' || c === '#e6b422' ? '#1b1b1d' : '#fff8ea'); g.font = '800 58px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText(n, 256, 60);
    if (!night) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 78, 512, 10); } g.restore();
  }); });
  return new THREE.MeshStandardMaterial({ map: tex(draw(false)), emissiveMap: tex(draw(true)), emissive: 0xffffff, emissiveIntensity: 0, roughness: .6 });
});
// Billboard atlas, 2 × 3, all invented brands.
export const billboardMat = () => memo('bill', () => {
  const ads = [['VOLTA COLA', 'Ice cold. No brakes.', '#d3212c', '#fff'], ['KARST TIRES', 'Hold the road', '#f2c21a', '#141414'], ['CORAL AIR', 'Somewhere better, daily', '#0f8f9a', '#fff'], ['PINK SLIP', 'Put the car up', '#f58ab0', '#1a1214'], ['HALDEN', 'Proto-X. Not for sale.', '#e8e6e0', '#222'], ['RADIO 98.8', 'Loud all night', '#26262b', '#ffb52e']];
  const c = canvas(1024, 1152, g => ads.forEach(([a, b, bg, fg], i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 384; g.fillStyle = bg; g.fillRect(x, y, 512, 384); g.save(); g.beginPath(); g.rect(x, y, 512, 384); g.clip(); g.fillStyle = fg; g.globalAlpha = .12; g.beginPath(); g.arc(x + 430, y + 330, 220, 0, 7); g.fill(); g.globalAlpha = 1; g.font = 'italic 800 104px "Barlow Condensed", Arial Narrow, sans-serif'; g.fillText(a, x + 26, y + 200, 460); g.font = '600 42px "Barlow Condensed", Arial Narrow, sans-serif'; g.fillText(b, x + 28, y + 260, 450); g.restore(); }));
  const t = tex(c); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .1, roughness: .5 });
});
export const chevronTex = () => memo('chev', () => tex(canvas(256, 128, g => { g.fillStyle = '#e9e7e0'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#cf1f28'; for (let i = 0; i < 2; i++) { const x = i * 128 + 14; g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 46, 8); g.lineTo(x + 100, 64); g.lineTo(x + 46, 120); g.lineTo(x, 120); g.lineTo(x + 54, 64); g.fill(); } })));
export const boostTex = () => memo('boost', () => tex(canvas(128, 256, g => { g.clearRect(0, 0, 128, 256); for (let i = 0; i < 3; i++) { const y = i * 85 + 10; g.fillStyle = `rgba(255,255,255,${.55 + i * .2})`; g.beginPath(); g.moveTo(8, y + 60); g.lineTo(64, y); g.lineTo(120, y + 60); g.lineTo(120, y + 78); g.lineTo(64, y + 22); g.lineTo(8, y + 78); g.fill(); } })));
export const poolTex = () => memo('pool', () => tex(canvas(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(.4, 'rgba(255,255,255,.42)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); })));
// Tight bright core with a long faint tail, for lamps and flares.
export const flareTex = () => memo('flare', () => tex(canvas(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [a, o] of [[0, 1], [.08, .62], [.2, .24], [.4, .08], [.7, .02], [1, 0]]) q.addColorStop(a, `rgba(255,255,255,${o})`); g.fillStyle = q; g.fillRect(0, 0, 128, 128); })));
export const puffTex = () => memo('puff', () => tex(canvas(128, 128, g => { const rng = makeRng(8); for (let i = 0; i < 26; i++) { const x = 64 + (rng() - .5) * 60, y = 64 + (rng() - .5) * 60, r = 14 + rng() * 22, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.20)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } })));

