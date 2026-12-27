/** Throttle body, manifold, torque and rev limiter of any engine here, and for the boxer an inlet restrictor, turbo shaft inertia and anti-lag. */

/** Everything that makes one engine different from another. */
export interface EngineParams {
  /** Engine speeds, full-throttle torque at the crank in Nm, and for a turbo the manifold pressure (bar absolute) that goes with it. */
  rpm: number[]; torque: number[]; press: number[] | null;
  inertia: number; limiter: number; idle: number; /** Drag of its own: Nm, and Nm per rpm. */ friction: [number, number]; /** Engine braking: what pumping against the closed throttle adds at the rev limit, Nm. */ brake: number;
  /** Seconds the manifold takes to fill. One throttle per cylinder is quicker. */ fill: number;
  /** Torque that counts as full load, for the sound. */ peak: number;
  /** How readily fuel goes off in the exhaust without a turbo, 0-1. With one it depends on boost. */ crackle: number;
  /** Fraction of exhaust pulse strength left after the silencer. Affects sound, flame and rumble only. */
  afterfire?: number;
  /** Automatic gearbox. `up`: change up at this speed, plus this much more at full throttle. `brake`, `roll`: change down if the lower gear stays below the first figure and the engine has fallen below the second (`roll`: plus the third at full throttle). */
  shift: { up: [number, number]; brake: [number, number]; roll: [number, number, number]; /** Seconds in which a shift is not taken back, unless the engine really asks for it. Without it the gearbox answers every blink of the throttle. */ hold?: number };
  /** Engine speed for the quickest start. Clutch: where it begins to bite, over how many rpm it closes, and the speeds at which it stays closed. */ launch: number; clutch: [number, number, number, number];
  /** How sluggish the turbo of this engine is, number 17's = 1, and the pressure (bar absolute) a belt-driven compressor adds from idle on, which the turbo takes over later. */ lag?: number; blower?: number;
  /** Set in the workshop: how sluggish the turbo is, how the pedal opens (below 1: more at once), and engine braking. 1 or missing: from the factory. */ spool?: number; pedal?: number; braking?: number;
}

const RPM = [0, 800, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000];
/**
 * Brake torque in Nm once the boost is up. Lazy below 3000, comes in hard towards 4000, strongest from 4000 to 6000, then the air
 * restrictor closes the door: about 80 hp at 2500, 350 from 4500 to 6000 and 255 at 7000. The gear decides which part of it you get.
 */
const TORQUE = [0, 90, 135, 172, 228, 345, 495, 572, 540, 488, 448, 411, 352, 258, 160, 85];
/** Manifold pressure (bar absolute) at which that torque is made. */
const PRESS = [1, 1.05, 1.15, 1.3, 1.55, 2.05, 2.6, 2.9, 2.85, 2.7, 2.55, 2.4, 2.2, 2.0, 1.8, 1.6];

/** Two litres, four cylinders lying flat, one turbo: number 17. */
export const BOXER: EngineParams = {
  rpm: RPM, torque: TORQUE, press: PRESS, inertia: 0.17, limiter: 7400, idle: 1150, friction: [16, 0.0062], brake: 104, fill: 0.04, peak: 640, crackle: 0,
  shift: { up: [5000, 1250], brake: [6900, 5900], roll: [5700, 3000, 1150], hold: 1.3 }, launch: 4700, clutch: [1450, 2300, 1900, 1500],
};
/** 2.3 litres, four in line, no turbo, a throttle for each cylinder: number 30. Pulls evenly and gives its best between 6000 and 8000. */
export const HOWLER: EngineParams = {
  rpm: [0, 1000, 2000, 3000, 4000, 5000, 6000, 6500, 7000, 7500, 8000, 8500, 9000], torque: [0, 112, 168, 212, 248, 276, 294, 300, 297, 284, 258, 210, 140], press: null, inertia: 0.135, limiter: 8300, idle: 1050, friction: [14, 0.0050], brake: 84, fill: 0.018, peak: 335, crackle: 0.55,
  shift: { up: [5100, 2750], brake: [7900, 6900], roll: [6800, 3100, 2400], hold: 1.3 }, launch: 3600, clutch: [1700, 2900, 2450, 1900],
};
/** 1.6 litres, four in line, no turbo: number 6. Hardly anything below 5500, then a scream up to 9600. */
export const SCREAMER: EngineParams = {
  rpm: [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 7500, 8000, 8500, 9000, 9500, 10000], torque: [0, 56, 80, 102, 122, 142, 164, 180, 184, 184, 180, 171, 154, 120], press: null, inertia: 0.075, limiter: 9600, idle: 1700, friction: [10, 0.0034], brake: 56, fill: 0.015, peak: 204, crackle: 0.75,
  shift: { up: [5900, 3400], brake: [9200, 8000], roll: [7900, 3850, 3050], hold: 1.3 }, launch: 4200, clutch: [2500, 3500, 3400, 2700],
};

