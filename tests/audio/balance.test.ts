/** Balance between the parts, as loud as ears hear them. Plain level says too little: wind sits where ears are most sensitive. */
import { expect, it } from 'vitest';
import { CarSynth, defaultState, Limiter, type SoundState } from '../../src/audio/synth.ts';
import { FEEL, rush } from '../../src/game/speedfeel.ts';
import { loudness, spectrum, SR } from './analyse.ts';
import { SoundFeed } from '../../src/audio/feed.ts';
import { Engine } from '../../src/physics/engine.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
const N = Math.floor(SR * 2.5 / 128);
function play(st: Partial<SoundState>, wind = 1, blow = false): [Float32Array, Float32Array] { const y = new CarSynth(SR); y.windLevel = wind; const L = new Float32Array(N * 128), R = new Float32Array(N * 128); y.set({ ...defaultState(), ...st }); for (let i = 0; i < N; i++) { if (blow && i === Math.floor(SR * 1.1 / 128)) y.event({ type: 'blowoff', amount: 1 }); y.render(L.subarray(i * 128, i * 128 + 128), R.subarray(i * 128, i * 128 + 128)); } return [L, R]; }
const only = (a: [Float32Array, Float32Array], b: [Float32Array, Float32Array]) => loudness(a[0].map((v, i) => v - b[0][i]), a[1].map((v, i) => v - b[1][i]));
const GAS = { rpm: 5800, load: 0.95, throttle: 1, boost: 1.6, turbo: 0.95, torque: 0.8 }, LIFT = { rpm: 4800, load: 0.02, throttle: 0, boost: 0.6, turbo: 0.5, torque: 0 }, road = (kmh: number, inside: number) => ({ speed: kmh / 3.6, loose: 0.45, rough: 0.3, inside, shaft: kmh * 2.2, ratio: 1.3, volume: 0.6, gale: FEEL.wind * rush(kmh / 3.6) });
it('S10 the wind stays behind the car, also off the throttle', () => { for (const inside of [0, 1]) for (const kmh of [60, 100, 140]) for (const [o, gap] of [[GAS, 12], [LIFT, 6]] as const) { const st = { ...o, ...road(kmh, inside) }, still = play(st, 0); expect(loudness(...still) - only(play(st), still), `${inside ? 'cockpit' : 'outside'} ${kmh} ${gap}`).toBeGreaterThan(gap); } }, 30_000);
it('S11 the turbo is heard from outside too', () => { for (const kmh of [60, 100]) { const st = { ...GAS, ...road(kmh, 0) }, all = play(st), t = only(all, play({ ...st, turbo: 0.2 })), rest = loudness(...all); expect(rest - t).toBeLessThan(15); expect(rest - t).toBeGreaterThan(7); } });
it('S12 passing trees are a swish, not a storm', () => { for (const inside of [0, 1]) { const st = { ...LIFT, ...road(130, inside) }, base = play(st), t = only(play({ ...st, passL: 0.6 }), base); expect(loudness(...base) - t).toBeGreaterThan(3); } });
it('S13 the whistle climbs with the revs up to the red line and winds down after lifting off', async () => {
  const sim = await Sim.create(new TestGround(0, 0)), c = sim.car, up: number[] = []; c.autoShift = false; c.reset(0, 0, 0, 13, 3); c.input.throttle = 1; for (let i = 0; i < 15 / DT && up.length < 9; i++) { sim.step(); if (c.engine.rpm > 3000 + up.length * 500) up.push(c.engine.spin); }
  expect(up.length).toBe(9); for (let i = 1; i < up.length; i++) expect(up[i], `${3000 + i * 500} rpm`).toBeGreaterThan(up[i - 1]); expect(up[8]).toBeGreaterThan(up[0] * 2.2); c.input.throttle = 0; for (let i = 0; i < 0.6 / DT; i++) sim.step(); expect(c.engine.spin).toBeLessThan(up[8] * 0.75);
});
it('S14 lifting off lets the air out: clearly heard, never louder than the car at full throttle, and the first bang waits for it', async () => {
  for (const inside of [0, 1]) { const st = { ...LIFT, ...road(100, inside) }, cut = (x: [Float32Array, Float32Array]) => [x[0].slice(0, SR * 1.5), x[1].slice(0, SR * 1.5)] as [Float32Array, Float32Array], q = cut(play(st)), b = cut(play(st, 1, true)), hiss = only(b, q), full = loudness(...cut(play({ ...GAS, ...road(100, inside) }))); expect(hiss - loudness(...q), 'against the whole coasting car').toBeGreaterThan(-1.5); const high = (x: Float32Array) => { const P = spectrum(x.subarray(SR * 1.1, SR * 1.35), 4096); let s = 0; for (let k = Math.ceil(2500 * 4096 / SR); k < 9000 * 4096 / SR; k++) s += P[k]; return 10 * Math.log10(s + 1e-20); }; expect(high(b[0]) - high(q[0]), 'where it hisses the engine is quiet').toBeGreaterThan(8); expect(full - hiss, 'below full throttle').toBeGreaterThan(2); }
  const sim = await Sim.create(new TestGround(0, 0)), c = sim.car, feed = new SoundFeed(); c.autoShift = false; c.reset(0, 0, 0, 17, 3); c.input.throttle = 1; for (let i = 0; i < 1.6 / DT; i++) { sim.step(); feed.step(sim); } feed.take(); c.input.throttle = 0; let blow = -1, bang = -1; for (let i = 0; i < 0.9 / DT; i++) { sim.step(); feed.step(sim); const e = feed.take(); if (blow < 0 && e.synth.some(q => q.type === 'blowoff' && q.amount > 0.6)) blow = i * DT; if (bang < 0 && e.clips.some(q => q.type === 'bang')) bang = i * DT; }
  expect(blow).toBeGreaterThanOrEqual(0); expect(blow).toBeLessThan(0.03); expect(bang).toBeGreaterThan(blow + 0.12);
});
it('S15 off the throttle the engine keeps its voice: 5 to 9 dB below full throttle at any speed, falling with the revs', () => {
  for (const inside of [0, 1]) { let last = 9, top = 0; for (const rpm of [7000, 5500, 4000, 2500]) { const still = { rpm, contact: 1, inside }, full = loudness(...play({ ...still, load: 1, throttle: 1, turbo: 0.8 })), off = loudness(...play({ ...still, load: 0, turbo: 0.2 })); expect(full - off, `${rpm} rpm ${inside ? 'cockpit' : 'outside'}`).toBeGreaterThan(4.5); expect(full - off).toBeLessThan(9); expect(off, 'no jump up as the revs fall').toBeLessThan(last + 4); if (rpm === 7000) top = off; last = off; } expect(top - last).toBeGreaterThan(1.5); const idle = loudness(...play({ rpm: 1150, load: 0.08, turbo: 0.1, contact: 1, inside })); expect(last - idle).toBeGreaterThan(1.5); expect(idle).toBeGreaterThan(-36); }
}, 30_000);
it('S16 no hole when the driver lifts: the sound goes down evenly while the revs fall', () => {
  // From the limiter to idle, engine alone, in windows of a tenth of a second
  const e = new Engine(), y = new CarSynth(SR), n = 128, L = new Float32Array(n), R = new Float32Array(n), lv: number[] = []; let q = 0, k = 0, rpm = 0; const h = n / SR;
  for (let i = 0; i < 4.2 / h; i++) { const t = i * h, gas = t < 1.6 ? 1 : 0; for (let j = 0; j < 4; j++) { const T = e.update(h / 4, gas, false); e.omega = Math.max(110, e.omega + T / 0.17 * h / 4 * 0.35); } if (i % 6 === 0) y.set({ ...defaultState(), rpm: e.rpm, load: e.load, throttle: gas, turbo: e.spin, cut: 0, contact: 1 }); y.render(L, R); for (const v of L) { q += v * v; k++; } if (k >= SR / 10) { if (t > 1.75) lv.push(10 * Math.log10(q / k)); q = k = 0; } rpm = e.rpm; }
  expect(rpm).toBeLessThan(5500); for (let i = 1; i < lv.length; i++) expect(Math.abs(lv[i] - lv[i - 1]), `after ${(0.15 + i / 10).toFixed(1)} s`).toBeLessThan(4); expect(Math.min(...lv)).toBeGreaterThan(-40);
});
/** One driving state for two seconds: loudness, how much the limiter had to do, and the sound at a level where it has nothing to do. */
function drive(st: Partial<SoundState>, volume = 0.8): { lufs: number; busy: number; low: number; L: Float32Array } { const y = new CarSynth(SR), n = Math.floor(SR * 2 / 128), L = new Float32Array(n * 128), R = new Float32Array(n * 128); y.set({ ...defaultState(), ...st, volume }); let busy = 0, low = 1; for (let i = 0; i < n; i++) { y.render(L.subarray(i * 128, i * 128 + 128), R.subarray(i * 128, i * 128 + 128)); if (i > n / 4) { if (y.lim < 0.98) busy++; low = Math.min(low, y.lim); } } return { lufs: loudness(L, R), busy: busy / n / 0.75, low, L }; }
const slide = (kmh: number, inside: number) => ({ speed: kmh / 3.6, slipL: 9, slipR: 9, loose: 0.9, rough: 0.4, shaft: kmh * 2.2, ratio: 1.3, inside, contact: 1, gale: FEEL.wind * rush(kmh / 3.6) });
for (const inside of [0, 1]) it(`S17 sliding on gravel stays below the engine at any speed, and nothing is squeezed: ${inside ? 'cockpit' : 'outside'}`, () => {
  const engine = drive({ ...GAS, contact: 0, inside }).lufs; let last = -99; for (const kmh of [60, 100, 140, 180, 210]) {
    const s = slide(kmh, inside), road = drive({ rpm: 900, load: 0, ...s }).lufs, all = drive({ ...GAS, ...s }); expect(engine - road, `${kmh} km/h`).toBeGreaterThan(3); expect(road, `${kmh} km/h`).toBeGreaterThan(last - 0.6); last = road; expect(all.busy, `limiter at ${kmh} km/h`).toBeLessThan(0.15); expect(all.low).toBeGreaterThan(0.85);
    if (kmh === 210) { const calm = drive({ ...GAS, ...s }, 0.02).L; let xy = 0, yy = 0, xx = 0; for (let i = SR / 2; i < calm.length; i++) { xy += all.L[i] * calm[i]; yy += calm[i] ** 2; xx += all.L[i] ** 2; } let e = 0; for (let i = SR / 2; i < calm.length; i++) e += (all.L[i] - xy / yy * calm[i]) ** 2; expect(10 * Math.log10(e / xx), 'distortion').toBeLessThan(-34); }
  }
}, 60_000);
it('S18 the limiter keeps the ceiling, leaves everything below it alone, and never jumps', () => {
  const q = new Limiter(SR, 0.5), n = SR, a = new Float32Array(n).map((_, i) => (i > SR * 0.4 && i < SR * 0.45 ? 1.6 : 0.3) * Math.sin(i * 0.31)), L = a.slice(), R = a.map(v => v * 0.5); let jump = 0, was = 1; for (let i = 0; i < n; i++) { q.run(L, R, i); jump = Math.max(jump, Math.abs(q.gain - was)); was = q.gain; }
  const wait = Math.round(SR * 0.004); expect(Math.max(...L.map(Math.abs))).toBeLessThanOrEqual(0.5001); expect(jump).toBeLessThan(0.02); for (let i = wait; i < SR * 0.39; i++) expect(Math.abs(L[i] - a[i - wait])).toBeLessThan(1e-6);
});
