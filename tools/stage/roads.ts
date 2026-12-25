/**
 * The roads of the three lands that came after the winter mountain: Japanese passes (tarmac, hairpins in rows, rails), rough roads over dry Greek hills (small jumps, stones, up and down all the time) and narrow
 * ones through the Swedish forest under snow. The first two are laid by a search, leg by leg, and the hills are then shaped around them; those in the snow follow the hills that are there.
 *
 *     npx tsx tools/stage/roads.ts kazemori|takigawa|yonaki|tengu|xerolithia|kakovouni|meltemi|lithari|midvinter|isalven|vargsparet|norrsken [first seed]
 */
import { writeFileSync } from 'node:fs';
import { type Alps, baseHeight, buildLayout, type Edge, type EdgeKind, type LandName, type Note, rng, setTerrain, smooth, type StageData, type Style, vnoise, WORLD } from '../../src/game/layout.ts';
import { type RoadPoint, Stage } from '../../src/game/stage.ts';
import { type Path, turned } from './turned.ts';

const sst = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, LIM = WORLD / 2 - 140, cell = 40, dim = Math.ceil(WORLD / cell);
/** Kinds of bends to choose from: how often, and from which radius to which. */
type Mix = [often: number, from: number, to: number][];
/** A leg runs across the slope with a number of bends in it and ends in a hairpin that sends the next one back. */
interface Leg { parts: [number, number]; mix: Mix; gaps: [number, number]; up: [number, number] }
interface Plan { legs: Leg[]; length: [number, number]; apart: number; hair: [number, number]; ends: [number, number]; fits: (q: Path) => boolean; origin: number; land: LandName; seed: number;
  /** Driven the way it was found, uphill. The others in Japan are turned round. */ up?: boolean; /** Slope at a share of the way, before noise. Without it the road climbs over a shoulder of the hill. */ slope?: (u: number) => number; /** Least distance between two small jumps, share of jumps among them, and what is added to their height. */ jumps?: [number, number, number]; /** Metres the road is wider. */ wider?: number }

