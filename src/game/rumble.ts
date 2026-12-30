import type { Sim } from '../physics/sim.ts';
import { SURFACES } from '../physics/surface.ts';

/** What the hands get to feel, each 0-1. `low` is the heavy motor (left grip), `high` the light one (right grip), `left` and `right` sit behind the triggers. */
export interface Buzz { low: number; high: number; left: number; right: number }
/** The road at full speed, by surface: fine tingling in the light motor, coarse shaking in the heavy one. It stays in the background, see QUIET. */
const ROAD: Record<string, [high: number, low: number]> = { packed: [0.16, 0.05], loose: [0.30, 0.11], mud: [0.07, 0.17], grass: [0.10, 0.20], forest: [0.14, 0.30], tarmac: [0.05, 0], ice: [0.015, 0], snow: [0.04, 0.09], deep: [0.03, 0.26] };
/** How much of the road is left while nothing happens. Speed alone must not shake the hands. */
const QUIET = 0.34;
/** Share of the rev range, 0 at idle and 1 at the limiter, from which the engine is felt at all, and how steeply it grows from there: at three quarters of the scale a tenth, at nine tenths a third. */
const FROM = 0.5, STEEP = 5;
/** How much of the engine the hands get at a share of the rev range: nothing in the lower half, then exponentially up to 1 at the limiter. */
export const pull = (u: number): number => { const x = Math.max(0, Math.min(1, (u - FROM) / (1 - FROM))); return (Math.exp(STEEP * x) - 1) / (Math.exp(STEEP) - 1); };
/** A single knock: how hard at first, and how fast it is gone (seconds). */
interface Kick { low: number; high: number; left: number; right: number; fade: number; /** Below zero: still to come. */ age: number }

/**
 * Turns the car into vibration. The engine is the basis: it sets in at the middle of the rev counter and grows exponentially, so that the most of it comes right at the limiter. A slide adds the more the
 * further the car stands across. Every other cause has its own pattern: gravel tingles, locked brakes judder under the left trigger, spinning
 * wheels under the right one, gear changes and landings knock, a crash comes from the side that was hit. Knows no controller, so it can be tested alone.
 */
