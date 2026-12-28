import { describe, expect, it } from 'vitest';
import { Governor, type Limits } from '../../src/render/governor.ts';

/** G: a made-up PC. `card` and `processor` in ms at full resolution; a quarter of the card's work does not depend on the pixels. */
function drive(hz: number, card: number | ((t: number) => number), processor: number, limits: Partial<Limits> = {}, secs = 60, clock = true, menu: (t: number) => [calm: boolean, still: boolean] = () => [false, false], /** What the simplest picture leaves of the card's and the processor's work. */ least: [number, number] = [0.65, 0.75]): { ease: number; eases: number[]; g: Governor; fps: number; busy: number; uneven: number; scale: number; changes: number } {
  const g = new Governor({ most: 1, least: 0.5, card: 0.7, beat: 1, ...limits }), R = 1 / hz; let t = 0, last = 0, n = 0, over = 0, sum = 0, uneven = 0, from = 0, prev = 0, tail = 0; let shown = 0; const eases: number[] = [], now = (t: number) => (typeof card === 'number' ? card : card(t)) / 1000;
  while (t < secs) { t += R; g.tick(R); if (over > t || !g.due(t - last, ...menu(t))) continue; shown += Math.sign(g.ease - shown) * Math.min(Math.abs(g.ease - shown), 0.12 * (t - last)); if (eases[eases.length - 1] !== g.ease) eases.push(g.ease); const c = now(t) * (0.25 + 0.75 * g.scale ** 2) * (1 - (1 - least[0]) * shown), p = processor / 1000 * (1 - (1 - least[1]) * shown), work = Math.max(c, p); over = t + work - R * 0.05; /* busy until then: refreshes in between are missed */ const gap = t - last; last = t; g.picture(gap, clock ? c : 0, p); if (t > secs - 15) { if (!from) from = t; else { n++; tail += gap; sum += c; if (Math.abs(gap - prev) > R * 0.5) uneven++; } prev = gap; } }
  return { g, ease: g.ease, eases, fps: n / tail, busy: sum / tail, uneven: uneven / n, scale: g.scale, changes: g.changes };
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
  const E = { ease: true, least: 0.5 };
  it('G11 detail far away is given up only after resolution and pace, one step at a time, and no more of it than needed', () => {
    const r = drive(60, 20, 6, E); expect(r.fps).toBeGreaterThan(59); expect(r.ease).toBeGreaterThan(0); expect(r.busy).toBeLessThan(0.74); expect(r.scale).toBeGreaterThanOrEqual(0.71); const alone = drive(60, 20, 6); expect(r.scale).toBeGreaterThan(alone.scale); expect(Math.max(...r.eases.map((e, i) => e - (r.eases[i - 1] ?? 0)))).toBeLessThanOrEqual(0.5);
    expect(drive(60, 14, 6, E).ease).toBe(0); expect(drive(144, 9, 5, E).ease).toBe(0); // a little resolution, or an even slower pace, is enough
  });
  it('G12 it all comes back when the road gets easier, detail first, then resolution, and it does not swing', () => {
    const r = drive(60, t => t < 40 ? 26 : 9, 5, E, 140); expect(r.ease).toBe(0); expect(r.scale).toBe(1); expect(r.g.full).toBe(true); const s = drive(60, t => 17.5 + 1.5 * Math.sin(t * 0.5), 5, E, 180); expect(s.eases.length).toBeLessThan(16); expect(s.changes).toBeLessThan(45);
  });
  it('G13 a processor that cannot hold the wanted rate gets fewer things to think about', () => { const r = drive(60, 4, 19, E, 90, true, undefined, [0.65, 0.7]); expect(r.ease).toBeGreaterThanOrEqual(0.5); expect(r.fps).toBeGreaterThan(58); expect(r.scale).toBe(1); });
  it('G14 switched off, nothing but the resolution moves, and with that off as well nothing at all', () => { const r = drive(60, 30, 6, { ease: false }); expect(r.ease).toBe(0); expect(r.scale).toBe(0.5); const f = drive(60, 30, 6, { most: 1, least: 1, ease: false }); expect(f.ease).toBe(0); expect(f.scale).toBe(1); expect(f.changes).toBe(0); });
  it('G15 the rate the player wants held decides how far the pace may fall', () => { const at = (floor: number): number => Math.round(drive(144, 9, 4, { ...E, floor }).fps); expect(at(1 / 48)).toBe(72); expect(at(1 / 140)).toBeGreaterThan(130); expect(Math.round(drive(144, 26, 4, { ...E, floor: 1 / 30 }).fps)).toBeLessThan(50); expect(Math.round(drive(144, 26, 4, { ...E, floor: 1 / 60 }).fps)).toBe(72); });
  it('G16 what was found out on the road is still known after a look into the garage', () => { const g = new Governor({ most: 1, least: 0.5, card: 0.7, beat: 1, ease: true }); g.rest('stage'); g.scale = 0.76; g.ease = 0.5; g.rest('garage'); expect([g.scale, g.ease]).toEqual([1, 0]); g.rest('stage'); expect([g.scale, g.ease]).toEqual([0.76, 0.5]); g.fresh(); expect(g.full).toBe(true); });
  it('G17 without a clock on the card it still gives way, and finds its way back', () => { const r = drive(60, 24, 6, E, 90, false); expect(r.fps).toBeGreaterThan(55); const s = drive(60, t => t < 40 ? 28 : 6, 5, E, 160, false); expect(s.scale).toBe(1); expect(s.ease).toBe(0); });
});

it('ignores a brief GPU spike at the sampling boundary but responds to sustained work', () => {
  const g = new Governor({ most: 1, least: .5, card: .7, beat: 1 });
  g.refresh = 1 / 144;
  const frame = (ms: number) => {
    g.due(g.refresh, false);
    g.picture(g.refresh, ms / 1000, .002);
  };
  // First decision is after 1.5 s of warm-up and a 0.7 s observation.
  for (let i = 0; i < 310; i++) frame(3);
  for (let i = 0; i < 10; i++) frame(8);
  expect(g.changes).toBe(0);
  for (let i = 0; i < 120; i++) frame(9);
  expect(g.beat).toBe(2);
});
