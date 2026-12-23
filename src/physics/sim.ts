import RAPIER from '@dimforge/rapier3d-compat';
import { type Ground, makeSample } from './surface.ts';
import { RALLY_CAR, Vehicle } from './vehicle.ts';

export const DT = 1 / 120;

export interface Obstacle { x: number; y: number; z: number; r: number; h: number }
export interface Heightfield { nrows: number; ncols: number; heights: Float32Array; sizeX: number; sizeZ: number; cx: number; cz: number }

export interface Impact { speed: number; x: number; y: number; z: number }

/** The physics world: one car, the ground, and static obstacles. */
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

  static async create(ground: Ground, opts: { heightfield?: Heightfield; obstacles?: Obstacle[]; flatY?: number } = {}): Promise<Sim> {
    await RAPIER.init();
    return new Sim(ground, opts);
  }

  private constructor(private ground: Ground, opts: { heightfield?: Heightfield; obstacles?: Obstacle[]; flatY?: number }) {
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
    if (opts.heightfield) {
      const hf = opts.heightfield;
      world.createCollider(RAPIER.ColliderDesc.heightfield(hf.nrows, hf.ncols, hf.heights, { x: hf.sizeX, y: 1, z: hf.sizeZ })
        .setTranslation(hf.cx, 0, hf.cz).setFriction(0.5).setRestitution(0), fixed);
    } else {
      world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setTranslation(0, (opts.flatY ?? 0) - 1, 0).setFriction(0.5).setRestitution(0), fixed);
    }
    this.fixed = fixed;
    for (const o of opts.obstacles ?? []) { const k = Sim.cell(o.x, o.z); const l = this.grid.get(k); if (l) l.push(o); else this.grid.set(k, [o]); }
    this.car = new Vehicle(body, ground);
  }

  private smp = makeSample();
  /** Ground normal under the car that best explains a push in direction d. */
  private contactNormal(d: number[]): number[] {
    const c = this.car; let best = [0, 1, 0], q = -1e9;
    for (const [a, b] of [[0, 0], [2, 0.7], [2, -0.7], [-2, 0.7], [-2, -0.7]]) { this.ground.sample(c.px + c.F[0] * a + c.L[0] * b, c.pz + c.F[2] * a + c.L[2] * b, this.smp); const m = this.smp, k = m.nx * d[0] + m.ny * d[1] + m.nz * d[2]; if (k > q) { q = k; best = [m.nx, m.ny, m.nz]; } }
    return best;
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
    if (dv > 0.6) {
      const d = [l.x - v[0], l.y - v[1], l.z - v[2]], spin = Math.hypot(pw[0], pw[1], pw[2]); let k = 1;
      if (![...this.live.keys()].some(o => Math.hypot(o.x - c.px, o.z - c.pz) < 2.9 + o.r)) {
        // Touching only the ground: it pushes along its slope normal, stops the approach with a small bounce, and drags with limited friction.
        // Whatever else the solver returns comes from overlap and internal edges, and used to throw the car.
        const n = this.contactNormal(d), dn = Math.max(0, d[0] * n[0] + d[1] * n[1] + d[2] * n[2]), into = Math.max(0, -(v[0] * n[0] + v[1] * n[1] + v[2] * n[2])), an = Math.min(dn, into * 1.12 + Math.min(2.2, spin * 1.4) + 0.5), t = [d[0] - n[0] * dn, d[1] - n[1] * dn, d[2] - n[2] * dn], tl = Math.hypot(t[0], t[1], t[2]), ts = tl > 0 ? Math.min(1, (0.5 * an + 0.15) / tl) : 0;
        c.vx = v[0] + n[0] * an + t[0] * ts; c.vy = v[1] + n[1] * an + t[1] * ts; c.vz = v[2] + n[2] * an + t[2] * ts; k = Math.min(1, (an + tl * ts) / dv);
      } else { const into = -(v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / dv; k = Math.min(1, (Math.max(0, into) * 1.15 + Math.min(2.2, spin * 1.4) + 0.5) / dv); c.vx = v[0] + d[0] * k; c.vy = v[1] + d[1] * k; c.vz = v[2] + d[2] * k; }
      if (k < 0.999) { c.wx = pw[0] + (w.x - pw[0]) * k; c.wy = pw[1] + (w.y - pw[1]) * k; c.wz = pw[2] + (w.z - pw[2]) * k; b.setLinvel({ x: c.vx, y: c.vy, z: c.vz }, true); b.setAngvel({ x: c.wx, y: c.wy, z: c.wz }, true); }
      dv = Math.hypot(c.vx - v[0], c.vy - v[1], c.vz - v[2]);
    }
    this.bodyScrape += ((dv > 0.01 ? Math.min(1, c.speed / 20) : 0) - this.bodyScrape) * 0.15;
    this.lastImpact = dv > 0.35 ? { speed: dv, x: t.x, y: t.y, z: t.z } : null;
  }
}
