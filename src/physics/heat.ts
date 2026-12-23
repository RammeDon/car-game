import type { Vehicle } from './vehicle.ts';

/** Degrees Celsius. Below GLOW nothing can be seen, at WHITE it is bright orange. */
export const AIR = 5, GLOW = 380, WHITE = 820;
/** Heat a brake disc stores per degree (J/K), and what it gives away standing and per m/s of wind (W/K). */
const STORE = 780, CALM = 4, WIND = 0.52;
/**
 * How hot brake discs and tailpipe are. Every braking puts the car's motion into four discs, the wind takes it out again. Only for the
 * eye: grip and power do not change.
 */
export class Heat {
  readonly disc = [AIR, AIR, AIR, AIR]; pipe = AIR;
  clear(): void { this.disc.fill(AIR); this.pipe = AIR; }
  step(car: Vehicle, dt: number): void {
    const p = car.p, b = car.input.brake * p.brakeTorque, v = car.speed, e = car.engine;
    for (let i = 0; i < 4; i++) { const torque = i < 2 ? b * p.brakeBias * 0.5 : b * (1 - p.brakeBias) * 0.5 + car.input.handbrake * p.handbrakeTorque * 0.5, T = this.disc[i], away = (CALM + WIND * v) * (T - AIR) + 5.0e-9 * ((T + 273) ** 4 - (AIR + 273) ** 4) * 0.09; this.disc[i] = Math.min(980, T + (Math.min(torque * Math.abs(car.drive.w[i]), 90_000) - away) * dt / STORE); }
    // Gas of about 900 degrees at full power, less at idle; burning fuel in the pipe heats it further
    const power = Math.max(0, e.load) * e.rpm / e.limiter, want = 230 + 780 * Math.min(1, power * 1.35) + (e.cut && car.input.throttle > 0.5 ? 120 : 0) - Math.min(120, v * 1.6); this.pipe += (want - this.pipe) * Math.min(1, dt / (want > this.pipe ? 3.2 : 9));
  }
}
/** Brightness of glowing metal, 0-1, for a temperature. */
export const shine = (t: number): number => Math.max(0, Math.min(1, (t - GLOW) / (WHITE - GLOW))) ** 2.2;
