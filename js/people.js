// Crowds. One instanced mesh; limbs and walking are animated in the vertex shader.
import * as THREE from 'three';
import { ball, merge, tint, TAU } from './util.js';

// uv.x = limb code (0 body, 1/2 legs, 3/4 arms) + 10 when the part takes the clothing colour; uv.y = joint height.
function part(g, limb, pivot, cloth) { const n = g.attributes.position.count, u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { u[i * 2] = limb + (cloth ? 10 : 0); u[i * 2 + 1] = pivot; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
// Lathe-like tube through [y, half width, half depth, z] rings, closed at both ends.
function tube(rings, color, x = 0, seg = 10) {
  seg = Math.max(6, Math.round(seg * .75)); const n = rings.length, p = [], u = [], idx = []; for (const [y, w, d, z = 0] of rings) for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; p.push(x + Math.sin(a) * w, y, z + Math.cos(a) * d); u.push(0, 0); }
  for (let r = 0; r < n - 1; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal; for (let r = 0; r < n; r++) { const a = r * (seg + 1), b = a + seg, x2 = N.getX(a) + N.getX(b), y2 = N.getY(a) + N.getY(b), z2 = N.getZ(a) + N.getZ(b), l = Math.hypot(x2, y2, z2) || 1; for (const k of [a, b]) N.setXYZ(k, x2 / l, y2 / l, z2 / l); } return tint(g, color);
}
function humanGeo(skin, pants, hair, woman) {
  const w = woman ? .9 : 1, hip = woman ? 1.06 : .96, shoe = '#232326', leg = s => [tube([[.10, .043, .045], [.28, .052, .060, -.012], [.48, .056, .058], [.70, .076, .080], [.90, .086 * hip, .092]], pants, s * .092, 9), 1.5 + s * .5], arm = s => s * (woman ? .185 : .215);
  const parts = [
    part(tube([[.85, .172 * hip, .119], [.93, .170 * hip, .117], [1.03, .148 * w, .100], [1.16, .155 * w, .104, .006], [1.30, .185 * w, .108, .006], [1.40, .175 * w, .090, 0], [1.455, .095, .060, -.004], [1.47, .052, .050, -.004]], '#fff', 0, 14), 0, 0, 1),
    part(tube([[.80, .150 * hip, .098], [.90, .162 * hip, .108], [.96, .152 * hip, .102]], pants, 0, 12), 0, 0, 0), part(tube([[1.43, .056, .056, -.006], [1.54, .048, .052, .002]], skin, 0, 9), 0, 0, 0),
    part(tube([[1.505, .032, .034, .030], [1.525, .054, .060, .022], [1.565, .070, .084, .010], [1.62, .076, .096, 0], [1.68, .073, .092, -.004], [1.725, .050, .064, -.008], [1.745, .012, .016, -.010]], skin, 0, 12), 0, 0, 0), part(ball(.014, skin, 0, 1.607, .098, .8, 1.2, 1, 6), 0, 0, 0),
    part(tube(woman ? [[1.44, .070, .040, -.060], [1.56, .086, .064, -.044], [1.65, .088, .092, -.024], [1.71, .080, .098, -.014], [1.755, .054, .068, -.012], [1.772, .010, .014, -.012]] : [[1.565, .066, .060, -.046], [1.64, .082, .084, -.026], [1.70, .080, .098, -.014], [1.748, .056, .072, -.010], [1.768, .010, .014, -.010]], hair, 0, 12), 0, 0, 0),
  ];
  for (const s of [-1, 1]) { const [g, l] = leg(s), al = s < 0 ? 3 : 4, x = arm(s); parts.push(part(g, l, .86, 0), part(tube([[.015, .046, .125, .045], [.05, .050, .130, .042], [.085, .046, .085, .015], [.13, .040, .045, -.004]], shoe, s * .092, 9), l, .86, 0), part(tube([[1.13, .044, .050], [1.24, .050, .056], [1.36, .055, .062], [1.415, .044, .052], [1.435, .014, .018]], '#fff', x, 8), al, 1.38, 1), part(tube([[.80, .012, .020, .022], [.86, .026, .036, .018], [.92, .024, .026, .010], [1.02, .034, .036, .002], [1.15, .040, .043]], skin, x, 8), al, 1.38, 0)); }
  return merge(parts);
}
const KINDS = [['#e2b48f', '#2b3344', '#3a2a1c'], ['#8d5a3b', '#4c4a44', '#17120f'], ['#f0c9a8', '#6b5a48', '#b98a4a'], ['#5f3b28', '#20242c', '#0f0c0b'], ['#e0ac84', '#31405e', '#5a3420', 1], ['#a06a46', '#23252b', '#14100e', 1], ['#f1cbb0', '#7d776c', '#c49a58', 1]];
const SHIRTS = ['#d8323a', '#f4f1ea', '#2f6db0', '#f0b823', '#3b8f5a', '#e88bab', '#26262b', '#7d5ba6', '#e8743b', '#8fb8c9'];

export class Crowd {
  constructor(rng) { this.rng = rng; this.sets = KINDS.map(() => []); this.time = { value: 0 }; this.player = { value: new THREE.Vector3(0, -99, 0) }; }
  // mode 0 idle, 1 walks `span` metres back and forth, 2 cheers
  add(x, y, z, ry, mode, span = 8) { this.rng.pick(this.sets).push({ x, y, z, ry, mode, span, c: this.rng.pick(SHIRTS), s: this.rng.range(.92, 1.08), p: this.rng() * 50 }); }
  get count() { return this.sets.reduce((a, s) => a + s.length, 0); }
  build(group) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, envMapIntensity: .8 });
    mat.onBeforeCompile = s => {
      s.uniforms.uT = this.time; s.uniforms.uP = this.player;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aM; uniform float uT; uniform vec3 uP;
        mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }`)
        .replace('#include <color_vertex>', 'vColor = vec4(color, 1.0); if (uv.x > 9.0) vColor.rgb *= instanceColor.rgb;')
        .replace('#include <begin_vertex>', `vec3 transformed = position; float limb = mod(uv.x, 10.), ph = uT * 6.2 + aM.x, sw = 0.;
          float near = 1. - smoothstep(9., 26., distance(instanceMatrix[3].xyz, uP));
          float cheer = max(step(1.5, aM.y), near * step(aM.x, 30.));
          if (aM.y > .5 && aM.y < 1.5) { sw = sin(ph) * .55; if (limb == 1. || limb == 4.) sw = -sw; if (limb == 0.) sw = 0.; }
          if (limb > 2.5 && cheer > .3) sw = mix(sw, 2.75 + sin(uT * 9. + aM.x * 3. + limb) * .35, cheer);
          transformed.yz = rot(sw) * (transformed.yz - vec2(uv.y, 0.)) + vec2(uv.y, 0.);
          if (cheer > .3) transformed.y += abs(sin(uT * 7. + aM.x)) * .16 * cheer;
          if (aM.y > .5 && aM.y < 1.5) { float d = mod(uT * 1.35 + aM.x, aM.z * 2.), f = d < aM.z ? 1. : -1.; transformed.xz *= f; transformed.z += (d < aM.z ? d : aM.z * 2. - d) - aM.z * .5; }`);
    };
    this.sets.forEach((list, k) => {
      if (!list.length) return; const m = new THREE.InstancedMesh(humanGeo(...KINDS[k]), mat, list.length), a = new Float32Array(list.length * 4), o = new THREE.Object3D(), c = new THREE.Color();
      list.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.y = p.ry; o.scale.setScalar(p.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(p.c)); a.set([p.p, p.mode, p.span, 0], i * 4); });
      m.geometry.setAttribute('aM', new THREE.InstancedBufferAttribute(a, 4)); m.frustumCulled = false; m.castShadow = false; group.add(m);
    });
  }
}
