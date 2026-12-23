import * as THREE from 'three/webgpu';
import type { Land } from './lands.ts';
import { noiseAt } from './ground.ts';
import { hazeColor, type N, U } from './shared.ts';
import { abs, cameraPosition, equirectUV, float, Fn, luminance, mix, normalize, positionWorld, smoothstep, texture, uniform, vec2, vec3, vec4 } from './tsl.ts';

/**
 * The sky: a real dome far away instead of a background, so it moves correctly for smoothing and blur. On the winter stages three
 * ranges of mountains stand on the horizon, drawn from noise and paled by the air.
 */
export class Dome {
  readonly mesh: THREE.Mesh; private photo: N; private veil = uniform(0.62); private lift = uniform(1.22);
  constructor(sky: THREE.Texture) {
    const dir = normalize(positionWorld.sub(cameraPosition)), m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), look = this.photo = texture(sky, equirectUV(dir)), photo = look.xyz; // thin high cloud: paler and brighter than the photographed blue
    const air = mix(mix(photo, vec3(luminance(photo)), this.veil).mul(this.lift), hazeColor(dir), smoothstep(0.16, -0.02, dir.y));
    const range = Fn(() => {
      const c = air.toVar(), az = dir.z.atan(dir.x).div(6.28318).add(0.5).toVar(), el = dir.y.div(dir.xz.length().max(0.05)).toVar();
      for (const [k, base, high, wide, far] of [[1, 0.052, 0.150, 2, 0.80], [2, 0.022, 0.118, 3, 0.58], [3, -0.004, 0.092, 5, 0.34]] as const) {
        const a = noiseAt(vec2(az.mul(wide), k * 0.217)), b = noiseAt(vec2(az.mul(wide * 4), k * 0.391 + 0.1)), d = noiseAt(vec2(az.mul(wide * 13), k * 0.173 + 0.4)), ridge = (n: N) => abs(n.mul(2).sub(1)).oneMinus(), top = float(base).add(float(high).mul(ridge(a.x).mul(0.62).add(ridge(b.y).mul(0.27)).add(ridge(d.z).mul(0.11)))).toVar();
        // Gullies run down the faces: snow in them, rock on the ribs, and more sun on the side that looks towards it
        const down = top.sub(el).mul(6), rib = noiseAt(vec2(az.mul(wide * 9).add(down.mul(0.11)), down.mul(0.20).add(k * 0.3))), slope = noiseAt(vec2(az.mul(wide * 4).add(0.012), k * 0.391 + 0.1)).y.sub(b.y).mul(5), sunny = slope.mul(U.sunDir.x.mul(az.mul(6.28318).sin()).sub(U.sunDir.z.mul(az.mul(6.28318).cos()))).mul(1.4).add(0.5).clamp(0, 1);
        const snow = smoothstep(0.30, 0.62, rib.x.add(el.sub(base).mul(1.9)).add(rib.y.sub(0.5).mul(0.5))), rock = vec3(0.16, 0.165, 0.18), lit = U.haze.mul(0.75).add(U.sunColor.mul(sunny).mul(0.42)), col = mix(rock, vec3(0.80, 0.85, 0.93), snow).mul(lit), seen = mix(col, hazeColor(dir), mix(float(far), float(0.96), smoothstep(0.05, -0.04, el)));
        c.assign(mix(c, seen, smoothstep(0.0012, -0.0012, el.sub(top)).mul(U.peaks)));
      } return c;
    })();
    m.colorNode = vec4(range, 1); this.mesh = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; // last: most of the sky is hidden
  }
  show(sky: THREE.Texture, land: Land): void { this.photo.value = sky; this.veil.value = land.veil; this.lift.value = land.lift; U.peaks.value = land.peaks; }
}
