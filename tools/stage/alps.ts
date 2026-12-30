/**
 * The roads of the two winter rallies in France. A search lays legs of bends and straights across a mountain side, joined by hairpins, always uphill; then the
 * mountain is shaped around the road, with rock on its inside and a drop on its outside, and walls, rails, snow banks and houses are set.
 * npx tsx tools/stage/alps.ts givre|lacets|combe|gorges|neiges|colblanc|glacier|refuge [first seed]
 */
import { writeFileSync } from 'node:fs';
import { type Alps, baseHeight, type Edge, type EdgeKind, type Note, rng, setTerrain, smooth, type StageData, vnoise, WORLD } from '../../src/game/layout.ts';
import { type RoadPoint, Stage } from '../../src/game/stage.ts';
import { icing } from './ice.ts';
import { turned } from './turned.ts';

interface Plan { file: string; seed: number; legs: number; length: [number, number]; /** Metres between two parts of the road that are not neighbours. */ apart: number; /** How far a leg points up the mountain, radians. */ up: [number, number]; grade: (u: number) => number; snow: (u: number) => number; snowline: number; treeline: number; /** Metres from the start, or from the end where negative. */ village: [number, number]; origin: number;
  /** Found going uphill, driven the other way. */ down?: boolean; /** Bends on a leg: at least, and how many more at most. */ bends?: [number, number]; /** Up to which share of the bends come tight, medium, open; the rest are fast. */ mix?: [number, number, number]; /** Radius of the hairpins. */ hair?: [number, number]; /** Metres of straight before and behind a hairpin. */ rest?: [number, number]; /** How much rock is left beside the road: little above the trees. */ open?: (u: number) => number }
