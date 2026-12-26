/** Engine, crash and loud music together: "allow for music settings to make it even louder while driving", without clipping, pumping or a car that swallows the song. */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { type Bank, Picker } from '../../src/audio/bank.ts';
import { DRIVE, driveGain } from '../../src/audio/music.ts';
import { CarSynth, defaultState, Master, type SoundState, VOICES } from '../../src/audio/synth.ts';
import { FEEL, rush } from '../../src/game/speedfeel.ts';
import { loudness, SR } from './analyse.ts';
import { bank, canRead, mixdown, peak, type Stereo } from './mixdown.ts';

const SEC = 8, N = Math.floor(SEC * SR / 128) * 128, dB = (g: number) => 20 * Math.log10(g + 1e-12), scale = (s: Stereo, g: number): Stereo => [s[0].map(v => v * g), s[1].map(v => v * g)], add = (a: Stereo, b: Stereo): Stereo => [a[0].map((v, i) => v + (b[0][i] || 0)), a[1].map((v, i) => v + (b[1][i] || 0))];
/** Curve of `Mixer`, which car and crashes go through before they meet the music. */
const knee = (s: Stereo): Stereo => { const f = (x: number) => { const a = Math.abs(x), k = 0.72; return Math.sign(x) * (a < k ? a : k + (0.985 - k) * Math.tanh((a - k) / (0.985 - k))); }; return [s[0].map(f), s[1].map(f)]; };
function car(id: string, st: Partial<SoundState>, volume = 0.8): Stereo { const y = new CarSynth(SR, VOICES[id]), o: Stereo = [new Float32Array(N), new Float32Array(N)]; y.set({ ...defaultState(), ...st, volume }); for (let i = 0; i < N; i += 128) y.render(o[0].subarray(i, i + 128), o[1].subarray(i, i + 128)); return knee(o); }
const FULL: Partial<SoundState> = { rpm: 5800, load: 0.95, throttle: 1, boost: 1.6, turbo: 0.95, torque: 0.8 };
const OUTSIDE: Partial<SoundState> = { ...FULL, speed: 40, slipL: 9, slipR: 9, loose: 0.9, rough: 0.4, shaft: 300, ratio: 1.3, gale: FEEL.wind * rush(40) }, INSIDE: Partial<SoundState> = { ...FULL, rpm: 7000, speed: 160 / 3.6, loose: 0.45, rough: 0.3, inside: 1, shaft: 350, ratio: 1.3, gale: FEEL.wind * rush(160 / 3.6) };
/** A bare kick, bass and hats at 140 beats a minute, brought to -14 LUFS: for machines without ffmpeg, and a sharper beat than any of the songs. */
function beat(): Stereo { const x = new Float32Array(N); let s = 7; for (let i = 0; i < N; i++) { const t = i / SR % (60 / 140), h = (i / SR + 30 / 140) % (60 / 140); s = (s * 48271) % 2147483647; x[i] = Math.sin(2 * Math.PI * (52 * t + 9 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 9) + 0.35 * Math.tanh(4 * Math.sin(2 * Math.PI * 55 * i / SR)) * Math.min(1, t * 9) + 0.25 * (s / 1073741823 - 1) * Math.exp(-h * 60); } return scale([x, x.slice()], 10 ** ((-14 - loudness(x, x)) / 20)); }
function song(id: string, at: number): Stereo { const b = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(at), '-t', String(SEC), '-i', `public/assets/music/${id}.webm`, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 }), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); return [0, 1].map(c => Float32Array.from({ length: N }, (_, i) => f[2 * i + c] || 0)) as Stereo; }
/** What `Master` makes of them. The first three seconds are left out of all but the peak: there it settles. `swing` is the most the loudness moves within half a second. */
function mix(c: Stereo, m: Stereo, yields = 1): { out: Stereo; top: number; low: number; swing: number; car: number; all: number; gains: number[] } {
  const q = new Master(SR); q.yields = yields; const out: Stereo = [new Float32Array(N), new Float32Array(N)], gains: number[] = [], cut = (x: Stereo, i: number) => x.map(v => v.subarray(i, i + 128)); let low = 1, swing = 0, top = 0;
  for (let i = 0; i < N; i += 128) { q.mix(cut(c, i), cut(m, i), out[0].subarray(i, i + 128), out[1].subarray(i, i + 128)); if (i > 3 * SR) { gains.push(q.lim * q.all); low = Math.min(low, q.lim); } }
  for (let i = 0, w = Math.floor(SR / 256); i + w < gains.length; i += 8) { const p = gains.slice(i, i + w); swing = Math.max(swing, dB(Math.max(...p) / Math.min(...p))); } for (const x of out) for (const v of x) top = Math.max(top, Math.abs(v)); return { out, top, low: dB(low), swing, car: dB(q.car), all: dB(q.all), gains };
}
const cars = [car('car17', OUTSIDE), car('car17', INSIDE)], songs: [string, Stereo][] = [['beat', beat()], ...(canRead ? [['overboost', song('overboost', 80)], ['last-sector', song('last-sector', 82)], ['acid-tunnel', song('acid-tunnel', 20)]] as [string, Stereo][] : [])], VOL = 0.8 ** 2;
describe('engine and music together', () => {
  it('S25 at 0, 1 and the standard 1.25 both go through as they are', () => {
    for (const c of cars) for (const [id, m] of songs) for (const v of [0, 1, DRIVE]) { const r = mix(c, scale(m, VOL * driveGain(v))); expect(r.top, `${id} ${v}`).toBeLessThanOrEqual(0.9601); expect(r.low, `${id} ${v}`).toBeGreaterThan(-0.3); expect(r.car, `${id} ${v}`).toBeGreaterThan(-0.1); expect(r.all).toBeGreaterThan(-0.01); }
  });
  it('S26 at 2 the music stands in front of the engine, and nothing clips or pumps', () => {
    for (const [k, c] of cars.entries()) for (const [id, m] of songs) {
      const g = VOL * driveGain(2), r = mix(c, scale(m, g)), ahead = loudness(...scale(m, g)) - loudness(...c) - r.car; expect(r.top, id).toBeLessThanOrEqual(0.9601); expect(r.low, id).toBeGreaterThan(-1.5); expect(r.swing, id).toBeLessThan(1.5); expect(r.car, id).toBeGreaterThan(-4.05); expect(ahead, `${id} in front of the engine, dB`).toBeGreaterThan(2); if (process.env.SAY) console.log(id, k, 'ahead', ahead.toFixed(1), 'car', r.car.toFixed(1), 'low', r.low.toFixed(1), 'swing', r.swing.toFixed(1), 'all', r.all.toFixed(1));
    }
  });
  it('S27 with every slider at its end it stays below the ceiling, and the beat does not make the sound breathe', () => {
    const c = car('car17', OUTSIDE, 1); for (const [id, m] of songs) { const r = mix(c, scale(m, driveGain(2))); expect(r.top, id).toBeLessThanOrEqual(0.9601); expect(r.swing, id).toBeLessThan(2.5); if (process.env.SAY) console.log(id, 'all up: low', r.low.toFixed(1), 'swing', r.swing.toFixed(1), 'car', r.car.toFixed(1), 'all', r.all.toFixed(1)); }
  });
  it.skipIf(!canRead)('S28 a crash on top is held below the ceiling, and the music is back within a second', () => {
    let s = 3; const pick = new Picker(bank as Bank, () => (s = (s * 48271) % 2147483647) / 2147483647), hit = mixdown(pick.hit('rock', 14, 0).voices.map(v => ({ ...v, delay: v.delay + 4 })), SEC, 0.8), base = car('car17', OUTSIDE); expect(peak(hit)).toBeGreaterThan(0.4);
    for (const [id, m] of songs) { const M = scale(m, VOL * driveGain(2)), r = mix(knee(add(base, hit)), M), q = mix(base, M), at = (g: number[], sec: number) => dB(g[Math.floor((sec - 3) * SR / 128)]); expect(r.top, id).toBeLessThanOrEqual(0.9601); expect(r.low, id).toBeGreaterThan(-6.5); expect(Math.abs(at(r.gains, 6.5) - at(q.gains, 6.5)), id).toBeLessThan(1); if (process.env.SAY) console.log(id, 'crash: low', r.low.toFixed(1), 'later', at(r.gains, 6.5).toFixed(1), 'without', at(q.gains, 6.5).toFixed(1)); }
  });
  it('S29 a car that stands is not turned down by loud music, in the garage or at the start line, and still nothing clips or pumps', () => {
    const c = car('car17', FULL); for (const [id, m] of songs) for (const g of [VOL, VOL * driveGain(2), driveGain(2)]) { const r = mix(c, scale(m, g), 0); expect(r.car, id).toBeCloseTo(0, 5); expect(r.top, id).toBeLessThanOrEqual(0.9601); expect(r.swing, `${id} ${g}`).toBeLessThan(g > 1 ? 2.5 : 1); if (g === VOL) expect(r.low, id).toBeGreaterThan(-0.1); }
  });
});
