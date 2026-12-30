/** Number 17 drives exactly as it did when these numbers were written: guards against changes nobody wanted. */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { Control } from '../../src/game/control.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { Stage } from '../../src/game/stage.ts';
const keep: Sim[] = [], load = (f: string) => new Stage(JSON.parse(readFileSync(`public/assets/stage/${f}`, 'utf8')));
const state = (s: Sim) => { const c = s.car; return [c.px, c.py, c.pz, c.vx, c.vy, c.vz, c.wy, c.engine.rpm, c.engine.charge, c.gear].map(v => +v.toFixed(4)); };
async function lap(file: string, from: number, secs: number): Promise<number[]> { const st = load(file), sim = await Sim.create(st), c = sim.car, p = st.place(from, 0), b = new AutoDriver(st, c, 0.92); keep.push(sim); c.reset(p.x, p.z, p.yaw); for (let i = 0; i < secs / DT; i++) { b.update(DT); sim.step(); } return state(sim); }
/** Slalom, handbrake turn, gear changes by hand, braking, a tree and a jump, through the player's controls. */
async function play(): Promise<number[]> {
  const sim = await Sim.create(new TestGround(1, 1, (_x, z) => z > 60 && z < 72 ? (z - 60) / 12 * 0.8 : 0), { obstacles: [{ x: 1.0, y: -0.5, z: 118, r: 0.17, h: 4 }] }), c = sim.car, k = new Control(), raw = { left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: true, steer: 0, throttle: 0, brake: 0 }; keep.push(sim); c.reset(0, 0, 0, 0, 1);
  for (let i = 0; i < 16 / DT; i++) { const t = i * DT; raw.throttle = t < 7 ? 1 : t < 9 ? 0 : 0.6; raw.brake = t > 7.5 && t < 9 ? 0.8 : 0; raw.steer = t < 2 ? 0 : 0.35 * Math.sin(t * 1.7); raw.handbrake = t > 11 && t < 11.7 ? 1 : 0; k.update(c, raw, DT); sim.step(); } return state(sim);
}
// Written with WRITE=1 in round 7, when engine braking, the calmer gearbox and digging wheels were wanted changes. The two stages again when wheels stopped finding the road a metre off half way between two metres (`project` in stage.ts)
const FILE = 'tests/physics/unchanged.json', WAS = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, number[]>, check = (k: string, v: number[]) => { if (process.env.WRITE) { const all = JSON.parse(readFileSync(FILE, 'utf8')); all[k] = v; writeFileSync(FILE, JSON.stringify(all) + '\n'); } else expect(v).toEqual(WAS[k]); };
it('N1 the first stage', async () => { check('forest', await lap('stage.json', 45, 40)); }, 60_000);
it('N2 the fast stage', async () => { check('fast', await lap('fast.json', 45, 40)); }, 60_000);
it('N3 by hand, with a jump, a tree and the handbrake', async () => { check('play', await play()); }, 60_000);
