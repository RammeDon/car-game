/** The rules of the city's events, by themselves and with cars that drive them. */
import { expect, it } from 'vitest';
import { doppler, engineLoop } from '../../src/audio/rivals.ts';
import { aimFor, Contest, slippery, type Word } from '../../src/city/contest.ts';
import { brave, drawCourse, type Shared } from '../../src/city/course.ts';
import type { Kind, Meet } from '../../src/city/events.ts';
import { CityGround, Land } from '../../src/city/land.ts';
import { settle } from '../../src/city/blocks.ts';
import { weave } from '../../src/city/net.ts';
import { field, Rival } from '../../src/city/rivals.ts';
import { Countdown, Drift, driftGoal, gates, places } from '../../src/city/rules.ts';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { carOf, STREET_CARS } from '../../src/game/cars.ts';
import { DT, Sim } from '../../src/physics/sim.ts';

const net = weave(), land = new Land(net), town = settle(land), slide = (deg: number, v = 20) => ({ driftAngle: deg / 57.3, speed: v, speedForward: v * Math.cos(deg / 57.3) });

it('C1 the clock of a checkpoint run gains at every gate, ends at zero, and is won at the line', () => {
  const t = Float64Array.from({ length: 3001 }, (_, s) => s / 30), G = gates(0, 3000, t, 0.5); expect(G.list.at(-1)!.s).toBe(3000); expect(G.list.length).toBeGreaterThan(3); const drive = (v: number) => { const c = new Countdown(G.first, G.list); let plus = 0; for (let i = 0; !c.over && i < 1e6; i++) plus += c.update(DT, i * DT * v); return { c, plus }; };
  const good = drive(29), slow = drive(23.5); expect(good.c.over).toBe('won'); expect(good.plus).toBe(G.list.reduce((a, g) => a + g.plus, 0)); expect(good.c.left).toBeGreaterThan(0); expect(slow.c.over).toBe('lost'); expect(slow.c.left).toBe(0); expect(slow.c.next).toBeGreaterThan(0);
});
it('C2 sliding earns points, more with angle and speed, straight driving and spinning none, and a wall takes the slide but not what is safe', () => {
  const run = (deg: number, v: number, s: number, d = new Drift()) => { for (let i = 0; i < s / DT; i++) d.update(DT, slide(deg, v), 0); return d; }; expect(run(0, 30, 4).total).toBe(0); expect(run(120, 20, 4).total).toBe(0); expect(run(30, 4, 4).total).toBe(0); expect(run(40, 20, 2).total).toBeGreaterThan(run(20, 20, 2).total); expect(run(30, 28, 2).total).toBeGreaterThan(run(30, 16, 2).total);
  const d = run(35, 22, 3); run(0, 22, 2, d); const safe = d.score; expect(safe).toBeGreaterThan(300); expect(d.chain).toBe(0); run(35, 22, 3, d); expect(d.total).toBeGreaterThan(safe); d.update(DT, slide(35), 5); expect(d.news?.what).toBe('lost'); expect(d.total).toBe(safe); expect(driftGoal(1500, 1)).toBeGreaterThan(driftGoal(1500, 0)); expect(driftGoal(1500, 0.5, 1)).toBeLessThan(driftGoal(1500, 0.5, 0));
});
it('C3 places go by time over the line, then by distance', () => { expect(places([{ s: 50, done: null }, { s: 99, done: 12 }, { s: 99, done: 11 }, { s: 60, done: null }])).toEqual([4, 2, 1, 3]); });
it('C4 the field is three other cars of the same class with three names', () => { for (const c of STREET_CARS) for (const seed of [1, 77, 9001]) { const f = field(c, STREET_CARS, seed); expect(f).toHaveLength(3); expect(new Set(f.map(q => q.name)).size).toBe(3); for (const q of f) expect(carOf(q.id).group).toBe(c.group); } });
it('C5 the tyres of a drift event slide sooner, and only these are changed', () => { const a = carOf('car72').physics, b = slippery(a); expect(b.vehicle.grip!).toBeLessThan((a.vehicle.grip ?? 1) * 0.8); expect(b.vehicle.mass).toBe(a.vehicle.mass); expect(b.engine).toBe(a.engine); expect(slippery(a).vehicle.grip).toBe(b.vehicle.grip); });

