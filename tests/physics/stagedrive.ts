import { readFileSync } from 'node:fs';
import { AutoDriver, KeyboardBot, PadBot, SkilledBot } from '../../src/game/autodriver.ts';
import type { Aids } from '../../src/game/aids.ts';
import { Control } from '../../src/game/control.ts';
import { wayOf } from '../../src/game/course.ts';
import { solidEdges } from '../../src/game/edges.ts';
import { Limits } from '../../src/game/limits.ts';
import { Stage } from '../../src/game/stage.ts';
import { usualCar } from '../../src/game/setups.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';

export type StageName = 'stage' | 'fast' | 'givre' | 'neiges' | 'kazemori' | 'xerolithia' | 'midvinter';
export const loadStage = (name: StageName = (process.env.STAGE as StageName) || 'stage') => new Stage(JSON.parse(readFileSync(`public/assets/stage/${name}.json`, 'utf8')));

export async function drive(kind: 'ideal' | 'keyboard' | 'pad' | 'skilled', pace: number, limit = 420, trace = false, tune: Partial<Control['tune']> = {}, lead?: number, aids?: Partial<Aids>) {
  const ground = loadStage(), stage = wayOf(ground, process.env.DIR === 'back' ? 'back' : 'forward'), sim = await Sim.create(ground, { obstacles: solidEdges(ground), car: process.env.STREET ? usualCar(CAR_PHYSICS[process.env.CAR ?? 'car17'], 'tarmac') : CAR_PHYSICS[process.env.CAR ?? 'car17'] }), car = sim.car;
  const p = stage.place(stage.data.startS, 0); car.reset(p.x, p.z, p.yaw);
  const ctl = new Control(); Object.assign(ctl.tune, tune); const bot = kind === 'ideal' ? new AutoDriver(stage, car, pace) : kind === 'pad' ? new PadBot(stage, car, pace) : kind === 'skilled' ? new SkilledBot(stage, car, pace, a => ctl.handsFor(car, a)) : new KeyboardBot(stage, car, pace, () => ctl.intent);
  if (aids) Object.assign(ctl.aids, aids);
  if (lead !== undefined && bot instanceof KeyboardBot) bot.lead = lead;
  let t = 0, maxOff = 0, offTime = 0, maxDrift = 0, air = 0, top = 0, spins = 0, nan = false, resets = 0, slideTime = 0; const log: string[] = []; let spun = false; const limits = new Limits(stage); limits.reset(stage.data.startS); let sent = 0, warned = 0;
  while (t < limit && bot.s < stage.data.finishS) {
    bot.update(DT);
    if (bot instanceof KeyboardBot) ctl.update(car, { left: +bot.left, right: +bot.right, up: +bot.up, down: +bot.down, handbrake: 0, analogue: false, steer: 0, throttle: 0, brake: 0 }, DT);
    if (bot instanceof PadBot || bot instanceof SkilledBot) ctl.update(car, { left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: true, steer: bot.steer, throttle: bot.throttle, brake: bot.brake }, DT);
    sim.step(); t += DT;
    if (!Number.isFinite(car.px + car.vy + car.wy)) { nan = true; break; }
    const verdict = limits.update(car, DT); if (verdict === 'warn') warned += DT; else if (verdict !== 'ok') { sent++; log.push(`${verdict} s=${bot.s.toFixed(0)}`); const q = stage.place(Math.max(stage.data.startS, limits.s - 4), 0); car.reset(q.x, q.z, q.yaw, 0, 1); limits.reset(limits.s - 4); if (sent > 12) break; }
    const dr = Math.abs(car.driftAngle) * 57.3;
    if (bot.offRoad > maxOff) maxOff = bot.offRoad; if (bot.offRoad > 1) offTime += DT; maxDrift = Math.max(maxDrift, dr); top = Math.max(top, car.speed * 3.6); if (dr > 8) slideTime += DT;
    if (car.wheels.every(w => !w.contact)) air += DT;
    if (dr > 95 && !spun) { spins++; spun = true; log.push(`spin s=${bot.s.toFixed(0)}`); } if (dr < 30) spun = false;
    if (trace && Math.round(t / DT) % 240 === 0) log.push(`t${t.toFixed(0)} s${bot.s.toFixed(0)} v${(car.speed * 3.6).toFixed(0)} drift${(car.driftAngle * 57.3).toFixed(0)} off${bot.offRoad.toFixed(1)} g${car.gear} r${car.engine.rpm.toFixed(0)}`);
    if (bot.stuck || bot.offRoad > 25 || car.U[1] < 0.2) { resets++; log.push(`reset s=${bot.s.toFixed(0)} off=${bot.offRoad.toFixed(1)}`); if (resets > 12) break; const q = stage.place(bot.s, 0); car.reset(q.x, q.z, q.yaw, 6, 1); limits.reset(bot.s); }
  }
  return { finished: bot.s >= stage.data.finishS, time: t, avg: (bot.s - stage.data.startS) / t * 3.6, top, maxOff, offTime, maxDrift, slideShare: slideTime / t, air, spins, resets, /** Sent back by the game's own stage limit, and seconds with the warning on. */ sent, warned, nan, s: bot.s, end: [car.px, car.pz], log };
}
if (process.argv[1]?.endsWith('stagedrive.ts')) {
  const [k, p, tr] = [process.argv[2] as 'ideal', Number(process.argv[3] ?? 1), process.argv[4]];
  const r = await drive(k, p, 420, !!tr); const { log, ...o } = r; console.log(k, p, JSON.stringify(o, (_k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v)); console.log(log.slice(0, tr ? 200 : 12).join('\n'));
}
