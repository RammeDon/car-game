/**
 * How much of one processor core the computed car sound takes, per car and kind of road, and while nothing is to be heard.
 * npx tsx tests/audio/cost.ts
 */
import { CarSynth, Master, VOICES } from '../../src/audio/synth.ts';

const SR = 48000, N = 128, SEC = 6, scenes = { gravel: { rpm: 6000, load: 1, throttle: 1, speed: 30, slipL: 4, slipR: 4, loose: 1, shaft: 100, torque: 1, turbo: 1, boost: 1 }, tarmac: { rpm: 6000, load: 1, throttle: 1, speed: 30, slipL: 4, slipR: 4, loose: 0, tar: 1, shaft: 100, torque: 1, turbo: 1, boost: 1 }, silent: { rpm: 1100, volume: 0 } };
const run = (car: string, s: object): number => { const c = new CarSynth(SR, VOICES[car]), m = new Master(SR), l = new Float32Array(N), r = new Float32Array(N), a = new Float32Array(N), b = new Float32Array(N); c.set(s); const go = (sec: number) => { for (let i = 0; i < sec * SR / N; i++) { c.render(l, r); m.mix([l, r], [a, b], l, r); } }; go(3); const t = performance.now(); go(SEC); return (performance.now() - t) / SEC / 10; };
for (const [n, s] of Object.entries(scenes)) console.log(n.padEnd(8), ['car17', 'car12', 'car63', 'car10', 'car3'].map(c => `${c} ${run(c, s).toFixed(1)} %`).join('  '));
