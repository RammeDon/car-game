/** Turbocharged 2.0 litre boxer with an inlet restrictor, throttle body, turbo shaft inertia and anti-lag. */

const RPM = [0, 800, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000];
/**
 * Brake torque in Nm once the boost is up. Lazy below 3000, comes in hard towards 4000, strongest from 4000 to 6000, then the air
 * restrictor closes the door: about 80 hp at 2500, 350 from 4500 to 6000 and 255 at 7000. The gear decides which part of it you get.
 */
const TORQUE = [0, 90, 135, 172, 228, 345, 495, 572, 540, 488, 448, 411, 352, 258, 160, 85];
/** Manifold pressure (bar absolute) at which that torque is made. */
const PRESS = [1, 1.05, 1.15, 1.3, 1.55, 2.05, 2.6, 2.9, 2.85, 2.7, 2.55, 2.4, 2.2, 2.0, 1.8, 1.6];

export function lerpTable(xs: number[], ys: number[], x: number): number {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) {
    const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
  }
  return ys[ys.length - 1];
}

export const fullTorque = (rpm: number) => lerpTable(RPM, TORQUE, rpm);
/** At part throttle the turbo makes less pressure. This much of the difference is made up for by opening further. */
const PULL = 0.1;
const friction = (rpm: number) => 16 + 0.0062 * rpm;

/** `bangs`: strength 0-1 of every shot from the exhaust since the last look. */
export interface EngineEvents { bangs: number[]; blowOff: number }

export class Engine {
  readonly inertia = 0.17;
  readonly limiter = 7400;
  readonly idle = 1150;
  omega = 1150 * Math.PI / 30;
  /** Pressures in bar absolute. */
  charge = 1; manifold = 0.35;
  /** Normalised turbo shaft speed. */
  turbo = 0.15;
  /**
   * How fast the turbo turns for the ear, 0-1. It speeds up with boost and with revs, because more revs push more air through it, and winds
   * down when the throttle closes. In a recording of a real Impreza WRX the whistle falls from 17 to 5.5 kHz in 1.3 s after lifting off,
   * which is a time constant of 0.46 s.
   */
  spin = 0.1;
  antiLag = true;
  launchLimit = 0;
  cut = false;
  torque = 0;
  /** 0-1, current combustion load, used by sound. */
  load = 0;
  events: EngineEvents = { bangs: [], blowOff: 0 };
  private limiterTimer = 0;
  /** Shots on their way (seconds until each fires, strength), how much fuel went through lately, and time off the throttle. */
  private shots: { t: number; a: number }[] = []; private fuel = 0; private lifted = 9; private wasCut = false; private limitClock = 0;
  private lastThrottle = 0; private vent = 0; private wasShift = false;
  private seed = 1234567;

  get rpm(): number { return this.omega * 30 / Math.PI; }
  get boost(): number { return this.charge - 1; }

