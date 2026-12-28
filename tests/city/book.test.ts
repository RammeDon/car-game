/** What hangs on the map of the city: ten events and ten cameras, drawn by lot, and what is kept of them. */
import { expect, it } from 'vitest';
import { Book, courseOf, DENS, hang } from '../../src/city/book.ts';
import { Ledger, MEETS, passed, starsFor, TRAPS } from '../../src/city/events.ts';
import { weave } from '../../src/city/net.ts';
import { stageOf } from '../../src/game/stages.ts';

const net = weave(), shelf = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
let dice = 0; const luck = () => (dice = (dice * 16807 + 12345) % 2147483647) / 2147483647;

it('E1 every draw gives ten events with all four kinds on roads apart from each other, and the same numbers give the same ten', () => {
  const seen = new Set<string>(); for (const seed of [7, 4242, 991827]) {
    const { meets, traps } = hang(net, seed, seed + 1); expect(meets).toHaveLength(MEETS); expect(traps).toHaveLength(TRAPS); expect(new Set(meets.map(m => m.kind)).size).toBe(4); seen.add(meets.map(m => m.kind + m.seed).join());
    for (const m of meets) {
      const r = net.roads[m.road]; expect(r.up).toBe(false); expect(m.s).toBeGreaterThanOrEqual(0); expect(m.s).toBeLessThanOrEqual(r.len); expect(m.kind === 'checkpoint' ? m.venue === 'street' : true).toBe(true); expect(m.kind === 'race' || m.kind === 'drift' ? m.venue !== 'rally' : true).toBe(true);
      if (m.venue === 'street') { const c = courseOf(net, m); expect(Math.abs(c.finish - c.start - m.metres!)).toBeLessThan(2); expect(Math.hypot(c.middle(c.start, 0).x - m.x, c.middle(c.start, 0).z - m.z)).toBeLessThan(260); } else expect(stageOf(m.stage!).id).toBe(m.stage);
      for (const q of meets) if (q !== m) expect(Math.hypot(q.x - m.x, q.z - m.z)).toBeGreaterThan(60); for (const d of DENS) expect(Math.hypot(d.x - m.x, d.z - m.z)).toBeGreaterThan(25);
    }
    for (const t of traps) { expect(t.limit[0]).toBeLessThan(t.limit[1]); expect(t.limit[1]).toBeLessThan(t.limit[2]); expect(t.limit[2]).toBeLessThan(240); }
  } expect(seen.size).toBe(3); const a = hang(net, 7, 8), b = hang(net, 7, 8); expect(JSON.stringify(a)).toBe(JSON.stringify(b));
});
it('E2 ten won events bring ten new ones, and not one sooner; a lost or repeated one counts for nothing', () => {
  const s = shelf(), L = new Ledger(s, luck), first = L.now.seed; for (let i = 0; i < 9; i++) { expect(L.event(i, false, 90)).toBe(false); expect(L.event(i, true, 80)).toBe(false); expect(L.event(i, true, 85)).toBe(false); expect(L.now.best[i]).toBe(80); }
  expect(L.now.seed).toBe(first); expect(L.now.wins).toBe(9); expect(new Ledger(s, luck).now.won.filter(Boolean)).toHaveLength(9); expect(L.event(9, true, 5000, false)).toBe(true); expect(L.now.seed).not.toBe(first); expect(L.now.set).toBe(2); expect(L.now.won.some(Boolean)).toBe(false); expect(L.now.best.every(b => b === null)).toBe(true);
});
it('E3 cameras give one, two or three stars, only ever more, and all thirty bring ten new cameras but leave the events alone', () => {
  const L = new Ledger(shelf(), luck), seed = L.now.seed, was = L.now.trapSeed, t = { limit: [100, 125, 150] } as Parameters<typeof starsFor>[0]; expect([99, 100, 124.9, 125, 149, 150, 260].map(v => starsFor(t, v))).toEqual([0, 1, 1, 2, 2, 3, 3]);
  expect(L.flash(0, 2, 130)).toEqual({ up: true, all: false }); expect(L.flash(0, 1, 110)).toEqual({ up: false, all: false }); expect(L.now.stars[0]).toBe(2); expect(L.now.fast[0]).toBe(130); for (let i = 0; i < 9; i++) expect(L.flash(i, 3, 160).all).toBe(false); expect(L.now.trapSeed).toBe(was); expect(L.flash(9, 3, 160)).toEqual({ up: true, all: true }); expect(L.now.trapSeed).not.toBe(was); expect(L.now.trapSet).toBe(2); expect(L.now.stars.every(q => q === 0)).toBe(true); expect(L.now.seed).toBe(seed); expect(L.now.total).toBe(30);
});
it('E4 a camera sees a car that crosses its line on its own road, either way, once', () => {
  const t = hang(net, 7, 8).traps[0], half = net.roads[t.road].half, at = (along: number, side = 0) => [t.x + Math.sin(t.yaw) * along + Math.cos(t.yaw) * side, t.y + 0.4, t.z + Math.cos(t.yaw) * along - Math.sin(t.yaw) * side]; expect(passed(t, at(-0.2), at(0.2), half)).toBe(true); expect(passed(t, at(0.2), at(-0.2), half)).toBe(true); expect(passed(t, at(0.2), at(0.6), half)).toBe(false); expect(passed(t, at(-0.2, half + 9), at(0.2, half + 9), half)).toBe(false); expect(passed(t, at(-0.2).map((v, i) => i === 1 ? v + 9 : v), at(0.2).map((v, i) => i === 1 ? v + 9 : v), half)).toBe(false);
});
it('E5 a damaged save is put right instead of breaking the city', async () => {
  for (const bad of ['{', 'null', '[]', '{"v":1,"seed":"x","won":5,"stars":[9,-1,"3"],"best":[null,"a"],"den":-4}', '{"v":2}']) { const s = shelf(); s.m.set('grus-city-1', bad); const L = new Ledger(s, luck); expect(L.now.won).toHaveLength(MEETS); expect(L.now.stars).toHaveLength(TRAPS); expect(L.now.stars.every(q => q >= 0 && q <= 3)).toBe(true); expect(Number.isInteger(L.now.seed) && L.now.seed > 0).toBe(true); expect(L.now.den).toBeGreaterThanOrEqual(0); }
});
it('E6 the book waits for a slow draw, asks once for the same, and throws away one that is out of date', async () => {
  let asked = 0; const open: (() => void)[] = [], fake = (seed: number) => ({ meets: [{ id: 0, seed }], traps: [] }) as unknown as ReturnType<typeof hang>, B = new Book(shelf(), seed => { asked++; return new Promise(ok => open.push(() => ok(fake(seed)))); }, luck), a = B.turn(), b = B.turn(); expect(asked).toBe(1); expect(B.ready).toBe(false); for (let i = 0; i < 10; i++) B.ledger.event(i, true, 1); const c = B.turn(); expect(asked).toBe(2); open[0](); open[1](); await Promise.all([a, b, c]); expect(B.ready).toBe(true); expect(B.meets[0].seed).toBe(B.now.seed);
});
