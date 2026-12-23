import RAPIER from '@dimforge/rapier3d-compat';
import type { Ground } from './surface.ts';
import { RALLY_CAR, Vehicle } from './vehicle.ts';

export const DT = 1 / 120;

export interface Obstacle { x: number; y: number; z: number; r: number; h: number }

/** What was hit, how hard (change of speed in m/s) and on which side of the car (-1 left to 1 right). */
export interface Impact { speed: number; x: number; y: number; z: number; kind: 'tree' | 'rock' | 'ground'; side: number }

/**
 * The physics world: one car and static obstacles. The ground is not in Rapier: wheels and bodywork both
 * test against the exact ground function, so nothing can hit a bump that is not there.
 */
export class Sim {
  world: RAPIER.World;
  car: Vehicle;
  lastImpact: Impact | null = null;
  bodyScrape = 0;
  private pre = [0, 0, 0];
  /** Thousands of trees and rocks, but only those near the car exist in the physics world. */
  private grid = new Map<number, Obstacle[]>(); private live = new Map<Obstacle, RAPIER.Collider>(); private fixed: RAPIER.RigidBody; private at = [1e9, 1e9];
  private static cell(x: number, z: number): number { return (Math.floor(x / 12) + 512) * 1024 + Math.floor(z / 12) + 512; }
  private streamObstacles(): void {
    const { px, pz } = this.car; if (!this.grid.size || Math.hypot(px - this.at[0], pz - this.at[1]) < 2) return; this.at = [px, pz];
    for (const [o, c] of this.live) if (Math.hypot(o.x - px, o.z - pz) > 14) { this.world.removeCollider(c, false); this.live.delete(o); }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of this.grid.get(Sim.cell(px + a * 12, pz + b * 12)) ?? []) if (!this.live.has(o) && Math.hypot(o.x - px, o.z - pz) < 11)
      this.live.set(o, this.world.createCollider(RAPIER.ColliderDesc.cylinder(o.h / 2, o.r).setTranslation(o.x, o.y + o.h / 2, o.z).setFriction(0.3).setRestitution(0.12), this.fixed));
  }

  static async create(ground: Ground, opts: { obstacles?: Obstacle[] } = {}): Promise<Sim> {
    await RAPIER.init();
    return new Sim(ground, opts);
  }

  private constructor(ground: Ground, opts: { obstacles?: Obstacle[] }) {
    const world = this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = DT;
    const p = RALLY_CAR;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0).setCanSleep(false).setCcdEnabled(true)
      .setAdditionalMassProperties(p.mass, { x: 0, y: 0, z: 0 }, { x: p.inertia[0], y: p.inertia[1], z: p.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 }));
    // Chassis shape relative to the centre of gravity: floor pan with chamfered nose and tail, and the cabin.
    const g = p.cgHeight, cz = (p.wheelbase * (1 - p.frontWeight)) - p.wheelbase / 2;
    const hull = (pts: number[][], fr: number) => {
      const a = new Float32Array(pts.flatMap(([x, y, z]) => [x, y - g, z + cz]));
      const d = RAPIER.ColliderDesc.convexHull(a)!.setDensity(0).setFriction(fr).setRestitution(0.05).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
      world.createCollider(d, body);
    };
    const lower: number[][] = [], cabin: number[][] = [];
    for (const s of [-1, 1]) {
      lower.push([s * 0.72, 0.24, 1.75], [s * 0.72, 0.24, -1.7], [s * 0.80, 0.42, 2.12], [s * 0.80, 0.42, -2.12], [s * 0.86, 0.75, 1.7], [s * 0.86, 0.85, -1.9], [s * 0.70, 0.72, 2.05]);
      cabin.push([s * 0.80, 0.80, 0.95], [s * 0.80, 0.85, -1.6], [s * 0.56, 1.40, 0.15], [s * 0.56, 1.40, -0.75]);
    }
    hull(lower, 0.45); hull(cabin, 0.45);

    const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.fixed = fixed;
    for (const o of opts.obstacles ?? []) { const k = Sim.cell(o.x, o.z); const l = this.grid.get(k); if (l) l.push(o); else this.grid.set(k, [o]); }
    this.car = new Vehicle(body, ground);
  }

  step(): void {
    const c = this.car;
    this.streamObstacles(); c.step(DT);
    const v = this.pre, pw = [c.wx, c.wy, c.wz]; v[0] = c.vx; v[1] = c.vy; v[2] = c.vz;
    this.world.step();
    const b = c.body!, t = b.translation(), r = b.rotation(), l = b.linvel(), w = b.angvel();
    c.px = t.x; c.py = t.y; c.pz = t.z; c.qx = r.x; c.qy = r.y; c.qz = r.z; c.qw = r.w;
    c.vx = l.x; c.vy = l.y; c.vz = l.z; c.wx = w.x; c.wy = w.y; c.wz = w.z;
    let dv = Math.hypot(l.x - v[0], l.y - v[1], l.z - v[2]);
    if (dv > 0.6) { // a tree stops the approach with a small bounce; more than that is the solver pushing out an overlap
      const d = [l.x - v[0], l.y - v[1], l.z - v[2]], spin = Math.hypot(pw[0], pw[1], pw[2]), into = -(v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / dv, k = Math.min(1, (Math.max(0, into) * 1.15 + Math.min(2.2, spin * 1.4) + 0.5) / dv);
      if (k < 0.999) { c.vx = v[0] + d[0] * k; c.vy = v[1] + d[1] * k; c.vz = v[2] + d[2] * k; c.wx = pw[0] + (w.x - pw[0]) * k; c.wy = pw[1] + (w.y - pw[1]) * k; c.wz = pw[2] + (w.z - pw[2]) * k; b.setLinvel({ x: c.vx, y: c.vy, z: c.vz }, true); b.setAngvel({ x: c.wx, y: c.wy, z: c.wz }, true); dv *= k; }
    }
    const hit = c.groundHit, ground = hit.dv > dv; if (ground) dv = hit.dv;
    this.bodyScrape += ((dv > 0.004 ? Math.min(1, c.speed / 20) : 0) - this.bodyScrape) * 0.15;
    this.lastImpact = null; if (dv > 0.35) {
      // Only trees and rocks are solid objects, so the nearest one is what we hit
      let at: { x: number; z: number } = hit, kind: Impact['kind'] = 'ground'; if (!ground) { let best = 1e9; for (const o of this.live.keys()) { const d = Math.hypot(o.x - t.x, o.z - t.z) - o.r; if (d < best) { best = d; at = o; kind = o.h > 2 ? 'tree' : 'rock'; } } }
      const x = at.x - t.x, z = at.z - t.z, right = -(x * c.L[0] + z * c.L[2]); this.lastImpact = { speed: dv, x: t.x, y: t.y, z: t.z, kind, side: Math.max(-1, Math.min(1, right / 1.1)) };
    }
  }
}
