import type { Direction } from './course.ts';

/** What is driven: which stage, which way round, with which car, by day or by night. */
export interface Choice { stage: string; dir: Direction; car: string; night: boolean }
/**
 * Under which name times and ghosts of a run are kept: stage, direction and car each count, night does not. The first car going forwards
 * keeps the name from before there was any choice, and with it all times driven so far.
 */
export const runKey = (stageKey: string, dir: Direction, car: string): string => dir === 'forward' && car === 'car17' ? stageKey : `${stageKey}/${dir}/${car}`;

/** Round the entire time first so 59.999 seconds carries into the next minute. */
export function clock(seconds: number): string {
  const ticks = Math.round(seconds * 100);
  return `${Math.floor(ticks / 6000)}:${(ticks % 6000 / 100).toFixed(2).padStart(5, '0')}`;
}
