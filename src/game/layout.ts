/** Stage centreline: built from pace-note style elements, then sampled every metre. */

/** `extra`: crest, jump, big (a jump taken flat out) or ice (patches on the straight ahead, `radius` metres of them). */
export interface Note { s: number; dir: -1 | 0 | 1; grade: number; angle: number; radius: number; extra?: string }
/** What stands at the edge of a mountain road. A bank is ploughed snow: soft. */
export type EdgeKind = 'wall' | 'rail' | 'rock' | 'bank' | 'house';
/** A piece of road edge, in metres along the stage. */
export interface Edge { from: number; to: number; side: 1 | -1; kind: EdgeKind }
/** What a stage looks and drives like: gravel in the forest, the winter mountain, a Japanese pass, dry Greek hills, the forest under snow. */
export type LandName = 'forest' | 'alps' | 'touge' | 'hellas' | 'midvinter';
/** A road whose hills are shaped around it, with something at its edges: the winter mountain first, and every land made after it. Missing in the forests. */
export interface Alps {
  /** Heights of the natural ground on a grid over the whole map, and how rugged it is there (0-1). */ hills: { n: number; h: number[]; wild: number[] };
  /** Per metre: share of the road under ice and under snow. */ ice: number[]; snow: number[]; /** Single patches of ice: metre along the road, metres left of its middle, half length and half width. */ lumps?: [number, number, number, number][];
  /** Per metre, left and right: metres the ground rises (rock) or falls (drop) right beside the road, and how far out that reaches. */ rise: [number[], number[]]; span: [number[], number[]];
  edges: Edge[]; /** Street lamps, and houses with their distance from the edge. */ lamps: { s: number; side: 1 | -1 }[]; houses: { s: number; side: 1 | -1; e: number; kind: number }[];
  /** Heights above which the trees end, and above which everything beside the road is white. */ treeline: number; snowline: number;
}
export interface StageData {
  seed: number; length: number; /** On a circuit the final sample repeats the first. */ circuit?: string;
  /** Superelevation, positive where the inside of a left turn is lower. */ bank?: number[];
  /** One sample per metre. */
  x: number[]; z: number[]; y: number[]; heading: number[]; curv: number[]; width: number[]; mud: number[];
  notes: Note[]; startS: number; finishS: number;
  /** Which piece of the endless hills this stage lies in. The first stage has none and sits at the origin. */
  origin?: [number, number]; /** Missing in the first four stages: then `alps` says which of two it is. */ land?: LandName;
  alps?: Alps;
}

export const WORLD = 2048;

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function h2(ix: number, iz: number, s: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296 * 2 - 1;
}
/** For every kind of noise the cell that was asked for last, and what stands at its four corners: five looks at the ground under one wheel nearly always fall into the same one. */
const KEPT = 128, keptX = new Float64Array(KEPT).fill(NaN), keptZ = new Float64Array(KEPT), kept = new Float64Array(KEPT * 4);
/** Quintic value noise, twice differentiable. */
export function vnoise(x: number, z: number, s = 0): number {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10); let a: number, b: number, c: number, d: number;
  if ((s | 0) === s && s >= 0 && s < KEPT) { const k = s * 4; if (keptX[s] !== ix || keptZ[s] !== iz) { keptX[s] = ix; keptZ[s] = iz; kept[k] = h2(ix, iz, s); kept[k + 1] = h2(ix + 1, iz, s); kept[k + 2] = h2(ix, iz + 1, s); kept[k + 3] = h2(ix + 1, iz + 1, s); } a = kept[k]; b = kept[k + 1]; c = kept[k + 2]; d = kept[k + 3]; }
  else { a = h2(ix, iz, s); b = h2(ix + 1, iz, s); c = h2(ix, iz + 1, s); d = h2(ix + 1, iz + 1, s); }
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

