import { rng } from '../game/layout.ts';
import type { Body, Clash, Hull } from './bump.ts';
import { setback } from './blocks.ts';
import { along, type Net, type Road, wrap } from './net.ts';

/** What drives about at night: a taxi or saloon, a tall little van, a box lorry. Hull, weight, and metres from the ground to the middle. */
export const SORTS: { hull: Hull; mass: number }[] = [{ hull: { x: 0.86, z: 2.28, at: 0 }, mass: 1350 }, { hull: { x: 0.74, z: 1.7, at: 0 }, mass: 900 }, { hull: { x: 1.02, z: 3.1, at: 0 }, mass: 3200 }];
export interface Local { sort: number; ink: number; x: number; y: number; z: number; yaw: number; v: number; brake: number; /** Pushed off its line: it slides, stands there with its hazard lights on, and is gone once nobody looks. */ loose: number; vx: number; vz: number; wy: number; road: number; /** Metres driven, for the wheels. */ rolled: number }
interface Driver extends Local { pts: number[]; seg: number; at: number; leg: { road: number; back: boolean }; lane: number; want: number; wait: number; alive: boolean }
const PACE: Record<Road['kind'], number> = { avenue: 14.5, street: 11.5, lane: 7, express: 22, ramp: 13 };
/** Metres from the player within which there is traffic, and where new cars may appear: far enough not to be seen coming out of nowhere. */
export const REACH = 330, FRESH = 170;

