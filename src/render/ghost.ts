import * as THREE from 'three/webgpu';
import type { Pose } from '../game/telemetry.ts';
import type { VehicleParams } from '../physics/vehicle.ts';
import { Bones } from './carmodel.ts';
import { factoryWheels } from './bodykit.ts';
import { FACTORY } from './stock.ts';
import { BONE } from './carparts.ts';
import { CarValues, pale } from './carskin.ts';
import { type CarSet, leave, take } from './carstore.ts';
import { uniform } from './tsl.ts';

/**
 * The best run so far, as a pale car of light. It has no weight and no shadow, one can drive through it, and it makes way where it would
 * block the view. Its holes are punched pixel by pixel and smoothed over time, so that nothing behind it needs sorting.
 */
export class Ghost {
  private wheels?: THREE.Mesh;
  readonly root = new THREE.Group(); private body = new THREE.Group(); private mesh: THREE.Mesh; private values = new CarValues(); private bones = new Bones(this.values); private spin = 0; private set: CarSet | null = null; private p: VehicleParams | null = null; private request = 0; private near = 0; private fresh = true;
  private now = uniform(new THREE.Matrix4()); private prev = uniform(new THREE.Matrix4()); private strength = uniform(0); private glow = uniform(new THREE.Color(0.3, 0.6, 1));
  constructor() { this.root.visible = false; this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), pale(this.values, { glow: this.glow, strength: this.strength, now: this.now, prev: this.prev })); this.mesh.name = 'ghost'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.body.add(this.mesh); this.root.add(this.body); }
  get loaded(): string { return this.set?.id ?? ''; }
  /** `color`: the neon of the car, linear. */
  async load(id: string, p: VehicleParams, color: THREE.Color): Promise<void> {
    const request = ++this.request;
    if (this.loaded === id) return;
    const s = await take(id);
    if (request !== this.request) { leave(id); return; }
    const was = this.set; this.set = s; this.p = p; this.mesh.geometry = s.ghost; this.values.wear(s.pack, s.shape, s.livery); this.glow.value.copy(color); this.fresh = true; if (was) leave(was.id);
    if (this.wheels) { this.body.remove(this.wheels); this.wheels.geometry.dispose(); this.wheels = undefined; }
    if (FACTORY[id]) {
      this.wheels = new THREE.Mesh(factoryWheels(s), this.mesh.material);
      this.wheels.renderOrder = 4;
      this.wheels.frustumCulled = false;
      this.body.add(this.wheels);
    }
    this.body.position.set(0, (p.ride ?? 0) - p.cgHeight, p.wheelbase * (1 - p.frontWeight) - p.wheelbase / 2); this.bones.hide(BONE.body, false); this.bones.hide(BONE.head, false);
  }
  /** `me`: the player's car. `show` false hides it, for instance after its finish. */
  update(q: Pose | null, me: THREE.Vector3, dt: number, show: boolean): void {
    const S = this.set?.shape, p = this.p; if (!q || !S || !p) { this.root.visible = false; this.near = 0; return; } const r = this.root, o = this.body.position, d = Math.hypot(q.x - me.x, q.y - me.y, q.z - me.z); this.near += ((show ? Math.max(0.22, Math.min(1, (d - 1.5) / 6)) : 0) - this.near) * Math.min(1, dt * 5); this.strength.value = this.near; r.visible = this.near > 0.01; if (!r.visible) return;
    this.prev.value.copy(this.body.matrixWorld); this.bones.keep(); r.position.set(q.x, q.y, q.z); r.quaternion.set(q.qx, q.qy, q.qz, q.qw); this.spin = (this.spin + q.kmh / 3.6 / S.tyreRadius * dt) % (Math.PI * 2); const a = p.wheelbase * (1 - p.frontWeight), b = p.wheelbase * p.frontWeight, y = S.tyreRadius - p.cgHeight - 0.015;
    for (let i = 0; i < 4; i++) { const f = i < 2; this.bones.wheel(i, (i % 2 ? -0.5 : 0.5) * (f ? p.trackF : p.trackR), y + q.comp[i] - o.y, (f ? a : -b) - o.z, f ? q.steer : 0, 0, this.spin); } r.updateMatrixWorld(true); this.now.value.copy(this.body.matrixWorld); if (this.fresh) { this.fresh = false; this.bones.keep(); this.prev.value.copy(this.now.value); }
  }
}