let ox = 0, oz = 0, hills: Alps['hills'] | null = null;
/** Move the hills under the map, or put a mountain there. Every stage does this for itself when it is created. */
export function setTerrain(origin?: [number, number], mountain: Alps['hills'] | null = null): void { [ox, oz] = origin ?? [0, 0]; hills = mountain; }
const B3 = (t: number): [number, number, number, number] => { const u = 1 - t, q = t * t, k = q * t; return [u * u * u / 6, (3 * k - 6 * q + 4) / 6, (-3 * k + 3 * q + 3 * t + 1) / 6, k / 6]; };
/** A mountain: a coarse grid, smooth in between, with ridges and gullies away from the road. */
function mountain(q: Alps['hills'], x: number, z: number): number {
  const n = q.n, c = WORLD / (n - 1), u = Math.max(0, Math.min(n - 1.001, (x + WORLD / 2) / c)), v = Math.max(0, Math.min(n - 1.001, (z + WORLD / 2) / c)), i = Math.floor(u), j = Math.floor(v), a = B3(u - i), b = B3(v - j); let h = 0, w = 0;
  for (let q1 = 0; q1 < 4; q1++) { const r = Math.max(0, Math.min(n - 1, j + q1 - 1)) * n; for (let k = 0; k < 4; k++) { const m = r + Math.max(0, Math.min(n - 1, i + k - 1)), g = a[k] * b[q1]; h += q.h[m] * g; w += q.wild[m] * g; } }
  const ridge = 1 - 2 * Math.abs(vnoise(x / 170, z / 170, 31)); return h + w * (15 * ridge + 9 * vnoise(x / 74, z / 74, 32)) + (0.35 + w) * 1.5 * vnoise(x / 27, z / 27, 33) + 0.35 * vnoise(x / 9, z / 9, 34);
}
/** Natural terrain before the road is cut into it. */
export function baseHeight(x: number, z: number): number {
  if (hills) return mountain(hills, x, z);
  x += ox; z += oz;
  const r = (a: number, x: number, z: number, s: number) => vnoise((x * Math.cos(a) - z * Math.sin(a)), (x * Math.sin(a) + z * Math.cos(a)), s);
  let h = 34 * r(0.3, x / 520, z / 520, 1) + 17 * r(1.1, x / 230, z / 230, 2) + 6.5 * r(2.0, x / 96, z / 96, 3);
  h += 1.7 * r(0.7, x / 34, z / 34, 4) + 0.5 * r(1.9, x / 12, z / 12, 5);
  return h;
}

interface Element { len: number; k: number; angle: number }
/** What tells one road through the forest from another. Everything left out is as on the first stage. */
export interface Style {
  /** How often each kind of corner comes: hairpin, 2, 3, 4, 5, 6. */ mix?: [number, number, number, number, number, number]; /** How often a straight is short (under 28 m) or medium (up to 110 m); the others are long. */ straights?: [short: number, medium: number];
  /** How many of the straight crests are jumps. */ jumps?: number; /** Metres the road is wider. */ wider?: number; /** Mud, times as much. */ mud?: number; /** What a fast bend is worth when the best of forty roads is picked. */ fast?: number;
}
const MIX: NonNullable<Style['mix']> = [0.10, 0.14, 0.18, 0.20, 0.20, 0.18];

