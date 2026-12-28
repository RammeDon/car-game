import * as THREE from 'three/webgpu';
import type { Vehicle, VehicleParams } from '../physics/vehicle.ts';
import { BONE } from './carparts.ts';
import type { CarShape } from './carshape.ts';
import { CarSkin, CarValues, type Own } from './carskin.ts';
import type { CarSet } from './carstore.ts';
import { U } from './shared.ts';
import { LAYER_CAR } from './sky.ts';
import { Fitting } from './bodykit.ts';
import type { StreetLook } from './custom.ts';

/** How far a surface has moved in the simpler versions, in metres. */
const OFF = [0.0016, 0.007];
const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4();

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
  hide(i: number, hidden: boolean): void { this.set(i, hidden ? this.a.makeScale(1e-6, 1e-6, 1e-6).setPosition(0, 0.9, 0) : this.a.identity()); }
}

/** The player's car. There is one for the whole game; another model only brings other points, paint and numbers. */
export class CarModel {
  private fitting?: Fitting;
  private kit: THREE.Mesh;
  private kitShadow: THREE.Mesh;
  private partsKey = '';
  readonly root = new THREE.Group(); readonly body = new THREE.Group(); private values = new CarValues(); private skin: CarSkin; private bones = new Bones(this.values); private meshes: Record<'front' | 'both' | 'glass' | 'shadow', THREE.Mesh>;
  private set: CarSet | null = null; private s = V(); private fresh = true; private none = new THREE.BufferGeometry(); private spare: THREE.Mesh;
  /** `own`: the numbers of this car for the graphics card. The player's are the ones that everything else asks for as well. */
  constructor(private own: Own = U) {
    this.skin = new CarSkin(this.values, own); const mesh = (m: THREE.Material, name: string): THREE.Mesh => { const o = new THREE.Mesh(new THREE.BufferGeometry(), m); o.name = name; o.frustumCulled = false; o.receiveShadow = true; this.body.add(o); return o; }; this.root.add(this.body);
    this.meshes = { front: mesh(this.skin.front, 'car'), both: mesh(this.skin.both, 'car, both sides'), glass: mesh(this.skin.glass, 'glass'), shadow: mesh(this.skin.shadow, 'car shadow') }; this.spare = mesh(this.skin.front, 'next car'); this.spare.visible = false; this.meshes.glass.renderOrder = 5; this.meshes.front.renderOrder = this.meshes.both.renderOrder = -1; /* nearest to the camera, so it hides road and trees before they are shaded */ const s = this.meshes.shadow; s.castShadow = true; s.receiveShadow = false; s.layers.set(LAYER_CAR); this.root.visible = false;
    this.kit = mesh(this.skin.both, 'street parts');
    this.kitShadow = mesh(this.skin.shadow, 'street parts shadow');
    this.kitShadow.castShadow = true; this.kitShadow.receiveShadow = false; this.kitShadow.layers.set(LAYER_CAR);
  }
  get shape(): CarShape { return this.set!.shape; } get id(): string { return this.set?.id ?? ''; }
  /** Centres of the rear lamps, in the space of `body`. */ get tailLamps(): THREE.Vector3[] { return this.set!.pack.lamps.map(l => new THREE.Vector3(...l)); }
  /** Brings the points of the next car onto the graphics card, one part per picture, while the present one is still shown. */
  async ready(s: CarSet, next: () => Promise<void>): Promise<void> { const o = this.spare; for (const g of [s.glass, s.both, s.front, s.shadow, ...s.levels.slice(1).flat()]) { /* the smallest list first: with it come the points, which all of them share */ g.setDrawRange(0, 0); o.geometry = g; o.visible = true; await next(); await next(); g.setDrawRange(0, Infinity); } o.visible = false; o.geometry = this.none; }
  /** Another model from now on. The one before goes back to the store by its owner. */
  put(s: CarSet, p: VehicleParams): void {
    this.set = s; for (const k of ['front', 'both', 'glass', 'shadow'] as const) this.meshes[k].geometry = s[k]; this.level = 0; this.values.wear(s.pack, s.shape, s.livery); this.fresh = true; this.root.visible = true; this.fit(p); this.bones.hide(BONE.body, false); this.bones.hide(BONE.head, false);
    this.fitting = s.shape.streetTread ? new Fitting(s) : undefined;
    this.partsKey = '';
    this.customize(null);
  }
  customize(style: Partial<StreetLook> | null): void {
    const active = !!this.fitting, look = style ?? {};
    this.kit.visible = this.kitShadow.visible = active;
    this.own.axle.value = active ? this.shape.wheelbase / 2 : 0;
    this.own.neon.value.set(active && look.neon || '#000000').multiplyScalar(.78);
    if (!this.fitting) {
      if (this.kit.geometry !== this.none) {
        this.kit.geometry.dispose();
        this.kit.geometry = this.kitShadow.geometry = this.none;
      }
      return;
    }
    this.values.customize(this.id, look);
    const key = [look.front, look.rear, look.skirts, look.hood, look.spoiler, look.roof, look.exhaust, look.arches, look.rims].join('/');
    if (key !== this.partsKey) {
      this.partsKey = key;
      this.kit.geometry.dispose();
      this.kit.geometry = this.kitShadow.geometry = this.fitting.make(look);
    }
  }
  /** Car origin: on the ground, midway between the axles. The physics origin is the centre of gravity. A setup may lift or lower the body. */
  fit(p: VehicleParams): void {
    // Only rally tyres need the shader to flatten their blocks and draw sidewall bands.
    this.values.shod.value.x = p.street && !this.shape.streetTread ? 1 : 0;
    this.body.position.set(0, (p.ride ?? 0) - p.cgHeight, p.wheelbase * (1 - p.frontWeight) - p.wheelbase / 2);
  }
  /** Which of the three versions is shown: 0 all of it. */ level = 0; /** How many pixels a surface may be off before a finer version is shown. */ fault = 0.6;
  /** The simplest version that cannot be told from the full one: what tools/car/lod.ts moved must stay below 0.6 of a pixel. `pixels`: how many a metre has at one metre from the lens. */
  detail(eye: THREE.Vector3, pixels: number): void {
    const p = this.s.copy(eye).applyMatrix4(this.own.carInv.value), S = this.shape, d = Math.hypot(Math.max(0, Math.abs(p.x) - S.width / 2), Math.max(0, p.y - S.height, -p.y), Math.max(0, Math.abs(p.z) - S.length / 2)), off = (l: number) => OFF[l] * pixels / Math.max(0.05, d) * (this.level > l ? 0.9 : 1); /* a little slower back than forth, so that it does not flutter */
    this.use(off(1) < this.fault ? 2 : off(0) < this.fault ? 1 : 0);
  }
  use(level: number): void { if (level === this.level || !this.set) return; this.level = level; [this.meshes.front.geometry, this.meshes.both.geometry] = this.set.levels[level]; }
  /** How brightly the four discs and the tailpipe glow, 0-1. */
  setHeat(disc: number[], pipe: number): void { const h = this.values.heat.array as number[]; for (let i = 0; i < 4; i++) h[i] = disc[i]; h[4] = pipe; }

