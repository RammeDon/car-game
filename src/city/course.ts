import type { CarPhysics } from '../physics/vehicle.ts';
import { KIND, SURFACES } from '../physics/surface.ts';
import { rng } from '../game/layout.ts';
import type { RoadPoint, Way } from '../game/stage.ts';
import { setback } from './blocks.ts';
import { even, type Net, type Road, sst, wrap } from './net.ts';
import { type P2 } from './plan.ts';

/** A road of a course and which way it is driven. */
export interface Leg { road: number; back: boolean }
/** Metres of road in front of the start line, where the field stands, and behind the finish, to slow down. */
export const LEAD = 34, OUT = 110;

const smooth = (a: Float64Array, w: number): Float64Array => { const o = new Float64Array(a.length); for (let i = 0; i < a.length; i++) { let q = 0, c = 0; for (let k = -w; k <= w; k++) { const j = i + k; if (j >= 0 && j < a.length) { q += a[j]; c++; } } o[i] = q / c; } return o; };

/**
 * A course through the city. It is a `Way` like the stages, so the same drivers and the same rules work on it: its line is the one a fast car
 * takes, from the outside of a bend to the inside. `mx`, `mz` and `mh` are the middle of the road, for gates and barriers.
 */
export class Course implements Way {
  readonly n: number; readonly data: Way['data']; readonly px: Float64Array; readonly py: Float64Array; readonly pz: Float64Array; readonly hd: Float64Array; readonly kv: Float64Array; readonly w: Float64Array; readonly mud: Float64Array; readonly line: Float64Array;
  readonly mx: Float64Array; readonly mz: Float64Array; readonly mh: Float64Array; readonly half: Float64Array; private cells = new Map<number, number[]>(); /** Where the car was last seen: a course may cross itself on another level. */ hint = -1;
  constructor(net: Net, readonly legs: Leg[], /** Rounds of a closed course, 0 for one from here to there. */ readonly laps: number, seed: number) {
    const mid: P2[] = [], high: number[] = [], half: number[] = [], add = (x: number, z: number, y: number, h: number): void => { const l = mid[mid.length - 1]; if (l && Math.hypot(l[0] - x, l[1] - z) < 0.4) return; mid.push([x, z]); high.push(y); half.push(h); };
    const all = laps ? Array.from({ length: laps }, () => legs).flat().concat(legs) : legs; let lap = 0, lapAt = 0;
    all.forEach((g, i) => {
      if (laps && i === legs.length) lapAt = mid.length; const r = net.roads[g.road], cut = (end: 0 | 1): number => Math.min(r.len * 0.45, r.up && net.nodes[end ? r.b : r.a].ends.every(e => net.roads[e.road].up) ? 2 : setback(net, r, end) + 5), first = i === 0 && !laps ? 2 : cut(g.back ? 1 : 0), last = i === all.length - 1 ? 2 : cut(g.back ? 0 : 1);
      if (i) { // round the corner on a soft curve
        const b = this.end(r, g.back, first), a = { x: mid[mid.length - 1][0], z: mid[mid.length - 1][1] }, p = mid[mid.length - 2], l = Math.hypot(a.x - p[0], a.z - p[1]), D = Math.hypot(b.x - a.x, b.z - a.z) * 0.42, ux = (a.x - p[0]) / l, uz = (a.z - p[1]) / l, c1 = [a.x + ux * D, a.z + uz * D], c2 = [b.x - Math.sin(b.yaw) * D, b.z - Math.cos(b.yaw) * D], ya = high[high.length - 1], ha = half[half.length - 1];
        for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; add(u ** 3 * a.x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * b.x, u ** 3 * a.z + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * b.z, ya + (b.y - ya) * t, ha + (r.half - ha) * t); }
      }
      for (let k = 0; k < r.n; k++) { const j = g.back ? r.n - 1 - k : k, s = k * r.step; if (s >= first && s <= r.len - last) add(r.x[j], r.z[j], r.y[j], r.half); }
    });
    const s = [0]; for (let i = 1; i < mid.length; i++) s.push(s[i - 1] + Math.hypot(mid[i][0] - mid[i - 1][0], mid[i][1] - mid[i - 1][1])); if (laps) lap = s[lapAt];
    const total = laps ? Math.min(s[s.length - 1], lap * laps + LEAD + OUT + 25 * laps) : s[s.length - 1], n = this.n = Math.floor(total) + 1, along = (v: (i: number) => number): Float64Array => { const o = new Float64Array(n); let k = 0; for (let i = 0; i < n; i++) { while (k < s.length - 2 && s[k + 1] < i) k++; const f = Math.min(1, (i - s[k]) / (s[k + 1] - s[k])); o[i] = v(k) + (v(k + 1) - v(k)) * f; } return o; };
    this.mx = smooth(along(i => mid[i][0]), 3); this.mz = smooth(along(i => mid[i][1]), 3); this.py = smooth(along(i => high[i]), 4); this.half = along(i => half[i]); this.mh = this.heading(this.mx, this.mz);
    // The driven line: a band pulled tight between the kerbs
    const G = 5, m = Math.max(4, Math.ceil((n - 1) / G) + 1), at = Array.from({ length: m }, (_, i) => Math.min(n - 1, i * G)), off = new Float64Array(m), nx = at.map(i => Math.cos(this.mh[i])), nz = at.map(i => -Math.sin(this.mh[i])), X = (i: number): number => this.mx[at[i]] + nx[i] * off[i], Z = (i: number): number => this.mz[at[i]] + nz[i] * off[i];
    for (let k = 0; k < 500; k++) for (let q = 1; q < m - 1; q++) { const i = k % 2 ? q : m - 1 - q, l = i > 1 && i < m - 2, tx = l ? (4 * (X(i - 1) + X(i + 1)) - X(i - 2) - X(i + 2)) / 6 : (X(i - 1) + X(i + 1)) / 2, tz = l ? (4 * (Z(i - 1) + Z(i + 1)) - Z(i - 2) - Z(i + 2)) / 6 : (Z(i - 1) + Z(i + 1)) / 2, lim = Math.max(0.3, this.half[at[i]] - 2.3); off[i] = Math.max(-lim, Math.min(lim, off[i] + 1.1 * ((tx - X(i)) * nx[i] + (tz - Z(i)) * nz[i]))); }
    const o = smooth(Float64Array.from({ length: n }, (_, i) => { const u = Math.min(m - 1.001, i / G), k = Math.floor(u); return off[k] + (off[k + 1] - off[k]) * (u - k); }), 5), lx = Float64Array.from(this.mx, (v, i) => v + Math.cos(this.mh[i]) * o[i]), lz = Float64Array.from(this.mz, (v, i) => v - Math.sin(this.mh[i]) * o[i]), e = even(Array.from({ length: n }, (_, i): P2 => [lx[i], lz[i]]), 1);
    // Along the line metres are shorter than in the middle: everything is counted along the line from here on
    const from = Float64Array.from({ length: e.length }, () => 0); { let k = 0; for (let i = 0; i < e.length; i++) { while (k < n - 2 && (lx[k + 1] - e[i][0]) ** 2 + (lz[k + 1] - e[i][1]) ** 2 <= (lx[k] - e[i][0]) ** 2 + (lz[k] - e[i][1]) ** 2) k++; from[i] = k; } } const N = this.n = e.length, pick = (a: Float64Array): Float64Array => Float64Array.from({ length: N }, (_, i) => a[from[i]]);
    this.px = Float64Array.from(e, p => p[0]); this.pz = Float64Array.from(e, p => p[1]); this.py = smooth(pick(this.py), 3); this.half = pick(this.half); this.mx = pick(this.mx); this.mz = pick(this.mz); this.mh = pick(this.mh); this.hd = this.heading(this.px, this.pz);
    const kv = new Float64Array(N); for (let i = 0; i < N; i++) { const a = Math.max(0, i - 3), b = Math.min(N - 1, i + 3); kv[i] = (this.hd[b] - this.hd[a]) / Math.max(1, b - a); } this.kv = smooth(kv, 3); this.w = Float64Array.from({ length: N }, (_, i) => 2 * (this.half[i] + Math.hypot(this.px[i] - this.mx[i], this.pz[i] - this.mz[i]))); this.mud = new Float64Array(N); this.line = new Float64Array(N);
    // The line cuts the corners, so a round is shorter than the middle of the road: the finish is where the start comes by again
    let end = N - 1 - OUT; if (laps) { const x = this.mx[LEAD], z = this.mz[LEAD], from1 = Math.floor(end - 40 * laps); let best = 1e9; for (let i = Math.max(LEAD + 200, from1); i < N - 40; i++) { const d = (this.mx[i] - x) ** 2 + (this.mz[i] - z) ** 2; if (d < best) { best = d; end = i; } } }
    this.data = { seed, notes: [], startS: LEAD, finishS: end, land: 'touge' }; for (let i = 0; i < N; i++) { const k = this.key(this.px[i], this.pz[i]); let l = this.cells.get(k); if (!l) this.cells.set(k, l = []); l.push(i); }
  }
  /** Where a leg is entered, `s` metres in. */
  private end(r: Road, back: boolean, s: number): { x: number; z: number; y: number; yaw: number } { const k = Math.min(r.n - 1, Math.max(0, Math.round(s / r.step))), j = back ? r.n - 1 - k : k; return { x: r.x[j], z: r.z[j], y: r.y[j], yaw: r.hd[j] + (back ? Math.PI : 0) }; }
  private heading(x: Float64Array, z: Float64Array): Float64Array { const n = x.length, h = new Float64Array(n); let was = 0; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), g = Math.atan2(x[b] - x[a], z[b] - z[a]); was = h[i] = i ? was + wrap(g - was) : g; } return h; }
  private key(x: number, z: number): number { return (Math.floor(x / 12) + 512) * 1024 + Math.floor(z / 12) + 512; }
  get start(): number { return this.data.startS; } get finish(): number { return this.data.finishS; }
  /** The same course for another car: each remembers where it is. */
  view(): Course { const v = Object.create(this) as Course; v.hint = -1; return v; }
  at(a: ArrayLike<number>, s: number): number { const u = Math.max(0, Math.min(this.n - 1.001, s)), i = Math.floor(u); return a[i] + (a[i + 1] - a[i]) * (u - i); }
  project(x: number, z: number, out: RoadPoint): boolean {
    let best = 1e9, k = -1; if (this.hint >= 0) for (let i = Math.max(0, this.hint - 25); i <= Math.min(this.n - 1, this.hint + 45); i++) { const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < best) { best = d; k = i; } }
    if (k < 0 || best > 45 * 45) { best = 1e9; k = -1; const c = this.key(x, z); for (let r = 0; r <= 4 && k < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r) for (const i of this.cells.get(c + a * 1024 + b) ?? []) { const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < best) { best = d; k = i; } } if (k < 0) return false; }
    this.hint = k; const h = this.hd[k], dx = x - this.px[k], dz = z - this.pz[k], u = dx * Math.sin(h) + dz * Math.cos(h), d = dx * Math.cos(h) - dz * Math.sin(h); out.s = Math.max(0, Math.min(this.n - 1, k + Math.max(-1, Math.min(1, u)))); out.i = k; out.d = d; out.dist = Math.max(Math.abs(d), Math.hypot(dx, dz) - 1); return true;
  }
  place(s: number, d: number): { x: number; z: number; yaw: number; y: number } { const yaw = this.at(this.hd, s); return { x: this.at(this.px, s) + Math.cos(yaw) * d, z: this.at(this.pz, s) - Math.sin(yaw) * d, yaw, y: this.at(this.py, s) }; }
  /** The same measured from the middle of the road. */
  middle(s: number, d: number): { x: number; z: number; yaw: number; y: number; half: number } { const yaw = this.at(this.mh, s); return { x: this.at(this.mx, s) + Math.cos(yaw) * d, z: this.at(this.mz, s) - Math.sin(yaw) * d, yaw, y: this.at(this.py, s), half: this.at(this.half, s) }; }
  shape(x: number, z: number): number { const p = { s: 0, d: 0, i: 0, dist: 0 }; return this.project(x, z, p) ? this.at(this.py, p.s) : 0; }
  private hold: [Float32Array | null, Float32Array | null] = [null, null];
  grip(street = false): Float32Array { return this.hold[street ? 1 : 0] ??= new Float32Array(this.n).fill(street ? SURFACES[KIND.asphalt].street * 0.97 : 0.97); }
}

