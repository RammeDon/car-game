import type { RoadPoint, Way } from '../game/stage.ts';
import { DT, type Sim } from '../physics/sim.ts';
import type { CarPhysics } from '../physics/vehicle.ts';
import { bodyOf, type Clash } from './bump.ts';
import { pace, type Shared } from './course.ts';
import type { Meet } from './events.ts';
import { jostle, type Rival, slot } from './rivals.ts';
import { Countdown, Drift, driftGoal, type Gate, gates, places } from './rules.ts';

/** What there is to beat: seconds, points, or gates with their own clock. */
export interface Aim { goal: number; gates: { first: number; list: Gate[] } | null }
/** Hard tyres from the shop round the corner, for drift events: they let go early and gently, the rear ones first. */
export function slippery(car: CarPhysics): CarPhysics { const V = car.vehicle; return { ...car, vehicle: { ...V, grip: (V.grip ?? 1) * 0.74, rearGrip: V.rearGrip * 0.93, street: true } }; }
/** What has to be beaten on a course, worked out from what this very car can do on it. `known`: seconds that are written down for a stage. */
export function aimFor(m: Meet, way: Way, car: CarPhysics, known: number | null = null): Aim {
  const { startS: a, finishS: b } = way.data; if (m.kind === 'drift') return { goal: driftGoal(b - a, m.hard, car.vehicle.frontShare), gates: null }; if (m.kind === 'race') return { goal: 1, gates: null };
  const t = pace(way, car).t; if (m.kind === 'checkpoint') return { goal: 0, gates: gates(a, b, t, m.hard) }; return { goal: Math.round((known ?? (t[Math.round(b)] - t[Math.round(a)]) * (1.36 - 0.19 * m.hard)) * 10) / 10, gates: null };
}
/** News for the screen, one step at a time. */
export type Word = { what: 'go' } | { what: 'gate'; plus: number; last: boolean } | { what: 'bank' | 'lost' | 'times'; points: number } | { what: 'lap'; lap: number } | { what: 'place'; place: number } | { what: 'off' } | { what: 'end' };
export interface Standing { name: string; car: string; me: boolean; time: number; /** Not over the line yet: the time is a guess. */ guess: boolean }
/** Metres off the road before one is out, and seconds until the car is put back. */
const ASTRAY = 16, PATIENCE = 2.6;

