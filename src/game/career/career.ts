import { BRANDS, GROUPS } from '../brands.ts';
import { RALLIES, STAGES } from '../stages.ts';
import { driverOf, rivalsOf, YOU } from './drivers.ts';
import { carFor, type Drive, fieldOf, gradeOf, type Level, LEVELS, rankOf } from './field.ts';

/** For the first ten of a rally, and for the five quickest on its last stage. */
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], POWER = [5, 4, 3, 2, 1];
/** Seconds behind the slowest of the field for whoever gives a stage up. */ export const GIVEN_UP = 60;
/** A weekend as it was laid down when the season began: a later version of the game may have another calendar. */
export interface Weekend { rally: string; stages: { id: string; night?: boolean }[] }
/** A championship on its way. `crew`: the player first, then the others. `runs`: per weekend, per stage driven, everybody's time in thousandths of a second, in the order of `crew`. */
export interface Season { version: 1; seed: number; number: number; brand: string; group: string; level: Level; began: number; plan: Weekend[]; crew: string[]; runs: number[][][]; /** Fresh starts used on this weekend. */ again: number; /** When the last stage was over, 0 before. */ ended: number }
/** What is left of a finished one. */
export interface Past { number: number; brand: string; group: string; level: Level; place: number; points: number; team: number; wins: number; ended: number }
/** One line of a table of times. Thousandths of a second; `gap` to the first. */
export interface Line { id: string; place: number; time: number; gap: number; brand: string }
/** One line of the championship. `was`: place before the last weekend, 0 if there was none. */
export interface Standing { id: string; brand: string; place: number; was: number; points: number; wins: number; podiums: number; /** Points per weekend. */ each: number[] }
export interface Team { brand: string; place: number; points: number }
/** What a driver has got for a weekend. */
export interface Score { id: string; brand: string; place: number; time: number; points: number; power: number }
/** What comes next. */
export interface Next { rally: number; stage: number; id: string; night: boolean; last: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const KEY = 'grus-career-1', KEPT = 40;

const plan = (): Weekend[] => RALLIES.map(r => ({ rally: r.id, stages: r.stages.map(s => ({ ...s })) }));
const whole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
/** A season as it comes out of the storage, or null if it is damaged beyond use. What has been driven stays, as far as it is complete. */
function sound(q: unknown): Season | null {
  const s = q as Season; if (!s || typeof s !== 'object' || !BRANDS.some(b => b.id === s.brand) || !GROUPS.some(g => g.id === s.group) || !LEVELS.some(l => l.id === s.level) || !Array.isArray(s.plan) || !s.plan.length || !Array.isArray(s.crew) || !Array.isArray(s.runs)) return null;
  if (!s.plan.every(w => RALLIES.some(r => r.id === w?.rally) && Array.isArray(w.stages) && w.stages.length > 0 && w.stages.every(x => STAGES.some(g => g.id === x?.id)))) return null; if (s.crew[0] !== YOU || !s.crew.slice(1).every(id => driverOf(id)) || new Set(s.crew).size !== s.crew.length || s.crew.length < 5) return null;
  // Up to the first hole: a weekend may only follow a complete one
  const runs: number[][][] = []; for (let r = 0; r < s.plan.length; r++) { const list: number[][] = []; for (const t of Array.isArray(s.runs[r]) ? s.runs[r].slice(0, s.plan[r].stages.length) : []) { if (!Array.isArray(t) || t.length !== s.crew.length || !t.every(v => whole(v) && v > 0)) break; list.push(t); } if (list.length) runs.push(list); if (list.length < s.plan[r].stages.length) break; }
  const over = runs.length === s.plan.length && runs.at(-1)!.length === s.plan.at(-1)!.stages.length; return { version: 1, seed: whole(s.seed) ? s.seed : 1, number: whole(s.number) && s.number > 0 ? s.number : 1, brand: s.brand, group: s.group, level: s.level, began: Number(s.began) || 0, plan: s.plan.map(w => ({ rally: w.rally, stages: w.stages.map(x => ({ id: x.id, ...(x.night ? { night: true } : {}) })) })), crew: [...s.crew], runs, again: whole(s.again) ? s.again : 0, ended: over ? Number(s.ended) || 1 : 0 };
}
const ranked = <T extends { time: number }>(l: T[]): (T & { place: number; gap: number })[] => { const s = [...l].sort((a, b) => a.time - b.time); return s.map(q => ({ ...q, place: 1 + s.findIndex(o => o.time === q.time), gap: q.time - s[0].time })); };

/** The others and the player in one table. `total` in seconds, `brand` the player's. */
export const lineUp = (field: Drive[], brand: string, total: number): Line[] => ranked([{ id: YOU, brand, time: Math.max(1, Math.round(total * 1000)) }, ...field.map(d => ({ id: d.driver, brand: driverOf(d.driver)!.brand, time: Math.round(d.at[3] * 1000) }))]);

/**
 * The championship: one maker, one group, one difficulty, seven weekends of four stages. The sum of the four times is the result of a weekend, results give points, points decide the year.
 * Everything here is numbers and rules; what it looks like is in ui/career.ts, and who drives how fast in field.ts.
 */
export class Career {
  season: Season | null = null; past: Past[] = []; private ahead: { key: string; field: Drive[] } | null = null;
  constructor(private store: Store | null, private clock: () => number = Date.now, private dice: () => number = Math.random) { this.load(); }
  /** Reads what is stored, also when it has just come from another device. */
  load(): void {
    this.season = null; this.past = []; this.ahead = null;
    try { const q = JSON.parse(this.store?.getItem(KEY) ?? 'null') as { season?: unknown; past?: unknown } | null; if (q && typeof q === 'object') { this.season = sound(q.season); this.past = (Array.isArray(q.past) ? q.past as Past[] : []).filter(p => p && BRANDS.some(b => b.id === p.brand) && GROUPS.some(g => g.id === p.group) && LEVELS.some(l => l.id === p.level) && whole(p.place) && p.place > 0 && whole(p.points)).slice(-KEPT).map((p, i) => ({ ...p, number: whole(p.number) && p.number > 0 ? p.number : i + 1, team: whole(p.team) && p.team > 0 ? p.team : 1, wins: whole(p.wins) ? p.wins : 0, ended: Number(p.ended) || 0 })); } } catch { /* damaged or blocked: a career starts at the beginning */ }
  }
  private keep(): void { try { this.store?.setItem(KEY, JSON.stringify({ version: 1, season: this.season, past: this.past })); } catch { /* full or blocked: lasts until the page is closed */ } }