const FLOW: Mix = [[0.35, 48, 75], [0.45, 75, 130], [0.2, 130, 190]], TIGHT: Mix = [[0.45, 24, 36], [0.40, 36, 58], [0.15, 60, 85]], WIND: Mix = [[0.30, 30, 45], [0.40, 45, 75], [0.30, 80, 130]], hairs = (q: Path) => q.bends.filter(b => Math.abs(b.k) > 1 / 20).length;
const PLANS: Record<string, Plan> = {
  // Read from the bottom up: the search goes uphill, the road is driven down
  kazemori: { land: 'touge', origin: 21, seed: 1, length: [5150, 5950], apart: 41, hair: [11.5, 14.5], ends: [130, 110], fits: q => q.bends.length === 43 && hairs(q) === 9,
    legs: [{ parts: [6, 8], mix: FLOW, gaps: [14, 60], up: [0.14, 0.26] }, ...Array.from({ length: 4 }, (): Leg => ({ parts: [0, 0], mix: FLOW, gaps: [58, 92], up: [0.20, 0.28] })), { parts: [7, 9], mix: WIND, gaps: [10, 70], up: [0.14, 0.26] }, { parts: [2, 3], mix: FLOW, gaps: [20, 50], up: [0.18, 0.30] }, { parts: [8, 10], mix: TIGHT, gaps: [8, 40], up: [0.16, 0.30] }, { parts: [3, 5], mix: WIND, gaps: [15, 60], up: [0.18, 0.30] }, { parts: [3, 4], mix: FLOW, gaps: [30, 120], up: [0.12, 0.24] }] },
  // Beside the falling river: fast, open bends, and only two places to brake hard for
  takigawa: { land: 'touge', origin: 23, seed: 1, length: [5500, 6250], apart: 41, hair: [13, 16], ends: [130, 110], fits: q => q.bends.length >= 34 && q.bends.length <= 46 && hairs(q) === 3,
    legs: [{ parts: [9, 12], mix: FLOW, gaps: [24, 95], up: [0.12, 0.26] }, { parts: [9, 12], mix: WIND, gaps: [18, 80], up: [0.14, 0.28] }, { parts: [9, 12], mix: FLOW, gaps: [24, 95], up: [0.14, 0.28] }, { parts: [6, 9], mix: FLOW, gaps: [24, 95], up: [0.12, 0.26] }] },
  // The way up, short and steep: tight corners in the dark, then four hairpins in a row below the tunnel that was never dug
  yonaki: { land: 'touge', origin: 25, seed: 4700, length: [4000, 4800], apart: 41, hair: [11.5, 14], ends: [100, 120], up: true, fits: q => q.bends.length >= 38 && hairs(q) >= 7,
    legs: [{ parts: [9, 12], mix: TIGHT, gaps: [10, 60], up: [0.14, 0.28] }, { parts: [8, 11], mix: TIGHT, gaps: [10, 60], up: [0.16, 0.28] }, ...Array.from({ length: 3 }, (): Leg => ({ parts: [0, 0], mix: FLOW, gaps: [58, 92], up: [0.20, 0.28] })), { parts: [8, 11], mix: WIND, gaps: [10, 65], up: [0.14, 0.28] }, { parts: [3, 5], mix: TIGHT, gaps: [12, 50], up: [0.18, 0.30] }, { parts: [3, 5], mix: WIND, gaps: [14, 60], up: [0.14, 0.28] }] },
  // The long way home: everything the other three have, one after the other
  tengu: { land: 'touge', origin: 27, seed: 10400, length: [5600, 6900], apart: 41, hair: [12, 15], ends: [130, 110], fits: q => q.bends.length >= 44 && hairs(q) >= 6,
    legs: [{ parts: [8, 11], mix: WIND, gaps: [12, 70], up: [0.12, 0.24] }, { parts: [5, 8], mix: TIGHT, gaps: [12, 50], up: [0.16, 0.28] }, { parts: [9, 11], mix: FLOW, gaps: [18, 80], up: [0.12, 0.26] }, { parts: [0, 0], mix: FLOW, gaps: [58, 92], up: [0.20, 0.28] }, { parts: [0, 0], mix: FLOW, gaps: [58, 92], up: [0.20, 0.28] }, { parts: [7, 9], mix: TIGHT, gaps: [10, 45], up: [0.16, 0.30] }, { parts: [6, 9], mix: FLOW, gaps: [24, 100], up: [0.12, 0.24] }] },
  xerolithia: { land: 'hellas', origin: 33, seed: 1, length: [5000, 5600], apart: 58, hair: [12.5, 17], ends: [120, 130], fits: q => q.bends.length >= 38 && q.bends.length <= 46 && hairs(q) >= 4,
    legs: Array.from({ length: 6 }, (): Leg => ({ parts: [5, 8], mix: [[0.22, 24, 34], [0.33, 36, 58], [0.30, 60, 100], [0.15, 110, 180]], gaps: [22, 95], up: [0.10, 0.34] })) },
  // The bad mountain: uphill from the first metre to the last, one hairpin after the other
  kakovouni: { land: 'hellas', origin: 35, seed: 1, length: [4250, 4850], apart: 50, hair: [12.5, 16], ends: [110, 130], slope: u => 0.068 + 0.018 * Math.sin(u * 13), jumps: [150, 0.55, -0.1], fits: q => q.bends.length >= 34 && hairs(q) >= 8,
    legs: Array.from({ length: 9 }, (): Leg => ({ parts: [2, 4], mix: [[0.30, 24, 34], [0.38, 36, 58], [0.32, 60, 100]], gaps: [18, 70], up: [0.18, 0.36] })) },
  // Along the ridge where the wind comes from: fast, wide open, and the jumps are longer than they look
  meltemi: { land: 'hellas', origin: 37, seed: 1, length: [5900, 6600], apart: 62, hair: [14, 18], ends: [140, 140], slope: u => 0.030 * Math.cos(Math.PI * 3 * u), jumps: [185, 0.85, 0.22], wider: 0.5, fits: q => q.bends.length >= 26 && q.bends.length <= 36 && hairs(q) >= 2 && hairs(q) <= 4,
    legs: Array.from({ length: 4 }, (): Leg => ({ parts: [6, 9], mix: [[0.10, 40, 58], [0.42, 70, 120], [0.48, 130, 230]], gaps: [60, 190], up: [0.10, 0.30] })) },
  // Stones: down from the quarry to the sea, narrow, between dry walls
  lithari: { land: 'hellas', origin: 39, seed: 3400, length: [4900, 5500], apart: 54, hair: [12.5, 16], ends: [120, 130], slope: u => -0.058 - 0.022 * Math.sin(u * 16 + 1), jumps: [120, 0.6, -0.05], wider: -0.35, fits: q => q.bends.length >= 40 && hairs(q) >= 5,
    legs: Array.from({ length: 7 }, (): Leg => ({ parts: [4, 7], mix: [[0.32, 24, 34], [0.36, 36, 58], [0.24, 60, 100], [0.08, 110, 160]], gaps: [16, 75], up: [0.12, 0.34] })) },
};
/** Roads in the snow: which piece of the hills, how long, how many hairpins and what kind of corners, and metres wider. */
const SNOW: Record<string, { at: [number, number]; target: number; seed: number; hairs: number; id: number; style?: Style; wider?: number }> = {
  midvinter: { at: [-41300, 27450], target: 5000, seed: 20000 /* the first ones lie in the summer forest already */, hairs: 1, id: 745000 },
  // Along the river that has frozen over: fast and flowing, with room to let the tail out
  isalven: { at: [-52800, 11900], target: 4500, seed: 120000, hairs: 0, id: 746000, wider: 0.45, style: { mix: [0.02, 0.05, 0.14, 0.28, 0.30, 0.21], straights: [0.26, 0.74], jumps: 1 } },
  // Where the wolf went: narrower still, and it never went straight
  vargsparet: { at: [-33150, 44600], target: 5300, seed: 220000, hairs: 6, id: 747000, wider: -0.15, style: { mix: [0.16, 0.22, 0.25, 0.19, 0.12, 0.06], straights: [0.50, 0.94], jumps: 0, fast: -0.6 } },
  // The long one, over the open hill
  norrsken: { at: [-60400, 33700], target: 6000, seed: 320000, hairs: 2, id: 748000, style: { mix: [0.06, 0.12, 0.18, 0.24, 0.23, 0.17], straights: [0.28, 0.76], jumps: 2 } },
};
const name = process.argv[2] ?? 'kazemori', t0 = performance.now(), f3 = (a: ArrayLike<number>, d: number, n: number) => Array.from({ length: n }, (_, i) => +a[i].toFixed(d));

