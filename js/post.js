// Depth-based finishing: contact shading in creases and under cars, camera motion blur, and mirror reflections on wet tarmac.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', NC = 8;
const COMMON = `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 pInv, proj; uniform vec2 res;
  vec3 vp(vec2 u){ vec4 p = pInv * vec4(vec3(u, texture2D(tDepth, u).r) * 2. - 1., 1.); return p.xyz / p.w; }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;

export class DepthPass extends Pass {
  constructor(taps, reflect) {
    super(); this.half = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.prev = new THREE.Matrix4(); this.fresh = true; this.on = 1;
    const base = () => ({ tDepth: { value: null }, pInv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, res: { value: new THREE.Vector2() } });
    this.cars = Array.from({ length: NC }, () => new THREE.Vector4(0, -9e3, 0, 0)); this.dims = Array.from({ length: NC }, () => new THREE.Vector2(1, 2.3));
    this.ao = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...base(), solid: { value: 0 }, vInv: { value: new THREE.Matrix4() }, cars: { value: this.cars }, dims: { value: this.dims } }, vertexShader: VS, fragmentShader: `${COMMON} uniform mat4 vInv; uniform float solid; uniform vec4 cars[${NC}]; uniform vec2 dims[${NC}];
      void main(){ vec3 p = vp(vUv); float d = -p.z; if (d > 900.) { gl_FragColor = vec4(1., 0., 1., 1.); return; }
        vec2 e = 1. / res; vec3 l = p - vp(vUv - vec2(e.x, 0.)), r = vp(vUv + vec2(e.x, 0.)) - p, b = p - vp(vUv - vec2(0., e.y)), t = vp(vUv + vec2(0., e.y)) - p; vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float R = clamp(d * .07, .55, 3.2), sr = min(R * proj[1][1] * .5 / d, .22), a = ign(gl_FragCoord.xy) * 6.2831853, occ = 0.;
        for (int i = 0; i < ${taps}; i++) { float k = (float(i) + .6) / ${taps}.; a += 2.399963; vec2 u = vUv + vec2(cos(a) * res.y / res.x, sin(a)) * sr * k; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) continue; vec3 v = vp(u) - p; float q = dot(v, v); occ += max(0., dot(v, n) - .012 - d * .0022) / (q + .02) * smoothstep(R * R * 1.4, R * R * .3, q) * (.35 + .65 * k); }
        float ao = clamp(1. - occ * ${(2.1 / taps).toFixed(4)} * mix(.62, 1.4, smoothstep(.5, 3.2, R)), 0., 1.); ao = mix(ao, 1., smoothstep(110., 260., d));
        vec3 w = (vInv * vec4(p, 1.)).xyz; float m = step(d, solid); if (d < 160.) for (int i = 0; i < ${NC}; i++) { vec3 o = w - cars[i].xyz; float s = sin(cars[i].w), c = cos(cars[i].w); vec2 q = abs(vec2(o.x * c - o.z * s, o.x * s + o.z * c)); if (q.x < dims[i].x && q.y < dims[i].y && o.y > .09 && o.y < 1.9) m = 1.; }
        gl_FragColor = vec4(ao, m, log2(1. + d) / 10., 1.); }` });
    this.mix = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, defines: reflect ? { REFLECT: '' } : {}, uniforms: { ...base(), tDiffuse: { value: null }, tHalf: { value: null }, back: { value: new THREE.Matrix4() }, up: { value: new THREE.Vector3() }, blur: { value: 0 }, fog: { value: 0 }, amt: { value: 1 } }, vertexShader: VS, fragmentShader: `${COMMON} uniform sampler2D tDiffuse, tHalf; uniform mat4 back; uniform vec3 up; uniform float blur, fog, amt;
      void main(){ vec4 c0 = texture2D(tDiffuse, vUv), h0 = texture2D(tHalf, vUv); vec3 c = c0.rgb; vec3 p = vp(vUv); float d = -p.z; vec2 e = 2. / res;
        float ao = 0., w = 0.; for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec3 h = texture2D(tHalf, vUv + (vec2(x, y) - .5) * e).rgb; float k = exp(-abs(h.b - h0.b) * 260.) + 1e-4; ao += h.r * k; w += k; } ao /= w;
        #ifdef REFLECT
        float k = 1. - clamp(c0.a, 0., 1.); if (k > .02 && d < 260.) { vec3 V = normalize(p), n = up; float nv = max(dot(-V, n), 0.), F = .05 + .95 * pow(1. - nv, 4.); vec3 R = reflect(V, n); float t = .25, j = ign(gl_FragCoord.xy), pt = 0.; vec2 hit = vec2(-1.); 
          for (int i = 0; i < 26; i++) { float st = (.22 + t * .17); pt = t; t += st * (i == 0 ? .3 + j : 1.); vec3 q = p + R * t; if (q.z > -.1) break; vec4 s = proj * vec4(q, 1.); vec2 u = s.xy / s.w * .5 + .5; if (u.x < 0. || u.x > 1. || u.y > 1. || u.y < 0.) break; float z = vp(u).z; if (z > q.z && z < q.z + .6 + st * 1.6) { float a = pt, b = t; for (int g = 0; g < 5; g++) { float m = (a + b) * .5; vec3 o = p + R * m; vec4 s2 = proj * vec4(o, 1.); vec2 u2 = s2.xy / s2.w * .5 + .5; if (vp(u2).z > o.z) { b = m; u = u2; } else a = m; } hit = u; break; } }
          if (hit.x >= 0.) { float sp = (1.2 - k) * .035 * min(1., t / 14.) + .002; vec3 s = vec3(0.); for (int i = -3; i <= 3; i++) s += min(texture2D(tDiffuse, clamp(hit + vec2((j - .5) * .25, float(i) + j - .5) * sp * .33, 0., 1.)).rgb, vec3(6.)); s /= 7.; vec2 q = smoothstep(vec2(0.), vec2(.10), hit) * smoothstep(vec2(0.), vec2(.10), 1. - hit); c = mix(c, s, clamp(F * k * 1.25, 0., .92) * q.x * q.y); } }
        #endif
        if (blur > 0. && h0.g < .5) { vec4 q = back * vec4(p, 1.); vec2 v = (vUv - (q.xy / q.w * .5 + .5)) * blur; float L = length(v); if (q.w > 0. && L > .0012) { v *= min(1., .026 / L); float j = ign(gl_FragCoord.xy + 7.) - .5, n = 1.; vec3 s = c; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 u = vUv + v * (float(i) + j) / 6.; float m = 1. - step(.5, texture2D(tHalf, u).g); s += texture2D(tDiffuse, u).rgb * m; n += m; } c = s / n; } }
        float lum = dot(c, vec3(.2126, .7152, .0722)), str = amt * (1. - .45 * smoothstep(.5, 1.6, lum)) * exp(-pow(d * fog, 2.) * 2.); c *= mix(vec3(1.), mix(vec3(ao), pow(vec3(ao), vec3(.94, 1., 1.04)), .6), str);
        gl_FragColor = vec4(min(c, vec3(7.)), 1.); }` });
    this.q1 = new FullScreenQuad(this.ao); this.q2 = new FullScreenQuad(this.mix);
  }
  setSize(w, h) { this.half.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.ao.uniforms.res.value.set(w, h); this.mix.uniforms.res.value.set(w, h); }
  // Remembers this frame's camera and works out how far the picture moved since the last one.
  aim(cam, { blur = 0, fog = 0, solid = 0 } = {}) {
    this.ao.uniforms.solid.value = solid;
    for (const m of [this.ao, this.mix]) { m.uniforms.proj.value.copy(cam.projectionMatrix); m.uniforms.pInv.value.copy(cam.projectionMatrixInverse); } this.ao.uniforms.vInv.value.copy(cam.matrixWorld); const U = this.mix.uniforms, now = this._n ||= new THREE.Matrix4(); (this._v ||= new THREE.Matrix4()).copy(cam.matrixWorld).invert(); now.multiplyMatrices(cam.projectionMatrix, this._v); if (this.fresh) { this.prev.copy(now); this.fresh = false; } U.back.value.multiplyMatrices(this.prev, cam.matrixWorld); this.prev.copy(now); U.up.value.set(0, 1, 0).transformDirection(this._v); U.blur.value = blur; U.fog.value = fog;
  }
  render(r, write, read) {
    const ac = r.autoClear; r.autoClear = false; this.ao.uniforms.tDepth.value = this.mix.uniforms.tDepth.value = read.depthTexture; r.setRenderTarget(this.half); this.q1.render(r); this.mix.uniforms.tDiffuse.value = read.texture; this.mix.uniforms.tHalf.value = this.half.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q2.render(r); r.autoClear = ac;
  }
  dispose() { this.half.dispose(); this.ao.dispose(); this.mix.dispose(); this.q1.dispose(); this.q2.dispose(); }
}