const sst = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PLANS: Record<string, Plan> = {
  givre: { file: 'givre.json', seed: 57990, legs: 7, length: [4950, 5350], apart: 60, up: [0.14, 0.34], grade: u => 0.070 + 0.012 * Math.sin(u * 17) + 0.010 * Math.sin(u * 41 + 1), snow: () => 0, snowline: 0.62, treeline: 0.86, village: [22, 300], origin: 5 },
  neiges: { file: 'neiges.json', seed: 69495, legs: 7, length: [4950, 5350], apart: 60, up: [0.12, 0.36], grade: u => 0.068 + 0.014 * Math.sin(u * 13 + 2) + 0.009 * Math.sin(u * 37), snowline: 0.46, treeline: 0.72, village: [22, 340], origin: 9, snow: u => sst(0.715, 0.775, u), open: u => 1 - 0.75 * sst(0.72, 0.85, u) },
  // Hairpin on hairpin, like the laces of a boot
  lacets: { file: 'lacets.json', seed: 13600, legs: 12, length: [3800, 4600], apart: 40, up: [0.20, 0.36], grade: u => 0.074 + 0.012 * Math.sin(u * 23), snow: () => 0, snowline: 0.70, treeline: 0.92, village: [22, 210], origin: 41, bends: [1, 3], mix: [0.24, 0.60, 0.90], rest: [24, 44] },
  // Down from the pass into the village: fast at the top, tight at the bottom, brakes all the way
  combe: { file: 'combe.json', seed: 900, legs: 6, length: [5150, 5750], apart: 60, up: [0.14, 0.32], grade: u => 0.066 + 0.014 * Math.sin(u * 19 + 1), snow: () => 0, snowline: 0.55, treeline: 0.80, village: [-330, -40], origin: 43, down: true, bends: [5, 3], mix: [0.14, 0.38, 0.72] },
  // Along the gorge: long legs, few hairpins, one bend flowing into the next beside the drop
  gorges: { file: 'gorges.json', seed: 700, legs: 4, length: [5450, 6150], apart: 60, up: [0.10, 0.24], grade: u => 0.036 + 0.014 * Math.sin(u * 21 + 2), snow: () => 0, snowline: 0.80, treeline: 0.72, village: [22, 260], origin: 45, bends: [9, 4], mix: [0.08, 0.34, 0.74], hair: [14, 18] },
  // The snow begins after the first houses and does not end
  colblanc: { file: 'colblanc.json', seed: 1, legs: 7, length: [4850, 5350], apart: 60, up: [0.12, 0.34], grade: u => 0.064 + 0.013 * Math.sin(u * 15 + 1), snow: u => sst(0.27, 0.34, u), snowline: 0.18, treeline: 0.74, village: [22, 300], origin: 47, open: u => 1 - 0.7 * sst(0.74, 0.86, u) },
  // From the snow at the top to dry tarmac at the bottom, and all of it downhill
  glacier: { file: 'glacier.json', seed: 1, legs: 7, length: [5000, 5500], apart: 60, up: [0.12, 0.34], grade: u => 0.062 + 0.013 * Math.sin(u * 17), snow: u => 1 - sst(0.36, 0.43, u), snowline: 0.56, treeline: 0.70, village: [-300, -36], origin: 49, down: true, open: u => 0.35 + 0.65 * sst(0.16, 0.32, u) },
  // Above the trees from the first metre: nothing but snow, sky and a mountain hut
  refuge: { file: 'refuge.json', seed: 1, legs: 5, length: [4150, 4650], apart: 60, up: [0.12, 0.34], grade: u => 0.054 + 0.016 * Math.sin(u * 14 + 2), snow: () => 1, snowline: -0.5, treeline: 0.16, village: [22, 120], origin: 51, bends: [5, 3], mix: [0.14, 0.40, 0.72], open: () => 0.45 },
};
const name = process.argv[2] ?? 'givre', P = PLANS[name], LIM = WORLD / 2 - 150, cell = 40, dim = Math.ceil(WORLD / cell);
interface Path { x: number[]; z: number[]; h: number[]; k: number[]; bends: { s: number; k: number; angle: number; len: number }[] }
/** +z is up the mountain. A leg runs to one side, a little uphill, and ends in a hairpin that sends the next one back. */
function route(seed: number): Path | null {
  const R = rng(seed * 7919 + P.origin), q: Path = { x: [], z: [], h: [], k: [], bends: [] }, occ: number[][] = Array.from({ length: dim * dim }, () => []); let side = R() < 0.5 ? -1 : 1, x = -side * (LIM - 150 - R() * 200), z = -LIM + 30 + R() * 120, h = side * (Math.PI / 2 - 0.1);
  const put = (len: number, k0: number, k1: number): boolean => { for (let i = 0; i < len; i++) { const k = k0 + (k1 - k0) * ((i + 0.5) / len), n = q.x.length; h += k; x += Math.sin(h); z += Math.cos(h); if (Math.abs(x) > LIM || Math.abs(z) > LIM) return false; q.x.push(x); q.z.push(z); q.h.push(h); q.k.push(k); if (n % 5 === 0) { const cx = Math.floor((x + WORLD / 2) / cell), cz = Math.floor((z + WORLD / 2) / cell); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const m of occ[(cz + b) * dim + cx + a] ?? []) if (n - m > 165 && Math.hypot(q.x[m] - x, q.z[m] - z) < P.apart) return false; occ[cz * dim + cx].push(n); } } return true; };
  const bend = (radius: number, angle: number, dir: number, ease = 0.4): boolean => { const k = dir / radius, tr = Math.round(Math.min(34, Math.max(9, radius * ease))), arc = Math.round(Math.max(3, angle * radius - tr)); q.bends.push({ s: q.x.length, k, angle, len: 2 * tr + arc }); return put(tr, 0, k) && put(arc, k, k) && put(tr, k, 0); };
  const [few, more] = P.bends ?? [4, 4], [m1, m2, m3] = P.mix ?? [0.20, 0.48, 0.76], [h0, h1] = P.hair ?? [12, 16.5], [r0, r1] = P.rest ?? [26, 66], ends = P.down ? [150, 95] : [95, 150]; if (!put(ends[0], 0, 0)) return null;
  for (let leg = 0; leg < P.legs; leg++) {
    const aim = side * (Math.PI / 2 - (P.up[0] + (P.up[1] - P.up[0]) * R())), parts = few + Math.floor(R() * more); let last = 0;
    for (let i = 0; i < parts; i++) {
      const r = R(), radius = r < m1 ? 24 + R() * 10 : r < m2 ? 38 + R() * 20 : r < m3 ? 62 + R() * 34 : 100 + R() * 90, off = Math.atan2(Math.sin(aim - h), Math.cos(aim - h)), dir = Math.abs(off) > 0.42 ? Math.sign(off) : last ? -last : R() < 0.5 ? -1 : 1, angle = Math.max(0.26, Math.min(1.45, Math.abs(off) > 0.42 ? Math.abs(off) + R() * 0.45 : 0.32 + R() * (radius < 60 ? 0.85 : 0.5)));
      last = dir; if (!bend(radius, angle, dir)) return null; if (!put(Math.round(r < 0.3 ? 14 + R() * 30 : 28 + R() * (i === 1 ? 150 : 80)), 0, 0)) return null;
    }
    if (leg < P.legs - 1) { side = -side; const next = side * (Math.PI / 2 - 0.22), turn = Math.atan2(Math.sin(next - h), Math.cos(next - h)), dir = side > 0 ? 1 : -1; /* round by the uphill way */ let a = dir > 0 ? (turn > 0 ? turn : turn + 2 * Math.PI) : turn < 0 ? -turn : 2 * Math.PI - turn; if (a > 3.6) a = 2 * Math.PI - a; if (a < 1.9 || a > 3.4) return null; if (!put(r0 + Math.round(R() * (r1 - r0)), 0, 0) || !bend(h0 + R() * (h1 - h0), a, dir, 0.7) || !put(24 + Math.round(R() * 30), 0, 0)) return null; }
  }
  if (!put(ends[1], 0, 0)) return null; return q.x.length >= P.length[0] && q.x.length <= P.length[1] ? q : null;
}
const first = Number(process.argv[3] ?? P.seed), t0 = performance.now(); let Q: Path | null = null, seed = first; for (; !Q && seed < first + 6_000_000; seed++) Q = route(seed); if (!Q) throw new Error('nothing fits'); seed--; if (P.down) Q = turned(Q); const n = Q.x.length, startS = 45, finishS = n - 131, U = (i: number) => (i - startS) / (finishS - startS);
// ---- Heights: always up, gentler in the hairpins ----
const tight = smooth(Float64Array.from(Q.k, Math.abs), n, 14, 2), y = new Float64Array(n); { const g = new Float64Array(n); for (let i = 0; i < n; i++) { const u = Math.max(0, Math.min(1, U(i))); g[i] = (P.grade(u) + 0.022 * vnoise(i / 130, 4.5, 81 + P.origin)) * (1 - 0.45 * sst(0.02, 0.06, tight[i])) * (i < 80 ? 0.35 : 1) * (i > finishS - 30 ? 0.45 : 1); g[i] = Math.max(0.012, Math.min(0.112, g[i])); } const gs = smooth(g, n, 22, 2); for (let i = 1; i < n; i++) y[i] = y[i - 1] + (P.down ? -gs[i] : gs[i]); }
const climb = Math.abs(y[n - 1] - y[0]); if (P.down) for (let i = 0; i < n; i++) y[i] += climb; const [town0, town1] = P.village.map(v => v < 0 ? n + v : v);
// ---- The mountain: a slope, bent so that it passes through the road, smoothly in between and even again at the rim ----
const G = 65, step = WORLD / (G - 1), H = new Float64Array(G * G), W = new Float64Array(G * G), dist = new Float64Array(G * G).fill(1e9); { let sx = 0, sz = 0, sy = 0, m = 0; for (let i = 0; i < n; i += 4) { sx += Q.x[i]; sz += Q.z[i]; sy += y[i]; m++; } sx /= m; sz /= m; sy /= m; let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0; for (let i = 0; i < n; i += 4) { const a = Q.x[i] - sx, b = Q.z[i] - sz, c = y[i] - sy; xx += a * a; zz += b * b; xz += a * b; xy += a * c; zy += b * c; } const D = xx * zz - xz * xz, gx = (xy * zz - zy * xz) / D, gz = (zy * xx - xy * xz) / D, plane = (x: number, z: number) => sy + gx * (x - sx) + gz * (z - sz);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = i * step - WORLD / 2, z = j * step - WORLD / 2, k = j * G + i; let a = 0, b = 0, d0 = 1e9; for (let s = 0; s < n; s += 3) { const d = Math.hypot(Q.x[s] - x, Q.z[s] - z); d0 = Math.min(d0, d); if (d < 48) { const w = Math.exp(-((d / 17) ** 2)); a += w * (y[s] - plane(Q.x[s], Q.z[s])); b += w; } } dist[k] = d0; if (b > 0.02) { W[k] = 1; H[k] = a / b; } if (!W[k] && (i === 0 || j === 0 || i === G - 1 || j === G - 1)) W[k] = 1; }
  for (let it = 0; it < 3000; it++) for (let j = 1; j < G - 1; j++) for (let i = 1; i < G - 1; i++) { const k = j * G + i; if (!W[k]) H[k] += 1.7 * ((H[k - 1] + H[k + 1] + H[k - G] + H[k + G]) / 4 - H[k]); }
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) H[j * G + i] += plane(i * step - WORLD / 2, j * step - WORLD / 2); console.log(`the mountain rises ${(Math.hypot(gx, gz) * 100).toFixed(0)} %`); }
const hills: Alps['hills'] = { n: G, h: Array.from(H, v => +v.toFixed(2)), wild: Array.from(dist, d => +sst(70, 210, d).toFixed(3)) };
// ---- Notes, width ----
const notes: Note[] = Q.bends.map(b => { const r = 1 / Math.abs(b.k); return { s: b.s, dir: Math.sign(b.k) as 1 | -1, grade: r < 20 ? 0 : r < 38 ? 2 : r < 62 ? 3 : r < 100 ? 4 : r < 165 ? 5 : 6, angle: +(b.angle * 57.3).toFixed(1), radius: +r.toFixed(1) }; });
const wide = smooth(Float64Array.from(Q.k, k => Math.max(0, Math.min(1, (Math.abs(k) - 0.012) / 0.055))), n, 12, 2), width = Array.from({ length: n }, (_, i) => 5.9 + 2.5 * wide[i] + 0.35 * vnoise(i / 60, 0.5, 11 + P.origin));
// ---- Snow, with a soft joint. The ice comes last, see ice.ts ----
const snow = Array.from({ length: n }, (_, i) => P.snow(U(i)));
const f = (a: ArrayLike<number>, d: number) => Array.from({ length: n }, (_, i) => +a[i].toFixed(d)), zero = () => Array<number>(n).fill(0);
const alps: Alps = { hills, ice: zero(), snow: f(snow, 3), rise: [zero(), zero()], span: [Array(n).fill(30), Array(n).fill(30)], edges: [], lamps: [], houses: [], treeline: +(P.treeline * climb).toFixed(1), snowline: +(P.snowline * climb).toFixed(1) };
const data: StageData = { seed: 700000 + P.origin * 1000 + seed % 1000, length: n - 1, x: f(Q.x, 4), z: f(Q.z, 4), y: f(y, 4), heading: f(Q.h, 6), curv: f(Q.k, 7), width: f(width, 3), mud: zero(), notes, startS, finishS, alps };
// ---- Beside the road: how much room there is, where the mountain goes up and where down ----
{
  const st = new Stage(data), p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; setTerrain(undefined, hills); const tilt = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = st.place(i, 26), b = st.place(i, -26); tilt[i] = baseHeight(a.x, a.z) - baseHeight(b.x, b.z); } const lean = smooth(tilt, n, 14, 2), curve = smooth(Float64Array.from(Q.k), n, 10, 2);
  for (const k of [0, 1]) {
    const sd = k ? -1 : 1, room = new Float64Array(n); for (let i = 0; i < n; i++) { let r = 36; for (let d = 6; d <= 42; d += 1) { const q = st.place(i, sd * (width[i] / 2 + d)); if (!st.project(q.x, q.z, p) || Math.abs(p.s - i) > 45) { r = d - 6; break; } } let bent = 0; for (let j = Math.max(0, i - 14); j <= Math.min(n - 1, i + 14); j++) bent = Math.max(bent, Q.k[j] * sd); if (bent > 1 / 60) r = Math.min(r, 0.86 / bent - width[i] / 2 - 3); /* inside a bend the place closest to the road jumps along it, beyond its centre */ room[i] = Math.max(5, Math.min(34, r)); }
    let low: Float64Array = new Float64Array(n); for (let i = 0; i < n; i++) { let m = 99; for (let j = Math.max(0, i - 18); j <= Math.min(n - 1, i + 18); j++) m = Math.min(m, room[j]); low[i] = m; } low = smooth(low, n, 9, 2); alps.span[k as 0 | 1] = f(low, 2);
    const amp = new Float64Array(n); for (let i = 0; i < n; i++) { const inside = lean[i] * sd, u = Math.max(0, Math.min(1, U(i))), open = P.open?.(u) ?? 1, v = vnoise(i / 55, k * 9 + 0.5, 82 + P.origin), town = i > town0 - 12 && i < town1 + 14; let a = 0;
      if (inside > 0.8) a = Math.max(0, 3.2 + 5.5 * v + Math.min(3, inside * 0.35)) * open; else if (inside < -0.8) a = -Math.max(0, 4.5 + 6 * v + Math.min(6, -inside * 0.55)); if (town) a *= inside > 0 ? 0.35 : 0.15; const fit = sst(9, 24, low[i]); amp[i] = a > 0 ? Math.min(a, low[i] * 0.42) * fit : Math.max(a, -low[i] * 0.42) * fit; }
    alps.rise[k as 0 | 1] = f(smooth(amp, n, 7, 2), 2);
  }
  // ---- Edges: rock in front of rock; walls, rails and gaps over the drops; snow banks elsewhere ----
  const E = rng(P.origin * 77 + 3), add = (from: number, to: number, side: 1 | -1, kind: EdgeKind) => { if (to - from > 3) alps.edges.push({ from: Math.round(from), to: Math.round(to), side, kind }); };
  for (const k of [0, 1] as const) {
    const sd = (k ? -1 : 1) as 1 | -1, must = new Uint8Array(n); for (let j = 0; j < n; j++) if (Q.k[j] * sd < -1 / 42) for (let q = Math.max(0, j - 12); q <= Math.min(n - 1, j + 12); q++) must[q] = 1; // round the outside of every tight bend something solid, without a gap
    let i = 8; while (i < n - 8) {
      const a = alps.rise[k][i], town = i > town0 && i < town1, fast = Math.abs(curve[i]) < 1 / 90, out = must[i] === 1; let kind: EdgeKind = 'bank', len = 24 + E() * 60;
      if (out && a <= 1.5) { kind = E() < 0.7 ? 'wall' : 'rail'; let j = i; while (j < n - 8 && must[j] && alps.rise[k][j] <= 1.5) j++; len = j - i; } else if (town) { kind = E() < 0.5 ? 'wall' : 'bank'; len = 14 + E() * 22; } else if (a > 1.5) { kind = 'rock'; let j = i; while (j < n - 8 && alps.rise[k][j] > 1.1) j++; len = j - i; } else if (a < -1.2 || out) { const r = E(); kind = out ? (r < 0.72 ? 'wall' : 'rail') : r < 0.46 ? 'wall' : r < 0.70 ? (fast ? 'rail' : 'wall') : 'bank'; len = 18 + E() * 58; let j = i; while (j < i + len && j < n - 8 && !(alps.rise[k][j] > 1.5)) j++; len = j - i; } else { let j = i; while (j < i + len && j < n - 8 && !(alps.rise[k][j] > 1.5)) j++; len = j - i; }
      if (!out) { let j = i; while (j < i + len && j < n - 8 && !(must[j] && alps.rise[k][j] <= 1.5)) j++; len = j - i; } len = Math.max(4, Math.round(len)); add(i, i + len, sd, kind); i += len + (kind === 'wall' && !out && E() < 0.45 ? 4 + Math.round(E() * 7) : 1);
    }
  }
  // ---- The village: houses with their gable to the road, a lamp every 26 m on changing sides ----
  const [v0, v1] = [town0, town1]; let k = 0; for (let s = v0 + 6; s < v1; s += 24 + E() * 5, k++) alps.lamps.push({ s: Math.round(s), side: k % 2 ? 1 : -1 }); for (const sd of [1, -1] as const) for (let s = v0 + 4 + E() * 12; s < v1; s += 15 + E() * 13) { const room = alps.span[sd > 0 ? 0 : 1][Math.round(s)]; if (room < 17 || Math.abs(curve[Math.round(s)]) > 1 / 40) continue; alps.houses.push({ s: Math.round(s), side: sd, e: +(6.6 + E() * 3).toFixed(1), kind: Math.floor(E() * 7) }); }
  for (const s of [startS + 14, finishS - 6, finishS + 16]) for (const sd of [1, -1] as const) if (s > v1 || s < v0) alps.lamps.push({ s, side: sd });
}
await icing(data, name); writeFileSync(`public/assets/stage/${P.file}`, JSON.stringify(data));
const share = (g: (i: number) => boolean) => { let c = 0; for (let i = startS; i < finishS; i++) if (g(i)) c++; return (c / (finishS - startS) * 100).toFixed(0) + ' %'; }, kinds: Record<string, number> = {}; for (const e of alps.edges) kinds[e.kind] = (kinds[e.kind] ?? 0) + e.to - e.from;
console.log(`${name}: seed ${seed}, ${n - 1} m, ${P.down ? 'falls' : 'climbs'} ${climb.toFixed(0)} m, ${notes.length} corners, ${notes.filter(q => q.grade === 0).length} hairpins; snow ${share(i => snow[i] >= 0.5)}; edges ${JSON.stringify(kinds)}, ${alps.houses.length} houses, ${alps.lamps.length} lamps; ${((performance.now() - t0) / 1000).toFixed(0)} s, ${(JSON.stringify(data).length / 1024).toFixed(0)} kB`);
