import { streetCars } from './street.ts';
import type RAPIER from '@dimforge/rapier3d-compat';
import { FLEET } from './fleet.ts';
import { Drivetrain, type DrivetrainParams, FRONT_DRIVE, RALLY_DRIVETRAIN, REAR_DRIVE } from './drivetrain.ts';
import { BOXER, Engine, type EngineParams, HOWLER, revsFor, SCREAMER } from './engine.ts';
import { type CornerParams, strutForce } from './suspension.ts';
import { type Ground, type GroundSample, KIND, makeSample, SURFACES } from './surface.ts';
import { GRAVEL_TYRE, onStreet, pressed, type TyreForce, type TyreParams, type TyreState, tyreForce } from './tyre.ts';

/**
 * Axes: +Z forward, +Y up, +X to the car's left. Wheels: 0 FL, 1 FR, 2 RL, 3 RR.
 * Rapier owns the chassis body and collisions. Everything between the chassis and the
 * ground is solved here in substeps, then handed to Rapier as velocities.
 */
export interface VehicleInput {
  throttle: number; brake: number; handbrake: number;
  /** -1 (right) to 1 (left), share of full lock. */
  steer: number;
  clutch: number;
  nitrous?: boolean;
}

export interface VehicleParams {
  nitrous?: { seconds: number; gain: number };
  shiftTime?: number;
  mass: number;
  /** Principal inertia about local x (pitch), y (yaw), z (roll). */
  inertia: [number, number, number];
  cgHeight: number; wheelbase: number; frontWeight: number; trackF: number; trackR: number;
  maxSteer: number; steerRate: number; ackermann: number;
  brakeTorque: number; brakeBias: number; handbrakeTorque: number;
  /** Roll bars, N/m. A stiffer rear bar lets the car turn in more eagerly. */
  arbF: number; arbR: number;
  /** Hold against tipping over, Nm. Not a real part of a car: it only works beyond 17 degrees of roll, so that two wheels in a ditch do not end the run. */
  antiRoll: number;
  /** Factors on springs and dampers, front and rear. */
  springs: [number, number]; dampers: [number, number];
  tyreRadius: number; /** Weight of a wheel with everything that moves along with it, kg. */ unsprung: number;
  /** Grip of the rear tyres against the front, 1 = the same: wider footprint from less camber and toe-in. More keeps the car calm. */
  rearGrip: number; /** All four tyres against those of number 17: softer rubber, wider tread. 1 if missing. */ grip?: number;
  /** Share of the drive torque that goes to the front axle. */
  frontShare: number;
  dragArea: number; liftF: number; liftR: number;
  centreLock: { power: number; coast: number; brake: number };
  /** Set in the workshop, all missing in a car from the factory: ride height (m more or less), steps of tyre pressure and radians of wheel tilt, front and rear. */ ride?: number; press?: [number, number]; tilt?: [number, number]; /** Street tyres instead of rally tyres. */ street?: boolean;
}

export const RALLY_CAR: VehicleParams = {
  mass: 1390, inertia: [1720, 1880, 470],
  cgHeight: 0.44, wheelbase: 2.54, frontWeight: 0.54, trackF: 1.54, trackR: 1.54,
  maxSteer: 0.62, steerRate: 3.0, ackermann: 0.45,
  brakeTorque: 4460, brakeBias: 0.66, handbrakeTorque: 2600,
  arbF: 10_000, arbR: 12_000, rearGrip: 1.11, frontShare: 0.50, springs: [1, 1], dampers: [1, 1], tyreRadius: 0.322, unsprung: 37, antiRoll: 24_000,
  dragArea: 0.82, liftF: 0.10, liftR: 0.34,
  centreLock: { power: 0.35, coast: 0.10, brake: 0.05 },
};

/** Points of the body in metres: x to the left, y up from the road, z forward from midway between the axles. */
export type Points = [number, number, number][];
/** A snow bank against the bodywork, per point that touches: how much it carries and how firmly its flank holds the car back (N per metre of depth), damping of that (N per m/s), and the drag of ploughing through (N). */
export const BANK = { lift: 3_500, hold: 14_000, damp: 900, drag: 520 };
/** Where the body can touch the ground, and two convex hulls for trees, rocks and walls: the lower body and the cabin. */
export interface BodyShape { touch: Points; lower: Points; cabin: Points }
/** One car, as far as driving is concerned. */
export interface CarPhysics { id: string; vehicle: VehicleParams; engine: EngineParams; drive: DrivetrainParams; body: BodyShape }

export interface WheelState {
  tyre: TyreState; force: TyreForce; ground: GroundSample;
  /** Compression from static, its speed relative to the chassis, and the wheel's own vertical speed. */
  comp: number; compVel: number; vu: number;
  fz: number; steer: number; camber: number; spin: number; contact: boolean;
  /** World contact point. */
  px: number; py: number; pz: number;
  /** Slip velocity in world space, for effects. */
  slipX: number; slipZ: number;
  /** Tyre surface speed minus road speed, m/s. Negative under braking, in either direction. */
  treadDelta: number;
  suspForce: number;
}

const G = 9.81;

const HULL: Points = [];
for (const s of [-1, 1]) HULL.push([s * 0.72, 0.24, 1.72], [s * 0.72, 0.25, 0.75], [s * 0.72, 0.25, -0.75], [s * 0.72, 0.25, -1.70], [s * 0.50, 0.30, 2.16], [s * 0.80, 0.40, 1.98], [s * 0.55, 0.32, -2.16], [s * 0.80, 0.42, -2.02], [s * 0.87, 0.55, 0.65], [s * 0.87, 0.55, -0.65], [s * 0.72, 0.74, 1.88], [s * 0.72, 0.95, -2.02], [s * 0.60, 1.30, 0.10], [s * 0.58, 1.38, -0.70], [s * 0.55, 1.38, -0.15]);
HULL.push([0, 0.22, 1.20], [0, 0.24, 0], [0, 0.26, -1.40]);
/** Floor pan with chamfered nose and tail, and the cabin. */
const LOWER: Points = [], CABIN: Points = [];
for (const s of [-1, 1]) {
  LOWER.push([s * 0.72, 0.24, 1.75], [s * 0.72, 0.24, -1.7], [s * 0.80, 0.42, 2.12], [s * 0.80, 0.42, -2.12], [s * 0.86, 0.75, 1.7], [s * 0.86, 0.85, -1.9], [s * 0.70, 0.72, 2.05]);
  CABIN.push([s * 0.80, 0.80, 0.95], [s * 0.80, 0.85, -1.6], [s * 0.56, 1.40, 0.15], [s * 0.56, 1.40, -0.75]);
}
/** Points given for one side, and those in the middle. */
const both = (side: Points, mid: Points = []): Points => [...side.flatMap(([x, y, z]) => [[x, y, z], [-x, y, z]] as Points), ...mid];

