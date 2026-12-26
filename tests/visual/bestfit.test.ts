import { describe, expect, it } from 'vitest';
import { bestLevel, fit, Knowledge, type Wish } from '../../src/game/bestfit.ts';
import { aimFor, canEase, canvasOf, cost, eased, expect as foresee, floorFor, GIVEN, HIGH, LEVELS, lookKeys, pictureOf, PRESETS, thought } from '../../src/game/graphics.ts';
import { powerOf, tidy } from '../../src/render/hardware.ts';
import { Trial } from '../../src/game/trial.ts';
import { Settings } from '../../src/game/ui/settings.ts';

const FHD = { w: 1920, h: 1080 }, wish = (o: Partial<Wish> = {}): Wish => ({ screen: FHD, refresh: 1 / 60, rate: 'auto', beat: 1, card: 0.7, own: {}, ...o }), all = { ...new Settings(null, () => undefined).v };
describe('prices', () => {
  it('B1 every level costs more than the one before, for the card, and no less for the processor', () => { for (const screen of [FHD, { w: 1366, h: 768 }, { w: 2560, h: 1440 }, { w: 3840, h: 2160 }]) for (let i = 1; i < LEVELS.length; i++) { expect(cost(LEVELS[i].set, screen), `${LEVELS[i].name} ${screen.w}`).toBeGreaterThan(cost(LEVELS[i - 1].set, screen)); expect(thought(LEVELS[i].set)).toBeGreaterThanOrEqual(thought(LEVELS[i - 1].set) - 1e-9); } });
  it('B2 High at 1920 x 1080 is 100 points, and the lowest level is several times lighter', () => { expect(cost(PRESETS.high, FHD)).toBeCloseTo(100, 5); expect(thought(PRESETS.high)).toBe(1); expect(cost(LEVELS[0].set, FHD)).toBeLessThan(33); });
  it('B3 every rate is held in step with the screen', () => { const hz = (r: number, wish: string, beat = 1): number => Math.round(1 / aimFor(1 / r, wish, beat)); expect([hz(60, 'auto'), hz(144, 'auto'), hz(120, 'auto'), hz(240, 'auto'), hz(75, 'auto'), hz(144, 'limit'), hz(144, '120'), hz(144, '30'), hz(60, '30'), hz(60, '144'), hz(144, 'auto', 3)]).toEqual([60, 72, 60, 60, 75, 144, 144, 36, 30, 60, 48]); expect(floorFor(1 / 60, 'auto')).toBe(1 / 48); expect(floorFor(1 / 144, '60')).toBeCloseTo(1 / 72, 9); });
  it('B4 the finished picture never gets larger than the window', () => { expect(canvasOf('2560', { w: 3840, h: 2160 })).toEqual({ w: 2560, h: 1440 }); expect(canvasOf('full', { w: 3840, h: 2160 }).w).toBe(3840); expect(canvasOf('2560', FHD)).toEqual(FHD); expect(canvasOf('1280', FHD)).toEqual({ w: 1280, h: 720 }); });
});
/** A made-up computer whose real prices are off from the table by up to a fifth, differently for every level. */
const computer = (point: number, processor: number, w: Wish, off: (l: number) => number = () => 1) => { const seen: number[] = []; return { seen, measure: async (l: number) => { seen.push(l); const v = { ...LEVELS[l].set, ...w.own }; return { card: cost(v, w.screen) * point * off(l), processor: processor * thought(v) }; } }; };
describe('finding the best level', () => {
  it('B5 a strong computer gets everything, a weak one little, and nobody more than fits', async () => {
    let last = -1; for (const point of [0.6, 0.3, 0.2, 0.15, 0.11, 0.07, 0.05, 0.02]) { const w = wish(), c = computer(point, 4, w), r = (await fit(HIGH, w, c.measure))!; expect(r.level).toBeGreaterThanOrEqual(last); last = r.level; if (r.level > 0) expect(cost(LEVELS[r.level].set, FHD) * point).toBeLessThanOrEqual(1000 / 60 * 0.7 + 1e-9); expect(c.seen.length).toBeLessThanOrEqual(4); } expect(last).toBe(LEVELS.length - 1); expect((await fit(HIGH, wish(), computer(0.6, 4, wish()).measure))!.level).toBe(0);
  });
  it('B6 it finds its way although the prices are wrong for this card, from any start', async () => {
    for (let seed = 0; seed < 12; seed++) for (const point of [0.25, 0.14, 0.09, 0.06]) for (const start of [0, 3, HIGH, 8]) { const w = wish(), off = (l: number): number => 1 + 0.2 * Math.sin(seed * 7.3 + l * 2.1), c = computer(point, 5, w, off), r = (await fit(start, w, c.measure, 5))!, fits = (l: number): boolean => cost(LEVELS[l].set, FHD) * point * off(l) <= 1000 / 60 * 0.7, most = Math.max(0, ...LEVELS.map((_, l) => l).filter(fits)); if (r.level) { expect(fits(r.level), `${seed} ${point} ${start}`).toBe(true); expect(bestLevel(r.speed, w), `next visit, ${seed} ${point} ${start}`).toBe(r.level); } expect(most - r.level, `${seed} ${point} ${start}: ${r.level} of ${most}`).toBeLessThanOrEqual(2); }
  });
  it('B7 what the player has set by hand is part of the sum', () => { const s = { point: 0.13, processor: 5 }, own = { gCrowd: 'off', gShadow: '0', gMost: '0.67', gTouch: '0' }; expect(bestLevel(s, wish({ own }))).toBeGreaterThan(bestLevel(s, wish())); });
  it('B8 a slow processor is not answered with fewer pixels alone, and a wish for 120 costs detail', () => { expect(bestLevel({ point: 0.02, processor: 14.9 }, wish())).toBeLessThan(HIGH); expect(bestLevel({ point: 0.055, processor: 4 }, wish({ refresh: 1 / 120, rate: '120' }))).toBeLessThan(bestLevel({ point: 0.055, processor: 4 }, wish({ refresh: 1 / 120 }))); });
  it('B9 when time runs out before anything was measured there is no answer, afterwards the best one seen', async () => { expect(await fit(5, wish(), async () => null)).toBe(null); let n = 0; const w = wish(), c = computer(0.02, 4, w), r = await fit(3, w, async l => n++ ? null : c.measure(l)); expect(r!.level).toBe(3); });
  it('B10 the picture gets better again when the card has more room: 4K costs detail, a window brings it back', () => { const s = { point: 0.05, processor: 5 }; expect(bestLevel(s, wish({ screen: { w: 3840, h: 2160 } }))).toBeLessThan(bestLevel(s, wish())); });
});
describe('what is known', () => {
  const box = () => { const m: Record<string, string> = {}; return { m, getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; } }; };
  it('B11 a guess is replaced by the car park, that by the road, and all of it is kept until there is another card', () => { const b = box(), k = new Knowledge(b); k.guess('A', 1, 16); expect(k.knows('A')).toBe(false); k.hall(4, 2, 100, true); expect(k.knows('A')).toBe(true); expect(k.measured('forest')).toBe(false); k.road('forest', { point: 0.05, processor: 5 }); expect(k.speed('forest')).toEqual({ point: 0.05, processor: 5 }); expect(k.speed('midvinter').point).toBeLessThan(0.05); const n = new Knowledge(b); expect(n.knows('A')).toBe(true); expect(n.knows('B')).toBe(false); expect(n.speed('forest').point).toBe(0.05); n.guess('B', 0.1, 4); expect(n.measured('forest')).toBe(false); });
  it('B12 a drive corrects what was measured, but not wildly', () => { const k = new Knowledge(box()); k.guess('A', 1, 8); k.learn('forest', { point: 9, processor: 9 }); expect(k.measured('forest')).toBe(false); k.road('forest', { point: 0.05, processor: 5 }); k.learn('forest', { point: 5, processor: 5 }); expect(k.speed('forest').point).toBeLessThan(0.075); k.learn('forest', { point: 0.05, processor: 5 }); expect(k.speed('forest').point).toBeGreaterThan(0.05); });
  it('B19 a road by night is measured for itself', () => { const k = new Knowledge(box()); k.guess('A', 1, 8); k.road('forest night', { point: 0.06, processor: 5 }); expect(k.measured('forest night')).toBe(true); expect(k.measured('forest')).toBe(false); expect(k.speed('forest').point).toBeLessThan(0.06); });
  it('B20 a strong card that had little to do looks slow, and is not talked down for it', () => { const k = new Knowledge(box()); k.guess('A', 1, 8); k.road('forest', { point: 0.03, processor: 5 }); for (let i = 0; i < 9; i++) k.learn('forest', { point: 0.08, processor: 9 }, { card: false, processor: false }); expect(k.speed('forest')).toEqual({ point: 0.03, processor: 5 }); k.learn('forest', { point: 0.02, processor: 5 }, { card: false, processor: false }); expect(k.speed('forest').point).toBeLessThan(0.03); });
  it('B13 damaged storage is no reason to stop', () => { const b = box(); b.m['gravel-graphics'] = '{"version":1,"speed":{}}'; expect(new Knowledge(b).from).toBe(null); b.m['gravel-graphics'] = 'nonsense'; expect(new Knowledge(b).speed().point).toBeGreaterThan(0); expect(new Knowledge(null).from).toBe(null); });
  it('B14 cards by the names browsers give them', () => {
    const of = (raw: string, family = '') => { const n = tidy(raw); return [n, powerOf(n, family)] as const; };
    for (const [raw, name, low, high] of [['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Ti (0x00002489) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'GeForce RTX 3060 Ti', 0.99, 1.01], ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Laptop GPU (0x00002820) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'GeForce RTX 4070 Laptop GPU', 0.9, 1.1], ['ANGLE (AMD, AMD Radeon RX 7900 XTX (0x0000744C) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon RX 7900 XTX', 1.8, 2.2], ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel UHD Graphics 620', 0.03, 0.06], ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Iris Xe Graphics', 0.08, 0.15], ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)', 'Apple M1 Pro', 0.4, 0.6], ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon Graphics', 0.05, 0.12], ['NVIDIA GeForce GTX 980, or similar', 'GeForce GTX 980', 0.3, 0.45], ['ANGLE (AMD, AMD Radeon 780M Graphics (radeonsi, phoenix, LLVM 17), OpenGL 4.6)', 'AMD Radeon 780M Graphics', 0.18, 0.26]] as const) { const [n, p] = of(raw); expect(n).toContain(name); expect(p.power, name).toBeGreaterThan(low); expect(p.power, name).toBeLessThan(high); }
    expect(powerOf('Google SwiftShader').kind).toBe('software'); expect(powerOf('', 'nvidia ampere').power).toBeGreaterThan(0.5); expect(powerOf('', 'intel gen-12lp').kind).toBe('integrated'); expect(powerOf('Something new').kind).toBe('unknown'); expect(powerOf('GeForce RTX 3060').power).toBeLessThan(powerOf('GeForce RTX 3060 Ti').power); expect(powerOf('GeForce GTX 1050 Ti').power).toBeLessThan(powerOf('GeForce GTX 1080 Ti').power);
  });
});
describe('adaptive graphics', () => {
  it('B15 never better than chosen, always between all and its share, and at 0 the very same', () => { for (const l of LEVELS) { const p = pictureOf({ ...all, ...l.set }); expect(eased(p, 0, new Set())).toBe(p); let was = p; for (const e of [0.1, 0.4, 0.7, 1]) { const q = eased(p, e, new Set()); for (const k of ['forest', 'trees', 'plants', 'meadow', 'relief', 'stones', 'things', 'people', 'beams', 'dust', 'bits'] as const) { expect(q[k], k).toBeLessThanOrEqual(was[k]); expect(q[k], k).toBeGreaterThanOrEqual(p[k] * 0.34); } expect(q.mirrorEvery).toBeGreaterThanOrEqual(p.mirrorEvery); was = q; } } });
  it('B16 what was set by hand stays, and nothing that needs new drawing programs is ever touched', () => { const p = pictureOf(all), q = eased(p, 1, new Set(['gForest', 'gDust', 'gBeams'])); expect([q.forest, q.dust, q.beams]).toEqual([p.forest, p.dust, p.beams]); expect(q.plants).toBeLessThan(p.plants); for (const k of ['smooth', 'samples', 'touch', 'glow', 'shadow', 'reach', 'texture', 'aniso', 'crowd', 'pixels', 'smear', 'wet', 'cabin', 'fineGround'] as const) expect(q[k]).toBe(p[k]); expect(eased(p, 1, new Set(lookKeys))).toEqual(p); expect(canEase(new Set(lookKeys))).toBe(false); expect(canEase(new Set())).toBe(true); for (const k of GIVEN) expect(lookKeys).toContain(k); });
  it('B17 what to expect is held in step with the screen', () => { const e = foresee({ point: 0.1, processor: 5 }, PRESETS.high, FHD, 1 / 60); expect(e.fps).toBeCloseTo(60, 5); expect(e.busy).toBeCloseTo(0.6, 2); expect(foresee({ point: 0.2, processor: 5 }, PRESETS.high, FHD, 1 / 60).fps).toBeCloseTo(30, 5); expect(foresee({ point: 0.05, processor: 9 }, PRESETS.high, FHD, 1 / 144).fps).toBeCloseTo(72, 5); });
  it('B18 the benchmark drives every stretch once, leaves the first moments out, and sums up', () => { const at: number[] = [], t = new Trial([10, 20, 30], s => at.push(s), () => undefined, 2); let n = 0; while (!t.frame(n % 100 === 50 ? 1 / 20 : 1 / 60, 8, 4) && n < 2000) n++; expect(at).toEqual([10, 20, 30]); const r = t.result(); expect(r.fps).toBeGreaterThan(55); expect(r.low).toBeLessThan(27); expect([r.card, r.processor]).toEqual([8, 4]); });
});

it('finishes every benchmark leg even below one frame per second', () => {
  const legs: number[] = [];
  const trial = new Trial([10, 20, 30], s => legs.push(s), () => {});
  let done = false;
  for (let i = 0; i < 30 && !done; i++) done = trial.frame(2, 1500, 100);
  expect(done).toBe(true);
  expect(legs).toEqual([10, 20, 30]);
  expect(trial.result().fps).toBe(0.5);
});

it('ignores a damaged landscape measurement and accepts the next one', () => {
  const speed = { point: 1, processor: 3 };
  const k = new Knowledge({ getItem: () => JSON.stringify({ version: 1, speed, lands: { forest: { point: 'bad' } } }), setItem() {} });
  expect(k.measured('forest')).toBe(false);
  k.road('forest', speed);
  expect(k.speed('forest')).toEqual(speed);
});
