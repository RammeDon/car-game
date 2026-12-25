/**
 * The roads of Rally Långåsen: fast, with big jumps, in the manner of Ouninpohja in Finland. The order of straights, bends and jumps is fixed;
 * a search finds radii, angles and directions that fit the map without two parts coming closer than 78 m, and a piece of hills to lay it in.
 * npx tsx tools/stage/fast.ts [fast|flygrakan|sjubackar|storsvangen] [first seed]
 */
import { writeFileSync } from 'node:fs';
import { baseHeight, type Note, rng, setTerrain, smooth, type StageData, vnoise, WORLD } from '../../src/game/layout.ts';

/** Straight: length from-to, jump kind and where on it. Bend: radius from-to, angle from-to in degrees. */
type Part = { s: [number, number]; jump?: 'jump' | 'big' | 'last' | 'crest'; at?: number } | { r: [number, number]; a: [number, number]; same?: boolean };
/** `range`: metres between the lowest and the highest place the hills should have. */
const PLANS: Record<string, { seed: number; range: number; parts: Part[] }> = {
  fast: { seed: 1, range: 42, parts: [
    // 1 Flat out
    { s: [350, 390] }, { r: [250, 320], a: [24, 42] }, { s: [350, 380], jump: 'jump', at: 0.50 }, { r: [145, 180], a: [40, 65] }, { s: [170, 210], jump: 'crest', at: 0.5 }, { r: [88, 105], a: [60, 95] },
    // 2 Jumps
    { s: [390, 430], jump: 'big', at: 0.56 }, { r: [270, 340], a: [20, 38] }, { s: [300, 330], jump: 'jump', at: 0.46 }, { r: [155, 190], a: [38, 60] }, { s: [400, 440], jump: 'big', at: 0.55 },
    // 3 Fast bends with one hard braking point
    { r: [50, 58], a: [70, 105] }, { s: [95, 130] }, { r: [130, 155], a: [38, 58] }, { s: [40, 65] }, { r: [130, 160], a: [38, 58], same: false }, { s: [110, 140], jump: 'crest', at: 0.5 }, { r: [210, 260], a: [28, 45] }, { s: [60, 90] }, { r: [92, 112], a: [60, 110] },
    // 4 Finale: the longest straight with the biggest jump
    { s: [650, 700], jump: 'last', at: 0.50 }, { r: [280, 340], a: [20, 34] }, { s: [290, 330], jump: 'jump', at: 0.42 },
  ] },
  // An airstrip that was never finished: three straights to run out of gears on, and a hard corner at the end of each
  flygrakan: { seed: 149000, range: 30, parts: [
    { s: [240, 280] }, { r: [150, 190], a: [30, 55] }, { s: [660, 720], jump: 'jump', at: 0.40 }, { r: [46, 56], a: [75, 110] }, { s: [120, 160] }, { r: [120, 150], a: [35, 60] }, { r: [170, 220], a: [30, 45], same: false }, { s: [330, 370], jump: 'big', at: 0.48 },
    { r: [92, 112], a: [55, 90] }, { s: [70, 100] }, { r: [54, 64], a: [60, 95], same: false }, { s: [640, 700], jump: 'last', at: 0.52 }, { r: [240, 300], a: [22, 36] }, { s: [180, 220], jump: 'crest', at: 0.5 }, { r: [100, 125], a: [50, 85] }, { s: [560, 610], jump: 'jump', at: 0.36 }, { r: [200, 260], a: [20, 36] },
    { s: [90, 120] }, { r: [58, 70], a: [65, 100] }, { s: [60, 90] }, { r: [84, 104], a: [50, 80], same: false }, { s: [290, 330], jump: 'jump', at: 0.42 }, { r: [150, 200], a: [40, 65] }, { s: [120, 160], jump: 'crest', at: 0.5 }, { r: [110, 140], a: [45, 70], same: false },
  ] },
  // Seven hills in a row, and the road goes over every one of them
  sjubackar: { seed: 26000, range: 48, parts: [
    { s: [300, 330], jump: 'jump', at: 0.55 }, { r: [150, 190], a: [30, 55] }, { s: [300, 330], jump: 'jump', at: 0.42 }, { r: [110, 135], a: [45, 75] }, { s: [340, 380], jump: 'big', at: 0.48 }, { r: [180, 230], a: [28, 46] }, { s: [290, 320], jump: 'jump', at: 0.42 },
    { r: [66, 80], a: [60, 95] }, { s: [130, 160], jump: 'crest', at: 0.5 }, { r: [120, 150], a: [40, 62], same: false }, { s: [350, 390], jump: 'big', at: 0.48 }, { r: [200, 250], a: [24, 40] }, { s: [290, 320], jump: 'jump', at: 0.42 }, { r: [84, 100], a: [55, 85] },
    { s: [300, 330], jump: 'jump', at: 0.42 }, { r: [150, 180], a: [35, 55] }, { s: [120, 150], jump: 'crest', at: 0.5 }, { r: [120, 150], a: [40, 65], same: false }, { s: [290, 320], jump: 'jump', at: 0.42 },
    { r: [56, 66], a: [70, 105] }, { s: [90, 120] }, { r: [90, 115], a: [45, 75], same: false }, { s: [290, 320], jump: 'jump', at: 0.42 }, { r: [170, 220], a: [30, 48] }, { s: [370, 410], jump: 'last', at: 0.48 },
  ] },
  // Hardly a straight in it: long bends that never quite end, taken with the car already sideways for the next one
  storsvangen: { seed: 637000, range: 40, parts: [
    { s: [200, 240] }, { r: [230, 300], a: [55, 85] }, { r: [180, 230], a: [50, 80], same: false }, { s: [60, 90] }, { r: [130, 160], a: [70, 110] }, { r: [150, 190], a: [50, 80], same: false }, { s: [300, 330], jump: 'jump', at: 0.44 },
    { r: [260, 330], a: [45, 70] }, { r: [120, 150], a: [60, 95], same: false }, { s: [90, 120], jump: 'crest', at: 0.5 }, { r: [56, 66], a: [80, 115] }, { s: [80, 120] }, { r: [190, 240], a: [55, 85] }, { r: [220, 280], a: [45, 70], same: false }, { s: [350, 390], jump: 'big', at: 0.48 },
    { r: [140, 170], a: [60, 90] }, { r: [100, 125], a: [55, 85], same: false }, { s: [70, 110] }, { r: [240, 300], a: [50, 75] }, { r: [160, 200], a: [45, 70], same: false }, { s: [130, 160], jump: 'crest', at: 0.5 }, { r: [180, 220], a: [40, 65] },
  ] },
};
const name = process.argv[2] ?? 'fast', PLAN = PLANS[name], PARTS = PLAN?.parts; if (!PLAN) throw new Error(`which one? ${Object.keys(PLANS).join(' ')}`);
const LIM = WORLD / 2 - 135, cell = 40, dim = Math.ceil(WORLD / cell);
interface Path { x: number[]; z: number[]; h: number[]; k: number[]; bends: { s: number; k: number; angle: number }[]; jumps: { s: number; kind: string }[] }
function route(seed: number): Path | null {
  const R = rng(seed), pick = ([a, b]: [number, number]) => a + (b - a) * R(), P: Path = { x: [], z: [], h: [], k: [], bends: [], jumps: [] }, occ: number[][] = Array.from({ length: dim * dim }, () => []); let x = (R() * 2 - 1) * (LIM - 40), z = (R() * 2 - 1) * (LIM - 40), h = R() * 6.2832, last = 0;
  const put = (len: number, k0: number, k1: number): boolean => { for (let i = 0; i < len; i++) { const k = k0 + (k1 - k0) * ((i + 0.5) / len), n = P.x.length; h += k; x += Math.sin(h); z += Math.cos(h); if (Math.abs(x) > LIM || Math.abs(z) > LIM) return false; P.x.push(x); P.z.push(z); P.h.push(h); P.k.push(k); if (n % 6 === 0) { const cx = Math.floor((x + WORLD / 2) / cell), cz = Math.floor((z + WORLD / 2) / cell); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const m of occ[(cz + b) * dim + cx + a] ?? []) if (n - m > 170 && Math.hypot(P.x[m] - x, P.z[m] - z) < 80) return false; occ[cz * dim + cx].push(n); } } return true; };
  if (!put(50, 0, 0)) return null;
  for (const q of PARTS) {
    if ('s' in q) { const L = Math.round(pick(q.s)), s0 = P.x.length; if (!put(L, 0, 0)) return null; if (q.jump) P.jumps.push({ s: Math.round(s0 + L * q.at!), kind: q.jump }); }
    else { const r = pick(q.r), ang = pick(q.a) / 57.3, toC = Math.atan2(-x, -z), e = Math.atan2(Math.sin(toC - h), Math.cos(toC - h)); let dir = R() < 0.62 ? Math.sign(e) || 1 : R() < 0.5 ? -1 : 1; if (q.same === false) dir = -last; last = dir; const k = dir / r, tr = Math.min(60, r * 0.36); P.bends.push({ s: P.x.length, k, angle: ang * dir }); if (!put(Math.round(tr), 0, k) || !put(Math.max(4, Math.round(ang * r - tr)), k, k) || !put(Math.round(tr), k, 0)) return null; }
  }
  return put(100, 0, 0) ? P : null;
}
const t0 = performance.now(), first = Number(process.argv[3] ?? PLAN.seed); let P: Path | null = null, seed = first; for (; !P && seed < first + 4_000_000; seed++) P = route(seed); if (!P) throw new Error('nothing fits'); seed--;
const n = P.x.length;
/** Zones where the road has to be a straight even slope, so that only the ramp decides how far a car flies. */
const zones = P.jumps.filter(j => j.kind !== 'crest').map(j => [j.s - 80, j.s + 175]);
/** Closest line to `raw` that bends as little as the stiffness of each place asks for (smoothing spline, solved exactly). */
function bendLittle(raw: Float64Array, stiff: Float64Array): Float64Array {
  const a = new Float64Array(n).fill(1), b = new Float64Array(n), c = new Float64Array(n); for (let q = 1; q < n - 1; q++) { const l = stiff[q]; a[q - 1] += l; a[q] += 4 * l; a[q + 1] += l; b[q - 1] -= 2 * l; b[q] -= 2 * l; c[q - 1] += l; }
  const d = new Float64Array(n), e = new Float64Array(n), f = new Float64Array(n), z = new Float64Array(n), y = new Float64Array(n);
  for (let q = 0; q < n; q++) { d[q] = a[q] - (q > 0 ? e[q - 1] ** 2 * d[q - 1] : 0) - (q > 1 ? f[q - 2] ** 2 * d[q - 2] : 0); e[q] = (b[q] - (q > 0 ? e[q - 1] * f[q - 1] * d[q - 1] : 0)) / d[q]; f[q] = c[q] / d[q]; z[q] = raw[q] - (q > 0 ? e[q - 1] * z[q - 1] : 0) - (q > 1 ? f[q - 2] * z[q - 2] : 0); }
  for (let q = n - 1; q >= 0; q--) y[q] = z[q] / d[q] - (q < n - 1 ? e[q] * y[q + 1] : 0) - (q < n - 2 ? f[q] * y[q + 2] : 0); return y;
}
const stiff = new Float64Array(n).fill(5e6); for (const [a, b] of zones) for (let i = Math.max(0, a); i < Math.min(n, b); i++) stiff[i] = 3e10;
/** Height along the road for one piece of hills. */
function lay(origin: [number, number]): { y: Float64Array; off: number; steep: number; slopes: number[]; range: number } {
  setTerrain(origin); const raw = Float64Array.from({ length: n }, (_, i) => baseHeight(P!.x[i], P!.z[i])), y = bendLittle(raw, stiff); let off = 0, steep = 0, lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { off = Math.max(off, Math.abs(y[i] - raw[i])); lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); if (i) steep = Math.max(steep, Math.abs(y[i] - y[i - 1])); }
  return { y, off, steep, slopes: zones.map(([a, b]) => (y[Math.min(n - 1, b - 30)] - y[a + 30]) / (b - a - 60)), range: hi - lo };
}
// Best hills: jumps on a gentle descent, road close to the ground, nothing too steep
let best: { o: [number, number]; score: number } | null = null; for (let i = 0; i < 1500; i++) { const R = rng(seed * 31 + i), o: [number, number] = [Math.round(3000 + R() * 60000), Math.round(3000 + R() * 60000)], q = lay(o), score = -Math.max(0, q.off - 5) * 4 - Math.max(0, q.steep - 0.075) * 400 - q.slopes.reduce((a, v) => a + Math.max(0, v + 0.012) * 160 + Math.max(0, -0.045 - v) * 160, 0) - Math.abs(q.range - PLAN.range) * 0.05; if (!best || score > best.score) best = { o, score }; }
const { y, off, range, slopes, steep } = lay(best!.o);
/** Up along a curve that is steepest at the lip, then a long slope to land on. */
const SHAPE: Record<string, { h: number; up: number; down: number }> = { crest: { h: 0.75, up: 26, down: 34 }, jump: { h: 1.45, up: 28, down: 62 }, big: { h: 3.0, up: 44, down: 108 }, last: { h: 3.8, up: 50, down: 116 } };
for (const j of P.jumps) { const { h, up, down } = SHAPE[j.kind]; for (let i = -up; i <= down; i++) { const t = i < 0 ? 1 + i / up : 1 - i / down; y[j.s + i] += j.kind === 'crest' ? h * t * t * (3 - 2 * t) : i < 0 ? h * t ** 1.65 : h * t * t * (3 - 2 * t); } } // steepest where a fast car comes down
const notes: Note[] = [...P.bends.map(b => { const r = 1 / Math.abs(b.k); return { s: b.s, dir: Math.sign(b.k) as 1 | -1, grade: r < 38 ? 2 : r < 62 ? 3 : r < 115 ? 4 : r < 200 ? 5 : 6, angle: Math.abs(b.angle) * 57.3, radius: r }; }), ...P.jumps.map(j => ({ s: j.s, dir: 0 as const, grade: 6, angle: 0, radius: 0, extra: j.kind === 'last' ? 'big' : j.kind }))].sort((a, b) => a.s - b.s);
const ks = smooth(Float64Array.from(P.k, Math.abs), n, 12, 2), width = Array.from({ length: n }, (_, i) => 7.1 + Math.min(1.1, ks[i] * 60) + 0.35 * vnoise(i / 70, 0.5, 11)), mud = Array.from({ length: n }, (_, i) => Math.max(0, Math.min(0.55, (vnoise(i / 90, 8.5, 13) - 0.72) * 2.4)));
const f = (a: ArrayLike<number>, d: number) => Array.from({ length: n }, (_, i) => +a[i].toFixed(d));
const data: StageData = { seed: 900000 + seed % 90000, length: n - 1, x: f(P.x, 4), z: f(P.z, 4), y: f(y, 4), heading: f(P.h, 6), curv: f(P.k, 7), width: f(width, 3), mud: f(mud, 3), notes, startS: 45, finishS: n - 100, origin: best!.o };
writeFileSync(`public/assets/stage/${name}.json`, JSON.stringify(data));
console.log(`${name}: seed ${seed}, ${n - 1} m, hills at ${best!.o}, road up to ${off.toFixed(1)} m off the natural ground, ${range.toFixed(0)} m between lowest and highest, steepest ${(steep * 100).toFixed(1)} %, slope at the jumps ${slopes.map(v => (v * 100).toFixed(1)).join(' / ')} %, ${((performance.now() - t0) / 1000).toFixed(0)} s`); console.log(notes.map(q => `${q.s} ${q.extra ?? (q.dir > 0 ? 'L' : 'R') + q.grade}`).join(', '));
