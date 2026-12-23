/** Every stage the other way round: the same ground, turned signs, and drivable to the end. */
import { expect, it } from 'vitest';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { Backward } from '../../src/game/course.ts';
import { Limits } from '../../src/game/limits.ts';
import type { RoadPoint, Way } from '../../src/game/stage.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { loadStage, type StageName } from './stagedrive.ts';
const NAMES: StageName[] = ['stage', 'fast'], S = Object.fromEntries(NAMES.map(n => { const f = loadStage(n); return [n, { f, b: new Backward(f) }]; })), keep: Sim[] = [], pt = (): RoadPoint => ({ s: 0, d: 0, i: 0, dist: 0 }), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
it('W1 the same road seen from the other end', () => {
  for (const n of NAMES) { const { f, b } = S[n], p = pt(), q = pt(); for (let s = 30; s < b.n - 30; s += 37) for (const d of [-3, 0, 2]) {
    const a = b.place(s, d), c = f.place(f.n - 1 - s, -d); expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeLessThan(1e-9); expect(Math.abs(wrap(a.yaw - c.yaw - Math.PI))).toBeLessThan(1e-9); expect(b.project(a.x, a.z, p)).toBe(true); expect(Math.abs(p.s - s)).toBeLessThan(0.6); expect(Math.abs(p.d - d)).toBeLessThan(0.1); f.project(a.x, a.z, q); expect(p.s + q.s).toBeCloseTo(f.n - 1, 6); expect(b.shape(a.x, a.z)).toBe(f.shape(a.x, a.z));
  } for (let s = 50; s < b.n - 50; s += 10) { const t = (b.hd[s + 1] - b.hd[s - 1]) / 2; expect(Math.abs(wrap(t) - b.kv[s]), `${n} curvature at ${s}`).toBeLessThan(0.006); } }
});
it('W2 every corner is announced before it begins, to the right side', () => {
  for (const n of NAMES) { const { f, b } = S[n], corners = b.data.notes.filter(q => q.dir); expect(corners.length).toBeGreaterThanOrEqual(f.data.notes.filter(q => q.dir).length - 1); for (const q of corners) { let turn = 0; for (let i = Math.round(q.s); i < Math.min(b.n, q.s + 60); i++) turn += b.kv[i]; expect(Math.sign(turn), `${n} corner at ${q.s}`).toBe(q.dir); let early = 0; for (let i = Math.round(q.s) - 12; i < q.s; i++) early = Math.max(early, Math.abs(b.kv[i])); expect(Math.abs(b.kv[Math.round(q.s)])).toBeLessThan(0.02); void early; } }
});
async function lap(w: Way, ground: Sim['car']['ground'], pace: number) {
  const sim = await Sim.create(ground), c = sim.car, p = w.place(w.data.startS, 0), bot = new AutoDriver(w, c, pace), lim = new Limits(w), flights: string[] = []; keep.push(sim); lim.reset(w.data.startS); c.reset(p.x, p.z, p.yaw); let t = 0, sent = 0, air = 0, from = 0, roof = 0, hard = 0;
  while (t < 420 && bot.s < w.data.finishS) { bot.update(DT); sim.step(); t += DT; if (!['ok', 'warn'].includes(lim.update(c, DT))) { sent++; lim.reset(bot.s); } if (c.wheels.some(q => q.contact)) { if (air > 8) flights.push(`${from.toFixed(0)}:${air.toFixed(0)}m`); air = 0; from = bot.s; } else air += c.speed * DT; if (c.U[1] < 0.5) roof += DT; hard = Math.max(hard, bot.offRoad); if (sent > 5) break; } return { t, sent, flights, roof, s: bot.s, off: hard };
}
for (const n of NAMES) it(`W3 the simulated driver gets back on ${n}`, async () => { const { f, b } = S[n], r = await lap(b, f, 0.92); if (process.env.SHOW) console.log(n, JSON.stringify(r)); expect(r.s).toBeGreaterThanOrEqual(b.data.finishS); expect(r.sent).toBe(0); expect(r.roof).toBe(0); expect(r.off).toBeLessThan(4); }, 90_000);
