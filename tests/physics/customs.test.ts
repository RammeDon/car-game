import { accel } from './drives.ts';
import { PARTS } from '../../src/physics/performance.ts';
import { KIND } from '../../src/physics/surface.ts';
﻿import { expect, it } from 'vitest';
import { STREET_CARS, CARS } from '../../src/game/cars.ts';
import { appearance, sections, visual } from '../../src/game/customs.ts';
import { Setups, usualCar } from '../../src/game/setups.ts';
import { join, worth, bring } from '../../src/game/saves.ts';
import { clean, same, tuned, tabsFor } from '../../src/game/tuning.ts';
import { Customs } from '../../src/game/ui/customs.ts';

it('keeps the factory drivetrain and road rubber for all 18 cars and keeps rally presets separate', () => {
  const s = new Setups(null);
  expect(STREET_CARS).toHaveLength(18);
  for (const { id, physics } of STREET_CARS) {
    const n = s.now(id, 'tarmac');
    expect(n).toMatchObject({ usual: true, id: 'factory', tune: { tyres: 1 } });
    const spec = tuned(physics, n.tune);
    expect(spec).toEqual(usualCar(physics, 'tarmac'));
    expect(spec.vehicle).toMatchObject({ street: true, ride: 0, brakeTorque: physics.vehicle.brakeTorque, mass: physics.vehicle.mass });
    expect(spec.engine.torque).toEqual(physics.engine.torque);
    expect(spec.drive.gears).toEqual(physics.drive.gears);
    expect(appearance(s.look(id))).toEqual({});
    expect(s.now(id, 'loose').tune).toEqual({});
  }
  for (const c of CARS) {
    expect(s.now(c.id, 'tarmac').id).toBe('tarmac');
    expect(tuned(c.physics, { part_turbo: 3 })).toBe(c.physics);
  }
});

it('round trips a named build with a turbo conversion, map and four layers independently of other cars', () => {
  let data = '';
  const db = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
  const id = 'car86', physics = STREET_CARS.find(c => c.id === id)!.physics;
  const s = new Setups(db), ui = new Customs();
  ui.tab = 'Dyno';
  ui.change(s, id, 'map_boostHigh', 1);
  expect(s.now(id, 'tarmac').usual).toBe(true);
  ui.tab = 'Performance';
  for (const p of sections.Performance) ui.change(s, id, p.key, -1);
  expect(worth({ setups: JSON.parse(data) })).toBe(true);
  ui.tab = 'Dyno';
  ui.change(s, id, 'map_boostHigh', 1);
  const own = s.add(id, 'Track', 'tarmac')!;
  s.choose(id, 'factory', 'tarmac');
  for (const item of visual) {
    ui.tab = Object.keys(sections).find(tab => sections[tab].includes(item))!;
    ui.change(s, id, item.key, 1);
  }
  const b = new Setups(db);
  expect(appearance(b.look(id))).toMatchObject({ vinyl: 1, vinyl2: 1, vinyl3: 1, vinyl4: 1, neon: '#eeeeeb' });
  expect(b.look('car87')).toEqual({});
  expect(b.now(id, 'tarmac').usual).toBe(true);
  b.choose(id, own.id, 'tarmac');
  const tune = b.now(id, 'tarmac').tune, spec = tuned(physics, tune);
  expect(tune).toMatchObject({ part_turbo: 3, map_boostHigh: 1 });
  expect(tabsFor(spec).flatMap(t => t.list).some(x => x.key === 'boost')).toBe(true);
  expect(tuned(physics, { ...tune, boost: 5 }).engine.torque).not.toEqual(spec.engine.torque);
  expect(spec.vehicle.ride).toBeLessThan(0);
  expect(spec.vehicle.mass).toBeLessThan(physics.vehicle.mass);
  expect(spec.vehicle.nitrous?.seconds).toBeGreaterThan(0);
  expect(same(tune, { tyres: 1 })).toBe(false);
  expect(b.now('car87', 'tarmac').usual).toBe(true);
});

it('merges different cars across devices and bounds saved choices', () => {
  const a = { looks: { car70: { paint: 1 } } }, b = { looks: { car86: { paint: 2 } } };
  const looks = { ...a.looks, ...b.looks };
  expect(join('setups', null, a, b).looks).toEqual(looks);
  expect(bring('setups', b, a).looks).toEqual(looks);
  expect(appearance({ paint: -10, lights: 12, neon: Infinity })).toEqual({});
  expect(clean({ part_engine: 30, map_ecuLow: -22, part_unknown: 1, part_turbo: NaN })).toEqual({ part_engine: 3, map_ecuLow: -5 });
});

it.each(STREET_CARS.map(c => [c.id, c] as const))('%s accelerates faster with the complete Extreme setup, without spraying', async (_, car) => {
  const tune = { tyres: 1, ...Object.fromEntries(PARTS.map(p => ['part_' + p, 3])) };
  const result = await accel(KIND.asphalt, tuned(car.physics, tune));
  expect(result.t100).toBeGreaterThan(0);
  expect(result.t100).toBeLessThan(car.facts.to100);
});