function tryLayout(seed: number, target: number, style: Style): { x: Float64Array; z: Float64Array; heading: Float64Array; curv: Float64Array; els: { s: number; e: Element }[]; n: number } | null {
  const R = rng(seed), els: Element[] = []; let total = 0, last = 0;
  const lim = WORLD / 2 - 130;
  const X = new Float64Array(target + 400), Z = new Float64Array(target + 400), H = new Float64Array(target + 400), K = new Float64Array(target + 400);
  let x = -lim + 60 + R() * 300, z = -lim + 40, h = R() * 0.6 + 0.2, n = 0; const list: { s: number; e: Element }[] = [];
  const cell = 40, dim = Math.ceil(WORLD / cell), occ: number[][] = Array.from({ length: dim * dim }, () => []);
  const put = (len: number, k0: number, k1: number): boolean => {
    for (let i = 0; i < len; i++) {
      const k = k0 + (k1 - k0) * ((i + 0.5) / len); h += k; x += Math.sin(h); z += Math.cos(h);
      if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
      X[n] = x; Z[n] = z; H[n] = h; K[n] = k;
      if (n % 6 === 0) {
        const cx = Math.floor((x + WORLD / 2) / cell), cz = Math.floor((z + WORLD / 2) / cell);
        for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const m of occ[(cz + b) * dim + cx + a] ?? []) if (n - m > 170 && Math.hypot(X[m] - x, Z[m] - z) < 78) return false;
        occ[cz * dim + cx].push(n);
      }
      n++;
    }
    return true;
  };
  if (!put(70, 0, 0)) return null; const upto = (style.mix ?? MIX).map((_, i, l) => +l.slice(0, i + 1).reduce((a, b) => a + b, 0).toFixed(6)), [near, mid] = style.straights ?? [0.30, 0.75];
  while (n < target) {
    // Corner vocabulary, grade 6 = nearly flat out, 0 = hairpin
    const r = R(); let g = 0; for (let sum = upto[0]; g < 5 && r >= sum; sum = upto[g]) g++; const grade = g && g + 1;
    const radius = [14, 0, 30, 48, 78, 125, 210][grade] * (0.88 + R() * 0.28);
    let ang = [2.7, 0, 1.35, 1.1, 0.85, 0.62, 0.42][grade] * (0.72 + R() * 0.6);
    // Steer back towards free space near the borders
    const toC = Math.atan2(-x, -z + 200); let e = toC - h; e = Math.atan2(Math.sin(e), Math.cos(e));
    const edge = Math.max(Math.abs(x), Math.abs(z)) / lim;
    let dir = R() < 0.5 ? -1 : 1; if (edge > 0.55 && R() < 0.85) dir = e > 0 ? 1 : -1; else if (last && R() < 0.62) dir = -last;
    last = dir;
    const k = dir / radius, tr = Math.min(38, Math.max(9, radius * 0.38));
    const arc = Math.max(4, ang * radius - tr);
    let straight = R() < near ? 6 + R() * 22 : R() < mid ? 35 + R() * 75 : 120 + R() * 130;
    if (grade === 0) straight = Math.max(straight, 60);
    if (!put(Math.round(straight), 0, 0)) return null;
    const s0 = n; list.push({ s: s0, e: { len: 0, k, angle: ang * dir } });
    if (!put(Math.round(tr), 0, k) || !put(Math.round(arc), k, k) || !put(Math.round(tr), k, 0)) return null;
    total++;
  }
  if (!put(110, 0, 0)) return null;
  return { x: X, z: Z, heading: H, curv: K, els: list, n };
}

export function smooth(a: Float64Array, n: number, w: number, passes = 2): Float64Array {
  let src = a.slice(0, n);
  for (let p = 0; p < passes; p++) {
    const out = new Float64Array(n); let sum = 0, c = 0;
    for (let i = -w; i < n; i++) { if (i + w < n) { sum += src[i + w]; c++; } if (i - w - 1 >= 0) { sum -= src[i - w - 1]; c--; } if (i >= 0) out[i] = sum / c; }
    src = out;
  }
  return src;
}

