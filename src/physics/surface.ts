/** Ground surfaces and the interface the vehicle uses to feel the ground. */

export interface SurfaceProps {
  name: string;
  /** Peak friction coefficient at nominal load. */
  mu: number;
  /** Fraction of peak friction left at very high slip. */
  residual: number;
  /** tan(slip angle) and slip ratio at the friction peak. */
  latPeak: number;
  longPeak: number;
  /** Extra force per newton of load from ploughing loose material when sliding. */
  plow: number;
  /** Extra grip along the wheel while braking: a slowed gravel tyre digs its blocks in and pushes stones ahead of it. */
  bite: number;
  /** Rolling resistance coefficient. */
  roll: number;
  /** How much loose material there is, 0-1. Drives dust, stones and sound. */
  loose: number;
  /** Bump amplitude in metres (random fine roughness). */
  rough: number;
  /** What street tyres hold here, against the rally tyres all other figures are written for: their flat tread lies on tarmac with all of its rubber, and finds nothing to bite into anywhere else. */
  street: number;
  /** Gives way under a wheel, as soil and deep snow do: a bank does not kick like a kerb. */ soft?: boolean;
}

/** All grip lives in this table. A gravel tyre cuts through the loose top and bites into the ground: it grips early and does not let go suddenly. */
export const SURFACES: SurfaceProps[] = [
  // 0: swept, compacted wheel line
  { name: 'packed', mu: 0.96, residual: 0.92, latPeak: 0.150, longPeak: 0.125, plow: 0.07, bite: 1.10, roll: 0.018, loose: 0.35, rough: 0.004, street: 0.80 },
  // 1: loose gravel between and outside the lines
  { name: 'loose', mu: 0.80, residual: 0.96, latPeak: 0.200, longPeak: 0.175, plow: 0.17, bite: 1.12, roll: 0.034, loose: 1.0, rough: 0.009, street: 0.70 },
  // 2: wet mud
  { name: 'mud', mu: 0.60, residual: 0.93, latPeak: 0.240, longPeak: 0.220, plow: 0.16, bite: 1.10, roll: 0.055, loose: 0.5, rough: 0.010, street: 0.55 },
  // 3: grass verge
  { name: 'grass', mu: 0.60, residual: 0.86, latPeak: 0.190, longPeak: 0.150, plow: 0.10, bite: 1.10, roll: 0.060, loose: 0.25, rough: 0.022, street: 0.68, soft: true },
  // 4: forest floor
  { name: 'forest', mu: 0.58, residual: 0.88, latPeak: 0.230, longPeak: 0.190, plow: 0.18, bite: 1.08, roll: 0.090, loose: 0.4, rough: 0.035, street: 0.68, soft: true },
  // 5: tarmac, only for validation drives
  { name: 'tarmac', mu: 1.0, residual: 0.80, latPeak: 0.14, longPeak: 0.10, plow: 0, bite: 1.00, roll: 0.012, loose: 0, rough: 0.001, street: 1.25, soft: true },
  // The winter mountain, on narrow tyres with short studs. 6: dry mountain road, grips hard and lets go sooner than gravel
  { name: 'asphalt', mu: 1.20, residual: 0.80, latPeak: 0.125, longPeak: 0.100, plow: 0, bite: 1.00, roll: 0.013, loose: 0, rough: 0.002, street: 1.25 },
  // 7: ice, about a third of that. Gliding tyres still find a little
  { name: 'ice', mu: 0.37, residual: 0.84, latPeak: 0.110, longPeak: 0.090, plow: 0, bite: 1.00, roll: 0.011, loose: 0, rough: 0.001, street: 0.62 },
  // 8: snow on the road, packed by those who drove before
  { name: 'snow', mu: 0.56, residual: 0.95, latPeak: 0.200, longPeak: 0.170, plow: 0.09, bite: 1.06, roll: 0.030, loose: 0.30, rough: 0.006, street: 0.60 },
  // 9: deep snow beside the road: slows down, holds a little, hides nothing hard
  { name: 'deep', mu: 0.46, residual: 0.96, latPeak: 0.260, longPeak: 0.230, plow: 0.34, bite: 1.10, roll: 0.150, loose: 0.80, rough: 0.020, street: 0.60, soft: true },
  // 10: rock and scree
  { name: 'rock', mu: 0.80, residual: 0.90, latPeak: 0.180, longPeak: 0.150, plow: 0.06, bite: 1.05, roll: 0.045, loose: 0.35, rough: 0.030, street: 0.90 },
];
/** Surfaces by name. */
export const KIND = { packed: 0, loose: 1, mud: 2, grass: 3, forest: 4, tarmac: 5, asphalt: 6, ice: 7, snow: 8, deep: 9, rock: 10 } as const;

