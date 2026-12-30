import { expect, it } from 'vitest';
import { single } from '../../src/game/career/field.ts';
import pars from '../../src/game/career/pars.json';
import { CARS } from '../../src/game/cars.ts';
import { STAGES, stageOf } from '../../src/game/stages.ts';
import { cardOf, goals, medal } from '../../src/game/ui/cards.ts';
import { DT } from '../../src/physics/sim.ts';
import qualifying from '../../tools/stage/qualifying.json';
import { loadRoad, qualify, type Recipe } from '../../tools/stage/qualify.ts';

const runs: Record<string, Recipe & { ticks: number }> = qualifying;

it('requires near-qualifying pace for gold and makes Extreme winnable on every road', () => {
  expect(Object.keys(runs)).toHaveLength(STAGES.length * 2 * 3);
  for (const { id } of STAGES) for (const dir of ['forward', 'back'] as const) {
    const control = pars[id as keyof typeof pars][dir === 'forward' ? 0 : 1];
    let previous = Infinity;
    for (const group of ['Z', 'X', 'S']) {
      const key = `${id}/${dir}/${group}`, run = runs[key], reference = run.ticks * DT;
      expect(CARS.some(c => c.id === run.car && c.group === group), key).toBe(true);
      const targets = goals(cardOf(id), dir, run.car), [bronze, silver, gold] = targets;
      expect(gold, key).toBeLessThan(previous);
      previous = gold;
      expect(medal(targets, reference), key).toBe('gold');
      expect(medal(targets, reference * 1.005), key).toBe('silver');
      expect(silver / gold, key).toBeCloseTo(1.055, 2);
      expect(bronze / gold, key).toBeCloseTo(1.13, 2);
      // The former 0.93-pace reference must miss gold even in the fastest car.
      const fastest = Math.min(...control.filter((_, i) => CARS[i].group === group));
      expect(gold, key).toBeLessThan(fastest);
      for (const night of [true, false]) {
        const winner = single(id, dir, night, run.car, 'extreme')[0].at[3];
        expect(winner, key).toBeGreaterThan(reference);
        expect(winner, key).toBeLessThan(reference * 1.01);
      }
    }
  }
});

it('can reproduce a gold on Skogslandet and loses it with a more cautious drive', async () => {
  const { ground, scenery } = loadRoad(stageOf('forest').file);
  const run = runs['forest/forward/X'], targets = goals(cardOf('forest'), 'forward', run.car);
  const fast = await qualify('forest', 'forward', run, ground, scenery);
  expect(fast.reason).toBe('');
  expect(fast.ticks).toBe(run.ticks);
  expect(medal(targets, fast.ticks * DT)).toBe('gold');
  const slower = await qualify('forest', 'forward', { ...run, pace: 0.98 }, ground, scenery);
  expect(slower.reason).toBe('');
  expect(medal(targets, slower.ticks * DT)).not.toBe('gold');
}, 90_000);