/** Turbo and four driven wheels. */
export const CAR17: CarPhysics = { id: 'car17', vehicle: RALLY_CAR, engine: BOXER, drive: { ...RALLY_DRIVETRAIN, frontShare: RALLY_CAR.frontShare }, body: { touch: HULL, lower: LOWER, cabin: CABIN } };
/** Light at the back only as long as the throttle allows it: rear-wheel drive, almost even weight, softer rear bar for traction. */
export const CAR30: CarPhysics = {
  id: 'car30', engine: HOWLER, drive: REAR_DRIVE, 
  body: { touch: both([[0.45, 0.225, 2.13], [0.78, 0.225, 1.9], [0.7, 0.225, 1.64], [0.83, 0.225, 0.76], [0.83, 0.225, -0.78], [0.6, 0.318, -2.09], [0.79, 0.322, -1.88], [0.868, 0.55, 0.88], [0.868, 0.55, -0.88], [0.76, 0.45, 2.03], [0.77, 0.47, -2.03], [0.7, 0.73, 1.98], [0.72, 0.97, -2.02], [0.5, 1.32, 0.07], [0.555, 1.335, -0.45], [0.5, 1.318, -0.92]], [[0, 0.215, 1.1], [0, 0.215, 0], [0, 0.215, -1.3]]),
    lower: both([[0.7, 0.215, 1.75], [0.7, 0.22, -1.65], [0.76, 0.42, 2.09], [0.77, 0.44, -2.09], [0.84, 0.74, 1.7], [0.84, 0.86, -1.9], [0.68, 0.7, 2.06]]), cabin: both([[0.76, 0.86, 0.72], [0.76, 0.9, -1.5], [0.54, 1.335, 0.06], [0.54, 1.33, -0.92]]) },
  vehicle: {
    mass: 1200, inertia: [1480, 1600, 400], cgHeight: 0.43, wheelbase: 2.565, frontWeight: 0.505, trackF: 1.45, trackR: 1.46, maxSteer: 0.68, steerRate: 3.2, ackermann: 0.45,
    brakeTorque: 3700, brakeBias: 0.655, handbrakeTorque: 2300, arbF: 10_500, arbR: 6_000, rearGrip: 1.10, frontShare: 0, springs: [0.86, 0.84], dampers: [0.87, 0.86], tyreRadius: 0.310, unsprung: 33, antiRoll: 21_000,
    dragArea: 0.70, liftF: 0.08, liftR: 0.26, centreLock: { power: 0, coast: 0, brake: 0 },
  },
};
/** Everything happens at the front: pulls wide on power, comes round when the throttle closes. */
export const CAR6: CarPhysics = {
  id: 'car6', engine: SCREAMER, drive: FRONT_DRIVE, 
  body: { touch: both([[0.7, 0.22, 1.7], [0.7, 0.22, 0.7], [0.7, 0.22, -0.7], [0.7, 0.26, -1.6], [0.48, 0.28, 1.952], [0.881, 0.4, 1.7], [0.5, 0.33, -1.785], [0.884, 0.42, -1.62], [0.818, 0.42, 0.62], [0.823, 0.42, -0.62], [0.68, 0.745, 1.68], [0.735, 0.9, -1.52], [0.47, 1.317, 0.02], [0.5, 1.338, -0.5], [0.48, 1.314, -1.05], [0.5, 1.4, -1.7]], [[0, 0.21, 1.2], [0, 0.21, 0], [0, 0.22, -1.4]]),
    lower: both([[0.66, 0.2, 1.72], [0.66, 0.24, -1.6], [0.52, 0.42, 1.94], [0.56, 0.42, -1.77], [0.86, 0.55, 1.62], [0.86, 0.6, -1.56], [0.66, 0.74, 1.72], [0.7, 0.97, -1.58]]), cabin: both([[0.74, 0.82, 0.8], [0.68, 0.9, -1.55], [0.5, 1.35, 0.03], [0.48, 1.32, -1.32], [0.54, 1.375, -0.5]]) },
  vehicle: {
    mass: 1160, inertia: [1290, 1250, 385], cgHeight: 0.49, wheelbase: 2.445, frontWeight: 0.625, trackF: 1.48, trackR: 1.48, maxSteer: 0.62, steerRate: 3.3, ackermann: 0.40, grip: 1.06,
    brakeTorque: 3500, brakeBias: 0.735, handbrakeTorque: 2500, arbF: 6_000, arbR: 21_000, rearGrip: 0.86, frontShare: 1, springs: [0.92, 0.80], dampers: [0.90, 0.80], tyreRadius: 0.305, unsprung: 31, antiRoll: 20_000,
    dragArea: 0.72, liftF: 0.14, liftR: 0.16, centreLock: { power: 0, coast: 0, brake: 0 },
  },
};
export const CAR_PHYSICS: Record<string, CarPhysics> = { car17: CAR17, car30: CAR30, car6: CAR6, ...FLEET };
Object.assign(CAR_PHYSICS, streetCars(CAR_PHYSICS));

export class Vehicle {
  engine: Engine; drive: Drivetrain; tyre: TyreParams; private rearTyre: TyreParams; private hull: Points;
  corners: CornerParams[];
  wheels: WheelState[];
  input: VehicleInput = { throttle: 0, brake: 0, handbrake: 0, steer: 0, clutch: 0 };
  nitrous = 0;
  spraying = false;

