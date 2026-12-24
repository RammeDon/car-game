/**
 * How alike are two pictures, or all pictures of the same name in two folders? For changes that must not be seen: take pictures with shots.ts before and after, with the same
 * places in the same order (the simulated driver goes on from where the one before ended).
 * tsx tests/visual/twins.ts <before> <after>        above about 36 dB nobody can tell them apart; the blurred values leave out grain and edges shifted by less than a pixel
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [a, b] = process.argv.slice(2), size = (f: string) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim().split(',').map(Number), read = (f: string, blur = false) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, ...(blur ? ['-vf', 'gblur=sigma=4'] : []), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
const pairs = statSync(a).isDirectory() ? readdirSync(a).filter(f => f.endsWith('.png') && readdirSync(b).includes(f)).map(f => [f, join(a, f), join(b, f)]) : [[a.split('/').pop()!, a, b]]; let worst = 99;
for (const [n, p, q] of pairs) {
  if (size(p).join() !== size(q).join()) { console.log(`${n}: different sizes`); continue; } const A = read(p), B = read(q), C = read(p, true), D = read(q, true); let e = 0, ma = 0, mb = 0, s = 0, top = 0; for (let i = 0; i < A.length; i++) { const d = A[i] - B[i]; e += d * d; ma += A[i]; mb += B[i]; const g = Math.abs(C[i] - D[i]); s += g; top = Math.max(top, g); }
  const dB = 10 * Math.log10(255 ** 2 / Math.max(1e-6, e / A.length)); worst = Math.min(worst, dB); console.log(`${n.padEnd(16)} ${dB.toFixed(1)} dB, brightness ${(ma / A.length).toFixed(1)} -> ${(mb / A.length).toFixed(1)}, blurred: ${(s / A.length).toFixed(2)} on average, ${top} at most`);
}
console.log(`least alike: ${worst.toFixed(1)} dB`);
