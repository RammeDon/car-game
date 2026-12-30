/** Tells engines apart in numbers: loudness and how different they sound. `npx tsx tests/audio/voices.ts` prints a table with the levels that would make all equally loud. */
import { CarSynth, defaultState, type SoundState, type Voice, VOICES } from '../../src/audio/synth.ts';
import { loudness, spectrum, SR } from './analyse.ts';

export function hear(v: Voice, st: Partial<SoundState>, sec = 1.5): { L: Float32Array; R: Float32Array; lufs: number } { const n = Math.floor(SR * sec / 128), y = new CarSynth(SR, v), L = new Float32Array(n * 128), R = new Float32Array(n * 128); y.set({ ...defaultState(), contact: 1, ...st }); for (let i = 0; i < n; i++) y.render(L.subarray(i * 128, i * 128 + 128), R.subarray(i * 128, i * 128 + 128)); return { L, R, lufs: loudness(L, R) }; }
/** Colour of a sound: level in third-octave bands from 40 Hz to 12 kHz against its own mean (dB), what lies between the harmonics of the crank included. */
export function colour(x: Float32Array): number[] { const S = spectrum(x), o: number[] = []; for (let f = 40; f < 12000; f *= 2 ** (1 / 3)) { let p = 1e-9; const a = f * 8192 / SR, b = a * 2 ** (1 / 3); for (let i = Math.floor(a); i <= b; i++) p += S[i] * Math.min(1, b - i, i + 1 - a); o.push(10 * Math.log10(p)); } const top = Math.max(...o), q = o.map(v => Math.max(v, top - 50)), m = q.reduce((a, v) => a + v, 0) / q.length; return q.map(v => v - m); }
export const apart = (a: number[], b: number[]): number => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);
/** How different two engines sound at the same share of their revs, on full throttle: mean over three speeds, outside and inside, in dB. */
export function print(v: Voice): number[][] { return [0, 1].flatMap(inside => [0.5, 0.72, 0.94].map(f => colour(hear(v, { rpm: v.top * f, load: 1, throttle: 1, turbo: v.turbine ? 0.8 : 0, inside }, 1.1).L.slice(SR / 3)))); }
export const distance = (a: number[][], b: number[][]): number => a.reduce((s, c, i) => s + apart(c, b[i]), 0) / a.length;

if (process.argv[1]?.endsWith('voices.ts')) {
  const ids = Object.keys(VOICES), want = (() => { const v = VOICES.car17; return [0.72, 0.95].map(f => hear(v, { rpm: v.top * f, load: 1, throttle: 1, turbo: 0.9 }).lufs); })();
  for (const id of ids) { const v = VOICES[id], on = [0.72, 0.95].map(f => hear(v, { rpm: v.top * f, load: 1, throttle: 1, turbo: v.turbine > 0.2 ? 0.9 : 0 }).lufs), off = [0.72, 0.95].map(f => hear(v, { rpm: v.top * f, load: 0 }).lufs), d = (want[0] + want[1] - on[0] - on[1]) / 2; console.log(id.padEnd(6), 'on', on.map(q => q.toFixed(1)).join(' '), ' off', on.map((q, i) => (q - off[i]).toFixed(1)).join(' '), 'below', ` level ${v.level} -> ${(v.level * 10 ** (d / 20)).toFixed(3)}`); }
  const P = ids.map(id => print(VOICES[id])); console.log('      ', ids.map(i => i.padStart(6)).join('')); ids.forEach((a, i) => console.log(a.padEnd(6), ids.map((_, j) => (j < i ? distance(P[i], P[j]).toFixed(1) : '').padStart(6)).join('')));
}