  /** Signs for a maker. A season that was still on its way is over and forgotten. */
  begin(brand: string, group: string, level: Level): void {
    this.season = { version: 1, seed: Math.floor(this.dice() * 0x7fffffff), number: this.past.length ? Math.max(...this.past.map(p => p.number)) + 1 : 1, brand, group, level, began: this.clock(), plan: plan(), crew: [YOU, ...rivalsOf(brand).map(d => d.id)], runs: [], again: 0, ended: 0 }; this.ahead = null; this.keep();
  }
  /** Leaves the team in the middle of the season. Nothing of it counts. */ leave(): void { this.season = null; this.ahead = null; this.keep(); }
  get over(): boolean { return !!this.season?.ended; }
  /** The one car of the season. */ get car(): string | null { const s = this.season; return s ? carFor(s.brand, s.group) : null; }

  /** The stage that has to be driven next, null when there is none. */
  get next(): Next | null {
    const s = this.season; if (!s || s.ended) return null; const last = s.runs.length - 1, full = last >= 0 && s.runs[last].length === s.plan[last].stages.length, rally = last < 0 ? 0 : full ? last + 1 : last, stage = last < 0 || full ? 0 : s.runs[last].length, w = s.plan[rally]; return { rally, stage, id: w.stages[stage].id, night: !!w.stages[stage].night, last: stage === w.stages.length - 1 };
  }
  /** What the others will drive there. They have, in a way, already. */
  field(): Drive[] {
    const s = this.season, n = this.next; if (!s || !n) return []; const key = `${s.seed}/${n.rally}/${n.stage}`; if (this.ahead?.key !== key) this.ahead = { key, field: fieldOf({ stage: n.id, dir: 'forward', night: n.night, group: s.group, level: s.level, brand: s.brand, crew: s.crew.slice(1), seed: s.seed + n.rally * 101 + n.stage * 7 + 1, weekend: s.seed + n.rally * 101, year: s.seed }) }; return this.ahead.field;
  }
  /** Fresh starts that are left on this weekend, null for as many as one likes. */
  get left(): number | null { const s = this.season; if (!s) return 0; const most = gradeOf(s.level).again; return most === null ? null : Math.max(0, most - s.again); }
  /** Back to the line after the clock has been running. False if there is no start left. */
  again(): boolean { const s = this.season; if (!s || this.left === 0) return false; if (this.left !== null) { s.again++; this.keep(); } return true; }

