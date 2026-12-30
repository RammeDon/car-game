/** Glowing metal: the tailpipe must take a long time flat out, or it is lit all the time and says nothing. */
import { expect, it } from 'vitest';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { Heat, pipeShine, shine } from '../../src/physics/heat.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
import { loadStage } from './stagedrive.ts';

/** Seconds of a drive during which the pipe can be seen to glow, and its brightest moment. */
async function lap(stage: 'stage' | 'fast' | 'givre', car: string, pace: number): Promise<{ lit: number; top: number }> {
  const st = loadStage(stage), sim = await Sim.create(st, { car: CAR_PHYSICS[car] }), c = sim.car, p = st.place(st.data.startS, 0), bot = new AutoDriver(st, c, pace), H = new Heat(); c.reset(p.x, p.z, p.yaw, 0, 1); let lit = 0, top = 0;
  for (let t = 0; t < 300 && bot.s < st.data.finishS; t += DT) { bot.update(DT); sim.step(); H.step(c, DT); const g = pipeShine(H.pipe); if (g > 0.02) lit += DT; top = Math.max(top, g); } sim.world.free(); return { lit, top };
}
it.each([['stage', 'car17'], ['fast', 'car8'], ['givre', 'car52']] as const)('H1 an ordinary drive does not make the exhaust glow: %s with %s', async (stage, car) => { const r = await lap(stage, car, 0.78); expect(r.lit).toBe(0); }, 60_000);
it('H2 only the hardest drive up a mountain shows a dull red, and not for long', async () => { const r = await lap('givre', 'car6', 0.93); expect(r.top).toBeGreaterThan(0.02); expect(r.top).toBeLessThan(0.30); expect(r.lit).toBeLessThan(45); }, 60_000);
it('H3 flat out without a break: nothing for the first eight seconds, a clear glow after half a minute, dark again soon after lifting', async () => {
  for (const id of ['car17', 'car30', 'car8', 'car52', 'car2']) {
    const sim = await Sim.create(new TestGround(6, 0), { car: CAR_PHYSICS[id] }), c = sim.car, H = new Heat(); c.reset(0, 0, 0, 25, 2); H.pipe = 260; let first = 0; const go = (secs: number, gas: number) => { for (let i = 0; i < secs / DT; i++) { c.input.throttle = gas; c.input.steer = Math.max(-1, Math.min(1, (c.driftAngle * 1.4 - c.yawRate * 0.15 - c.yaw * 0.5) / c.p.maxSteer)); sim.step(); H.step(c, DT); if (!first && pipeShine(H.pipe) > 0.02) first = i * DT; } };
    go(30, 1); expect(first, id).toBeGreaterThan(8); expect(pipeShine(H.pipe), id).toBeGreaterThan(0.35); go(9, 0); expect(pipeShine(H.pipe), id).toBeLessThan(0.05); sim.world.free();
  }
}, 60_000);
it('H4 brake discs glow as before', () => { expect(shine(380)).toBe(0); expect(shine(820)).toBe(1); expect(shine(600)).toBeCloseTo(0.218, 2); });
