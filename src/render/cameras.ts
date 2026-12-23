import * as THREE from 'three/webgpu';
import type { Stage } from '../game/stage.ts';
import type { Vehicle } from '../physics/vehicle.ts';

export type CameraMode = 'chase' | 'cockpit' | 'bonnet' | 'trackside';
export const CAMERA_MODES: CameraMode[] = ['chase', 'cockpit', 'bonnet', 'trackside'];

export class Cameras {
  mode: CameraMode = 'chase'; private dir = new THREE.Vector3(0, 0, 1); private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private fov = 58; private head = new THREE.Vector3(); private roll = 0; private init = false; private side = new THREE.Vector3(1e9, 0, 0); private kick = 0; private t = 0;
  constructor(readonly cam: THREE.PerspectiveCamera, private stage: Stage, private clearance: (x: number, z: number) => number) {}
  next(): void { this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length]; this.init = false; }
  set(m: CameraMode): void { this.mode = m; this.init = false; }
  reset(): void { this.init = false; }
  bump(a: number): void { this.kick = Math.min(1, this.kick + a); }

  update(car: Vehicle, p: THREE.Vector3, q: THREE.Quaternion, s: number, dt: number): void {
    const c = this.cam, F = new THREE.Vector3(0, 0, 1).applyQuaternion(q), Up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(car.vx, car.vy, car.vz), sp = v.length(); this.t += dt; this.kick *= Math.exp(-dt * 5); let fov = 58, near = 0.12;
    const zOff = car.p.wheelbase * (1 - car.p.frontWeight) - car.p.wheelbase / 2, local = (x: number, y: number, z: number) => new THREE.Vector3(x, y - car.p.cgHeight, z + zOff).applyQuaternion(q).add(p);
    if (this.mode === 'chase') {
      // Look along the direction of travel, blended with the heading, so slides show the car side-on
      const want = sp > 3 ? v.clone().setY(v.y * 0.6).normalize().multiplyScalar(0.62).addScaledVector(F, 0.38).normalize() : F.clone(); if (!this.init) this.dir.copy(want); this.dir.lerp(want, 1 - Math.exp(-dt * 5.5)).normalize();
      const back = 5.35 + Math.min(0.9, sp * 0.018), tgt = p.clone().addScaledVector(this.dir, -back).addScaledVector(Up, 1.42); const g = this.stage.shape(tgt.x, tgt.z) + 0.55; if (tgt.y < g) tgt.y = g; if (!this.init) this.pos.copy(tgt);
      this.pos.x = tgt.x; this.pos.z = tgt.z; this.pos.y += (tgt.y - this.pos.y) * (1 - Math.exp(-dt * 11)); const sh = Math.min(1, sp / 45) * 0.010 + this.kick * 0.06; c.position.copy(this.pos).add(new THREE.Vector3(Math.sin(this.t * 37) * sh, Math.sin(this.t * 43 + 1) * sh, Math.sin(this.t * 31 + 2) * sh)); this.look.copy(p).addScaledVector(this.dir, 4.5).addScaledVector(Up, 0.62); c.up.set(0, 1, 0); c.lookAt(this.look); fov = 52 + Math.min(14, sp * 0.34);
    } else if (this.mode === 'cockpit' || this.mode === 'bonnet') {
      const cock = this.mode === 'cockpit', acc = new THREE.Vector3(car.accelLat, car.accelVert - 9.81, car.accelLong); if (!this.init) this.head.set(0, 0, 0);
      // The head lags behind the car: leans out in corners, forward under braking, bobs over bumps
      const tx = new THREE.Vector3(-acc.x * 0.0042, -acc.y * 0.0020, -acc.z * 0.0036).clampLength(0, 0.07); this.head.lerp(tx, 1 - Math.exp(-dt * 9)); const e = cock ? local(0.37 + this.head.x, 1.150 + this.head.y, -0.255 + this.head.z) : local(0, 1.06, 1.22); c.position.copy(e);
      const steerLook = THREE.MathUtils.clamp(car.driftAngle * -0.35 + car.steerAngle * 0.25, -0.22, 0.22), yaw = cock ? steerLook : 0, d = new THREE.Vector3(Math.sin(yaw), cock ? -0.085 : -0.06, Math.cos(yaw)).applyQuaternion(q); this.roll += ((cock ? -car.accelLat * 0.0016 : 0) - this.roll) * (1 - Math.exp(-dt * 8)); c.up.copy(new THREE.Vector3(Math.sin(this.roll), Math.cos(this.roll), 0).applyQuaternion(q)); c.lookAt(e.clone().add(d)); fov = cock ? 62 : 64; near = cock ? 0.045 : 0.1;
    } else {
      // A cameraman beside the road ahead, zooming to hold the car in frame
      const d = this.side.distanceTo(p); if (!this.init || d > 78 && this.side.clone().sub(p).dot(v) < 0 || d > 150) { // Pick the clearest of a few spots: far from branches, with a free view up the road
        let best = -1e9; for (let i = 0; i < 14; i++) { const ss = Math.min(this.stage.n - 3, s + 36 + sp * 0.4 + (i >> 1) * 5), sd = i & 1 ? 1 : -1, w = this.stage.at(this.stage.w, ss) / 2, g = this.stage.place(ss, sd * (w + 1.5)), free = this.clearance(g.x, g.z), outer = this.stage.at(this.stage.kv, ss) * sd < 0 ? 1.5 : 0, q = Math.min(6, free) + outer - Math.abs(i - 5) * 0.08; if (q > best) { best = q; this.side.set(g.x, g.y + 1.05 + (Math.floor(s) % 3) * 0.55, g.z); } } }
      c.position.copy(this.side); this.look.copy(p).addScaledVector(Up, 0.15); c.up.set(0, 1, 0); c.lookAt(this.look); c.rotation.z += Math.sin(this.t * 1.3) * 0.003; fov = THREE.MathUtils.clamp(2 * Math.atan(4.6 / Math.max(4, this.side.distanceTo(p))) * 57.3, 9, 58); near = 0.2;
    }
    this.fov += (fov - this.fov) * (this.init ? 1 - Math.exp(-dt * 6) : 1); c.fov = this.fov; c.near = near; c.updateProjectionMatrix(); c.updateMatrixWorld(true); this.init = true;
  }
}
