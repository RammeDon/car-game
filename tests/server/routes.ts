/** Run with npm run test:routes [-- --circuits]. No accounts or database needed. */
import { readLap } from '../../server/laps.ts';
import { CIRCUITS, STAGES } from '../../src/game/stages.ts';
import { pack } from '../../src/game/telemetry.ts';
import { driveRoute } from './drive.ts';

const tracks = process.argv.includes('--circuits');
const entries = tracks ? [['forward', 'car70'], ['back', 'car72']] as const : [['forward', 'car17'], ['back', 'car52']] as const;
for (const { id } of tracks ? CIRCUITS : STAGES) {
  for (const [dir, car] of entries) {
    try {
      const lap = await readLap(await pack(await driveRoute(id, dir, car)));
      console.log(id, dir, car, lap.total, 'ms');
    } catch (e) {
      console.error(id, dir, car, e);
      process.exitCode = 1;
    }
  }
}
