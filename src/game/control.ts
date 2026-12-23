import type { Vehicle } from '../physics/vehicle.ts';

export interface RawInput {
  /** Digital keys, 0/1. */
  left: number; right: number; up: number; down: number; handbrake: number;
  /** Analogue pad, used when `analogue` is true. steer: 1 = left. */
  analogue: boolean; steer: number; throttle: number; brake: number;
}

/**
 * Turns keys or a pad into steering like a driver's hands do. The player asks for a corner
 * (how hard to turn), the hands find the wheel angle: the angle the corner needs at this speed, plus
 * opposite lock when the car slides more than the player is asking for. That is also what the car
 * itself does: caster and tyre trail pull the front wheels towards the direction of travel.
 * `assist` scales the hands: 0 is raw wheel angle.
 */
export class Control {
  steer = 0; throttle = 0; brake = 0;
  /** Smoothed cornering request, -1 to 1. */
  intent = 0;
  /** How far the driver's foot has eased off to keep the wheels turning. */
  foot = 1;
  /** Braking in a big slide makes the car spin, so the foot also lifts then. */
  private easeOff = 0;
  assistKeys = 1; assistPad = 0.7;
  /** Slide angle accepted at full request (rad), extra lock per m/s2, and how firmly a slide within that limit is held. */
  tune = { slide: 0.32, lock: 0.024, hold: 0.30, damp: 0.08, grip: 8.2, catch: 1.5, ease: 1 };
  update(car: Vehicle, raw: RawInput, dt: number): void {
    const v = Math.max(0.1, car.speed), max = car.p.maxSteer, L = car.p.wheelbase;
    const key = raw.left - raw.right;
    if (raw.analogue) {
      const u = Math.sign(raw.steer) * Math.abs(raw.steer) ** 1.35, st = 12 * dt;
      this.intent += Math.max(-st, Math.min(st, u - this.intent));
    } else {
      // A tap is a small correction, holding builds to full. Reversing is quicker than winding on.
      const reversing = key !== 0 && Math.sign(key) !== Math.sign(this.intent);
      const st = (key === 0 ? 4.2 : reversing ? 6.5 : 2.7) * dt;
      this.intent += Math.max(-st, Math.min(st, key - this.intent));
    }
    const u = this.intent, assist = raw.analogue ? this.assistPad : this.assistKeys;
    const kMax = Math.tan(max) / L, kGrip = this.tune.grip / (v * v);
    const kappa = u * kMax * kGrip / Math.hypot(kMax, kGrip);
    const base = Math.atan(L * kappa) + this.tune.lock * kappa * v * v;
    const fade = Math.min(1, Math.max(0, (v - 3) / 6)) * (car.speedForward > 0 ? 1 : 0);
    // Holding into the corner accepts a slide of up to about 14 degrees before the hands correct
    const allowed = -u * this.tune.slide, slide = car.driftAngle;
    const excess = slide * allowed > 0 ? Math.sign(slide) * Math.max(0, Math.abs(slide) - Math.abs(allowed)) : slide;
    // The corner request fades as the slide grows past that, so holding the key never forces a spin
    const over = Math.min(1, Math.abs(excess) / 0.45);
    const hands = (excess * this.tune.catch + (slide - excess) * this.tune.hold - (car.yawRate - kappa * v) * this.tune.damp) * assist * fade;
    const raw0 = u * Math.min(max, 0.23 + 2.6 / Math.max(3, v));
    const want = Math.max(-1, Math.min(1, (base * assist * (1 - over) + raw0 * (1 - assist) + hands) / max));
    const step = 3.4 * dt; this.steer += Math.max(-step, Math.min(step, want - this.steer));
    const tgtT = raw.analogue ? raw.throttle : raw.up, tgtB = raw.analogue ? raw.brake : raw.down;
    const ramp = (cur: number, t: number, up: number, dn: number) => cur + Math.max(-dn * dt, Math.min(up * dt, t - cur));
    this.throttle = raw.analogue ? tgtT : ramp(this.throttle, tgtT, 6, 12);
    this.brake = raw.analogue ? tgtB : ramp(this.brake, tgtB, 4.5, 12);
    // Brake foot: ease off when the front wheels stop turning, more so while cornering, so the car still steers.
    let lock = 0; for (let k = 0; k < 2; k++) lock = Math.max(lock, 1 - Math.max(0, car.drive.w[k]) * car.tyre.radius / Math.max(1, Math.abs(car.speedForward)));
    const okLock = 0.42 - 0.24 * Math.min(1, Math.abs(u));
    if (v > 3 && lock > okLock) this.foot = Math.max(0.22, this.foot - 9 * dt * assist); else this.foot = Math.min(1, this.foot + 4 * dt);
    const drifting = Math.min(1, Math.max(0, (Math.abs(slide) - 0.26) / 0.30)) * this.tune.ease * assist * fade; this.easeOff += (drifting - this.easeOff) * Math.min(1, dt * 14);
    const i = car.input; i.steer = this.steer; i.handbrake = raw.handbrake;
    // Reverse: brake pedal at standstill selects reverse, as players expect with an automatic gearbox
    if (car.autoShift) {
      const f = car.speedForward;
      if (car.gear > 0 && f < 0.6 && this.brake > 0.5 && this.throttle < 0.1) { while (car.targetGear > -1 && car.shiftTimer <= 0) car.shift(-1); }
      else if (car.gear === -1 && this.throttle > 0.3 && f > -1.5) { car.shift(1); }
      else if (car.gear === 0) car.shift(this.brake > 0.5 ? -1 : 1);
      if (car.gear === -1) { i.throttle = this.brake; i.brake = this.throttle; return; }
    }
    i.throttle = this.throttle; i.brake = this.brake * this.foot * (1 - 0.75 * this.easeOff);
  }
}
