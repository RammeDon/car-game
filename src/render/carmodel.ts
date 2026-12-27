import * as THREE from 'three/webgpu';
import type { Vehicle, VehicleParams } from '../physics/vehicle.ts';
import { BONE } from './carparts.ts';
import type { CarShape } from './carshape.ts';
import { CarSkin, CarValues } from './carskin.ts';
import type { CarSet } from './carstore.ts';
import { U } from './shared.ts';
import { LAYER_CAR } from './sky.ts';

/** How far a surface has moved in the simpler versions, in metres. */
const OFF = [0.0016, 0.007];
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1), V = () => new THREE.Vector3(), M = () => new THREE.Matrix4();

/** What moves on a car, for the player's and for the ghost: one matrix each, in the space of the body. */
export class Bones {
  private a = M(); private b = M(); private e = new THREE.Euler();
  constructor(readonly values: CarValues) {}
  /** Remember where everything was in the last picture. */
  keep(): void { this.values.bones.array.forEach((m: THREE.Matrix4, i: number) => this.values.before.array[i].copy(m)); }
  set(i: number, m: THREE.Matrix4): void { this.values.bones.array[i].copy(m); this.values.turns.array[i].copy(m).setPosition(0, 0, 0).invert().transpose(); }
  /** Both lids travel on the same cross-shaft. The packed pose is fully open.
   * Keep the hinge fixed in the body and ease through the ends of its travel. */
  headlights(unit: NonNullable<CarShape['popups']>, shut: number): void {
    const [x, y, z] = unit.at, angle = unit.close * shut * shut * (3 - 2 * shut);
    const m = this.a.makeRotationX(angle).setPosition(x, y, z).multiply(this.b.makeTranslation(-x, -y, -z));
    this.set(BONE.popups, m);
  }
  /** A wheel: hub place in the body, steer and tilt; the turning part goes round by `spin`. */
  wheel(i: number, x: number, y: number, z: number, steer: number, camber: number, spin: number): void {
    const side = i % 2 === 0 ? 1 : -1, hub = this.a.makeRotationFromEuler(this.e.set(0, steer, 0)).multiply(this.b.makeRotationZ(-camber * side)).setPosition(x, y, z), { b } = this; const turn = M().copy(hub).multiply(b.makeRotationX(spin)); if (side < 0) turn.multiply(b.makeRotationY(Math.PI)); this.set(BONE.spin + i, turn); if (side < 0) hub.multiply(b.makeScale(-1, 1, 1)); this.set(BONE.hub + i, hub);
  }
  place(i: number, at: THREE.Vector3, q: THREE.Quaternion, scale = ONE): void { this.set(i, this.a.compose(at, q, scale)); }
  hide(i: number, hidden: boolean): void { this.set(i, hidden ? this.a.makeScale(1e-6, 1e-6, 1e-6).setPosition(0, 0.9, 0) : this.a.identity()); }
}