export interface GroundSample {
  height: number;
  nx: number; ny: number; nz: number;
  /** Blended surface properties at this point. */
  mu: number; residual: number; latPeak: number; longPeak: number;
  plow: number; bite: number; roll: number; loose: number; /** See SurfaceProps. */ street: number;
  /** Dominant surface index. */
  kind: number;
}

export function makeSample(): GroundSample {
  return { height: 0, nx: 0, ny: 1, nz: 0, mu: 0.7, residual: 0.9, latPeak: 0.3, longPeak: 0.2, plow: 0, bite: 1, roll: 0.02, loose: 0, street: 1, kind: 0 };
}

export interface Ground {
  /** Height only: called several times per wheel per substep, must be cheap. */
  height(x: number, z: number, /** Under a wheel: snow banks give way. */ pressed?: boolean): number;
  /** Full sample with normal and surface. Reuse an exact height at the same x, z and pressure if already known. */
  sample(x: number, z: number, out: GroundSample, pressed?: boolean, height?: number): void;
}

/** Moves an already mixed sample a share `t` towards another surface. */
export function addSurface(out: GroundSample, k: number, t: number): void {
  if (t <= 0) return; const q = SURFACES[k]; out.mu += (q.mu - out.mu) * t; out.residual += (q.residual - out.residual) * t; out.latPeak += (q.latPeak - out.latPeak) * t; out.longPeak += (q.longPeak - out.longPeak) * t;
  out.plow += (q.plow - out.plow) * t; out.bite += (q.bite - out.bite) * t; out.roll += (q.roll - out.roll) * t; out.loose += (q.loose - out.loose) * t; out.street += (q.street - out.street) * t; if (t > 0.5) out.kind = k;
}

export function setSurface(out: GroundSample, i: number): void {
  const s = SURFACES[i];
  out.mu = s.mu; out.residual = s.residual; out.latPeak = s.latPeak; out.longPeak = s.longPeak;
  out.plow = s.plow; out.bite = s.bite; out.roll = s.roll; out.loose = s.loose; out.street = s.street; out.kind = i;
}

/** Blend two surfaces, t = 0 gives a, t = 1 gives b. */
export function mixSurface(out: GroundSample, a: number, b: number, t: number): void {
  const p = SURFACES[a], q = SURFACES[b], u = 1 - t;
  out.mu = p.mu * u + q.mu * t; out.residual = p.residual * u + q.residual * t;
  out.latPeak = p.latPeak * u + q.latPeak * t; out.longPeak = p.longPeak * u + q.longPeak * t;
  out.plow = p.plow * u + q.plow * t; out.bite = p.bite * u + q.bite * t; out.roll = p.roll * u + q.roll * t;
  out.loose = p.loose * u + q.loose * t; out.street = p.street * u + q.street * t; out.kind = t > 0.5 ? b : a;
}

function hash(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 2 - 1;
}

/** Smooth value noise in [-1, 1]. */
export function noise2(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/** Road micro relief: broad unevenness plus small stones. Amplitude 1. */
export function roadRoughness(x: number, z: number): number {
  return 0.62 * noise2(x * 0.55, z * 0.55) + 0.28 * noise2(x * 1.7 + 31.7, z * 1.7 - 12.3) + 0.14 * noise2(x * 5.1 - 7.9, z * 5.1 + 3.1);
}

/** Test ground: a flat plane of one surface with optional roughness and a height function. */
export class TestGround implements Ground {
  constructor(public surface = 0, public roughScale = 0, public shape: (x: number, z: number) => number = () => 0,
    public surfaceAt?: (x: number, z: number) => number) {}
  height(x: number, z: number): number {
    const r = this.roughScale ? roadRoughness(x, z) * SURFACES[this.surface].rough * 2.5 * this.roughScale : 0;
    return this.shape(x, z) + r;
  }
  sample(x: number, z: number, out: GroundSample, _pressed?: boolean, height?: number): void {
    const e = 0.15;
    out.height = height ?? this.height(x, z);
    const dx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e);
    const dz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
    const l = 1 / Math.sqrt(1 + dx * dx + dz * dz);
    out.nx = -dx * l; out.ny = l; out.nz = -dz * l;
    setSurface(out, this.surfaceAt ? this.surfaceAt(x, z) : this.surface);
  }
}
