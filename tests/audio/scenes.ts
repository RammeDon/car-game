/** Short scenes for the sound tests. Each returns what the game would hand to the mixer, 60 times a second. */
import { AutoDriver } from '../../src/game/autodriver.ts';
import { type ClipEvent, SoundFeed } from '../../src/audio/feed.ts';
import type { SoundEvent, SoundState } from '../../src/audio/synth.ts';
import { DT, type Obstacle, Sim } from '../../src/physics/sim.ts';
import { usualCar } from '../../src/game/setups.ts';
import { pedalFor } from '../../src/physics/engine.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
import { KIND, TestGround } from '../../src/physics/surface.ts';
import { loadStage } from '../physics/stagedrive.ts';
import { Passing } from '../../src/audio/passing.ts';
import { buildScatter } from '../../src/game/scatter.ts';
export interface Frame { state: Partial<SoundState>; synth: SoundEvent[]; clips: ClipEvent[] }
export interface Scene { car?: string; frames: Frame[]; log: { t: number; e: ClipEvent; rpm: number; kmh: number }[] }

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
/** A blip, a standing start, full throttle through the gears and lift.
 * For the tyre check, use a rear-drive V8 to spin the tyres, then lock them. */
export async function streetPull(id: string, inside = false, lock = false): Promise<Scene> {
  const spec = usualCar(CAR_PHYSICS[id], 'tarmac');
  const sim = await Sim.create(new TestGround(KIND.asphalt, 0), { car: spec });
  const c = sim.car;
  c.reset(0, 0, 0);
  const scene = await run(sim, lock ? 9 : 12.2, inside, t => {
    c.input.throttle = lock ? (t > 0.35 && t < 4.96 ? 1 : 0)
      : t < 0.6 ? 0 : t < 1.37 ? 0.64 : t < 2.1 ? 0 : t < 3.12 ? pedalFor(spec.engine.launch, spec.engine) : t < 10.25 ? 1 : 0;
    c.input.steer = Math.max(-1, Math.min(1, (c.driftAngle * 1.4 - c.yawRate * 0.15 - c.yaw * 0.5) / c.p.maxSteer));
    c.input.handbrake = (lock ? t < 1.55 || t > 5.34 : t < 3.12) ? 1 : 0;
    c.input.brake = lock && t > 5.47 ? 1 : 0;
  });
  for (const [i, frame] of scene.frames.entries()) {
    frame.state.echo = 0.12;
    frame.state.volume = 0.8 * Math.min(1, i / 4, (scene.frames.length - 1 - i) / 16);
  }
  return { ...scene, car: id };
}