/** +z is up the slope. */
function route(P: Plan, seed: number): Path | null {
  const R = rng(seed * 7919 + P.origin), q: Path = { x: [], z: [], h: [], k: [], bends: [] }, occ: number[][] = Array.from({ length: dim * dim }, () => []), pick = (a: [number, number]) => a[0] + (a[1] - a[0]) * R(); let side = R() < 0.5 ? -1 : 1, x = -side * (LIM - 60 - R() * 260), z = -LIM + 20 + R() * 160, h = side * (Math.PI / 2 - 0.1);
  const put = (len: number, k0: number, k1: number): boolean => { for (let i = 0; i < len; i++) { const k = k0 + (k1 - k0) * ((i + 0.5) / len), n = q.x.length; h += k; x += Math.sin(h); z += Math.cos(h); if (Math.abs(x) > LIM || Math.abs(z) > LIM || n > P.length[1]) return false; q.x.push(x); q.z.push(z); q.h.push(h); q.k.push(k); if (n % 5 === 0) { const cx = Math.floor((x + WORLD / 2) / cell), cz = Math.floor((z + WORLD / 2) / cell); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const m of occ[(cz + b) * dim + cx + a] ?? []) if (n - m > 175 && Math.hypot(q.x[m] - x, q.z[m] - z) < P.apart) return false; occ[cz * dim + cx].push(n); } } return true; };
  const bend = (radius: number, angle: number, dir: number, ease = 0.4): boolean => { const k = dir / radius, tr = Math.round(Math.min(34, Math.max(9, radius * ease))), arc = Math.round(Math.max(3, angle * radius - tr)); q.bends.push({ s: q.x.length, k, angle, len: 2 * tr + arc }); return put(tr, 0, k) && put(arc, k, k) && put(tr, k, 0); };
  if (!put(P.ends[0], 0, 0)) return null;
  for (let l = 0; l < P.legs.length; l++) {
    const L = P.legs[l], aim = side * (Math.PI / 2 - pick(L.up)), parts = Math.round(pick([L.parts[0] - 0.49, L.parts[1] + 0.49])); let last = 0;
    for (let i = 0; i < parts; i++) {
      let r = R(), m = L.mix[0]; for (m of L.mix) if ((r -= m[0]) <= 0) break; const radius = m[1] + (m[2] - m[1]) * R(), off = Math.atan2(Math.sin(aim - h), Math.cos(aim - h)), dir = Math.abs(off) > 0.42 ? Math.sign(off) : last ? -last : R() < 0.5 ? -1 : 1, angle = Math.max(0.28, Math.min(1.5, Math.abs(off) > 0.42 ? Math.abs(off) + R() * 0.5 : 0.34 + R() * (radius < 60 ? 0.95 : 0.5)));
      last = dir; if (!bend(radius, angle, dir)) return null; if (!put(Math.round(pick(L.gaps)), 0, 0)) return null;
    }
    if (l === P.legs.length - 1) break; side = -side; const next = side * (Math.PI / 2 - pick(P.legs[l + 1].up)), dir = side > 0 ? 1 : -1, turn = Math.atan2(Math.sin(next - h), Math.cos(next - h)); let a = dir > 0 ? (turn > 0 ? turn : turn + 2 * Math.PI) : turn < 0 ? -turn : 2 * Math.PI - turn; if (a > 3.6) a = 2 * Math.PI - a; if (a < 1.9 || a > 3.3) return null;
    if (parts && !put(Math.round(24 + R() * 40), 0, 0) || !bend(pick(P.hair), a, dir, 0.7)) return null; if (!put(Math.round(P.legs[l + 1].parts[1] ? 20 + R() * 30 : pick(P.legs[l + 1].gaps)), 0, 0)) return null;
  }
  return put(P.ends[1], 0, 0) && q.x.length >= P.length[0] && P.fits(q) ? q : null;
}
const grade = (r: number): number => r < 20 ? 0 : r < 38 ? 2 : r < 62 ? 3 : r < 100 ? 4 : r < 165 ? 5 : 6;

