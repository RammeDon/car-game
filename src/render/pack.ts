import * as THREE from 'three/webgpu';
import type { Vehicle } from '../physics/vehicle.ts';
import { CarModel } from './carmodel.ts';
import { ownCar } from './carskin.ts';
import { type CarSet, leave, take } from './carstore.ts';
import type { StreetLook } from './custom.ts';
import { noMotionMRT, type N } from './shared.ts';
import { exp, float, Fn, max, mix, smoothstep, uniform, varying, vec3, vec4, positionGeometry } from './tsl.ts';

/** How a car stood one step of physics ago. */
export interface Was { p: ArrayLike<number>; q: ArrayLike<number>; spin: ArrayLike<number>; comp: ArrayLike<number> }
/** One of the others in the picture. */
export interface Seen { car: Vehicle; was: Was; /** Braking, for those who are not driven by a pedal. */ lamps?: boolean }

/** Shade under a car, the light of its lamps on the road and the red behind it: one sheet that goes along just above the ground. */
function pool(o: { brake: N; lamps: N; half: N; night: N }): THREE.Mesh {
  const g = new THREE.PlaneGeometry(9, 34).rotateX(-Math.PI / 2).translate(0, 0, 10), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -8 }), q = varying(positionGeometry) as N;
  m.colorNode = Fn(() => {
    const d = vec3(q.x.abs().sub(o.half.x), 0, q.z.abs().sub(o.half.y)).max(0).length(), shade = smoothstep(0.85, -0.12, d).mul(0.86), z = q.z.sub(o.half.y), beam = (x: number): N => { const w = q.x.sub(x).div(max(z, 0).mul(0.20).add(0.42)); return exp(w.mul(w).negate()); };
    const front = beam(0.6).add(beam(-0.6)).mul(smoothstep(0.2, 3.5, z)).mul(exp(max(z, 0).mul(-0.13))).mul(smoothstep(24.5, 15, z)).mul(0.20).mul(o.lamps), b = q.z.add(o.half.y).add(0.3), back = exp(q.x.mul(q.x).add(b.mul(b).mul(0.8)).mul(-0.42)).mul(smoothstep(0.5, -0.4, b)).mul(o.brake.mul(0.55).add(0.10)).mul(o.lamps);
    return vec4(vec3(1, 0.94, 0.84).mul(front).add(vec3(1, 0.03, 0.015).mul(back)).mul(o.night), mix(float(0), shade, 1)); })();
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; (m as unknown as { mrtNode: N }).mrtNode = noMotionMRT(); const mesh = new THREE.Mesh(g, m); mesh.name = 'pool'; mesh.renderOrder = 2; mesh.frustumCulled = false; return mesh;
}
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion();
/** One more car on the road, drawn as carefully as the player's: the same skin with numbers of its own. */
class Mate {
  readonly own = ownCar(); readonly model = new CarModel(this.own); readonly group = new THREE.Group(); private sheet: THREE.Mesh; private half = uniform(new THREE.Vector2(0.8, 2)); private set: CarSet | null = null; private request = 0; get id(): string { return this.set?.id ?? ''; }
  constructor(night: N) { this.sheet = pool({ brake: this.own.brake, lamps: this.own.lamps, half: this.half, night }); this.group.add(this.model.root, this.sheet); this.group.visible = false; }
  async load(car: Vehicle, look: Partial<StreetLook> | null): Promise<void> {
    const id = car.spec.id, n = ++this.request; if (this.id !== id) { const s = await take(id); if (n !== this.request) { leave(id); return; } const was = this.set; this.set = s; this.model.put(s, car.p); if (was) leave(was.id); } else this.model.fit(car.p);
    this.model.customize(look); this.half.value.set(this.model.shape.width / 2 - 0.1, this.model.shape.length / 2 - 0.1);
  }
  show(o: Seen, a: number, dt: number, eye: THREE.Vector3, pixels: number, fault: number): void {
    const c = o.car, w = o.was; P.set(w.p[0] + (c.px - w.p[0]) * a, w.p[1] + (c.py - w.p[1]) * a, w.p[2] + (c.pz - w.p[2]) * a); Q.set(w.q[0], w.q[1], w.q[2], w.q[3]).slerp(R.set(c.qx, c.qy, c.qz, c.qw), a); this.own.lamps.value = o.lamps === false ? 0 : 1;
    this.model.update(c, P, Q, c.wheels.map((q, i) => w.comp[i] + (q.comp - w.comp[i]) * a), c.wheels.map((q, i) => w.spin[i] + (q.spin - w.spin[i]) * a), dt); this.model.fault = fault; this.model.detail(eye, pixels); this.group.visible = true;
    const b = this.model.root; this.sheet.position.copy(b.position).add(P.set(0, 0.045 - c.p.cgHeight, 0).applyQuaternion(Q)); this.sheet.quaternion.copy(Q);
  }
  drop(): void { this.request++; const s = this.set; this.set = null; this.group.visible = false; if (s) { leave(s.id); } }
}
/** The others: up to three cars that share the road with the player, in the city as on a circuit. */
export class Pack {
  readonly group = new THREE.Group(); /** 1 where lamps light the road, 0 by day. */ readonly night = uniform(1); private mates: Mate[] = []; private seen: (Seen | null)[] = [];
  /** Brings models for these cars. Whoever is not in the list disappears. */
  async load(list: { car: Vehicle; look?: Partial<StreetLook> | null }[]): Promise<void> { while (this.mates.length < list.length) { const m = new Mate(this.night); this.mates.push(m); this.group.add(m.group); } this.mates.forEach((m, i) => { if (i >= list.length) m.group.visible = false; }); this.seen.length = 0; await Promise.all(list.map((q, i) => this.mates[i].load(q.car, q.look ?? null))); }
  /** Who is on the road now, in the order they were loaded. */ set(list: (Seen | null)[]): void { this.seen = list; if (!list.length) for (const m of this.mates) m.group.visible = false; }
  update(a: number, dt: number, eye: THREE.Vector3, pixels: number, fault: number): void { this.mates.forEach((m, i) => { const s = this.seen[i]; if (s && m.id) m.show(s, a, dt, eye, pixels, fault); else m.group.visible = false; }); }
  /** Gives the models back. */ clear(): void { this.seen = []; for (const m of this.mates) m.drop(); }
}
