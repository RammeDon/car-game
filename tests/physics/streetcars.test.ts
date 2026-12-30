import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { brandOf, BRANDS, STREET_BRANDS } from '../../src/game/brands.ts';
import { ALL_CARS, CARS, carOf, STREET_CARS } from '../../src/game/cars.ts';
import { usualCar } from '../../src/game/setups.ts';

import type { CarShape } from '../../src/render/carshape.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { KIND, TestGround } from '../../src/physics/surface.ts';
import { pedalFor } from '../../src/physics/engine.ts';
import builds from '../../src/physics/street.json';

it('keeps the rally field intact and includes the three extra Japanese builds', () => {
  expect(CARS).toHaveLength(15);
  expect(STREET_CARS).toHaveLength(18);
  expect(new Set(ALL_CARS.map(c => c.id)).size).toBe(33);
  expect(new Set(ALL_CARS.map(c => c.name)).size).toBe(33);
  for (const scene of ['JDM', 'Muscle', 'German']) {
    const cars = STREET_CARS.filter(c => c.street === scene);
    expect(cars).toHaveLength(scene === 'JDM' ? 8 : 5);
    expect(new Set(cars.map(c => c.group)).size).toBe(3);
  }
  expect(STREET_CARS.map(c => c.id)).toEqual(Object.keys(builds));
  expect(STREET_BRANDS.flatMap(b => b.cars).sort()).toEqual(Object.keys(builds));
  expect(STREET_BRANDS.filter(b => !BRANDS.some(r => r.id === b.id))).toHaveLength(4);
  expect(new Set(STREET_BRANDS.map(b => b.emblem)).size).toBe(9);
  expect(new Set(STREET_BRANDS.map(b => b.word.d)).size).toBe(9);
  for (const b of STREET_BRANDS) {
    expect(b.emblem).toMatch(/^M/);
    expect(b.word.w).toBeGreaterThan(100);
    expect(b.story.length).toBeGreaterThan(0);
    for (const id of b.cars) {
      expect(brandOf(id)).toBe(b);
      expect(carOf(id).brand).toBe(b);
      expect(b.models[id].d).toBeTruthy();
    }
  }
});

it.each(STREET_CARS)('$name has a complete kit, matching chassis and production gearing', car => {
  const b = builds[car.id as keyof typeof builds], shell = carOf('car' + b.shell);
  const p = car.physics, v = p.vehicle, tarmac = usualCar(p, 'tarmac');
  expect(car.year).toBeGreaterThanOrEqual(1980);
  expect(car.year).toBeLessThan(2000);
  expect(car.tips.length).toBeGreaterThan(0);
  expect(tarmac.vehicle.street).toBe(true);
  expect(tarmac.vehicle.ride ?? 0).toBe(0);
  expect(v.trackF).toBeGreaterThan(shell.physics.vehicle.trackF);
  expect(v.liftF).toBe(b.splitter * 0.1);
  expect(v.liftR).toBe(b.wing * 0.12);
  expect(p.engine.torque).not.toEqual(carOf('car' + b.engine).physics.engine.torque);
  expect(p.drive.frontShare).toBe(v.frontShare);
  expect(p.drive.gears).toEqual(b.gears);
  expect(p.drive.final).toBe(b.final);
  expect(p.drive.frontShare).toBe(b.share);
  expect(car.facts.hp).toBe(b.ps);
  expect(car.facts.nm).toBe(b.nm);
  expect(car.gauge.red).toBeLessThan(p.engine.limiter);
  const f = 'public/assets/car/' + car.id;
  const shape = JSON.parse(readFileSync(f + '.json', 'utf8')) as CarShape;
  expect(shape.id).toBe(car.id);
  for (const key of ['wheelbase', 'trackF', 'trackR', 'tyreRadius'] as const) expect(shape[key]).toBeCloseTo(v[key], 4);
  expect(shape.arches.front - shape.arches.rear).toBeCloseTo(v.wheelbase);
  expect(shape.materials.street_alloy).toBeDefined();
  expect(shape.pods).toHaveLength(0);
  for (const key of ['touch', 'lower', 'cabin'] as const) {
    const points = shape[key]?.map(pt => pt.map((v, axis) =>
      +(key === 'touch' && axis === 1 ? Math.max(v, 0.19) : v).toFixed(3)));
    expect(p.body[key]).toEqual(points);
  }
  const texture = readFileSync(f + '.webp');
  expect(texture.toString('ascii', 8, 12)).toBe('WEBP');
  expect(texture.length).toBeGreaterThan(10000);
});

it.each(STREET_CARS)('$name launches cleanly and engine brakes in its tarmac setup', async car => {
  const p = usualCar(car.physics, 'tarmac');
  const make = async () => Sim.create(new TestGround(KIND.asphalt, 0), { car: p });
  const start = async (rpm: number) => {
    const s = await make(), c = s.car;
    c.reset(0, 0, 0);
    c.input.handbrake = 1;
    c.input.throttle = pedalFor(rpm, p.engine);
    for (let i = 0; i < 1.6 / DT; i++) s.step();
    c.input.handbrake = 0;
    c.input.throttle = 1;
    let t = 0;
    while (c.speedForward < 50 / 3.6 && t < 5) {
      c.input.steer = Math.max(-1, Math.min(1, (c.driftAngle * 1.4 - c.yawRate * 0.15 - c.yaw * 0.5) / c.p.maxSteer));
      s.step();
      t += DT;
    }
    return t;
  };
  const time = await start(p.engine.launch);
  expect(time).toBeLessThan(p.drive.frontShare === 1 ? 3.9 : p.drive.frontShare === 0 ? 3.6 : 2.4);
  expect(time).toBeLessThan(await start(p.engine.idle + 300) + 0.05);
  expect(time).toBeLessThan(await start(p.engine.limiter) + 0.05);
  const decel = async (gear: number) => {
    const s = await make(), c = s.car;
    c.autoShift = false;
    c.reset(0, 0, 0, 19, gear);
    for (let i = 0; i < 0.3 / DT; i++) s.step();
    const speed = c.speedForward;
    for (let i = 0; i < 1 / DT; i++) s.step();
    return (speed - c.speedForward) / 9.81;
  };
  const second = await decel(2);
  expect(second).toBeGreaterThan(0.08);
  expect(second).toBeGreaterThan(await decel(p.drive.gears.length) * 1.35);
});
