import { rng } from '../game/layout.ts';
import type { Net, Road } from './net.ts';
import { type P2, quarterAt } from './plan.ts';
import type { Den } from './blocks.ts';
import type { Taste } from './course.ts';

export type Kind = 'checkpoint' | 'time' | 'race' | 'drift';
export type Venue = 'street' | 'circuit' | 'rally';
/** One event on the map. Street events begin where their sign stands; for a circuit or a rally stage one leaves the city and comes back to the sign. */
export interface Meet { id: number; kind: Kind; venue: Venue; name: string; /** The place of its sign: a road and metres along it. */ road: number; s: number; x: number; y: number; z: number; /** What the course is drawn from. */ seed: number; course?: { length: [number, number]; loop: boolean; laps?: number; taste?: Taste }; /** Where the course was looked for. */ near?: P2; /** Metres to drive, for a street event. */ metres?: number; stage?: string; back?: boolean; /** Rounds on a circuit. */ laps?: number; /** 0 easy to 1 hard. */ hard: number }
export interface Trap { id: number; road: number; s: number; x: number; y: number; z: number; yaw: number; side: 1 | -1; name: string; /** km/h for one, two and three stars. */ limit: [number, number, number] }
export const MEETS = 10, TRAPS = 10;

const WORDS: Record<Kind, string[]> = {
  checkpoint: ['Last Train', 'Beat the Clock', 'Tollbooth Run', 'Green Wave', 'Midnight Dash', 'No Red Lights'], time: ['Clean Sheet', 'Against the Clock', 'One Clean Run', 'Solo Run'],
  race: ['Street Race', 'Four on the Grid', 'Under the Rails', 'Neon Sprint', 'Outrun', 'Grudge Race'], drift: ['Sideways', 'Smoke Show', 'Drift Trial', 'Tail Out', 'Rubber Tax'],
};
const pick = <T>(R: () => number, a: readonly T[]): T => a[Math.floor(R() * a.length) % a.length];
/** Where a street course drawn from this event begins. The course itself is drawn by whoever has the net. */
export type Draw = (seed: number, want: NonNullable<Meet['course']>, near: P2) => { road: number; s: number; x: number; y: number; z: number; near?: P2; metres?: number };

