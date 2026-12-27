/**
 * Replay qualifying.json in the game physics. Run from the repository root.
 * node --import tsx tools/stage/qualify.ts [stage,...] [--write]
 * Add --circuits for the separate collection of timed laps.
 * To try other lines and speeds, change the corresponding recipes before running.
 * Only --write replaces times, and only after every requested run qualifies.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CARS, STREET_CARS } from '../../src/game/cars.ts';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { type Direction, wayOf } from '../../src/game/course.ts';
import { Limits } from '../../src/game/limits.ts';
import { archLegs } from '../../src/game/roadworld.ts';
import { buildScatter } from '../../src/game/scatter.ts';
import { usualCar } from '../../src/game/setups.ts';
import { Stage, type Way } from '../../src/game/stage.ts';
import { CIRCUITS, STAGES, roadOf } from '../../src/game/stages.ts';
import { pedalFor } from '../../src/physics/engine.ts';
import { DT, type Obstacle, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';

export interface Recipe {
  car: string;
  pace: number;
  /** Fraction of the normal corner cut. Zero follows the centerline. */
  line: number;
  /** Metres along the road where a crest or a tight bend needs an earlier lift. */
  lift?: number[];
}

export function loadRoad(file: string) {
  const ground = new Stage(JSON.parse(readFileSync('public/assets/stage/' + file, 'utf8')));
  return { ground, scenery: buildScatter(ground).obstacles };
}

export async function qualify(id: string, dir: Direction, { car, pace, line, lift }: Recipe, ground: Stage, scenery: Obstacle[]) {
  const road = wayOf(ground, dir);
  // Only the driver sees the different racing line. The ruts, ice and grip stay in place.
  const way: Way = line === 1 ? road : Object.assign(Object.create(road), { line: Float32Array.from(road.line, d => d * line) });
  const { startS, finishS } = way.data, p = way.place(startS, 0);
  const obstacles = way.data.circuit ? scenery : [...scenery, ...archLegs(way, ground.land === 'alps')];
  const sim = await Sim.create(ground, { obstacles, car: usualCar(CAR_PHYSICS[car], roadOf(id)) });
  try {
    const c = sim.car, bot = new AutoDriver(way, c, pace), limits = new Limits(way);
    if (lift?.length) {
      const safe = new AutoDriver(way, c, 0.94).target;
      for (let i = 0; i < bot.target.length; i++) {
        const distance = Math.min(...lift.map(s => Math.abs(i - (s - 45))));
        const blend = Math.min(1, Math.max(0, (200 - distance) / 100));
        bot.target[i] += (safe[i] - bot.target[i]) * blend;
      }
    }
    c.reset(p.x, p.z, p.yaw, 0, 1);
    limits.reset(startS);
    c.input.handbrake = 1;
    c.input.throttle = pedalFor(c.engine.p.launch, c.engine.p);
    for (let i = 0; i < 480; i++) sim.step();
    let ticks = 0, reason = '', off = 0, drift = 0;
    while (limits.here < finishS && !reason) {
      bot.update(DT);
      sim.step();
      ticks++;
      const verdict = limits.update(c, DT);
      off = Math.max(off, limits.edge);
      if (c.speed > 6) drift = Math.max(drift, Math.abs(c.driftAngle) * 180 / Math.PI);
      const hit = sim.lastImpact;
      if (!Number.isFinite(c.px + limits.here + drift) || ticks * DT > 500 || bot.stuck) reason = 'invalid';
      else if (verdict !== 'ok') reason = verdict;
      else if (drift > 55 || off > 2.5 || c.U[1] < 0.6) reason = 'lost control';
      else if (sim.felled.size || (hit && hit.kind !== 'ground' && hit.kind !== 'snow' && hit.speed > 2)) reason = 'impact';
    }
    return { ticks, reason, s: Math.round(limits.here), off, drift };
  } finally {
    sim.world.free();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const circuits = process.argv.includes('--circuits');
  const roads = circuits ? CIRCUITS : STAGES, fleet = circuits ? STREET_CARS : CARS;
  const file = new URL(circuits ? './circuitQualifying.json' : './qualifying.json', import.meta.url);
  const runs: Record<string, Recipe & { ticks: number }> = JSON.parse(readFileSync(file, 'utf8'));
  const selected = process.argv.slice(2).find(a => !a.startsWith('--'))?.split(',') ?? roads.map(s => s.id);
  const write = process.argv.includes('--write');
  for (const id of selected) {
    const stage = roads.find(s => s.id === id);
    if (!stage) throw new Error('Unknown stage ' + id);
    const { ground, scenery } = loadRoad(stage.file);
    for (const dir of ['forward', 'back'] as const) for (const group of ['Z', 'X', 'S']) {
      const key = `${id}/${dir}/${group}`, run = runs[key];
      if (!run || !fleet.some(c => c.id === run.car && c.group === group)) throw new Error(key + ' has the wrong car');
      const result = await qualify(id, dir, run, ground, scenery);
      console.log(key, result);
      if (result.reason || (!write && run.ticks !== result.ticks)) process.exitCode = 1;
      run.ticks = result.ticks;
    }
  }
  if (write && !process.exitCode) {
    const rows = Object.entries(runs).map(([key, run]) => `  ${JSON.stringify(key)}: ${JSON.stringify(run)}`);
    writeFileSync(file, '{\n' + rows.join(',\n') + '\n}\n');
  }
}
