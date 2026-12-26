import { aimFor, cost, HIGH, levelFor, LEVELS, ROOM, type Speed, THINKS, thought } from './graphics.ts';
import type { Stage } from './stage.ts';

type Land = Stage['land'];
/** A landscape by day or by night: the dark has no sun and no sunbeams, but lamps with shadows of their own. */
export type Place = Land | `${Land} night`;
/** Work of a picture in each landscape against the first forest, from docs/performance.md. Only until it has been measured on this computer. */
const LAND: Record<Land, number> = { forest: 1, touge: 0.9, hellas: 0.62, midvinter: 0.55, alps: 0.62 };
const against = (p: Place): number => LAND[p.split(' ')[0] as Land] * (p.endsWith('night') ? 1.13 : 1);
/** Milliseconds a point takes on the card that counts as 1 in hardware.ts. Worked out from the goal of the audit, 144 pictures at 2560 x 1440 with 70 % of that card. Never measured there, therefore only a first guess. */
const POINT = 0.032;
/** The car park against the forest on `high`, card and processor. Measured on the software card, see docs/graphics.md. */
export const HALL = { card: 0.22, processor: 1.6 };
/** What a round of the game needs beside drawing: physics, sound, clock and dial. As a factor, until a drive has shown the whole of it. */
export const BESIDE = 1.3;
interface Kept { version: number; machine: string; /** How it is known: from the name of the card, from the car park, from the road. */ from: 'name' | 'hall' | 'road'; speed: Speed; lands: Partial<Record<Place, Speed>>; at: number }
const KEY = 'gravel-graphics', VERSION = 1;

/** What is known about the speed of this computer. Kept in the browser, and forgotten when there is another graphics card in it. */
export class Knowledge {
  private k: Kept | null = null;
  constructor(private store: Pick<Storage, 'getItem' | 'setItem'> | null) {
    const valid = (s?: Speed) => !!s && Number.isFinite(s.point) && s.point > 0 && Number.isFinite(s.processor) && s.processor > 0;
    try {
      const k = JSON.parse(store?.getItem(KEY) ?? 'null') as Kept | null;
      if (k?.version !== VERSION || !valid(k.speed)) return;
      const lands = Object.fromEntries(Object.entries(k.lands ?? {}).filter(([, speed]) => valid(speed)));
      this.k = { ...k, lands };
    } catch { /* then it is found out again */ }
  }
  private save(): void { try { this.store?.setItem(KEY, JSON.stringify(this.k)); } catch { /* until the page is closed */ } }
  /** Has this computer been measured already? */ knows(machine: string): boolean { return this.k?.machine === machine && this.k.from !== 'name'; }
  get from(): Kept['from'] | null { return this.k?.from ?? null; } get when(): number { return this.k?.at ?? 0; }
  /** First of all from the name of the card. `processor`: milliseconds for a picture on `high`. */
  guess(machine: string, power: number, threads: number): void { this.k = { version: VERSION, machine, from: 'name', speed: { point: POINT / power, processor: threads && threads < 5 ? 9 : 6 }, lands: {}, at: Date.now() }; this.save(); }
  /** Measured in the car park with settings that cost `points` on the road. The name of a card says how much stronger it is where many trees stand, which the car park cannot show, so a known one counts for a quarter. */
  hall(card: number, processor: number, points: number, named: boolean): void { const k = this.k!, seen = card / HALL.card / points, point = named ? seen ** 0.75 * k.speed.point ** 0.25 : seen; k.speed = { point, processor: processor * HALL.processor }; k.from = 'hall'; k.lands = {}; k.at = Date.now(); this.save(); }
  /** Measured on the road. */
  road(land: Place, s: Speed): void { const k = this.k!; k.lands[land] = s; k.speed = { point: s.point / against(land), processor: s.processor }; k.from = 'road'; k.at = Date.now(); this.save(); }
  /** What a whole drive has shown. It counts for half, for no two drives are the same. `hard`: card and processor were really at work. One that has little to do slows its clocks down and takes longer for the same, which says nothing: then only good news counts. */
  learn(land: Place, s: Speed, hard = { card: true, processor: true }): void { const was = this.k?.lands[land]; if (!this.k || !was) return; s = { point: hard.card ? s.point : Math.min(s.point, was.point), processor: hard.processor ? s.processor : Math.min(s.processor, was.processor) }; const near = (a: number, b: number): number => a * Math.max(0.5, Math.min(2, b / a)) ** 0.5; this.k.lands[land] = { point: near(was.point, s.point), processor: near(was.processor, s.processor) }; this.save(); }
  measured(land: Place): boolean { return !!this.k?.lands[land]; }
  speed(land: Place = 'forest'): Speed { const k = this.k; if (!k) return { point: POINT / 0.3, processor: 8 }; return k.lands[land] ?? { point: k.speed.point * against(land), processor: k.speed.processor }; }
}

export interface Wish { screen: { w: number; h: number }; refresh: number; /** See gAim, gBeat, gCard. */ rate: string; beat: number; card: number; own: Record<string, string> }
/** The level this computer can hold there. */
export const bestLevel = (s: Speed, w: Wish): number => levelFor(s, { screen: w.screen, aim: aimFor(w.refresh, w.rate, w.beat), card: w.card, own: w.own });
/**
 * Finds the best level by trying: measure one, work out from that which one should fit, try that. Prices are only roughly right for a given card, so the first answer is not trusted.
 * `measure` gives milliseconds of card and processor for a level. Stops after `tries`, or when it says so by returning null (time is up).
 */
export async function fit(start: number, w: Wish, measure: (level: number) => Promise<{ card: number; processor: number } | null>, tries = 4): Promise<{ level: number; speed: Speed } | null> {
  const room = aimFor(w.refresh, w.rate, w.beat) * 1000, seen = new Map<number, boolean>(), slow = new Map<number, 'card' | 'processor'>(); let level = start, speed: Speed | null = null, best = -1;
  for (let i = 0; i < tries; i++) {
    const m = await measure(level); if (!m) break; const v = { ...LEVELS[level].set, ...w.own }; speed = { point: m.card / cost(v, w.screen), processor: m.processor / thought(v) }; const fits = m.card <= room * w.card && m.processor <= room * 0.88; seen.set(level, fits); if (!fits) slow.set(level, m.card > room * w.card ? 'card' : 'processor'); if (fits) best = Math.max(best, level);
    let next = bestLevel(speed, w); if (!fits && next >= level) next = level - 1; /* the prices say yes, the clock says no */ const no = Math.min(...[...seen].filter(([, ok]) => !ok).map(([l]) => l), LEVELS.length); next = Math.max(0, Math.min(next, no - 1)); if (seen.has(next)) { level = next; break; } if (fits && next <= level) break; level = next;
  }
  // What is kept is the speed, and from that the next visit has to come to the same level: the one that was tried, not one that is only slightly better by the prices
  if (speed && best >= 0) { const v = (l: number): Record<string, string> => ({ ...LEVELS[l].set, ...w.own }), P = (l: number): number => room * w.card * ROOM / cost(v(l), w.screen), T = (l: number): number => room * THINKS / thought(v(l)), up = slow.get(best + 1); speed = { point: Math.min(speed.point, P(best) * 0.9999), processor: Math.min(speed.processor, T(best) * 0.9999) }; if (up === 'card') speed.point = Math.max(speed.point, P(best + 1) * 1.0001); }
  return speed ? { level: best >= 0 ? best /* only what has been seen to fit */ : level, speed } : null;
}
export { HIGH };
