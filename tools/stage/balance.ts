/**
 * How long the simulated driver takes with every car on every stage, both ways: the basis for the classes. Within a class the totals should lie
 * within 2 %, and between the classes there should be a clear step.
 * Every car has the setup and the tyres it brings to that road by itself.
 * tsx tools/stage/balance.ts [cars, comma separated] [pace] [processes] [stages, comma separated]     prints a table, keeps the times in .cache/balance.json
 */
import { fork } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { type Direction, wayOf } from '../../src/game/course.ts';
import { Stage } from '../../src/game/stage.ts';
import { usualCar } from '../../src/game/setups.ts';
import { roadOf, STAGES } from '../../src/game/stages.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';

const url = (s: string) => new URL(`../../${s}`, import.meta.url), CLASS: Record<string, string[]> = { Z: ['car41', 'car30', 'car6', 'car33', 'car38'], X: ['car17', 'car63', 'car8', 'car12', 'car57'], S: ['car2', 'car10', 'car21', 'car3', 'car52'] };
interface Job { car: string; stage: string; dir: Direction; pace: number }
if (process.argv[2] === 'work') {
  const kept = new Map<string, Stage>(); process.on('message', async (j: Job) => {
    let st = kept.get(j.stage); if (!st) kept.set(j.stage, st = new Stage(JSON.parse(readFileSync(url(`public/assets/stage/${STAGES.find(s => s.id === j.stage)!.file}`), 'utf8'))));
    const way = wayOf(st, j.dir), W = way.data, sim = await Sim.create(st, { car: usualCar(CAR_PHYSICS[j.car], roadOf(j.stage)) }), c = sim.car, p = way.place(W.startS, 0), bot = new AutoDriver(way, c, j.pace), r = { s: 0, d: 0, i: 0, dist: 0 }; c.reset(p.x, p.z, p.yaw, 0, 1); let t = 0, off = 0, slide = 0, top = 0, home = false;
    while (t < 500) { bot.update(DT); sim.step(); t += DT; off = Math.max(off, bot.offRoad); slide = Math.max(slide, c.speed > 6 ? Math.abs(c.driftAngle) * 57.3 : 0); top = Math.max(top, c.speed * 3.6); if (way.project(c.px, c.pz, r) && r.s >= W.finishS) { home = true; break; } if (bot.stuck) break; }
    sim.world.free(); process.send!({ ...j, t: home ? t : 0, off, slide, top, at: r.s });
  });
} else {
  const cars = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : Object.values(CLASS).flat(), pace = Number(process.argv[3] ?? 0.93), n = Number(process.argv[4] ?? 2), only = process.argv[5]?.split(','), file = url('.cache/balance.json'), T: Record<string, number> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const jobs: Job[] = STAGES.filter(s => !only || only.includes(s.id)).flatMap(s => (['forward', 'back'] as Direction[]).flatMap(dir => cars.map(car => ({ car, stage: s.id, dir, pace })))); let open = jobs.length;
  await new Promise<void>(done => { for (let i = 0; i < n; i++) { const w = fork(new URL(import.meta.url), ['work'], { execArgv: process.execArgv }), next = () => { const j = jobs.shift(); if (j) w.send(j); else w.disconnect(); }; w.on('message', (m: Job & { t: number; off: number; slide: number; top: number; at: number }) => { T[`${m.stage}/${m.dir}/${m.car}/${pace}`] = +m.t.toFixed(2); if (!m.t || m.off > 2.5 || m.slide > 60) console.log(m.car, m.stage, m.dir, m.t ? '' : `NOT HOME, stuck at ${m.at.toFixed(0)}`, `off ${m.off.toFixed(1)} m, slide ${m.slide.toFixed(0)}°, top ${m.top.toFixed(0)}`); if (--open === 0) done(); next(); }); next(); } });
  writeFileSync(file, JSON.stringify(T)); const ways = STAGES.filter(s => !only || only.includes(s.id)).flatMap(s => ['forward', 'back'].map(d => `${s.id}/${d}`));
  console.log(' '.repeat(8), ...ways.map(w => w.replace('forward', '>').replace('back', '<').padStart(9)), '    total');
  for (const [k, L] of Object.entries(CLASS)) { const S = L.map(c => ways.reduce((a, w) => a + (T[`${w}/${c}/${pace}`] || NaN), 0)), best = Math.min(...S.filter(Number.isFinite)); L.forEach((c, i) => console.log(k, c.padEnd(6), ...ways.map(w => String(T[`${w}/${c}/${pace}`]?.toFixed(1) ?? '-').padStart(9)), S[i].toFixed(0).padStart(9), `+${((S[i] / best - 1) * 100).toFixed(1)} %`)); }
}