/** Ten events, drawn by lot: at least one of every kind, spread over the city. The same seed gives the same ten. */
export function lots(net: Net, seed: number, draw: Draw, stages: { rally: string[]; circuit: string[] }, away: readonly { x: number; z: number }[] = []): Meet[] {
  const R = rng(seed ^ 0x5eed), kinds: Kind[] = ['checkpoint', 'time', 'race', 'drift']; while (kinds.length < MEETS) { const k = pick(R, ['checkpoint', 'time', 'time', 'race', 'race', 'drift'] as const); if (kinds.filter(q => q === k).length < 4) kinds.push(k); } for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  const out: Meet[] = [], used = new Set<string>(), venues: Record<Kind, Venue[]> = { checkpoint: ['street'], time: ['rally', 'street', 'circuit'], race: ['street', 'street', 'circuit'], drift: ['street', 'circuit'] }, turn: Record<Kind, number> = { checkpoint: 0, time: Math.floor(R() * 3), race: Math.floor(R() * 3), drift: Math.floor(R() * 2) }, words = new Map<Kind, string[]>();
  // Where to look is chosen first, for drawing a course takes a while
  const streets = net.roads.filter(r => !r.up && r.kind !== 'lane' && r.len > 90), apart = (x: number, z: number): number => Math.min(...out.map(q => Math.hypot(q.x - x, q.z - z)), ...away.map(q => Math.hypot(q.x - x, q.z - z) * 2.4), 1e6);
  const roomy = (): Road[] => { for (const m of [520, 430, 360, 300, 200]) { const l = streets.filter(r => apart(r.x[r.n >> 1], r.z[r.n >> 1]) > m); if (l.length > 4) return l; } return streets; };
  kinds.forEach((kind, id) => {
    const venue = venues[kind][turn[kind]++ % venues[kind].length], w = words.get(kind)?.length ? words.get(kind)! : WORDS[kind].slice().sort(() => R() - 0.5), name = w.shift()!, hard = R(); words.set(kind, w); let best = null as Meet | null, room = -1;
    for (let k = 0; k < 8 && room < 300 || !best && k < 60; k++) {
      const s0 = Math.floor(R() * 1e9), base = { id, kind, venue, name, seed: s0, hard }; let m: Meet;
      if (venue === 'street') { const loop = kind === 'race' ? R() < 0.5 : kind === 'time' && R() < 0.35, taste = k > 3 ? 'any' as const : kind === 'drift' ? pick(R, ['any', 'touge', 'street'] as const) : pick(R, ['any', 'express', 'any', 'touge', 'street'] as const), course: Meet['course'] = kind === 'checkpoint' ? { length: [3300, 5200], loop: false, taste } : kind === 'drift' ? { length: [1000, 1900], loop: false, taste } : loop ? { length: [1150, 2100], loop: true, laps: kind === 'race' ? 2 : 1, taste: 'any' } : { length: [1900, 3300], loop: false, taste }; const at = pick(R, roomy()); try { m = { ...base, course, ...draw(s0, course, [at.x[at.n >> 1], at.z[at.n >> 1]]) }; } catch { continue; } }
      else { const all = stages[venue].filter(q => !used.has(q)), stage = pick(R, all.length ? all : stages[venue]), r = pick(R, roomy()), i = Math.floor(r.n * (0.35 + R() * 0.3)); m = { ...base, stage, back: R() < 0.3, laps: kind === 'race' ? 2 : 1, road: r.id, s: i * r.step, x: r.x[i], y: r.y[i], z: r.z[i] }; }
      const d = apart(m.x, m.z); if (d > room) { room = d; best = m; }
    } if (!best) throw new Error('no place for an event'); if (best.stage) used.add(best.stage); out.push(best);
  }); return out;
}
/** Ten speed cameras. `top`: how fast a car can be there, in m/s, whichever way it comes. */
export function traps(net: Net, seed: number, top: (r: Road, s: number) => number): Trap[] {
  const R = rng(seed ^ 0xca3e7a), out: Trap[] = [], roads = net.roads.filter(r => r.len > 80 && r.kind !== 'ramp');
  for (let gap = 420, tries = 0; out.length < TRAPS; tries++) { if (tries % 60 === 59) gap *= 0.8; const r = pick(R, roads), s = r.len * (0.3 + R() * 0.4), i = Math.min(r.n - 1, Math.round(s / r.step)); if (out.some(q => Math.hypot(q.x - r.x[i], q.z - r.z[i]) < gap)) continue; const v = top(r, s) * 3.6 * 0.93; if (v < 70) continue; const three = Math.round(v / 5) * 5, side = R() < 0.5 ? 1 : -1; out.push({ id: out.length, road: r.id, s, x: r.x[i], y: r.y[i], z: r.z[i], yaw: r.hd[i], side, name: r.name, limit: [Math.round(three * 0.66 / 5) * 5, Math.round(three * 0.83 / 5) * 5, three] }); }
  return out;
}
export const starsFor = (t: Trap, kmh: number): 0 | 1 | 2 | 3 => kmh >= t.limit[2] ? 3 : kmh >= t.limit[1] ? 2 : kmh >= t.limit[0] ? 1 : 0;
/** Has a car passed the camera between two looks? Across the road, near enough, on the same level. */
export function passed(t: Trap, was: ArrayLike<number>, now: ArrayLike<number>, half: number): boolean {
  const s = Math.sin(t.yaw), c = Math.cos(t.yaw), a = (was[0] - t.x) * s + (was[2] - t.z) * c, b = (now[0] - t.x) * s + (now[2] - t.z) * c; if (a === b || a * b > 0 || Math.abs(b - a) > 30) return false; const f = a / (a - b), x = was[0] + (now[0] - was[0]) * f - t.x, z = was[2] + (now[2] - was[2]) * f - t.z; return Math.abs(x * c - z * s) < half + 4 && Math.abs(now[1] - t.y) < 3;
}

