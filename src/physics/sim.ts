import RAPIER from '@dimforge/rapier3d-compat';
import { type Ground, KIND, makeSample } from './surface.ts';
import { CAR17, type CarPhysics, Vehicle } from './vehicle.ts';

export const DT = 1 / 120;

/** What a car can hit. */
export type HitThing = 'tree' | 'rock' | 'ground' | 'wall' | 'rail' | 'snow';
/**
 * Solid unless it has a number: those are small trees that break. A round post, or with `box` a block of half sizes along its own axes,
 * turned by `yaw`; `r` then reaches to its corners.
 */
export interface Obstacle { x: number; y: number; z: number; r: number; h: number; id?: number; kind?: 'tree' | 'rock' | 'wall' | 'rail'; box?: { hx: number; hy: number; hz: number; yaw: number } }
/** Metres from a place to the outside of an obstacle, seen from above, and the closest point of it. */
function nearest(o: Obstacle, x: number, z: number): { d: number; x: number; z: number } {
  const dx = x - o.x, dz = z - o.z; if (!o.box) return { d: Math.hypot(dx, dz) - o.r, x: o.x, z: o.z }; const c = Math.cos(o.box.yaw), s = Math.sin(o.box.yaw), a = Math.max(-o.box.hx, Math.min(o.box.hx, dx * c - dz * s)), b = Math.max(-o.box.hz, Math.min(o.box.hz, dx * s + dz * c)), px = o.x + a * c + b * s, pz = o.z - a * s + b * c; return { d: Math.hypot(x - px, z - pz), x: px, z: pz };
}
/** A small tree that has just been run over: `loss` is the speed it cost in m/s, `side` where it hit, -1 left to 1 right. */
export interface Snap { id: number; x: number; y: number; z: number; h: number; vx: number; vz: number; loss: number; side: number }

/** What was hit, how hard (change of speed in m/s), on which side of the car (-1 left to 1 right) and how: `graze` is 0 head-on and 1 when the car only slides along it. */
export interface Impact { speed: number; x: number; y: number; z: number; kind: HitThing; side: number; graze: number }
/** The angle between the way the car goes and the way it is pushed, 0 (straight against it) to 1 (across). Only looks, changes nothing. */
const grazing = (v: number[], x: number, y: number, z: number): number => { const n = Math.hypot(v[0], v[1], v[2]) * Math.hypot(x, y, z); return n > 1e-6 ? Math.acos(Math.min(1, Math.abs(v[0] * x + v[1] * y + v[2] * z) / n)) * 2 / Math.PI : 0; };

/**
 * The physics world: one car and static obstacles. The ground is not in Rapier: wheels and bodywork both
 * test against the exact ground function, so nothing can hit a bump that is not there.
 */
let started: Promise<void> | null = null;
export class Sim {
  world: RAPIER.World;
  car: Vehicle;
  lastImpact: Impact | null = null;
  bodyScrape = 0;
  /** Small trees broken since the last look, and all that are down. */
  snaps: Snap[] = []; readonly felled = new Set<number>(); private saplings = new Map<number, Obstacle[]>();
  private pre = [0, 0, 0]; private under = makeSample();
  /** Thousands of trees and rocks, but only those near the car exist in the physics world. */
  private grid = new Map<number, Obstacle[]>(); private live = new Map<Obstacle, RAPIER.Collider>(); private fixed: RAPIER.RigidBody; private at = [1e9, 1e9];
  private static cell(x: number, z: number): number { return (Math.floor(x / 12) + 512) * 1024 + Math.floor(z / 12) + 512; }
  /** The nine cells around a place. Counted in whole cells: adding metres first can skip one when the car stands exactly on a grid line. */
  private static around(x: number, z: number): number[] { const m = Sim.cell(x, z); return [-1025, -1024, -1023, -1, 0, 1, 1023, 1024, 1025].map(d => m + d); }
  private streamObstacles(): void {
    const { px, pz } = this.car; if (!this.grid.size || Math.hypot(px - this.at[0], pz - this.at[1]) < 2) return; this.at = [px, pz];
    for (const [o, c] of this.live) if (Math.hypot(o.x - px, o.z - pz) > (o.box ? 11 + o.r : 14)) { this.world.removeCollider(c, false); this.live.delete(o); }
    for (const k of Sim.around(px, pz)) for (const o of this.grid.get(k) ?? []) if (!this.live.has(o) && Math.hypot(o.x - px, o.z - pz) < (o.box ? 9 + o.r : 11))
      this.live.set(o, this.world.createCollider((o.box ? RAPIER.ColliderDesc.cuboid(o.box.hx, o.box.hy, o.box.hz).setRotation({ x: 0, y: Math.sin(o.box.yaw / 2), z: 0, w: Math.cos(o.box.yaw / 2) }) : RAPIER.ColliderDesc.cylinder(o.h / 2, o.r)).setTranslation(o.x, o.y + o.h / 2, o.z).setFriction(0.3).setRestitution(0.12), this.fixed));
  }

