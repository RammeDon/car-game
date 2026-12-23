import { rng, vnoise } from './layout.ts';
import type { RoadPoint, Stage } from './stage.ts';

/**
 * Side roads of the forest stages: narrow gravel with grass between the wheel lines, which leave the stage at a junction and bend off
 * between the trees. A rally runs on public roads that are closed for the day, so every one of them is blocked at its mouth.
 */
export interface Lane {
  /** Where it leaves the stage, and to which side. */ s: number; side: 1 | -1; /** One point per metre, from the edge of the stage outwards. */ x: Float64Array; z: Float64Array; y: Float64Array; hd: Float64Array; n: number;
  /** Half the width of the gravel. */ half: number; /** Side of the lay-by where cars are parked, seen outwards: 1 left, -1 right. */ bay: 1 | -1; /** A cottage stands on a yard at its end. */ home: boolean;
}
/** Metres along the lane where the lay-by begins and ends, and how much wider the road is there. */
export const BAY = { from: 13, to: 33, wide: 2.7 }, YARD = 9;
const LONG = 46, sst = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Metres from the middle of the lane to the edge of its gravel at `t` metres from the stage; `q` is the side, 1 left. Wide at the mouth, where cars turn. */
export const halfAt = (l: Lane, t: number, q: number): number => l.half + (t < 7 ? 3.0 * (1 - Math.max(0, t) / 7) ** 2 : 0) + (q * l.bay > 0 ? BAY.wide * sst(BAY.from - 3, BAY.from + 1, t) * (1 - sst(BAY.to - 1, BAY.to + 3, t)) : 0);

/** Looks for places where a road could really branch off: on a straight piece, over gentle ground, clear of every other part of the stage. `raw` is the ground without side roads. */
export function findLanes(stage: Stage, raw: (x: number, z: number) => number): Lane[] {
  const out: Lane[] = [], R = rng(stage.data.seed + 1207), p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }, { startS, finishS, notes } = stage.data;
  const attempt = (s: number, side: 1 | -1, turn: number, k: number, home: boolean): { lane: Lane; cost: number } | null => {
    const w = stage.at(stage.w, s) / 2, hs = stage.at(stage.hd, s), kv = Math.abs(stage.at(stage.kv, s)); if (kv > 0.012) return null;
    // Left of the way ahead is +90 degrees; the lane leans forward or back by `turn`
    let h = hs + side * (Math.PI / 2 - turn), x = stage.at(stage.px, s) + Math.cos(hs) * side * w, z = stage.at(stage.pz, s) - Math.sin(hs) * side * w; const n = LONG + 1, L: Lane = { s, side, x: new Float64Array(n), z: new Float64Array(n), y: new Float64Array(n), hd: new Float64Array(n), n, half: 1.75, bay: 1, home }; let cost = kv * 400;
    for (let i = 0; i < n; i++) { L.x[i] = x; L.z[i] = z; L.hd[i] = h; L.y[i] = raw(x, z); if (i > 5) { const far = home ? YARD : 3; if (!stage.project(x, z, p)) return null; const off = p.dist - stage.at(stage.w, p.s) / 2; if (Math.abs(p.s - s) > 45 && off < 40 || off < i * 0.5 || i > n - 8 && off < far + 12) return null; } if (i > 8) h += k * sst(8, 20, i); x += Math.sin(h); z += Math.cos(h); }
    // Smoothed, not steeper than one in seven, and starting exactly at the edge of the stage
    const y0 = L.y[0], smooth = Float64Array.from(L.y); for (let r = 0; r < 4; r++) { const q = Float64Array.from(smooth); for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let j = -5; j <= 5; j++) if (i + j >= 0 && i + j < n) { a += q[i + j]; c++; } smooth[i] = a / c; } }
    let y = y0; for (let i = 0; i < n; i++) { const want = i < 3 ? y0 : smooth[i], lim = i < 5 ? 0.05 : 0.14; if (i) y += Math.max(-lim, Math.min(lim, want - y)); cost += Math.abs(y - L.y[i]) * 0.35; L.y[i] = y; } for (let r = 0; r < 2; r++) { const q = Float64Array.from(L.y); for (let i = 2; i < n - 2; i++) L.y[i] = (q[i - 2] + q[i - 1] + q[i] + q[i + 1] + q[i + 2]) / 5; }
    if (home) for (let a = 0; a < 6; a++) cost += Math.abs(raw(x + Math.cos(a) * 7, z + Math.sin(a) * 7) - y) * 1.6; for (const e of notes) if (e.dir && Math.abs(e.s - s) < 12) cost += 6; L.bay = R() < 0.5 ? 1 : -1; return { lane: L, cost };
  };
  const step = 560, first = startS + 170; for (let k = 0; first + k * step < finishS - 90; k++) {
    let best: { lane: Lane; cost: number } | null = null; const home = k % 2 === 0; for (let t = 0; t < 46; t++) { const s = first + k * step + (R() - 0.5) * 330, side = R() < 0.5 ? 1 : -1, turn = (R() - 0.5) * 0.9, bend = (R() < 0.5 ? 1 : -1) * (0.012 + R() * 0.02), q = s < first - 60 || s > finishS - 90 ? null : attempt(s, side as 1 | -1, turn, bend, home); if (q && (!best || q.cost < best.cost)) best = q; }
    if (best && best.cost < (home ? 90 : 75) && out.every(l => Math.abs(l.s - best.lane.s) > 230)) out.push(best.lane);
  }
  return out;
}

