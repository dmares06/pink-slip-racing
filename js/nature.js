// Materials for the outdoors: photographed ground, eight-sided plant sprites, tarmac, and walls with rooms behind the glass.
import * as THREE from 'three';
import { photo } from './assets.js'; import { mirror } from './reflect.js';

export const PLANT = { spruce: [5.388, 13.77], spruce2: [4.395, 8.896], pine: [6.043, 16.712], oak: [9.622, 11.169], maple: [7.336, 11.337], palm: [6.731, 8.698], bush: [2.322, 1.072], sage: [1.708, .821], grass: [1.82, .59] };
const HASH = 'float hsh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\nfloat vns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x), mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x), f.y); }\n';

let quad = null;
export function plantGeo(name) { const [w, h] = PLANT[name], g = (quad ||= new THREE.PlaneGeometry(1, 1).translate(0, .5, 0)).clone(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, 0), Math.hypot(w, h) / 2); g.boundingBox = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -w / 2), new THREE.Vector3(w / 2, h, w / 2)); return g; }
// A quad that turns to the viewer and blends between the two nearest of eight rendered angles.
export function plantMat(name, { time, sun, night = 0, snow = 0, wet = 0, sway = 1, coverage = false }) {
  const [w, h] = PLANT[name], map = photo(name), nm = photo(name + '_n'), U = { uN: { value: nm }, uT: time, uSun: { value: sun.dir }, uSC: { value: sun.color }, uSnow: { value: snow } };
  const vert = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uT; varying vec2 vQ; varying vec3 vR, vD, vI; flat varying vec2 vA; varying float vK;`).replace('#include <begin_vertex>', `vec3 ip = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz, dd = cameraPosition - ip; dd.y = 0.; dd = normalize(dd + vec3(1e-4, 0., 0.)); vec3 rr = vec3(dd.z, 0., -dd.x);
      float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz), yaw = atan(instanceMatrix[2].x, instanceMatrix[2].z), an = mod(-(atan(dd.x, dd.z) - yaw) / 0.78539816 + 16., 8.); vA = vec2(floor(an), mod(floor(an) + 1., 8.)); vK = smoothstep(.3, .7, fract(an)); vQ = uv; vR = rr; vD = dd;
      #ifdef USE_INSTANCING_COLOR
        vI = instanceColor.rgb;
      #else
        vI = vec3(1.);
      #endif
      float sw = (sin(uT * 1.3 + ip.x * .21 + ip.z * .17) + .5 * sin(uT * 2.9 + ip.x)) * position.y * position.y * ${(h * .006 * sway).toFixed(4)};
      vec3 transformed = rr * (position.x * ${w.toFixed(3)} * sx + sw) + vec3(0., position.y * ${h.toFixed(3)} * sy, 0.);`)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(ip + transformed, 1.); gl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\nvec4 worldPosition = vec4(ip + transformed, 1.);\n#endif'); };
  const pick = `vec2 qa = vec2((vA.x + vQ.x) * .125, vQ.y), qb = vec2((vA.y + vQ.x) * .125, vQ.y), gx = dFdx(vQ) * vec2(.125, 1.), gy = dFdy(vQ) * vec2(.125, 1.); vec4 pc = mix(textureGrad(map, qa, gx, gy), textureGrad(map, qb, gx, gy), vK); vec2 tx = vec2(textureSize(map, 0)); float mp = max(0., .5 * log2(max(dot(gx * tx, gx * tx), dot(gy * tx, gy * tx)))); float pa = pc.a * (1. + mp * .30);`;
  const m = new THREE.MeshStandardMaterial({ map, roughness: .86, alphaToCoverage: coverage, envMapIntensity: .75 });
  m.onBeforeCompile = s => { vert(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN; uniform vec3 uSun, uSC; uniform float uSnow; varying vec2 vQ; varying vec3 vR, vD, vI; flat varying vec2 vA; varying float vK;')
    .replace('#include <map_fragment>', `${pick}
      ${coverage ? 'pa = clamp((pa - .42) / max(fwidth(pa), .0001) + .5, 0., 1.); if (pa < .02) discard; diffuseColor.a = pa;' : 'if (pa < .42) discard; diffuseColor.a = 1.;'}
      vec3 pn = mix(textureGrad(uN, qa, gx, gy), textureGrad(uN, qb, gx, gy), vK).xyz * 2. - 1.; vec3 wn = normalize(vR * pn.x + vec3(0., pn.y, 0.) + vD * max(pn.z, .1));
      vec3 lc = pc.rgb * ${name === 'grass' ? '.62' : name === 'palm' ? '1.15' : '1.30'}; float gr = smoothstep(-.02, .06, lc.g - lc.r * 1.02); if (vI.r + vI.g + vI.b < 2.95) lc = mix(lc, dot(lc, vec3(.3,.6,.1)) * vI * 2.9, gr); lc = mix(lc, vec3(.80,.84,.88), uSnow * smoothstep(.12, .62, wn.y) * .85); diffuseColor.rgb = lc${wet ? ' * .72' : ''};`)
    .replace('#include <color_fragment>', '').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); vec3 nonPerturbedNormal = normal;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat bk = pow(max(dot(-vD, uSun), 0.), 1.5); totalEmissiveRadiance += diffuseColor.rgb * uSC * bk * gr * .10;'); };
  m.customProgramCacheKey = () => ['plant', name, coverage, wet > 0, sway].join();
  const d = new THREE.MeshDepthMaterial({ map, side: THREE.DoubleSide }); d.onBeforeCompile = s => { vert(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying vec3 vR, vD, vI; flat varying vec2 vA; varying float vK;').replace('#include <map_fragment>', pick + ' if (pa < .4) discard;'); }; d.customProgramCacheKey = () => 'plantD' + name;
  m.userData.depth = d; return m;
}

const LAYERS = { mountain: ['turf', 'trail', 'duff'], desert: ['sand', 'dirt', 'rocky'], forest: ['leaves', 'duff', 'turf'], beach: ['turf', 'dirt', 'sand'] };
const TINT = { mountain: [[.86, .92, .74], [.95, .95, .95], [.8, .86, .7], [.95, .97, 1.02]], desert: [[1.05, .80, .62], [1.02, .74, .55], [1.12, .80, .60], [1.42, .82, .56]], forest: [[1.02, 1.0, .74], [1, 1, 1], [1.05, 1, .66], [.9, .92, .85]], beach: [[1, 1, .88], [1.05, 1, .9], [1.25, 1.22, 1.15], [1.05, 1, .92]] };
// aW = weights of layers two, three, rock, snow; layer one fills the rest. Vertex colour carries broad tint.
export function groundMat(loc, { wet = 0 }) {
  const L = LAYERS[loc], t = TINT[loc], U = { gA: { value: photo(L[0]) }, gB: { value: photo(L[1]) }, gC: { value: photo(L[2]) }, gR: { value: photo('rock') }, nA: { value: photo(L[0] + '_n') }, nB: { value: photo(L[1] + '_n') }, nC: { value: photo(L[2] + '_n') }, nR: { value: photo('rock_n') } }, v3 = a => `vec3(${a.map(x => x.toFixed(3)).join()})`;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .7 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; varying vec4 vW; varying vec3 vP, vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vP = (modelMatrix * vec4(position, 1.)).xyz; vG = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D gA, gB, gC, gR, nA, nB, nC, nR; varying vec4 vW; varying vec3 vP, vG;\n${HASH}
      vec3 tl(sampler2D t, vec2 p, float f, float r){ vec3 a = texture2D(t, p).rgb, b = texture2D(t, vec2(p.y, -p.x) * .27 + .37).rgb; return mix(a, b, f * .55 + .25 * r); }`)
      .replace('#include <map_fragment>', `vec2 gp = vP.xz / 3.6; float gd = distance(vP, cameraPosition), gf = smoothstep(14., 110., gd), gn = vns(vP.xz * .13), g2 = vns(vP.xz * .021 + 7.);
      vec3 ca = tl(gA, gp, gf, gn) * ${v3(t[0])}, cb = tl(gB, gp * 1.1, gf, gn) * ${v3(t[1])}, cc = tl(gC, gp * .95, gf, gn) * ${v3(t[2])};
      vec3 an = abs(vG); float kx = an.x / (an.x + an.z + 1e-4); kx = smoothstep(.3, .7, kx); vec2 wr2 = vec2(vns(vP.xz * .03 + vP.y * .02), vns(vP.zx * .03 + 9.)) * .9; vec2 ra = vP.zy / 15. + wr2, rb = vP.xy / 15. + wr2; vec3 cr = mix(texture2D(gR, rb).rgb, texture2D(gR, ra).rgb, kx); vec3 cr2 = mix(texture2D(gR, rb * .23 + .2).rgb, texture2D(gR, ra * .23 + .2).rgb, kx); float rm2 = vns(vP.xz * .017 + vP.y * .013 + 3.); cr = mix(cr, cr2 * 1.05, smoothstep(40., 260., gd) * .55 + .15) * (.62 + cr2 * .75) * (.82 + .42 * rm2) * ${v3(t[3])};
      ${loc === 'desert' ? 'float sb = sin(vP.y * .62 + vns(vP.xz * .05) * 3.) * .5 + .5, sc = sin(vP.y * 1.9 + vns(vP.xz * .09) * 4.) * .5 + .5; cr *= mix(vec3(.80,.72,.68), vec3(1.18,1.10,1.0), sb * .7 + sc * .3);' : ''}
      vec4 w = vW + vec4((gn - .5) * .5 * step(.02, vW.x), 0., 0., 0.); float lb = dot(cb, vec3(.33)), lr = dot(cr, vec3(.33));
      float wb = smoothstep(.3, .7, w.x + (lb - .3) * .7), wc = smoothstep(.3, .7, w.y + (gn - .5) * .3), wr = smoothstep(.34, .66, w.z + (lr - .28) * .6 + (gn - .5) * .25), ws = smoothstep(.25, .75, w.w + (gn - .5) * .4);
      vec3 gc = mix(mix(mix(ca, cb, wb), cc, wc), cr, wr); gc *= (.80 + .40 * g2) * vColor.rgb; gc = mix(gc, vec3(.80, .84, .89), ws); diffuseColor.rgb = gc${wet ? ' * .62' : ''};`)
      .replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_maps>', `vec3 na = texture2D(nA, gp).xyz * 2. - 1., nb = texture2D(nB, gp * 1.1).xyz * 2. - 1., nc = texture2D(nC, gp * .95).xyz * 2. - 1., nr = mix(texture2D(nR, rb).xyz, texture2D(nR, ra).xyz, kx) * 2. - 1.; vec3 gq = mix(mix(na, nb, wb), nc, wc); vec3 gw = normalize(vG);
        vec3 dn = vec3(gq.x, 0., gq.y) * (1. - gf * .7) * (1. - ws * .8); vec3 rk = (mix(vec3(1.,0.,0.), vec3(0.,0.,1.), kx) * nr.x + vec3(0.,1.,0.) * nr.y) * 1.25; gw = normalize(gw + mix(dn, rk, wr * (1. - ws * .7))); normal = normalize((viewMatrix * vec4(gw, 0.)).xyz);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(${wet ? '.5' : '.96'}, .62, ws * .6);`); };
  m.customProgramCacheKey = () => 'ground' + loc + wet; return m;
}

// Tarmac: the painted lines come from `paint` (alpha = paint), the surface from the photo.
export function roadMat(paint, { lanes, width, wet, snow, concrete, puddle, tint = [1, 1, 1] }) {
  const n = concrete ? 'concrete' : 'asphalt', S = concrete ? 5 : 4.2, nm = photo(n + '_n').clone(); nm.repeat.set(width / S, 24 / S); nm.needsUpdate = true; const U = { rA: { value: photo(n) }, pud: { value: puddle } };
  const m = new THREE.MeshStandardMaterial({ map: paint, normalMap: nm, normalScale: new THREE.Vector2(.9, .9), roughness: .9, envMapIntensity: wet ? 1.5 : .62 });
  m.onBeforeCompile = s => { if (wet) mirror(s, '.25'); Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D rA, pud;\n${HASH}`)
    .replace('#include <map_fragment>', `vec4 mk = texture2D(map, vMapUv); vec2 au = vNormalMapUv; vec3 a1 = texture2D(rA, au).rgb, a2 = texture2D(rA, vec2(au.y, au.x) * .23 + .4).rgb; float far = smoothstep(10., 70., length(vViewPosition)); vec3 rc = mix(a1, a2, .28 + far * .4) * ${concrete ? '.86' : '.60'}; float rl = dot(rc, vec3(.33));
      float ln = abs(fract(vMapUv.x * ${lanes.toFixed(1)}) - .5), wt = smoothstep(.13, .0, abs(ln - .22)), oil = smoothstep(.10, .0, ln) * smoothstep(.35, .75, vns(vec2(vMapUv.x * 40., vMapUv.y * 3.))); rc *= 1. - wt * .20 - oil * .16; rc *= .74 + .34 * vns(vMapUv * vec2(3., 5.)); rc *= vec3(${tint.map(x => x.toFixed(2)).join()});
      float pt = mk.a * smoothstep(.0, .32, vns(vMapUv * vec2(170., 330.)) * .55 + vns(vMapUv * vec2(26., 40.)) * .6 + .04); diffuseColor.rgb = mix(rc, mk.rgb * (.62 + rl * .9), pt * .92); diffuseColor.a = 1.;
      float pd = 1. - texture2D(pud, vMapUv * vec2(.7, .9)).r; ${wet ? 'diffuseColor.rgb *= .60 - pd * .22;' : ''} ${snow ? 'float tk = smoothstep(.02, .16, abs(ln - .22)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76,.80,.85), clamp(.18 + pd * .5 + tk * .62, 0., .93));' : ''}`)
    .replace('#include <roughnessmap_fragment>', wet ? 'float roughnessFactor = mix(.36, .05, smoothstep(.35, .7, pd));' : `float roughnessFactor = ${snow ? '.8' : 'mix(.98, .80, wt) - pt * .18'};`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, ${wet ? 'smoothstep(.2, .7, pd)' : 'far * .6'}));`); if (wet) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 1. - mix(.55, 1., smoothstep(.3, .7, pd));'); };
  m.customProgramCacheKey = () => ['road', lanes, wet, snow, concrete].join(); return m;
}

const WALL = { glass: [6, 8, 18, 28, .5, .30], office: [6, 8, 21, 28, .42, .34], brick: [5, 6, 17, 20, .45, .42], deco: [5, 8, 16, 27, .42, .36], slate: [7, 9, 22, 30, .4, .30], stucco: [4, 3, 14, 10, .4, .45], shed: [1, 1, 8, 8, 0, 0] }, walls = new Map();
// Façade: photo-style wall maps plus a ray-traced box room behind every pane.
export function wallMat(kind) {
  if (walls.has(kind)) return walls.get(kind); const [C, R, w, h, , lit] = WALL[kind], mk = photo(`f_${kind}_m`), uN = { value: 0 }, glassy = kind !== 'shed';
  const m = new THREE.MeshStandardMaterial({ map: photo('f_' + kind), normalMap: photo(`f_${kind}_n`), normalScale: new THREE.Vector2(1, 1), roughnessMap: mk, aoMap: mk, roughness: 1, metalness: kind === 'shed' ? .25 : 0, vertexColors: true, envMapIntensity: .9 });
  if (glassy) m.onBeforeCompile = s => { s.uniforms.uNight = uN; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP, wN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwP = (modelMatrix * vec4(position, 1.)).xyz; wN = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uNight; varying vec3 wP, wN;\n${HASH}`).replace('#include <color_fragment>', `float gm = texture2D(roughnessMap, vRoughnessMapUv).b; if (gm < .5) diffuseColor.rgb *= vColor.rgb;`)
      .replace('#include <emissivemap_fragment>', `if (gm > .04) { vec2 cu = vMapUv * vec2(${C}., ${R}.), id = floor(cu), f = fract(cu); vec3 Vw = normalize(wP - cameraPosition), N = normalize(wN), T = cross(vec3(0.,1.,0.), N);
        vec3 dd = vec3(dot(Vw, T) * ${(C / w).toFixed(4)}, Vw.y * ${(R / h).toFixed(4)}, max(-dot(Vw, N), .02) * .20); vec2 tt = (step(0., dd.xy) - f) / (dd.xy + sign(dd.xy + 1e-6) * 1e-5); float tz = 1. / dd.z, th = min(min(tt.x, tt.y), tz); vec3 hp = vec3(f, 0.) + dd * th;
        id += floor(N.xz * 7.) * 13.; float r1 = hsh(id + 3.7), r2 = hsh(id * 1.7 + 9.1), r3 = hsh(id.yx + 21.3); vec3 wl = mix(vec3(.62,.56,.48), vec3(.50,.55,.58), r2), rm;
        if (th == tz) { rm = wl * .8; float px = hp.x * 3. + r3 * 3.; if (hp.y < .48 && fract(px) > .25) rm = mix(vec3(.16,.12,.10), vec3(.34,.27,.20), hsh(floor(vec2(px, r1 * 9.)))); else if (hp.y > .55 && hp.y < .8 && abs(fract(px * .5) - .5) < .14) rm = vec3(.30,.22,.24) + .3 * r1; } else if (th == tt.x) rm = wl * .62; else rm = dd.y > 0. ? vec3(.80) + 1.4 * uNight * step(abs(fract(hp.x * 2.) - .5), .12) * step(abs(hp.z - .4), .2) : vec3(.20,.16,.13);
        rm *= 1. - hp.z * .45; float on = step(r1, ${lit.toFixed(2)}); vec3 lamp = mix(vec3(1.,.72,.42), vec3(.82,.92,1.), step(.72, r3)); float dt = 1. - smoothstep(.15, .8, fwidth(cu.x) * 2.);
        rm = mix(wl * .55, rm, dt); vec3 inside = rm * (vec3(.030,.034,.040) * (1. - uNight) * 2.2 + lamp * on * (uNight * (.55 + r2 * .9) + .035)); float bd = r2 > .52 ? (r2 - .5) * 1.7 : 0.; if (f.y > 1. - bd * .8) { vec3 bl = vec3(.62,.59,.52) * (.85 + .15 * step(.5, fract(f.y * 22.) + (1. - dt))); inside = bl * (.13 * (1. - uNight) + lamp * on * uNight * .5); }
        totalEmissiveRadiance += inside * gm; }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif (gm > .3) { material.diffuseColor = vec3(.012); material.specularColor = material.specularColorBlended = vec3(.20,.22,.24); }'); };
  m.customProgramCacheKey = () => 'wall' + kind; m.userData = { tw: w, th: h, cols: C, rows: R, win: glassy, night: uN }; walls.set(kind, m); return m;
}
