/** "When I full throttle on the starting line I can only hear the turbo whistle and pops and bangs, not the engine." */
import { expect, it } from 'vitest';
import { type Bank, Picker, type Voice } from '../../src/audio/bank.ts';
import { SoundFeed } from '../../src/audio/feed.ts';
import { CarSynth, defaultState, type SoundState, VOICES } from '../../src/audio/synth.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
import { loudness, SR } from './analyse.ts';
import { bank, canRead, mixdown } from './mixdown.ts';
const SEC = 3, FROM = 1;
/** The engine alone, the turbo alone and the shots alone, in LUFS, while the car stands with this much throttle. */
export async function line(id: string, pedal: number, inside: boolean): Promise<{ engine: number; whistle: number; shots: number }> {
  const sim = await Sim.create(new TestGround(0, 0), { car: CAR_PHYSICS[id] }), c = sim.car, feed = new SoundFeed(), frames: Partial<SoundState>[] = [], shots: Voice[] = [], pick = new Picker(bank as Bank, (() => { let s = 5; return () => (s = (s * 48271) % 2147483647) / 2147483647; })()); c.reset(0, 0, 0); c.input.handbrake = 1; c.input.throttle = pedal;
  for (let i = 0; i < (SEC + FROM) / DT; i++) { sim.step(); feed.step(sim); const t = i * DT - FROM, e = feed.take(); if (t < 0) continue; frames.push({ ...feed.state(sim, inside), volume: 0.8 }); for (const q of e.clips) if (q.type === 'bang') for (const v of pick.bang(q.amount).voices) shots.push({ ...v, delay: v.delay + t, tone: inside ? Math.min(v.tone ?? 20000, 1900) : v.tone }); }
  const n = Math.floor(SR * SEC / 128), hear = (turbo: number) => { const y = new CarSynth(SR, VOICES[id]), L = new Float32Array(n * 128), R = new Float32Array(n * 128); y.set(defaultState()); for (let k = 0; k < n; k++) { const f = frames[Math.min(frames.length - 1, Math.floor(k * 128 / SR / DT))]; y.set({ ...f, turbo: f.turbo! * turbo }); y.render(L.subarray(k * 128, k * 128 + 128), R.subarray(k * 128, k * 128 + 128)); } return [L.slice(SR / 4), R.slice(SR / 4)]; };
  const a = hear(1), b = hear(0), m = shots.length && canRead ? mixdown(shots, SEC + 1.5, 0.8) : null; return { engine: loudness(b[0], b[1]), whistle: loudness(a[0].map((v, i) => v - b[0][i]), a[1].map((v, i) => v - b[1][i])), shots: m ? loudness(m[0], m[1]) : -99 };
}
it('S23 at the start line the engine leads: louder than whistle and shots, and it rises with the throttle', async () => {
  for (const id of Object.keys(CAR_PHYSICS)) for (const inside of [false, true]) { const half = await line(id, 0.5, inside), full = await line(id, 1, inside), at = `${id} ${inside ? 'cockpit' : 'outside'} ${JSON.stringify(full)}`; if (process.env.SHOW) console.log(id, inside, half, full); expect(full.engine - full.whistle, at).toBeGreaterThan(8); if (canRead) expect(full.engine - full.shots, at).toBeGreaterThan(4); expect(full.engine, at).toBeGreaterThan(half.engine + 0.5); expect(half.engine, at).toBeGreaterThan(-32); }
}, 60_000);
