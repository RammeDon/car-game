/** The feedback that started it: "like driving on ice". Controller, every aid off, the way the player drives. */
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/game/aids.ts';
import { Control, type RawInput } from '../../src/game/control.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { SURFACES, TestGround } from '../../src/physics/surface.ts';
import { drive } from './stagedrive.ts';
const keep: Sim[] = [], raw = (o: Partial<RawInput>): RawInput => ({ left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: true, steer: 0, throttle: 0, brake: 0, ...o });
async function run(kmh: number, surface: number, secs: number, plan: (t: number) => Partial<RawInput>) {
  const sim = await Sim.create(new TestGround(surface, 1)); keep.push(sim); const c = sim.car, k = new Control(); k.aids = { ...PRESETS.off }; c.reset(0, 0, 0, kmh / 3.6, kmh > 95 ? 4 : kmh > 50 ? 3 : 2); for (let i = 0; i < 40; i++) { k.update(c, raw({ throttle: 0.2 }), DT); sim.step(); }
  const v0 = c.speed, y0 = Math.atan2(c.vx, c.vz); let bite = 9, slide = 0, g = 0, n = 0, locked = 0; for (let i = 0; i < secs / DT; i++) { const t = i * DT; k.update(c, raw(plan(t)), DT); sim.step(); if (bite === 9 && c.accelLat / 9.81 > 0.6) bite = t; slide = Math.max(slide, Math.abs(c.driftAngle) * 57.3); if (t > 0.5) { g += c.accelLat / 9.81; n++; } if (Math.max(c.drive.w[0], c.drive.w[1]) * c.tyre.radius < c.speed * 0.3) locked += DT; }
  return { turned: (Math.atan2(c.vx, c.vz) - y0) * 57.3, slow: (v0 - c.speed) / 9.81 / secs, bite, slide, g: g / n, locked };
}
describe('gravel that bites', () => {
  it('B1 the car corners within a fifth of a second, close to 1 g', async () => { const p = await run(80, 0, 1.2, () => ({ steer: 1, throttle: 0.25 })), l = await run(80, 1, 1.2, () => ({ steer: 1, throttle: 0.25 })); expect(p.bite).toBeLessThan(0.18); expect(l.bite).toBeLessThan(0.2); expect(p.g).toBeGreaterThan(0.95); expect(p.g).toBeLessThan(1.12); expect(l.g).toBeGreaterThan(0.85); });
  it('B2 the whole stick is of use', async () => { for (const v of [50, 80, 120]) { const a = await run(v, 0, 1, () => ({ steer: 0.35, throttle: 0.25 })), b = await run(v, 0, 1, () => ({ steer: 0.7, throttle: 0.25 })), c = await run(v, 0, 1, () => ({ steer: 1, throttle: 0.25 })); expect(b.turned / a.turned, `${v}`).toBeGreaterThan(1.12); expect(c.turned).toBeGreaterThanOrEqual(b.turned - 0.2); if (v < 100) expect(c.turned / a.turned).toBeGreaterThan(1.3); } });
  it('B3 braking and turning at the same time works, the front wheels keep rolling', async () => { for (const [s, turn] of [[0, 8], [1, 6]] as const) { const r = await run(90, s, 1, () => ({ steer: 0.5, brake: 1 })); expect(r.turned, SURFACES[s].name).toBeGreaterThan(turn); expect(r.slow).toBeGreaterThan(0.85); expect(r.locked).toBeLessThan(0.2); } });
  it('B4 the car stays calm by itself: full stick, lifting off or braking in a corner is no spin', async () => { for (const s of [0, 1]) for (const v of [60, 80, 110]) for (const [n, p] of [['half gas', () => ({ steer: 1, throttle: 0.5 })], ['lift', (t: number) => ({ steer: 0.8, throttle: t < 1 ? 0.6 : 0 })], ['brake', (t: number) => ({ steer: 0.7, throttle: t < 0.8 ? 0.5 : 0, brake: t > 0.8 ? 0.6 : 0 })]] as const) expect((await run(v, s, 1.8, p)).slide, `${n} ${v} ${SURFACES[s].name}`).toBeLessThan(s ? 30 : 16); }, 30_000);
  it('B5 it is still gravel: handbrake and flick bring the tail round', async () => { expect((await run(65, 0, 1.4, t => ({ steer: 0.9, handbrake: t > 0.2 && t < 0.8 ? 1 : 0 }))).slide).toBeGreaterThan(40); expect((await run(85, 1, 2, t => t < 0.4 ? { steer: -1 } : { steer: 1, brake: t < 0.65 ? 0.5 : 0, throttle: t > 0.65 ? 1 : 0 })).slide).toBeGreaterThan(35); });
  it('B6 a driver with human reactions gets round the stage without any aid', async () => { const r = await drive('skilled', 0.85, 420, false, {}, undefined, PRESETS.off); expect(r.finished).toBe(true); expect(r.resets).toBe(0); expect(r.sent).toBe(0); expect(r.maxDrift).toBeLessThan(60); }, 60_000);
});
