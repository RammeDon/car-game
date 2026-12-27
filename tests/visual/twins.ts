/**
 * How alike are two pictures, or all pictures of the same name in two folders? For changes that must not be seen: take pictures with shots.ts before and after, with the same
 * places in the same order (the simulated driver goes on from where the one before ended).
 * tsx tests/visual/twins.ts <before> <after> [--check]        above about 36 dB nobody can tell them apart; the blurred values leave out grain and edges shifted by less than a pixel
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [a, b, mode] = process.argv.slice(2), size = (f: string) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim().split(',').map(Number), read = (f: string, blur = false) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, ...(blur ? ['-vf', 'gblur=sigma=4'] : []), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
const files = (dir: string) => readdirSync(dir).filter(f => f.endsWith('.png')).sort();
const directory = statSync(a).isDirectory();
const names = directory ? files(a) : [];
if (directory && (!names.length || JSON.stringify(names) !== JSON.stringify(files(b)))) {
  throw new Error('Expected identical, nonempty lists of PNG files');
}
const pairs = directory ? names.map(f => [f, join(a, f), join(b, f)]) : [[a.split('/').pop()!, a, b]];
let worst = Infinity;
for (const [name, p, q] of pairs) {
  if (size(p).join() !== size(q).join()) throw new Error(`${name}: different sizes`);
  const A = read(p), B = read(q), C = read(p, true), D = read(q, true);
  if (!A.length || [B, C, D].some(raw => raw.length !== A.length)) throw new Error(`${name}: invalid readback`);
  let e = 0, ma = 0, mb = 0, s = 0, top = 0;
  for (let i = 0; i < A.length; i++) {
    const d = A[i] - B[i], g = Math.abs(C[i] - D[i]);
    e += d * d; ma += A[i]; mb += B[i]; s += g; top = Math.max(top, g);
  }
  const dB = e ? 10 * Math.log10(255 ** 2 / (e / A.length)) : Infinity;
  worst = Math.min(worst, dB);
  console.log(`${name.padEnd(16)} ${e ? dB.toFixed(1) + ' dB' : 'identical RGB'}, brightness ${(ma / A.length).toFixed(1)} -> ${(mb / A.length).toFixed(1)}, blurred: ${(s / A.length).toFixed(2)} on average, ${top} at most`);
  if (mode === '--check' && (dB < 36 || Math.abs(ma - mb) > A.length)) process.exitCode = 1;
}
console.log(worst === Infinity ? 'All RGB values identical' : `least alike: ${worst.toFixed(1)} dB`);