export class Rumble {
  private kicks: Kick[] = []; private t = 0; private shifts = -1; private air = 0; private fall = 0; private road = [0, 0]; readonly out: Buzz = { low: 0, high: 0, left: 0, right: 0 };
  private kick(low: number, high: number, fade: number, left = 0, right = 0, wait = 0): void { if (this.kicks.length > 7) this.kicks.shift(); this.kicks.push({ low, high, left, right, fade, age: -wait }); }
  /** Share of the rev range in use, 0 at idle, 1 at the limiter. */ private revs = 0; private across = 0;
  /** Forget everything, for a fresh start or when the car is put back on the road. */
  clear(): void { this.kicks.length = 0; this.air = this.fall = this.revs = this.across = 0; this.shifts = -1; this.road = [0, 0]; }
  /** After every physics step: catch what is over too soon for the next picture. */
  step(sim: Sim): void {
    const c = sim.car, I = sim.lastImpact; if (this.shifts < 0) this.shifts = c.shiftCount; if (c.shiftCount !== this.shifts) { this.shifts = c.shiftCount; const up = c.targetGear > c.gear; this.kick(up ? 0.55 : 0.34, up ? 0.35 : 0.22, up ? 0.055 : 0.045); }
    for (const a of c.engine.events.bangs) if (a > 0.25) this.kick(0.10 * a, 0.42 * a, 0.035);
    if (I) { const a = Math.min(1, 0.16 + I.speed * 0.13) * (1 - 0.45 * I.graze), s = Math.max(-1, Math.min(1, I.side)); this.kick(a * (s < 0 ? 1 : 0.72), a * (s > 0 ? 1 : 0.55), 0.05 + Math.min(0.20, I.speed * 0.022), a * Math.max(0, 0.35 - s), a * Math.max(0, 0.35 + s)); }
    for (const q of sim.snaps) this.kick(Math.min(0.8, 0.2 + q.loss * 0.28), 0.5, 0.06, q.side < 0 ? 0.4 : 0, q.side > 0 ? 0.4 : 0);
    if (c.wheels.every(w => !w.contact)) { this.air += 1 / 120; this.fall = Math.max(this.fall, -c.vy); } else { if (this.air > 0.045 && this.fall > 0.5) { const a = Math.min(1, this.fall / 5.5); this.kick(0.30 + 1.25 * a, 0.18 + 1.05 * a, 0.07 + 0.17 * a, 0.7 * a, 0.7 * a); /* a second blow when the springs come back */ if (a > 0.35) this.kick(0.55 * a, 0.35 * a, 0.10, 0, 0, 0.16); } this.air = this.fall = 0; }
  }
  /** Once per picture. */
  update(sim: Sim, dt: number): Buzz {
    const c = sim.car, v = Math.abs(c.speedForward), pace = Math.min(1, c.speed / 30), W = c.wheels, R = c.tyre.radius; this.t += dt; let hi = 0, lo = 0, spin = 0, lock = 0, slide = 0, bump = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i]; if (!w.contact) continue; const [a, b] = ROAD[SURFACES[w.ground.kind]?.name] ?? ROAD.loose, turn = c.drive.w[i] * R, loose = 0.5 + 0.5 * Math.min(1, w.ground.loose + w.ground.mu * 0.4);
      hi += a / 4; lo += b / 4; bump += Math.min(1.5, Math.abs(w.compVel)) / 4; if (c.input.throttle > 0.15) spin += Math.max(0, Math.min(1, (turn - v - 1.2) / 7)) * loose / 2; if (v > 2.5 && c.input.brake + c.input.handbrake > 0.1) lock += Math.max(0, Math.min(1, (v - turn) / v * 1.6 - 0.35)) * loose / 2; slide += Math.max(0, Math.min(1, (Math.abs(w.force.slip) - 0.8) / 2.2)) * loose / 4;
    }
    spin = Math.min(1, spin); lock = Math.min(1, lock); const k = Math.min(1, dt * 14); this.road[0] += (hi * pace * (0.7 + 0.6 * bump) - this.road[0]) * k; this.road[1] += (lo * pace * (0.4 + 1.1 * bump) - this.road[1]) * k;
    const E = c.engine, r = Math.max(0, Math.min(1.02, (E.rpm - E.p.idle) / (E.limiter - E.p.idle))), foot = c.input.throttle, wave = (hz: number) => Math.sin(this.t * 2 * Math.PI * hz); this.revs += (r - this.revs) * Math.min(1, dt * 22);
    // The engine: silent up to the middle of the scale, then every bit more revs counts for more than the last, and only at the very top it is all there. There it hammers
    const u = this.revs, load = 0.45 + 0.55 * foot, eng = pull(u) * load * (1 - 0.28 * Math.max(0, Math.min(1, (u - 0.93) / 0.05)) * (1 - Math.sign(wave(24)))), engLow = eng * 0.84, engHigh = eng * 0.98;
    // Across the road: the hands get the angle, from the first few degrees to a full slide
    const angle = c.wheels.some(w => w.contact) ? Math.max(0, Math.min(1, (Math.abs(c.driftAngle) - 0.05) / 0.70)) * Math.min(1, c.speed / 9) : 0; this.across += (angle - this.across) * Math.min(1, dt * 12); const A = this.across ** 0.85;
    const judder = 0.5 + 0.5 * Math.sign(wave(13)), chatter = 0.6 + 0.4 * wave(21), limit = E.cut && foot > 0.6 && c.shiftTimer <= 0 ? 1 : 0, drag = Math.min(1, sim.bodyScrape), o = this.out;
    o.low = this.road[1] * QUIET + engLow + A * (0.62 + 0.10 * wave(9)) + slide * 0.05 * pace + lock * judder * 0.30 + drag * chatter * 0.45; o.high = this.road[0] * QUIET + engHigh + A * 0.42 + slide * 0.08 * pace + spin * chatter * 0.18 + lock * 0.16 + limit * judder * 0.38 + drag * 0.40; o.left = lock * judder * 0.75; o.right = spin * chatter * 0.65 + limit * judder * 0.55 + eng * 0.35;
    for (const q of this.kicks) { if (q.age < 0) { q.age += dt; continue; } const e = q.age < 0.02 ? 1 : Math.exp(-(q.age - 0.02) / q.fade); o.low += q.low * e; o.high += q.high * e; o.left += q.left * e; o.right += q.right * e; q.age += dt; } this.kicks = this.kicks.filter(q => q.age < q.fade * 5 + 0.03);
    return o;
  }
}
/** From feeling to motor: below a tenth of its power a motor does not even start to turn, and nothing goes beyond full. */
export const motor = (x: number, strength: number): number => { const v = x * strength; return v < 0.012 ? 0 : Math.min(1, 0.09 + 0.91 * (1 - Math.exp(-v * 1.45)) / (1 - Math.exp(-1.45))); };