  // Chassis state (centre of gravity)
  px = 0; py = 0; pz = 0;
  qx = 0; qy = 0; qz = 0; qw = 1;
  vx = 0; vy = 0; vz = 0;
  wx = 0; wy = 0; wz = 0;
  /** Body axes in world space. */
  F = [0, 0, 1]; U = [0, 1, 0]; L = [1, 0, 0];

  steerAngle = 0;
  /** Steering moment felt at the rack, used for self-steer and rumble. */
  rackMoment = 0;
  gear = 1; targetGear = 1; shiftTimer = 0; autoShift = true; clutchEngage = 0;
  shiftCount = 0; /** On the start line, handbrake on: the clutch is open and the throttle sets the revs. */ launchArmed = false; /** The driver's own foot on the clutch, 0-1. */ clutchPedal = 0; private kicked = 0; /** Seconds since the handbrake let the car go on the start line. */ private going = 9;
  sinceShift = 1;
  /** Body-frame acceleration, filtered, in m/s2. */
  accelLong = 0; accelLat = 0; accelVert = 0;
  time = 0;
  readonly substeps = 8;
  /** Speed taken out by body contact with the ground during the last step, and where. */
  groundHit = { dv: 0, x: 0, y: 0, z: 0 };
  /** Automatic gearbox: the throttle as it was lately, and which way the last shift went. */ private wish = 0; private lastShift = 0;
  private touching: number[] = []; private hs = makeSample();

  private steering = new Float64Array(4);
  private ext = new Float64Array(4);
  private brk = new Float64Array(4);
  private oldW = new Float64Array(4);

  p: VehicleParams;

  constructor(public body: RAPIER.RigidBody | null, public ground: Ground, readonly spec: CarPhysics = CAR17) {
    const p = this.p = { ...spec.vehicle, centreLock: { ...spec.vehicle.centreLock } }; this.engine = new Engine(spec.engine); this.drive = new Drivetrain({ ...spec.drive, frontShare: p.frontShare }); this.hull = spec.body.touch; this.tyre = { ...GRAVEL_TYRE, radius: p.tyreRadius, ...(p.grip ? { grip: p.grip } : {}) }; this.rearTyre = { ...this.tyre, grip: p.rearGrip * (p.grip ?? 1) }; const ride = p.ride ?? 0;
    if (p.press || p.tilt) for (const [t, i] of [[this.tyre, 0], [this.rearTyre, 1]] as const) { const n = p.press?.[i] ?? 0, k = p.tilt?.[i] ?? 0; t.press = n; t.kz *= 1 + 0.018 * n; t.relaxLat *= 1 - 0.022 * n; t.relaxLong *= 1 - 0.015 * n; t.lat = 1 - 0.9 * k; t.long = 1 + 1.15 * k; } // a tilt below zero leans the wheel in
    if (p.street) { // low, stiff flanks answer at once. Soft rubber gains less from load, the less the taller and lighter the car stands on it: it slides before it tips, also when the workshop has raised it
      const T = SURFACES[KIND.asphalt], [f, r] = [this.tyre, this.rearTyre].map(t => t.grip * (t.press ? pressed(t.press, T) : 1) * (t.lat ?? 1)), hold = T.mu * T.street * (f * p.frontWeight + r * (1 - p.frontWeight)), wide = (p.trackF + p.trackR) / 2;
      // How far the body leans over in such a corner takes some of the width away, more of it while it swings
      const lean = p.mass * G * hold * (p.cgHeight - 0.1) / (wide * wide * ((36_000 * p.springs[0] + 32_000 * p.springs[1]) / 2 + p.arbF + p.arbR)), stands = wide / 2 / p.cgHeight - 1.6 * lean;
      for (const t of [this.tyre, this.rearTyre]) { t.relaxLat *= 0.72; t.relaxLong *= 0.85; t.kz *= 1.06; t.fz0 = p.mass * G / 4; t.loadSens = Math.max(0.13, 1 - 0.90 * stands / hold); }
    }
    const a = p.wheelbase * (1 - p.frontWeight), b = p.wheelbase * p.frontWeight;
    const unsprung = p.unsprung;
    const corner = (front: boolean, left: boolean): CornerParams => {
      const load = p.mass * (front ? p.frontWeight : 1 - p.frontWeight) / 2, springs = p.springs[front ? 0 : 1], dampers = p.dampers[front ? 0 : 1];
      return {
        x: (left ? 0.5 : -0.5) * (front ? p.trackF : p.trackR), y: 0, z: front ? a : -b,
        spring: (front ? 36_000 : 32_000) * springs, springProg: 70_000, preload: (load - unsprung) * G,
        bumpLow: (front ? 3500 : 3150) * dampers, bumpHigh: 1300 * dampers, bumpKnee: 0.32,
        reboundLow: (front ? 5900 : 5300) * dampers, reboundHigh: 2300 * dampers, reboundKnee: 0.28,
        bumpTravel: 0.145 + ride * 0.8, droopTravel: 0.125 - ride * 0.5,
        arb: front ? p.arbF : p.arbR,
        rollCentre: front ? 0.07 : 0.13, anti: front ? 0.12 : 0.16,
        camber: (front ? -0.035 : -0.022) + (p.tilt?.[front ? 0 : 1] ?? 0), camberGain: -0.55, toeGain: front ? -0.03 : 0.05,
        unsprung,
      };
    };
    this.corners = [corner(true, true), corner(true, false), corner(false, true), corner(false, false)];
    for (const c of this.corners) {
      const sag = (p.mass / 4) * G / this.tyre.kz;
      c.y = this.tyre.radius - sag - p.cgHeight;
    }
    this.wheels = this.corners.map(() => ({
      tyre: { sx: 0, sy: 0 }, force: { fx: 0, fy: 0, mz: 0, slip: 0, slipSpeed: 0 }, ground: makeSample(),
      comp: 0, compVel: 0, vu: 0, fz: 0, steer: 0, camber: 0, spin: 0, contact: false,
      px: 0, py: 0, pz: 0, slipX: 0, slipZ: 0, treadDelta: 0, suspForce: 0,
    }));
  }