export function lerpTable(xs: number[], ys: number[], x: number): number {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) {
    const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
  }
  return ys[ys.length - 1];
}

export const fullTorque = (rpm: number, p: EngineParams = BOXER) => lerpTable(p.rpm, p.torque, rpm);
/** At part throttle the turbo makes less pressure. This much of the difference is made up for by opening further. */
const PULL = 0.1;

/** How far to press the throttle with the clutch open to hold an engine speed, and for the quickest start. */
export const pedalFor = (rpm: number, p: EngineParams): number => Math.max(0, Math.min(1, (rpm - p.idle) / (p.limiter + 250 - p.idle))) * 0.97;
/** The other way round: the engine speed a pedal asks for. Full throttle asks for more than the limiter allows. */
export const revsFor = (pedal: number, p: EngineParams): number => p.idle + (p.limiter + 250 - p.idle) * Math.min(1, pedal / 0.97);

/** `bangs`: strength 0-1 of every shot from the exhaust since the last look. */
export interface EngineEvents { bangs: number[]; blowOff: number }

export class Engine {
  readonly inertia: number; readonly limiter: number; readonly idle: number; readonly turbocharged: boolean; omega: number;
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
  /** With the clutch open the pedal asks for revs instead of torque, and the electronics hold them. 0: the clutch is closed. */ request = 0; /** Engine braking as set in the workshop, 1 = from the factory. */ private braking = 1;
  /** 0-1: the driven wheels are about to lock, so the electronics take the engine braking back. */ relief = 0;
  cut = false; /** On the rev limiter: only some of the ignitions are dropped, so it roars and stutters. */ limiting = false;
  torque = 0;
  /** 0-1, current combustion load, used by sound. */
  load = 0;
  events: EngineEvents = { bangs: [], blowOff: 0 };
  private limiterTimer = 0;
  /** Shots on their way (seconds until each fires, strength), how much fuel went through lately, and time off the throttle. */
  private shots: { t: number; a: number }[] = []; private fuel = 0; private lifted = 9; private wasCut = false; private limitClock = 0;
  private lastThrottle = 0; private vent = 0; private wasShift = false; private lastRpm = 0; private readonly lazy: number;
  private seed = 1234567;

  constructor(readonly p: EngineParams = BOXER) { this.lazy = 1.55 * (p.lag ?? 1) * (p.spool ?? 1); this.braking = p.braking ?? 1; this.inertia = p.inertia; this.limiter = p.limiter; this.idle = p.idle; this.omega = p.idle * Math.PI / 30; this.turbocharged = p.press !== null; if (!p.press) this.turbo = this.spin = 0; }
  get rpm(): number { return this.omega * 30 / Math.PI; }
  get boost(): number { return this.charge - 1; }

