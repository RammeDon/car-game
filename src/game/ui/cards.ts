import { carOf } from '../cars.ts';
import data from './cards.json';
/** Made by tools/stage/cards.ts. `key` finds the stored times of a stage, `medals` are seconds for bronze, silver and gold, by direction and group of cars. `ice` and `snow`: share of the road along the way. */
export interface Card { id: string; key: string; km: number; corners: number; hairpins: number; jumps: number; climb: number; fall: number; straight: number; route: [number, number][]; heights: number[]; ice?: number[]; snow?: number[]; medals: Record<string, number[]> }
export const CARDS = data as unknown as Card[];
export const cardOf = (id: string): Card => CARDS.find(c => c.id === id) ?? CARDS[0];
export const MEDALS = ['bronze', 'silver', 'gold'] as const;
/** The times to beat: every group has its own, so a small car can win gold too. */
export const goals = (c: Card, dir: string, car: string): number[] => c.medals[`${dir}/${carOf(car).group}`];
/** The best medal a time earns, or null. */
export const medal = (goal: number[], time: number): typeof MEDALS[number] | null => time <= 0 ? null : time <= goal[2] ? 'gold' : time <= goal[1] ? 'silver' : time <= goal[0] ? 'bronze' : null;
