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
export type Level = 'easy' | 'medium' | 'hard';
/** `best` and `last`: where the quickest and the slowest of the field drive, between two medals. 0 is gold, 1 silver, 2 bronze, below 0 quicker than gold: -1 would be the time of the machine without any allowance for being human, see PERFECT. `again`: fresh starts per weekend, null for as many as one likes. */
export interface Grade { id: Level; name: string; best: number; last: number; again: number | null; say: string }
export const LEVELS: Grade[] = [
  { id: 'easy', name: 'Easy', best: 1.10, last: 2.05, again: null, say: 'A bronze time brings you into the field, a silver one to the front of it. Start a stage again as often as you like.' },
  { id: 'medium', name: 'Medium', best: 0.12, last: 1.10, again: 3, say: 'Silver is not enough any more: the front of the field drives gold. Three fresh starts for each rally.' },
  { id: 'hard', name: 'Hard', best: -1.45, last: 0.30, again: 1, say: 'A gold time is not worth a single point here. Who wants to win needs a perfect run, four times in a row. One fresh start for each rally.' },
];
export const gradeOf = (l: string): Grade => LEVELS.find(q => q.id === l) ?? LEVELS[1];
/** What a gold time has on top of the one the machine has driven: it neither hesitates nor makes mistakes. */ const PERFECT = 1.03;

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
/** Seconds of a driver of this class at a point between the medals. */
function goal(stage: string, dir: Direction, group: string, x: number): number {
  const [bronze, silver, gold] = cardOf(stage).medals[`${dir}/${group}`]; return x < 0 ? gold * (1 + x * (1 - 1 / PERFECT)) : x < 1 ? gold + (silver - gold) * x : silver + (bronze - silver) * Math.min(1.6, x - 1);
}
function drive(d: Driver, o: Occasion): Drive {
  const L = gradeOf(o.level), car = carFor(d.brand, o.group), P = par(o.stage, o.dir), land = stageOf(o.stage).land, mates = CARS.map((c, i) => c.group === o.group ? P.times[i] : 0).filter(t => t > 0), mean = mates.reduce((a, b) => a + b, 0) / mates.length, mine = P.times[CARS.findIndex(c => c.id === car)] || mean;
  // The year, the weekend, the day, and the four sectors each have their say. Half of what a car is better or worse on a road counts: whoever drives it all year drives around its faults
  const W = rng(mix(o.weekend ?? o.seed, word(d.id), 11)), R = rng(mix(o.seed, word(d.id), word(o.stage), o.dir === 'back' ? 3 : 5, o.night ? 13 : 17)), form = bell(rng(mix(o.year ?? o.seed, word(d.id), 23))) * 0.0038 + bell(W) * (0.0022 + d.wild * 0.5) + bell(R) * d.wild * 0.75, k = (1 + Math.max(-0.04, Math.min(0.04, mine / mean - 1)) * 0.5) * (1 + (d.likes?.[land] ?? 0) + (o.night ? 0.008 + (d.night ?? 0) : 0) + form), total = goal(o.stage, o.dir, o.group, L.best + (L.last - L.best) * d.pace) * k;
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
