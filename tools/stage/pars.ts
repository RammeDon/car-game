/**
 * What the rivals' times rest on: how long every car takes on every stage, both ways, and how the time is spread over the four sectors. Writes src/game/career/pars.json.
 * The times are those of tools/stage/balance.ts (run it before, for all stages); one car of the middle group drives every road once more for the sectors.
 * tsx tools/stage/pars.ts [processes]
 */
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { CARS } from '../../src/game/cars.ts';
import { type Direction, wayOf } from '../../src/game/course.ts';
import { SECTORS } from '../../src/game/sectors.ts';
import { usualCar } from '../../src/game/setups.ts';
import { Stage } from '../../src/game/stage.ts';
import { roadOf, STAGES, stageOf } from '../../src/game/stages.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';

const url = (s: string) => new URL(`../../${s}`, import.meta.url), DIRS: Direction[] = ['forward', 'back'];
if (process.argv[2] === 'work') process.on('message', async (id: string) => {
  const st = new Stage(JSON.parse(readFileSync(url(`public/assets/stage/${stageOf(id).file}`), 'utf8'))), out: number[][] = []; for (const dir of DIRS) {
    const way = wayOf(st, dir), W = way.data, sim = await Sim.create(st, { car: usualCar(CAR_PHYSICS.car17, roadOf(id)) }), c = sim.car, p = way.place(W.startS, 0), bot = new AutoDriver(way, c, 0.86), r = { s: 0, d: 0, i: 0, dist: 0 }, at: number[] = []; c.reset(p.x, p.z, p.yaw, 0, 1); let t = 0;
    while (at.length < SECTORS && t < 600) { bot.update(DT); sim.step(); t += DT; if (way.project(c.px, c.pz, r) && r.s >= W.startS + (W.finishS - W.startS) * (at.length + 1) / SECTORS) at.push(t); } sim.world.free(); if (at.length < SECTORS) throw new Error(`${id} ${dir}: not home`); out.push(at.slice(0, -1).map(v => +(v / t).toFixed(4)));
  } process.send!({ id, out });
}); else {
  const T = JSON.parse(readFileSync(url('.cache/balance.json'), 'utf8')) as Record<string, number>, left = STAGES.map(s => s.id), at: Record<string, number[][]> = {}; let open = left.length;
  await new Promise<void>((done, fail) => { for (let i = 0; i < Number(process.argv[2] ?? 2); i++) { const w = fork(new URL(import.meta.url), ['work'], { execArgv: process.execArgv }), next = () => { const id = left.shift(); if (id) w.send(id); else w.disconnect(); }; w.on('message', (m: { id: string; out: number[][] }) => { at[m.id] = m.out; if (--open === 0) done(); next(); }); w.on('exit', c => { if (c) fail(new Error('a drive failed')); }); next(); } });
  // A car that did not get home, or spun on the way, counts as the mean of the others in its group, and is told
  const times = (id: string, dir: Direction): number[] => CARS.map(c => { const all = CARS.filter(q => q.group === c.group).map(q => T[`${id}/${dir}/${q.id}/0.93`]).filter(v => v > 0), l = all.filter(v => v < Math.min(...all) * 1.05), t = T[`${id}/${dir}/${c.id}/0.93`]; if (!l.length) throw new Error(`${id} ${dir}: run balance.ts first`); if (l.includes(t)) return t; console.log(`${c.id} on ${id} ${dir}: ${t ? 'has spun' : 'not home'}, mean of its group`); return l.reduce((a, b) => a + b, 0) / l.length; }).map(v => +v.toFixed(1));
  writeFileSync(url('src/game/career/pars.json'), `{\n${STAGES.map(s => `${JSON.stringify(s.id)}:${JSON.stringify([...DIRS.map(d => times(s.id, d)), ...at[s.id]])}`).join(',\n')}\n}\n`); console.log(`${STAGES.length} stages`);
}
