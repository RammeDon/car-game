/** What the car screen and the stage cards claim has to be true. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cardOf, CARDS, medal } from '../../src/game/ui/cards.ts';
import { FACTS } from '../../src/game/ui/carfacts.ts';
import { ALL, Settings } from '../../src/game/ui/settings.ts';
import { STAGES } from '../../src/game/stages.ts';
import { fullTorque } from '../../src/physics/engine.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { RALLY_CAR } from '../../src/physics/vehicle.ts';
import { accel, brake, flat } from './drives.ts';

it('U1 the figures of the car are those of the simulation', async () => {
  let hp = 0, nm = 0; for (let r = 1000; r < 7500; r += 50) { nm = Math.max(nm, fullTorque(r)); hp = Math.max(hp, fullTorque(r) * r * Math.PI / 30 / 735.5); } expect(Math.abs(hp - FACTS.hp)).toBeLessThan(4); expect(Math.abs(nm - FACTS.nm)).toBeLessThan(4); expect(RALLY_CAR.mass).toBe(FACTS.kg);
  expect(Math.abs((await accel(0)).t100 - FACTS.to100)).toBeLessThan(0.15); expect(Math.abs((await brake(0)).dist - FACTS.stop)).toBeLessThan(1.6);
  const s = await Sim.create(flat(0, 0)), c = s.car; c.reset(0, 0, 0, 45, 5); c.input.throttle = 1; for (let i = 0; i < 35 / DT; i++) s.step(); expect(Math.abs(c.speed * 3.6 - FACTS.top)).toBeLessThan(6);
}, 30_000);
it('U2 every stage has its card, made from the stage as it is now', () => {
  for (const s of STAGES) { const D = JSON.parse(readFileSync(`public/assets/stage/${s.file}`, 'utf8')), c = cardOf(s.id); expect(c.id).toBe(s.id); expect(c.key).toBe(`${D.seed}-${D.length}`); expect(Math.abs(c.km - (D.finishS - D.startS) / 1000)).toBeLessThan(0.06); expect(c.medals[0]).toBeGreaterThan(c.medals[1]); expect(c.medals[1]).toBeGreaterThan(c.medals[2]); } expect(CARDS.length).toBe(STAGES.length);
});
it('U3 medals', () => { const c = cardOf('forest'), [b, s, g] = c.medals; expect([g, g + 0.01, s, b, b + 0.01, 0].map(t => medal(c, t))).toEqual(['gold', 'silver', 'silver', 'bronze', null, null]); });
it('U4 settings: presets fill in the single aids, a change of one makes it custom, everything is remembered', () => {
  const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }, told: string[] = [], a = new Settings(store, k => told.push(k)); for (const s of ALL) expect(a.v[s.key], s.key).toBeDefined();
  a.set('help', 'slides'); expect(a.v.aidAngle).toBe('large'); expect(told).toContain('aidAngle'); a.set('aidBrake', '0'); expect(a.v.help).toBe('custom'); a.set('aidBrake', '1'); expect(a.v.help).toBe('slides'); const V = ALL.find(s => s.key === 'volume')!; for (let i = 0; i < 30; i++) a.move(V, 1); expect(a.v.volume).toBe('1.00');
  const H = ALL.find(s => s.key === 'help')!; for (let i = 0; i < 6; i++) { a.move(H, 1); expect(a.v.help).not.toBe('custom'); } a.set('gearbox', 'manual'); expect(new Settings(store, () => undefined).v.gearbox).toBe('manual'); expect(new Settings({ getItem: () => '{broken', setItem: () => { throw new Error('full'); } }, () => undefined).v.help).toBe('full');
});