  private shut = 0;
  /** A closed door masks the road beam until the reflector clears the bonnet. */
  get headlights(): number {
    if (!this.shape.popups) return this.own.lamps.value;
    const t = Math.max(0, 1 - this.shut / 0.32);
    return this.own.lamps.value * t * t * (3 - 2 * t);
  }
  /** pose: interpolated physics state. */
  update(car: Vehicle, pos: THREE.Vector3, quat: THREE.Quaternion, comp: number[], spin: number[], dt: number): void {
    const inv = this.own.carInv.value, B = this.bones, o = this.body.position; if (!this.set) return; this.own.carPrev.value.copy(this.body.matrixWorld); this.own.carPrevInv.value.copy(inv); B.keep(); this.root.position.copy(pos); this.root.quaternion.copy(quat);
    const unit = this.shape.popups;
    if (unit) {
      const target = this.own.lamps.value ? 0 : 1, step = dt / 0.38;
      this.shut = this.fresh ? target : this.shut + Math.max(-step, Math.min(step, target - this.shut));
      B.headlights(unit, this.shut);
    }
    // Engine shake at low revs, transverse because the crank lies along the car
    const rpm = car.engine.rpm, shake = Math.max(0, 1 - (rpm - 900) / 2600) * 0.0009; this.body.rotation.z = Math.sin(performance.now() * 0.001 * rpm / 60 * 6.283) * shake;
    for (let i = 0; i < 4; i++) { const c = car.corners[i], w = car.wheels[i]; B.wheel(i, c.x - o.x, c.y + comp[i] - o.y, c.z - o.z, w.steer, w.camber, spin[i]); }
    this.root.updateMatrixWorld(true); this.own.carNow.value.copy(this.body.matrixWorld); inv.copy(this.body.matrixWorld).invert(); if (this.fresh) { this.fresh = false; B.keep(); }
    this.own.brake.value = car.input.brake > 0.05 ? 1 : 0;
  }
}
