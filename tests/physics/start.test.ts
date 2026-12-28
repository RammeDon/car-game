/** Seventh round: the engine helps to brake, a clutch pedal, and a start with the revs the driver wants. */
import { expect, it } from 'vitest';
import { CARS } from '../../src/game/cars.ts';
import { PRESETS } from '../../src/game/aids.ts';
import { Control, type RawInput } from '../../src/game/control.ts';
import { pedalFor, revsFor } from '../../src/physics/engine.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
// E8 and E9 measure launches and gear ratios on packed gravel. Their circuit
// counterparts run on asphalt with the street setup in streetcars.test.ts.
const RALLY = CARS.map(c => c.id);
const IDS = Object.keys(CAR_PHYSICS), keep: Sim[] = [], make = async (id: string, surface = 0, rough = 1) => { const s = await Sim.create(new TestGround(surface, rough), { car: CAR_PHYSICS[id] }); keep.push(s); return s; };
const raw = (o: Partial<RawInput>): RawInput => ({ left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: true, steer: 0, throttle: 0, brake: 0, ...o });

it('E6 the throttle sets the revs on the start line and the engine holds them', async () => {
  for (const id of IDS) for (const q of [0.25, 0.5, 0.75]) { const s = await make(id), c = s.car, P = c.engine.p, r: number[] = []; c.reset(0, 0, 0); c.input.handbrake = 1; c.input.throttle = q; for (let i = 0; i < 2 / DT; i++) { s.step(); if (i > 1.2 / DT) r.push(c.engine.rpm); } const want = revsFor(q, P); expect(Math.min(...r), `${id} ${q}`).toBeGreaterThan(want - P.limiter * 0.07); expect(Math.max(...r), `${id} ${q}`).toBeLessThan(want + P.limiter * 0.07); expect(pedalFor(want, P)).toBeCloseTo(q, 2); }
});
it('E7 full throttle at the line sits on the limiter, and the engine still fires', async () => { for (const id of IDS) { const s = await make(id), c = s.car; c.reset(0, 0, 0); c.input.handbrake = c.input.throttle = 1; let load = 0, n = 0, top = 0; for (let i = 0; i < 2 / DT; i++) { s.step(); if (i > 1 / DT) { load += c.engine.load; n++; top = Math.max(top, c.engine.rpm); } } expect(top).toBeGreaterThan(c.engine.limiter - 100); expect(load / n, id).toBeGreaterThan(0.55); expect(Math.abs(c.pz)).toBeLessThan(0.5); } });
it('E8 the revs at the start matter: too few cost a lot, the recommended ones are the best or close to it', async () => {
  for (const id of RALLY) { const go = async (rpm: number) => { const s = await make(id), c = s.car; c.reset(0, 0, 0); c.input.handbrake = 1; c.input.throttle = pedalFor(rpm, c.engine.p); for (let i = 0; i < 1.6 / DT; i++) s.step(); c.input.handbrake = 0; c.input.throttle = 1; let t = 0; while (c.speedForward < 50 / 3.6 && t < 9) { if (id !== 'car17') c.input.steer = Math.max(-1, Math.min(1, (c.driftAngle * 1.4 - c.yawRate * 0.15 - c.yaw * 0.5) / c.p.maxSteer)); s.step(); t += DT; } return t; };
    const P = CAR_PHYSICS[id].engine, best = await go(P.launch), low = await go(P.idle + 300), high = await go(P.limiter); expect(low, id).toBeGreaterThan(['car30', 'car38', 'car57', 'car52'].includes(id) /* two driven wheels and enough torque to spin them from idle */ ? best - 0.05 : best * 1.05); expect(high, id).toBeGreaterThan(best - 0.02); }
}, 30_000);
it('E9 off the throttle a lower gear holds the car back much more', async () => { for (const id of RALLY) { const hold = async (gear: number) => { const s = await make(id, 0, 0), c = s.car; c.autoShift = false; c.reset(0, 0, 0, 19, gear); for (let i = 0; i < 0.3 / DT; i++) s.step(); const v = c.speedForward; for (let i = 0; i < 1 / DT; i++) s.step(); return (v - c.speedForward) / 9.81; }; const a = await hold(5), b = await hold(id === 'car17' ? 2 : 3); expect(b, id).toBeGreaterThan(0.16); expect(b, id).toBeGreaterThan(a * 1.35); } });
it('E10 the automatic changes down while braking and stops sooner than in the gear it came with', async () => { for (const id of IDS) { const stop = async (auto: boolean) => { const s = await make(id), c = s.car; c.autoShift = auto; c.reset(0, 0, 0, 120 / 3.6, Math.min(5, c.drive.p.gears.length)); c.input.throttle = 0.4; for (let i = 0; i < 0.4 / DT; i++) s.step(); c.input.throttle = 0; c.input.brake = 0.4; const z = c.pz; let top = 0; const gears: number[] = []; for (let t = 0; c.speedForward > 5 && t < 12; t += DT) { s.step(); top = Math.max(top, c.engine.rpm); if (gears[gears.length - 1] !== c.gear) gears.push(c.gear); } return { m: c.pz - z, top, gears }; }; const a = await stop(false), b = await stop(true); expect(b.m, id).toBeLessThan(a.m * (RALLY.includes(id) ? 0.92 : 1)); expect(b.top).toBeLessThan(CAR_PHYSICS[id].engine.limiter); for (let i = 1; i < b.gears.length; i++) expect(b.gears[i]).toBe(b.gears[i - 1] - 1); expect(b.gears[b.gears.length - 1]).toBeLessThanOrEqual(2); } });
it('E11 the clutch pedal cuts the drive, the engine revs freely, and letting go in one jerk swings the tail', async () => {
  const s = await make('car17'), c = s.car, k = new Control(); k.aids = { ...PRESETS.off }; c.reset(0, 0, 0, 15, 2); for (let i = 0; i < 1.2 / DT; i++) { k.update(c, raw({ throttle: 1, clutch: 1 }), DT); s.step(); } expect(Math.abs(c.drive.clutchTorque)).toBeLessThan(1); expect(c.engine.rpm).toBeGreaterThan(7000); expect(c.speedForward).toBeLessThan(15);
  const slide = async (kick: boolean) => { const q = await make('car30'), d = q.car, h = new Control(); h.aids = { ...PRESETS.off }; d.autoShift = false; d.reset(0, 0, 0, 16, 4); let most = 0; for (let i = 0; i < 1.6 / DT; i++) { const t = i * DT; h.update(d, raw({ steer: 0.45, throttle: t < 0.6 ? 0.3 : 1, clutch: kick && t > 0.6 && t < 0.8 ? 1 : 0 }), DT); q.step(); most = Math.max(most, Math.abs(d.driftAngle) * 57.3); } return most; }; const a = await slide(false), b = await slide(true); expect(b).toBeGreaterThan(a + 8);
});
it('E12 on the keyboard both pedals together hold the best revs', async () => { const s = await make('car17'), c = s.car, k = new Control(); c.reset(0, 0, 0); c.input.handbrake = 1; for (let i = 0; i < 2 / DT; i++) { k.update(c, raw({ analogue: false, up: 1, down: 1, handbrake: 1 }), DT); c.input.handbrake = 1; s.step(); } expect(Math.abs(c.engine.rpm - c.engine.p.launch)).toBeLessThan(350); expect(c.gear).toBe(1); });

