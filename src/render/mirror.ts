import * as THREE from 'three/webgpu';
import { type N, U } from './shared.ts';
import { float, mix, smoothstep, step, texture, uniform, vec2, vec3 } from './tsl.ts';

/** Render layer of everything the mirrors can show. */
export const LAYER_MIRROR = 5;
const W = 1024, H = 400, TAN = 1.19, picture = new THREE.RenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: false });
const on = uniform(0);

/**
 * Light coming off the mirror glass. `L` is the point on the glass in car space. Every mirror is taken as correctly set for
 * the driver: its centre shows the road behind, and the view turns across the glass as it does for a real one.
 */
export function mirrorLight(L: N): { light: N; on: N } {
  const left = step(0.55, L.x), right = step(L.x, -0.55), sides = left.add(right), centre = mix(vec2(0, 1.262), vec2(left.sub(right).mul(0.905), 1.010), sides), aim = mix(vec2(0.0, -0.045), vec2(left.sub(right).mul(0.20), -0.075), sides);
  const o = L.xy.sub(centre).mul(mix(float(1.75), float(2.3), sides)), d = aim.add(o), uv = vec2(d.x.div(TAN), d.y.negate().div(TAN * H / W)).mul(0.5).add(0.5);
  const edge = smoothstep(0, 0.02, uv.x).mul(smoothstep(1, 0.98, uv.x)); return { light: texture(picture.texture, uv).xyz.mul(vec3(0.80, 0.83, 0.82)).mul(edge).mul(on), on };
}

/** One small picture of the road behind, shared by the three mirrors. Only drawn while the driver's camera is in use. */
export class Mirror {
  private cam = new THREE.PerspectiveCamera(2 * Math.atan(TAN * H / W) * 180 / Math.PI, W / H, 0.4, 4000); private vp = new THREE.Matrix4(); private frustum = new THREE.Frustum(); private turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
  constructor(private renderer: THREE.WebGPURenderer) { this.cam.layers.set(LAYER_MIRROR); }
  set enabled(v: boolean) { on.value = v ? 1 : 0; }
  static show(...list: THREE.Object3D[]): void { for (const o of list) o.traverse(q => q.layers.enable(LAYER_MIRROR)); }
  /** `prepare` sets up what is visible from the given camera. */
  render(scene: THREE.Scene, p: THREE.Vector3, q: THREE.Quaternion, prepare: (eye: THREE.Vector3, view: THREE.Frustum) => void): void {
    const c = this.cam, R = this.renderer; c.position.set(0, 0.62, -1.3).applyQuaternion(q).add(p); c.quaternion.copy(q).multiply(this.turn); c.updateMatrixWorld(true); this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.vp, R.coordinateSystem);
    const eye = U.eye.value.clone(); U.eye.value.copy(c.position); prepare(c.position, this.frustum); const mrt = R.getMRT(), rt = R.getRenderTarget(); R.setMRT(null); R.setRenderTarget(picture); R.render(scene, c); R.setRenderTarget(rt); R.setMRT(mrt); U.eye.value.copy(eye);
  }
}
