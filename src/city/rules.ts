import type { Vehicle } from '../physics/vehicle.ts';

/** Gates along a course in metres, and the seconds each one adds. Ends with the finish line. */
export interface Gate { s: number; plus: number }
/** Checkpoints: the clock runs down, every gate gives some of it back. `t` is how long a good driver needs to each metre. */
export function gates(start: number, finish: number, t: ArrayLike<number>, hard: number, apart = 620): { first: number; list: Gate[] } {
  const n = Math.max(3, Math.round((finish - start) / apart)), list: Gate[] = [], slack = 1.24 - 0.13 * hard; for (let i = 1; i <= n; i++) list.push({ s: Math.round(start + (finish - start) * i / n), plus: 0 }); const need = (i: number): number => t[list[i].s] - (i ? t[list[i - 1].s] : t[Math.round(start)]);
  for (let i = 0; i < n - 1; i++) list[i].plus = Math.max(4, Math.round(need(i + 1) * slack)); return { first: Math.round(need(0) * slack + 4), list };
}
export class Countdown {
  left: number; next = 0; over: 'won' | 'lost' | null = null; time = 0; constructor(readonly first: number, readonly list: Gate[]) { this.left = first; }
  /** `s`: metres along the course. Gives the seconds just won, 0 without a gate. */
  update(dt: number, s: number): number { if (this.over) return 0; this.time += dt; let plus = 0; while (this.next < this.list.length && s >= this.list[this.next].s) { plus += this.list[this.next].plus; this.next++; } this.left += plus; if (this.next >= this.list.length) { this.over = 'won'; return plus; } this.left -= dt; if (this.left <= 0) { this.left = 0; this.over = 'lost'; } return plus; }
}

/** Points for driving sideways: more for a larger angle and more speed, times what a chain of slides has earned. A wall costs the whole chain. */
export const DRIFT = { from: 0.17, slow: 7, full: 0.95, over: 1.75, rest: 1.35, link: 900, most: 5 };
export class Drift {
  /** Safe points, and those of the slide going on. */ score = 0; chain = 0; times = 1; /** Degrees now, 0 when straight. */ angle = 0; on = false; best = 0; private rest = 0; private long = 0; /** What has just happened, for the screen. */ news: { what: 'bank' | 'lost' | 'times'; points: number } | null = null;
  update(dt: number, car: Pick<Vehicle, 'driftAngle' | 'speed' | 'speedForward'>, hit: number, /** The car is on the road, all of it. */ road = true): void {
    this.news = null; const a = Math.abs(car.driftAngle), v = car.speed; this.on = road && v > DRIFT.slow && a > DRIFT.from && a < DRIFT.over && car.speedForward > 0; this.angle = v > 3 ? a * 57.2958 : 0;
    if (hit > 2.2 && this.chain > 0) { this.news = { what: 'lost', points: Math.round(this.chain * this.times) }; this.chain = 0; this.times = 1; this.rest = 0; this.long = 0; return; }
    if (this.on) { this.rest = 0; const rate = 9.5 * Math.min(v, 45) * Math.min(1, (a - DRIFT.from * 0.6) / (DRIFT.full - DRIFT.from * 0.6)) ** 0.8; this.chain += rate * dt; this.long += rate * dt; const m = Math.min(DRIFT.most, 1 + Math.floor(this.long / DRIFT.link) * 0.5); if (m > this.times) { this.times = m; this.news = { what: 'times', points: m }; } }
    else if (this.chain > 0) { this.rest += dt; if (this.rest > DRIFT.rest) this.bank(); }
  }
  bank(): void { const p = Math.round(this.chain * this.times); if (p > 0) { this.score += p; this.best = Math.max(this.best, p); this.news = { what: 'bank', points: p }; } this.chain = 0; this.times = 1; this.rest = 0; this.long = 0; }
  /** All there is, with the slide going on. */ get total(): number { return Math.round(this.score + this.chain * this.times); }
}
/** Points to beat on a course of so many metres. `front`: share of the power that goes to the front wheels, which pull a car straight. */
export const driftGoal = (metres: number, hard: number, front = 0): number => Math.max(500, Math.round((metres * (1.1 + 2.2 * hard) * (front === 1 ? 0.55 : front > 0 ? 0.85 : 1)) / 250) * 250);

export interface Runner { s: number; /** Seconds, once over the line. */ done: number | null }
/** Who is where: those over the line by their time, then by distance. Returns the place of each, 1 first. */
export function places(all: readonly Runner[]): number[] { const o = all.map((_, i) => i).sort((a, b) => { const p = all[a], q = all[b]; return p.done !== null && q.done !== null ? p.done - q.done : p.done !== null ? -1 : q.done !== null ? 1 : q.s - p.s; }), out = all.map(() => 0); o.forEach((i, k) => { out[i] = k + 1; }); return out; }