/** Search seeds for a layout with a good mix of corners, then cut it into the terrain. */
/** `hairs`: how many hairpins one would like. */
export function buildLayout(target = 4900, from = 1, tries = 60000, hairs = 3, style: Style = {}): StageData {
  let best: { L: NonNullable<ReturnType<typeof tryLayout>>; score: number; seed: number } | null = null; let found = 0;
  for (let seed = from; seed < from + tries && found < 40; seed++) {
    const L = tryLayout(seed, target, style); if (!L) continue; found++;
    let hair = 0, fast = 0, flips = 0; let pd = 0, relief = 0;
    for (const { e } of L.els) { const r = 1 / Math.abs(e.k); if (r < 20) hair++; if (r > 100) fast++; const d = Math.sign(e.k); if (d !== pd) flips++; pd = d; }
    for (let i = 60; i < L.n; i += 60) relief += Math.abs(baseHeight(L.x[i], L.z[i]) - baseHeight(L.x[i - 60], L.z[i - 60]));
    const score = -Math.abs(hair - hairs) * 4 + Math.min(fast, 12) * (style.fast ?? 1) + flips * 0.6 - Math.abs(relief / 80 - 3.2) * 2;
    if (!best || score > best.score) best = { L, score, seed };
  }
  if (!best) throw new Error('no layout found');
  const { L, seed } = best, n = L.n, R = rng(seed * 7 + 3);
  // Elevation: follow the terrain smoothly with at most 9 % grade
  const raw = new Float64Array(n); for (let i = 0; i < n; i++) raw[i] = baseHeight(L.x[i], L.z[i]);
  let y = smooth(raw, n, 45, 3);
  for (let p = 0; p < 40; p++) for (let i = 1; i < n; i++) { const d = y[i] - y[i - 1]; if (Math.abs(d) > 0.09) { const f = (Math.abs(d) - 0.09) * 0.5 * Math.sign(d); y[i] -= f; y[i - 1] += f; } }
  y = smooth(y, n, 14, 2);
  // Crests, dips and one proper jump on the straighter parts
  const notes: Note[] = L.els.map(({ s, e }) => { const r = 1 / Math.abs(e.k); return { s, dir: Math.sign(e.k) as 1 | -1, grade: r < 20 ? 0 : r < 38 ? 2 : r < 62 ? 3 : r < 100 ? 4 : r < 165 ? 5 : 6, angle: Math.abs(e.angle) * 57.3, radius: r }; });
  const straightness = (i: number, w: number) => { let m = 0; for (let k = Math.max(0, i - w); k < Math.min(n, i + w); k++) m = Math.max(m, Math.abs(L.curv[k])); return m; };
  let lastCrest = 150, jumps = 0;
  for (let i = 220; i < n - 250; i += 5) {
    if (i - lastCrest < 260 || straightness(i, 42) > 0.006) continue;
    const isJump = jumps < (style.jumps ?? 1) && i > n * (style.jumps ? 0.15 : 0.42), hgt = isJump ? 1.25 : 0.55 + R() * 0.5, up = isJump ? 17 : 24, down = isJump ? 34 : 30;
    for (let k = -up; k <= down; k++) { const t = k < 0 ? 1 + k / up : 1 - k / down; y[i + k] += hgt * t * t * (3 - 2 * t); }
    notes.push({ s: i, dir: 0, grade: 6, angle: 0, radius: 0, extra: isJump ? 'jump' : 'crest' }); lastCrest = i; if (isJump) jumps++;
  }
  notes.sort((a, b) => a.s - b.s);
  // Width: narrower on straights, wider in tight corners. Mud in the hollows.
  const width: number[] = [], mud: number[] = []; const ks = smooth(Float64Array.from(L.curv.subarray(0, n), Math.abs), n, 12, 2), ylow = smooth(y, n, 60, 2);
  for (let i = 0; i < n; i++) {
    width.push(5.6 + (style.wider ?? 0) + Math.min(2.4, ks[i] * 40) + 0.45 * vnoise(i / 70, 0.5, 11));
    const hollow = Math.max(0, Math.min(1, (ylow[i] - y[i] - 0.15) / 0.8)), patch = Math.max(0, Math.min(1, (vnoise(i / 45, 3.5, 12) - 0.05) * 3));
    mud.push(Math.max(0, Math.min(1, (hollow * 1.2 * patch + Math.max(0, vnoise(i / 90, 8.5, 13) - 0.55) * 2.2) * (style.mud ?? 1))));
  }
  const f = (a: ArrayLike<number>, d: number) => Array.from({ length: n }, (_, i) => +a[i].toFixed(d));
  return { seed, length: n - 1, x: f(L.x, 4), z: f(L.z, 4), y: f(y, 4), heading: f(L.heading, 6), curv: f(L.curv, 7), width: f(width, 3), mud: f(mud, 3), notes, startS: 45, finishS: n - 75 };
}
