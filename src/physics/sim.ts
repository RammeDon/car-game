import RAPIER from '@dimforge/rapier3d-compat';
import type { Ground } from './surface.ts';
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

  static async create(ground: Ground, opts: { heightfield?: Heightfield; obstacles?: Obstacle[]; flatY?: number } = {}): Promise<Sim> {
    await RAPIER.init();
    return new Sim(ground, opts);
  }

  private constructor(ground: Ground, opts: { heightfield?: Heightfield; obstacles?: Obstacle[]; flatY?: number }) {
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
    for (const o of opts.obstacles ?? []) {
      world.createCollider(RAPIER.ColliderDesc.cylinder(o.h / 2, o.r).setTranslation(o.x, o.y + o.h / 2, o.z).setFriction(0.3).setRestitution(0.12), fixed);
    }
    this.car = new Vehicle(body, ground);
  }

  step(): void {
    const c = this.car;
    c.step(DT);
    const v = this.pre; v[0] = c.vx; v[1] = c.vy; v[2] = c.vz;
    this.world.step();
    const b = c.body!, t = b.translation(), r = b.rotation(), l = b.linvel(), w = b.angvel();
    c.px = t.x; c.py = t.y; c.pz = t.z; c.qx = r.x; c.qy = r.y; c.qz = r.z; c.qw = r.w;
    c.vx = l.x; c.vy = l.y; c.vz = l.z; c.wx = w.x; c.wy = w.y; c.wz = w.z;
    const dv = Math.hypot(l.x - v[0], l.y - v[1], l.z - v[2]);
    this.bodyScrape += ((dv > 0.01 ? Math.min(1, c.speed / 20) : 0) - this.bodyScrape) * 0.15;
    this.lastImpact = dv > 0.35 ? { speed: dv, x: t.x, y: t.y, z: t.z } : null;
  }
}
