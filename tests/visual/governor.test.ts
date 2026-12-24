import { describe, expect, it } from 'vitest';
import { Governor, type Limits } from '../../src/render/governor.ts';

/** G: a made-up PC. `card` and `processor` in ms at full resolution; a quarter of the card's work does not depend on the pixels. */
function drive(hz: number, card: number | ((t: number) => number), processor: number, limits: Partial<Limits> = {}, secs = 60, clock = true, menu: (t: number) => [calm: boolean, still: boolean] = () => [false, false]): { g: Governor; fps: number; busy: number; uneven: number; scale: number; changes: number } {
  const g = new Governor({ most: 1, least: 0.5, card: 0.7, beat: 1, ...limits }), R = 1 / hz; let t = 0, last = 0, n = 0, over = 0, sum = 0, uneven = 0, from = 0, prev = 0, tail = 0; const now = (t: number) => (typeof card === 'number' ? card : card(t)) / 1000;
  while (t < secs) { t += R; g.tick(R); if (over > t || !g.due(t - last, ...menu(t))) continue; const c = now(t) * (0.25 + 0.75 * g.scale ** 2), work = Math.max(c, processor / 1000); over = t + work - R * 0.05; /* busy until then: refreshes in between are missed */ const gap = t - last; last = t; g.picture(gap, clock ? c : 0, processor / 1000); if (t > secs - 15) { if (!from) from = t; else { n++; tail += gap; sum += c; if (Math.abs(gap - prev) > R * 0.5) uneven++; } prev = gap; } }
  return { g, fps: n / tail, busy: sum / tail, uneven: uneven / n, scale: g.scale, changes: g.changes };
}
describe('governor', () => {
  it('G1 a fast PC gets every refresh in full resolution', () => { const r = drive(144, 4, 4); expect(r.fps).toBeGreaterThan(142); expect(r.scale).toBe(1); expect(r.busy).toBeLessThan(0.7); });
  it('G2 a little too much work costs a little resolution, not the pace', () => { const r = drive(144, 6, 4); expect(r.fps).toBeGreaterThan(142); expect(r.scale).toBeGreaterThan(0.72); expect(r.scale).toBeLessThan(0.95); expect(r.busy).toBeLessThan(0.74); });
  it('G3 far too much work: an even slower pace in full resolution', () => { const r = drive(144, 9, 5); expect(Math.round(r.fps)).toBe(72); expect(r.scale).toBe(1); expect(r.uneven).toBeLessThan(0.02); expect(r.busy).toBeLessThan(0.72); });
  it('G4 a processor that cannot keep up gets a pace it can hold', () => { const r = drive(144, 3, 8.5); expect(Math.round(r.fps)).toBe(72); expect(r.uneven).toBeLessThan(0.02); expect(r.scale).toBe(1); });
  it('G5 on a 60 Hz screen resolution gives way, never the 60', () => { const r = drive(60, 18, 6); expect(r.fps).toBeGreaterThan(59); expect(r.scale).toBeLessThan(0.85); expect(r.scale).toBeGreaterThanOrEqual(0.5); expect(r.busy).toBeLessThan(0.73); });
  it('G6 the limit for the card counts', () => { const a = drive(60, 10, 5, { card: 1 }), b = drive(60, 10, 5, { card: 0.4 }); expect(a.scale).toBe(1); expect(b.scale).toBeLessThan(0.9); expect(b.busy).toBeLessThan(0.43); });
  it('G7 works without a clock on the card', () => { const r = drive(60, 22, 6, {}, 90, false); expect(r.fps).toBeGreaterThan(56); expect(r.scale).toBeLessThan(0.95); });
  it('G8 comes back when the work gets less, and does not swing', () => { const r = drive(144, t => t < 25 ? 9 : 3.5, 4, {}, 80); expect(r.fps).toBeGreaterThan(142); expect(r.scale).toBe(1); const s = drive(144, t => 5.4 + 0.5 * Math.sin(t * 0.7), 4, {}, 120); expect(s.changes).toBeLessThan(30); });
  it('G10 a menu that shows fewer pictures on purpose is no reason for less resolution or a slower stage', () => {
    for (const hz of [60, 75, 120, 144, 240]) for (const clock of [true, false]) for (const still of [true, false]) { const m = drive(hz, 2, 2, {}, 60, clock, () => [true, still]); expect(m.scale, `${hz} ${clock} ${still}`).toBe(1); expect(m.changes).toBe(0); expect(m.fps).toBeGreaterThan(still ? 28 : 59); if (still) expect(m.fps).toBeLessThan(41); const s = drive(hz, 2, 2, {}, 64, clock, t => [t < 30, t < 30 && still]); expect(s.fps).toBeGreaterThan(hz * 0.98); }
    expect(drive(144, 22, 4, {}, 60, true, () => [true, false]).busy).toBeLessThan(0.74); // too much for the card in a menu as well: less resolution
  });
  it('G9 every other refresh, if that is what the player wants; fixed resolution stays fixed', () => { const r = drive(144, 3, 3, { beat: 2 }); expect(Math.round(r.fps)).toBe(72); const f = drive(60, 25, 5, { most: 1, least: 1 }); expect(f.scale).toBe(1); });
});