/** Several rounds of a way that is closed, as one long way. Behind the finish it goes on a little. */
export class Rounds implements Way {
  readonly n: number; readonly data: Way['data']; readonly px; readonly py; readonly pz; readonly hd; readonly kv; readonly w; readonly mud; readonly line; private lap: number; hint = -1; readonly grip?: (street?: boolean) => Float32Array;
  constructor(readonly one: Way, laps: number) {
    const L = this.lap = one.n - 1, n = this.n = Math.round(L * laps + LEAD + OUT) + 1, m = (i: number): number => (((i - LEAD) % L) + L) % L, spin = one.hd[L] - one.hd[0], take = (a: ArrayLike<number>): Float64Array => Float64Array.from({ length: n }, (_, i) => a[m(i)]);
    this.px = take(one.px); this.py = take(one.py); this.pz = take(one.pz); this.kv = take(one.kv); this.w = take(one.w); this.mud = take(one.mud); this.line = take(one.line); this.hd = Float64Array.from({ length: n }, (_, i) => one.hd[m(i)] + Math.floor((i - LEAD) / L) * spin);
    this.data = { ...one.data, circuit: undefined, startS: LEAD, finishS: LEAD + Math.round(L * laps) }; if (one.grip) this.grip = street => { const g = one.grip!(street); return Float32Array.from({ length: n }, (_, i) => g[m(i)]); };
  }
  view(): Rounds { const v = Object.create(this) as Rounds; v.hint = -1; return v; }
  at(a: ArrayLike<number>, s: number): number { const u = Math.max(0, Math.min(this.n - 1.001, s)), i = Math.floor(u); return a[i] + (a[i + 1] - a[i]) * (u - i); }
  project(x: number, z: number, out: RoadPoint): boolean { if (!this.one.project(x, z, out)) return false; const want = this.hint < 0 ? LEAD : this.hint, k = Math.round((want - LEAD - out.s) / this.lap); out.s = Math.max(0, Math.min(this.n - 1, out.s + k * this.lap + LEAD)); out.i = Math.min(this.n - 1, Math.round(out.s)); this.hint = out.s; return true; }
  place(s: number, d: number): { x: number; z: number; yaw: number; y: number } { return this.one.place((((s - LEAD) % this.lap) + this.lap) % this.lap, d); }
  shape(x: number, z: number): number { return this.one.shape(x, z); }
}
/** A way that several cars can use at once. */
export type Shared = Way & { view(): Shared; hint: number };