/** Standing still in neutral: the engine revved to the limiter and let go, then short blips with a half and a full pedal. */
export async function revs(inside = false): Promise<Scene> { const sim = await Sim.create(new TestGround(0, 0)), c = sim.car; c.autoShift = false; c.reset(0, 0, 0, 0, 1); return run(sim, 11, inside, t => { c.input.handbrake = 1; c.input.clutch = 1; c.input.throttle = t < 0.8 ? 0 : t < 2.4 ? 1 : t < 5.6 ? 0 : t < 6 ? 0.5 : t < 7 ? 0 : t < 7.35 ? 1 : t < 8.6 ? 0 : t < 8.9 ? 1 : 0; }); }
/** Into a tree or rock at a given speed, off centre by `off` metres to the left. */
export async function crash(kmh: number, kind: 'tree' | 'rock' = 'tree', off = 0.4, inside = false): Promise<Scene> {
  const v = kmh / 3.6, z = 2.5 + v * 0.8, o: Obstacle = kind === 'tree' ? { x: off, y: -0.5, z, r: 0.17, h: 4 } : { x: off, y: -0.3, z, r: 0.3, h: 0.66 }, sim = await Sim.create(new TestGround(0, 1), { obstacles: [o] }), c = sim.car; c.reset(0, 0, 0, v, kmh > 60 ? 3 : kmh > 30 ? 2 : 1); return run(sim, 3.2, inside, t => { c.input.throttle = t < 0.8 && c.speed < v ? 0.35 : 0; c.input.brake = t > 1 ? 0.6 : 0; });
}
/** Into a tree and then on full throttle against it. */
export async function lean(secs = 8, off = 0.1): Promise<Scene> { const sim = await Sim.create(new TestGround(0, 1), { obstacles: [{ x: off, y: -0.5, z: 9, r: 0.17, h: 4 }] }), c = sim.car; c.reset(0, 0, 0, 8, 1); return run(sim, secs, false, () => { c.input.throttle = 1; }); }
/** Off a 1 m ramp and back onto the gravel. */
export async function jump(kmh = 90, inside = false): Promise<Scene> {
  const ramp = (_x: number, z: number) => z < 20 ? 0 : z < 32 ? (z - 20) / 12 * 1.0 : 0, sim = await Sim.create(new TestGround(0, 1, ramp)), c = sim.car; c.reset(0, 0, 0, kmh / 3.6, 3); return run(sim, 4.2, inside, t => { c.input.throttle = t < 1.0 ? 0.6 : 0.15; });
}
/** For listening: every kind of hit, light, medium and hard, with pauses, over a quiet engine. `same`: one crash eight times in a row instead. */
export async function hits(same = false, inside = false): Promise<Scene> {
  type Hit = Extract<ClipEvent, { type: 'hit' }>; const h = (kind: Hit['kind'], speeds: number[], graze = 0.1, pace = 16, wait = 3.2) => speeds.map((speed, i) => ({ e: { at: 0, type: 'hit', kind, speed, side: i % 2 ? 0.6 : -0.6, graze, pace } as Hit, wait: speed < 2 ? wait * 0.6 : wait }));
  const list = same ? h('tree', Array(8).fill(9)) : [...h('tree', [1, 4, 13]), ...h('sapling', [0.6, 1.3, 2.4], 0.1, 24, 2.2), ...h('rock', [1, 4, 11]), ...h('ground', [1.2, 4, 10], 0.6), ...h('tree', [0.8, 3.5], 0.8, 25), ...h('rock', [0.8, 3.5], 0.8, 25), ...h('land', [1.2, 3, 5.5, 9], 0), ...h('bottom', [1.5], 0)];
  const frames: Frame[] = [], log: Scene['log'] = []; let t = 0, next = 1, k = 0; const state = { rpm: 2300, load: 0.12, throttle: 0.1, turbo: 0.15, speed: 6, loose: 0.3, volume: 0.8, inside: inside ? 1 : 0 };
  while (k < list.length || t < next + 1) { const clips: ClipEvent[] = []; if (k < list.length && t >= next) { clips.push(list[k].e); log.push({ t, e: list[k].e, rpm: 2300, kmh: 0 }); next = t + list[k++].wait; } frames.push({ state, synth: [], clips }); t += 1 / 60; } return { frames, log };
}
/** At speed through a row of small trees and into a big one. */
export async function thicket(kmh = 75, inside = false): Promise<Scene> { const v = kmh / 3.6, o: Obstacle[] = [0, 1, 2, 3, 4].map(i => ({ x: (i * 0.37) % 1.1 - 0.5, y: 0, z: 22 + i * 7 + (i % 2) * 2, r: 0.03 + 0.01 * (i % 3), h: 2 + (i * 0.7) % 2.4, id: i + 1 })); o.push({ x: 0.35, y: -0.5, z: 78, r: 0.17, h: 4 }); const sim = await Sim.create(new TestGround(0, 1), { obstacles: o }), c = sim.car; c.reset(0, 0, 0, v, 3); return run(sim, 7, inside, t => { c.input.throttle = t < 3 ? 0.7 : 0; sim.snaps.length = 0; }); }