/** Hills that pass through the road, smooth in between and even again at the rim. */
const G = 65, step = WORLD / (G - 1);
function hillsAround(Q: Path, y: Float64Array, own: number, wild: [number, number], rough: number, origin: number): Alps['hills'] {
  const n = y.length, H = new Float64Array(G * G), W = new Float64Array(G * G), dist = new Float64Array(G * G).fill(1e9); let sx = 0, sz = 0, sy = 0, m = 0; for (let i = 0; i < n; i += 4) { sx += Q.x[i]; sz += Q.z[i]; sy += y[i]; m++; } sx /= m; sz /= m; sy /= m;
  let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0; for (let i = 0; i < n; i += 4) { const a = Q.x[i] - sx, b = Q.z[i] - sz, c = y[i] - sy; xx += a * a; zz += b * b; xz += a * b; xy += a * c; zy += b * c; } const D = xx * zz - xz * xz, gx = own * (xy * zz - zy * xz) / D, gz = own * (zy * xx - xy * xz) / D, plane = (x: number, z: number) => sy + gx * (x - sx) + gz * (z - sz) + rough * (0.7 * vnoise(x / 420, z / 420, 90 + origin % 7) + 0.3 * vnoise(x / 190, z / 190, 97 + origin % 7));
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = i * step - WORLD / 2, z = j * step - WORLD / 2, k = j * G + i; let a = 0, b = 0, d0 = 1e9; for (let s = 0; s < n; s += 3) { const d = Math.hypot(Q.x[s] - x, Q.z[s] - z); d0 = Math.min(d0, d); if (d < 48) { const w = Math.exp(-((d / 17) ** 2)); a += w * (y[s] - plane(Q.x[s], Q.z[s])); b += w; } } dist[k] = d0; if (b > 0.02) { W[k] = 1; H[k] = a / b; } if (!W[k] && (i === 0 || j === 0 || i === G - 1 || j === G - 1)) W[k] = 1; }
  for (let it = 0; it < 3000; it++) for (let j = 1; j < G - 1; j++) for (let i = 1; i < G - 1; i++) { const k = j * G + i; if (!W[k]) H[k] += 1.7 * ((H[k - 1] + H[k + 1] + H[k - G] + H[k + G]) / 4 - H[k]); }
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) H[j * G + i] += plane(i * step - WORLD / 2, j * step - WORLD / 2); return { n: G, h: Array.from(H, v => +v.toFixed(2)), wild: Array.from(dist, d => +(wild[1] * sst(wild[0], wild[0] + 140, d)).toFixed(3)) };
}
/** How much room there is beside the road before another part of it begins, per metre and side. */
function rooms(st: Stage, Q: Path, width: number[]): [Float64Array, Float64Array] {
  const n = st.n, p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; return [1, -1].map(sd => {
    const room = new Float64Array(n); for (let i = 0; i < n; i++) { let r = 36; for (let d = 6; d <= 42; d += 1) { const q = st.place(i, sd * (width[i] / 2 + d)); if (!st.project(q.x, q.z, p) || Math.abs(p.s - i) > 45) { r = d - 6; break; } } let bent = 0; for (let j = Math.max(0, i - 14); j <= Math.min(n - 1, i + 14); j++) bent = Math.max(bent, Q.k[j] * sd); if (bent > 1 / 60) r = Math.min(r, 0.86 / bent - width[i] / 2 - 3); /* inside a bend the place closest to the road jumps along it, beyond its centre */ room[i] = Math.max(5, Math.min(34, r)); }
    let low: Float64Array = new Float64Array(n); for (let i = 0; i < n; i++) { let m = 99; for (let j = Math.max(0, i - 18); j <= Math.min(n - 1, i + 18); j++) m = Math.min(m, room[j]); low[i] = m; } low = smooth(low, n, 9, 2); return low;
  }) as [Float64Array, Float64Array];
}
const report = (D: StageData): void => { let climb = 0, fall = 0; for (let i = D.startS; i < D.finishS; i++) { const d = D.y[i + 1] - D.y[i]; if (d > 0) climb += d; else fall -= d; } const kinds: Record<string, number> = {}; for (const e of D.alps!.edges) kinds[e.kind] = (kinds[e.kind] ?? 0) + e.to - e.from; const N = D.notes; writeFileSync(`public/assets/stage/${name}.json`, JSON.stringify(D)); console.log(`${name}: ${D.length} m, up ${climb.toFixed(0)} m, down ${fall.toFixed(0)} m, ${N.filter(q => q.dir).length} corners, ${N.filter(q => q.dir && q.grade === 0).length} hairpins, ${N.filter(q => q.extra).length} jumps and crests; edges ${JSON.stringify(kinds)}; ${((performance.now() - t0) / 1000).toFixed(0)} s, ${(JSON.stringify(D).length / 1024).toFixed(0)} kB`); };