  private rnd(): number { this.seed = (Math.imul(this.seed, 1103515245) + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }

  /**
   * Unburnt fuel going off in the hot exhaust, the way a WRC car with anti-lag does it: one hard shot on most full-throttle
   * gear changes, an irregular burst when the driver lifts at high revs with the first shot the hardest, then a few crackles that
   * die away. Rapid small shots on the limiter. Only makes events for the sound, the torque does not know about it.
   */
  private bang(h: number, throttle: number, cut: boolean, limiting: boolean, overrun: boolean, rpm: number): void {
    const heat = Math.min(1, 0.25 + this.turbo) * Math.min(1, Math.max(0, (rpm - 1800) / 3600)), shots = this.shots, r = () => this.rnd();
    if (cut && !this.wasCut && throttle > 0.6 && rpm > 3800 && r() < 0.85) { shots.push({ t: 0.012 + r() * 0.02, a: (0.72 + 0.28 * r()) * heat }); if (r() < 0.3) shots.push({ t: 0.07 + r() * 0.05, a: (0.3 + 0.25 * r()) * heat }); }
    this.wasCut = cut;
    if (throttle > 0.2) { if (this.lifted > 0.05) shots.length = Math.min(shots.length, 1); this.lifted = 0; } else {
      if (this.lifted === 0 && this.antiLag && rpm > 3000) {
        if (this.fuel > 0.42) { const n = 2 + Math.round(3 * heat * r()); let t = 0.035 + r() * 0.06 + (this.charge > 1.25 ? 0.13 : 0), /* after the hiss of the blow-off valve, not on top of it */ a = (0.78 + 0.22 * r()) * heat; for (let i = 0; i < n; i++) { shots.push({ t, a }); t += 0.055 + r() * r() * 0.26; a *= 0.55 + 0.42 * r(); } }
        else if (this.fuel > 0.05 && r() < 0.6) shots.push({ t: 0.02 + r() * 0.05, a: (0.35 + 0.3 * r()) * heat }); // the blip of a downshift
      }
      this.lifted += h; if (overrun && this.antiLag && rpm > 2500 && this.lifted > 0.35 && r() < h * 5.5 * Math.exp(-(this.lifted - 0.35) / 0.75)) shots.push({ t: 0, a: (0.08 + 0.22 * r()) * heat });
    }
    this.fuel += (throttle - this.fuel) * Math.min(1, h / 0.28);
    if (limiting) { this.limitClock -= h; if (this.limitClock <= 0) { this.limitClock = 0.055 + r() * 0.06; if (r() < 0.75) shots.push({ t: 0, a: (0.25 + 0.4 * r()) * Math.max(0.5, heat) }); } }
    for (let i = shots.length - 1; i >= 0; i--) if ((shots[i].t -= h) <= 0) { if (shots[i].a > 0.05 && this.events.bangs.length < 8) this.events.bangs.push(Math.min(1, shots[i].a)); shots.splice(i, 1); }
  }

  /** Advances turbo and manifold, returns the crank torque in Nm. */
  update(h: number, throttleIn: number, cutIgnition: boolean): number {
    const rpm = Math.max(300, this.rpm);
    // Idle control
    let throttle = throttleIn;
    const idleErr = (this.idle - rpm) / 400;
    if (throttle < 0.25 && idleErr > -0.5) throttle = Math.max(throttle, Math.min(0.53, 0.07 + 0.23 * (idleErr + 0.5))); // also what keeps nearly locked wheels turning under hard braking

    const lim = this.launchLimit > 0 ? this.launchLimit : this.limiter;
    if (rpm > lim) this.limiterTimer = 0.035;
    this.limiterTimer -= h;
    const limiting = this.limiterTimer > 0;
    const cut = cutIgnition || limiting;
    this.cut = cut;
    const overrun = throttleIn < 0.03 && rpm > 1700;

    // Turbine and compressor
    const flow = (rpm / 7000) * (this.manifold / 2.4);
    let exhaust = flow;
    if (this.antiLag && rpm > 2100 && (overrun || cut)) exhaust = Math.max(exhaust, 0.05 + 0.10 * (rpm / 7000));
    const target = lerpTable(RPM, PRESS, rpm);
    const wastegate = Math.min(1, Math.max(0, (this.charge - target + 0.02) * 9));
    const pt = 2.95 * Math.pow(exhaust, 1.12) * (1 - 0.94 * wastegate);
    const n = this.turbo;
    const pc = 1.15 * Math.max(flow, 0.14) * n * n + 0.30 * n * n * n + 0.012;
    this.turbo = Math.min(1.12, Math.sqrt(Math.max(0.0025, n * n + 2 * (pt - pc) * h / 1.55)));
    this.charge += (1 + 2.05 * this.turbo * this.turbo - this.charge) * Math.min(1, h / 0.035);

    // Throttle body and manifold filling
    // The pedal asks for a share of the torque this engine speed can give, as the electronics of a rally car do it: half the pedal is half
    // the pull. The first bit only covers the engine's own friction. The share is taken of the air that is there, so the turbo keeps its lag
    const pedal = Math.min(1, throttle), fric = friction(rpm), full = lerpTable(RPM, TORQUE, rpm) + fric, ask = (fric * Math.min(1, pedal / 0.08) + (full - fric) * pedal) / full, air = Math.min(this.charge, target + 0.08), most = target + 0.08;
    const pm = Math.max(0.28, Math.min(air, 0.15 + (air + (most - air) * PULL - 0.15) * ask));
    this.manifold += (pm - this.manifold) * Math.min(1, h / 0.04);

    const gas = Math.max(0, Math.min(1, (this.manifold - 0.55) / 1.4)), press = Math.sqrt(Math.max(0, Math.min(1, (this.charge - 1) / 1.3))), aim = Math.min(1, 0.10 + 0.16 * rpm / 7000 + (0.16 + 0.66 * rpm / 7000) * press * (0.25 + 0.75 * gas));
    this.spin += (aim - this.spin) * Math.min(1, h / (aim > this.spin ? 0.16 : 0.46));
    // The valve lets the trapped air out when the throttle closes, and a short puff on a gear change under boost
    if (throttleIn < 0.2 && this.lastThrottle >= 0.2 && this.charge > 1.25) { this.events.blowOff = Math.min(1, (this.charge - 1) / 1.5); this.vent = 0.13; } else if (cutIgnition && !this.wasShift && throttleIn > 0.5 && this.charge > 1.7) this.events.blowOff = Math.min(0.42, (this.charge - 1) / 3.4);
    this.wasShift = cutIgnition; this.vent = Math.max(0, this.vent - h);
    this.lastThrottle = throttleIn;

    let ti = full * Math.max(0, (this.manifold - 0.15) / (target - 0.15));
    if (cut || overrun) ti = 0;
    this.load = ti / 640;

    this.bang(h, throttleIn, cutIgnition, limiting, overrun, rpm);
    this.torque = ti - fric - (overrun ? 12 + rpm * 0.002 : 0);
    return this.torque;
  }
}
