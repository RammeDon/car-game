/** Render mono engine beds from the same crank/pipe models as the worklet.
 * Run with node --import tsx tools/car/street/motors.ts and ffmpeg on PATH. */
import { writeFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { CarSynth, VOICES } from '../../../src/audio/synth.ts';
import builds from '../../../src/physics/street.json';

const sr = 48000, fade = sr / 4;
for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(builds)) {
  if (!Object.hasOwn(builds, id)) throw new Error('Unknown street car ' + id);
  const synth = new CarSynth(sr, VOICES[id]);
  synth.set({ rpm: 4800, load: 0.84, throttle: 0.87, turbo: 0, contact: 0, echo: 0, volume: 1 });
  const left = new Float32Array(sr * 3 + fade), right = new Float32Array(left.length);
  for (let i = 0; i < left.length; i += 128) synth.render(left.subarray(i, i + 128), right.subarray(i, i + 128));
  // Discard the spin-up. A quarter second is ten complete 720-degree cycles.
  const loop = left.slice(sr, 3 * sr);
  for (let i = 0; i < fade; i++) {
    const f = 0.5 - 0.5 * Math.cos(Math.PI * i / fade);
    loop[i] = f * loop[i] + (1 - f) * left[3 * sr + i];
  }
  const gain = 10 ** (-16 / 20) / Math.sqrt(loop.reduce((sum, v) => sum + v * v, 0) / loop.length);
  const bytes = Buffer.alloc(loop.length * 2);
  loop.forEach((v, i) => bytes.writeInt16LE(Math.round(32000 * Math.tanh(v * gain)), i * 2));
  const raw = 'public/assets/sound/drive/' + id + '.pcm';
  writeFileSync(raw, bytes);
  try {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 's16le', '-ar', String(sr), '-ac', '1', '-i', raw, 'public/assets/sound/drive/' + id + '.flac']);
  } finally { unlinkSync(raw); }
}
