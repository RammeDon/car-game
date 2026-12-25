/**
 * What the screens show about each stage: route, heights, numbers and the times to beat, small enough to load at once.
 * Writes src/game/ui/cards.json. The medal times count for a whole group of cars. They are driven by the simulated player at three paces with one car of each group, see MEDALS, and brought
 * to the mean of its cars, which tools/stage/balance.ts has timed before.
 * tsx tools/stage/cards.ts          all stages, two at a time (about 40 minutes)
 * tsx tools/stage/cards.ts givre    one stage, kept in .cache/cards; then `join` to put them together
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { ALL_CARS } from '../../src/game/cars.ts';
import { type Direction, wayOf } from '../../src/game/course.ts';
import type { StageData } from '../../src/game/layout.ts';
import { Stage } from '../../src/game/stage.ts';
import { usualCar } from '../../src/game/setups.ts';
import { roadOf, STAGES } from '../../src/game/stages.ts';
import type { Card } from '../../src/game/ui/cards.ts';
import { DT, Sim } from '../../src/physics/sim.ts';

/** Pace of the simulated driver for bronze, silver and gold, and seconds added because it neither hesitates nor makes mistakes. */
const MEDALS = [{ pace: 0.62, slack: 1.10 }, { pace: 0.78, slack: 1.06 }, { pace: 0.93, slack: 1.03 }], P = 170;
/** The car that stands for its group. */ const LEAD: Record<string, string> = { Z: 'car30', X: 'car17', S: 'car2' };
const url = (s: string) => new URL(`../../${s}`, import.meta.url), part = (id: string) => url(`.cache/cards/${id}.json`), only = process.argv[2];
if (only && only !== 'join') {
  const s = STAGES.find(q => q.id === only)!, D = JSON.parse(readFileSync(url(`public/assets/stage/${s.file}`), 'utf8')) as StageData, a = D.startS, b = D.finishS, at = (i: number) => Math.round(a + (b - a) * i / (P - 1)), stage = new Stage(D);
  let climb = 0, fall = 0, run = 0, straight = 0; for (let i = a + 1; i <= b; i++) { climb += Math.max(0, D.y[i] - D.y[i - 1]); fall += Math.max(0, D.y[i - 1] - D.y[i]); run = Math.abs(D.curv[i]) < 1 / 700 ? run + 1 : 0; straight = Math.max(straight, run); }
  const T = JSON.parse(readFileSync(url('.cache/balance.json'), 'utf8')) as Record<string, number>, medals: Card['medals'] = {}; for (const dir of ['forward', 'back'] as Direction[]) for (const [group, id] of Object.entries(LEAD)) {
    const car = ALL_CARS.find(c => c.id === id)!, l: number[] = []; /* one that gets stuck does not count: again, a little slower */ for (const m of MEDALS) for (let pace = m.pace, home = false; !home; pace -= 0.02) { const way = wayOf(stage, dir), W = way.data, sim = await Sim.create(stage, { car: usualCar(car.physics, roadOf(s.id)) }), c = sim.car, p = way.place(W.startS, 0), bot = new AutoDriver(way, c, pace); c.reset(p.x, p.z, p.yaw, 0, 1); const r = { s: 0, d: 0, i: 0, dist: 0 }; let t = 0; while (t < 700) { bot.update(DT); sim.step(); t += DT; if (way.project(c.px, c.pz, r) && r.s >= W.finishS) { home = true; break; } if (bot.stuck) break; } sim.world.free(); if (home) l.push(t * m.slack); }
    const at = (c: string): number => T[`${s.id}/${dir}/${c}/0.93`], all = ALL_CARS.filter(c => c.group === group).map(c => at(c.id)).filter(t => t > 0), mates = all.filter(t => t < Math.min(...all) * 1.05) /* one that has spun says nothing about its group */, k = mates.reduce((a, b) => a + b, 0) / mates.length / at(id); medals[`${dir}/${group}`] = l.map(t => Math.ceil(t * k)); console.log(s.id, dir, group, medals[`${dir}/${group}`].join(' '), `(group against ${id}: ${k.toFixed(3)})`);
  }
  const N = D.notes, card: Card = { id: s.id, key: `${D.seed}-${D.length}`, km: +((b - a) / 1000).toFixed(1), corners: N.filter(n => n.dir).length, hairpins: N.filter(n => n.dir && n.grade === 0).length, jumps: N.filter(n => n.extra === 'jump' || n.extra === 'big').length, climb: Math.round(climb), fall: Math.round(fall), straight: Math.round(straight / 10) * 10, route: Array.from({ length: P }, (_, i) => [Math.round(D.x[at(i)]), Math.round(D.z[at(i)])]), heights: Array.from({ length: P }, (_, i) => +D.y[at(i)].toFixed(1)), medals };
  if (D.alps?.ice.some(v => v > 0)) { /* patches are smaller than a step: the widest of each step counts */ card.ice = Array.from({ length: P }, (_, i) => +Math.max(...D.alps!.ice.slice(at(Math.max(0, i - 0.5)), at(Math.min(P - 1, i + 0.5)) + 1)).toFixed(2)); card.snow = Array.from({ length: P }, (_, i) => +D.alps!.snow[at(i)].toFixed(2)); }
  mkdirSync(url('.cache/cards/'), { recursive: true }); writeFileSync(part(s.id), JSON.stringify(card));
} else {
  const left = only ? [] : STAGES.map(s => s.id), me = process.argv[1], work = async (): Promise<void> => { for (let id = left.shift(); id; id = left.shift()) await new Promise<void>((ok, no) => execFile(process.execPath, [...process.execArgv, me, id!], (e, out) => { console.log(out.trim()); if (e) no(e); else ok(); })); };
  await Promise.all([work(), work()]); writeFileSync(url('src/game/ui/cards.json'), JSON.stringify(STAGES.map(s => { if (!existsSync(part(s.id))) throw new Error(`${s.id} is missing`); return JSON.parse(readFileSync(part(s.id), 'utf8')); })));
}