if (SNOW[name]) {
  // ---- Sweden: a road that follows the hills, between two walls of ploughed snow ----
  const P = SNOW[name]; setTerrain(P.at); const B = buildLayout(P.target, Number(process.argv[3] ?? P.seed), 60000, P.hairs, P.style), n = B.x.length, H: number[] = []; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) H.push(+baseHeight(i * step - WORLD / 2, j * step - WORLD / 2).toFixed(2));
  // The hills on their coarse net are a little off the real ones: the road decides what is right close by
  const Q: Path = { x: B.x, z: B.z, h: B.heading, k: B.curv, bends: [] }, y = Float64Array.from(B.y), W0 = hillsAround(Q, y, 0, [0, 0], 0, 0), sy = (() => { let a = 0, m = 0; for (let i = 0; i < n; i += 4) { a += y[i]; m++; } return a / m; })(); void sy;
  const near = new Float64Array(G * G).fill(1e9); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) for (let s = 0; s < n; s += 4) near[j * G + i] = Math.min(near[j * G + i], Math.hypot(B.x[s] - i * step + WORLD / 2, B.z[s] - j * step + WORLD / 2)); const hills: Alps['hills'] = { n: G, h: H.map((v, k) => +(v + (W0.h[k] - v) * (1 - sst(20, 75, near[k]))).toFixed(2)), wild: Array.from(near, d => +(0.12 * sst(70, 200, d)).toFixed(3)) };
  const ks = smooth(Float64Array.from(B.curv, Math.abs), n, 12, 2), width = Array.from({ length: n }, (_, i) => +(4.55 + (P.wider ?? 0) + Math.min(1.9, ks[i] * 34) + 0.25 * vnoise(i / 70, 0.5, 11)).toFixed(3)), full = (v: number) => Array<number>(n).fill(v);
  const D: StageData = { seed: P.id + B.seed % 1000, length: n - 1, x: B.x, z: B.z, y: B.y, heading: B.heading, curv: B.curv, width, mud: full(0), notes: B.notes, startS: B.startS, finishS: n - 91, land: 'midvinter', alps: { hills, ice: full(0), snow: full(1), rise: [full(0), full(0)], span: [full(30), full(30)], edges: [1, -1].map((side): Edge => ({ from: 0, to: n - 1, side: side as 1 | -1, kind: 'bank' })), lamps: [], houses: [], treeline: 1e4, snowline: -1e4 } };
  const st = new Stage(D), room = rooms(st, Q, width); D.alps!.span = room.map(r => f3(r, 2, n)) as [number[], number[]]; report(D);
} else {
  const P = PLANS[name]; if (!P) throw new Error(`which one? ${[...Object.keys(PLANS), ...Object.keys(SNOW)].join(' ')}`); const first = Number(process.argv[3] ?? P.seed); let q: Path | null = null, seed = first; for (; !q && seed < first + 40_000_000; seed++) q = route(P, seed); if (!q) throw new Error('nothing fits'); seed--; const pass = P.land === 'touge', Q = pass && !P.up ? turned(q) : q, n = Q.x.length, startS = 45, finishS = n - 96, U = (i: number) => Math.max(0, Math.min(1, (i - startS) / (finishS - startS))), R = rng(P.origin * 1000 + 17);
  const notes: Note[] = Q.bends.map(b => { const r = 1 / Math.abs(b.k); return { s: b.s, dir: Math.sign(b.k) as 1 | -1, grade: grade(r), angle: +(b.angle * 57.3).toFixed(1), radius: +r.toFixed(1) }; }), tight = smooth(Float64Array.from(Q.k, Math.abs), n, 14, 2);
  // ---- Heights. The pass goes down all the way, gentler in the hairpins; the Greek road climbs over a shoulder of the hill and never lies still ----
  const g = new Float64Array(n), y = new Float64Array(n); for (let i = 0; i < n; i++) { const u = U(i), calm = 1 - 0.5 * sst(0.02, 0.06, tight[i]);
    g[i] = pass ? -(0.066 + 0.014 * Math.sin(u * 15 + 1) + 0.020 * vnoise(i / 120, 4.5, 81)) * calm * (i < 90 ? 0.25 : 1) * (i > finishS - 40 ? 0.4 : 1) : ((P.slope ? P.slope(u) : 0.052 * Math.cos(Math.PI * Math.min(1, u * 1.04))) + 0.060 * vnoise(i / 95, 4.5, 83) + 0.045 * vnoise(i / 41, 9.5, 84)) * calm * (i < 80 || i > finishS - 30 ? 0.3 : 1); g[i] = pass ? Math.max(-0.105, Math.min(-0.012, g[i])) : Math.max(-0.125, Math.min(0.125, g[i])); }
  { const gs = smooth(g, n, pass ? 22 : 13, 2); for (let i = 1; i < n; i++) y[i] = y[i - 1] + (P.up ? -gs[i] : gs[i]); }
  if (!pass) { // Small jumps wherever the road is straight enough to land on, crests between them
    const [every, share, more] = P.jumps ?? [105, 0.72, 0]; let last = 130; for (let i = 190; i < finishS - 120; i += 3) { let bent = 0; for (let k = i - 16; k < i + 42; k++) bent = Math.max(bent, Math.abs(Q.k[k])); if (i - last < every || bent > 1 / 210) continue; const jump = R() < share, h = jump ? 0.72 + more + 0.34 * R() : 0.5 + 0.35 * R(), up = jump ? 12 + Math.round(R() * 3 + Math.max(0, more) * 9) : 21, down = jump ? 28 + Math.round(Math.max(0, more) * 40) : 27; for (let k = -up; k <= down; k++) { const t = k < 0 ? 1 + k / up : 1 - k / down; y[i + k] += h * t * t * (3 - 2 * t); } notes.push({ s: i, dir: 0, grade: 6, angle: 0, radius: 0, extra: jump ? 'jump' : 'crest' }); last = i; } notes.sort((a, b) => a.s - b.s); }
  const low = Math.min(...y); for (let i = 0; i < n; i++) y[i] -= low;
  const hills = hillsAround(Q, y, 1, pass ? [70, 0.75] : [60, 1], pass ? 0 : 46, P.origin), wide = smooth(Float64Array.from(Q.k, k => Math.max(0, Math.min(1, (Math.abs(k) - 0.012) / 0.055))), n, 12, 2), width = Array.from({ length: n }, (_, i) => +(pass ? 6.7 + 2.7 * wide[i] + 0.15 * vnoise(i / 60, 0.5, 11) : 5.35 + (P.wider ?? 0) + 2.7 * wide[i] + 0.55 * vnoise(i / 48, 0.5, 12)).toFixed(3)), zero = () => Array<number>(n).fill(0);
  const alps: Alps = { hills, ice: zero(), snow: zero(), rise: [zero(), zero()], span: [Array(n).fill(30), Array(n).fill(30)], edges: [], lamps: [], houses: [], treeline: 1e4, snowline: 1e4 }, D: StageData = { seed: 700000 + P.origin * 1000 + seed % 1000, length: n - 1, x: f3(Q.x, 4, n), z: f3(Q.z, 4, n), y: f3(y, 4, n), heading: f3(Q.h, 6, n), curv: f3(Q.k, 7, n), width, mud: zero(), notes, startS, finishS, land: P.land, alps };
  // ---- Beside the road: where the hill goes up and where down ----
  const st = new Stage(D), room = rooms(st, Q, width); setTerrain(undefined, hills); const tilt = new Float64Array(n); for (let i = 0; i < n; i++) { const a = st.place(i, 26), b = st.place(i, -26); tilt[i] = baseHeight(a.x, a.z) - baseHeight(b.x, b.z); } const lean = smooth(tilt, n, 14, 2), curve = smooth(Float64Array.from(Q.k), n, 10, 2);
  for (const k of [0, 1] as const) { const sd = k ? -1 : 1, low = room[k]; alps.span[k] = f3(low, 2, n); const amp = new Float64Array(n); for (let i = 0; i < n; i++) { const inside = lean[i] * sd, v = vnoise(i / 52, k * 9 + 0.5, 82 + P.origin % 5), fit = sst(9, 24, low[i]); let a = 0; if (inside > 0.8) a = pass ? Math.max(0, 2.6 + 3.2 * v + Math.min(2.5, inside * 0.3)) : Math.max(0, 1.5 + 4.2 * v + Math.min(1.8, inside * 0.25)); else if (inside < -0.8) a = -Math.max(0, (pass ? 3.4 : 2.6) + 5 * v + Math.min(5, -inside * 0.5)); amp[i] = a > 0 ? Math.min(a, low[i] * 0.42) * fit : Math.max(a, -low[i] * 0.42) * fit; } alps.rise[k] = f3(smooth(amp, n, 7, 2), 2, n); }
  // ---- Edges, where the finished ground asks for them ----
  const done = new Stage(D), falls = [1, -1].map(sd => { const f = new Uint8Array(n); for (let i = 0; i < n; i++) for (const e of [4, 7, 10]) if (y[i] - done.place(i, sd * (width[i] / 2 + e)).y > 1.1 + e * 0.12) { f.fill(1, Math.max(0, i - 6), Math.min(n, i + 7)); break; } return f; });
  const E = rng(P.origin * 77 + 3), add = (from: number, to: number, side: 1 | -1, kind: EdgeKind) => { if (to - from > 3) alps.edges.push({ from: Math.round(from), to: Math.round(to), side, kind }); };
  for (const k of [0, 1] as const) { const sd = (k ? -1 : 1) as 1 | -1, A = alps.rise[k], must = new Uint8Array(n); for (let j = 0; j < n; j++) if (Q.k[j] * sd < -1 / 60) must.fill(1, Math.max(0, j - 14), Math.min(n, j + 15)); let i = 8;
    while (i < n - 8) { let j = i; const run = (f: (j: number) => boolean) => { while (j < n - 8 && f(j)) j++; return Math.max(1, j - i); };
      if (pass) { // A rail along every drop and round the outside of every bend. Under the slope a gutter, and here and there a wall of concrete that holds it
        // Inside a hairpin there is neither: only the gutter, and some hang a wheel in it
        const inner = (j: number): boolean => { for (let q = Math.max(0, j - 9); q <= Math.min(n - 1, j + 9); q++) if (Q.k[q] * sd > 1 / 22) return true; return false; }; if (inner(i)) { i += run(inner); continue; }
        const open = (j: number) => !inner(j) && (falls[k][j] === 1 || A[j] < -0.5 || must[j] === 1 && A[j] < 1.5 || lean[j] * sd < -0.4); if (open(i)) { const len = run(open); add(i, i + len, sd, 'rail'); i += len; } else if (A[i] > 2.4 && E() < 0.35) { const most = 16 + E() * 50, len = run(j => j < i + most && A[j] > 1.8); add(i, i + len, sd, 'wall'); i += len + 14; } else i += 1;
      } else if (A[i] > 1.5) { const len = run(j => A[j] > 1.1); add(i, i + len, sd, 'rock'); i += len; } else if (must[i] && A[i] < 0.5) { const len = run(j => must[j] === 1 && A[j] <= 1.5); if (E() < 0.62) add(i, i + len, sd, E() < 0.7 ? 'wall' : 'rail'); i += len; } else if (A[i] < -1 && E() < 0.4) { const most = 14 + E() * 46, len = run(j => j < i + most && A[j] <= 1.5); add(i, i + len, sd, 'wall'); i += len + 4 + Math.round(E() * 20); } else i += 10 + Math.round(E() * 20);
    } }
  for (const s of [startS + 14, finishS - 6, finishS + 16]) for (const sd of [1, -1] as const) alps.lamps.push({ s, side: sd }); void curve; report(D);
}