const G = 9.81, feel = (way: Way, car: CarPhysics, hold: number): ((i: number) => number) => { const g = way.grip?.(car.vehicle.street) ?? null, k = 1.02 * (car.vehicle.grip ?? 1) * hold; return i => k * (g ? g[Math.max(0, Math.min(way.n - 1, i))] : 0.72); };
/** The fastest a car may be at every metre, in m/s, so that it still gets round the next bend. `hold`: how much of the grip a driver dares to use. */
export function brave(way: Way, car: CarPhysics, hold = 1): Float64Array {
  const n = way.n, v = new Float64Array(n), mu = feel(way, car, hold); for (let i = 0; i < n; i++) { let k = 1e-5; for (let j = -2; j <= 2; j++) k = Math.max(k, Math.abs(way.kv[Math.max(0, Math.min(n - 1, i + j))])); v[i] = Math.min(92, Math.sqrt(mu(i) * G * 0.94 / k)); }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * mu(i) * G * 0.72)); return v;
}
/** How fast a car is along a way, and when it is there, in seconds: a point with the weight, the power and the grip of the car. */
export function pace(way: Way, car: CarPhysics, hold = 1, from = way.data.startS, v0 = 0): { v: Float64Array; t: Float64Array } {
  const n = way.n, v = brave(way, car, hold), t = new Float64Array(n), P = car.vehicle, E = car.engine, mu = feel(way, car, hold), power = Math.max(...E.torque.map((q, i) => q * E.rpm[i] * Math.PI / 30)) * 0.80, share = P.frontShare === 0 ? 0.62 : P.frontShare === 1 ? 0.55 : 1, s0 = Math.round(from); v.fill(0, 0, s0); v[s0] = Math.min(v[s0], v0);
  for (let i = s0 + 1; i < n; i++) { const u = v[i - 1], a = Math.min(mu(i) * G * share * 0.8, power / P.mass / Math.max(u, 3)) - 0.00042 * u * u * 1200 / P.mass - 0.12 - G * (way.py[i] - way.py[i - 1]); v[i] = Math.min(v[i], Math.sqrt(Math.max(1, u * u + 2 * a))); t[i] = t[i - 1] + 2 / (v[i] + v[i - 1] + 1e-6); } return { v, t };
}