/** Finds the nearest side road for a place, fast enough to be asked for every half metre of the map. */
export class LaneMap {
  private cells = new Map<number, number[]>(); /** Distance along the lane, across it (left positive) and which lane. */ t = 0; d = 0; lane: Lane | null = null;
  constructor(readonly lanes: Lane[]) { lanes.forEach((l, k) => { const seen = new Set<number>(), add = (x: number, z: number, r: number) => { for (let a = Math.floor((x - r) / 8); a <= Math.floor((x + r) / 8); a++) for (let b = Math.floor((z - r) / 8); b <= Math.floor((z + r) / 8); b++) { const c = a * 65536 + b; if (!seen.has(c)) { seen.add(c); const q = this.cells.get(c); if (q) q.push(k); else this.cells.set(c, [k]); } } }; for (let i = 0; i < l.n; i += 2) add(l.x[i], l.z[i], i < 9 ? 15 : 13); if (l.home) { const e = l.n - 1; add(l.x[e], l.z[e], YARD + 11); } }); }
  /** False where no lane is near. Otherwise `lane`, `t` and `d` tell where on it. */
  find(x: number, z: number): boolean {
    const q = this.cells.get(Math.floor(x / 8) * 65536 + Math.floor(z / 8)); if (!q) return false; let m = 1e9; this.lane = null;
    for (const k of q) { const l = this.lanes[k]; let b = 0, bd = 1e9; for (let i = 0; i < l.n; i++) { const dx = x - l.x[i], dz = z - l.z[i], e = dx * dx + dz * dz; if (e < bd) { bd = e; b = i; } } if (bd > 400 || bd >= m) continue; m = bd; const sh = Math.sin(l.hd[b]), ch = Math.cos(l.hd[b]), dx = x - l.x[b], dz = z - l.z[b]; this.lane = l; this.t = b + dx * sh + dz * ch; this.d = dx * ch - dz * sh; } return this.lane !== null;
  }
  /** Height of the lane at the place found last. */
  height(): number { const l = this.lane!, t = Math.max(0, Math.min(l.n - 1.001, this.t)), i = Math.floor(t), f = t - i; return l.y[i] * (1 - f) + l.y[i + 1] * f; }
  /** Metres from the edge of the gravel or the yard, negative on it, at the place found last. */
  edge(x: number, z: number): number { const l = this.lane!, e = l.n - 1; let m = this.t > e + 0.5 ? Math.hypot(this.t - e, this.d) - l.half : Math.abs(this.d) - halfAt(l, this.t, Math.sign(this.d)); if (this.t < 0) m = Math.max(m, (-this.t - 2.4) * 4); /* not across the stage to its other side */ if (l.home) m = Math.min(m, Math.hypot(x - l.x[e], z - l.z[e]) - YARD - 2.2 * vnoise(x / 6.5, z / 6.5, 67)); return m; }
}
/** World place `t` metres up the lane and `d` metres to its left. */
export const onLane = (l: Lane, t: number, d: number): { x: number; z: number; yaw: number } => { const i = Math.max(0, Math.min(l.n - 1, Math.round(t))), h = l.hd[i], u = t - i; return { x: l.x[i] + Math.sin(h) * u + Math.cos(h) * d, z: l.z[i] + Math.cos(h) * u - Math.sin(h) * d, yaw: h }; };