  /** Place the car on the ground, optionally moving. yaw = 0 points along +Z. */
  reset(x: number, z: number, yaw: number, speed = 0, gear = 1): void {
    this.nitrous = this.p.nitrous ? 1 : 0;
    this.spraying = false;
    const s = makeSample(); this.ground.sample(x, z, s);
    this.px = x; this.pz = z; this.py = s.height + this.p.cgHeight + 0.03;
    // Align with the slope
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2);
    const slopeF = -(s.nx * fx + s.nz * fz), slopeL = s.nx * fz - s.nz * fx;
    const pitch = -Math.atan(slopeF) / 2, roll = -Math.atan(slopeL) / 2;
    // q = yaw * pitch * roll
    const a = { x: Math.sin(pitch), y: 0, z: 0, w: Math.cos(pitch) }, r = { x: 0, y: 0, z: Math.sin(roll), w: Math.cos(roll) };
    let q = mul({ x: 0, y: sy, z: 0, w: cy }, a); q = mul(q, r);
    this.qx = q.x; this.qy = q.y; this.qz = q.z; this.qw = q.w;
    this.axes();
    this.vx = this.F[0] * speed; this.vy = this.F[1] * speed; this.vz = this.F[2] * speed;
    this.wx = this.wy = this.wz = 0;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      w.comp = 0; w.compVel = 0; w.vu = this.vx * this.U[0] + this.vy * this.U[1] + this.vz * this.U[2];
      w.tyre.sx = w.tyre.sy = 0; this.drive.w[i] = speed / this.tyre.radius;
    }
    this.steerAngle = 0; this.setGear(Math.min(gear, this.drive.p.gears.length));
    this.clutchEngage = speed > 3 ? 1 : 0;
    const wIn = speed > 3 ? this.drive.inputSpeed() : 0;
    this.engine.omega = Math.max(this.engine.idle * Math.PI / 30, wIn);
    this.accelLat = this.accelLong = this.accelVert = 0;
    this.writeBody(true);
  }

  private setGear(g: number): void { this.gear = this.targetGear = g; this.drive.gear = g; this.shiftTimer = 0; }

  shift(dir: 1 | -1): void {
    if (this.shiftTimer > 0) return;
    const g = Math.max(-1, Math.min(this.drive.p.gears.length, this.targetGear + dir));
    if (g === this.targetGear) return;
    if (dir < 0 && g > 0) { // refuse shifts that would over-rev the engine
      if (this.drive.inputSpeed(this.drive.p.frontShare, g) * 30 / Math.PI > this.engine.limiter + 250) return;
    }
    if (g === -1 && this.speedForward > 2) return;
    this.targetGear = g; this.shiftTimer = (dir > 0 ? 0.075 : 0.10) * (this.p.shiftTime ?? 1); this.shiftCount++; this.sinceShift = 0;
  }

  get speed(): number { return Math.hypot(this.vx, this.vy, this.vz); }
  get speedForward(): number { return this.vx * this.F[0] + this.vy * this.F[1] + this.vz * this.F[2]; }
  get speedLeft(): number { return this.vx * this.L[0] + this.vy * this.L[1] + this.vz * this.L[2]; }
  /** Angle between heading and travel, positive when the car slides to its left. */
  get driftAngle(): number { return this.speed > 1.5 ? Math.atan2(this.speedLeft, Math.abs(this.speedForward)) : 0; }
  get yawRate(): number { return this.wx * this.U[0] + this.wy * this.U[1] + this.wz * this.U[2]; }
  get yaw(): number { return Math.atan2(this.F[0], this.F[2]); }

  private axes(): void {
    const { qx: x, qy: y, qz: z, qw: w } = this;
    const L = this.L, U = this.U, F = this.F;
    L[0] = 1 - 2 * (y * y + z * z); L[1] = 2 * (x * y + z * w); L[2] = 2 * (x * z - y * w);
    U[0] = 2 * (x * y - z * w); U[1] = 1 - 2 * (x * x + z * z); U[2] = 2 * (y * z + x * w);
    F[0] = 2 * (x * z + y * w); F[1] = 2 * (y * z - x * w); F[2] = 1 - 2 * (x * x + y * y);
  }

  private readBody(): void {
    const b = this.body; if (!b) return;
    const t = b.translation(), r = b.rotation(), v = b.linvel(), w = b.angvel();
    this.px = t.x; this.py = t.y; this.pz = t.z;
    this.qx = r.x; this.qy = r.y; this.qz = r.z; this.qw = r.w;
    this.vx = v.x; this.vy = v.y; this.vz = v.z; this.wx = w.x; this.wy = w.y; this.wz = w.z;
  }
  private writeBody(pose: boolean): void {
    const b = this.body; if (!b) return;
    if (pose) { b.setTranslation({ x: this.px, y: this.py, z: this.pz }, true); b.setRotation({ x: this.qx, y: this.qy, z: this.qz, w: this.qw }, true); }
    b.setLinvel({ x: this.vx, y: this.vy, z: this.vz }, true); b.setAngvel({ x: this.wx, y: this.wy, z: this.wz }, true);
  }

  /** Advance dt seconds. With a Rapier body the caller steps the world afterwards, which moves the body. */
  step(dt: number): void {
    const v0x = this.vx, v0y = this.vy, v0z = this.vz;
    this.readBody();
    const sx = this.px, sy = this.py, sz = this.pz, q0x = this.qx, q0y = this.qy, q0z = this.qz, q0w = this.qw;
    this.controls(dt); this.findContacts(dt);
    const h = dt / this.substeps;
    for (let i = 0; i < this.substeps; i++) this.substep(h, i % 3 === 0);
    if (this.body) {
      // Rapier integrates the pose from the start of the step, with contacts.
      this.px = sx; this.py = sy; this.pz = sz; this.qx = q0x; this.qy = q0y; this.qz = q0z; this.qw = q0w;
      this.writeBody(false);
    }
    const ax = (this.vx - v0x) / dt, ay = (this.vy - v0y) / dt + G, az = (this.vz - v0z) / dt;
    const k = Math.min(1, dt / 0.04);
    this.accelLong += (ax * this.F[0] + ay * this.F[1] + az * this.F[2] - this.accelLong) * k;
    this.accelLat += (ax * this.L[0] + ay * this.L[1] + az * this.L[2] - this.accelLat) * k;
    this.accelVert += (ax * this.U[0] + ay * this.U[1] + az * this.U[2] - this.accelVert) * k;
    this.time += dt;
  }

  /** Which body points could reach the ground within this step. Usually none. */
  private findContacts(dt: number): void {
    this.axes(); const t = this.touching, { L, U, F } = this, oz = this.p.wheelbase * (1 - this.p.frontWeight) - this.p.wheelbase / 2, oy = this.p.cgHeight - (this.p.ride ?? 0), reach = this.speed * dt + 0.04; t.length = 0; this.groundHit.dv = 0;
    const H = this.hull; for (let i = 0; i < H.length; i++) { const q = H[i], a = q[0], b = q[1] - oy, c = q[2] + oz; if (this.py + L[1] * a + U[1] * b + F[1] * c - reach < this.ground.height(this.px + L[0] * a + U[0] * b + F[0] * c, this.pz + L[2] * a + U[2] * b + F[2] * c)) t.push(i); }
  }

  private controls(dt: number): void {
    const inp = this.input, d = this.drive, e = this.engine;
    this.sinceShift += dt;
    // Steering actuator with a human rate limit
    const target = inp.steer * this.p.maxSteer, max = this.p.steerRate * dt;
    this.steerAngle += Math.max(-max, Math.min(max, target - this.steerAngle));
    // The rack moves once per tick. Only the toe due to suspension travel changes in the substeps.
    const s = this.steerAngle, t = Math.tan(Math.abs(s)), half = this.p.trackF / 2;
    for (let i = 0; i < 2; i++) {
      const inner = Math.sign(s) === (i === 0 ? 1 : -1);
      const ideal = t < 1e-4 ? Math.abs(s) : Math.atan(this.p.wheelbase * t / (this.p.wheelbase + (inner ? -1 : 1) * half * t));
      this.steering[i] = Math.sign(s) * (Math.abs(s) + (ideal - Math.abs(s)) * this.p.ackermann);
    }
    // Gear change
    if (this.shiftTimer > 0) {
      this.shiftTimer -= dt;
      if (this.shiftTimer <= 0) { this.gear = this.targetGear; d.gear = this.gear; }
    } else if (this.autoShift && this.gear > 0 && this.clutchPedal < 0.5) {
      const rpmRoad = this.speedForward / this.tyre.radius * d.ratio(this.gear) * 30 / Math.PI;
      const sliding = Math.abs(this.driftAngle) > 0.35;
      const S = e.p.shift, hold = S.hold ?? 0, braking = inp.brake > 0.2; this.wish = hold ? Math.max(inp.throttle, this.wish - dt / 0.9) : inp.throttle; /* a foot that only blinks does not ask for another gear */ const up = S.up[0] + S.up[1] * this.wish, fresh = this.sinceShift < hold;
      if (this.gear < d.p.gears.length && e.rpm > up && rpmRoad > up * 0.80 && !sliding && this.sinceShift > 0.22 && inp.throttle > 0.15 && !(fresh && this.lastShift < 0 && e.rpm < S.up[0] + S.up[1])) { this.shift(1); this.lastShift = 1; }
      else if (this.gear > 1 && this.sinceShift > 0.18) {
        const lower = rpmRoad * d.ratio(this.gear - 1) / d.ratio(this.gear);
        // Back into the power band: earlier when braking for a corner or with the foot down, late when just rolling
        if (lower < (braking ? S.brake[0] : S.roll[0]) && rpmRoad < (braking ? S.brake[1] : S.roll[1] + S.roll[2] * inp.throttle) && !(hold && sliding) && !(fresh && this.lastShift > 0 && !braking && rpmRoad > S.roll[1] * 0.7)) { this.shift(-1); this.lastShift = -1; }
      }
    }
    // Start: with the handbrake on the throttle sets the revs. Let the handbrake go and the clutch bites with exactly those.
    const slow = Math.abs(this.speedForward) < 2.5;
    this.launchArmed = slow && inp.handbrake > 0.5 && this.gear === 1; const open = this.launchArmed || this.gear === 0 || this.clutchPedal > 0.5;
    e.request = open && this.shiftTimer <= 0 && inp.throttle > 0.02 ? revsFor(inp.throttle, e.p) : 0;
    // Engine braking gives way before the driven wheels lock, as in any car with electronic throttle: it must not cost steering
    { const f = this.p.frontShare, a = f === 0 ? 2 : 0, b = f === 1 ? 2 : 4, v = Math.max(3, Math.abs(this.speedForward)); let q = 0, n = 1; for (let k = a; k < b; k++) { const w = this.wheels[k]; q += (1 - d.w[k] * this.tyre.radius / v) * w.fz; n += w.fz; } const want = Math.max(0, Math.min(1, (q / n - 0.07) / 0.08)); e.relief += (want - e.relief) * Math.min(1, dt / 0.03); }
    // Automatic clutch
    let want: number;
    // With driven rear wheels the handbrake needs the clutch as well, or it stalls the engine and the engine keeps the wheels turning
    const C = e.p.clutch; if (this.shiftTimer > 0 || this.gear === 0 || this.launchArmed || inp.handbrake > 0.3 && this.p.frontShare === 0) want = 0;
    else {
      const inRpm = Math.abs(d.inputSpeed()) * 30 / Math.PI;
      if (inRpm > C[2] || (inRpm > C[3] && this.clutchEngage > 0.9)) want = 1;
      else want = Math.max(0, Math.min(1, (e.rpm - C[0]) / C[1])) * (inp.throttle > 0.03 ? 1 : 0);
    }
    // Away from the line the clutch closes at once, whatever the revs: too few and the engine bogs down, too many and the wheels spin
    this.going = this.launchArmed ? 0 : this.going + dt; const off = this.going > 0 && this.going < 1.1 && this.gear === 1 && this.shiftTimer <= 0 && inp.throttle > 0.03; if (off) want = Math.max(0, Math.min(1, (e.rpm - e.p.idle * 0.95) / (e.p.idle * 0.7)));
    want *= 1 - Math.max(inp.clutch, this.clutchPedal); this.kicked = this.clutchPedal > 0.5 ? 0.35 : Math.max(0, this.kicked - dt);
    const rate = want > this.clutchEngage ? (this.kicked > 0 ? 26 /* a foot that lets go lets go at once: that is what kicks the tail out */ : off ? 9 : this.sinceShift < 0.4 ? 14 : 4.5) : 40;
    this.clutchEngage += Math.max(-rate * dt, Math.min(rate * dt, want - this.clutchEngage));
  }

  private substep(h: number, fresh: boolean): void {
    const { p, tyre, wheels, corners, drive, engine, input, ext, brk } = this;
    this.axes();
    const L = this.L, U = this.U, F = this.F, R = tyre.radius;
    let fpx = 0, fpy = 0, fpz = 0; // in-plane force, accelerates the whole car
    let fu = 0;                    // force along body up, accelerates the sprung mass
    let tx = 0, ty = 0, tz = 0;
    let rack = 0;

    const arbF = corners[0].arb * (wheels[0].comp - wheels[1].comp);
    const arbR = corners[2].arb * (wheels[2].comp - wheels[3].comp);
    const shifting = this.shiftTimer > 0;

    for (let i = 0; i < 4; i++) {
      const c = corners[i], w = wheels[i], front = i < 2, side = (i & 1) === 0 ? 1 : -1;
      // Hub position relative to the centre of gravity, world axes
      const ly = c.y + w.comp;
      const rx = L[0] * c.x + U[0] * ly + F[0] * c.z, ry = L[1] * c.x + U[1] * ly + F[1] * c.z, rz = L[2] * c.x + U[2] * ly + F[2] * c.z;
      const hx = this.px + rx, hy = this.py + ry, hz = this.pz + rz;
      // Chassis velocity at the hub
      const cvx = this.vx + this.wy * rz - this.wz * ry, cvy = this.vy + this.wz * rx - this.wx * rz, cvz = this.vz + this.wx * ry - this.wy * rx;
      const cu = cvx * U[0] + cvy * U[1] + cvz * U[2];
      w.compVel = w.vu - cu;

      // Heading of the wheel
      const st = this.steering[i] + c.toeGain * w.comp * side;
      w.steer = st; w.camber = c.camber + c.camberGain * w.comp;
      const cs = Math.cos(st), sn = Math.sin(st);
      let hfx = F[0] * cs + L[0] * sn, hfy = F[1] * cs + L[1] * sn, hfz = F[2] * cs + L[2] * sn;

      // Contact: deepest of five points along the tread, so the tyre rolls over bumps like a carcass, not a needle.
      const flat = 1 / (Math.hypot(hfx, hfz) || 1), dx = hfx * flat, dz = hfz * flat;
      let pen = -1, off = 0, centre = 0;
      for (let k = -2; k <= 2; k++) {
        const d = k * 0.095, drop = R - Math.sqrt(R * R - d * d);
        const height = this.ground.height(hx + dx * d, hz + dz * d, true), q = height - (hy - R + drop);
        if (k === 0) centre = height;
        if (q > pen) { pen = q; off = d; }
      }
      let fz = 0, nx = 0, ny = 1, nz = 0;
      const g = w.ground;
      // Slope and surface change little within a few centimetres; only the height is needed every substep
      if (fresh) { this.ground.sample(hx + dx * off * 0.7, hz + dz * off * 0.7, g, true, off === 0 ? centre : undefined); if (p.street) onStreet(g); }
      nx = g.nx; ny = g.ny; nz = g.nz;
      if (off !== 0) { // tilt the contact normal towards the hub for steps
        const tlt = -off / R * 0.35; nx += dx * tlt; nz += dz * tlt;
        const l = 1 / Math.hypot(nx, ny, nz); nx *= l; ny *= l; nz *= l;
      }
      // Hub velocity including suspension motion
      const hvx = cvx + U[0] * w.compVel, hvy = cvy + U[1] * w.compVel, hvz = cvz + U[2] * w.compVel;
      const vn = hvx * nx + hvy * ny + hvz * nz;
      w.contact = pen > 0;
      if (pen > 0) {
        const deep = Math.min(0.12, Math.max(0, pen - 0.05));
        // A wheel lying on its side in a bank must not act like a compressed spring.
        const upright = Math.max(0, Math.min(1, (U[0] * nx + U[1] * ny + U[2] * nz - 0.25) / 0.3));
        const give = SURFACES[g.kind].soft ? 0.55 : 1; // soil beside the road is soft: a ditch wall does not kick like a kerb
        fz = Math.min(give < 1 ? 26_000 : 60_000, Math.max(0, give * (tyre.kz * Math.min(pen, 0.17) * ny + 1_500_000 * deep * deep) - tyre.cz * vn)) * upright;
      }
      w.fz = fz;
      // Tangent frame
      const dn = hfx * nx + hfy * ny + hfz * nz;
      hfx -= nx * dn; hfy -= ny * dn; hfz -= nz * dn;
      const fl = 1 / (Math.hypot(hfx, hfy, hfz) || 1); hfx *= fl; hfy *= fl; hfz *= fl;
      const lx = ny * hfz - nz * hfy, lyy = nz * hfx - nx * hfz, lz = nx * hfy - ny * hfx;
      // Contact point and its velocity
      const kx = rx - nx * (R - Math.max(0, pen)), ky = ry - ny * (R - Math.max(0, pen)), kz = rz - nz * (R - Math.max(0, pen));
      const pvx = this.vx + this.wy * kz - this.wz * ky, pvy = this.vy + this.wz * kx - this.wx * kz, pvz = this.vz + this.wx * ky - this.wy * kx;
      const vLong = pvx * hfx + pvy * hfy + pvz * hfz, vLat = pvx * lx + pvy * lyy + pvz * lz;
      w.px = this.px + kx; w.py = this.py + ky; w.pz = this.pz + kz;

      tyreForce(front ? tyre : this.rearTyre, g, w.tyre, vLong, vLat, drive.w[i] * R, fz, w.camber * side * 0.08, h, w.force);
      const f = w.force;
      const svl = drive.w[i] * R - vLong;
      w.treadDelta = Math.abs(drive.w[i] * R) - Math.abs(vLong);
      w.slipX = hfx * svl - lx * vLat; w.slipZ = hfz * svl - lz * vLat;
      const roll = g.roll * fz * Math.max(-1, Math.min(1, drive.w[i] * R / 0.5));
      ext[i] = -(f.fx + roll) * R;
      // Loose ground also drags the wheel directly
      const drag = -g.plow * 0.10 * fz * Math.max(-1, Math.min(1, vLong / 2));

      const cX = nx * fz + hfx * (f.fx + drag) + lx * f.fy, cY = ny * fz + hfy * (f.fx + drag) + lyy * f.fy, cZ = nz * fz + hfz * (f.fx + drag) + lz * f.fy;
      const cUp = cX * U[0] + cY * U[1] + cZ * U[2];
      const ipx = cX - U[0] * cUp, ipy = cY - U[1] * cUp, ipz = cZ - U[2] * cUp;
      fpx += ipx; fpy += ipy; fpz += ipz;
      tx += ky * ipz - kz * ipy; ty += kz * ipx - kx * ipz; tz += kx * ipy - ky * ipx;
      // Steering moment: self-aligning torque plus caster trail
      ty += f.mz * ny;
      if (front) rack += f.mz - f.fy * 0.030;

      // Strut plus anti-roll bar plus geometric link forces
      const arb = (front ? arbF : arbR) * side;
      const bodyLat = f.fy * cs + f.fx * sn, bodyLong = f.fx * cs - f.fy * sn;
      const jack = -side * bodyLat * c.rollCentre / (front ? p.trackF / 2 : p.trackR / 2)
        + (front ? -Math.min(0, bodyLong) : bodyLong) * c.anti;
      const fs = strutForce(c, w.comp, w.compVel) + arb + jack;
      w.suspForce = fs;
      fu += fs;
      const sxU = U[0] * fs, syU = U[1] * fs, szU = U[2] * fs;
      tx += ry * szU - rz * syU; ty += rz * sxU - rx * szU; tz += rx * syU - ry * sxU;
      // Unsprung mass
      w.vu += ((cUp - fs) / c.unsprung - G * U[1]) * h;
      w.comp += (w.vu - cu) * h;
      const lo = -c.droopTravel - 0.03, hi = c.bumpTravel + 0.05;
      if (w.comp < lo) { w.comp = lo; if (w.vu < cu) w.vu = cu; } else if (w.comp > hi) { w.comp = hi; if (w.vu > cu) w.vu = cu; }

      // Brakes
      const b = input.brake * p.brakeTorque;
      brk[i] = front ? b * p.brakeBias * 0.5 : b * (1 - p.brakeBias) * 0.5 + input.handbrake * p.handbrakeTorque * 0.5;
    }
    this.rackMoment = rack;

    // Powertrain
    let throttle = input.throttle, cut = false;
    if (shifting) { if (this.targetGear > this.gear) cut = true; else throttle = Math.max(throttle, 0.85); } // a blip brings the engine up to the lower gear
    // A road gearbox takes longer to engage. Stop the downshift blip when
    // the crank catches up to the input shaft of the next gear.
    if (shifting && p.shiftTime && this.targetGear > 0 && this.targetGear < this.gear) {
      const target = Math.min(engine.limiter - 350, drive.inputSpeed(p.frontShare, this.targetGear) * 30 / Math.PI);
      throttle = Math.min(throttle, Math.max(0, (target - engine.rpm) / 800));
    }
    let te = engine.update(h, throttle, cut);
    // Inject at the crank, so traction, the clutch and the limiter still matter.
    const bottle = p.nitrous;
    this.spraying = !!(bottle && input.nitrous && this.nitrous > 0 && te > 0 &&
      this.gear > 0 && !shifting && this.clutchEngage > 0.9 && engine.rpm > 1800 &&
      input.throttle > 0.65 && input.brake < 0.05 && input.handbrake < 0.05);
    if (bottle && this.spraying) {
      te *= 1 + bottle.gain * Math.min(1, this.nitrous * bottle.seconds / h);
      engine.torque = te;
      this.nitrous = Math.max(0, this.nitrous - h / bottle.seconds);
    }
    const cl = p.centreLock;
    let centre = cl.coast + (cl.power - cl.coast) * input.throttle;
    if (input.brake > 0.05) centre = cl.brake;
    const old = this.oldW; for (let i = 0; i < 4; i++) old[i] = drive.w[i];
    engine.omega = drive.solve(h, engine.omega, engine.inertia, te, shifting ? 0 : this.clutchEngage, ext, brk, centre, input.handbrake > 0.3);
    if (engine.omega < 60) engine.omega = 60;
    // Reaction of spinning wheels on the chassis: throttle and brake change the pitch in the air.
    let react = 0;
    for (let i = 0; i < 4; i++) { react -= drive.p.wheelInertia * (drive.w[i] - old[i]) / h; wheels[i].spin += drive.w[i] * h; }
    tx += L[0] * react; ty += L[1] * react; tz += L[2] * react;

    if (p.antiRoll > 0) {
      // Roll against the ground under the wheels, not against the horizon, so that banks and slopes do not count
      let nx = 0, ny = 0, nz = 0; for (const w of wheels) { nx += w.ground.nx; ny += w.ground.ny; nz += w.ground.nz; } const l = 1 / (Math.hypot(nx, ny, nz) || 1), tilt = (nx * L[0] + ny * L[1] + nz * L[2]) * l, up = (nx * U[0] + ny * U[1] + nz * U[2]) * l, over = Math.abs(tilt) - 0.29;
      if (over > 0 && up > 0.15) { const rate = this.wx * F[0] + this.wy * F[1] + this.wz * F[2], hold = -Math.sign(tilt) * p.antiRoll * Math.min(0.45, over) - (rate * tilt > 0 ? 1800 * rate * Math.min(1, over * 5) : 0); tx += F[0] * hold; ty += F[1] * hold; tz += F[2] * hold; }
    }

    // Bodywork on the ground: a stiff, well-damped push along the slope, with sliding friction
    if (this.touching.length) {
      const oz = p.wheelbase * (1 - p.frontWeight) - p.wheelbase / 2, oy = p.cgHeight - (p.ride ?? 0), hs = this.hs; let taken = 0;
      for (const i of this.touching) {
        const q = this.hull[i], a = q[0], b = q[1] - oy, c = q[2] + oz, rx = L[0] * a + U[0] * b + F[0] * c, ry = L[1] * a + U[1] * b + F[1] * c, rz = L[2] * a + U[2] * b + F[2] * c; /* most of them are in the air: only one that is not needs the slope as well */ const height = this.ground.height(this.px + rx, this.pz + rz);
        if (height - this.py - ry <= 0) continue;
        this.ground.sample(this.px + rx, this.pz + rz, hs, false, height); const pen = (hs.height - this.py - ry) * hs.ny; if (pen <= 0) continue;
        const ux = this.vx + this.wy * rz - this.wz * ry, uy = this.vy + this.wz * rx - this.wx * rz, uz = this.vz + this.wx * ry - this.wy * rx, un = ux * hs.nx + uy * hs.ny + uz * hs.nz, soft = hs.kind === KIND.deep /* a snow bank is pressed down and pushed aside, it does not lift the car off its wheels */, fn = Math.min(45_000, Math.max(0, (soft ? BANK.lift * Math.min(pen, 0.32) + 95_000 * Math.min(Math.max(0, pen - 0.32), 0.40) : 95_000 * Math.min(pen, 0.40)) - (soft && pen < 0.32 ? 700 : un < 0 ? 5_200 : 3_600) * un)); if (fn <= 0) continue;
        const sx = ux - hs.nx * un, sy = uy - hs.ny * un, sz = uz - hs.nz * un, sl = Math.hypot(sx, sy, sz), k = (sl > 0.01 ? 0.42 * fn * Math.min(1, sl / 0.4) / sl : 0) + (soft ? BANK.drag * Math.min(pen, 0.32) / 0.32 / Math.max(1, sl) : 0), into = soft ? Math.max(0, BANK.hold * Math.min(pen, 0.32) - BANK.damp * (ux * hs.nx + uz * hs.nz)) : 0, X = hs.nx * (fn + into) - sx * k, Y = hs.ny * fn - sy * k, Z = hs.nz * (fn + into) - sz * k;
        fpx += X; fpy += Y; fpz += Z; tx += ry * Z - rz * Y; ty += rz * X - rx * Z; tz += rx * Y - ry * X; taken += fn; this.groundHit.x = this.px + rx; this.groundHit.y = this.py + ry; this.groundHit.z = this.pz + rz;
      }
      this.groundHit.dv += taken / p.mass * h;
    }

    // Aerodynamics
    const sp = Math.hypot(this.vx, this.vy, this.vz), qd = 0.5 * 1.2 * sp;
    fpx -= qd * p.dragArea * this.vx; fpy -= qd * p.dragArea * this.vy; fpz -= qd * p.dragArea * this.vz;
    const vf = this.vx * F[0] + this.vy * F[1] + this.vz * F[2], dyn = 0.6 * vf * vf;
    const lf = dyn * p.liftF, lr = dyn * p.liftR;
    fu -= lf + lr;
    const pitch = lf * corners[0].z + lr * corners[2].z; // down force ahead of the centre pitches the nose down (+x)
    tx += L[0] * pitch; ty += L[1] * pitch; tz += L[2] * pitch;
    // Yaw damping of the body in air
    ty -= this.wy * 0.35 * sp; tx -= this.wx * 0.2 * sp; tz -= this.wz * 0.2 * sp;

    // Integrate the chassis
    const ms = p.mass - 4 * corners[0].unsprung, im = 1 / p.mass, is = 1 / ms;
    this.vx += (fpx * im + U[0] * fu * is) * h;
    this.vy += (fpy * im + U[1] * fu * is - G) * h;
    this.vz += (fpz * im + U[2] * fu * is) * h;
    const I = p.inertia;
    const wl = this.wx * L[0] + this.wy * L[1] + this.wz * L[2], wu = this.wx * U[0] + this.wy * U[1] + this.wz * U[2], wf = this.wx * F[0] + this.wy * F[1] + this.wz * F[2];
    const tl = tx * L[0] + ty * L[1] + tz * L[2], tu = tx * U[0] + ty * U[1] + tz * U[2], tf = tx * F[0] + ty * F[1] + tz * F[2];
    const al = (tl - (I[2] - I[1]) * wu * wf) / I[0], au = (tu - (I[0] - I[2]) * wf * wl) / I[1], af = (tf - (I[1] - I[0]) * wl * wu) / I[2];
    this.wx += (L[0] * al + U[0] * au + F[0] * af) * h;
    this.wy += (L[1] * al + U[1] * au + F[1] * af) * h;
    this.wz += (L[2] * al + U[2] * au + F[2] * af) * h;

    this.px += this.vx * h; this.py += this.vy * h; this.pz += this.vz * h;
    const hx2 = this.wx * h * 0.5, hy2 = this.wy * h * 0.5, hz2 = this.wz * h * 0.5;
    const { qx, qy, qz, qw } = this;
    let nx = qx + hx2 * qw + hy2 * qz - hz2 * qy, ny = qy + hy2 * qw + hz2 * qx - hx2 * qz, nz = qz + hz2 * qw + hx2 * qy - hy2 * qx, nw = qw - hx2 * qx - hy2 * qy - hz2 * qz;
    const n = 1 / Math.hypot(nx, ny, nz, nw);
    this.qx = nx * n; this.qy = ny * n; this.qz = nz * n; this.qw = nw * n;
  }
}

type Q = { x: number; y: number; z: number; w: number };
function mul(a: Q, b: Q): Q {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}