/** What is remembered of the city: which ten events hang on the map, which are won, and the stars of the cameras. */
export interface Kept { v: 1; seed: number; set: number; won: boolean[]; best: (number | null)[]; trapSeed: number; trapSet: number; stars: number[]; fast: number[]; wins: number; total: number; drift: number; den: number }
const KEY = 'grus-city-1'; export const CITY_KEY = KEY;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const whole = (v: unknown, lo: number, hi: number, or: number): number => { const n = Math.round(Number(v)); return v !== null && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : or; };
export class Ledger {
  now: Kept; constructor(private store: Store | null, private luck: () => number = Math.random) { this.now = this.read(); }
  private fresh(): Kept { return { v: 1, seed: this.lot(), set: 1, won: Array(MEETS).fill(false), best: Array(MEETS).fill(null), trapSeed: this.lot(), trapSet: 1, stars: Array(TRAPS).fill(0), fast: Array(TRAPS).fill(0), wins: 0, total: 0, drift: 0, den: 0 }; }
  private lot(): number { return 1 + Math.floor(this.luck() * 2 ** 31); }
  private read(): Kept {
    const f = this.fresh(); try { const q = JSON.parse(this.store?.getItem(KEY) ?? 'null') as Partial<Kept> | null; if (!q || q.v !== 1) return f; const list = <T>(a: unknown, n: number, to: (v: unknown) => T): T[] => Array.from({ length: n }, (_, i) => to(Array.isArray(a) ? a[i] : null)); return { v: 1, seed: whole(q.seed, 1, 2 ** 31, f.seed), set: whole(q.set, 1, 1e6, 1), won: list(q.won, MEETS, v => v === true), best: list(q.best, MEETS, v => typeof v === 'number' && Number.isFinite(v) ? v : null), trapSeed: whole(q.trapSeed, 1, 2 ** 31, f.trapSeed), trapSet: whole(q.trapSet, 1, 1e6, 1), stars: list(q.stars, TRAPS, v => whole(v, 0, 3, 0)), fast: list(q.fast, TRAPS, v => whole(v, 0, 999, 0)), wins: whole(q.wins, 0, 1e6, 0), total: whole(q.total, 0, 1e7, 0), drift: whole(q.drift, 0, 1e9, 0), den: whole(q.den, 0, 99, 0) }; } catch { return f; }
  }
  /** Reads again: another account has signed in. */ load(): void { this.now = this.read(); }
  save(): void { try { this.store?.setItem(KEY, JSON.stringify(this.now)); } catch { /* full or blocked: lasts until the page is closed */ } }
  /** An event is over. `less`: whether a smaller figure is the better one. True if that was the last of the ten, and new ones hang on the map. */
  event(id: number, won: boolean, figure: number | null, less = true): boolean {
    const n = this.now; if (figure !== null) { const b = n.best[id]; if (b === null || (less ? figure < b : figure > b)) n.best[id] = figure; } if (won && !n.won[id]) { n.won[id] = true; n.wins++; } const all = n.won.every(Boolean); if (all) { n.seed = this.lot(); n.set++; n.won = Array(MEETS).fill(false); n.best = Array(MEETS).fill(null); } this.save(); return all;
  }
  /** A camera has flashed. `up`: more stars than before, `all`: every camera has three now, and ten new ones stand in the city. */
  flash(id: number, stars: number, kmh: number): { up: boolean; all: boolean } {
    const n = this.now, up = stars > n.stars[id]; if (up) { n.total += stars - n.stars[id]; n.stars[id] = stars; } if (kmh > n.fast[id]) n.fast[id] = Math.round(kmh); const all = n.stars.every(q => q >= 3); if (all) { n.trapSeed = this.lot(); n.trapSet++; n.stars = Array(TRAPS).fill(0); n.fast = Array(TRAPS).fill(0); } this.save(); return { up, all };
  }
}
export interface Spots { meets: Meet[]; traps: Trap[]; dens: Den[] }
export const quarterOf = (x: number, z: number): string => quarterAt(-x, z).name;
