// Live reflections: a small cube of the surroundings that paint, glass and wet tarmac mirror. Also the film response.
import * as THREE from 'three';

const blank = (() => { const f = Array.from({ length: 6 }, () => { const d = new THREE.DataTexture(new Uint8Array([90, 100, 110, 255]), 1, 1); d.needsUpdate = true; return d; }), c = new THREE.CubeTexture(f); c.needsUpdate = true; return c; })();
export const REF = { uRef: { value: blank }, uRefK: { value: 0 } };
const IBL = THREE.ShaderChunk.lights_fragment_maps
  .replace('radiance += iblRadiance;', 'iblRadiance = mix( iblRadiance, refl( geometryViewDir, geometryNormal, material.roughness ), uRefK * REFK ); radiance += iblRadiance;')
  .replace('clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );', 'clearcoatRadiance += mix( getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ), refl( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ), uRefK * REFK );');
export function mirror(s, k = '1.') {
  Object.assign(s.uniforms, REF); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define REFK ${k}\nuniform samplerCube uRef; uniform float uRefK;\nvec3 refl(vec3 v, vec3 n, float r){ vec3 d = reflect(-v, n); d = normalize((vec4(d, 0.) * viewMatrix).xyz); return min(textureLod(uRef, d, sqrt(r) * 6.5 * step(.06, r) + r * 6.).rgb, vec3(9.)); }`).replace('#include <lights_fragment_maps>', IBL);
}

export class Mirror {
  constructor(renderer, size) { this.r = renderer; this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cc = new THREE.CubeCamera(.6, 900, this.rt); this.cc.coordinateSystem = renderer.coordinateSystem; this.cc.updateCoordinateSystem(); this.f = 0; }
  // Draws `n` faces; six complete the cube.
  step(scene, pos, hide, n = 1) {
    const r = this.r, keep = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, tm = r.toneMapping, vis = hide.map(o => o.visible); r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; hide.forEach(o => { o.visible = false; });
    for (let i = 0; i < n; i++) { if (this.f === 0) { this.cc.position.copy(pos); this.cc.position.y += .9; this.cc.updateMatrixWorld(true); } const was = this.rt.texture.generateMipmaps; this.rt.texture.generateMipmaps = this.f === 5; const k = REF.uRefK.value, t = REF.uRef.value; REF.uRefK.value = 0; REF.uRef.value = blank; r.setRenderTarget(this.rt, this.f); r.clear(); r.render(scene, this.cc.children[this.f]); REF.uRefK.value = k; REF.uRef.value = t; this.rt.texture.generateMipmaps = was; this.f = (this.f + 1) % 6; if (this.f === 0) { REF.uRef.value = this.rt.texture; REF.uRefK.value = 1; } }
    r.setRenderTarget(keep); r.shadowMap.autoUpdate = sh; r.toneMapping = tm; hide.forEach((o, i) => { o.visible = vis[i]; });
  }
  dispose() { REF.uRef.value = blank; REF.uRefK.value = 0; this.rt.dispose(); }
}

// AgX with a firmer print: deeper blacks and fuller colour than the neutral curve.
export function filmResponse() {
  const C = THREE.ShaderChunk, src = C.tonemapping_pars_fragment, a = src.indexOf('vec3 AgXToneMapping'), b = src.indexOf('}', a) + 1, body = src.slice(a, b).replace('AgXToneMapping', 'CustomToneMapping').replace('color = agxDefaultContrastApprox( color );', 'color = agxDefaultContrastApprox( color ); color = pow( max( color, 0.0 ), vec3( 1.28 ) ) * 1.04; color = max( mix( vec3( dot( color, vec3( .2126, .7152, .0722 ) ) ), color, 1.34 ), 0.0 );');
  C.tonemapping_pars_fragment = src.replace(/vec3 CustomToneMapping\([^}]*}/, '') + '\n' + body; return THREE.CustomToneMapping;
}
