/** Turbocharged 2.0 litre boxer with an inlet restrictor, throttle body, turbo shaft inertia and anti-lag. */

const RPM = [0, 800, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000];
/** Full-boost brake torque in Nm: 588 Nm peak, then limited by the restrictor to about 235 kW. */
const TORQUE = [0, 120, 215, 300, 440, 555, 588, 562, 508, 452, 406, 362, 315, 266, 215, 150];
/** Manifold pressure (bar absolute) at which that torque is made. */
const PRESS = [1, 1.1, 1.5, 1.95, 2.5, 2.9, 2.95, 2.85, 2.7, 2.55, 2.4, 2.25, 2.1, 1.95, 1.8, 1.6];

export function lerpTable(xs: number[], ys: number[], x: number): number {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) {
    const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
  }
  return ys[ys.length - 1];
}

export const fullTorque = (rpm: number) => lerpTable(RPM, TORQUE, rpm);
const friction = (rpm: number) => 16 + 0.0062 * rpm;

export interface EngineEvents { pops: number; blowOff: number }

export class Engine {
  readonly inertia = 0.17;
  readonly limiter = 7400;
  readonly idle = 1150;
  omega = 1150 * Math.PI / 30;
  /** Pressures in bar absolute. */
  charge = 1; manifold = 0.35;
  /** Normalised turbo shaft speed. */
  turbo = 0.15;
  antiLag = true;
  launchLimit = 0;
  cut = false;
  torque = 0;
  /** 0-1, current combustion load, used by sound. */
  load = 0;
  events: EngineEvents = { pops: 0, blowOff: 0 };
  private limiterTimer = 0;
  private popClock = 0;
  private lastThrottle = 0;
  private seed = 1234567;

  get rpm(): number { return this.omega * 30 / Math.PI; }
  get boost(): number { return this.charge - 1; }

  private rnd(): number { this.seed = (Math.imul(this.seed, 1103515245) + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }

  /** Advances turbo and manifold, returns the crank torque in Nm. */
  update(h: number, throttleIn: number, cutIgnition: boolean): number {
    const rpm = Math.max(300, this.rpm);
    // Idle control
    let throttle = throttleIn;
    const idleErr = (this.idle - rpm) / 400;
    if (throttle < 0.25 && idleErr > -0.5) throttle = Math.max(throttle, Math.min(0.3, 0.05 + 0.12 * (idleErr + 0.5)));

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
    const open = 1 - Math.pow(1 - Math.min(1, throttle), 2.2);
    const pm = 0.28 + (Math.min(this.charge, target + 0.08) - 0.28) * open;
    this.manifold += (pm - this.manifold) * Math.min(1, h / 0.04);

    if (this.lastThrottle - throttleIn > 0 && throttleIn < 0.2 && this.lastThrottle >= 0.2 && this.charge > 1.35) {
      this.events.blowOff = Math.min(1, (this.charge - 1) / 1.6);
    }
    this.lastThrottle = throttleIn;

    const fric = friction(rpm);
    const full = lerpTable(RPM, TORQUE, rpm) + fric;
    let ti = full * Math.max(0, (this.manifold - 0.15) / (target - 0.15));
    if (cut || overrun) ti = 0;
    this.load = ti / 640;

    // Unburnt fuel igniting in the hot exhaust: overrun, ignition cuts, limiter.
    this.popClock -= h;
    if (this.popClock <= 0) {
      this.popClock = 0.03 + this.rnd() * 0.07;
      const heat = Math.min(1, this.turbo * 1.2) * Math.min(1, rpm / 4500);
      const chance = limiting ? 0.75 : cutIgnition ? 0.9 : overrun && rpm > 2300 ? (this.antiLag ? 0.55 : 0.2) : 0;
      if (this.rnd() < chance * heat) this.events.pops = Math.max(this.events.pops, 0.35 + 0.65 * this.rnd() * heat);
    }
    this.torque = ti - fric - (overrun ? 12 + rpm * 0.002 : 0);
    return this.torque;
  }
}
