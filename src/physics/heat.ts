import type { EngineParams } from './engine.ts';
import type { Vehicle } from './vehicle.ts';

/** Degrees Celsius. Below GLOW nothing can be seen, at WHITE it is bright orange. */
export const AIR = 5, GLOW = 380, WHITE = 820;
/** The same for the tailpipe, which is thicker and dirtier than a disc. */
const PIPE = { glow: 480, white: 880 };
/** Seconds the pipe takes to follow the gas: long, or it would glow after the first gear. It gives the heat back sooner than it takes it. */
const SOAK = 17, COOL = 11;
/** Heat a brake disc stores per degree (J/K), and what it gives away standing and per m/s of wind (W/K). */
const STORE = 780, CALM = 4, WIND = 0.52;
/**
 * How hot brake discs and tailpipe are. Every braking puts the car's motion into four discs, the wind takes it out again. Only for the
 * eye: grip and power do not change.
 */
export class Heat {
  readonly disc = [AIR, AIR, AIR, AIR]; pipe = AIR;
  /** Torque times revs where this engine is strongest: what counts as full power. */ private most = 1; private of: EngineParams | null = null;
  clear(): void { this.disc.fill(AIR); this.pipe = AIR; }
  step(car: Vehicle, dt: number): void {
    const p = car.p, b = car.input.brake * p.brakeTorque, v = car.speed, e = car.engine;
    for (let i = 0; i < 4; i++) { const torque = i < 2 ? b * p.brakeBias * 0.5 : b * (1 - p.brakeBias) * 0.5 + car.input.handbrake * p.handbrakeTorque * 0.5, T = this.disc[i], away = (CALM + WIND * v) * (T - AIR) + 5.0e-9 * ((T + 273) ** 4 - (AIR + 273) ** 4) * 0.09; this.disc[i] = Math.min(980, T + (Math.min(torque * Math.abs(car.drive.w[i]), 90_000) - away) * dt / STORE); }
    // The tailpipe only follows after many seconds of full power: one straight does not do it, a long climb flat out does. Between bends it cools again. An engine held against its limiter burns fuel in the pipe and heats it further
    if (this.of !== e.p) { this.of = e.p; this.most = Math.max(...e.p.torque.map((t, i) => t * e.p.rpm[i])); }
    const power = Math.min(1, 1.12 * Math.max(0, e.load) * e.p.peak * e.rpm / this.most) /* at top speed the wind holds some engines below their best revs, and that is flat out, too */, want = 150 + 850 * power ** 1.25 + (e.cut && car.input.throttle > 0.5 ? 220 : 0) - Math.min(90, v * 1.4); this.pipe += (want - this.pipe) * Math.min(1, dt / (want > this.pipe ? SOAK : COOL));
  }
}
/** Brightness of glowing metal, 0-1, for a temperature: of a disc, and of the tailpipe. */
export const shine = (t: number, from = GLOW, to = WHITE): number => Math.max(0, Math.min(1, (t - from) / (to - from))) ** 2.2;
export const pipeShine = (t: number): number => shine(t, PIPE.glow, PIPE.white);
