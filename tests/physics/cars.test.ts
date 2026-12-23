/** Three cars, three characters: what happens when the driver changes nothing but the pedal. */
import { expect, it } from 'vitest';
import { fullTorque } from '../../src/physics/engine.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
const IDS = ['car17', 'car30', 'car6'], keep: Sim[] = [], hp = (id: string, r: number) => fullTorque(r, CAR_PHYSICS[id].engine) * r / 9549 * 1.36;
const make = async (id: string, surface = 0, rough = 0.6) => { const s = await Sim.create(new TestGround(surface, rough), { car: CAR_PHYSICS[id] }); keep.push(s); return s; };
/** Holds a corner of 38 m radius close to the limit, then keeps the wheel where it is and does one thing for two seconds. */
async function corner(id: string, act: (c: Sim['car'], t: number) => void, secs = 2, kmh = 68) {
  const s = await make(id), c = s.car; c.reset(0, 0, 0, kmh / 3.6, 2); let st = 0; for (let i = 0; i < 4 / DT; i++) { st = Math.max(-1, Math.min(1, st + Math.max(-0.02, Math.min(0.02, (1 / 38 - c.yawRate / Math.max(3, c.speed)) * 1.2)))); c.input.steer = st; c.input.throttle = Math.max(0, Math.min(1, 0.25 + (kmh / 3.6 - c.speed) * 0.35)); s.step(); }
  const v0 = c.speed, r0 = c.yawRate / c.speed; let slide = 0, front = 0, rear = 0; for (let i = 0; i < secs / DT; i++) { act(c, i * DT); s.step(); slide = Math.max(slide, Math.abs(c.driftAngle * 57.3)); front = Math.max(front, c.wheels[0].force.slip, c.wheels[1].force.slip); rear = Math.max(rear, c.wheels[2].force.slip, c.wheels[3].force.slip); } return { slide, turn: c.yawRate / Math.max(3, c.speed) / r0, v0, v1: c.speed, front, rear };
}
it('K1 full throttle in a corner: 30 throws its tail out, 17 slides on all four, 6 pushes wide', async () => {
  const [a, b, f] = await Promise.all(IDS.map(id => corner(id, c => { c.input.throttle = 1; }, 1.6))); expect(b.slide).toBeGreaterThan(40); expect(a.slide).toBeGreaterThan(8); expect(a.slide).toBeLessThan(b.slide * 0.8); expect(a.front).toBeGreaterThan(1); expect(a.rear).toBeGreaterThan(1); expect(f.slide).toBeLessThan(6); expect(f.turn).toBeLessThan(0.75); expect(f.front).toBeGreaterThan(f.rear * 1.5);
});
it('K2 lifting off: 6 tucks its nose in and the tail steps out, the others only tighten their line', async () => { const [a, b, f] = await Promise.all(IDS.map(id => corner(id, c => { c.input.throttle = 0; }))); expect(f.slide).toBeGreaterThan(7); expect(f.slide).toBeLessThan(35); expect(f.turn).toBeGreaterThan(1.6); expect(a.slide).toBeLessThan(5); expect(b.slide).toBeLessThan(5); expect(a.turn).toBeGreaterThan(1.1); expect(b.turn).toBeGreaterThan(1.1); });
it('K3 half a second of handbrake turns every car, most of all the light one', async () => { const r = await Promise.all(IDS.map(id => corner(id, (c, t) => { c.input.throttle = 0.1; c.input.handbrake = t < 0.5 ? 1 : 0; }, 1.2))); for (const q of r) expect(q.slide).toBeGreaterThan(20); expect(r[2].slide).toBeGreaterThan(40); });
it('K4 engines: 17 lives off its turbo in the middle, the others off revs', () => {
  const best = (id: string) => { let r = 0; for (let k = 1000; k < 9500; k += 50) if (hp(id, k) > hp(id, r || 1000)) r = k; return r; }; expect(hp('car17', best('car17'))).toBeGreaterThan(340); expect(hp('car30', best('car30'))).toBeGreaterThan(285); expect(hp('car30', best('car30'))).toBeLessThan(310); expect(hp('car6', best('car6'))).toBeGreaterThan(205); expect(hp('car6', best('car6'))).toBeLessThan(225);
  expect(best('car17')).toBeLessThan(6100); expect(best('car30')).toBeGreaterThan(7500); expect(best('car6')).toBeGreaterThan(8300); expect(hp('car17', 4000)).toBeGreaterThan(hp('car30', 4000) * 2); expect(hp('car30', 4000)).toBeGreaterThan(hp('car6', 4000) * 1.5);
});
it('K5 without a turbo there is no lag, no whistle and no blow-off', async () => { for (const id of ['car30', 'car6']) { const s = await make(id), c = s.car; c.reset(0, 0, 0, 25, 3); let blow = 0, t = 0; for (let i = 0; i < 1 / DT; i++) s.step(); c.input.throttle = 1; while (t < 1 && c.engine.load < 0.6 * fullTorque(c.engine.rpm, c.spec.engine) / c.spec.engine.peak) { s.step(); t += DT; } for (let i = 0; i < 2 / DT; i++) { c.input.throttle = i * DT < 1 ? 1 : 0; s.step(); blow = Math.max(blow, c.engine.events.blowOff); } expect(t, id).toBeLessThan(0.15); expect(c.engine.boost).toBe(0); expect(c.engine.spin).toBe(0); expect(blow).toBe(0); } });
it('K6 only the right wheels are driven, and the gearbox picks gears for its own engine', async () => {
  for (const id of IDS) { const s = await make(id), c = s.car; c.reset(0, 0, 0, 0, 1); let f = 0, r = 0, gear = 0, top = 0; for (let i = 0; i < 9 / DT; i++) { c.input.throttle = 1; c.input.steer = Math.max(-1, Math.min(1, (c.driftAngle * 1.4 - c.yawRate * 0.15 - c.yaw * 0.5) / c.p.maxSteer)); s.step(); f += Math.abs(c.drive.axleTorque[0]); r += Math.abs(c.drive.axleTorque[1]); gear = Math.max(gear, c.gear); top = Math.max(top, c.engine.rpm); }
    if (id === 'car30') expect(f / r).toBeLessThan(0.01); else if (id === 'car6') expect(r / f).toBeLessThan(0.01); else expect(Math.abs(f / r - 1)).toBeLessThan(0.5); expect(gear, id).toBeGreaterThanOrEqual(4); expect(top).toBeLessThan(c.engine.limiter + 300); expect(top).toBeGreaterThan(c.engine.limiter - 1500); expect(c.speed * 3.6, id).toBeGreaterThan(105); }
});
