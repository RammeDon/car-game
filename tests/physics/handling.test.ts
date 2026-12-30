import { describe, expect, it } from 'vitest';
import * as d from './drives.ts';

describe('handling goals (PLAN.md H1-H12)', () => {
  it('H1 0-100 km/h on gravel', async () => { const r = await d.accel(); expect(r.t100).toBeGreaterThan(3.2); expect(r.t100).toBeLessThan(4.4); });
  it('H2 100-0 km/h on gravel, stable', async () => { const r = await d.brake(); expect(r.dist).toBeGreaterThan(34); expect(r.dist).toBeLessThan(39); expect(r.yaw).toBeLessThan(8); });
  it('H2b brakes keep most of their force while steering', async () => { for (const surf of [0, 1]) { const a = await d.brakeTurn(0, surf), b = await d.brakeTurn(1, surf); expect(b.g / a.g).toBeGreaterThan(0.6); expect(b.g).toBeGreaterThan(0.64); expect(b.turned).toBeGreaterThan(12); /* the rest of the grip turns the car */ expect(b.slide).toBeLessThan(25); } });
  it('H3 catches a 30 degree slide at 80 km/h', async () => { const r = await d.slideRecovery(); expect(r.spun).toBe(false); expect(r.time).toBeLessThan(2.5); });
  it('H3b also on loose gravel and from 45 degrees', async () => { for (const [a, s] of [[30, 1], [45, 0]]) { const r = await d.slideRecovery(a, 80, s); expect(r.spun).toBe(false); } });
  it('H4 lateral grip', async () => { const r = await d.skidpad(); expect(r.g).toBeGreaterThan(0.85); expect(r.g).toBeLessThan(1.1); });
  it('H5 weight transfer matches the hand calculation', async () => { const r = await d.weightTransfer(); expect(r.longErr).toBeLessThan(0.05); expect(r.latErr).toBeLessThan(0.05); });
  it('H6 tyre curve', () => { const r = d.tyreCurve(0); expect(r.peakDeg).toBeGreaterThan(12); expect(r.peakDeg).toBeLessThan(25); expect(r.at40).toBeGreaterThan(0.85); });
  it('H7 turbo lag, shorter with anti-lag', async () => { const a = await d.turboLag(false), b = await d.turboLag(true); expect(a.t90).toBeGreaterThan(0.5); expect(a.t90).toBeLessThan(1.6); expect(b.t90).toBeLessThan(a.t90); });
  it('H8 handbrake turn', async () => { const r = await d.handbrakeTurn(); expect(r.yaw3s).toBeGreaterThan(90); });
  it('H9 lift-off rotates the car', async () => { const r = await d.liftOff(); expect(r.gain).toBeGreaterThan(0.15); });
  it('H10 jump lands and settles', async () => { const r = await d.jump(); expect(r.air).toBeGreaterThan(0.5); expect(r.settle).toBeLessThan(1.5); expect(r.roll).toBeLessThan(15); });
  it('H12 cost per 60 Hz frame', async () => { const r = await d.cost(); expect(r.msPerFrame).toBeLessThan(2); });
});
