import { addSurface, type Ground, type GroundSample, KIND, makeSample, mixSurface, roadRoughness, setSurface, SURFACES } from '../physics/surface.ts';
import { findLanes, type Lane, LaneMap, YARD } from './lanes.ts';
import { type Alps, baseHeight, type LandName, setTerrain, type StageData, vnoise, WORLD } from './layout.ts';

/** What drivers, cameras, limits and signs need to know about a road: everything along the way it is driven, whichever way round. */
export interface Way {
  /** Metres. */ readonly n: number; readonly data: Pick<StageData, 'seed' | 'notes' | 'startS' | 'finishS' | 'origin' | 'land' | 'circuit'>;
  /** Per metre: place, heading, curvature (positive turns left), width, mud, driven line and banking. */
  readonly px: ArrayLike<number>; readonly py: ArrayLike<number>; readonly pz: ArrayLike<number>; readonly hd: ArrayLike<number>; readonly kv: ArrayLike<number>; readonly w: ArrayLike<number>; readonly mud: ArrayLike<number>; readonly line: ArrayLike<number>;
  at(a: ArrayLike<number>, s: number): number; project(x: number, z: number, out: RoadPoint): boolean; place(s: number, d: number): { x: number; z: number; yaw: number; y: number }; shape(x: number, z: number): number;
  /** Grip along the driven line against dry tarmac under rally tyres, missing in the forests. `street`: with street tyres. */ grip?(street?: boolean): Float32Array;
}

export interface RoadPoint { s: number; d: number; i: number; dist: number }

/** Built once per worker. The worker with the last job hands its tables to the driving thread. */
export interface RoadGrid { near: Int16Array | Int32Array; around: Float32Array }

/** How much of a snow bank stays under a wheel: it sinks in instead of driving up as on a ramp. */
const PRESSED = 0.28;
/** What lies on a place of the mountain road: each 0-1, snow on top of ice. */
export interface Cover { ice: number; snow: number }
/** Metres from the edge of the tarmac to the middle of the snow bank, and to where walls stand and rock begins. */
export const BANK = 1.25, WALL = 1.75;
/** Depth of the gutter beside the pass. */ const GUTTER = 0.11;
/**
 * How the ground of each land feels, on top of the common table of surfaces: roughness of the road and of what lies beside it (m), depth of the wheel lines, height of the snow banks, and factors on grip, ploughing and
 * rolling resistance of the road. Greek roads are broken stone: they shake, they hold less and they brake. In Sweden everybody drives on long studs.
 */
const FEEL: Record<Exclude<LandName, 'forest'>, { road: number; beside: number; rut: number; bank: [number, number]; mu: number; plow: number; roll: number }> = {
  alps: { road: 0.0055, beside: 0.045, rut: 0, bank: [0.62, 0.24], mu: 1, plow: 1, roll: 1 },
  touge: { road: 0.0035, beside: 0.040, rut: 0, bank: [0, 0], mu: 1, plow: 1, roll: 1 },
  hellas: { road: 0.0165, beside: 0.065, rut: 0.050, bank: [0, 0], mu: 0.925, plow: 1.35, roll: 1.55 },
  midvinter: { road: 0.0085, beside: 0.040, rut: 0.022, bank: [0.72, 0.26], mu: 1.20, plow: 1, roll: 1 },
};

const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The tyres ask for the ground several hundred times per step of the physics, so everything below is written without powers and without functions made anew on every call
/** v as long as it is small, l at most. */ const soft = (v: number, l: number): number => { const q = v / (l + 1e-6); return q <= 0 ? 0 : l * (q / Math.cbrt(1 + q * q * q)); };
/** A smooth dent of depth 1, `w` its width squared. */ const dent = (x: number, w: number): number => Math.exp(-(x * x) / w);
const flatDent = (x: number): number => { const q = x * x; return Math.exp(-(q * q)); };
/** Patches of snow: share of the area -> threshold in the noise. Traffic keeps the wheel lines a little clearer as long as the ice is broken up. */
const patch = (x: number, z: number, share: number, seed: number, clear: number, track: number): number => share <= 0.004 ? 0 : share >= 0.996 ? 1 : sstep(-0.07, 0.07, vnoise(x / 6.2, z / 6.2, seed) * 0.66 + vnoise(x / 2.3, z / 2.3, seed + 1) * 0.40 - (0.5 - share) * 1.06 - clear * track * 4 * share * (1 - share));

