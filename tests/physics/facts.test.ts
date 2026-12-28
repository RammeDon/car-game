/** What the car screen and the stage cards claim has to be true. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cardOf, CARDS, goals, medal } from '../../src/game/ui/cards.ts';
import { ALL_CARS, CARS } from '../../src/game/cars.ts';
import { ALL, Settings } from '../../src/game/ui/settings.ts';
import { STAGES } from '../../src/game/stages.ts';
import { usualCar } from '../../src/game/setups.ts';
import { isStreet } from '../../src/game/tuning.ts';
import { KIND } from '../../src/physics/surface.ts';
import { fullTorque } from '../../src/physics/engine.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { accel, brake, flat } from './drives.ts';

for (const c of ALL_CARS) it(`U1 the figures of ${c.name.toLowerCase()} are those of the simulation`, async () => {
  const stock = c.physics, street = isStreet(stock.id);
  const ground = street ? KIND.asphalt : KIND.packed;
  const P = street ? usualCar(stock, 'tarmac') : stock, F = c.facts, E = P.engine; let hp = 0, nm = 0; for (let r = 1000; r < E.limiter; r += 50) { nm = Math.max(nm, fullTorque(r, E)); hp = Math.max(hp, fullTorque(r, E) * r * Math.PI / 30 / 735.5); } expect(Math.abs(hp - F.hp)).toBeLessThan(4); expect(Math.abs(nm - F.nm)).toBeLessThan(4); expect(P.vehicle.mass).toBe(F.kg);
  expect(Math.abs((await accel(ground, P)).t100 - F.to100)).toBeLessThan(0.2); expect(Math.abs((await brake(ground, 1, P)).dist - F.stop)).toBeLessThan(2.2);
  const s = await Sim.create(flat(ground, 0), { car: P }), v = s.car; v.reset(0, 0, 0, 45, Math.min(5, P.drive.gears.length)); v.input.throttle = 1; for (let i = 0; i < 35 / DT; i++) s.step(); expect(Math.abs(v.speed * 3.6 - F.top)).toBeLessThan(6);
}, 60_000);
it('U2 every stage has its card, made from the stage as it is now, with times to beat for each car both ways', () => {
  for (const s of STAGES) { const D = JSON.parse(readFileSync(`public/assets/stage/${s.file}`, 'utf8')), c = cardOf(s.id); expect(c.id).toBe(s.id); expect(c.key).toBe(`${D.seed}-${D.length}`); expect(Math.abs(c.km - (D.finishS - D.startS) / 1000)).toBeLessThan(0.06); for (const d of ['forward', 'back']) for (const q of CARS) { const [b, si, g] = goals(c, d, q.id); expect(b).toBeGreaterThan(si); expect(si).toBeGreaterThan(g); expect(g).toBeGreaterThan(100); } } expect(CARDS.length).toBe(STAGES.length);
});
it('U3 medals', () => { const G = goals(cardOf('forest'), 'forward', 'car17'), [b, s, g] = G; expect([g, g + 0.01, s, b, b + 0.01, 0].map(t => medal(G, t))).toEqual(['gold', 'silver', 'silver', 'bronze', null, null]); });
it('U4 settings: presets fill in the single aids, a change of one makes it custom, everything is remembered', () => {
  const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }, told: string[] = [], a = new Settings(store, k => told.push(k)); for (const s of ALL) expect(a.v[s.key], s.key).toBeDefined();
  a.set('help', 'slides'); expect(a.v.aidAngle).toBe('large'); expect(told).toContain('aidAngle'); a.set('aidBrake', '0'); expect(a.v.help).toBe('custom'); a.set('aidBrake', '1'); expect(a.v.help).toBe('slides'); const V = ALL.find(s => s.key === 'volume')!; for (let i = 0; i < 30; i++) a.move(V, 1); expect(a.v.volume).toBe('1.00');
  const H = ALL.find(s => s.key === 'help')!; for (let i = 0; i < 6; i++) { a.move(H, 1); expect(a.v.help).not.toBe('custom'); } a.set('gearbox', 'manual'); expect(new Settings(store, () => undefined).v.gearbox).toBe('manual'); expect(new Settings({ getItem: () => '{broken', setItem: () => { throw new Error('full'); } }, () => undefined).v.help).toBe('full');
});
