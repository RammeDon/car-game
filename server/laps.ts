import { promisify } from 'node:util';
import { inflateRaw } from 'node:zlib';
import { carOf } from '../src/game/cars.ts';
import { runKey } from '../src/game/run.ts';
import { plain, USUAL } from '../src/game/setups.ts';
import { roadOf } from '../src/game/stages.ts';
import { RATE, type Run, unpack } from '../src/game/telemetry.ts';
import { clean, READY, same } from '../src/game/tuning.ts';
import { cardOf } from '../src/game/ui/cards.ts';

/** A finished run as it goes into the table. */
export interface Lap { key: string; stage: string; dir: 'forward' | 'back'; car: string; night: boolean; tune: 'default' | 'own'; setup: string | null; tyres: 'rally' | 'street'; mode: 'single' | 'career'; total: number; penalty: number; sectors: number[]; at: number }
/** The recording does not show the run it claims to be. */
export class Refused extends Error {}
const refuse = (why: string): never => { throw new Refused(why); };
/** A packed run is about 100 kB, half an hour of driving less than a megabyte. */
export const MOST_BYTES = 1_000_000;
const inflate = promisify(inflateRaw);
const ms = (seconds: number): number => Math.round(seconds * 1000);

/** Default is every setup that comes with the car, whichever tyres are on it. Judged by its values, not by its name. */
export const tuneOf = (tune: unknown): 'default' | 'own' => { const t = { ...clean(tune), tyres: 0 }; return READY.some(r => same(t, { ...r.tune, tyres: 0 })) ? 'default' : 'own'; };

/**
 * Reads a lap out of its recording. Nothing is taken from the browser's word alone: the car has to have driven the whole road, in the time it says.
 * This keeps out wrong and invented numbers. It cannot keep out somebody who changes the game itself: for that the server would have to drive the run again.
 */
export async function readLap(bytes: Uint8Array, now = Date.now()): Promise<Lap> {
  if (bytes.length < 8 || bytes.length > MOST_BYTES) refuse('size');
  let run: Run;
  try {
    // A small file can unpack to something huge. Look at the size before the real reader takes it
    const head = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
    await inflate(bytes.subarray(4 + head), { maxOutputLength: 6_000_000 });
    run = await unpack(bytes);
  } catch { return refuse('not a recording'); }
  const { info, n, data: D } = run, card = cardOf(info.stage), clock = info.total - info.penalty, road = roadOf(info.stage);
  if (info.key !== runKey(card.key, info.dir, info.car)) refuse('another version of this road');
  if (info.penalty % 10 !== 0 || clock <= 0) refuse('penalty');
  if (info.sectors.length !== 4 || Math.abs(info.sectors.reduce((a, b) => a + b, 0) - info.total) > 0.02) refuse('sectors');
  if (Math.abs(n - clock * RATE) > 4) refuse('length of the recording');
  // The qualifying drives behind the gold medals are close to what the cars can do at all
  if (clock < card.medals[`${info.dir}/${carOf(info.car).group}`][2] * 0.75) refuse('faster than the car');
  let paid = 0; const jumps = info.penalty / 10; let back = 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(D.x[i] + D.z[i] + D.s[i] + D.penalty[i])) refuse('numbers');
    if (D.penalty[i] < paid) refuse('penalty'); paid = D.penalty[i];
    // 6 m in a twentieth of a second are 430 km/h. Farther only when the car is put back on the road, and that is paid for
    if (i && Math.hypot(D.x[i] - D.x[i - 1], D.z[i] - D.z[i - 1]) > 6) back++;
  }
  // The last picture may be a moment older than the finish, so it may know of one return less
  if (paid > info.penalty + 0.5 || info.penalty - paid > 10.5 || back > jumps) refuse('jumps');
  // Along the whole road, in order. 170 points of it are known
  const route = info.dir === 'back' ? [...card.route].reverse() : card.route; let from = 0;
  for (let k = 0; k < route.length; k += 3) {
    const [x, z] = route[k]; let i = from; while (i < n && Math.hypot(D.x[i] - x, D.z[i] - z) > 45) i++;
    if (i < n) from = i; else if (k > 8 && k < route.length - 9) refuse('not the whole road'); // the way back starts and ends a little elsewhere
  }
  const tune = info.setup ? clean(info.setup.tune) : READY.find(r => r.id === USUAL[road])!.tune, how = tuneOf(tune);
  return {
    key: info.key, stage: info.stage, dir: info.dir, car: info.car, night: info.night, tune: how, setup: how === 'own' ? plain(typeof info.setup?.name === 'string' ? info.setup.name : '') || null : null, tyres: tune.tyres ? 'street' : 'rally', mode: info.event === 'career' ? 'career' : 'single',
    total: ms(info.total), penalty: ms(info.penalty), sectors: info.sectors.map(ms), at: Math.max(Date.UTC(2020, 0), Math.min(now, Math.floor(info.at))),
  };
}
