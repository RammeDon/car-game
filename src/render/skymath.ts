import type { Land } from './lands.ts';

/** What the game wants to know about a photographed sky. Colours as red, green, blue. */
export interface SkyNumbers { w: number; h: number; /** Ready for the graphics card, last row first. */ packed: Uint32Array; /** The same sky half as wide and high in plain numbers, for what cars mirror. */ light: Float32Array; sun: number[]; haze: number[]; glow: number[]; zenith: number[]; /** Light on a matt surface, see `skyLight`. */ matt: number[][] }

/** Unpacks a Radiance picture (.hdr): three numbers a point, first row on top. */
export function radiance(file: ArrayBuffer): { w: number; h: number; d: Float32Array } {
  const b = new Uint8Array(file); let at = 0; const line = (): string => { let s = ''; while (at < b.length && b[at] !== 10) s += String.fromCharCode(b[at++]); at++; return s; }; let l = line(); if (!l.startsWith('#?')) throw new Error('no Radiance picture'); while ((l = line()) !== '') { /* what made it, and how */ }
  const m = /-Y (\d+) \+X (\d+)/.exec(line()); if (!m) throw new Error('Radiance picture lies on its side'); const h = +m[1], w = +m[2], d = new Float32Array(w * h * 3), row = new Uint8Array(w * 4), scale = Float64Array.from({ length: 256 }, (_, e) => 2 ** (e - 128) / 255);
  for (let y = 0; y < h; y++) {
    if (b[at] !== 2 || b[at + 1] !== 2 || (b[at + 2] << 8 | b[at + 3]) !== w) throw new Error('Radiance picture packed in the old way'); at += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[at++]; if (n > 128) { n -= 128; row.fill(b[at++], c * w + x, c * w + x + n); } else { row.set(b.subarray(at, at + n), c * w + x); at += n; } x += n; }
    for (let x = 0, o = y * w * 3; x < w; x++, o += 3) { const k = scale[row[3 * w + x]]; d[o] = row[x] * k; d[o + 1] = row[w + x] * k; d[o + 2] = row[2 * w + x] * k; }
  } return { w, h, d };
}
/** Red, green and blue with one exponent between them: four bytes instead of sixteen, and as fine as the file the sky comes from. Last row first, as the graphics card wants it: this kind cannot be turned over there. */
export function ninesAndFive(d: Float32Array, w: number, h: number): Uint32Array {
  const out = new Uint32Array(w * h), f = new Float32Array(1), bits = new Int32Array(f.buffer); for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 3;
    const r = Math.max(0, d[i]), g = Math.max(0, d[i + 1]), b = Math.max(0, d[i + 2]); f[0] = Math.max(r, g, b); let e = Math.max(0, (bits[0] >> 23) - 127 + 16), k = 2 ** (24 - e); if (Math.floor(f[0] * k + 0.5) > 511) { e++; k /= 2; }
    out[o++] = Math.floor(r * k + 0.5) | Math.floor(g * k + 0.5) << 9 | Math.floor(b * k + 0.5) << 18 | e << 27;
  } return out;
}
/** Measures the sun and haze, and swaps the mirrored lower half for ground light. */
export function readSky(file: ArrayBuffer, land: Pick<Land, 'bounce' | 'gain'>): SkyNumbers {
  const { w, h, d } = radiance(file); if (land.gain !== 1) for (let i = 0; i < d.length; i++) d[i] *= land.gain;
  let best = 0, bx = 0, by = 0; for (let y = 0; y < h / 2; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3, l = d[i] + d[i + 1] + d[i + 2]; if (l > best) { best = l; bx = x; by = y; } }
  const dir = (x: number, y: number): [number, number, number] => { const u = (x + 0.5) / w, v = 1 - (y + 0.5) / h, th = (u - 0.5) * 2 * Math.PI, ph = (v - 0.5) * Math.PI; return [Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th)]; };
  const s0 = dir(bx, by), sl = Math.hypot(...s0), sun = s0.map(v => v / sl), haze = [0, 0, 0], glow = [0, 0, 0], zen = [0, 0, 0]; let nh = 0, ng = 0, nz = 0;
  for (let y = 0; y < h / 2; y += 4) for (let x = 0; x < w; x += 4) { const v = dir(x, y), i = (y * w + x) * 3, c = v[0] * sun[0] + v[1] * sun[1] + v[2] * sun[2]; if (v[1] < 0.12) { if (c > 0.72) { for (let k = 0; k < 3; k++) glow[k] += d[i + k]; ng++; } else if (c < 0.3) { for (let k = 0; k < 3; k++) haze[k] += d[i + k]; nh++; } } else if (v[1] > 0.7) { for (let k = 0; k < 3; k++) zen[k] += d[i + k]; nz++; } }
  const H = haze.map(v => v / nh);
  // Tame the sun disc (the directional light supplies it) and fill the ground half with bounced light
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (y < h * 0.5) { const m = Math.max(d[i], d[i + 1], d[i + 2]), lim = 14; if (m > lim) for (let k = 0; k < 3; k++) d[i + k] *= lim / m; } else { const f = Math.min(1, (y / h - 0.5) / 0.06), src = (Math.floor(h * 0.5) - 1) * w + x; for (let k = 0; k < 3; k++) d[i + k] = d[src * 3 + k] * (1 - f) + land.bounce[k] * H[k] * f; } }
  // The finished sky gathered into nine colours: every part counts by its size, then each of the nine is weakened as a matt surface blurs it (pi, 2/3 pi, 1/4 pi)
  const matt = Array.from({ length: 9 }, () => [0, 0, 0]), step = 8; let full = 0; for (let y = step >> 1; y < h; y += step) for (let x = step >> 1; x < w; x += step) { const q = dir(x, y), k = Math.sqrt(Math.max(0, 1 - q[1] * q[1])), i = (y * w + x) * 3; full += k; [0.282095, 0.488603 * q[1], 0.488603 * q[2], 0.488603 * q[0], 1.092548 * q[0] * q[1], 1.092548 * q[1] * q[2], 0.315392 * (3 * q[2] * q[2] - 1), 1.092548 * q[0] * q[2], 0.546274 * (q[0] * q[0] - q[1] * q[1])].forEach((Y, l) => { for (let c = 0; c < 3; c++) matt[l][c] += d[i + c] * k * Y; }); }
  [0.282095 * Math.PI, ...Array<number>(3).fill(0.488603 * Math.PI * 2 / 3), ...[1.092548, 1.092548, 0.315392, 1.092548, 0.546274].map(v => v * Math.PI / 4)].forEach((v, l) => { for (let c = 0; c < 3; c++) matt[l][c] *= v * 4 * Math.PI / full; });
  const W2 = w >> 1, H2 = h >> 1, light = new Float32Array(W2 * H2 * 3); for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const a = (y * W2 + x) * 3, b = (y * 2 * w + x * 2) * 3; light[a] = d[b]; light[a + 1] = d[b + 1]; light[a + 2] = d[b + 2]; }
  return { w, h, packed: ninesAndFive(d, w, h), light, sun, haze: H, glow: glow.map(v => v / ng), zenith: zen.map(v => v / nz), matt };
}