it.each(['car33', 'car6', 'car17', 'car30'])('holds %s at the line in either pedal order and allows reverse after Go', async id => {
  const sim = await make(id, 0, 0), car = sim.car;
  for (const first of ['brake', 'throttle', 'trigger']) {
    car.reset(0, 0, 0);
    const control = new Control();
    for (let i = 0; i < 4 / DT; i++) {
      const both = i * DT > 0.3;
      const pedals = first === 'trigger' ? raw({ brake: 1 }) :
        raw({ analogue: false, down: +(first === 'brake' || both), up: +(first === 'throttle' || both) });
      control.update(car, pedals, DT, true);
      sim.step();
    }
    expect(car.gear).toBe(1);
    expect(Math.hypot(car.px, car.pz)).toBeLessThan(0.1);
    if (first === 'trigger') {
      for (let i = 0; i < 1 / DT; i++) { control.update(car, raw({ brake: 1 }), DT); sim.step(); }
      expect(car.gear).toBe(-1);
    } else {
      expect(Math.abs(car.engine.rpm - car.engine.p.launch)).toBeLessThan(350);
      for (let i = 0; i < 1 / DT; i++) { control.update(car, raw({ analogue: false, up: 1 }), DT); sim.step(); }
      expect(car.speedForward).toBeGreaterThan(1);
    }
  }
});
