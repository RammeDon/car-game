import { cardOf } from '../game/ui/cards.ts';
import { CIRCUITS, RALLIES } from '../game/stages.ts';
import type { gameStorage } from '../game/storage.ts';
import { bend, Course, drawCourse, type Leg } from './course.ts';
import { type Kept, Ledger, lots, type Meet, type Trap, traps } from './events.ts';
import { type Net, type Road, weave } from './net.ts';
import { GARAGES, spot } from './plan.ts';

const RALLY = RALLIES.flatMap(r => r.stages.map(s => s.id)), RING = CIRCUITS.map(c => c.id);
/** The garages: their number, their name and where they are. */
export const DENS = GARAGES.map((g, id) => { const [x, z] = spot(g.at); return { id, name: g.name, x, z }; });
/** How fast a good street car can come past a place, in m/s, after the longest run-up without a tight bend on either side of it. */
export function reach(net: Net, r: Road, s: number): number {
  let best = 0; for (const back of [false, true]) {
    let leg: Leg = { road: r.id, back }, room = 0, at = back ? r.len - s : s, tight = 0; for (let k = 0; k < 6 && room < 700; k++) {
      const q = net.roads[leg.road], dir = leg.back ? 1 : -1; let i = Math.min(q.n - 1, Math.max(0, Math.round((leg.back ? q.len - at : at) / q.step))), ok = true; for (; i + dir >= 0 && i + dir < q.n; i += dir) { const j = i + dir * Math.min(4, dir > 0 ? q.n - 1 - i : i), turn = Math.abs(Math.atan2(Math.sin(q.hd[j] - q.hd[i]), Math.cos(q.hd[j] - q.hd[i]))) / Math.max(1, Math.abs(j - i) * q.step); if (turn > 1 / 90) { ok = false; break; } tight = Math.max(tight, turn); room += q.step; } if (!ok) break;
      const here = leg; let next: Leg | null = null, m = 0.22; for (const e of net.nodes[leg.back ? q.b : q.a].ends) { if (e.road === here.road) continue; const g: Leg = { road: e.road, back: !e.end }, b = bend(net, g, here); if (b < m) { m = b; next = g; } } if (!next) break; leg = next; at = net.roads[leg.road].len;
    }
    let v = 12; for (let d = 0; d < Math.min(room, 700); d += 10) v += 10 * Math.max(0.15, Math.min(5.2, 118 / v) - 0.00050 * v * v) / v; best = Math.max(best, Math.min(v, tight > 0 ? Math.sqrt(9.6 / tight) : 99));
  } return best;
}
/** What hangs on the map for two numbers drawn by lot. Takes a second or two, so in the game a worker does it. */
export function hang(net: Net, seed: number, trapSeed: number): { meets: Meet[]; traps: Trap[] } {
  const meets = lots(net, seed, (s0, want, near) => { const c = drawCourse(net, s0, { ...want, near }), g = c.legs[0], r = net.roads[g.road], s = g.back ? r.len - 24 : 24, i = Math.min(r.n - 1, Math.round(s / r.step)); return { road: r.id, s, x: r.x[i], y: r.y[i], z: r.z[i], near, metres: Math.round(c.finish - c.start) }; }, { rally: RALLY, circuit: RING }, DENS);
  for (const m of meets) if (m.venue === 'circuit' && m.kind === 'race') m.laps = cardOf(m.stage!).km < 3.3 ? 2 : 1; // about three minutes, as in the streets
  return { meets, traps: traps(net, trapSeed, (r, s) => reach(net, r, s)) };
}
/** The course of a street event, the same every time. */
export const courseOf = (net: Net, m: Meet): Course => drawCourse(net, m.seed, { ...m.course!, near: m.near });

type Work = (seed: number, trapSeed: number) => Promise<{ meets: Meet[]; traps: Trap[] }>;
/** The plan of the city with everything that hangs on it now. The garage reads it as well, so it knows nothing about houses or pictures. */
export class Book {
  readonly net: Net = weave(); readonly ledger: Ledger; meets: Meet[] = []; traps: Trap[] = []; private of = ''; private busy: { of: string; done: Promise<void> } | null = null;
  constructor(store: Pick<ReturnType<typeof gameStorage>, 'getItem' | 'setItem'> | null, private work: Work = async (a, b) => hang(this.net, a, b), luck?: () => number) { this.ledger = new Ledger(store, luck); }
  get now(): Kept { return this.ledger.now; }
  private get want(): string { return `${this.now.seed}/${this.now.trapSeed}`; }
  /** Whether what hangs there is what the save says. */ get ready(): boolean { return this.of === this.want; }
  /** Brings the events and cameras of the save. Ask as often as you like. */
  turn(): Promise<void> {
    const of = this.want; if (this.of === of) return Promise.resolve(); if (this.busy?.of === of) return this.busy.done;
    const done = this.work(this.now.seed, this.now.trapSeed).then(q => { if (of !== this.want) return this.turn(); this.meets = q.meets; this.traps = q.traps; this.of = of; return undefined; }).finally(() => { if (this.busy?.of === of) this.busy = null; }); this.busy = { of, done }; return done;
  }
  /** Another player, or another save. */ load(): Promise<void> { this.ledger.load(); return this.turn(); }
  get stars(): number { return this.now.stars.reduce((a, b) => a + b, 0); } get won(): number { return this.now.won.filter(Boolean).length; }
}
