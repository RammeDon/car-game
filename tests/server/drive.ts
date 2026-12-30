import { readFileSync } from 'node:fs';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { wayOf, type Direction } from '../../src/game/course.ts';
import { solidEdges } from '../../src/game/edges.ts';
import { barriers } from '../../src/game/paddock.ts';
import { Limits } from '../../src/game/limits.ts';
import { runKey } from '../../src/game/run.ts';
import { Sectors } from '../../src/game/sectors.ts';
import { usualCar } from '../../src/game/setups.ts';
import { Stage } from '../../src/game/stage.ts';
import { roadOf, stageOf } from '../../src/game/stages.ts';
import { Recorder, type Run } from '../../src/game/telemetry.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';

/** Record a full run with the selected car, default setup, and course limits. */
export async function driveRoute(id: string, dir: Direction, car: string): Promise<Run> {
  const stage = new Stage(JSON.parse(readFileSync('public/assets/stage/' + stageOf(id).file, 'utf8')));
  const way = wayOf(stage, dir), { startS, finishS } = way.data, p = way.place(startS, 0);
  const key = runKey(`${stage.data.seed}-${stage.data.length}`, dir, car);
  const sim = await Sim.create(stage, { car: usualCar(CAR_PHYSICS[car], roadOf(id)), obstacles: stage.data.circuit ? barriers(stage) : solidEdges(stage) });
  try {
    const bot = new AutoDriver(way, sim.car, 0.85), limits = new Limits(way), rec = new Recorder();
    const sectors = new Sectors(startS, finishS, key, null);
    sim.car.reset(p.x, p.z, p.yaw, 0, 1);
    limits.reset(startS);
    let ticks = 0;
    while (limits.here < finishS && ticks * DT < 500) {
      bot.update(DT);
      sim.step();
      const verdict = limits.update(sim.car, DT);
      if (verdict !== 'ok' && verdict !== 'warn') throw new Error(verdict);
      rec.step(sim, ticks * DT, limits.here, 0);
      sectors.update(limits.here, ++ticks * DT);
    }
    if (limits.here < finishS) throw new Error('Did not finish');
    return rec.finish({ stage: id, dir, car, key, night: false, sectors: sectors.done,
      total: ticks * DT, penalty: 0, at: Date.now(), version: 1, event: 'single' });
  } finally { sim.world.free(); }
}
