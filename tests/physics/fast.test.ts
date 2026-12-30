/** The fast stage: long straights, big jumps that end on the wheels, and today's first stage left exactly as it was. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { PRESETS } from '../../src/game/aids.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { drive, loadStage } from './stagedrive.ts';
beforeAll(() => { process.env.STAGE = 'fast'; }); afterAll(() => { delete process.env.STAGE; });
it('J1 long straights, fast bends, six jumps, about five and a half kilometres', () => {
  const st = loadStage('fast'), D = st.data, run: number[] = []; let a = 0; for (let i = 0; i <= st.n; i++) if (i === st.n || Math.abs(st.kv[i]) > 0.0012) { if (i - a > 250) run.push(i - a); a = i + 1; } run.sort((x, y) => y - x);
  expect(D.length).toBeGreaterThan(5000); expect(D.length).toBeLessThan(6000); expect(run[0]).toBeGreaterThan(600); expect(run.filter(l => l >= 350).length).toBeGreaterThanOrEqual(4); expect(D.notes.filter(n => n.extra === 'big').length).toBe(3); expect(D.notes.filter(n => n.extra === 'jump').length).toBe(3);
  expect(D.notes.filter(n => n.dir && n.grade >= 5).length).toBeGreaterThanOrEqual(8); expect(D.notes.filter(n => n.dir && n.grade <= 4).length).toBeLessThanOrEqual(4); expect(Math.min(...D.width)).toBeGreaterThan(6.6); let steep = 0; for (let i = 5; i < st.n - 5; i++) steep = Math.max(steep, Math.abs(D.y[i + 5] - D.y[i - 5]) / 10); expect(steep).toBeLessThan(0.17);
});
for (const pace of [0.8, 0.95, 1.05]) it(`J2 every jump is flown and ends on the wheels, pace ${pace}`, async () => {
  const st = loadStage('fast'), sim = await Sim.create(st), c = sim.car, p = st.place(45, 0), b = new AutoDriver(st, c, pace); c.reset(p.x, p.z, p.yaw); const far = new Map<number, number>(); let t = 0, air = 0, s0 = 0, tilt = 1, hard = 0, sum = 0, top = 0;
  while (b.s < st.data.finishS && t < 260) { b.update(DT); sim.step(); t += DT; sum += c.speed * DT; top = Math.max(top, c.speed * 3.6); tilt = Math.min(tilt, c.U[1]); hard = Math.max(hard, c.accelVert / 9.81); expect(b.offRoad).toBeLessThan(4); if (c.wheels.every(w => !w.contact)) { if (!air) s0 = b.s; air += DT; } else { const j = air > 0.3 && st.data.notes.find(n => (n.extra === 'big' || n.extra === 'jump') && Math.abs(n.s - s0) < 12); if (j) far.set(j.s, Math.max(far.get(j.s) ?? 0, b.s - s0)); air = 0; } }
  expect(b.s).toBeGreaterThanOrEqual(st.data.finishS); expect(tilt).toBeGreaterThan(0.86); expect(hard).toBeLessThan(12); expect(far.size).toBe(6); for (const n of st.data.notes) if (n.extra === 'big') { expect(far.get(n.s)).toBeGreaterThan(pace < 0.9 ? 33 : 42); expect(far.get(n.s)).toBeLessThan(75); } expect(sum / t * 3.6).toBeGreaterThan(118); expect(top).toBeGreaterThan(pace < 0.9 ? 158 : 175);
}, 40_000);
it('J3 controller and keyboard players get round, with help, in Slides and without any aid', async () => { for (const [k, preset, pace] of [['pad', 'full', 0.85], ['keyboard', 'full', 0.8], ['keyboard', 'slides', 0.8], ['skilled', 'off', 0.9]] as const) { const r = await drive(k, pace, 300, false, {}, undefined, PRESETS[preset]); expect(r.finished, `${k} ${preset}`).toBe(true); expect(r.resets, `${k} ${preset} ${r.log.join(' ')}`).toBe(0); expect(r.sent, `${k} ${preset}`).toBe(0); } }, 110_000);
it('J4 the first stage keeps its road and corners', () => { expect(createHash('sha256').update(readFileSync('public/assets/stage/stage.json')).digest('hex').slice(0, 16)).toBe('6d1ed063aefc3326'); });
