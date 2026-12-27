/** Slow release check. Send real simulated drives through the same codec and checks as uploads.
 * Run with npm run test:routes. Does not use accounts or write to a database. */
import { readFileSync } from 'node:fs';
import { readLap } from '../../server/laps.ts';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { wayOf } from '../../src/game/course.ts';
import { solidEdges } from '../../src/game/edges.ts';
import { Limits } from '../../src/game/limits.ts';
import { runKey } from '../../src/game/run.ts';
import { Sectors } from '../../src/game/sectors.ts';
import { usualCar } from '../../src/game/setups.ts';
import { Stage } from '../../src/game/stage.ts';
import { roadOf, STAGES } from '../../src/game/stages.ts';
import { pack, Recorder } from '../../src/game/telemetry.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';

for (const { id, file } of STAGES) {
  const stage = new Stage(JSON.parse(readFileSync('public/assets/stage/' + file, 'utf8')));
  for (const [dir, car] of [['forward', 'car17'], ['back', 'car52']] as const) {
    const way = wayOf(stage, dir), { startS, finishS } = way.data, p = way.place(startS, 0);
    const key = runKey(`${stage.data.seed}-${stage.data.length}`, dir, car);
    const sim = await Sim.create(stage, { car: usualCar(CAR_PHYSICS[car], roadOf(id)), obstacles: solidEdges(stage) });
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
      const run = rec.finish({ stage: id, dir, car, key, night: false, sectors: sectors.done,
        total: ticks * DT, penalty: 0, at: Date.now(), version: 1, event: 'single' });
      const lap = await readLap(await pack(run));
      console.log(id, dir, car, lap.total, 'ms');
    } catch (e) {
      console.error(id, dir, car, e);
      process.exitCode = 1;
    } finally { sim.world.free(); }
  }
}
