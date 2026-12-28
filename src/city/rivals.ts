import type { Ground } from '../physics/surface.ts';
import { DT, type Obstacle, Sim } from '../physics/sim.ts';
import type { CarPhysics } from '../physics/vehicle.ts';
import { AutoDriver } from '../game/autodriver.ts';
import { rng } from '../game/layout.ts';
import { type Body, bodyOf, clash, type Clash, put } from './bump.ts';
import { brave, Course, type Shared } from './course.ts';

/** Those one meets at night. */
export const NAMES = ['Ryo', 'Kaede', 'Mako', 'Vex', 'Sato', 'Juno', 'Kenji', 'Nyx', 'Hana', 'Dice', 'Tetsu', 'Blaze', 'Yuki', 'Rook', 'Akira', 'Pixel'];
/** Metres between the rows of the grid, and from the middle of the road to a car. */
const ROW = 7.5, SIDE = 2.3;
/** Where car number `k` of the grid waits: 0 is at the front on the left. */
export function slot(way: Shared, k: number): { x: number; z: number; yaw: number; y: number } { const s = way.data.startS - 3.2 - k * ROW * 0.62, d = k % 2 ? -SIDE : SIDE; return way instanceof Course ? way.middle(s, d) : way.place(s, d); }

/** One of the others: a whole car with its own physics, and a driver who knows the way. */
export class Rival {
  readonly driver: AutoDriver; readonly way: Shared; s = 0; done: number | null = null; /** How it looked one step ago, for the picture. */ readonly was = { p: [0, 0, 0], q: [0, 0, 0, 1], spin: [0, 0, 0, 0], steer: 0, comp: [0, 0, 0, 0] };
  private line: Float64Array; private base: Float64Array; private want: Float32Array; private lane = 0; private keep = 0; private lost = 0; private tick = 0;
  private constructor(readonly id: string, readonly name: string, readonly sim: Sim, way: Shared, readonly pace: number, readonly start: number, private follow: ((c: { py: number }) => void) | null) {
    const v = way.view(); this.base = Float64Array.from(v.line); this.line = Float64Array.from(v.line); this.way = Object.assign(Object.create(v) as Shared, { line: this.line }); this.driver = new AutoDriver(this.way, sim.car, pace); this.want = Float32Array.from(brave(v, sim.car.spec, pace)); /* what a street car can do on these roads, its own reckoning is for stages */ this.keep = ((start * 37) % 5 - 2) * 0.35;
  }
  static async make(id: string, name: string, spec: CarPhysics, ground: Ground, obstacles: Obstacle[], way: Shared, pace: number, start: number, follow: ((c: { py: number }) => void) | null = null): Promise<Rival> { return new Rival(id, name, await Sim.create(ground, { obstacles, car: spec }), way, pace, start, follow); }
  get car() { return this.sim.car; }
  /** Onto its place of the grid. */
  line_up(): void { const p = slot(this.way, this.start); this.set(p.x, p.z, p.y, p.yaw, 0); this.way.hint = Math.round(this.way.data.startS); this.s = this.way.data.startS - 5; this.done = null; this.lane = 0; this.line.set(this.base); this.driver.target.set(this.want); this.lost = 0; this.stay(); this.remember(); }
  private set(x: number, z: number, y: number, yaw: number, v: number): void { this.follow?.({ py: y + 0.4 }); this.car.reset(x, z, yaw, v, v > 9 ? 2 : 1); }
  /** Waiting for green: revs up, handbrake on. */ stay(): void { const c = this.car; c.launchArmed = true; Object.assign(c.input, { throttle: 0.55 + 0.35 * Math.sin(this.tick * 0.05 + this.start), brake: 0, steer: 0, handbrake: 1 }); }
  remember(): void { const c = this.car, w = this.was; w.p[0] = c.px; w.p[1] = c.py; w.p[2] = c.pz; w.q[0] = c.qx; w.q[1] = c.qy; w.q[2] = c.qz; w.q[3] = c.qw; w.steer = c.steerAngle; c.wheels.forEach((q, i) => { w.spin[i] = q.spin; w.comp[i] = q.comp; }); }
  /** One step of physics. `others`: cars it has to get round, `lead`: metres the player is ahead of it. */
  step(others: readonly Body[], go: boolean, lead: number, time: number): void {
    this.remember(); this.tick++; const c = this.car; this.follow?.(c);
    if (!go) this.stay(); else {
      c.launchArmed = false; c.input.handbrake = 0; if (this.tick % 6 === 0) this.look(others, lead); this.driver.update(DT); this.s = this.driver.s; if (this.done === null && this.s >= this.way.data.finishS) this.done = time; if (this.done !== null) { c.input.throttle *= 0.4; if (this.s > this.way.data.finishS + 40) { c.input.throttle = 0; c.input.brake = 0.5; } }
      c.input.nitrous = this.done === null && c.input.throttle > 0.95 && c.speed > 18 && Math.abs(this.way.at(this.way.kv, this.s + 30)) < 0.004 && lead > 12;
      this.lost = c.speed < 1.5 && this.done === null || c.U[1] < 0.3 || this.driver.offRoad > 6 ? this.lost + DT : 0;
      if (this.lost > 2.4) { const s = Math.min(this.way.n - 5, this.s + 4), p = this.way.place(s, this.way.at(this.base, s)); if (!others.some(o => Math.hypot(o.px - p.x, o.pz - p.z) < 9)) { this.set(p.x, p.z, p.y, p.yaw, 9); this.lost = 0; this.remember(); } }
    }
    this.sim.step();
  }
  /** Chooses a lane: away from whoever is in front, back to the fast line when the road is free. And it waits a little for somebody far behind, or tries harder. */
  private look(others: readonly Body[], lead: number): void {
    const c = this.car, s = Math.floor(this.s), v = Math.max(6, c.speed); let aim = this.s < this.way.data.startS + 45 ? (this.start % 2 ? -1.6 : 1.6) : this.keep;
    for (const o of others) { const dx = o.px - c.px, dz = o.pz - c.pz, ahead = dx * c.F[0] + dz * c.F[2], left = dx * c.L[0] + dz * c.L[2]; if (Math.abs(o.py - c.py) > 2 || ahead < -4 || ahead > 9 + v * 0.75) continue; const closing = v - (o.vx * c.F[0] + o.vz * c.F[2]); if (ahead > 5 && closing < -1.5) continue; if (Math.abs(left) < 2.6) { aim = this.lane + (left > 0 ? -1 : 1) * (2.9 - Math.abs(left)) * 1.4; if (ahead > 0 && ahead < 7.5 && closing > 1) c.input.brake = Math.max(c.input.brake, 0.3); } }
    const room = Math.max(0.4, this.way.at(this.way.w, s) / 2 - 2.0), base = this.base[Math.min(this.base.length - 1, s + 10)]; aim = Math.max(-room - base, Math.min(room - base, aim)); this.lane += Math.max(-0.16, Math.min(0.16, aim - this.lane)); const k = Math.max(0.90, Math.min(1.09, 1 + lead / 900));
    for (let i = Math.max(0, s - 2); i < Math.min(this.way.n, s + 130); i++) { this.line[i] = this.base[i] + this.lane; this.driver.target[i] = this.want[i] * k; }
  }
  free(): void { this.sim.world.free(); }
}
/** All cars against each other. `hit` hears what the first of the list, the player, has felt. */
export function jostle(cars: readonly Sim[], hit: (c: Clash, other: number) => void, solid: readonly Body[] = [], struck: (i: number, by: number, c: Clash) => void = () => undefined): void {
  if (cars.length + solid.length < 2) return; const b = cars.map(s => bodyOf(s.car)), touched = new Set<number>();
  for (let i = 0; i < b.length; i++) for (let k = i + 1; k < b.length; k++) { const dx = b[i].px - b[k].px, dz = b[i].pz - b[k].pz; if (dx * dx + dz * dz > 36) continue; const c = clash(b[i], b[k]); if (c) { touched.add(i).add(k); if (i === 0) hit(c, k); } }
  for (let i = 0; i < b.length; i++) for (let k = 0; k < solid.length; k++) { const dx = b[i].px - solid[k].px, dz = b[i].pz - solid[k].pz; if (dx * dx + dz * dz > 64) continue; const c = clash(b[i], solid[k]); if (c) { touched.add(i); struck(k, i, c); if (i === 0) hit(c, -1 - k); } }
  for (const i of touched) put(cars[i].car, b[i]);
}
/** Three others in cars of the same class, drawn by lot, never the player's own. */
export function field(own: { id: string; group: string }, all: readonly { id: string; group: string }[], seed: number, n = 3): { id: string; name: string }[] {
  const R = rng(seed ^ 0x71a1), pool = all.filter(c => c.group === own.group && c.id !== own.id), names = NAMES.slice(), out: { id: string; name: string }[] = []; while (out.length < n && pool.length) out.push({ id: pool.splice(Math.floor(R() * pool.length), 1)[0].id, name: names.splice(Math.floor(R() * names.length), 1)[0] }); return out;
}