/** The other people of the city. They keep left and to their lane, brake for what is in front of them, and know nothing of racing. */
export class Traffic {
  readonly cars: Driver[] = []; private R: () => number; private roads: Road[]; private tick = 0; readonly bodies: Body[] = [];
  constructor(private net: Net, readonly most = 22, seed = 5) { this.R = rng(seed); this.roads = net.roads.filter(r => r.kind !== 'lane' && r.kind !== 'ramp' && r.len > 60); for (let i = 0; i < most; i++) { this.cars.push({ sort: 0, ink: 0, x: 0, y: -99, z: 0, yaw: 0, v: 0, brake: 0, loose: 0, vx: 0, vz: 0, wy: 0, road: 0, rolled: 0, pts: [], seg: 0, at: 0, leg: { road: 0, back: false }, lane: 0, want: 0, wait: 0, alive: false }); this.bodies.push({ px: 0, py: -99, pz: 0, vx: 0, vz: 0, wy: 0, yaw: 0, mass: 1, turn: 1, hull: SORTS[0].hull }); } }
  clear(): void { for (const c of this.cars) { c.alive = false; c.y = -99; } }
  private lane(r: Road, l: number): number { return r.kind === 'avenue' ? r.half * (l ? 0.66 : 0.27) : r.kind === 'express' ? r.half * 0.48 : Math.max(1.5, r.half * 0.46); }
  /** The line along one road, from behind one junction to in front of the next. */
  private leg(c: Driver, from: number): void {
    const r = this.net.roads[c.leg.road], back = c.leg.back, b0 = Math.min(r.len * 0.4, setback(this.net, r, back ? 1 : 0) + 2), b1 = Math.min(r.len * 0.4, setback(this.net, r, back ? 0 : 1) + 2), d = this.lane(r, c.lane), P: number[][] = []; for (let s = Math.max(b0, from); s < r.len - b1; s += 6) { const p = along(r, back ? r.len - s : s, back ? -d : d); P.push([p.x, p.y, p.z]); } if (!P.length) { const s = Math.max(b0, r.len - b1), p = along(r, back ? r.len - s : s, back ? -d : d); P.push([p.x, p.y, p.z]); }
    const n = c.pts.length / 3; if (n >= 2) { // round the corner
      const a = c.pts.slice(-3), q = c.pts.slice(-6, -3), l = Math.hypot(a[0] - q[0], a[2] - q[2]) || 1, e = P[0], s = Math.max(b0, from), g = along(r, back ? r.len - s : s), h = g.yaw + (back ? Math.PI : 0), D = Math.hypot(e[0] - a[0], e[2] - a[2]) * 0.42, c1 = [a[0] + (a[0] - q[0]) / l * D, a[2] + (a[2] - q[2]) / l * D], c2 = [e[0] - Math.sin(h) * D, e[2] - Math.cos(h) * D]; for (let k = 1; k < 9; k++) { const t = k / 9, u = 1 - t; c.pts.push(u ** 3 * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * e[0], a[1] + (e[1] - a[1]) * t, u ** 3 * a[2] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * e[2]); } }
    for (const p of P) c.pts.push(p[0], p[1], p[2]); c.want = PACE[r.kind] * (0.85 + this.R() * 0.3);
  }
  private next(c: Driver): boolean { const net = this.net, r = net.roads[c.leg.road], node = net.nodes[c.leg.back ? r.a : r.b], h = (c.leg.back ? r.hd[0] + Math.PI : r.hd[r.n - 1]), l: { road: number; back: boolean; w: number }[] = []; for (const e of node.ends) { if (e.road === r.id) continue; const q = net.roads[e.road], g = e.end ? q.hd[q.n - 1] + Math.PI : q.hd[0], turn = Math.abs(wrap(g - h)); if (turn > 1.9) continue; l.push({ road: e.road, back: !!e.end, w: (turn < 0.5 ? 3 : 1) * (q.kind === 'lane' ? 0.15 : 1) }); } let w = this.R() * l.reduce((a, q) => a + q.w, 0); for (const q of l) if ((w -= q.w) <= 0) { c.leg = { road: q.road, back: q.back }; if (this.R() < 0.3) c.lane = c.lane ? 0 : 1; this.leg(c, 0); return true; } return false; }
  private spawn(c: Driver, x: number, z: number, near: number, others: readonly { px: number; pz: number }[]): void {
    for (let t = 0; t < 12; t++) { const r = this.roads[Math.floor(this.R() * this.roads.length)], s = r.len * (0.1 + this.R() * 0.7), back = this.R() < 0.5, p = along(r, back ? r.len - s : s), d = Math.hypot(p.x - x, p.z - z); if (d < near || d > REACH - 20) continue; if (this.cars.some(o => o.alive && Math.hypot(o.x - p.x, o.z - p.z) < 26) || others.some(o => Math.hypot(o.px - p.x, o.pz - p.z) < 30)) continue;
      Object.assign(c, { alive: true, leg: { road: r.id, back }, lane: this.R() < 0.5 ? 1 : 0, pts: [], seg: 0, at: 0, loose: 0, vx: 0, vz: 0, wy: 0, wait: 0, brake: 0, rolled: 0, ink: Math.floor(this.R() * 1e4) }); const k = this.R(); c.sort = k < 0.62 ? 0 : k < 0.86 ? 1 : 2; this.leg(c, s); if (c.pts.length < 6 && !this.next(c)) { c.alive = false; continue; } c.v = c.want; c.x = c.pts[0]; c.y = c.pts[1]; c.z = c.pts[2]; c.yaw = Math.atan2(c.pts[3] - c.pts[0], c.pts[5] - c.pts[2]); return; }
  }
  /** `me`: whoever they have to look out for. `first`: the street may fill up close by, for nobody has seen it yet. */
  update(dt: number, x: number, z: number, me: readonly Body[], first = false): void {
    this.tick++; for (const [i, c] of this.cars.entries()) {
      if (!c.alive) { if (first || (this.tick + i * 7) % 24 === 0) this.spawn(c, x, z, first ? 35 : FRESH, me); } else if (Math.hypot(c.x - x, c.z - z) > REACH || c.loose > 14 && Math.hypot(c.x - x, c.z - z) > 90) { c.alive = false; c.y = -99; }
      if (c.alive) { if (c.loose > 0) this.slide(c, dt); else this.drive(c, i, dt, me); } const b = this.bodies[i], S = SORTS[c.sort]; b.px = c.x; b.py = c.alive ? c.y + 0.5 : -99; b.pz = c.z; b.yaw = c.yaw; b.vx = c.loose > 0 ? c.vx : Math.sin(c.yaw) * c.v; b.vz = c.loose > 0 ? c.vz : Math.cos(c.yaw) * c.v; b.wy = c.wy; b.mass = S.mass; b.turn = S.mass * S.hull.z ** 2 * 0.36; b.hull = S.hull;
    }
  }
  private slide(c: Driver, dt: number): void { c.loose += dt; const v = Math.hypot(c.vx, c.vz), k = Math.max(0, 1 - 6.5 * dt / Math.max(0.01, v)); c.vx *= k; c.vz *= k; c.wy *= Math.exp(-2.4 * dt); c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.wy * dt; c.v = 0; c.brake = 1; }
  private drive(c: Driver, i: number, dt: number, me: readonly Body[]): void {
    const P = c.pts, n = P.length / 3; if (c.seg > n - 9 && !this.next(c) && c.seg >= n - 2) { c.alive = false; c.y = -99; return; }
    if ((this.tick + i) % 6 === 0) { // what is in front
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), half = SORTS[c.sort].hull.z; let free = 60; const look = (px: number, pz: number, py: number, z: number): void => { const dx = px - c.x, dz = pz - c.z, a = dx * fx + dz * fz, s = Math.abs(dx * fz - dz * fx); if (a > 0 && a < 60 && s < 1.7 + a * 0.03 && Math.abs(py - c.y) < 2.5) free = Math.min(free, a - half - z); }; for (const o of this.cars) if (o !== c && o.alive) look(o.x, o.z, o.y, SORTS[o.sort].hull.z); for (const b of me) look(b.px, b.pz, b.py - 0.5, 2.2);
      const k = Math.min(n - 1, c.seg + 3), turn = Math.abs(wrap(Math.atan2(P[k * 3] - P[k * 3 - 3], P[k * 3 + 2] - P[k * 3 - 1]) - c.yaw)); c.wait = free < 3 && c.v < 0.5 ? c.wait + 6 * dt : 0; const aim = Math.min(c.want, turn > 0.35 ? 6 : turn > 0.15 ? 9 : 99, Math.sqrt(Math.max(0, free - 2.5) * 6)); c.brake = aim < c.v - 0.8 || c.v < 0.3 ? 1 : 0; c.at = c.wait > 9 ? 3 : aim;
    }
    c.v += Math.max(-7 * dt, Math.min(2.4 * dt, c.at - c.v)); let left = c.v * dt; c.rolled += left; while (left > 0 && c.seg < P.length / 3 - 1) { const k = c.seg * 3 + 3, dx = P[k] - c.x, dz = P[k + 2] - c.z, d = Math.hypot(dx, dz); if (d <= left) { c.x = P[k]; c.y = P[k + 1]; c.z = P[k + 2]; left -= d; c.seg++; } else { const f = left / d; c.x += dx * f; c.z += dz * f; c.y += (P[k + 1] - c.y) * f; left = 0; } }
    const m = Math.min(P.length / 3 - 1, c.seg + 1) * 3, want = Math.atan2(P[m] - c.x, P[m + 2] - c.z); if (Math.hypot(P[m] - c.x, P[m + 2] - c.z) > 0.6) c.yaw += wrap(want - c.yaw) * Math.min(1, dt * Math.max(1.5, c.v * 0.45)); if (c.seg > 40) { P.splice(0, 90); c.seg -= 30; } const r = c.leg.road; c.road = r;
  }
  /** Somebody has driven into number `i`: from now on it goes where it is pushed. */
  struck(i: number, hit: Clash): void { const c = this.cars[i], b = this.bodies[i]; c.x = b.px; c.z = b.pz; if (hit.speed < 0.25 && !c.loose) return; c.vx = b.vx; c.vz = b.vz; c.wy = Math.max(-4, Math.min(4, b.wy)); if (!c.loose) c.loose = 0.01; }
}