const meet = (kind: Kind, hard = 0.5): Meet => ({ id: 0, kind, venue: 'street', name: 'x', road: 0, s: 0, x: 0, y: 0, z: 0, seed: 1, hard });
async function play(kind: Kind, pace: number, rivals = 0, most = 220): Promise<{ c: Contest; words: Word[]; places: number[] }> {
  const way = drawCourse(net, 5 * 7919, { length: [1900, 3300], loop: false, taste: 'street' }) as unknown as Shared, spec = carOf('car72').physics, g = new CityGround(land), sim = await Sim.create(g, { obstacles: town.obstacles, car: spec }), m = meet(kind), others: Rival[] = [];
  for (let i = 0; i < rivals; i++) { const q = new CityGround(land); others.push(await Rival.make('car77', `R${i}`, carOf('car77').physics, q, town.obstacles, way, 0.8 + i * 0.03, i, c => q.follow(c))); } const view = way.view(), c = new Contest(m, way, aimFor(m, way, spec), others), words: Word[] = [], seen: number[] = []; c.ready(); const p = c.grid; g.follow({ py: p.y + 0.4 }); sim.car.reset(p.x, p.z, p.yaw, 0, 1); const d = new AutoDriver(view, sim.car, pace); d.target.set(brave(view, spec, pace));
  for (let t = 0; t < most && c.phase !== 'over'; t += DT) { if (c.phase === 'count') { sim.car.input.handbrake = 1; sim.car.input.throttle = 0; } else { sim.car.input.handbrake = 0; d.update(DT); } g.follow(sim.car); sim.step(); words.push(...c.step(sim)); if (c.phase === 'go') seen.push(c.place); } for (let t = 0; t < 40 && c.rivals.some(r => r.done === null); t += DT) { sim.car.input.throttle = 0; sim.car.input.brake = 1; g.follow(sim.car); sim.step(); c.step(sim); } sim.world.free(); return { c, words, places: seen };
}
it('C6 a quick driver makes every checkpoint, and the same run beats the time attack of that course', async () => { const { c, words } = await play('checkpoint', 0.9); expect(c.won).toBe(true); expect(words.filter(w => w.what === 'gate')).toHaveLength(c.clock!.list.length); expect(words.at(-1)!.what).toBe('end'); expect(c.figure).toBeCloseTo(c.time, 5); const t = aimFor(meet('time', 1), c.way, carOf('car72').physics).goal; expect(c.time).toBeLessThan(t * 1.02); expect(aimFor(meet('time', 0), c.way, carOf('car72').physics).goal).toBeGreaterThan(t); });
it('C7 someone who dawdles runs out of time', async () => { const { c } = await play('checkpoint', 0.25); expect(c.won).toBe(false); expect(c.clock!.over).toBe('lost'); expect(c.figure).toBeNull(); });
it('C8 a race has four at the finish, those behind the player with later times of their own', async () => { const { c, words } = await play('race', 0.93, 3); expect(words[0].what).toBe('go'); expect(c.phase).toBe('over'); const l = c.standing({ name: 'You', car: 'car72' }); expect(l).toHaveLength(4); expect(l.findIndex(q => q.me)).toBe(c.place - 1); for (let i = 1; i < 4; i++) expect(l[i].time).toBeGreaterThanOrEqual(l[i - 1].time); expect(l.every(q => q.time > 30 && q.time < 260)).toBe(true); expect(c.won).toBe(c.place === 1); const late = l.slice(c.place).filter(q => !q.guess); for (const q of late) expect(q.time).toBeGreaterThan(c.time); c.free(); });
it('C9 the engine of a rival is a loop without a seam, and falls in pitch as it moves off', () => { const a = engineLoop('car72', 24000); let step = 0, sum = 0; for (let i = 1; i < a.length; i++) { step = Math.max(step, Math.abs(a[i] - a[i - 1])); sum += a[i] ** 2; } expect(Math.abs(a[0] - a.at(-1)!)).toBeLessThanOrEqual(step); expect(Math.sqrt(sum / a.length)).toBeCloseTo(0.16, 2); expect(doppler(40)).toBeLessThan(1); expect(doppler(-40)).toBeGreaterThan(1); });