  /** The stage is driven, `total` seconds with all penalties. */
  finish(total: number): void {
    const s = this.season, n = this.next; if (!s || !n) return; const field = this.field(), time = (id: string): number => Math.max(1, Math.round((id === YOU ? total : field.find(d => d.driver === id)!.at[3]) * 1000)); (s.runs[n.rally] ??= []).push(s.crew.map(time)); this.ahead = null; if (n.last) s.again = 0;
    if (n.last && n.rally === s.plan.length - 1) { s.ended = this.clock() || 1; const me = this.table().find(q => q.id === YOU)!, team = this.teams().find(q => q.brand === s.brand)!; this.past.push({ number: s.number, brand: s.brand, group: s.group, level: s.level, place: me.place, points: me.points, team: team.place, wins: me.wins, ended: s.ended }); this.past = this.past.slice(-KEPT); } this.keep();
  }
  /** No start is left and no patience either: a time behind everybody, and never better than going on. `clock`: what has passed already. Returns it, in seconds. */
  giveUp(clock = 0): number { const t = Math.max(clock, ...this.field().map(d => d.at[3])) + GIVEN_UP; this.finish(t); return t; }

  // ---- Tables ----
  private brand(id: string): string { return id === YOU ? this.season!.brand : driverOf(id)!.brand; }
  /** How many stages of a weekend are driven. */ driven(rally: number): number { return this.season?.runs[rally]?.length ?? 0; }
  /** Weekends that are over. */ get done(): number { const s = this.season; return s ? s.runs.filter((r, i) => r.length === s.plan[i].stages.length).length : 0; }
  private lines(times: number[]): Line[] { return ranked(this.season!.crew.map((id, i) => ({ id, brand: this.brand(id), time: times[i] }))); }
  /** One stage. */
  stage(rally: number, stage: number): Line[] { const t = this.season?.runs[rally]?.[stage]; return t ? this.lines(t) : []; }
  /** A weekend after so many of its stages, as many as are driven if not given. */
  rally(rally: number, after = this.driven(rally)): Line[] { const r = this.season?.runs[rally]?.slice(0, after); return r?.length ? this.lines(this.season!.crew.map((_, i) => r.reduce((a, t) => a + t[i], 0))) : []; }
  /** What a finished weekend has brought everybody, in the order of the result. */
  scores(rally: number): Score[] {
    const s = this.season; if (!s || this.driven(rally) < s.plan[rally].stages.length) return []; const power = new Map(this.stage(rally, s.plan[rally].stages.length - 1).map(l => [l.id, POWER[l.place - 1] ?? 0])); return this.rally(rally).map(l => ({ id: l.id, brand: l.brand, place: l.place, time: l.time, power: power.get(l.id)!, points: (POINTS[l.place - 1] ?? 0) + power.get(l.id)! }));
  }
  /** The championship after so many weekends. Who is level is placed by wins, then second places and so on. */
  table(after = this.done): Standing[] {
    const s = this.season; if (!s) return []; const all = Array.from({ length: after }, (_, r) => this.scores(r)), order = (n: number) => { const L = s.crew.map((id, i) => { const mine = all.slice(0, n).map(w => w.find(q => q.id === id)!), at = Array.from({ length: s.crew.length }, (_, p) => mine.filter(q => q.place === p + 1).length); return { id, i, at, points: mine.reduce((a, q) => a + q.points, 0), each: mine.map(q => q.points) }; }); return L.sort((a, b) => { if (a.points !== b.points) return b.points - a.points; for (let p = 0; p < a.at.length; p++) if (a.at[p] !== b.at[p]) return b.at[p] - a.at[p]; return a.i - b.i; }); };
    const now = order(after), was = after > 1 ? order(after - 1).map(q => q.id) : []; return now.map((q, i) => ({ id: q.id, brand: this.brand(q.id), place: i + 1, was: was.indexOf(q.id) + 1, points: q.points, wins: q.at[0], podiums: q.at[0] + q.at[1] + q.at[2], each: q.each }));
  }
  /** The makers: on every weekend the two best of a team score for it. */
  teams(after = this.done): Team[] {
    const s = this.season; if (!s) return []; const sum = new Map(BRANDS.map(b => [b.id, 0])); for (let r = 0; r < after; r++) for (const b of BRANDS) sum.set(b.id, sum.get(b.id)! + this.scores(r).filter(q => q.brand === b.id).map(q => q.points).sort((x, y) => y - x).slice(0, 2).reduce((x, y) => x + y, 0)); const l = [...sum].map(([brand, points]) => ({ brand, points })).sort((a, b) => b.points - a.points); return l.map(q => ({ ...q, place: rankOf(-q.points, l.map(o => -o.points)) }));
  }
  /** Titles won: championships that ended in first place. */ get titles(): Past[] { return this.past.filter(p => p.place === 1); }
}