/** The other end of a road. */
const far = (net: Net, e: { road: number; end: 0 | 1 }): number => e.end ? net.roads[e.road].a : net.roads[e.road].b;
/** The best way from one junction to another. `cost`: what a metre of a road is worth. Null if there is none. */
export function find(net: Net, from: number, to: number, cost: (r: Road) => number, closed: ReadonlySet<number> = new Set(), first = -1): Leg[] | null {
  const D = new Map<number, number>([[from, 0]]), by = new Map<number, { leg: Leg; prev: number }>(), open = new Set([from]), done = new Set<number>();
  while (open.size) { let q = -1, m = 1e18; for (const o of open) { const d = D.get(o)!; if (d < m) { m = d; q = o; } } open.delete(q); done.add(q); if (q === to && by.has(to)) break;
    for (const e of net.nodes[q].ends) { if (q === from && e.road === first) continue; const r = net.roads[e.road], w = far(net, e); if (done.has(w) || closed.has(w) && w !== to) continue; const c = cost(r); if (!Number.isFinite(c)) continue; let turn = 0; const b = by.get(q); if (b) turn = bend(net, b.leg, { road: e.road, back: !!e.end }); if (turn > 2.15) continue; const d = m + r.len * c + turn * 30; if (d < (D.get(w) ?? 1e18)) { D.set(w, d); by.set(w, { leg: { road: e.road, back: !!e.end }, prev: q }); open.add(w); } } }
  if (!by.has(to)) return null; const out: Leg[] = []; for (let q = to; q !== from || !out.length;) { const b = by.get(q)!; out.unshift(b.leg); q = b.prev; if (out.length > 200) return null; } return out;
}
/** How sharp the corner from one leg into the next is, in rad. */
export function bend(net: Net, a: Leg, b: Leg): number { const p = net.roads[a.road], q = net.roads[b.road]; return Math.abs(wrap((b.back ? q.hd[q.n - 1] + Math.PI : q.hd[0]) - (a.back ? p.hd[0] + Math.PI : p.hd[p.n - 1]))); }
export const lengthOf = (net: Net, l: Leg[]): number => l.reduce((a, g) => a + net.roads[g.road].len, 0);
const nodesOf = (net: Net, l: Leg[]): number[] => l.map(g => g.back ? net.roads[g.road].b : net.roads[g.road].a);

