import { rng } from '../layout.ts';
import type { Direction } from '../course.ts';
import { CARS } from '../cars.ts';
import { stageOf } from '../stages.ts';
import { cardOf } from '../ui/cards.ts';
import { type Driver, driverOf, rivalsOf } from './drivers.ts';
import PARS from './pars.json';

/**
 * The times of the other nineteen. Nobody drives them while the player drives: they are worked out before the start, from what the simulation needs with each car on each road (`pars.json`, made by
 * tools/stage/pars.ts), what the difficulty asks for, and what kind of driver somebody is. They depend on nothing the player does, so there is no field that waits, and none that runs away.
 */
export type Level = 'easy' | 'medium' | 'hard' | 'extreme';
/** best and last are fractions over gold at each end of the grid.
 * variation bounds the effect of car and form for the front runners. */
export interface Grade { id: Level; name: string; best: number; last: number; variation: number; again: number | null; say: string }
export const LEVELS: Grade[] = [
  { id: 'easy', name: 'Easy', best: 0.097, last: 0.235, variation: 0.022, again: null, say: 'A bronze time puts you in contention. Aim for silver to win. Start again as often as you like.' },
  { id: 'medium', name: 'Medium', best: 0.052, last: 0.158, variation: 0.016, again: 3, say: 'The leaders usually beat silver. Three fresh starts per rally.' },
  { id: 'hard', name: 'Hard', best: 0.016, last: 0.106, variation: 0.010, again: 1, say: 'A near-perfect run can win the stage. Gold puts you ahead. One fresh start per rally.' },
  { id: 'extreme', name: 'Extreme', best: -0.001, last: 0.057, variation: 0.0035, again: 1, say: 'The leaders can beat gold. Fight for every tenth through all four stages. One fresh start per rally.' },
];
export const gradeOf = (l: string): Grade => LEVELS.find(q => q.id === l) ?? LEVELS[1];

/** Per stage, forward and back: seconds of all cars in the order of the menu, and which share of them is over at the end of the first three sectors. */
type Par = [forward: number[], back: number[], forwardAt: number[], backAt: number[]];
const par = (stage: string, dir: Direction): { times: number[]; at: number[] } => { const p = (PARS as unknown as Record<string, Par>)[stage]; return dir === 'back' ? { times: p[1], at: p[3] } : { times: p[0], at: p[2] }; };
/** The car of a maker in a group. */
export const carFor = (brand: string, group: string): string => CARS.find(c => c.brand.id === brand && c.group === group)!.id;
/** One driver on one stage. `at`: time on the clock at the end of each of the four sectors, in seconds; the last one is the result. */
export interface Drive { driver: string; car: string; at: number[] }
/** What the times are made for. `seed`: another one, another day. */
export interface Occasion { stage: string; dir: Direction; night: boolean; group: string; level: Level; /** The maker the player drives for: its junior stays at home. */ brand: string; /** Who drives, if that was settled before: a season keeps its people. */ crew?: string[]; seed: number; /** Which weekend and which year it is part of: whoever has a good one has it on all their stages. */ weekend?: number; year?: number }

const mix = (...n: number[]): number => n.reduce((h, v) => Math.imul(h ^ (v | 0), 0x9e3779b1) ^ (h >>> 15), 0x51ab) >>> 0;
const word = (t: string): number => { let h = 7; for (let i = 0; i < t.length; i++) h = Math.imul(h, 31) + t.charCodeAt(i) | 0; return h; };
/** A number from a bell curve of width 1, never further out than 2.5. */
const bell = (R: () => number): number => Math.max(-2.5, Math.min(2.5, Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.28318 * R())));
function drive(d: Driver, o: Occasion): Drive {
  const L = gradeOf(o.level), car = carFor(d.brand, o.group), P = par(o.stage, o.dir), land = stageOf(o.stage).land;
  const mates = CARS.map((c, i) => c.group === o.group ? P.times[i] : 0).filter(t => t > 0);
  const mean = mates.reduce((a, b) => a + b, 0) / mates.length, mine = P.times[CARS.findIndex(c => c.id === car)] || mean;
  const W = rng(mix(o.weekend ?? o.seed, word(d.id), 11));
  const R = rng(mix(o.seed, word(d.id), word(o.stage), o.dir === 'back' ? 3 : 5, o.night ? 13 : 17));
  const form = bell(rng(mix(o.year ?? o.seed, word(d.id), 23))) * 0.0038 + bell(W) * (0.0055 + d.wild * 0.9) + bell(R) * d.wild * 0.9;
  const conditions = (mine / mean - 1) * 0.5 + (d.likes?.[land] ?? 0) + (o.night ? 0.008 + (d.night ?? 0) : 0) + form;
  // Faster drivers are more consistent. Diminishing returns keep even a perfect
  // combination of car, surface and form within reach of the qualifying drive.
  const variation = (L.variation + d.pace * 0.02) * Math.tanh(conditions / 0.016);
  const gold = cardOf(o.stage).medals[`${o.dir}/${o.group}`][2];
  const total = gold * (1 + L.best + (L.last - L.best) * d.pace + variation);
  const share = [...P.at, 1].map((v, i, l) => v - (i ? l[i - 1] : 0)).map(v => v * (1 + bell(R) * 0.006)), sum = share.reduce((a, b) => a + b, 0), parts = share.map(v => v / sum * total);
  // A spin, a stalled engine, a wheel in the ditch: more often for the wild ones, and where it is slippery or dark
  const risk = 0.012 + d.wild * 5 + (land === 'midvinter' || land === 'alps' ? 0.012 : 0) + (o.night ? 0.012 : 0); if (R() < risk) parts[Math.floor(R() * 4)] += 3 + 17 * R() ** 2; else R();
  let t = 0; return { driver: d.id, car, at: parts.map(p => Math.round((t += p) * 1000) / 1000) };
}
/** What the others have driven, quickest first. */
export const fieldOf = (o: Occasion): Drive[] => (o.crew ? o.crew.map(id => driverOf(id)!) : rivalsOf(o.brand)).map(d => drive(d, o)).sort((a, b) => a.at[3] - b.at[3]);
/** For a single stage: the same people drive the same times every time, so that one can climb the same table again. */
export const single = (stage: string, dir: Direction, night: boolean, car: string, level: Level): Drive[] => { const c = CARS.find(q => q.id === car)!; return fieldOf({ stage, dir, night, group: c.group, level, brand: c.brand.id, seed: word(level) }); };
/** Which place a time takes among others, 1 for the first. Who is level shares the better place. */
export const rankOf = (time: number, others: readonly number[]): number => 1 + others.filter(t => t < time).length;
export const nth = (n: number): string => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
