import { type Ground, type GroundSample, mixSurface, roadRoughness, setSurface, SURFACES } from '../physics/surface.ts';
import { baseHeight, setTerrain, type StageData, vnoise, WORLD } from './layout.ts';

/** What drivers, cameras, limits and signs need to know about a road: everything along the way it is driven, whichever way round. */
export interface Way {
  /** Metres. */ readonly n: number; readonly data: Pick<StageData, 'seed' | 'notes' | 'startS' | 'finishS' | 'origin'>;
  /** Per metre: place, heading, curvature (positive turns left), width, mud, driven line and banking. */
  readonly px: ArrayLike<number>; readonly py: ArrayLike<number>; readonly pz: ArrayLike<number>; readonly hd: ArrayLike<number>; readonly kv: ArrayLike<number>; readonly w: ArrayLike<number>; readonly mud: ArrayLike<number>; readonly line: ArrayLike<number>;
  at(a: ArrayLike<number>, s: number): number; project(x: number, z: number, out: RoadPoint): boolean; place(s: number, d: number): { x: number; z: number; yaw: number; y: number }; shape(x: number, z: number): number;
}

export interface RoadPoint { s: number; d: number; i: number; dist: number }

const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * The stage as one height and surface function. Physics, terrain rendering, plant
 * placement and tests all call this, so what is drawn is what the tyres feel.
 */
