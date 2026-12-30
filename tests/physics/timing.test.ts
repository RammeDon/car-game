import { expect, it } from 'vitest';
import { clock } from '../../src/game/run.ts';
import { CARDS, medal, MEDALS } from '../../src/game/ui/cards.ts';
import { DT } from '../../src/physics/sim.ts';

it('carries rounded hundredths into minutes on the HUD and result screens', () => {
  expect(clock(59.994)).toBe('0:59.99');
  expect(clock(59.999999999)).toBe('1:00.00');
  expect(clock(239.999)).toBe('4:00.00');
  expect(clock(600.005)).toBe('10:00.01');
});

it('awards exact medal ties including accumulated times from earlier saves', () => {
  for (const card of CARDS) for (const goals of Object.values(card.medals)) {
    for (const [i, goal] of goals.entries()) {
      let legacy = 0;
      for (let j = 0; j < Math.round(goal / DT); j++) legacy += DT;
      expect(medal(goals, legacy)).toBe(MEDALS[i]);
      expect(medal(goals, goal)).toBe(MEDALS[i]);
      expect(medal(goals, goal + DT)).not.toBe(MEDALS[i]);
    }
  }
});