/** One event being driven, on whatever way it runs: the lights, the clock, the others and who has won. Knows nothing about pictures. */
export class Contest {
  phase: 'count' | 'go' | 'over' = 'count'; count = 3.999; private ticks = 0; /** Metres along the way. */ s = 0; lap = 1; place = 1; won = false; /** Seconds the car has been off the course. */ astray = 0; readonly clock: Countdown | null; readonly drift: Drift | null; top = 0;
  private p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; private gone = 0; private told = 0; private hitNow = 0; private since = 0; private high = 0; private late = 0;
  constructor(readonly meet: Meet, readonly way: Shared, readonly aim: Aim, readonly rivals: Rival[] = [], readonly laps = 1) { this.clock = aim.gates ? new Countdown(aim.gates.first, aim.gates.list) : null; this.drift = meet.kind === 'drift' ? new Drift() : null; this.s = way.data.startS - 6 - rivals.length; this.place = rivals.length + 1; }
  get time(): number { return this.ticks * DT; }
  /** Where the player waits for green: at the back of a field, alone right at the line. */
  get grid(): { x: number; y: number; z: number; yaw: number } { return this.rivals.length ? slot(this.way, this.rivals.length) : slot(this.way, 0); }
  /** Everybody to the grid. The player's car is put there by its owner. */
  ready(): void { this.way.hint = Math.round(this.way.data.startS); for (const r of this.rivals) r.line_up(); }
  /** Share of the way that is behind the car. */
  get share(): number { const { startS: a, finishS: b } = this.way.data; return Math.max(0, Math.min(1, (this.s - a) / (b - a))); }
  /** The knock another car gave the player in this step. */ knock: Clash | null = null;
  /** The player's part in the crash of this step, m/s. */ hit(speed: number): void { this.hitNow = Math.max(this.hitNow, speed); }
  /** After the player's car has made its step. */
  step(sim: Sim): Word[] {
    const out: Word[] = [], car = sim.car, me = bodyOf(car), { startS, finishS } = this.way.data;
    if (this.phase === 'count') { this.count -= DT; if (this.count <= 0) { this.phase = 'go'; out.push({ what: 'go' }); } } else if (this.phase === 'go') this.ticks++; else this.late++;
    this.knock = null; if (this.rivals.length) {
      const B = this.rivals.map(r => bodyOf(r.car)); this.rivals.forEach((r, i) => r.step([me, ...B.filter((_, k) => k !== i)], this.phase !== 'count', this.s - r.s, this.time + this.late * DT)); jostle([sim, ...this.rivals.map(r => r.sim)], c => { this.hit(c.speed); if (!this.knock || c.speed > this.knock.speed) this.knock = c; });
    }
    if (sim.lastImpact) this.hit(sim.lastImpact.speed); if (this.phase !== 'go') { this.hitNow = 0; return out; }
    // Along the way. Nobody gains more metres than the wheels have rolled
    this.gone += Math.hypot(car.vx, car.vz) * DT; const near = this.way.project(car.px, car.pz, this.p), half = near ? this.way.at(this.way.w, this.p.s) / 2 : 0, off = !near || this.p.dist - half > ASTRAY || this.p.s - this.s > this.gone + 45;
    if (off) { this.way.hint = Math.round(this.s); this.astray += DT; if (this.astray > PATIENCE) { this.astray = 0; out.push({ what: 'off' }); } } else { this.astray = 0; this.s = Math.max(startS - 30, this.p.s); this.gone = 0; } this.top = Math.max(this.top, car.speed * 3.6);
    const lap = Math.min(this.laps, 1 + Math.floor(Math.max(0, this.s - startS) / ((finishS - startS) / this.laps))); if (lap > this.lap) { this.lap = lap; out.push({ what: 'lap', lap }); }
    if (this.rivals.length) { this.place = places([{ s: this.s, done: null }, ...this.rivals.map(r => ({ s: r.s, done: r.done }))])[0]; if (this.place !== this.told && ++this.since > 60) { if (this.told) out.push({ what: 'place', place: this.place }); this.told = this.place; this.since = 0; } else if (this.place === this.told) this.since = 0; }
    if (this.drift) { this.drift.update(DT, car, this.hitNow, !off && this.p.dist - half < 1.5); const n = this.drift.news; if (n) out.push({ what: n.what, points: n.points }); this.high = Math.max(this.high, this.drift.angle); } this.hitNow = 0;
    if (this.clock) { const was = this.clock.next, plus = this.clock.update(DT, this.s); if (this.clock.next > was) out.push({ what: 'gate', plus, last: this.clock.over === 'won' }); if (this.clock.over) { this.end(this.clock.over === 'won', out); return out; } }
    if (this.s >= finishS) { this.drift?.bank(); this.end(this.drift ? this.drift.score >= this.aim.goal : this.meet.kind === 'race' ? this.place === 1 : this.time <= this.aim.goal, out); } return out;
  }
  private end(won: boolean, out: Word[]): void { this.phase = 'over'; this.won = won; out.push({ what: 'end' }); }
  /** The number that counts in this kind of event: seconds or points. Null if the end was never reached. */
  get figure(): number | null { return this.drift ? this.drift.total : this.clock ? this.clock.over === 'won' ? this.time : null : this.phase === 'over' ? this.time : null; }
  /** Steepest angle of the drift event, degrees. */ get steepest(): number { return this.high; }
  /** Everybody in the order of the finish, once the player is over the line. */
  standing(me: { name: string; car: string }): Standing[] {
    const { startS, finishS } = this.way.data, t = this.time; return [{ ...me, me: true, time: t, guess: false }, ...this.rivals.map(r => r.done !== null ? { name: r.name, car: r.id, me: false, time: r.done, guess: false } : { name: r.name, car: r.id, me: false, time: Math.max(t + 0.1, t + (finishS - r.s) / Math.max(12, (r.s - startS) / Math.max(1, t))), guess: true })].sort((a, b) => a.time - b.time);
  }
  /** Where the car goes back to the road. */
  back(): { x: number; y: number; z: number; yaw: number } { this.way.hint = Math.round(this.s); this.gone = 0; return this.way.place(Math.max(this.way.data.startS - 3, this.s - 5), 0); }
  free(): void { for (const r of this.rivals) r.free(); this.rivals.length = 0; }
}
