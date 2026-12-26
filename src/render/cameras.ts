import * as THREE from 'three/webgpu';
import { FEEL, rush } from '../game/speedfeel.ts';
import type { Way } from '../game/stage.ts';
import type { Vehicle } from '../physics/vehicle.ts';

export type CameraMode = 'chase' | 'cockpit' | 'bonnet' | 'trackside';
export const CAMERA_MODES: CameraMode[] = ['chase', 'cockpit', 'bonnet', 'trackside'];

export class Cameras {
  /** Another hand on the camera: the shots after the finish. */
  shot: ((p: THREE.Vector3, vx: number, vz: number, dt: number) => { eye: THREE.Vector3; at: THREE.Vector3; fov: number; tilt: number }) | null = null;
  /** The driver's eyes and the place on the bonnet, from the model of the car. */ eye: [number, number, number] = [0.37, 1.150, -0.255]; bonnet: [number, number, number] = [0, 1.06, 1.22];
  /** The camera sits where the driver sits. */
  get cockpit(): boolean { return this.mode === 'cockpit' && !this.shot; }
  /** Strength of the speed effects, 0..1, and how much of it the current speed calls for. */
  level = 1; amount = 0; private surge = 0; private lean = 0; private punch = 0; private buzz = 0;
  /** Degrees added to every lens, but for the cameraman's beside the road. */ wide = 0;
  /** Looking around, radians: to the right and up. */
  lookYaw = 0; lookPitch = 0; private climb = 0;
  mode: CameraMode = 'chase'; private dir = new THREE.Vector3(0, 0, 1); private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private fov = 58; private head = new THREE.Vector3(); private roll = 0; private init = false; private side = new THREE.Vector3(1e9, 0, 0); private kick = 0; private t = 0;
  constructor(readonly cam: THREE.PerspectiveCamera, public stage: Way, private clearance: (x: number, z: number) => number) {}
  next(): void { this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length]; this.init = false; }
  set(m: CameraMode): void { this.mode = m; this.init = false; }
  reset(): void { this.init = false; this.surge = this.lean = this.punch = 0; }
  /** A gear change or a bang from the exhaust, 0..1. */
  knock(a: number): void { this.punch = Math.min(1, this.punch + a); }
  bump(a: number): void { this.kick = Math.min(1, this.kick + a); }

  update(car: Vehicle, p: THREE.Vector3, q: THREE.Quaternion, s: number, dt: number): void {
    if (this.shot) { const f = this.shot(p, car.vx, car.vz, dt), c = this.cam; c.position.copy(f.eye); c.up.set(0, 1, 0); c.lookAt(f.at); c.rotateZ(f.tilt); c.fov = this.fov = f.fov; c.near = 0.08; c.updateProjectionMatrix(); c.updateMatrixWorld(true); this.amount = this.kick = 0; this.init = false; return; }
    const c = this.cam, F = new THREE.Vector3(0, 0, 1).applyQuaternion(q), Up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(car.vx, car.vy, car.vz), sp = v.length(); this.t += dt; this.kick *= Math.exp(-dt * 5); let fov = 58, near = 0.12;
    const k = this.amount = this.mode === 'trackside' ? 0 : rush(sp, this.level), ease = (r: number) => this.init ? 1 - Math.exp(-dt * r) : 1; this.punch *= Math.exp(-dt * 9); this.surge += (THREE.MathUtils.clamp(car.accelLong, -11, 8) * FEEL.spring * Math.min(1, k * 1.6) - this.surge) * ease(4.5); this.lean += (THREE.MathUtils.clamp(car.accelLat, -9, 9) * FEEL.lean * k - this.lean) * ease(4);
    const zOff = car.p.wheelbase * (1 - car.p.frontWeight) - car.p.wheelbase / 2, local = (x: number, y: number, z: number) => new THREE.Vector3(x, y + (car.p.ride ?? 0) - car.p.cgHeight, z + zOff).applyQuaternion(q).add(p);
    if (this.mode === 'chase') {
      // Show slides side-on, but ease back to the heading at low speeds and in
      // reverse. Blending opposite vectors can swing the camera around the car.
      const motion = THREE.MathUtils.smoothstep(sp, 2, 4);
      const forward = THREE.MathUtils.smoothstep(v.dot(F) / Math.max(sp, 0.01), -0.75, 0);
      const want = F.clone().lerp(v.clone().setY(v.y * 0.6).normalize(), 0.62 * motion * forward).normalize();
      if (!this.init) this.dir.copy(want);
      this.dir.lerp(want, 1 - Math.exp(-dt * 5.5)).normalize();
      const back = 5.35 + Math.min(0.9, sp * 0.018) - FEEL.closer * k + this.surge, turned = this.dir.clone().applyAxisAngle(Up, -this.lookYaw), over = -this.lookPitch, tgt = p.clone().addScaledVector(turned, -back * Math.cos(over)).addScaledVector(Up, 1.42 + FEEL.higher * k + back * Math.sin(over)); const g = this.stage.shape(tgt.x, tgt.z) + 0.55; if (tgt.y < g) tgt.y = g; if (!this.init) this.pos.copy(tgt);
      this.pos.x = tgt.x; this.pos.z = tgt.z; this.climb += (v.y - this.climb) * ease(4); this.pos.y += this.climb * dt; /* goes along with the slope, or it would sink towards the road on every climb */ this.pos.y += (tgt.y - this.pos.y) * (1 - Math.exp(-dt * 11)); const sh = Math.min(1, sp / 45) * 0.010 + this.kick * 0.06; c.position.copy(this.pos).add(new THREE.Vector3(Math.sin(this.t * 37) * sh, Math.sin(this.t * 43 + 1) * sh, Math.sin(this.t * 31 + 2) * sh)); this.look.copy(p).addScaledVector(turned, (4.5 + FEEL.ahead * k) * Math.max(0, Math.cos(this.lookYaw)) ** 2 * Math.max(0, 1 - over * 1.2)).addScaledVector(Up, 0.62); c.up.set(0, 1, 0); c.lookAt(this.look); fov = 52 + Math.min(14, sp * 0.34) + FEEL.fov * k;
    } else if (this.mode === 'cockpit' || this.mode === 'bonnet') {
      const cock = this.mode === 'cockpit', acc = new THREE.Vector3(car.accelLat, car.accelVert - 9.81, car.accelLong); if (!this.init) this.head.set(0, 0, 0);
      // The head lags behind the car: leans out in corners, forward under braking, bobs over bumps
      const tx = new THREE.Vector3(-acc.x * 0.0042, -acc.y * 0.0020, -acc.z * 0.0036).clampLength(0, 0.07); this.head.lerp(tx, 1 - Math.exp(-dt * 9)); const e = cock ? local(this.eye[0] + this.head.x, this.eye[1] + this.head.y, this.eye[2] + this.head.z) : local(...this.bonnet); c.position.copy(e);
      const steerLook = THREE.MathUtils.clamp(car.driftAngle * -0.35 + car.steerAngle * 0.25, -0.22, 0.22), yaw = (cock ? steerLook : 0) - this.lookYaw, d = new THREE.Vector3(Math.sin(yaw), (cock ? -0.085 : -0.06) + Math.tan(this.lookPitch), Math.cos(yaw)).applyQuaternion(q); this.roll += ((cock ? -car.accelLat * 0.0016 : 0) - this.roll) * (1 - Math.exp(-dt * 8)); c.up.copy(new THREE.Vector3(Math.sin(this.roll), Math.cos(this.roll), 0).applyQuaternion(q)); c.lookAt(e.clone().add(d)); fov = (cock ? 62 : 64) + FEEL.fov * (cock ? 0.7 : 0.9) * k; near = cock ? 0.045 : 0.1;
    } else {
      // A cameraman beside the road ahead, zooming to hold the car in frame
      const d = this.side.distanceTo(p); if (!this.init || d > 78 && this.side.clone().sub(p).dot(v) < 0 || d > 150) { // Pick the clearest of a few spots: far from branches, with a free view up the road
        let best = -1e9; for (let i = 0; i < 14; i++) { const ss = Math.min(this.stage.n - 3, s + 36 + sp * 0.4 + (i >> 1) * 5), sd = i & 1 ? 1 : -1, w = this.stage.at(this.stage.w, ss) / 2, g = this.stage.place(ss, sd * (w + 1.5)), free = this.clearance(g.x, g.z), outer = this.stage.at(this.stage.kv, ss) * sd < 0 ? 1.5 : 0, q = Math.min(6, free) + outer - Math.abs(i - 5) * 0.08; if (q > best) { best = q; this.side.set(g.x, g.y + 1.05 + (Math.floor(s) % 3) * 0.55, g.z); } } }
      c.position.copy(this.side); this.look.copy(p).addScaledVector(Up, 0.15); c.up.set(0, 1, 0); c.lookAt(this.look); c.rotation.z += Math.sin(this.t * 1.3) * 0.003; fov = THREE.MathUtils.clamp(2 * Math.atan(4.6 / Math.max(4, this.side.distanceTo(p))) * 57.3, 9, 58); near = 0.2;
    }
    if (k > 0) {
      // Fine shake from the gravel, which goes quiet in the air; a slow sway on top; a nod with every gear change
      const w = car.wheels, on = w.filter(q => q.contact).length / 4; this.buzz += (on * (0.45 + Math.min(1, w.reduce((a, q) => a + Math.abs(q.compVel), 0) * 0.30)) - this.buzz) * ease(9); const t = this.t, a = FEEL.shake * k * this.buzz * (this.mode === 'chase' ? 1 : 0.8), b = FEEL.sway * k;
      c.rotateX(a * (Math.sin(t * 41) + 0.7 * Math.sin(t * 67 + 1) + 0.4 * Math.sin(t * 103 + 2)) / 1.4 + b * 0.5 * Math.sin(t * 2.3) + FEEL.nod * k * this.punch); c.rotateY(a * 0.7 * (Math.sin(t * 37 + 3) + 0.7 * Math.sin(t * 59)) / 1.3 + b * Math.sin(t * 1.7 + 1)); c.rotateZ(this.lean + a * 0.6 * Math.sin(t * 47 + 2));
    }
    if (this.mode !== 'trackside') fov += this.wide; this.fov += (fov - this.fov) * (this.init ? 1 - Math.exp(-dt * 6) : 1); c.fov = this.fov; c.near = near; c.updateProjectionMatrix(); c.updateMatrixWorld(true); this.init = true;
  }
}
