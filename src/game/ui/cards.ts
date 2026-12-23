import data from './cards.json';
/** Made by tools/stage/cards.ts. `key` finds the stored times of a stage, `medals` are seconds for bronze, silver and gold. */
export interface Card { id: string; key: string; km: number; corners: number; jumps: number; climb: number; straight: number; route: [number, number][]; heights: number[]; medals: number[]; top: number }
export const CARDS = data as unknown as Card[];
export const cardOf = (id: string): Card => CARDS.find(c => c.id === id) ?? CARDS[0];
export const MEDALS = ['bronze', 'silver', 'gold'] as const;
/** The best medal a time earns, or null. */
export const medal = (c: Card, time: number): typeof MEDALS[number] | null => time <= 0 ? null : time <= c.medals[2] ? 'gold' : time <= c.medals[1] ? 'silver' : time <= c.medals[0] ? 'bronze' : null;
