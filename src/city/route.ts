import { bend, find, type Leg } from './course.ts';
import type { Net, Road } from './net.ts';

/** The road next to a place, and the metre of it. `level`: height of whoever asks, for roads that lie above each other. */
export function closest(net: Net, x: number, z: number, level: number | null = null, want: (r: Road) => boolean = () => true): { road: number; s: number; d: number } {
  let best = 1e18, road = 0, s = 0, d = 0; for (const r of net.roads) { if (!want(r)) continue; for (let i = 0; i < r.n; i++) { const dx = x - r.x[i], dz = z - r.z[i], up = level === null ? 0 : level - r.y[i], q = dx * dx + dz * dz + up * up * 30; if (q < best) { best = q; road = r.id; s = i * r.step; d = dx * Math.cos(r.hd[i]) - dz * Math.sin(r.hd[i]); } } } return { road, s, d };
}
/** The way through the streets from a car to a place, as points of a line, or null if one is already there. `yaw`: where the car looks, for turning round costs time. */
export function route(net: Net, from: { x: number; y: number; z: number; yaw: number }, to: { x: number; z: number }): Float32Array | null {
  const a = closest(net, from.x, from.z, from.y), b = closest(net, to.x, to.z, null, r => !r.up), A = net.roads[a.road], B = net.roads[b.road], out: number[] = [], put = (r: Road, s0: number, s1: number): void => { const i0 = Math.round(s0 / r.step), i1 = Math.round(s1 / r.step), k = i1 >= i0 ? 1 : -1; for (let i = i0; k > 0 ? i <= i1 : i >= i1; i += k) if (i >= 0 && i < r.n && ((i - i0) % 3 === 0 || i === i1)) out.push(r.x[i], r.z[i]); };
  if (a.road === b.road) { put(A, a.s, b.s); return Float32Array.from(out); }
  const facing = Math.cos(from.yaw - A.hd[Math.min(A.n - 1, Math.round(a.s / A.step))]) >= 0; let best = 1e18, way: { legs: Leg[]; first: boolean; last: boolean } | null = null;
  for (const first of [true, false]) for (const last of [true, false]) { // first: out at the far end of the road, last: in at the near end of the other
    const p = first ? A.b : A.a, q = last ? B.a : B.b, legs = p === q ? [] : find(net, p, q, r => r.id === A.id || r.id === B.id ? 8 : r.kind === 'lane' ? 1.4 : r.up ? 0.95 : 1, new Set(), A.id); if (!legs) continue;
    const all: Leg[] = [{ road: A.id, back: !first }, ...legs, { road: B.id, back: !last }]; let l = (first ? A.len - a.s : a.s) + (last ? b.s : B.len - b.s) + legs.reduce((m, g) => m + net.roads[g.road].len, 0) + (first === facing ? 0 : 160); for (let i = 1; i < all.length; i++) l += bend(net, all[i - 1], all[i]) * 14; if (l < best) { best = l; way = { legs, first, last }; }
  } if (!way) return null; put(A, a.s, way.first ? A.len : 0); for (const g of way.legs) { const r = net.roads[g.road]; put(r, g.back ? r.len : 0, g.back ? 0 : r.len); } put(B, way.last ? 0 : B.len, b.s); return Float32Array.from(out);
}
