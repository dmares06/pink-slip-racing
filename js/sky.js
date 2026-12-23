// Sky dome, sun, fog, image-based light and weather particles.
import * as THREE from 'three';
import { lerp, damp } from './util.js';

const TIMES = {
  dawn: { elev: 11, az: -.9, zen: '#6a92c0', hor: '#f2cdb0', gnd: '#7d7a78', sun: '#ffcf9e', si: 2.7, disc: '#ffdcae', hemi: .55, night: .25, exp: 1.02, cloud: '#ffd9c4', shade: '#8a93ad' },
  day: { elev: 42, az: .75, zen: '#2f6fbe', hor: '#bdd5ea', gnd: '#8b8d8c', sun: '#fff0d6', si: 5.0, disc: '#fff6e0', hemi: .55, night: 0, exp: .98, cloud: '#ffffff', shade: '#c9d5e2' },
  sunset: { elev: 10, az: 1.1, zen: '#6483b0', hor: '#f3c9a4', gnd: '#8d7a72', sun: '#ffb277', si: 3.6, disc: '#ffbf86', hemi: .7, night: .42, exp: 1.12, cloud: '#ffd3b0', shade: '#9a90ac' },
  night: { elev: 38, az: -.6, zen: '#0a1330', hor: '#2c3b61', gnd: '#1a202e', sun: '#9db6e8', si: .6, disc: '#dfe8ff', hemi: .42, night: 1, exp: 1.22, cloud: '#27324e', shade: '#0b1020' },
};
const WX = {
  clear: { cover: .33, grey: 0, sun: 1, fog: .00105 }, cloudy: { cover: .78, grey: .62, sun: .24, fog: .0016 }, fog: { cover: .8, grey: .85, sun: .22, fog: .0085 },
  rain: { cover: 1, grey: .82, sun: .12, fog: .0024, wet: 1 }, storm: { cover: 1, grey: .9, sun: .06, fog: .0034, wet: 1 }, snow: { cover: .95, grey: .78, sun: .22, fog: .0042, snow: 1 },
};
const GREY = { dawn: '#9a9da6', day: '#aab3ba', sunset: '#8e8488', night: '#2a3142' };