  static async create(ground: Ground, opts: { obstacles?: Obstacle[]; car?: CarPhysics } = {}): Promise<Sim> {
    await (started ??= RAPIER.init()); // once: it unpacks a megabyte of code each time
    return new Sim(ground, opts);
  }

  private constructor(ground: Ground, opts: { obstacles?: Obstacle[]; car?: CarPhysics }) {
    const world = this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = DT;
    const spec = opts.car ?? CAR17, p = spec.vehicle;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0).setCanSleep(false).setCcdEnabled(true)
      .setAdditionalMassProperties(p.mass, { x: 0, y: 0, z: 0 }, { x: p.inertia[0], y: p.inertia[1], z: p.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 }));
    // Chassis shape relative to the centre of gravity
    const g = p.cgHeight - (p.ride ?? 0), cz = (p.wheelbase * (1 - p.frontWeight)) - p.wheelbase / 2;
    const hull = (pts: number[][], fr: number) => {
      const a = new Float32Array(pts.flatMap(([x, y, z]) => [x, y - g, z + cz]));
      const d = RAPIER.ColliderDesc.convexHull(a)!.setDensity(0).setFriction(fr).setRestitution(0.05).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
      world.createCollider(d, body);
    };
    hull(spec.body.lower, 0.45); hull(spec.body.cabin, 0.45);

    const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.fixed = fixed;
    for (const o of opts.obstacles ?? []) { const g = o.id ? this.saplings : this.grid, k = Sim.cell(o.x, o.z), l = g.get(k); if (l) l.push(o); else g.set(k, [o]); }
    this.car = new Vehicle(body, ground, spec);
  }

  /** All broken trees stand again. */
  regrow(): void { this.felled.clear(); this.snaps.length = 0; }
  /** What one small tree costs, in m/s: its trunk has to be broken and its weight pushed along. */
  static cost(tall: number, speed: number): number { return Math.min(speed * 0.4, (0.5 + 1.95 * Math.max(0, (tall - 1.5) / 3) ** 1.25) * Math.min(1.1, 0.35 + speed / 26)); }
  private mow(): void {
    if (!this.saplings.size) return; const c = this.car, oz = c.p.wheelbase * (1 - c.p.frontWeight) - c.p.wheelbase / 2;
    for (const cell of Sim.around(c.px, c.pz)) for (const o of this.saplings.get(cell) ?? []) {
      if (this.felled.has(o.id!)) continue; const dx = o.x - c.px, dz = o.z - c.pz; if (dx * dx + dz * dz > 9) continue;
      const left = dx * c.L[0] + dz * c.L[2], ahead = dx * c.F[0] + dz * c.F[2] - oz; if (Math.abs(left) > 0.84 + o.r || Math.abs(ahead) > 2.14 + o.r) continue;
      if (c.py - c.p.cgHeight + 0.25 > o.y + o.h) continue; // jumped over it
      const v = Math.hypot(c.vx, c.vz), loss = Sim.cost(o.h, v), k = v > 0.1 ? 1 - loss / v : 1; this.felled.add(o.id!); c.vx *= k; c.vz *= k;
      const turn = Math.max(-0.4, Math.min(0.4, 0.22 * c.p.mass * loss * left / c.p.inertia[1])); c.wx += c.U[0] * turn; c.wy += c.U[1] * turn; c.wz += c.U[2] * turn; c.body!.setLinvel({ x: c.vx, y: c.vy, z: c.vz }, true); c.body!.setAngvel({ x: c.wx, y: c.wy, z: c.wz }, true);
      if (this.snaps.length < 24) this.snaps.push({ id: o.id!, x: o.x, y: o.y, z: o.z, h: o.h, vx: c.vx, vz: c.vz, loss, side: Math.max(-1, Math.min(1, -left / 0.8)) });
    }
  }

  step(): void {
    const c = this.car;
    this.streamObstacles(); c.step(DT);
    const v = this.pre, pw = [c.wx, c.wy, c.wz]; v[0] = c.vx; v[1] = c.vy; v[2] = c.vz;
    this.world.step();
    const b = c.body!, t = b.translation(), r = b.rotation(), l = b.linvel(), w = b.angvel();
    c.px = t.x; c.py = t.y; c.pz = t.z; c.qx = r.x; c.qy = r.y; c.qz = r.z; c.qw = r.w;
    c.vx = l.x; c.vy = l.y; c.vz = l.z; c.wx = w.x; c.wy = w.y; c.wz = w.z;
    let dv = Math.hypot(l.x - v[0], l.y - v[1], l.z - v[2]); const push = [l.x - v[0], l.y - v[1], l.z - v[2]];
    if (dv > 0.6) { // a tree stops the approach with a small bounce; more than that is the solver pushing out an overlap
      const d = [l.x - v[0], l.y - v[1], l.z - v[2]], spin = Math.hypot(pw[0], pw[1], pw[2]), into = -(v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / dv, k = Math.min(1, (Math.max(0, into) * 1.15 + Math.min(2.2, spin * 1.4) + 0.5) / dv);
      if (k < 0.999) { c.vx = v[0] + d[0] * k; c.vy = v[1] + d[1] * k; c.vz = v[2] + d[2] * k; c.wx = pw[0] + (w.x - pw[0]) * k; c.wy = pw[1] + (w.y - pw[1]) * k; c.wz = pw[2] + (w.z - pw[2]) * k; b.setLinvel({ x: c.vx, y: c.vy, z: c.vz }, true); b.setAngvel({ x: c.wx, y: c.wy, z: c.wz }, true); dv *= k; }
    }
    const hit = c.groundHit, ground = hit.dv > dv; if (ground) dv = hit.dv;
    this.bodyScrape += ((dv > 0.004 ? Math.min(1, c.speed / 20) : 0) - this.bodyScrape) * 0.15;
    this.lastImpact = null; if (dv > 0.35) {
      // Only trees and rocks are solid objects, so the nearest one is what we hit
      let at: { x: number; z: number } = hit, kind: Impact['kind'] = 'ground'; if (!ground) { let best = 1e9; for (const o of this.live.keys()) { const q = nearest(o, t.x, t.z); if (q.d < best) { best = q.d; at = q; kind = o.kind ?? (o.h > 2 ? 'tree' : 'rock'); } } }
      const x = at.x - t.x, z = at.z - t.z, right = -(x * c.L[0] + z * c.L[2]); if (ground) { const u = this.under; c.ground.sample(hit.x, hit.z, u); push[0] = u.nx; push[1] = u.ny; push[2] = u.nz; if (u.kind === KIND.rock) kind = 'rock'; else if (u.kind === KIND.deep || u.kind === KIND.snow) kind = 'snow'; } // the ground pushes along its slope
      this.lastImpact = { speed: dv, x: t.x, y: t.y, z: t.z, kind, side: Math.max(-1, Math.min(1, right / 1.1)), graze: grazing(v, push[0], push[1], push[2]) };
    }
    this.mow();
  }
}
