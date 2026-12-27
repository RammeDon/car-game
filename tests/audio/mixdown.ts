/** Plays chosen clips without a browser: the same sums as `Mixer.play` (speed, tone, level, place), so tests can measure what a crash sounds like. Needs ffmpeg to read the clips. */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { Bank, Voice } from '../../src/audio/bank.ts';
import { rms, SR } from './analyse.ts';
export type Stereo = [Float32Array, Float32Array];
export const DIR = 'public/assets/sound/', bank = JSON.parse(readFileSync(DIR + 'bank.json', 'utf8')) as Bank, canRead = spawnSync('ffmpeg', ['-version']).status === 0;
const seen = new Map<string, Stereo>();
export function clip(file: string): Stereo {
  let c = seen.get(file); if (c) return c;
  // These short effects take longer to launch a decoder thread per CPU than to decode.
  const b = execFileSync('ffmpeg', ['-v', 'error', '-threads', '1', '-filter_threads', '1', '-i', DIR + file, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 }), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), n = f.length / 2; c = [new Float32Array(n), new Float32Array(n)]; for (let i = 0; i < n; i++) { c[0][i] = f[i * 2]; c[1][i] = f[i * 2 + 1]; } seen.set(file, c); return c;
}
/** Two-pole low-pass, as the browser's filter. */
function dull(x: Float32Array, f: number): Float32Array { const w = 2 * Math.PI * Math.min(f, SR * 0.49) / SR, al = Math.sin(w) / 2 / 10 ** (0.3 / 20), c = Math.cos(w), a0 = 1 + al, b = (1 - c) / 2 / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0, y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b * (x[i] + 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
/** `volume` is the game's own; the hits run 1.15 times above it. */
export function mixdown(voices: Voice[], sec = 3, volume = 0.8): Stereo {
  const n = Math.floor(sec * SR), o: Stereo = [new Float32Array(n), new Float32Array(n)];
  for (const v of voices) {
    let [l, r] = clip(v.file); if (v.tone && v.tone < 18000) { l = dull(l, v.tone); r = dull(r, v.tone); } const at = Math.floor(v.delay * SR), m = Math.min(n - at, Math.floor((l.length - 1) / v.rate)), g = v.gain * volume * 1.15, long = m * 0.8;
    for (let i = 0; i < m; i++) { const q = i * v.rate, k = Math.floor(q), t = q - k, a = l[k] + (l[k + 1] - l[k]) * t, b = r[k] + (r[k + 1] - r[k]) * t, p = v.to === undefined ? v.pan : v.pan + (v.to - v.pan) * Math.min(1, i / long), x = p <= 0 ? (p + 1) * Math.PI / 2 : p * Math.PI / 2, c = Math.cos(x), s = Math.sin(x); if (p <= 0) { o[0][at + i] += (a + b * c) * g; o[1][at + i] += b * s * g; } else { o[0][at + i] += a * c * g; o[1][at + i] += (b + a * s) * g; } }
  }
  return o;
}
/** What the ear makes of it in log bands over time, in dB, 45 dB deep. */
export function look(s: Stereo, sec = 1.6): Float64Array {
  const N = 1024, H = 1024, bands = 26, K = Math.floor(sec * SR / H), edge = Array.from({ length: bands + 1 }, (_, i) => 50 * (16000 / 50) ** (i / bands)), out = new Float64Array(K * bands), re = new Float64Array(N), im = new Float64Array(N); let top = -999;
  for (let k = 0; k < K; k++) { for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), j = k * H + i; re[i] = ((s[0][j] ?? 0) + (s[1][j] ?? 0)) * w; im[i] = 0; } fft(re, im); for (let b = 0; b < bands; b++) { const a = Math.max(1, Math.floor(edge[b] * N / SR)), z = Math.max(a + 1, Math.ceil(edge[b + 1] * N / SR)); let e = 0; for (let i = a; i < z; i++) e += re[i] ** 2 + im[i] ** 2; const v = 10 * Math.log10(e + 1e-9); out[k * bands + b] = v; top = Math.max(top, v); } }
  return out.map(v => Math.max(v - top, -45));
}
function fft(re: Float64Array, im: Float64Array): void { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l; for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += l) { const q = i + l / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[i] - x; im[q] = im[i] - y; re[i] += x; im[i] += y; } } } }
/** Mean difference of two pictures in dB: 0 for the same sound, whatever its level. */
export const apart = (a: Float64Array, b: Float64Array): number => { let d = 0, n = 0; for (let i = 0; i < a.length; i++) if (a[i] > -45 || b[i] > -45) { d += Math.abs(a[i] - b[i]); n++; } return d / Math.max(1, n); };
export const peak = (s: Stereo): number => { let p = 0; for (const c of s) for (const v of c) p = Math.max(p, Math.abs(v)); return p; };
/** The loudest 0.4 s (BS.1770 momentary), in LUFS. */
export function loudest(s: Stereo): number {
  const f = s.map(weigh), h = SR / 20, n = Math.floor(f[0].length / h), e = Array.from({ length: n }, (_, i) => rms(f[0].subarray(i * h, i * h + h)) ** 2 + rms(f[1].subarray(i * h, i * h + h)) ** 2); let m = 0; for (let i = 0; i + 8 <= n; i++) m = Math.max(m, e.slice(i, i + 8).reduce((a, v) => a + v, 0) / 8); return -0.691 + 10 * Math.log10(m + 1e-12);
}
function weigh(x: Float32Array): Float32Array { const bq = (x: Float32Array, b: number[], a: number[]) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }; return bq(bq(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]), [1, -2, 1], [-1.99004745483398, 0.99007225036621]); }