/** The player's car. There is one for the whole game; another model only brings other points, paint and numbers. */
export class CarModel {
  readonly root = new THREE.Group(); readonly body = new THREE.Group(); private values = new CarValues(); private skin = new CarSkin(this.values); private bones = new Bones(this.values); private meshes: Record<'front' | 'both' | 'glass' | 'shadow', THREE.Mesh>;
  private set: CarSet | null = null; private gauge = this.values.canvas.getContext('2d')!; private gaugeClock = 0; /** What the displays say. */ private shown = ''; private steerShown = 0; private inside = false; private fresh = true; private none = new THREE.BufferGeometry(); private spare: THREE.Mesh;
  constructor() {
    const mesh = (m: THREE.Material, name: string): THREE.Mesh => { const o = new THREE.Mesh(new THREE.BufferGeometry(), m); o.name = name; o.frustumCulled = false; o.receiveShadow = true; this.body.add(o); return o; }; this.root.add(this.body);
    this.meshes = { front: mesh(this.skin.front, 'car'), both: mesh(this.skin.both, 'car, both sides'), glass: mesh(this.skin.glass, 'glass'), shadow: mesh(this.skin.shadow, 'car shadow') }; this.spare = mesh(this.skin.front, 'next car'); this.spare.visible = false; this.meshes.glass.renderOrder = 5; this.meshes.front.renderOrder = this.meshes.both.renderOrder = -1; /* nearest to the camera, so it hides road and trees before they are shaded */ const s = this.meshes.shadow; s.castShadow = true; s.receiveShadow = false; s.layers.set(LAYER_CAR); this.root.visible = false;
  }
  get shape(): CarShape { return this.set!.shape; } get id(): string { return this.set?.id ?? ''; }
  /** Centres of the rear lamps, in the space of `body`. */ get tailLamps(): THREE.Vector3[] { return this.set!.pack.lamps.map(l => new THREE.Vector3(...l)); }
  /** Brings the points of the next car onto the graphics card, one part per picture, while the present one is still shown. */
  async ready(s: CarSet, next: () => Promise<void>): Promise<void> { const o = this.spare; for (const g of [s.glass, s.both, s.front, s.shadow, ...s.levels.slice(1).flat()]) { /* the smallest list first: with it come the points, which all of them share */ g.setDrawRange(0, 0); o.geometry = g; o.visible = true; await next(); await next(); g.setDrawRange(0, Infinity); } o.visible = false; o.geometry = this.none; }
  /** Another model from now on. The one before goes back to the store by its owner. */
  put(s: CarSet, p: VehicleParams): void {
    this.set = s; for (const k of ['front', 'both', 'glass', 'shadow'] as const) this.meshes[k].geometry = s[k]; this.level = 0; this.values.wear(s.pack, s.shape, s.livery); this.fresh = true; this.root.visible = true; this.fit(p); this.bones.hide(BONE.body, false); this.bones.hide(BONE.head, this.inside);
  }
  /** Car origin: on the ground, midway between the axles. The physics origin is the centre of gravity. A setup may lift or lower the body. */
  fit(p: VehicleParams): void {
    // Only rally tyres need the shader to flatten their blocks and draw sidewall bands.
    this.values.shod.value.x = p.street && !this.shape.streetTread ? 1 : 0;
    this.body.position.set(0, (p.ride ?? 0) - p.cgHeight, p.wheelbase * (1 - p.frontWeight) - p.wheelbase / 2);
  }
  /** Which of the three versions is shown: 0 all of it. */ level = 0; /** How many pixels a surface may be off before a finer version is shown, and whether the cabin is shown in full from inside. */ fault = 0.6; cabin = true;
  /** The simplest version that cannot be told from the full one: what tools/car/lod.ts moved must stay below 0.6 of a pixel. `pixels`: how many a metre has at one metre from the lens. */
  detail(eye: THREE.Vector3, pixels: number): void {
    const p = this.s.copy(eye).applyMatrix4(U.carInv.value), S = this.shape, d = Math.hypot(Math.max(0, Math.abs(p.x) - S.width / 2), Math.max(0, p.y - S.height, -p.y), Math.max(0, Math.abs(p.z) - S.length / 2)), off = (l: number) => OFF[l] * pixels / Math.max(0.05, d) * (this.level > l ? 0.9 : 1); /* a little slower back than forth, so that it does not flutter */
    this.use(this.inside ? this.cabin ? 0 : 1 : off(1) < this.fault ? 2 : off(0) < this.fault ? 1 : 0);
  }
  use(level: number): void { if (level === this.level || !this.set) return; this.level = level; [this.meshes.front.geometry, this.meshes.both.geometry] = this.set.levels[level]; }
  setView(inside: boolean): void { if (inside !== this.inside) { this.inside = inside; this.bones.hide(BONE.head, inside); this.gaugeClock = 0; } }
  /** How brightly the four discs and the tailpipe glow, 0-1. */
  setHeat(disc: number[], pipe: number): void { const h = this.values.heat.array as number[]; for (let i = 0; i < 4; i++) h[i] = disc[i]; h[4] = pipe; }

  private shut = 0;
  /** A closed door masks the road beam until the reflector clears the bonnet. */
  get headlights(): number {
    if (!this.shape.popups) return U.lamps.value;
    const t = Math.max(0, 1 - this.shut / 0.32);
    return U.lamps.value * t * t * (3 - 2 * t);
  }
  /** pose: interpolated physics state. */
  update(car: Vehicle, pos: THREE.Vector3, quat: THREE.Quaternion, comp: number[], spin: number[], dt: number, info: { distance: number; time: number }): void {
    const inv = U.carInv.value, B = this.bones, o = this.body.position; if (!this.set) return; U.carPrev.value.copy(this.body.matrixWorld); U.carPrevInv.value.copy(inv); B.keep(); this.root.position.copy(pos); this.root.quaternion.copy(quat);
    const unit = this.shape.popups;
    if (unit) {
      const target = U.lamps.value ? 0 : 1, step = dt / 0.38;
      this.shut = this.fresh ? target : this.shut + Math.max(-step, Math.min(step, target - this.shut));
      B.headlights(unit, this.shut);
    }
    // Engine shake at low revs, transverse because the crank lies along the car
    const rpm = car.engine.rpm, shake = Math.max(0, 1 - (rpm - 900) / 2600) * 0.0009; this.body.rotation.z = Math.sin(performance.now() * 0.001 * rpm / 60 * 6.283) * shake;
    for (let i = 0; i < 4; i++) { const c = car.corners[i], w = car.wheels[i]; B.wheel(i, c.x - o.x, c.y + comp[i] - o.y, c.z - o.z, w.steer, w.camber, spin[i]); }
    this.steerShown += (car.steerAngle * 6.4 - this.steerShown) * Math.min(1, dt * 30); this.steer(); this.root.updateMatrixWorld(true); U.carNow.value.copy(this.body.matrixWorld); inv.copy(this.body.matrixWorld).invert(); if (this.fresh) { this.fresh = false; B.keep(); }
    U.brake.value = car.input.brake > 0.05 ? 1 : 0; this.gaugeClock -= dt; if (this.gaugeClock <= 0) { this.gaugeClock = this.inside ? 0.06 : 2.5; /* from outside the displays are a few pixels behind glass */ this.drawGauges(car, info); }
  }

