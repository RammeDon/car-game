import * as THREE from 'three/webgpu';
import { noiseAt } from './ground.ts';
import { heightAt, mapUV, type N, RoughMaterial, skyAt, toView, U, W } from './shared.ts';
import { attribute, float, Fn, fract, mix, normalGeometry, normalize, positionGeometry, smoothstep, step, texture, varying, vec2, vec3, vec4 } from './tsl.ts';

/**
 * Real stones on the loose parts of the road near the camera. Everything about a stone is computed from the ground cell it falls in, so the field
 * follows the camera. The processor only names the cells that are in view: a quarter of those around the camera.
 */
export class Pebbles {
  readonly mesh: THREE.Mesh; private spots: THREE.InstancedBufferAttribute; private geo: THREE.InstancedBufferGeometry;
  /** Is there gravel on this stage, and how far do stones reach, 0-1? */ private gravel = true; private far = 1; set here(on: boolean) { this.gravel = on; this.mesh.visible = on && this.far > 0; } set reach(v: number) { this.far = Math.min(1, v); U.pebbles.value = Math.max(0.01, this.far); this.here = this.gravel; }
  constructor(private side = 72, private cell = 0.36) { [this.mesh, this.geo, this.spots] = field(side, cell); }
  /** Name the cells between the sides of the picture. */
  update(eye: THREE.Vector3, view: THREE.Frustum, ground: number): void {
    if (!this.mesh.visible) return; const { side, cell } = this, h = side / 2, r2 = (side * cell * 0.49 * this.far) ** 2, A = this.spots.array as Float32Array, i0 = Math.floor(eye.x / cell) - h, j0 = Math.floor(eye.z / cell) - h; let n = 0;
    // Left, right, lower and upper side of the picture, at the height of the ground under the camera, with room for slopes
    const P = view.planes, y0 = ground - 5, y1 = ground + 6, a = [0, 1, 2, 3].map(k => { const q = P[k], N = q.normal; return [N.x, N.z, q.constant + Math.max(N.y * y0, N.y * y1) + cell * 2]; });
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { const x = (i0 + i + 0.5) * cell, z = (j0 + j + 0.5) * cell, dx = x - eye.x, dz = z - eye.z; if (dx * dx + dz * dz > r2) continue; let k = 0; while (k < 4 && a[k][0] * x + a[k][1] * z + a[k][2] > 0) k++; if (k < 4) continue; A[n * 2] = i0 + i; A[n * 2 + 1] = j0 + j; n++; }
    this.geo.instanceCount = Math.max(1, n); this.spots.clearUpdateRanges(); this.spots.addUpdateRange(0, Math.max(1, n) * 2); this.spots.needsUpdate = true;
  }
}
function field(side: number, cell: number): [THREE.Mesh, THREE.InstancedBufferGeometry, THREE.InstancedBufferAttribute] {
  const base = new THREE.IcosahedronGeometry(1, 0), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); const spots = new THREE.InstancedBufferAttribute(new Float32Array(side * side * 2), 2); g.setAttribute('spot', spots); g.instanceCount = 1;
  const hash = (p: N, k: number): N => { const q = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.1030, 0.0973)).add(k * 0.137)).toVar(), r = q.add(q.dot(q.yzx.add(33.33))); return fract(r.x.add(r.y).mul(r.z)); };
  const c = attribute('spot', 'vec2'), w = c.add(4096);
  const h1 = hash(w, 1), h2 = hash(w, 2), h3 = hash(w, 3), h4 = hash(w, 4), xz = c.add(vec2(h1, h2)).mul(cell).toVar();
  const place = Fn(() => {
    const s = texture(W.surfTex, mapUV(xz)).level(0).toVar(), edge = smoothstep(0.02, 0.35, s.y).mul(smoothstep(0.98, 0.45, s.y)), loose = s.y.mul(s.x.oneMinus()).mul(0.55), keep = step(h3, edge.mul(0.85).add(loose).mul(mix(s.z.oneMinus(), s.z.mul(0.7).add(1.15), U.parched) /* mud in the forest, broken stone in Greece */)), d = xz.sub(U.eye.xz).length();
    const size = float(0.010).add(h4.pow(3.4).mul(0.050)).mul(U.parched.mul(0.55).add(1)).mul(keep).mul(smoothstep(side * cell * 0.49, side * cell * 0.36, d.div(U.pebbles))), a = h1.mul(6.283), p = positionGeometry.mul(vec3(h2.mul(0.7).add(0.8), h3.mul(0.35).add(0.45), 1)), q = vec3(p.x.mul(a.cos()).add(p.z.mul(a.sin())), p.y, p.z.mul(a.cos()).sub(p.x.mul(a.sin())));
    return vec3(xz.x, heightAt(xz).add(0.010), xz.y).add(q.mul(size)).add(vec3(0, size.mul(0.12), 0));
  });
  const m = new RoughMaterial(); m.shine = 1; m.positionNode = place(); const a = h1.mul(6.283), n = normalGeometry, wn = varying(normalize(vec3(n.x.mul(a.cos()).add(n.z.mul(a.sin())), n.y.mul(1.5), n.z.mul(a.cos()).sub(n.x.mul(a.sin()))))), t = varying(h4), v = varying(h2), p = varying(xz);
  m.colorNode = vec4(mix(vec3(0.085, 0.078, 0.068), vec3(0.235, 0.222, 0.20), v).mul(mix(vec3(1.05, 0.97, 0.86), vec3(0.94, 1.0, 1.05), t)).mul(noiseAt(p.mul(3.1)).x.mul(0.4).add(0.75)).mul(mix(vec3(1), vec3(3.5, 2.8, 1.9), U.parched)), 1); m.normalNode = toView(wn); m.roughnessNode = float(0.9); m.aoNode = wn.y.mul(0.35).add(0.65).mul(skyAt(p));
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; return [mesh, g, spots];
}
