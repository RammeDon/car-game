/** Renders the synthesiser offline and measures it. */
import { CarSynth, type SoundEvent, type SoundState } from '../../src/audio/synth.ts';
export const SR = 48000;
export function render(sec: number, f: (t: number) => Partial<SoundState>, events: { t: number; e: SoundEvent }[] = []): { L: Float32Array; R: Float32Array; ms: number } {
  const n = Math.floor(sec * SR / 128) * 128, L = new Float32Array(n), R = new Float32Array(n), s = new CarSynth(SR), ev = [...events]; s.set(f(0)); Object.assign(s.s, f(0)); const t0 = performance.now();
  for (let i = 0; i < n; i += 128) { const t = i / SR; if (i % 768 === 0) s.set(f(t)); while (ev.length && ev[0].t <= t) s.event(ev.shift()!.e); s.render(L.subarray(i, i + 128), R.subarray(i, i + 128)); } return { L, R, ms: performance.now() - t0 };
}
/** Power at one frequency (Goertzel with a Hann window), searched in a small band. */
export function level(x: Float32Array, f: number, bw = 0.01): number { let best = 0; for (let q = -2; q <= 2; q++) { const w = 2 * Math.PI * f * (1 + q / 2 * bw) / SR; let a = 0, b = 0; const c = 2 * Math.cos(w); for (let i = 0; i < x.length; i++) { const v = x[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / x.length)) + c * a - b; b = a; a = v; } best = Math.max(best, a * a + b * b - c * a * b); } return best; }
export const db = (p: number) => 10 * Math.log10(p + 1e-20);
export function spectrum(x: Float32Array, N = 8192): Float64Array {
  const P = new Float64Array(N / 2); let m = 0; for (let o = 0; o + N <= x.length; o += N / 2, m++) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[o + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im); for (let i = 0; i < N / 2; i++) P[i] += re[i] ** 2 + im[i] ** 2; } return P.map(v => v / m);
}
function fft(re: Float64Array, im: Float64Array): void { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += l) { let cr = 1, ci = 0; for (let k = 0; k < l / 2; k++) { const p = i + k, q = p + l / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } } }
export const centroid = (P: Float64Array, N = 8192): number => { let a = 0, b = 0; for (let i = 2; i < P.length; i++) { const m = Math.sqrt(P[i]); a += m * i * SR / N; b += m; } return a / b; };
export const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);

/** Loudness in LUFS, as ears weigh it (ITU-R BS.1770, 48 kHz), without the first second. */
export function loudness(l: Float32Array, r: Float32Array): number {
  const bq = (x: Float32Array, b: number[], a: number[]) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }; let q = 0;
  for (const c of [l, r]) { const f = bq(bq(c, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]), [1, -2, 1], [-1.99004745483398, 0.99007225036621]); for (let i = SR; i < f.length; i++) q += f[i] ** 2 / (f.length - SR); } return -0.691 + 10 * Math.log10(q + 1e-12);
}
