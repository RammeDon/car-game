/** Short scenes for the sound tests. Each returns what the game would hand to the mixer, 60 times a second. */
import { AutoDriver } from '../../src/game/autodriver.ts';
import { type ClipEvent, SoundFeed } from '../../src/audio/feed.ts';
import type { SoundEvent, SoundState } from '../../src/audio/synth.ts';
import { DT, type Obstacle, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { loadStage } from '../physics/stagedrive.ts';
import { Passing } from '../../src/audio/passing.ts';
import { buildScatter } from '../../src/game/scatter.ts';
export interface Frame { state: Partial<SoundState>; synth: SoundEvent[]; clips: ClipEvent[] }
export interface Scene { frames: Frame[]; log: { t: number; e: ClipEvent; rpm: number; kmh: number }[] }

/** Rapier's clean-up can crash when finished worlds are collected while others run, so hold on to them. */
const keep: Sim[] = [];
async function run(sim: Sim, secs: number, inside: boolean, drive: (t: number) => void, beside: Passing | null = null): Promise<Scene> {
  keep.push(sim); const feed = new SoundFeed(); feed.passing = beside; const frames: Frame[] = [], log: Scene['log'] = [];
  for (let i = 0; i < secs / DT; i++) { const t = i * DT; drive(t); sim.step(); feed.step(sim); if (i % 2) { const e = feed.take(); for (const q of e.clips) log.push({ t: t - DT + q.at, e: q, rpm: sim.car.engine.rpm, kmh: sim.car.speed * 3.6 }); frames.push({ state: { ...feed.state(sim, inside), volume: 0.8 }, synth: e.synth, clips: e.clips }); } }
  return { frames, log };
}
let beside: Passing | undefined;
/** The scripted driver on the real stage, with the trees that stand beside it. */
export async function stage(from: number, secs: number, inside = false, pace = 0.92): Promise<Scene> {
  const st = loadStage(), sim = await Sim.create(st), c = sim.car, p = st.place(from, 0), bot = new AutoDriver(st, c, pace); c.reset(p.x, p.z, p.yaw, from > 60 ? 22 : 0, from > 60 ? 3 : 1); beside ??= new Passing(buildScatter(st).obstacles.filter(o => o.h > 2).map(o => ({ x: o.x, z: o.z, size: Math.min(1, 0.35 + o.r * 4) }))); return run(sim, secs, inside, () => bot.update(DT), beside);
}
/** Straight road: full throttle through the gears, lift at `lift` seconds, again after two more. */
export async function lift(secs = 7, at = 3.2, inside = false, v = 14): Promise<Scene> { const sim = await Sim.create(new TestGround(0, 1)), c = sim.car; c.reset(0, 0, 0, v, 2); return run(sim, secs, inside, t => { const q = t % (at + 2.2); c.input.throttle = q < at ? 1 : 0; }); }
/** Into a tree or rock at a given speed, off centre by `off` metres to the left. */
export async function crash(kmh: number, kind: 'tree' | 'rock' = 'tree', off = 0.4, inside = false): Promise<Scene> {
  const v = kmh / 3.6, z = 2.5 + v * 0.8, o: Obstacle = kind === 'tree' ? { x: off, y: -0.5, z, r: 0.17, h: 4 } : { x: off, y: -0.3, z, r: 0.3, h: 0.66 }, sim = await Sim.create(new TestGround(0, 1), { obstacles: [o] }), c = sim.car; c.reset(0, 0, 0, v, kmh > 60 ? 3 : kmh > 30 ? 2 : 1); return run(sim, 3.2, inside, t => { c.input.throttle = t < 0.8 && c.speed < v ? 0.35 : 0; c.input.brake = t > 1 ? 0.6 : 0; });
}
/** Off a 1 m ramp and back onto the gravel. */
export async function jump(kmh = 90, inside = false): Promise<Scene> {
  const ramp = (_x: number, z: number) => z < 20 ? 0 : z < 32 ? (z - 20) / 12 * 1.0 : 0, sim = await Sim.create(new TestGround(0, 1, ramp)), c = sim.car; c.reset(0, 0, 0, kmh / 3.6, 3); return run(sim, 4.2, inside, t => { c.input.throttle = t < 1.0 ? 0.6 : 0.15; });
}
