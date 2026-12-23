import { describe, expect, it } from 'vitest';
import { centroid, db, level, render, rms, spectrum, SR } from './analyse.ts';
const steady = (rpm: number, load: number, inside = 0) => { const r = render(1.6, () => ({ rpm, load, throttle: load, turbo: load * 0.9, inside, speed: 0, contact: 0 })); return r.L.subarray(SR * 0.4 | 0); };
describe('sound goals (PLAN.md S1-S5)', () => {
  it('S1 firing frequency follows engine speed', () => { for (const rpm of [2000, 3500, 5000, 6500]) { const x = steady(rpm, 0.9), f = rpm / 30, at = level(x, f, 0.002); expect(at).toBeGreaterThan(level(x, f * 1.04, 0.002) * 8); expect(at).toBeGreaterThan(level(x, f * 0.96, 0.002) * 8); } });
  it('S2 boxer rumble: strong half orders', () => { for (const rpm of [2000, 3000, 4000]) { const x = steady(rpm, 0.7), o = rpm / 60, fire = db(level(x, 2 * o)), half = db(level(x, 0.5 * o) + level(x, o) + level(x, 1.5 * o)); expect(half - fire).toBeGreaterThan(-14); expect(half - fire).toBeLessThan(6); } });
  it('S3 load changes the tone', () => { for (const rpm of [3000, 5000]) expect(centroid(spectrum(steady(rpm, 1)))).toBeGreaterThan(centroid(spectrum(steady(rpm, 0.05))) * 1.25); });
  it('S3b load and revs are louder', () => { expect(rms(steady(4500, 1))).toBeGreaterThan(rms(steady(4500, 0.05)) * 2); });
  it('S4 no clipping and no clicks through a hard drive', () => { const r = render(6, t => ({ rpm: 2500 + 4600 * ((t * 0.7) % 1), load: t % 2 < 1.5 ? 1 : 0, throttle: 1, turbo: 0.95, shaft: 90, torque: 1, speed: 30, slipL: 8, slipR: 6, loose: 1, inside: t > 3 ? 1 : 0, volume: 1 }), [{ t: 1, e: { type: 'pop', amount: 1 } }, { t: 1.5, e: { type: 'blowoff', amount: 1 } }, { t: 2, e: { type: 'thump', amount: 1.5 } }, { t: 4, e: { type: 'pop', amount: 1 } }]); let pk = 0; for (const c of [r.L, r.R]) for (const v of c) { if (!Number.isFinite(v)) throw new Error('not finite'); pk = Math.max(pk, Math.abs(v)); } expect(db(pk * pk)).toBeLessThan(-0.5); });
  it('S5 cost', () => { const r = render(4, () => ({ rpm: 6000, load: 1, speed: 35, slipL: 6, slipR: 6, loose: 1, shaft: 100, torque: 1, turbo: 1 })); expect(r.ms / 4000).toBeLessThan(0.25); });
});
