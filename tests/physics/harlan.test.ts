/** The three American cars: much weight, much torque, two driven wheels at the back, and what comes of it. */
import { expect, it } from 'vitest';
import { VOICES } from '../../src/audio/synth.ts';
import { ALL_CARS } from '../../src/game/cars.ts';
import { fullTorque } from '../../src/physics/engine.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
const IDS = ['car38', 'car57', 'car52'], keep: Sim[] = [], torque = (id: string, r: number) => fullTorque(r, CAR_PHYSICS[id].engine), hp = (id: string, r: number) => torque(id, r) * r / 9549 * 1.36, best = (f: (r: number) => number) => { let at = 0, v = 0; for (let r = 800; r < 9500; r += 50) if (f(r) > v) { v = f(r); at = r; } return { at, v }; };
const make = async (id: string, surface = 0) => { const s = await Sim.create(new TestGround(surface, 0.6), { car: CAR_PHYSICS[id] }); keep.push(s); return s; };
const mates = (id: string) => ALL_CARS.filter(c => c.group === ALL_CARS.find(q => q.id === id)!.group && !IDS.includes(c.id)).map(c => c.id);
/** A corner of 38 m radius, then the pedal goes down and the wheel stays where it is. How far does the tail come round, and which wheels spin? */
async function power(id: string, pedal: number): Promise<{ slide: number; front: number; rear: number }> {
  const s = await make(id), c = s.car; c.reset(0, 0, 0, 62 / 3.6, 2); let st = 0; for (let i = 0; i < 4 / DT; i++) { st = Math.max(-1, Math.min(1, st + Math.max(-0.02, Math.min(0.02, (1 / 38 - c.yawRate / Math.max(3, c.speed)) * 1.2)))); c.input.steer = st; c.input.throttle = Math.max(0, Math.min(1, 0.25 + (62 / 3.6 - c.speed) * 0.35)); s.step(); }
  let slide = 0, front = 0, rear = 0; for (let i = 0; i < 1.5 / DT; i++) { c.input.throttle = pedal; s.step(); slide = Math.max(slide, Math.abs(c.driftAngle * 57.3)); const over = (k: number) => (c.drive.w[k] + c.drive.w[k + 1]) / 2 * c.tyre.radius / Math.max(3, c.speed) - 1; front = Math.max(front, over(0)); rear = Math.max(rear, over(2)); } return { slide, front, rear };
}
it('U1 only the rear wheels pull, from a standstill to the top of the gears', async () => { for (const id of IDS) { const s = await make(id), c = s.car; c.reset(0, 0, 0, 0, 1); let f = 0, r = 0; for (let i = 0; i < 8 / DT; i++) { c.input.throttle = 1; c.input.steer = Math.max(-1, Math.min(1, (c.driftAngle * 1.4 - c.yawRate * 0.15 - c.yaw * 0.5) / c.p.maxSteer)); s.step(); f += Math.abs(c.drive.axleTorque[0]); r += Math.abs(c.drive.axleTorque[1]); } expect(f / r, id).toBeLessThan(0.01); expect(c.speed * 3.6, id).toBeGreaterThan(105); } }, 30_000);
it('U2 the pedal steers them: full throttle in a corner brings the tail round, half of it hardly does', async () => { for (const id of IDS) { const all = await power(id, 1), some = await power(id, 0.3); expect(all.slide, id).toBeGreaterThan(32); expect(all.rear, id).toBeGreaterThan(0.15); expect(all.front, id).toBeLessThan(0.03); expect(some.slide, `${id}, a third of the pedal`).toBeLessThan(all.slide * 0.6); } }, 30_000);
it('U3 the heaviest of their groups, with far more torque than any engine without a turbo and about as much as those with one', () => { for (const id of IDS) for (const m of mates(id)) { expect(CAR_PHYSICS[id].vehicle.mass, `${id} against ${m}`).toBeGreaterThan(CAR_PHYSICS[m].vehicle.mass); expect(best(r => torque(id, r)).v, `${id} against ${m}`).toBeGreaterThan(best(r => torque(m, r)).v * (CAR_PHYSICS[m].engine.press ? 0.97 : 1.3)); } });
it('U4 a six that is out of breath early, a big slow V8, and one on a flat crank that likes to rev', () => {
  const T = IDS.map(id => best(r => torque(id, r)).at), P = IDS.map(id => best(r => hp(id, r))); expect(T[0]).toBeLessThan(4200); expect(T[1]).toBeLessThan(4400); expect(P[0].at).toBeLessThan(6200); expect(P[1].at).toBeLessThan(6200); expect(P[2].at).toBeGreaterThan(7200); expect(CAR_PHYSICS.car52.engine.limiter - CAR_PHYSICS.car57.engine.limiter).toBeGreaterThan(1500); expect(CAR_PHYSICS.car52.engine.inertia).toBeLessThan(CAR_PHYSICS.car57.engine.inertia * 0.75); expect(P[1].v).toBeGreaterThan(P[0].v * 1.3); expect(P[2].v).toBeGreaterThan(P[1].v * 1.25); for (const id of IDS) expect(CAR_PHYSICS[id].engine.press).toBeNull();
});
it('U5 the two V8s differ where it is heard: on a cross-plane crank one bank fires twice in a row, on a flat one left and right take turns', () => {
  const sides = (id: string) => { const l = VOICES[id].pipes, m = (Math.min(...l) + Math.max(...l)) / 2; return l.map(v => v > m); }, twice = (s: boolean[]) => s.filter((v, i) => v === s[(i + 1) % s.length]).length; expect(VOICES.car38.order.length).toBe(6); for (const id of ['car57', 'car52']) { expect(VOICES[id].order.length).toBe(8); expect(sides(id).filter(Boolean).length).toBe(4); } expect(twice(sides('car57'))).toBeGreaterThanOrEqual(2); expect(twice(sides('car52'))).toBe(0);
});
