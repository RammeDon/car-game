/** What the hands feel: every cause has its own pattern, and it is clearly more than before. */
import { expect, it } from 'vitest';
import { motor, Rumble, type Buzz } from '../../src/game/rumble.ts';
import { DT, type Obstacle, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
const keep: Sim[] = [];
/** Drives for `secs` and returns the mean and the highest of each motor in the time from `from` on, and what the version before would have sent. */
async function feel(surface: number, kmh: number, secs: number, drive: (c: Sim['car'], t: number) => void, from = 0.3, obstacles: Obstacle[] = [], shape?: (x: number, z: number) => number): Promise<{ mean: Buzz; top: Buzz; old: number }> {
  const sim = await Sim.create(new TestGround(surface, surface === 5 ? 0.2 : 1, shape), { obstacles }), c = sim.car, r = new Rumble(), mean = { low: 0, high: 0, left: 0, right: 0 }, top = { ...mean }; keep.push(sim); c.reset(0, 0, 0, kmh / 3.6, kmh > 60 ? 3 : kmh > 25 ? 2 : 1); let n = 0, old = 0;
  for (let i = 0; i < secs / DT; i++) { const t = i * DT; drive(c, t); sim.step(); r.step(sim); c.engine.events.bangs.length = 0; if (i % 2) { const b = r.update(sim, 1 / 60); if (t < from) continue; n++; for (const k of ['low', 'high', 'left', 'right'] as const) { mean[k] += b[k]; top[k] = Math.max(top[k], b[k]); } let sl = 0; for (const w of c.wheels) sl = Math.max(sl, w.force.slip); old += Math.min(0.5, sl * 0.10) * Math.min(1, c.speed / 8) + Math.max(0, c.accelVert / 9.81 - 1.7) * 0.4; } }
  for (const k of ['low', 'high', 'left', 'right'] as const) mean[k] /= n; return { mean, top, old: old / n };
}
const hold = (v: number) => (c: Sim['car']) => { c.input.throttle = c.speed * 3.6 < v ? 0.35 : 0.05; };
it('R1 gravel tingles more than tarmac, a parked car hardly moves, and speed alone does not shake the hands', async () => {
  const gravel = await feel(1, 90, 2, hold(90)), tarmac = await feel(5, 90, 2, hold(90)), still = await feel(1, 0, 1, c => { c.input.handbrake = 1; });
  expect(gravel.mean.high).toBeGreaterThan(tarmac.mean.high + 0.03); expect(gravel.mean.low).toBeGreaterThan(tarmac.mean.low + 0.01); expect(still.top.low + still.top.high).toBeLessThan(0.08); expect(gravel.mean.high + gravel.mean.low).toBeLessThan(0.35);
});
it('R2 locked brakes under the left trigger, spinning wheels under the right one', async () => {
  const brake = await feel(1, 90, 1.2, c => { c.input.brake = 1; c.input.handbrake = 1; }), spin = await feel(1, 8, 3, c => { c.input.throttle = 1; }, 0.1); expect(brake.top.left).toBeGreaterThan(0.3); expect(brake.mean.right).toBeLessThan(0.03); expect(spin.top.right).toBeGreaterThan(0.15); expect(spin.mean.left).toBeLessThan(0.03);
});
it('R3 a crash is felt on the side that was hit, and the harder the more', async () => {
  const hit = (x: number, kmh: number) => feel(0, kmh, kmh < 20 ? 3 : 1.6, () => undefined, 0, [{ x, y: -0.5, z: 9, r: 0.17, h: 4 }]), L = await hit(0.6, 50), R = await hit(-0.6, 50), soft = await hit(0.6, 14); expect(L.top.left).toBeGreaterThan(L.top.right * 1.6); expect(R.top.right).toBeGreaterThan(R.top.left * 1.6); expect(L.top.low).toBeGreaterThan(0.7); expect(soft.top.low).toBeLessThan(L.top.low * 0.8); expect(soft.top.low).toBeGreaterThan(0.15);
});
it('R4 landing and gear changes knock', async () => {
  const jump = await feel(0, 90, 2.4, () => undefined, 0, [], (_x, z) => z < 10 ? 0 : z < 22 ? (z - 10) / 12 : 0), shift = await feel(0, 60, 0.6, (c, t) => { if (Math.abs(t - 0.25) < DT / 2) c.shift(1); }, 0.2); expect(jump.top.low).toBeGreaterThan(1.0); expect(shift.top.low).toBeGreaterThan(0.3);
});
it('R5 the slider: nothing at 0, more at 150 %, never beyond full', () => { for (const x of [0.02, 0.1, 0.4, 1, 3]) { expect(motor(x, 0)).toBe(0); expect(motor(x, 1)).toBeGreaterThan(x < 1 ? x : 0.9); expect(motor(x, 1.5)).toBeGreaterThanOrEqual(motor(x, 1)); expect(motor(x, 1.5)).toBeLessThanOrEqual(1); } expect(motor(0.005, 1)).toBe(0); });

it('R6 the engine is not felt in the lower half of the rev counter, then grows exponentially up to the limiter', async () => {
  const at = async (share: number) => { const sim = await Sim.create(new TestGround(5, 0)), c = sim.car, r = new Rumble(); keep.push(sim); c.reset(0, 0, 0, 0, 0); c.input.clutch = 1; c.input.throttle = 1; let sum = 0, n = 0; for (let i = 0; i < 90; i++) { Object.defineProperty(c.engine, 'rpm', { value: c.engine.p.idle + share * (c.engine.limiter - c.engine.p.idle), configurable: true }); const b = r.update(sim, 1 / 60); if (i > 40) { sum += b.low + b.high; n++; } } return sum / n; };
  for (const s of [0, 0.2, 0.35, 0.49]) expect(motor((await at(s)) / 2, 1.5)).toBe(0);
  const v = []; for (const s of [0.6, 0.7, 0.8, 0.9, 1]) v.push(await at(s)); for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThan(v[i - 1] * 1.8); /* every step is larger than the one before: exponential, not a straight line */ for (let i = 2; i < v.length; i++) expect(v[i] - v[i - 1]).toBeGreaterThan((v[i - 1] - v[i - 2]) * 1.5);
  expect(v[2]).toBeLessThan(v[4] * 0.2); expect(v[4]).toBeGreaterThan(1.2);
});
it('R7 grows with the angle of a slide', async () => {
  const at = async (deg: number) => { const sim = await Sim.create(new TestGround(0, 0)), c = sim.car, r = new Rumble(); keep.push(sim); c.reset(0, 0, 0, 20, 3); for (let i = 0; i < 30; i++) sim.step(); let sum = 0, n = 0; for (let i = 0; i < 60; i++) { Object.defineProperty(c, 'driftAngle', { value: deg / 57.3, configurable: true }); const b = r.update(sim, 1 / 60); if (i > 30) { sum += b.low; n++; } } return sum / n; };
  const a = [await at(0), await at(10), await at(25), await at(42)]; for (let i = 1; i < a.length; i++) expect(a[i]).toBeGreaterThan(a[i - 1] + 0.08); expect(a[3]).toBeGreaterThan(0.55);
});
it('R8 a big landing is the hardest thing there is, a small hop is not', async () => {
  // Off a ledge of this height at 90 km/h
  const drop = async (h: number) => (await feel(0, 90, 2.6, () => undefined, 0.8, [], (_x, z) => z < 25 ? h : 0)).top.low;
  const small = await drop(0.4), big = await drop(1.8); expect(big).toBeGreaterThan(1.1); expect(big).toBeGreaterThan(small * 1.6); expect(small).toBeGreaterThan(0.2);
});
