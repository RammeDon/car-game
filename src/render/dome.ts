import * as THREE from 'three/webgpu';
import type { Land } from './lands.ts';
import { hazeColor, type N, U } from './shared.ts';
import { cameraPosition, equirectUV, float, Fn, If, luminance, mix, normalize, positionWorld, smoothstep, texture, uniform, vec2, vec3, vec4 } from './tsl.ts';

/** Rows of the mountain picture in degrees, as in tools/assets/peaks.py. */
const EL0 = -2.5, EL1 = 11.5;
const blank = (): THREE.Texture => { const t = new THREE.DataTexture(new Uint8Array(4) as never, 1, 1); t.needsUpdate = true; return t; };
/**
 * The sky: a real dome far away instead of a background, so it moves correctly for smoothing and blur. On the winter stages
 * mountains stand all along the horizon, paled by the air.
 */
export class Dome {
  readonly mesh: THREE.Mesh; private photo: N; private range: N; private veil = uniform(0); /** Colour of the mountains against the picture. */ private bright = uniform(1); private tone = uniform(new THREE.Color(1, 1, 1)); private lift = uniform(1);
  constructor(sky: THREE.Texture) {
    const dir = normalize(positionWorld.sub(cameraPosition)).toVar(), m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), look = this.photo = texture(sky, equirectUV(dir)), photo = look.xyz; // thin high cloud: paler and brighter than the photographed blue
    const haze = hazeColor(dir).toVar(), air = mix(mix(photo, vec3(luminance(photo)), this.veil).mul(this.lift), haze, smoothstep(0.16, -0.02, dir.y)).toVar();
    // The mountains: one picture all the way round, see tools/assets/peaks.py. Turned so that its light comes from where the sun of this sky stands
    this.range = texture(blank(), vec2(0)); const peaks = Fn(() => { const out = air.toVar(); If(U.peaks.greaterThan(0).and(dir.y.lessThan(0.22)), () => { const el = dir.y.div(dir.xz.length().max(0.05)).atan().mul(57.2958).toVar(), u = dir.z.atan(dir.x).sub(U.sunDir.z.atan(U.sunDir.x)).div(6.28318).add(0.5), q = this.range.sample(vec2(u, float(EL1).sub(el).div(EL1 - EL0).clamp(0.002, 0.998))).level(0), way = smoothstep(0.30, 1.0, q.z), on = smoothstep(0.25, 0.29, q.z).mul(U.peaks) /* below that it is only what the packing of the picture has smeared upwards */;
    const sunny = q.x.min(this.bright), lit = U.sunColor.mul(sunny.mul(sunny)).mul(0.62).add(U.haze.mul(q.y.mul(q.y)).mul(1.25)).mul(this.tone), deep = smoothstep(EL0 + 2.4, EL0 + 0.15, el), seen = mix(lit, haze, way.mul(0.80).add(deep).min(1)); out.assign(mix(air, seen, on)); }); return out; })();
    m.colorNode = vec4(peaks, 1); this.mesh = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; // last: most of the sky is hidden
  }
  /** The picture of the mountains, needed as soon as a land has peaks. */
  mountains(t: THREE.Texture): void { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; this.range.value = t; }
  show(sky: THREE.Texture, land: Land): void { this.photo.value = sky; this.veil.value = land.veil; this.lift.value = land.lift; U.peaks.value = land.peaks; this.tone.value.setRGB(...(land.range ?? [1, 1, 1])); /* without snow nothing up there is brighter than rock */ this.bright.value = land.range ? 0.55 : 1; }
}
