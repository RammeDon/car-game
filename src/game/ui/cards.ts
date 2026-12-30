import { carOf } from '../cars.ts';
import data from './cards.json';
import circuits from './circuits.json';
/** Made by tools/stage/cards.ts. `key` finds the stored times of a stage, `medals` are seconds for bronze, silver and gold, by direction and group of cars. `ice` and `snow`: share of the road along the way. */
export interface Card { id: string; key: string; km: number; corners: number; hairpins: number; jumps: number; climb: number; fall: number; straight: number; route: [number, number][]; heights: number[]; ice?: number[]; snow?: number[]; medals: Record<string, number[]> }
export const CARDS = data as unknown as Card[];
export const CIRCUIT_CARDS = circuits as unknown as Card[];
export const ROAD_CARDS = [...CARDS, ...CIRCUIT_CARDS];
export const cardOf = (id: string): Card => ROAD_CARDS.find(c => c.id === id) ?? CARDS[0];
export const MEDALS = ['bronze', 'silver', 'gold'] as const;
/** The times to beat: every group has its own, so a small car can win gold too. */
export const goals = (c: Card, dir: string, car: string): number[] => c.medals[`${dir}/${carOf(car).group}`];
/** The best medal a time earns, or null. */
export function medal(goal: number[], time: number): typeof MEDALS[number] | null {
  // Older saves accumulated fractional seconds at 120 Hz, sometimes just above an exact tie.
  const t = time - 1e-7;
  return time <= 0 ? null : t <= goal[2] ? 'gold' : t <= goal[1] ? 'silver' : t <= goal[0] ? 'bronze' : null;
}
/** The times to beat on the two tarmac stages until every car got street tyres for them. */
const BEFORE: Record<string, Card['medals']> = {givre: {'forward/Z': [273, 242, 221], 'forward/X': [265, 234, 214], 'forward/S': [256, 226, 206], 'back/Z': [278, 242, 219], 'back/X': [272, 237, 214], 'back/S': [265, 230, 207]}, kazemori: {'forward/Z': [284, 247, 223], 'forward/X': [279, 243, 219], 'forward/S': [272, 236, 212], 'back/Z': [284, 250, 226], 'back/X': [276, 242, 220], 'back/S': [267, 234, 212]}};
/** The medal of a run in the lists. One from before knows nothing of tyres: it keeps what it has won then. */
export const won = (c: Card, dir: string, car: string, run: { total: number; tyres?: string }): typeof MEDALS[number] | null => medal(run.tyres ? goals(c, dir, car) : BEFORE[c.id]?.[`${dir}/${carOf(car).group}`] ?? goals(c, dir, car), run.total);
