import type { Obstacle } from '../physics/sim.ts';
import type { EdgeKind } from './layout.ts';
import { type Stage, WALL } from './stage.ts';

/** Length of a piece of wall or rail, metres. */
export const PIECE = 4;
/** One thing at the edge of a mountain road: its middle on the ground, which way it runs, how steeply, and its length. */
export interface Piece { kind: EdgeKind; x: number; y: number; z: number; yaw: number; pitch: number; len: number; side: 1 | -1; s: number; /** First or last of its row. */ end: boolean; n: number }
/** Half length, half height and half depth of what is solid, and how far its middle is from the edge of the tarmac. */
const SOLID: Partial<Record<EdgeKind, { hy: number; hz: number; e: number; up: number }>> = { wall: { hy: 0.42, hz: 0.21, e: WALL - 0.30, up: 0.36 }, rail: { hy: 0.24, hz: 0.09, e: WALL - 0.45, up: 0.60 }, rock: { hy: 1.6, hz: 0.45, e: WALL + 0.55, up: 1.1 } };
/** Sizes of the village houses by kind: half width along the road, half height, half depth. See public/assets/alps/things.json. */
export const HOUSES: [number, number, number][] = [[4.2, 3.6, 3.6], [4.8, 4.0, 4.0], [3.8, 3.4, 3.4], [5.4, 4.0, 4.2], [4.4, 3.8, 3.8], [5.6, 3.6, 4.2], [3.2, 4.4, 4.4]];

/** All walls, rails and rock along the road, piece by piece, so that picture and collision agree. */
export function edgePieces(stage: Stage): Piece[] {
  const A = stage.alps, out: Piece[] = []; if (!A) return out; let n = 0;
  for (const e of A.edges) {
    const S = SOLID[e.kind]; if (!S) continue; let s = e.from; const row: Piece[] = [];
    while (s < e.to && s < stage.n - 3) {
      // As long as measured at the wall: on the outside of a bend that is more than along the middle of the road
      const off = e.side * (stage.at(stage.w, s) / 2 + S.e), len = (q: number) => PIECE / Math.max(0.25, 1 - stage.at(stage.kv, q) * off), ds = len(s + len(s) / 2), m = Math.min(stage.n - 3, s + ds / 2), o = e.side * (stage.at(stage.w, m) / 2 + S.e), a = stage.place(Math.max(0, m - ds / 2), o), b = stage.place(Math.min(stage.n - 2, m + ds / 2), o), y = (a.y + b.y) / 2, c = stage.place(m, o), run = Math.hypot(b.x - a.x, b.z - a.z);
      if (run > 1) row.push({ kind: e.kind, x: (a.x + b.x) / 2, y: Math.min(y, c.y), z: (a.z + b.z) / 2, yaw: Math.atan2(b.x - a.x, b.z - a.z), pitch: Math.atan2(b.y - a.y, run), len: run, side: e.side, s: m, end: false, n: n++ }); s += ds;
    }
    if (row.length) row[0].end = row[row.length - 1].end = true; out.push(...row);
  }
  return out;
}
/** Where the houses stand. */
export const houses = (stage: Stage): { x: number; y: number; z: number; yaw: number; kind: number }[] => (stage.alps?.houses ?? []).map(h => { const H = HOUSES[h.kind], q = stage.place(h.s, h.side * (stage.at(stage.w, h.s) / 2 + h.e + H[2] - 3.4)); return { x: q.x, y: q.y, z: q.z, yaw: q.yaw + (h.side > 0 ? -Math.PI / 2 : Math.PI / 2), kind: h.kind }; });
/** The same as solid boxes for the physics. */
/** Metres from a place to the nearest wall, rail, rock or house that is as high as `y`, below 0 inside it. */
export function boxRoom(boxes: Obstacle[], x: number, z: number, y: number): number {
  let m = 99; for (const o of boxes) { const b = o.box; if (!b || o.y + o.h < y - 0.2) continue; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - o.x, dz = z - o.z, u = Math.abs(dx * c - dz * s) - b.hx, v = Math.abs(dx * s + dz * c) - b.hz; m = Math.min(m, Math.max(u, v) < 0 ? Math.max(u, v) : Math.hypot(Math.max(0, u), Math.max(0, v))); } return m;
}
export function solidEdges(stage: Stage): Obstacle[] {
  const out: Obstacle[] = []; for (const p of edgePieces(stage)) { const S = SOLID[p.kind]!; out.push({ x: p.x, y: p.y + S.up - S.hy, z: p.z, r: Math.hypot(p.len / 2, S.hz), h: S.hy * 2, kind: p.kind === 'rock' ? 'rock' : p.kind as 'wall' | 'rail', box: { hx: S.hz, hy: S.hy, hz: p.len / 2 + 0.03, yaw: p.yaw } }); }
  for (const h of houses(stage)) { const H = HOUSES[h.kind]; out.push({ x: h.x, y: h.y - 0.5, z: h.z, r: Math.hypot(H[0], H[2]), h: H[1] * 2, kind: 'wall', box: { hx: H[0], hy: H[1], hz: H[2], yaw: h.yaw } }); } return out;
}