export type Taste = 'any' | 'express' | 'street' | 'touge';
/**
 * Draws a course: a closed one of about `length` metres a lap, or one from here to there. The same seed gives the same course. `near`: where it should
 * begin, more or less.
 */
export function drawCourse(net: Net, seed: number, want: { length: [number, number]; loop: boolean; laps?: number; taste?: Taste; near?: P2 }): Course {
  const R = rng(seed), [lo, hi] = want.length, taste = want.taste ?? 'any', close = net.nodes.filter(q => q.ends.some(e => !net.roads[e.road].up)).sort((a, b) => want.near ? Math.hypot(a.x - want.near[0], a.z - want.near[1]) - Math.hypot(b.x - want.near[0], b.z - want.near[1]) : 0);
  for (let k = 0; k < (want.near ? 110 : 900); k++) { // near a given place there may be no such road at all: better to look elsewhere soon
    const luck = new Map<number, number>(), cost = (r: Road): number => { let l = luck.get(r.id); if (l === undefined) luck.set(r.id, l = 0.6 + R() * 1.6); return l * (r.up ? taste === 'express' ? 0.3 : taste === 'any' ? 1.1 : 40 : r.kind === 'lane' ? taste === 'street' ? 1.1 : 1.9 : r.name.startsWith('Yamate') ? taste === 'touge' ? 0.15 : 1.2 : 1); };
    const a = close[Math.floor(R() * (want.near ? Math.min(close.length, 3 + k / 25) : close.length))], reach = want.loop ? hi / 3.2 : hi * 0.8, some = net.nodes.filter(q => { const d = Math.hypot(q.x - a.x, q.z - a.z); return d > lo / (want.loop ? 6 : 3) && d < reach; }); if (!some.length) continue; const b = some[Math.floor(R() * some.length)], one = find(net, a.id, b.id, cost); if (!one) continue; let legs = one;
    if (want.loop) { const shut = new Set(nodesOf(net, one).slice(1)), two = find(net, b.id, a.id, cost, shut); if (!two || two.some(g => one.some(o => o.road === g.road))) continue; legs = [...one, ...two]; if (bend(net, two[two.length - 1], one[0]) > 2.0 || bend(net, one[one.length - 1], two[0]) > 2.0) continue; const long = legs.reduce((p, g, i) => net.roads[g.road].len > net.roads[legs[p].road].len ? i : p, 0); legs = [...legs.slice(long), ...legs.slice(0, long)]; }
    const L = lengthOf(net, legs); if (L < lo + (want.loop ? 0 : LEAD + OUT) || L > hi + (want.loop ? 0 : LEAD + OUT)) continue; const first = net.roads[legs[0].road]; if (first.up || first.len < 70 || first.kind === 'lane' && !want.loop) continue; if (taste === 'express' && legs.filter(g => net.roads[g.road].up).length < 2) continue; if (taste === 'touge' && !legs.some(g => net.roads[g.road].name === 'Yamate Pass')) continue; const last = net.roads[legs[legs.length - 1].road]; if (!want.loop && (last.kind === 'ramp' || last.kind === 'lane')) continue;
    const c = new Course(net, legs, want.loop ? want.laps ?? 1 : 0, seed); if (c.kv.some(v => Math.abs(v) > 1 / 14)) continue; return c; // too tight to race through
  } throw new Error(`no course for ${JSON.stringify(want)} ${seed}`);
}
/** Metres of free road between the course and a barrier across another street, less than nothing if it stands on the course. */
export function room(c: Course, q: { x: number; y: number; z: number; yaw: number; half: number }): number {
  const cos = Math.cos(q.yaw), sin = Math.sin(q.yaw); let least = 1e9; for (let s = 0; s < c.n - 1; s += 2) { const dx = c.mx[s] - q.x, dz = c.mz[s] - q.z; if (Math.abs(dx) + Math.abs(dz) > 90 || Math.abs(c.py[s] - q.y) > 4) continue; least = Math.min(least, Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - q.half - 0.6), dx * sin + dz * cos) - c.half[s]); } return least;
}
/** Every street that leaves the course, `s` metres beyond the junction: it is closed while the event runs. `turn` 1 where the course goes left as seen from the barrier. */
export function closures(net: Net, c: Course): { x: number; y: number; z: number; yaw: number; half: number; turn: number }[] {
  const on = new Set(c.legs.map(g => g.road)), out: ReturnType<typeof closures> = [], seen = new Set<string>(), nodes = new Set<number>(); for (const g of c.legs) { nodes.add(net.roads[g.road].a); nodes.add(net.roads[g.road].b); }
  c.legs.forEach((g, i) => { const next = c.legs[i + 1] ?? (c.laps ? c.legs[0] : null), q = g.back ? net.roads[g.road].a : net.roads[g.road].b; if (!next) return; const h = next.back ? net.roads[next.road].hd[net.roads[next.road].n - 1] + Math.PI : net.roads[next.road].hd[0]; for (const e of net.nodes[q].ends) { const r = net.roads[e.road]; if (on.has(e.road) || seen.has(`${e.road}/${e.end}`)) continue; seen.add(`${e.road}/${e.end}`); const s = r.up && net.nodes[q].ends.every(o => net.roads[o.road].up) ? 26 : Math.min(r.len * 0.45, setback(net, r, e.end) + (r.up ? 16 : 5)), most = Math.floor((r.n - 1) * 0.8);
    // Ramps run beside the road for a while: the barrier goes where they have parted from it. Where they never do, there is none
    for (let k = Math.min(r.n - 1, Math.round(s / r.step)); k <= Math.max(most, 1); k++) { const j = e.end ? r.n - 1 - k : k, yaw = r.hd[j] + (e.end ? Math.PI : 0), b = { x: r.x[j], y: r.y[j], z: r.z[j], yaw, half: r.half + (r.up ? 0 : r.walk), turn: Math.sin(h - (yaw + Math.PI)) >= 0 ? -1 : 1 }; if (room(c, b) < 0.4) continue; out.push(b); break; } } }); return out;
}
export { sst };
