import { expect, it } from 'vitest';
import { usualCar } from '../../src/game/setups.ts';
import { fullTorque } from '../../src/physics/engine.ts';
import { PARTS, performanceCar } from '../../src/physics/performance.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { KIND, TestGround } from '../../src/physics/surface.ts';
import builds from '../../src/physics/street.json';

it.each(Object.keys(builds))('%s can fit and remove every package independently of the stock car', id => {
  const car = CAR_PHYSICS[id], snapshot = structuredClone(car);
  expect(performanceCar(car, {}, { ecuHigh: 5 })).toBe(car);
  let prev = car;
  for (const stage of [1, 2, 3]) {
    const next = performanceCar(car, Object.fromEntries(PARTS.map(part => [part, stage])));
    const a = next.vehicle, b = prev.vehicle;
    expect(a.mass).toBeLessThan(b.mass);
    expect(a.grip!).toBeGreaterThan(b.grip!);
    expect(a.cgHeight).toBeLessThan(b.cgHeight);
    expect(a.brakeTorque).toBeGreaterThan(b.brakeTorque);
    expect(a.shiftTime!).toBeLessThan(b.shiftTime!);
    expect(a.liftF).toBeGreaterThan(b.liftF);
    expect(a.liftR).toBeGreaterThan(b.liftR);
    expect(a.nitrous!.seconds).toBeGreaterThan(b.nitrous?.seconds ?? 0);
    expect(next.engine.press).toBeTruthy();
    expect(Math.max(...next.engine.torque)).toBeGreaterThan(Math.max(...prev.engine.torque));
    prev = next;
  }
  expect(car).toEqual(snapshot);
});

it('shifts power between RPM ranges and trades spray duration for torque', () => {
  const car = CAR_PHYSICS.car86;
  for (const part of ['ecu', 'turbo']) {
    const map = part === 'ecu' ? 'ecu' : 'boost';
    const a = performanceCar(car, { [part]: 3 }, { [map + 'Low']: 5 });
    const b = performanceCar(car, { [part]: 3 }, { [map + 'High']: 5 });
    expect(fullTorque(3000, a.engine)).toBeGreaterThan(fullTorque(3000, b.engine));
    expect(fullTorque(6700, a.engine)).toBeLessThan(fullTorque(6700, b.engine));
  }
  const short = performanceCar(car, { nitrous: 1 }, { nitrous: 5 }).vehicle.nitrous!;
  const long = performanceCar(car, { nitrous: 1 }, { nitrous: -5 }).vehicle.nitrous!;
  expect(short.gain).toBeGreaterThan(long.gain);
  expect(short.gain * short.seconds).toBeCloseTo(long.gain * long.seconds);
});

it('injects through the drivetrain, cuts when braking and runs out', async () => {
  const car = performanceCar(usualCar(CAR_PHYSICS.car86, 'tarmac'), { nitrous: 1 }, { nitrous: 5 });
  const drive = async (spray: boolean) => {
    const s = await Sim.create(new TestGround(KIND.asphalt, 0), { car });
    const c = s.car;
    c.reset(0, 0, 0, 22, 3);
    c.input.throttle = 1;
    c.input.nitrous = spray;
    for (let i = 0; i < 1 / DT; i++) s.step();
    return s;
  };
  const s = await drive(true), c = s.car;
  expect(c.speedForward).toBeGreaterThan((await drive(false)).car.speedForward);
  expect(c.spraying).toBe(true);
  const remaining = c.nitrous;
  c.input.brake = 1;
  s.step();
  expect(c.spraying).toBe(false);
  expect(c.nitrous).toBe(remaining);
  c.input.brake = 0;
  for (let i = 0; i < 4 / DT; i++) s.step();
  expect(c.nitrous).toBe(0);
  expect(c.spraying).toBe(false);
});