  private rnd(): number { this.seed = (Math.imul(this.seed, 1103515245) + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }

  /**
   * Unburnt fuel going off in the hot exhaust, the way a WRC car with anti-lag does it: one hard shot on most full-throttle
   * gear changes, an irregular burst when the driver lifts at high revs with the first shot the hardest, then a few crackles that
   * die away. Rapid small shots on the limiter. Only makes events for the sound, the torque does not know about it.
   */
  private bang(h: number, throttle: number, cut: boolean, limiting: boolean, overrun: boolean, rpm: number): void {
    const heat = (this.turbocharged ? Math.min(1, 0.25 + this.turbo) : this.p.crackle) * Math.min(1, Math.max(0, (rpm - 1800) / 3600)), shots = this.shots, r = () => this.rnd();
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
    if (limiting) { this.limitClock -= h; if (this.limitClock <= 0) { this.limitClock = 0.055 + r() * 0.06; if (r() < (this.request ? 0.4 : 0.75)) shots.push({ t: 0, a: (this.request ? 0.10 + 0.22 * r() : 0.25 + 0.4 * r()) * Math.max(0.5, heat) }); } }
    for (let i = shots.length - 1; i >= 0; i--) {
      if ((shots[i].t -= h) > 0) continue;
      const strength = shots[i].a * (this.p.afterfire ?? 1);
      if (strength > 0.05 && this.events.bangs.length < 8) this.events.bangs.push(Math.min(1, strength));
      shots.splice(i, 1);
    }
  }

  /** Turbine and compressor. */
  private wind(h: number, rpm: number, overrun: boolean, cut: boolean): void {
    const flow = (rpm / 7000) * (this.manifold / 2.4), target = lerpTable(this.p.rpm, this.p.press!, rpm);
    let exhaust = flow;
    if (this.antiLag && rpm > 2100 && (overrun || cut || this.request > 2500)) exhaust = Math.max(exhaust, 0.05 + 0.10 * (rpm / 7000));
    const wastegate = Math.min(1, Math.max(0, (this.charge - target + 0.02) * 9));
    const pt = 2.95 * Math.pow(exhaust, 1.12) * (1 - 0.94 * wastegate);
    const n = this.turbo;
    const pc = 1.15 * Math.max(flow, 0.14) * n * n + 0.30 * n * n * n + 0.012;
    this.turbo = Math.min(1.12, Math.sqrt(Math.max(0.0025, n * n + 2 * (pt - pc) * h / this.lazy)));
    const belt = this.p.blower ? 1 + (this.p.blower - 1) * Math.min(1, Math.max(0, (rpm - 700) / 1900)) * (0.25 + 0.75 * Math.min(1, this.manifold)) : 1; // compressor on a belt: there at once, but no more with more revs
    this.charge += (Math.max(belt, 1 + 2.05 * this.turbo * this.turbo) - this.charge) * Math.min(1, h / 0.035);
  }

  /** Advances turbo and manifold, returns the crank torque in Nm. */
  update(h: number, throttleIn: number, cutIgnition: boolean): number {
    const rpm = Math.max(300, this.rpm);
    // Idle control
    let throttle = throttleIn; const rise = (rpm - this.lastRpm) / h; this.lastRpm = rpm;
    if (this.request > 0) throttle = Math.max(0, Math.min(1, 0.08 + (this.request - rpm - rise * (this.p.fill + 0.03)) / (this.limiter * 0.10)));
    const idleErr = (this.idle - rpm) / 400;
    if (throttle < 0.25 && idleErr > -0.5) throttle = Math.max(throttle, Math.min(0.53, 0.07 + 0.23 * (idleErr + 0.5))); // also what keeps nearly locked wheels turning under hard braking

    if (rpm > this.limiter) this.limiterTimer = 0.035;
    this.limiterTimer -= h;
    const limiting = this.limiting = this.limiterTimer > 0;
    const cut = cutIgnition || limiting;
    this.cut = cut;
    const overrun = throttleIn < 0.03 && rpm > 1700;

    if (this.turbocharged) this.wind(h, rpm, overrun, cut); const target = this.p.press ? lerpTable(this.p.rpm, this.p.press, rpm) : 1;
    // Throttle body and manifold filling
    // The pedal asks for a share of the torque this engine speed can give, as the electronics of a rally car do it: half the pedal is half
    // the pull. The first bit only covers the engine's own friction. The share is taken of the air that is there, so the turbo keeps its lag
    const pedal = this.p.pedal && !this.request ? Math.min(1, throttle) ** this.p.pedal : Math.min(1, throttle), fric = this.p.friction[0] + this.p.friction[1] * rpm, full = lerpTable(this.p.rpm, this.p.torque, rpm) + fric, ask = (fric * Math.min(1, pedal / 0.08) + (full - fric) * pedal) / full, over = this.turbocharged ? 0.08 : 0, air = Math.min(this.charge, target + over), most = target + over;
    const pm = Math.max(0.28, Math.min(air, 0.15 + (air + (most - air) * PULL - 0.15) * ask));
    this.manifold += (pm - this.manifold) * Math.min(1, h / this.p.fill);

    if (this.turbocharged) { const gas = Math.max(0, Math.min(1, (this.manifold - 0.55) / 1.4)), press = Math.sqrt(Math.max(0, Math.min(1, (this.charge - 1) / 1.3))), aim = Math.min(1, 0.10 + 0.16 * rpm / 7000 + (0.16 + 0.66 * rpm / 7000) * press * (0.25 + 0.75 * gas)); this.spin += (aim - this.spin) * Math.min(1, h / (aim > this.spin ? 0.16 : 0.46)); }
    // The valve lets the trapped air out when the throttle closes, and a short puff on a gear change under boost
    if (throttleIn < 0.2 && this.lastThrottle >= 0.2 && this.charge > 1.25) { this.events.blowOff = Math.min(1, (this.charge - 1) / 1.5); this.vent = 0.13; } else if (cutIgnition && !this.wasShift && throttleIn > 0.5 && this.charge > 1.7) this.events.blowOff = Math.min(0.42, (this.charge - 1) / 3.4);
    this.wasShift = cutIgnition; this.vent = Math.max(0, this.vent - h);
    this.lastThrottle = throttleIn;

    let ti = full * Math.max(0, (this.manifold - 0.15) / (target - 0.15));
    if (cut || overrun) ti = 0;
    // For the ear. Turning freely the engine makes next to no torque, but it still breathes and fires through an open throttle
    this.load = limiting && !cutIgnition ? 0.80 * throttleIn : this.request > 0 && !cutIgnition ? Math.max(ti / this.p.peak, 0.24 + 0.46 * throttleIn) : ti / this.p.peak;

    this.bang(h, throttleIn, cutIgnition, limiting, overrun, rpm);
    const back = this.request > 0 && rpm > this.request + 60; // turning too fast for what the pedal asks: pump, or it would only drift down
    this.torque = ti * (back ? 0.4 : 1) - fric - (overrun || back ? this.p.brake * this.braking * (0.2 + 0.8 * rpm / this.limiter) * (1 - 0.78 * this.relief) : 0);
    return this.torque;
  }
}
