import { type P2, RAMPS, relief, type RoadKind, spot, STROKES, type Stroke, WIDE } from './plan.ts';

/** A piece of road between two junctions, one point every metre or so. Left of the way it runs is +x at heading 0, as everywhere in the game. */
export interface Road {
  id: number; name: string; kind: RoadKind; /** Junctions at both ends. */ a: number; b: number; n: number; /** Metres between two points, and in all. */ step: number; len: number;
  x: Float32Array; y: Float32Array; z: Float32Array; hd: Float32Array; /** Half the tarmac, and the pavement beside it. */ half: number; walk: number; /** On stilts. */ up: boolean;
}
export interface Junction { id: number; x: number; z: number; y: number; ends: { road: number; end: 0 | 1 }[] }
export interface Net { roads: Road[]; nodes: Junction[] }

/** Metres of deck above the streets. */
export const DECK = 8.6;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a)), sst = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A soft curve through the points of a stroke, evenly sampled. */
export function draw(pts: P2[], loop = false, straight = false, step = 4): P2[] {
  const P = pts.map(spot), n = P.length, out: P2[] = []; if (straight || n < 3) { for (let i = 0; i < n - 1; i++) for (let k = 0; k < 64; k++) out.push([P[i][0] + (P[i + 1][0] - P[i][0]) * k / 64, P[i][1] + (P[i + 1][1] - P[i][1]) * k / 64]); out.push(P[n - 1]); return even(out, step); }
  const at = (i: number): P2 => loop ? P[(i + n) % n] : i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : i >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]] : P[i];
  for (let i = 0; i < (loop ? n : n - 1); i++) { // Catmull-Rom, centripetal: no loops where points lie close together
    const q = [at(i - 1), at(i), at(i + 1), at(i + 2)], t = [0]; for (let k = 1; k < 4; k++) t.push(t[k - 1] + Math.max(1e-3, Math.hypot(q[k][0] - q[k - 1][0], q[k][1] - q[k - 1][1])) ** 0.5);
    for (let k = 0; k < 48; k++) { const u = t[1] + (t[2] - t[1]) * k / 48, mix = (a: P2, b: P2, ta: number, tb: number): P2 => [(a[0] * (tb - u) + b[0] * (u - ta)) / (tb - ta), (a[1] * (tb - u) + b[1] * (u - ta)) / (tb - ta)], a1 = mix(q[0], q[1], t[0], t[1]), a2 = mix(q[1], q[2], t[1], t[2]), a3 = mix(q[2], q[3], t[2], t[3]); out.push(mix(mix(a1, a2, t[0], t[2]), mix(a2, a3, t[1], t[3]), t[1], t[2])); }
  } out.push(loop ? out[0] : P[n - 1]); return even(out, step);
}
/** The same line with points at equal distances. */
export function even(p: P2[], step: number): P2[] {
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const L = s[s.length - 1], n = Math.max(1, Math.round(L / step)), out: P2[] = []; let k = 0;
  for (let i = 0; i <= n; i++) { const t = L * i / n; while (k < p.length - 2 && s[k + 1] < t) k++; const f = Math.min(1, (t - s[k]) / Math.max(1e-9, s[k + 1] - s[k])); out.push([p[k][0] + (p[k + 1][0] - p[k][0]) * f, p[k][1] + (p[k + 1][1] - p[k][1]) * f]); } return out;
}
const lengthOf = (p: P2[]): number => p.reduce((a, q, i) => i ? a + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0);

