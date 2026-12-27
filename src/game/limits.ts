import type { RoadPoint, Way } from './stage.ts';

/** Distances from the road edge to the middle of the car, in metres. Times in seconds. */
export const LIMIT = { warn: 11, calm: 9, out: 15, roof: 3, shortcut: 30, penalty: 10 };
export type Verdict = 'ok' | 'warn' | 'left' | 'shortcut' | 'roof';
interface Body { px: number; pz: number; vx: number; vz: number; U: ArrayLike<number> }

/** Watches whether the car is still on the stage. Knows nothing about pictures or the clock, so it can be tested alone. */
export class Limits {
  /** Last place on the road: where a reset puts the car back. */
  s = 0; /** Distance along the stage right now, also beside the road. */ here = 0; edge = 0; private way = 0; private upside = 0; private warned = false; private p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 };
  constructor(private stage: Way) {}
  reset(s: number): void { this.s = this.here = s; this.edge = this.way = this.upside = 0; this.warned = false; }

  update(car: Body, dt: number): Verdict {
    const st = this.stage, p = this.p, near = st.project(car.px, car.pz, p); this.edge = near ? p.dist - st.at(st.w, p.s) / 2 : 1e3;
    this.upside = car.U[1] < 0.25 ? this.upside + dt : 0; if (this.upside > LIMIT.roof) return 'roof';
    if (this.edge > LIMIT.out) return 'left';
    if (st.data.circuit) {
      // A single standing lap. Unwrap against the last on-track point so a
      // rollback at launch stays at zero and a real crossing reaches the clock.
      const lap = st.data.finishS;
      if (p.s > this.s + lap / 2) p.s -= lap;
      else if (p.s < this.s - lap / 2) p.s += lap;
      if (p.s < -15 || this.edge > 3) return 'shortcut';
      if (p.s >= lap && this.edge > 0.3) return 'shortcut';
      p.s = Math.max(0, Math.min(lap, p.s));
    }
    // Metres of stage gained (or lost) beyond the way really driven since leaving the road
    this.way += Math.hypot(car.vx, car.vz) * dt; if (Math.abs(p.s - this.s) - this.way > LIMIT.shortcut) return 'shortcut';
    this.here = p.s;
    if (this.edge < 0.3) { this.s = p.s; this.way = 0; }
    this.warned = this.edge > (this.warned ? LIMIT.calm : LIMIT.warn); return this.warned ? 'warn' : 'ok';
  }
}

/** Fade to black, put the car back, fade in. Runs on game time, so a pause stops it too. */
export class Return {
  static readonly OUT = 0.35; static readonly HOLD = 0.12; static readonly IN = 0.40; private t = -1; private done = false;
  get active(): boolean { return this.t >= 0; }
  begin(): void { this.t = 0; this.done = false; }
  cancel(): void { this.t = -1; }
  /** Blackness 0..1. Calls `put` once, when the picture is black. */
  update(dt: number, put: () => void): number {
    if (this.t < 0) return 0; this.t += dt; const a = Return.OUT, b = a + Return.HOLD, c = b + Return.IN;
    if (this.t >= a && !this.done) { this.done = true; put(); }
    if (this.t >= c) { this.t = -1; return 0; } return this.t < a ? this.t / a : this.t < b ? 1 : 1 - (this.t - b) / (c - b);
  }
}
