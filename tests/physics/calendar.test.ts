/** Exhaustive data checks complement the longer simulated drives in rallies.test.ts. */
import { readFileSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CARS } from '../../src/game/cars.ts';
import { Career } from '../../src/game/career/career.ts';
import { LEVELS, single } from '../../src/game/career/field.ts';
import { wayOf } from '../../src/game/course.ts';
import { Limits } from '../../src/game/limits.ts';
import { runKey } from '../../src/game/run.ts';
import { SECTORS, Sectors } from '../../src/game/sectors.ts';
import { Stage } from '../../src/game/stage.ts';
import { RALLIES, STAGES } from '../../src/game/stages.ts';
import { CARDS, cardOf, goals } from '../../src/game/ui/cards.ts';

it('has assets, medal times, unique records and a complete field for every race', () => {
  const keys = new Set<string>(), calendar = RALLIES.flatMap(r => r.stages.map(s => s.id)).sort();
  expect(calendar).toEqual(STAGES.map(s => s.id).sort());
  expect(calendar).toEqual(CARDS.map(c => c.id).sort());
  for (const car of CARS) for (const ext of ['json', 'car', 'webp']) {
    expect(statSync(`public/assets/car/${car.id}.${ext}`).size).toBeGreaterThan(0);
  }
  for (const stage of STAGES) for (const dir of ['back', 'forward'] as const) for (const car of CARS) {
    const card = cardOf(stage.id), key = runKey(card.key, dir, car.id);
    expect(keys.has(key), key).toBe(false); keys.add(key);
    const [bronze, silver, gold] = goals(card, dir, car.id);
    expect(bronze > silver && silver > gold && gold > 0, key).toBe(true);
    for (const night of [true, false]) {
      let previous = Infinity;
      for (const level of LEVELS) {
        const field = single(stage.id, dir, night, car.id, level.id), race = `${key} ${level.id} ${night ? 'night' : 'day'}`;
        expect(field, race).toHaveLength(19);
        expect(new Set(field.map(d => d.driver)).size, race).toBe(19);
        expect(field.every((d, i) => d.at.length === SECTORS &&
          d.at.every((t, j) => Number.isFinite(t) && t > (d.at[j - 1] ?? 0)) &&
          (!i || field[i - 1].at.at(-1)! <= d.at.at(-1)!)), race).toBe(true);
        expect(field[0].at[3], race).toBeLessThan(previous);
        previous = field[0].at[3];
      }
    }
  }
});

it('can follow each centerline in both directions without false penalties or missing sectors', () => {
  for (const stage of STAGES) {
    const ground = new Stage(JSON.parse(readFileSync('public/assets/stage/' + stage.file, 'utf8')));
    expect(cardOf(stage.id).key).toBe(`${ground.data.seed}-${ground.data.length}`);
    for (const dir of ['back', 'forward'] as const) {
      const way = wayOf(ground, dir), { startS, finishS } = way.data, limits = new Limits(way);
      const splits = new Sectors(startS, finishS, stage.id, null);
      limits.reset(startS);
      for (let s = startS; s <= finishS + 1; s++) {
        const p = way.place(s, 0), verdict = limits.update({
          px: p.x, pz: p.z, U: [0, 1, 0], vx: 20 * Math.sin(p.yaw), vz: 20 * Math.cos(p.yaw),
        }, 0.05);
        if (!Number.isFinite(p.x + p.y + p.z + p.yaw + limits.here) || verdict !== 'ok' || Math.abs(limits.here - s) > 1)
          throw new Error(`${stage.id} ${dir} at ${s} m projected to ${limits.here} m (${verdict})`);
        splits.update(limits.here, (s - startS) / 20);
      }
      expect(splits.done, stage.id + ' ' + dir).toHaveLength(SECTORS);
    }
  }
});

it('reloads a complete season for each team, class and difficulty, including retirements', () => {
  for (const car of CARS) for (const level of LEVELS) {
    let raw = 'null';
    const store = { getItem: () => raw, setItem: (_: string, value: string) => { raw = value; } };
    let career = new Career(store, () => 100, () => 0.502);
    career.begin(car.brand.id, car.group, level.id);
    expect(career.car).toBe(car.id);
    for (let i = 0; i < STAGES.length; i++) {
      const next = career.next!;
      expect(career.field()).toHaveLength(19);
      if (i % 5 === 1) career.giveUp(200);
      else career.finish(165 + i);
      career = new Career(store);
      expect(career.stage(next.rally, next.stage)).toHaveLength(20);
    }
    expect(career.next).toBeNull();
    expect(career.done).toBe(RALLIES.length);
    expect(career.past).toHaveLength(1);
    expect(career.table()).toHaveLength(20);
    expect(career.teams()).toHaveLength(5);
  }
});