interface Cut { s: number; node: number }
/** Works out junctions and the roads between them from the strokes of the plan. */
export function weave(): Net {
  const strokes: Stroke[] = STROKES.filter(s => s.kind !== 'express'), lines = strokes.map(s => draw(s.pts, s.loop, s.straight)), lens = lines.map(lengthOf), cells = new Map<number, [number, number][]>(), C = 24, key = (x: number, z: number): number => (Math.floor(x / C) + 512) * 1024 + Math.floor(z / C) + 512;
  lines.forEach((l, i) => l.forEach((p, k) => { if (k + 1 < l.length) { const q = key(p[0], p[1]); let c = cells.get(q); if (!c) cells.set(q, c = []); c.push([i, k]); } }));
  // Every place where two lines cross, or where one ends close to another
  const spots: { x: number; z: number; on: Map<number, number> }[] = [], add = (x: number, z: number, i: number, si: number, j: number, sj: number): void => { let best = null as typeof spots[number] | null, least = 30; for (const q of spots) { const d = Math.hypot(q.x - x, q.z - z); if (d < least) { least = d; best = q; } } if (best) { if (!best.on.has(i)) best.on.set(i, si); if (!best.on.has(j)) best.on.set(j, sj); } else spots.push({ x, z, on: new Map([[i, si], [j, sj]]) }); };
  lines.forEach((l, i) => { for (let k = 0; k + 1 < l.length; k++) { const [ax, az] = l[k], bx = l[k + 1][0] - ax, bz = l[k + 1][1] - az, st = lens[i] / (l.length - 1); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const [j, m] of cells.get(key(ax + u * C, az + v * C)) ?? []) { if (j <= i) continue; const [cx, cz] = lines[j][m], dx = lines[j][m + 1][0] - cx, dz = lines[j][m + 1][1] - cz, den = bx * dz - bz * dx; if (Math.abs(den) < 1e-6) continue; const t = ((cx - ax) * dz - (cz - az) * dx) / den, w = ((cx - ax) * bz - (cz - az) * bx) / den; if (t < 0 || t >= 1 || w < 0 || w >= 1) continue; add(ax + bx * t, az + bz * t, i, (k + t) * st, j, (m + w) * lens[j] / (lines[j].length - 1)); } } });
  lines.forEach((l, i) => { if (strokes[i].loop) return; for (const end of [0, l.length - 1]) { const [x, z] = l[end], s = end ? lens[i] : 0; if (spots.some(q => q.on.has(i) && Math.abs(q.on.get(i)! - s) < 30)) continue; let best = 34, at: [number, number] | null = null; lines.forEach((o, j) => { if (j !== i) o.forEach((p, m) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < best) { best = d; at = [j, m]; } }); }); if (at) { const [j, m] = at as [number, number], p = lines[j][m]; add(p[0], p[1], j, m * lens[j] / (lines[j].length - 1), i, s); } } });
  // Ramps begin in the middle of a street: that is a junction as well
  const feet = [...RAMPS.map(r => spot(r.pts[0])), spot(STROKES.find(s => s.name === 'Rainbow Bridge')!.pts.at(-1)!)].map(([x, z]) => { let best = 1e9, at = [0, 0]; lines.forEach((o, j) => o.forEach((p, m) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < best) { best = d; at = [j, m]; } })); const [j, m] = at, p = lines[j][m]; let k = spots.findIndex(q => Math.hypot(q.x - p[0], q.z - p[1]) < 14); if (k < 0) { k = spots.length; spots.push({ x: p[0], z: p[1], on: new Map([[j, m * lens[j] / (lines[j].length - 1)]]) }); } return k; });

  const nodes: Junction[] = spots.map((q, id) => ({ id, x: q.x, z: q.z, y: relief(q.x, q.z), ends: [] })), roads: Road[] = [];
  const lay = (name: string, kind: RoadKind, p: P2[], a: number, b: number, height: ((s: number, x: number, z: number) => number) | null): Road | null => {
    // Both ends come to rest exactly on their junctions
    const L = lengthOf(p); if (L < 6) return null; const A = nodes[a], B = nodes[b], from = [A.x - p[0][0], A.z - p[0][1]], to = [B.x - p[p.length - 1][0], B.z - p[p.length - 1][1]]; let s = 0; const q = p.map((v, i): P2 => { if (i) s += Math.hypot(v[0] - p[i - 1][0], v[1] - p[i - 1][1]); const f = 1 - sst(0, Math.min(L * 0.5, 60), s), g = sst(L - Math.min(L * 0.5, 60), L, s); return [v[0] + from[0] * f + to[0] * g, v[1] + from[1] * f + to[1] * g]; });
    const e = even(q, 1), n = e.length, W = WIDE[kind], up = kind === 'express' || kind === 'ramp', len = lengthOf(e), x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), hd = new Float32Array(n);
    for (let i = 0; i < n; i++) { x[i] = e[i][0]; z[i] = e[i][1]; const u = e[Math.max(0, i - 2)], v = e[Math.min(n - 1, i + 2)]; hd[i] = Math.atan2(v[0] - u[0], v[1] - u[1]); y[i] = height ? height(i * len / (n - 1), x[i], z[i]) : relief(x[i], z[i]); }
    const r: Road = { id: roads.length, name, kind, a, b, n, step: len / (n - 1), len, x, y, z, hd, half: W.road / 2, walk: W.walk, up }; roads.push(r); A.ends.push({ road: r.id, end: 0 }); B.ends.push({ road: r.id, end: 1 }); return r;
  };
  strokes.forEach((S, i) => {
    const cuts: Cut[] = []; spots.forEach((q, node) => { if (q.on.has(i)) cuts.push({ s: q.on.get(i)!, node }); }); cuts.sort((a, b) => a.s - b.s); const l = lines[i], L = lens[i], st = L / (l.length - 1), point = (s: number): P2 => { const u = Math.max(0, Math.min(l.length - 1.001, s / st)), k = Math.floor(u), f = u - k; return [l[k][0] + (l[k + 1][0] - l[k][0]) * f, l[k][1] + (l[k + 1][1] - l[k][1]) * f]; };
    const part = (a: Cut, b: Cut, over = 0): void => { const p: P2[] = [point(a.s)], end = b.s + over; for (let s = a.s + st; s < end - st * 0.5; s += st) p.push(point(over && s >= L ? s - L : s)); p.push(point(b.s)); lay(S.name, S.kind, p, a.node, b.node, null); };
    for (let k = 0; k + 1 < cuts.length; k++) if (cuts[k].node !== cuts[k + 1].node) part(cuts[k], cuts[k + 1]); if (S.loop && cuts.length > 1) part(cuts[cuts.length - 1], cuts[0], L);
  });

  // The expressway. Ramps and the bridge join it in passing: where they come alongside it is one surface
  const loop = STROKES.find(s => s.name === 'Shuto C1')!, ring = draw(loop.pts, true, false, 2), near = (x: number, z: number): number => { let b = 1e9, k = 0; ring.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < b) { b = d; k = i; } }); return k; };
  const joins = [...RAMPS.map(r => near(...spot(r.pts.at(-1)!))), near(...spot(STROKES.find(s => s.name === 'Rainbow Bridge')!.pts[0]))], ids = joins.map(k => { nodes.push({ id: nodes.length, x: ring[k][0], z: ring[k][1], y: DECK, ends: [] }); return nodes.length - 1; }), order = joins.map((k, i) => ({ k, node: ids[i] })).sort((a, b) => a.k - b.k);
  order.forEach((q, i) => { const w = order[(i + 1) % order.length], p: P2[] = []; for (let k = q.k; ; k = (k + 1) % (ring.length - 1)) { p.push(ring[k]); if (k === w.k && p.length > 1) break; } lay(loop.name, 'express', p, q.node, w.node, () => DECK); });
  RAMPS.forEach((r, i) => { const p = draw(r.pts), L = lengthOf(p), f = nodes[feet[i]].y; lay(r.name, 'ramp', p, feet[i], ids[i], s => f + (DECK - f) * sst(14, L * 0.74, s)); });
  { const p = draw(STROKES.find(s => s.name === 'Rainbow Bridge')!.pts), L = lengthOf(p), foot = feet[feet.length - 1]; lay('Rainbow Bridge', 'express', p, ids[ids.length - 1], foot, s => s < L * 0.5 ? DECK + 10 * sst(L * 0.12, L * 0.42, s) : (DECK + 10) * (1 - sst(L * 0.52, L - 12, s))); }
  return trim({ roads, nodes });
}
/** Roads that lead nowhere go, and so do the numbers they leave behind. */
function trim(N: Net): Net {
  const gone = new Set<number>(); for (let again = true; again;) { again = false; for (const q of N.nodes) { const l = q.ends.filter(e => !gone.has(e.road)); if (l.length === 1) { gone.add(l[0].road); again = true; } } }
  const roads = N.roads.filter(r => !gone.has(r.id)), at = new Map(roads.map((r, i) => [r.id, i])), used = N.nodes.filter(q => q.ends.some(e => !gone.has(e.road))), to = new Map(used.map((q, i) => [q.id, i]));
  return { roads: roads.map((r, i) => ({ ...r, id: i, a: to.get(r.a)!, b: to.get(r.b)! })), nodes: used.map((q, i) => ({ ...q, id: i, ends: q.ends.filter(e => !gone.has(e.road)).map(e => ({ ...e, road: at.get(e.road)! })) })) };
}
/** Place on a road, `s` metres from its beginning and `d` to the left. */
export function along(r: Road, s: number, d = 0): { x: number; y: number; z: number; yaw: number } {
  const u = Math.max(0, Math.min(r.n - 1.001, s / r.step)), i = Math.floor(u), f = u - i, yaw = r.hd[i] + wrap(r.hd[i + 1] - r.hd[i]) * f; return { x: r.x[i] + (r.x[i + 1] - r.x[i]) * f + Math.cos(yaw) * d, y: r.y[i] + (r.y[i + 1] - r.y[i]) * f, z: r.z[i] + (r.z[i + 1] - r.z[i]) * f - Math.sin(yaw) * d, yaw };
}
export { sst, wrap };
