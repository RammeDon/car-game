/** Renders the sound of a real drive to a WAV file: tsx tests/audio/drive.ts out.wav inside|outside [start metre] [seconds] */
import { writeFileSync } from 'node:fs';
import { SoundFeed } from '../../src/audio/feed.ts';
import { CarSynth } from '../../src/audio/synth.ts';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { loadStage } from '../physics/stagedrive.ts';
const [out, view, from, secs] = [process.argv[2], process.argv[3], Number(process.argv[4] ?? 45), Number(process.argv[5] ?? 20)], SR = 48000, st = loadStage(), sim = await Sim.create(st, { heightfield: st.heightfield(4) }), car = sim.car, p = st.place(from, 0), bot = new AutoDriver(st, car, 0.88), syn = new CarSynth(SR), feed = new SoundFeed(), n = SR * DT, L = new Float32Array(secs * SR), R = new Float32Array(secs * SR), log: string[] = [];
car.reset(p.x, p.z, p.yaw, from > 50 ? 20 : 0, from > 50 ? 3 : 1);
for (let i = 0; i < secs / DT; i++) { bot.update(DT); sim.step(); feed.step(sim); if (i % 2 === 0) { syn.set({ ...feed.state(sim, view === 'inside'), volume: 0.8 }); for (const e of feed.take()) syn.event(e); } syn.render(L.subarray(i * n, (i + 1) * n), R.subarray(i * n, (i + 1) * n)); if (i % 60 === 0) log.push(`${(i * DT).toFixed(1)},${car.engine.rpm.toFixed(0)},${car.engine.load.toFixed(2)},${car.gear},${(car.speed * 3.6).toFixed(0)}`); }
const b = Buffer.alloc(44 + L.length * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + L.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(L.length * 4, 40); let pk = 0, e = 0; for (let i = 0; i < L.length; i++) { pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); e += L[i] ** 2; b.writeInt16LE(Math.round(L[i] * 32767), 44 + i * 4); b.writeInt16LE(Math.round(R[i] * 32767), 46 + i * 4); } writeFileSync(out, b); writeFileSync(out + '.csv', log.join('\n')); console.log(view, 'peak', (20 * Math.log10(pk)).toFixed(1), 'dBFS, average', (10 * Math.log10(e / L.length)).toFixed(1), 'dBFS');