export class Stage implements Ground, Way {
  readonly n: number;
  readonly half = WORLD / 2;
  /** Nearest centreline sample per 2 m cell, -1 when farther than the corridor. */
  private near: Int32Array;
  private cells = WORLD / 2;
  readonly corridor = 74;
  /** Height of the road seen from any point beside it, on the same cells. Between two legs of a hairpin it passes smoothly from one to the other. */
  private around: Float32Array;
  /** Lateral offset of the driven line and road banking per sample. */
  readonly line: Float32Array; readonly bank: Float32Array;
  readonly px: Float64Array; readonly pz: Float64Array; readonly py: Float64Array; readonly hd: Float64Array; readonly kv: Float64Array; readonly w: Float64Array; readonly mud: Float64Array;
  private rp: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 };

  constructor(public data: StageData) {
    setTerrain(data.origin); const n = this.n = data.x.length;
    this.px = Float64Array.from(data.x); this.pz = Float64Array.from(data.z); this.py = Float64Array.from(data.y);
    this.hd = Float64Array.from(data.heading); this.kv = Float64Array.from(data.curv); this.w = Float64Array.from(data.width); this.mud = Float64Array.from(data.mud);
    this.near = new Int32Array(this.cells * this.cells).fill(-1);
    const sum = new Float32Array(this.near.length), wide = 47 * 47; this.around = new Float32Array(this.near.length);
    const best = new Float32Array(this.near.length).fill(1e9), r = Math.ceil(this.corridor / 2) + 1;
    for (let i = 0; i < n; i += 2) {
      const cx = Math.floor((this.px[i] + this.half) / 2), cz = Math.floor((this.pz[i] + this.half) / 2);
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
        const x = cx + a, z = cz + b; if (x < 0 || z < 0 || x >= this.cells || z >= this.cells) continue;
        const wx = x * 2 + 1 - this.half - this.px[i], wz = z * 2 + 1 - this.half - this.pz[i], q = wx * wx + wz * wz, k = z * this.cells + x;
        if (q < best[k] && q < this.corridor * this.corridor) { best[k] = q; this.near[k] = i; }
        if (q < wide) { const u = Math.exp(-Math.sqrt(q) / 4); sum[k] += u; this.around[k] += u * this.py[i]; }
      }
    }
    for (let k = 0; k < sum.length; k++) if (sum[k] > 0) this.around[k] /= sum[k];
    // Driven line: cut towards the inside of corners, smoothly
    const raw = new Float64Array(n); for (let i = 0; i < n; i++) raw[i] = Math.max(-1, Math.min(1, this.kv[i] * 48)) * (this.w[i] / 2 - 1.75);
    this.line = Float32Array.from(this.smooth(raw, 16)); this.bank = Float32Array.from(this.smooth(this.kv.map(k => Math.max(-0.055, Math.min(0.055, k * 1.7))), 10));
  }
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
    let u = 0, d = 0;
    for (let k = 0; k < 3; k++) {
      const sh = Math.sin(this.hd[i]), ch = Math.cos(this.hd[i]), dx = x - this.px[i], dz = z - this.pz[i];
      u = dx * sh + dz * ch; d = dx * ch - dz * sh; // left of +Z is +X
      const den = 1 - this.kv[i] * d; u = den > 0.2 ? u / den : u;
      const j = Math.max(0, Math.min(this.n - 1, i + Math.round(u))); if (j === i) break; i = j;
    }
    u = Math.max(-0.5, Math.min(0.5, u));
    // Parabolic correction keeps d continuous between samples
    out.i = i; out.s = i + u; out.d = d - 0.5 * this.kv[i] * u * u; out.dist = Math.abs(out.d);
    if (i === 0 || i === this.n - 1) { const e = Math.hypot(x - this.px[i], z - this.pz[i]); out.dist = Math.max(out.dist, e); }
    return true;
  }

  at(a: ArrayLike<number>, s: number): number { const i = Math.max(0, Math.min(this.n - 2, Math.floor(s))), t = Math.max(0, Math.min(1, s - i)); return a[i] + (a[i + 1] - a[i]) * t; }
  /** Smooth centreline height (cubic B-spline). */
  roadY(s: number): number {
    const i = Math.max(1, Math.min(this.n - 3, Math.floor(s))), t = Math.max(0, Math.min(1, s - i)), y = this.py;
    const a = (1 - t) ** 3 / 6, b = (3 * t ** 3 - 6 * t * t + 4) / 6, c = (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, d = t ** 3 / 6;
    return y[i - 1] * a + y[i] * b + y[i + 1] * c + y[i + 2] * d;
  }

  private aroundAt(x: number, z: number): number {
    const u = (x + this.half - 1) / 2, v = (z + this.half - 1) / 2, a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b, k = b * this.cells + a, A = this.around, n = this.cells;
    return (A[k] * (1 - s) + A[k + 1] * s) * (1 - t) + (A[k + n] * (1 - s) + A[k + n + 1] * s) * t;
  }

  /** Visible ground shape without fine roughness. */
  shape(x: number, z: number): number {
    const p = this.rp; if (!this.project(x, z, p)) return baseHeight(x, z);
    return this.profile(p, x, z);
  }
  private profile(p: RoadPoint, x: number, z: number): number {
    const w = this.at(this.w, p.s) / 2, yr = this.roadY(p.s), d = p.d, ad = p.dist, side = Math.sign(d);
    const bank = this.at(this.bank, p.s);
    // Carriageway: crown, wheel ruts, loose ridge in the middle and berms at the edge. Positive curvature turns left, so the left side drops.
    const line = this.at(this.line, p.s), md = this.at(this.mud, p.s);
    const rut = (c: number) => Math.exp(-((d - c) ** 2) / 0.11);
    const wob = 0.10 * vnoise(p.s / 9, 1.5, 21);
    // The crown ends with the road. Without the limit it went on falling with the square of the distance, 19 m by 40 m out
    const dc = Math.min(w + 0.6, ad); let h = yr - 0.012 * dc * dc * (Math.abs(bank) > 0.02 ? 0.3 : 1) - bank * Math.max(-w - 0.6, Math.min(w + 0.6, d));
    const on = 1 - sstep(w - 0.4, w + 0.35, ad);
    h -= on * (0.032 + 0.05 * md) * (rut(line + 0.77 + wob) + rut(line - 0.77 + wob));
    h += on * 0.012 * Math.exp(-((d - line - wob) ** 2) / 0.09);
    if (Math.abs(ad - w - 0.05) < 0.75) h += 0.062 * Math.exp(-((ad - w - 0.05) ** 2) / 0.07) * (0.6 + 0.6 * vnoise(p.s / 5, side * 3.3, 22));
    if (ad <= w + 0.25) return md > 0.01 ? h + on * md * 0.03 * vnoise(x / 1.3, z / 1.3, 27) : h;
    // Ditch, then a cut or fill slope up to the natural ground
    const e = ad - w - 0.25;
    const ditchDepth = 0.27 + 0.20 * vnoise(p.s / 38, side * 7.7, 23);
    const ditch = -Math.max(0, ditchDepth) * Math.exp(-((e - 1.15) ** 2) / 0.5);
    // Away from the edge everything depends on the place alone, not on which part of the road happens to be nearest
    const nat = baseHeight(x, z), reach = Math.max(0, e - 1.25), t = sstep(12, 34, reach), own = 1 - sstep(0.5, 8, reach), ys = t < 1 ? yr + (this.aroundAt(x, z) - yr) * (1 - own) : nat, diff = nat - ys;
    const up = reach * (0.56 + 0.17 * vnoise(x / 26, z / 26, 24)), dn = -reach * 0.5;
    const soft = (v: number, l: number) => { const q = v / (l + 1e-6); return q <= 0 ? 0 : l * (q / Math.pow(1 + q * q * q, 1 / 3)); };
    let slope = diff > 0 ? soft(diff, up) : -soft(-diff, -dn);
    // By 34 m out the ground is purely natural, so two parts of the stage that pass each other (78 m apart at least) meet without a seam
    slope += (diff - slope) * t; h = ys + (h - yr) * own;
    const rough = sstep(0.4, 4, e) * (1 - sstep(50, 64, reach)) * (0.10 * vnoise(x / 2.1, z / 2.1, 25) + 0.05 * vnoise(x / 0.9, z / 0.9, 26));
    return h + ditch + slope + rough;
  }

  /** Height felt by the tyres: shape plus roughness that is too small to model as geometry. */
  height(x: number, z: number): number {
    const p = this.rp;
    if (!this.project(x, z, p)) return baseHeight(x, z) + 0.05 * roadRoughness(x, z);
    const h = this.profile(p, x, z), w = this.at(this.w, p.s) / 2, off = sstep(w, w + 1, p.dist);
    const md = this.at(this.mud, p.s), k = Math.abs(this.at(this.kv, p.s));
    // Braking and power bumps grow in and around tighter corners.
    const wash = k < 0.002 || off >= 1 ? 0 : (1 - off) * Math.min(0.011, k * 0.42) * Math.sin(p.s * 2 * Math.PI / 0.85 + 1.5 * Math.sin(p.s * 0.21)) * Math.exp(-((p.d - this.at(this.line, p.s)) ** 2) / 1.6);
    return h + roadRoughness(x, z) * ((0.011 + 0.012 * md) * (1 - off) + 0.055 * off) + wash;
  }

  private tmp: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 };
  sample(x: number, z: number, out: GroundSample): void {
    const e = 0.14, h = this.height(x, z);
    const dx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e), dz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
    const l = 1 / Math.sqrt(1 + dx * dx + dz * dz);
    out.height = h; out.nx = -dx * l; out.ny = l; out.nz = -dz * l;
    const p = this.tmp;
    if (!this.project(x, z, p)) { setSurface(out, 4); return; }
    const w = this.at(this.w, p.s) / 2, md = this.at(this.mud, p.s);
    if (p.dist < w + 0.2) {
      const t = 1 - this.packed(p);
      mixSurface(out, 0, 1, t);
      if (md > 0.02) { const m = SURFACES[2]; const u = Math.min(1, md); out.mu += (m.mu - out.mu) * u; out.plow += (m.plow - out.plow) * u; out.bite += (m.bite - out.bite) * u; out.roll += (m.roll - out.roll) * u; out.loose += (m.loose - out.loose) * u; out.latPeak += (m.latPeak - out.latPeak) * u; out.longPeak += (m.longPeak - out.longPeak) * u; if (u > 0.5) out.kind = 2; }
    } else mixSurface(out, 3, 4, sstep(w + 2.5, w + 6, p.dist));
  }
  /** 1 on the swept wheel lines, 0 on loose stone. */
  packed(p: RoadPoint): number {
    const line = this.at(this.line, p.s), wob = 0.10 * vnoise(p.s / 9, 1.5, 21), g = (c: number) => Math.exp(-(((p.d - c) / 0.52) ** 4));
    return Math.min(1, g(line + 0.80 + wob) + g(line - 0.80 + wob) + 0.35 * Math.exp(-(((p.d - line) / 1.5) ** 4)));
  }

  /** World position at distance s and lateral offset d. */
  place(s: number, d: number): { x: number; z: number; yaw: number; y: number } {
    const yaw = this.at(this.hd, s), x = this.at(this.px, s) + Math.cos(yaw) * d, z = this.at(this.pz, s) - Math.sin(yaw) * d;
    return { x, z, yaw, y: this.shape(x, z) };
  }
}