/**
 * The stage as one height and surface function. Physics, terrain rendering, plant
 * placement and tests all call this, so what is drawn is what the tyres feel.
 */
export class Stage implements Ground, Way {
  readonly n: number;
  readonly half = WORLD / 2;
  /** Nearest centreline sample per 2 m cell, -1 when farther than the corridor. */
  private near: RoadGrid['near'];
  private cells = WORLD / 2;
  readonly corridor = 74;
  /** Height of the road seen from any point beside it, on the same cells. Between two legs of a hairpin it passes smoothly from one to the other. */
  private around: Float32Array;
  /** Lateral offset of the driven line and road banking per sample. */
  readonly line: Float32Array; readonly bank: Float32Array;
  readonly px: Float64Array; readonly pz: Float64Array; readonly py: Float64Array; readonly hd: Float64Array; readonly kv: Float64Array; readonly w: Float64Array; readonly mud: Float64Array; /** Sine and cosine of the heading: asked for a hundred thousand times a second. */ private hs: Float64Array; private hc: Float64Array;
  private rp: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 };

  /** Which land this is, and how its ground feels. */ readonly land: LandName; private touch: typeof FEEL['alps'];
  /** Hills shaped around the road, null in the forests, with values per metre: ice, snow, height of the banks, rock or drop and how far out they reach (left, right). */
  readonly alps: Alps | null; readonly ice: Float64Array; readonly snow: Float64Array; readonly banks: [Float64Array, Float64Array]; private rise: [Float64Array, Float64Array]; private span: [Float64Array, Float64Array];

  /** Side roads, only in the forests. */ readonly lanes: Lane[] = []; private side: LaneMap | null = null;
  constructor(public data: StageData, grid?: RoadGrid) {
    const A = this.alps = data.alps ?? null; this.land = data.land ?? (A ? 'alps' : 'forest'); this.touch = FEEL[this.land === 'forest' ? 'alps' : this.land]; const none = new Float64Array(0); setTerrain(data.origin, A?.hills); const n = this.n = data.x.length;
    this.px = Float64Array.from(data.x); this.pz = Float64Array.from(data.z); this.py = Float64Array.from(data.y);
    this.hd = Float64Array.from(data.heading); this.hs = this.hd.map(Math.sin); this.hc = this.hd.map(Math.cos); this.kv = Float64Array.from(data.curv); this.w = Float64Array.from(data.width); this.mud = Float64Array.from(data.mud);
    const tables = grid ?? this.buildGrid(); this.near = tables.near; this.around = tables.around;
    if (A) this.grip = street => this.winter(street); this.ice = Float64Array.from(A?.ice ?? none); this.snow = Float64Array.from(A?.snow ?? none); this.rise = [Float64Array.from(A?.rise[0] ?? none), Float64Array.from(A?.rise[1] ?? none)]; this.span = [Float64Array.from(A?.span[0] ?? none), Float64Array.from(A?.span[1] ?? none)]; this.banks = [none, none];
    if (A) { this.lumpAt = new Int16Array(n).fill(-1); (A.lumps ?? []).forEach(([s, , l], k) => this.lumpAt.fill(k, Math.max(0, Math.floor(s - l * 1.35)), Math.min(n, Math.ceil(s + l * 1.35) + 1))); }
    if (data.circuit) this.gutter = [new Float32Array(n), new Float32Array(n)];
    else if (this.land === 'touge') for (const k of [0, 1] as const) this.gutter[k] = Float32Array.from({ length: n }, (_, i) => { let far = 9; for (const e of A!.edges) if ((e.side > 0 ? 0 : 1) === k && e.kind === 'rail') far = Math.min(far, Math.max(0, e.from - i, i - e.to)); return sstep(0, 4, far); }); // it rises to the road over a few metres before a rail, a wheel in it must not hit a step
    if (A) for (const k of [0, 1]) { const b = new Float64Array(n); for (const e of A.edges) if (e.kind === 'bank' && (e.side > 0 ? 0 : 1) === k) for (let i = Math.max(0, Math.round(e.from)); i <= Math.min(n - 1, e.to); i++) b[i] = this.touch.bank[0] + this.touch.bank[1] * vnoise(i / 17, k * 5 + 0.5, 35); this.banks[k as 0 | 1] = this.smooth(b, 3); }
    // Driven line: cut towards the inside of corners, smoothly
    const raw = new Float64Array(n); for (let i = 0; i < n; i++) raw[i] = Math.max(-1, Math.min(1, this.kv[i] * 48)) * (this.w[i] / 2 - (this.land === 'touge' ? 2.25 : 1.75)); /* rails stand close on the pass, nobody cuts across the white line there */
    this.line = Float32Array.from(this.smooth(raw, 16)); this.bank = Float32Array.from(data.bank ?? this.smooth(this.kv.map(k => Math.max(-0.055, Math.min(0.055, k * 1.7))), 10));
    if (!A) { this.lanes = findLanes(this, (x, z) => this.shape(x, z)); this.side = new LaneMap(this.lanes); }
  }
  /** Transfer only after the worker's last job, since it can no longer use this stage afterwards. */
  roadGrid(): RoadGrid { return { near: this.near, around: this.around }; }
  private buildGrid(): RoadGrid {
    const { n, cells, half, corridor } = this, size = cells * cells;
    // -1 marks empty cells. Keep support for stages over 32 km long.
    const near = (n <= 32768 ? new Int16Array(size) : new Int32Array(size)).fill(-1);
    const around = new Float32Array(size), sum = new Float32Array(size), best = new Float32Array(size).fill(1e9);
    const radius2 = corridor * corridor, wide = 47 * 47;
    for (let i = 0; i < n; i += 2) {
      const px = this.px[i], pz = this.pz[i], py = this.py[i];
      // Clip rows to the corridor disk, rounding outwards. Keep the exact distance checks and
      // accumulation order below so hairpins, ties and the physics stay identical.
      const last = Math.min(cells - 1, Math.ceil((pz + half - 1 + corridor) / 2));
      for (let z = Math.max(0, Math.floor((pz + half - 1 - corridor) / 2)); z <= last; z++) {
        const wz = z * 2 + 1 - half - pz, dz2 = wz * wz;
        if (dz2 >= radius2) continue;
        const span = Math.sqrt(radius2 - dz2), row = z * cells;
        const end = Math.min(cells - 1, Math.ceil((px + half - 1 + span) / 2));
        for (let x = Math.max(0, Math.floor((px + half - 1 - span) / 2)); x <= end; x++) {
          const wx = x * 2 + 1 - half - px, q = wx * wx + dz2, k = row + x;
          if (q < best[k] && q < radius2) { best[k] = q; near[k] = i; }
          if (q < wide) { const u = Math.exp(-Math.sqrt(q) / 4); sum[k] += u; around[k] += u * py; }
        }
      }
    }
    for (let k = 0; k < size; k++) if (sum[k] > 0) around[k] /= sum[k];
    return { near, around };
  }
  /** Grip along the driven line against dry tarmac, for the simulated drivers: the worse of the two wheel lines. */
  grip?(street?: boolean): Float32Array;
  private winter(street = false): Float32Array { const g = new Float32Array(this.n).fill(1), q = makeSample(), dry = SURFACES[KIND.asphalt].mu; for (let i = 2; i < this.n - 2; i++) { let m = 9; for (const o of [-0.75, 0.75]) { const c = this.place(i, this.line[i] + o); if (!this.project(c.x, c.z, this.tmp)) continue; this.feel(this.tmp, c.x, c.z, q); m = Math.min(m, q.mu * (street ? q.street : 1)); } g[i] = Math.min(street ? 9 : 1, m / dry); } return g; }
  private smooth(a: ArrayLike<number>, w: number): Float64Array {
    let s = Float64Array.from(a);
    for (let p = 0; p < 3; p++) { const o = new Float64Array(s.length); for (let i = 0; i < s.length; i++) { let q = 0, c = 0; for (let k = -w; k <= w; k++) if (s[i + k] !== undefined) { q += s[i + k]; c++; } o[i] = q / c; } s = o; }
    return s;
  }

  /** Project onto the centreline. d is positive to the left of the driving direction. Returns false far from the road. */
  project(x: number, z: number, out: RoadPoint): boolean {
    const cx = Math.floor((x + this.half) / 2), cz = Math.floor((z + this.half) / 2);
    if (cx < 0 || cz < 0 || cx >= this.cells || cz >= this.cells) return false;
    let i = this.near[cz * this.cells + cx]; if (i < 0) return false;
    let u = 0, d = 0, was = -1;
    for (let k = 0; k < 3; k++) {
      const sh = this.hs[i], ch = this.hc[i], dx = x - this.px[i], dz = z - this.pz[i];
      u = dx * sh + dz * ch; d = dx * ch - dz * sh; // left of +Z is +X
      const den = 1 - this.kv[i] * d; u = den > 0.2 ? u / den : u;
      let j = i + Math.round(u);
      if (this.data.circuit) {
        if (j < 0) j += this.n - 1;
        if (j >= this.n) j -= this.n - 1;
      } else j = Math.max(0, Math.min(this.n - 1, j));
      if (j === i || j === was) break; was = i; i = j; // half way between two metres each of them points to the other: stay, or index and offset belong to different ones
    }
    u = Math.max(-0.5, Math.min(0.5, u));
    // Parabolic correction keeps d continuous between samples
    out.i = i; out.s = i + u; out.d = d - 0.5 * this.kv[i] * u * u; out.dist = Math.abs(out.d);
    if (this.data.circuit) {
      // The grid can pick either endpoint of the same straight. Only the
      // along-track coordinate wraps. A car on the stripe is still on tarmac.
      if (out.s < 0) out.s += this.n - 1;
      if (out.s >= this.n - 1) out.s -= this.n - 1;
    } else if (i === 0 || i === this.n - 1) { const e = Math.hypot(x - this.px[i], z - this.pz[i]); out.dist = Math.max(out.dist, e); }
    return true;
  }

  /** Metre of the road and how far on to the next, for several looks into its tables at one place. The same arithmetic as `at`. */
  private i0 = 0; private t0 = 0; private look(s: number): void { const i = this.i0 = Math.max(0, Math.min(this.n - 2, Math.floor(s))); this.t0 = Math.max(0, Math.min(1, s - i)); }
  private here(a: ArrayLike<number>): number { const i = this.i0; return a[i] + (a[i + 1] - a[i]) * this.t0; }
  at(a: ArrayLike<number>, s: number): number { const i = Math.max(0, Math.min(this.n - 2, Math.floor(s))), t = Math.max(0, Math.min(1, s - i)); return a[i] + (a[i + 1] - a[i]) * t; }
  /** Smooth centreline height (cubic B-spline). */
  roadY(s: number): number {
    const i = Math.max(1, Math.min(this.n - 3, Math.floor(s))), t = Math.max(0, Math.min(1, s - i)), y = this.py;
    const u = 1 - t, q = t * t, k = q * t, a = u * u * u / 6, b = (3 * k - 6 * q + 4) / 6, c = (-3 * k + 3 * q + 3 * t + 1) / 6, d = k / 6;
    return y[i - 1] * a + y[i] * b + y[i + 1] * c + y[i + 2] * d;
  }

  private aroundAt(x: number, z: number): number {
    const u = (x + this.half - 1) / 2, v = (z + this.half - 1) / 2, a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b, k = b * this.cells + a, A = this.around, n = this.cells;
    return (A[k] * (1 - s) + A[k + 1] * s) * (1 - t) + (A[k + n] * (1 - s) + A[k + n + 1] * s) * t;
  }

  /** Visible ground shape without fine roughness. */
  shape(x: number, z: number): number {
    return this.project(x, z, this.rp) ? this.projectedShape(this.rp, x, z) : baseHeight(x, z);
  }
  /** Raster workers already know the projection at each pixel. */
  projectedShape(p: RoadPoint, x: number, z: number): number {
    this.load = 1; return this.profile(p, x, z);
  }
  /** Where a concrete gutter runs beside the road, and how deep of its full depth, 0-1: on the side of the mountain, only on the pass. */ readonly gutter: [Float32Array, Float32Array] = [new Float32Array(0), new Float32Array(0)];
  /** Mountain: smooth tarmac, a snow bank or a wall, then rock upwards or a drop. */
  private alpine(p: RoadPoint, x: number, z: number): number {
    this.look(p.s); const w = this.here(this.w) / 2, yr = this.roadY(p.s), d = p.d, ad = p.dist, side = d >= 0 ? 0 : 1, bank = this.here(this.bank), dc = Math.min(w + 0.6, ad), e = ad - w;
    let h = yr - 0.009 * dc * dc * (1 - 0.7 * sstep(0, 0.045, Math.abs(bank))) /* the crown flattens where the road begins to lean, little by little: on tarmac one feels a centimetre */ - bank * Math.max(-w - 0.6, Math.min(w + 0.6, d)); const rut = this.touch.rut;
    // Wheel lines and what they push aside, on gravel and in snow. The mountain and the pass are smooth
    if (rut > 0 && e < 0.8) { const x0 = d - this.here(this.line) - 0.10 * vnoise(p.s / 9, 1.5, 21), on = 1 - sstep(-0.4, 0.3, e); h += on * (-rut * (dent(x0 - 0.77, 0.11) + dent(x0 + 0.77, 0.11)) + rut * 0.35 * dent(x0, 0.09)) + (this.land === 'hellas' ? 0.075 * dent(e - 0.05, 0.07) * (0.6 + 0.6 * vnoise(p.s / 5, side * 3.3, 22)) : 0); }
    if (e <= 0) return h; h -= 0.03 * sstep(0, 0.12, e) + 0.045 * Math.min(e, WALL); if (this.gutter[side][p.i] >= 0) h -= GUTTER * this.here(this.gutter[side]) * dent(e - 0.34, 0.030);
    const b = this.here(this.banks[side]); if (b > 0.01) h += b * this.load * Math.exp(-((e - BANK) / 0.42 * ((e - BANK) / 0.42)) * (e > BANK ? 0.45 : 1)) * (1 + 0.35 * vnoise(x / 0.8, z / 0.8, 36)); if (e <= WALL) return h;
    const F = this.here(this.span[side]), A = this.here(this.rise[side]), reach = e - WALL, t = sstep(0.4 * F, F, reach), own = 1 - sstep(0.5, 8, reach), nat = baseHeight(x, z), ys = t < 1 ? yr + (this.aroundAt(x, z) - yr) * (1 - own) : nat, diff = nat - ys;
    let slope = diff > 0 ? soft(diff, reach * 0.62) : -soft(-diff, reach * 0.55); slope += (diff - slope) * t; const fade = 1 - sstep(0.35 * F, F, reach);
    // Rock stands up at more than 60 degrees and is broken into ledges; a drop falls away at 43
    const cut = A > 0 ? soft(A * (1 + 0.30 * vnoise(x / 6, z / 6, 37)), reach * (this.land === 'touge' ? 1.6 : 2.0)) + Math.min(1, A / 3) * sstep(0.2, 1.4, reach) * (0.40 * vnoise(x / 2.3, z / 2.3, 38) + 0.18 * vnoise(x / 0.9, z / 0.9, 39)) : -soft(-A, reach * 0.93);
    return ys + (h - yr) * own + slope + cut * fade + sstep(0.4, 3, reach) * (0.10 * vnoise(x / 2.1, z / 2.1, 25) + 0.05 * vnoise(x / 0.9, z / 0.9, 26)) * (0.3 + 0.7 * Math.min(1, F / 20));
  }
  /** Which patch of ice lies at a metre of the road, -1 for none. */ private lumpAt = new Int16Array(0);
  /** Is there a slope of rock right beside the road, 0-1? */ edgeRise(p: RoadPoint): number { return this.alps ? sstep(0.8, 1.8, this.at(this.rise[p.d >= 0 ? 0 : 1], p.s)) : 0; }
  /** Ice and snow on the road at a place. What the tyres feel is what the picture shows, down to half a metre. */
  cover(p: RoadPoint, x: number, z: number, out: Cover): void {
    const k = this.lumpAt[p.i]; if (k >= 0) { const [s, d, l, w] = this.alps!.lumps![k]; out.ice = 1 - sstep(0.80, 1.0, Math.hypot((p.s - s) / l, (p.d - d) / w) + 0.24 * vnoise(x / 1.5, z / 1.5, 71) + 0.10 * vnoise(x / 0.6, z / 0.6, 72)); } else out.ice = 0;
    const N = this.at(this.snow, p.s); if (N <= 0.004) { out.snow = 0; return; } const lane = Math.abs(p.d - this.at(this.line, p.s)), track = flatDent((lane - 0.8) / 0.45);
    out.snow = patch(x, z, N, 73, 0.05, track);
  }
  /** How white the ground beside the road is, 0-1: patches below the snow line, everything above it. */
  white(x: number, z: number, y: number): number { const A = this.alps!; if (A.snowline > 9e3) return 0; if (A.snowline < -9e3) return 1; return sstep(-0.10, 0.12, (y - A.snowline) / 90 + 0.75 * vnoise(x / 24, z / 24, 75) + 0.35 * vnoise(x / 5, z / 5, 76)); }
  private cov: Cover = { ice: 0, snow: 0 };
  private feel(p: RoadPoint, x: number, z: number, out: GroundSample): void {
    const w = this.at(this.w, p.s) / 2, e = p.dist - w, c = this.cov, T = this.touch; if (e < 0.1) {
      if (this.land === 'hellas') { mixSurface(out, KIND.packed, KIND.loose, 1 - 0.9 * this.packed(p)); out.loose = Math.min(1, out.loose + 0.2); } else if (this.land === 'midvinter') setSurface(out, KIND.snow); else { this.cover(p, x, z, c); mixSurface(out, KIND.asphalt, KIND.ice, c.ice); addSurface(out, KIND.snow, c.snow); }
      out.mu *= T.mu; out.plow *= T.plow; out.roll *= T.roll; return;
    }
    if (this.gutter[p.d >= 0 ? 0 : 1][p.i] > 0.3 && e < 0.62) { setSurface(out, KIND.asphalt); return; }
    if (this.land === 'hellas') { mixSurface(out, KIND.loose, KIND.grass, sstep(0.8, 2.6, e)); addSurface(out, KIND.rock, this.at(this.rise[p.d >= 0 ? 0 : 1], p.s) > 1.2 ? sstep(WALL, WALL + 0.3, e) * (1 - sstep(6, 10, e)) : 0); out.mu *= T.mu; out.plow *= T.plow; out.roll *= T.roll; /* no better beside the road than on it */ return; }
    const side = p.d >= 0 ? 0 : 1, bank = this.at(this.banks[side], p.s), A = this.at(this.rise[side], p.s), deep = Math.max(sstep(0.05, 0.3, bank) * (1 - sstep(BANK + 0.5, BANK + 1.2, e)), this.white(x, z, out.height), this.at(this.snow, p.s) * sstep(0, 0.6, e)); setSurface(out, this.land === 'touge' && !this.data.circuit && e > 2.5 ? KIND.forest : KIND.grass); addSurface(out, KIND.deep, deep); addSurface(out, KIND.rock, A > 1.2 ? sstep(WALL, WALL + 0.3, e) * (1 - sstep(6, 10, e)) : 0);
  }
  private profile(p: RoadPoint, x: number, z: number): number {
    if (this.data.circuit) {
      // A paved cross-section with a smooth run-off, no mountain crown or
      // ditch. The pit apron stays level as far as the back of the stands.
      this.look(p.s);
      const verge = this.here(this.w) / 2 + 1;
      const road = this.roadY(p.s) - this.here(this.bank) * Math.max(-verge, Math.min(verge, p.d));
      const pits = 1 - sstep(90, 150, Math.min(p.s, this.n - 1 - p.s));
      const blend = sstep(12 + pits * 13, 37, p.dist);
      return blend === 0 ? road : road + (baseHeight(x, z) - road) * blend;
    }
    if (this.alps) return this.alpine(p, x, z);
    this.look(p.s); const w = this.here(this.w) / 2, yr = this.roadY(p.s), d = p.d, ad = p.dist, side = Math.sign(d);
    const bank = this.here(this.bank);
    // Carriageway: crown, wheel ruts, loose ridge in the middle and berms at the edge. Positive curvature turns left, so the left side drops.
    const line = this.here(this.line), md = this.here(this.mud);
    const wob = 0.10 * vnoise(p.s / 9, 1.5, 21);
    // The crown ends with the road. Without the limit it went on falling with the square of the distance, 19 m by 40 m out
    const dc = Math.min(w + 0.6, ad); let h = yr - 0.012 * dc * dc * (Math.abs(bank) > 0.02 ? 0.3 : 1) - bank * Math.max(-w - 0.6, Math.min(w + 0.6, d));
    const on = 1 - sstep(w - 0.4, w + 0.35, ad);
    h -= on * (0.032 + 0.05 * md) * (dent(d - (line + 0.77 + wob), 0.11) + dent(d - (line - 0.77 + wob), 0.11));
    h += on * 0.012 * dent(d - line - wob, 0.09);
    if (Math.abs(ad - w - 0.05) < 0.75) h += 0.062 * dent(ad - w - 0.05, 0.07) * (0.6 + 0.6 * vnoise(p.s / 5, side * 3.3, 22));
    if (ad <= w + 0.25) return md > 0.01 ? h + on * md * 0.03 * vnoise(x / 1.3, z / 1.3, 27) : h;
    // Ditch, then a cut or fill slope up to the natural ground
    const e = ad - w - 0.25;
    const ditchDepth = 0.27 + 0.20 * vnoise(p.s / 38, side * 7.7, 23);
    const ditch = -Math.max(0, ditchDepth) * dent(e - 1.15, 0.5);
    // Away from the edge everything depends on the place alone, not on which part of the road happens to be nearest
    const nat = baseHeight(x, z), reach = Math.max(0, e - 1.25), t = sstep(12, 34, reach), own = 1 - sstep(0.5, 8, reach), ys = t < 1 ? yr + (this.aroundAt(x, z) - yr) * (1 - own) : nat, diff = nat - ys;
    const up = reach * (0.56 + 0.17 * vnoise(x / 26, z / 26, 24)), dn = -reach * 0.5;
    let slope = diff > 0 ? soft(diff, up) : -soft(-diff, -dn);
    // By 34 m out the ground is purely natural, so two parts of the stage that pass each other (78 m apart at least) meet without a seam
    slope += (diff - slope) * t; h = ys + (h - yr) * own;
    const rough = sstep(0.4, 4, e) * (1 - sstep(50, 64, reach)) * (0.10 * vnoise(x / 2.1, z / 2.1, 25) + 0.05 * vnoise(x / 0.9, z / 0.9, 26));
    return this.side ? this.branch(h + ditch + slope + rough, e, x, z) : h + ditch + slope + rough;
  }

  /** The ground where a side road crosses it: level across, two shallow wheel lines, banks up or down to the forest. The stage itself is never touched. */
  private branch(h: number, e: number, x: number, z: number): number {
    const L = this.side!; if (e <= 0 || !L.find(x, z)) return h; const m = L.edge(x, z), away = L.lane!.home ? 0 : sstep(L.lane!.n - 9, L.lane!.n - 1, L.t), b = sstep(0, 1.1, e) * (1 - sstep(0.1, 3.2 + Math.min(4, Math.abs(h - L.height()) * 1.3), m)) * (1 - away); if (b <= 0) return h;
    const rut = L.t > 4 ? Math.exp(-((Math.abs(L.d) - 0.74) ** 2) / 0.05) * 0.045 * sstep(4, 9, L.t) * (1 - sstep(-0.5, 0, m)) * (L.lane!.home ? 1 - sstep(L.lane!.n - YARD - 4, L.lane!.n - YARD, L.t) : 1) : 0, y = L.height() - rut + 0.02 * vnoise(x / 1.7, z / 1.7, 29); return h + (y - h) * b;
  }
  /** Gravel of a side road at a place, 0-1, with less in the grassy middle. */
  gravel(x: number, z: number): number { const L = this.side; if (!L || !L.find(x, z)) return 0; const l = L.lane!, m = L.edge(x, z) + 0.45 * vnoise(x / 1.3, z / 1.3, 64) + 0.25 * vnoise(x / 0.6, z / 0.6, 65), fade = l.home ? 1 : 1 - sstep(l.n - 12, l.n - 2, L.t), yard = l.home && L.t > l.n - YARD ? sstep(l.n - YARD, l.n - 3, L.t) : 0, mid = sstep(6, 12, L.t) * Math.exp(-((L.d / 0.42) ** 2)) * (1 - yard); return (1 - sstep(-0.35, 0.25, m)) * fade * (1 - 0.72 * mid) * (1 - 0.35 * yard * (0.5 + 0.5 * vnoise(x / 3, z / 3, 66))); }
  /** Metres from the edge of the nearest side road, negative on it, 99 where there is none. */
  laneRoom(x: number, z: number): number { const L = this.side; return L && L.find(x, z) ? L.t > L.lane!.n && !L.lane!.home ? 9 : L.edge(x, z) : 99; }

  /** Height felt by the tyres: shape plus roughness that is too small to model as geometry. */
  height(x: number, z: number, pressed = false): number {
    this.load = pressed ? PRESSED : 1; const p = this.rp;
    if (!this.project(x, z, p)) return baseHeight(x, z) + 0.05 * roadRoughness(x, z);
    const h = this.profile(p, x, z), w = this.here(this.w) / 2, off = sstep(w, w + 1, p.dist); if (this.alps) { const T = this.touch, r = roadRoughness(x, z) * (T.road + (this.land === 'alps' ? 0.006 * this.here(this.snow) : 0) + (T.beside) * off); if (this.land !== 'hellas') return h + r;
      // Broken stone sticks out of the Greek road, and braking has torn it up before every corner
      const k = Math.abs(this.here(this.kv)); return h + r + (1 - off) * (0.016 * Math.max(0, vnoise(x / 0.55, z / 0.55, 77) - 0.35) + (k < 0.002 ? 0 : Math.min(0.014, k * 0.5) * Math.sin(p.s * 2 * Math.PI / 0.85 + 1.5 * Math.sin(p.s * 0.21)) * dent(p.d - this.here(this.line), 1.6))); }
    const md = this.here(this.mud), k = Math.abs(this.here(this.kv));
    // Braking and power bumps grow in and around tighter corners.
    const wash = k < 0.002 || off >= 1 ? 0 : (1 - off) * Math.min(0.011, k * 0.42) * Math.sin(p.s * 2 * Math.PI / 0.85 + 1.5 * Math.sin(p.s * 0.21)) * dent(p.d - this.here(this.line), 1.6);
    return h + roadRoughness(x, z) * ((0.011 + 0.012 * md) * (1 - off) + 0.055 * off) + wash;
  }

  private tmp: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; /** Share of a snow bank's height that is left, see PRESSED. */ private load = 1;
  sample(x: number, z: number, out: GroundSample, pressed = false, height?: number): void {
    const e = 0.14, h = height ?? this.height(x, z, pressed);
    const dx = (this.height(x + e, z, pressed) - this.height(x - e, z, pressed)) / (2 * e), dz = (this.height(x, z + e, pressed) - this.height(x, z - e, pressed)) / (2 * e);
    const l = 1 / Math.sqrt(1 + dx * dx + dz * dz);
    out.height = h; out.nx = -dx * l; out.ny = l; out.nz = -dz * l;
    const p = this.tmp;
    if (!this.project(x, z, p)) { setSurface(out, !this.alps ? 4 : this.land === 'hellas' ? KIND.grass : this.land === 'touge' ? KIND.forest : KIND.deep); return; } if (this.alps) { this.feel(p, x, z, out); return; }
    const w = this.at(this.w, p.s) / 2, md = this.at(this.mud, p.s);
    if (p.dist < w + 0.2) {
      const t = 1 - this.packed(p);
      mixSurface(out, 0, 1, t);
      if (md > 0.02) { const m = SURFACES[2]; const u = Math.min(1, md); out.mu += (m.mu - out.mu) * u; out.plow += (m.plow - out.plow) * u; out.bite += (m.bite - out.bite) * u; out.roll += (m.roll - out.roll) * u; out.loose += (m.loose - out.loose) * u; out.street += (m.street - out.street) * u; out.latPeak += (m.latPeak - out.latPeak) * u; out.longPeak += (m.longPeak - out.longPeak) * u; if (u > 0.5) out.kind = 2; }
    } else { const g = this.side ? this.gravel(x, z) : 0; if (g > 0.3) mixSurface(out, 0, 1, 0.6); else mixSurface(out, 3, 4, sstep(w + 2.5, w + 6, p.dist)); }
  }
  /** 1 on the swept wheel lines, 0 on loose stone. */
  packed(p: RoadPoint): number {
    const line = this.at(this.line, p.s), wob = 0.10 * vnoise(p.s / 9, 1.5, 21), a = (p.d - (line + 0.80 + wob)) / 0.52, b = (p.d - (line - 0.80 + wob)) / 0.52;
    return Math.min(1, flatDent(a) + flatDent(b) + 0.35 * flatDent((p.d - line) / 1.5));
  }

  /** World position at distance s and lateral offset d. */
  place(s: number, d: number): { x: number; z: number; yaw: number; y: number } {
    if (this.data.circuit && (s < 0 || s > this.n - 1)) s = (s % (this.n - 1) + this.n - 1) % (this.n - 1);
    const yaw = this.at(this.hd, s), x = this.at(this.px, s) + Math.cos(yaw) * d, z = this.at(this.pz, s) - Math.sin(yaw) * d;
    return { x, z, yaw, y: this.shape(x, z) };
  }
}
