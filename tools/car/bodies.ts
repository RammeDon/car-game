/**
 * Where the new cars can touch the ground and other things, taken from the measurements that come with each 3D model. Writes src/physics/bodies.json.
 * Cars without a model keep the stand-in from fleet.ts. Complains when a model and the driving data disagree about axles, tyres or height.
 * tsx tools/car/bodies.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { FLEET } from '../../src/physics/fleet.ts';

const url = (s: string) => new URL(`../../${s}`, import.meta.url), out: Record<string, unknown> = {}; let bad = 0;
const points = (l: number[][]): number[][] => l.map(p => p.map(v => +v.toFixed(3)));
for (const [id, car] of Object.entries(FLEET)) {
  const f = url(`public/assets/car/${id}.json`); if (!existsSync(f)) { console.log(id, 'no model yet'); continue; }
  const m = JSON.parse(readFileSync(f, 'utf8')) as Record<string, number> & Record<'touch' | 'lower' | 'cabin', number[][]>, v = car.vehicle, off = (what: string, a: number, b: number, most: number) => { if (Math.abs(a - b) > most) { bad++; console.log(`${id}: ${what} ${a} in the model, ${b} in the driving data`); } };
  off('wheelbase', m.wheelbase, v.wheelbase, 0.005); off('front track', m.trackF, v.trackF, 0.005); off('rear track', m.trackR, v.trackR, 0.005); off('tyre radius', m.tyreRadius, v.tyreRadius, 0.002);
  if (!(m.touch?.length >= 12 && m.lower?.length >= 8 && m.cabin?.length >= 6)) { bad++; console.log(`${id}: too few points of the body`); continue; }
  // A sump guard hangs a little lower on some models. For the ride it counts from 19 cm, as with the first three cars, or it would scrape in every hollow
  const low = Math.min(...m.touch.map(p => p[1])); if (low < 0.15 || low > 0.30) { bad++; console.log(`${id}: lowest point ${low} m above the road`); } for (const p of m.touch) p[1] = Math.max(0.19, p[1]);
  out[id] = { touch: points(m.touch), lower: points(m.lower), cabin: points(m.cabin) }; console.log(id, m.touch.length, 'points, lowest', low);
}
writeFileSync(url('src/physics/bodies.json'), JSON.stringify(out) + '\n'); process.exit(bad ? 1 : 0);