  private v = Array.from({ length: 6 }, V); private hub = V(); private qa = new THREE.Quaternion(); private qb = new THREE.Quaternion(); private m = M(); private s = V();
  /** The steering wheel, and two-bone arms: shoulder fixed, hand on the rim, re-gripping past a quarter turn. */
  private steer(): void {
    const [S, H, E, D, P, F] = this.v, Q = this.shape, B = this.bones; this.hub.set(...Q.steering.at); const a = this.steerShown; B.place(BONE.steer, this.hub, this.qa.setFromAxisAngle(X, Q.steering.tilt).multiply(this.qb.setFromAxisAngle(Z, -a)));
    for (const side of [1, -1]) {
      const at = BONE.arms + (side > 0 ? 0 : 3), base = side > 0 ? 1.35 : -1.35, lim = 1.75, ang = Math.abs(a) > lim ? Math.sign(a) * (lim - 0.35 * Math.sin((Math.abs(a) - lim) * 1.6) ** 2) : a, th = base + ang;
      H.set(Math.sin(th) * 0.168, Math.cos(th) * 0.168, -0.012).applyAxisAngle(X, Q.steering.tilt).add(this.hub); S.set(Q.steering.at[0] + side * Q.shoulder[0], Q.shoulder[1], Q.shoulder[2]); D.subVectors(H, S); const len = D.length(), u = 0.30, f = 0.285, m = Math.min(len, u + f - 0.004), k = (u * u - f * f + m * m) / (2 * m), hh = Math.sqrt(Math.max(0, u * u - k * k)); D.normalize(); P.set(side * 0.55, -1, -0.1); P.addScaledVector(D, -P.dot(D)).normalize(); E.copy(S).addScaledVector(D, k).addScaledVector(P, hh);
      this.aim(at, S, E); this.aim(at + 1, E, D.subVectors(H, E).setLength(Math.max(0.05, D.length() - 0.118)).add(E));
      // Knuckles in line with the rim, thumb towards the top, back of the hand outwards. The left hand is the right one mirrored
      F.subVectors(H, E).normalize(); P.set(-side * Math.cos(th), side * Math.sin(th), 0).applyAxisAngle(X, Q.steering.tilt); P.addScaledVector(F, -P.dot(F)).normalize(); if (side > 0) P.negate(); this.qa.setFromRotationMatrix(this.m.makeBasis(P, D.crossVectors(F, P), F)); B.place(at + 2, H, this.qa, this.s.set(side > 0 ? -1 : 1, 1, 1));
    }
  }
  private aim(i: number, a: THREE.Vector3, b: THREE.Vector3): void { const d = this.s.subVectors(b, a), l = d.length(); this.qa.setFromUnitVectors(Z, d.divideScalar(l)); this.bones.place(i, a, this.qa, d.set(1, 1, l * 1.03)); }

  /** Both displays on one picture: the main one above, the trip meter in the corner below. */
  private drawGauges(car: Vehicle, info: { distance: number; time: number }): void {
    const g = this.gauge, r = car.engine.rpm, lim = car.engine.limiter, W = 512, H = 256, now = `${Math.round(r / (lim + 400) * 38)} ${r > lim - 400} ${car.gear} ${Math.round(Math.abs(car.speedForward) * 3.6)} ${Math.max(0, car.engine.boost).toFixed(1)} ${(info.distance / 1000).toFixed(2)} ${info.time.toFixed(1)}`; if (now === this.shown) return; this.shown = now; g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 38; i++) { const v = i / 38 * (lim + 400), on = v < r; g.fillStyle = on ? (v > lim - 500 ? '#ff2a18' : v > lim - 1200 ? '#ffb31a' : '#e8f2ff') : '#1a222c'; g.fillRect(14 + i * 12.8, 14, 9.6, 34 + i * 0.7); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = r > lim - 400 ? '#ff5038' : '#ffffff'; g.font = '700 150px sans-serif'; g.fillText(car.gear > 0 ? String(car.gear) : car.gear < 0 ? 'R' : 'N', W / 2, 166);
    g.font = '600 64px sans-serif'; g.fillStyle = '#d6e2ee'; g.fillText(String(Math.round(Math.abs(car.speedForward) * 3.6)), 96, 150); g.font = '500 24px sans-serif'; g.fillStyle = '#7e90a2'; g.fillText('km/h', 96, 200); g.font = '600 48px sans-serif'; g.fillStyle = '#d6e2ee'; g.fillText(Math.max(0, car.engine.boost).toFixed(1), 416, 146); g.font = '500 24px sans-serif'; g.fillStyle = '#7e90a2'; g.fillText('bar', 416, 200);
    g.fillStyle = '#04140c'; g.fillRect(0, H, 256, 128); g.fillStyle = '#63f0a4'; g.font = '700 44px monospace'; g.textAlign = 'right'; g.fillText((info.distance / 1000).toFixed(2), 244, H + 30); g.fillText(`${Math.floor(info.time / 60)}:${(info.time % 60).toFixed(1).padStart(4, '0')}`, 244, H + 72); this.values.screen.needsUpdate = true;
  }
}