// Random bytes for the classic two-slice 3D noise lookup: green is red shifted by one slice.
let noiseTex = null; const slices = () => { if (noiseTex) return noiseTex; const n = 256, r = new Uint8Array(n * n), d = new Uint8Array(n * n * 4); let a = 12345; for (let i = 0; i < r.length; i++) { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; r[i] = a >>> 24; } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = r[y * n + x]; d[i + 1] = r[((y + 239) % n) * n + (x + 219) % n]; d[i + 3] = 255; } const t = noiseTex = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
// Ray-marches a lit cloud layer once into a panorama of the upper sky; the dome then only has to look it up.
function clouds(renderer, { dir, sun, amb, cover, dark, w, h, steps }) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping }), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { nz: { value: slices() }, sd: { value: dir }, sc: { value: sun }, am: { value: amb }, cv: { value: cover }, dk: { value: dark } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 q; uniform sampler2D nz; uniform vec3 sd, sc, am; uniform float cv, dk;
    float n3(vec3 x){ vec3 p = floor(x), f = fract(x); f = f*f*(3.-2.*f); vec2 g = p.xy + vec2(37., 17.) * p.z + f.xy; vec2 r = textureLod(nz, (g + .5) / 256., 0.).rg; return mix(r.y, r.x, f.z); }
    float base(vec3 p){ return n3(p * .55) * .62 + n3(p * 1.27 + 3.1) * .27 + n3(p * 2.7 + 7.7) * .11; }
    const float LO = 1.5, HI = 3.1;
    float dens(vec3 p, float fine){ float k = (p.y - LO) / (HI - LO); if (k < 0. || k > 1.) return 0.; float wx = n3(vec3(p.xz * .11, 4.2)); float c = cv + (wx - .5) * .42; float d = base(vec3(p.x, p.y * 1.25, p.z)) - (1. - c * .72) + .10; d *= smoothstep(0., .14, k) * smoothstep(1., .35 + .4 * wx, k); if (d <= 0.) return 0.; if (fine > 0.) { float e = n3(p * 5.1) * .55; e += .30 * mix(.5, n3(p * 11.7 + 2.), fine); e += .15 * mix(.5, n3(p * 25. + 5.), fine * fine); d -= (1. - smoothstep(0., .25, d)) * e * .17 + e * .02; } return clamp(d, 0., 1.) * 11.; }
    void main(){ float az = (q.x - .5) * 6.2831853, y = max(q.y * q.y, .004), r = sqrt(1. - y * y); vec3 v = vec3(sin(az) * r, y, cos(az) * r); float inv = 1. / (y + .035 * exp(-y * 9.)), a = LO * inv, b = min(HI * inv, a + 30.); float hk = (HI - LO) / (HI * inv - a); float dt = (b - a) / float(${steps}); float jt = .5 + .5 * (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5), fd = 1. - smoothstep(.05, .20, dt);
      float mu = dot(v, sd), g1 = .72, g2 = -.18, ph = mix((1. - g2 * g2) / pow(1. + g2 * g2 - 2. * g2 * mu, 1.5), (1. - g1 * g1) / pow(1. + g1 * g1 - 2. * g1 * mu, 1.5), .42) * .5 + .28; vec3 col = vec3(0.); float T = 1.;
      for (int i = 0; i < ${steps}; i++) { vec3 p = v * (a + (float(i) + jt) * dt); p.y = LO + (float(i) + jt) * dt * hk; vec3 pp = p + vec3(11., 0., 5.); float d = dens(pp, fd); if (d > .001) { float o = 0., st = .13; vec3 l = pp; for (int j = 0; j < 5; j++) { l += sd * st; o += dens(l, j < 2 ? fd : 0.) * st; st *= 1.55; } float k = (p.y - LO) / (HI - LO); vec3 Li = sc * ph * (exp(-o * 1.05) + .32 * exp(-o * .26)) * (1. - .55 * exp(-d * .9)) * 1.35 + am * (.42 + .78 * k); Li *= mix(1., .42 + .58 * k, dk); float tr = exp(-d * dt * 1.25); col += T * (1. - tr) * Li; T *= tr; if (T < .01) break; } }
      float hz = smoothstep(.02, .36, y); gl_FragColor = vec4(col * hz, 1. - (1. - T) * hz); }` }), sc = new THREE.Scene(), ms = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), cam = new THREE.Camera(), tm = renderer.toneMapping; ms.frustumCulled = false; sc.add(ms); renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null); renderer.toneMapping = tm; m.dispose(); ms.geometry.dispose(); return rt;
}

export class Atmosphere {
  constructor(renderer, scene, { time, weather, quality, warmGlow = 0, dust = 0 }) {
    const T = this.T = TIMES[time], W = this.W = WX[weather]; this.scene = scene; this.weather = weather; this.night = Math.max(T.night, W.grey > .8 && time !== 'day' ? .7 : W.grey > .7 ? .3 : 0); this.wet = W.wet || 0; this.snow = W.snow || 0; this.exposure = T.exp;
    const grey = new THREE.Color(GREY[time]), zen = new THREE.Color(T.zen).lerp(grey, W.grey * .92), hor = new THREE.Color(T.hor).lerp(grey, W.grey), gnd = new THREE.Color(T.gnd).lerp(grey, W.grey * .5);
    if (weather === 'storm') { zen.multiplyScalar(.45); hor.multiplyScalar(.6); } if (dust) hor.lerp(new THREE.Color('#c98a55'), dust * (1 - W.grey) * .35); if (warmGlow && T.night === 1) hor.lerp(new THREE.Color('#5a3b3a'), warmGlow);
    const e = (T.elev + (warmGlow > .4 && time === 'day' ? 17 : 0)) * Math.PI / 180; this.sunDir = new THREE.Vector3(Math.sin(T.az) * Math.cos(e), Math.sin(e), Math.cos(T.az) * Math.cos(e));
    this.uni = { zen: { value: zen }, hor: { value: hor }, gnd: { value: gnd }, sd: { value: this.sunDir }, sc: { value: new THREE.Color(T.disc) }, cc: { value: new THREE.Color(T.cloud).lerp(grey, W.grey * .8) }, cs: { value: new THREE.Color(T.shade).lerp(grey.clone().multiplyScalar(weather === 'storm' ? .3 : .6), W.grey) }, cover: { value: W.cover }, stars: { value: T.night === 1 ? 1 - W.grey : 0 }, t: { value: 0 }, flash: { value: 0 }, cld: { value: null }, sunVis: { value: 1 - W.grey }, moon: { value: T.night === 1 ? 1 : 0 } };
    const big = quality.samples > 0, mid = quality.bloom; this.cl = clouds(renderer, { dir: this.sunDir, sun: new THREE.Color(T.sun).lerp(new THREE.Color('#fff'), T.elev < 20 ? .42 : 0).multiplyScalar(T.elev < 20 ? .92 : 1).multiplyScalar(T.night === 1 ? .16 : lerp(1.5, .62, W.grey)), amb: zen.clone().lerp(hor, .55).multiplyScalar(lerp(.72, .95, W.grey)), cover: W.cover, dark: weather === 'storm' ? .9 : W.grey * .45, w: big ? 2048 : mid ? 1536 : 768, h: big ? 640 : mid ? 448 : 224, steps: big ? 44 : mid ? 32 : 20 }); this.uni.cld.value = this.cl.texture;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform sampler2D cld; uniform vec3 zen,hor,gnd,sd,sc,cc,cs; uniform float cover,stars,t,flash,sunVis,moon;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
      void main(){ vec3 v = normalize(d); float y = v.y; vec3 c = mix(hor, zen, 1. - exp(-clamp(y,0.,1.) * 3.4) * (1. - clamp(y,0.,1.) * .5)); if (y < 0.) c = mix(hor, gnd, smoothstep(0., -.12, y));
        float sdv = max(dot(v, sd), 0.); c += sc * (pow(sdv, 5.) * .14 * (1. - y * .6) + pow(sdv, 40.) * .28 + pow(sdv, 400.) * .9) * sunVis * (1. - moon * .8);
        float disc = moon > .5 ? smoothstep(.99965, .99975, dot(v, sd)) * 2.2 : smoothstep(.9993, .9997, dot(v, sd)) * 26.; c += sc * disc * sunVis;
        if (stars > 0. && y > 0.) { vec2 q = v.xz / (y + .35) * 160.; float s = h(floor(q)); vec2 f = fract(q) - .5; c += stars * step(.985, s) * smoothstep(.22, 0., length(f)) * (s - .985) * 90. * smoothstep(.02, .3, y); }
        if (y > .0) { vec2 u = vec2(atan(v.x, v.z) / 6.2831853 + .5 + t * .00012, sqrt(y)), o = .75 / vec2(textureSize(cld, 0)); vec4 k = (textureLod(cld, u + o, 0.) + textureLod(cld, u - o, 0.) + textureLod(cld, u + vec2(o.x, -o.y), 0.) + textureLod(cld, u + vec2(-o.x, o.y), 0.)) * .25; c = c * k.a + k.rgb; }
        c += vec3(.75,.8,1.) * flash * (.35 + .65 * fb(v.xz * 3. + 4.)); gl_FragColor = vec4(c, 1.); }`,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    scene.fog = new THREE.FogExp2(hor.clone().lerp(zen, .12), W.fog);
    // Image-based light from the same sky.
    const es = new THREE.Scene(), ed = new THREE.Mesh(this.dome.geometry, this.dome.material); ed.frustumCulled = false; es.add(ed); const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(es, .01, .1, 10); pm.dispose(); scene.environment = this.env.texture; scene.environmentIntensity = T.night === 1 ? 2.1 : time === 'day' ? 1.0 : .85;
    this.hemi = new THREE.HemisphereLight(zen.clone().lerp(new THREE.Color('#fff'), .35), gnd, T.hemi * (1 + W.grey * .9)); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(T.sun, T.si * W.sun); sun.castShadow = quality.shadow > 0 && T.si * W.sun > .15; if (sun.castShadow) { sun.shadow.mapSize.setScalar(quality.shadow); const s = sun.shadow.camera, r = this.r = 62; s.left = s.bottom = -r; s.right = s.top = r; s.near = 10; s.far = 420; sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; } scene.add(sun, sun.target);
    this.flash = 0; this.nextBolt = 3; this.t = 0; this.onThunder = null;
    if (this.wet || this.snow) this.precip(quality);
    this.f = new THREE.Vector3(); this.baseFog = W.fog;
  }
  precip(quality) {
    const n = Math.round((this.snow ? 5200 : this.weather === 'storm' ? 5200 : 3400) * quality.density), box = this.snow ? 44 : 38, g = new THREE.BufferGeometry(), per = this.snow ? 1 : 2, p = new Float32Array(n * per * 3), e = new Float32Array(n * per);
    for (let i = 0; i < n; i++) { const x = Math.random() * box, y = Math.random() * box, z = Math.random() * box; for (let k = 0; k < per; k++) { p.set([x, y, z], (i * per + k) * 3); e[i * per + k] = k; } }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    this.pu = { t: { value: 0 }, cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, col: { value: new THREE.Color(this.snow ? '#ffffff' : '#c4d2e0').multiplyScalar(lerp(1, .35, this.night)) }, box: { value: box }, vis: { value: 1 }, wind: { value: this.weather === 'storm' ? 9 : 2.4 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.pu, transparent: true, depthWrite: false, fog: false, vertexShader: `attribute float e; uniform float t, box, wind; uniform vec3 cam, vel; varying float a;
      void main(){ vec3 fall = ${this.snow ? 'vec3(wind*.7, -5.5, 1.2)' : 'vec3(wind, -26., wind*.3)'}; vec3 p = position + fall * t; ${this.snow ? 'p += vec3(sin(t*1.3+position.y*3.), 0., cos(t*1.1+position.x*3.))*.6;' : ''}
      p = mod(p - cam, box) - box*.5; a = 1. - smoothstep(box*.28, box*.5, length(p)); ${this.snow ? '' : 'p -= e * (fall - vel) * .024;'} vec4 mv = viewMatrix * vec4(p + cam, 1.); gl_Position = projectionMatrix * mv; ${this.snow ? 'gl_PointSize = clamp(95. / -mv.z, 1., 13.);' : ''} }`,
      fragmentShader: `uniform vec3 col; uniform float vis; varying float a; void main(){ float k = a * vis; ${this.snow ? 'k *= smoothstep(.5, .1, length(gl_PointCoord - .5)) * .9;' : 'k *= .34;'} gl_FragColor = vec4(col, k); }` });
    this.rain = this.snow ? new THREE.Points(g, m) : new THREE.LineSegments(g, m); this.rain.frustumCulled = false; this.rain.renderOrder = 20; this.scene.add(this.rain);
  }
  update(dt, camera, focus, vel, covered) {
    this.t += dt; this.uni.t.value = this.t; this.dome.position.copy(camera.position);
    const s = this.sun; if (s.castShadow) { const step = this.r * 2 / s.shadow.mapSize.x * 4; this.f.set(Math.round(focus.x / step) * step, focus.y, Math.round(focus.z / step) * step); } else this.f.copy(focus); s.target.position.copy(this.f); s.position.copy(this.f).addScaledVector(this.sunDir, 200);
    if (this.rain) { this.pu.t.value = this.t; this.pu.cam.value.copy(camera.position); this.pu.vel.value.copy(vel); this.pu.vis.value = damp(this.pu.vis.value, covered ? 0 : 1, 8, dt); }
    if (this.weather === 'storm') { this.nextBolt -= dt; if (this.nextBolt < 0) { this.flash = 1; this.nextBolt = 4 + Math.random() * 9; this.onThunder?.(.4 + Math.random() * 1.6); } this.flash = this.flash > .02 ? this.flash * Math.exp(-dt * 5) * (Math.random() < .12 ? .4 : 1) : 0; this.uni.flash.value = this.flash; this.hemi.intensity = .5 + this.flash * 3; }
  }
  dispose() { this.env.dispose(); this.cl.dispose(); }
}
