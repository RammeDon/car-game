import { expect, it } from 'vitest';
import { ResolutionScaler } from '../../src/render/scaler.ts';
/** A display that shows whole refreshes and a card whose time grows with the pixel count. */
function run(sec: number, full: (t: number) => number, max = 0.77, hz = 60) {
  const s = new ResolutionScaler(max), log: { t: number; dt: number; scale: number }[] = []; let t = 0;
  while (t < sec) { const gpu = (3 + (full(t) - 3) * (s.scale / max) ** 2) / 1000, dt = Math.max(1, Math.ceil(gpu * hz - 1e-6)) / hz; t += dt; s.update(dt); log.push({ t, dt, scale: s.scale }); } return { s, log };
}
const fps = (l: { dt: number }[]) => l.length / l.reduce((a, x) => a + x.dt, 0);
it('stays at full scale on a fast card', () => { const { s } = run(60, () => 12); expect(s.scale).toBe(0.77); expect(s.changes).toBe(0); });
it('finds a scale that holds 60 fps on a slower card', () => { const { log, s } = run(90, () => 24); expect(fps(log.filter(x => x.t > 15))).toBeGreaterThan(57); expect(s.scale).toBeLessThan(0.70); });
it('does not swing back and forth at the limit', () => { const { s, log } = run(180, () => 18.5); expect(s.changes).toBeLessThan(16); expect(fps(log.filter(x => x.t > 20))).toBeGreaterThan(57); });
it('recovers after a heavy section', () => { const { s, log } = run(80, t => t > 10 && t < 20 ? 27 : 13); expect(Math.min(...log.map(x => x.scale))).toBeLessThan(0.66); expect(s.scale).toBeCloseTo(0.77, 2); });
it('works on a 144 Hz display', () => { const { s } = run(60, () => 13, 0.77, 144); expect(s.scale).toBe(0.77); });
it('gives up at the lowest scale instead of crashing', () => { const { s } = run(60, () => 90); expect(s.scale).toBe(0.5); });
