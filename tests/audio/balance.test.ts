/** Balance between the parts, as loud as ears hear them. Plain level says too little: wind sits where ears are most sensitive. */
import { expect, it } from 'vitest';
import { CarSynth, defaultState, type SoundState } from '../../src/audio/synth.ts';
import { FEEL, rush } from '../../src/game/speedfeel.ts';
import { loudness, SR } from './analyse.ts';
const N = Math.floor(SR * 2.5 / 128);
function play(st: Partial<SoundState>, wind = 1, blow = false): [Float32Array, Float32Array] { const y = new CarSynth(SR); y.windLevel = wind; const L = new Float32Array(N * 128), R = new Float32Array(N * 128); y.set({ ...defaultState(), ...st }); for (let i = 0; i < N; i++) { if (blow && i === Math.floor(SR * 1.1 / 128)) y.event({ type: 'blowoff', amount: 1 }); y.render(L.subarray(i * 128, i * 128 + 128), R.subarray(i * 128, i * 128 + 128)); } return [L, R]; }
const only = (a: [Float32Array, Float32Array], b: [Float32Array, Float32Array]) => loudness(a[0].map((v, i) => v - b[0][i]), a[1].map((v, i) => v - b[1][i]));
const GAS = { rpm: 5800, load: 0.95, throttle: 1, boost: 1.6, turbo: 0.95, torque: 0.8 }, LIFT = { rpm: 4800, load: 0.02, throttle: 0, boost: 0.6, turbo: 0.5, torque: 0 }, road = (kmh: number, inside: number) => ({ speed: kmh / 3.6, loose: 0.45, rough: 0.3, inside, shaft: kmh * 2.2, ratio: 1.3, volume: 0.6, gale: FEEL.wind * rush(kmh / 3.6) });
it('S10 the wind stays behind the car, also off the throttle', () => { for (const inside of [0, 1]) for (const kmh of [60, 100, 140]) for (const [o, gap] of [[GAS, 12], [LIFT, 6]] as const) { const st = { ...o, ...road(kmh, inside) }, still = play(st, 0); expect(loudness(...still) - only(play(st), still), `${inside ? 'cockpit' : 'outside'} ${kmh} ${gap}`).toBeGreaterThan(gap); } }, 30_000);
it('S11 the turbo is heard from outside too', () => { for (const kmh of [60, 100]) { const st = { ...GAS, ...road(kmh, 0) }, all = play(st), t = only(all, play({ ...st, turbo: 0.2 })), rest = loudness(...all); expect(rest - t).toBeLessThan(15); expect(rest - t).toBeGreaterThan(7); } });
it('S12 passing trees are a swish, not a storm', () => { for (const inside of [0, 1]) { const st = { ...LIFT, ...road(130, inside) }, base = play(st), t = only(play({ ...st, passL: 0.6 }), base); expect(loudness(...base) - t).toBeGreaterThan(3); } });
