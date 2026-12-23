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
 * `assist` sets how large a slide may get before it is caught.
 */
export class Control {
  steer = 0; throttle = 0; brake = 0;
  /** Smoothed cornering request, -1 to 1. */
  intent = 0;
  /** How far the driver's foot has eased off to keep the wheels turning. */
  foot = 1;
  assistKeys = 1; assistPad = 1;
  /** Slide angle accepted at full request (rad), extra lock per m/s2, and how firmly a slide within that limit is held. */
  tune = { slide: 0.32, lock: 0.024, hold: 0.30, damp: 0.08, grip: 8.2 };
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
    // Caster pulls the front wheels towards the direction of travel in any car. Steering into the corner holds a slide against
    // that pull: about 18 degrees with full help, far more with less, down to a spin if the player asks for it.
    const allowed = -u * this.tune.slide * (1 + 2.2 * (1 - assist)), slide = car.driftAngle;
    const excess = slide * allowed > 0 ? Math.sign(slide) * Math.max(0, Math.abs(slide) - Math.abs(allowed)) : slide;
    // The corner request fades as the slide grows past that, so holding the key never forces a spin
    const over = Math.min(1, Math.abs(excess) / 0.45) * assist;
    const hands = (excess + (slide - excess) * this.tune.hold - (car.yawRate - kappa * v) * this.tune.damp * (0.4 + 0.6 * assist)) * fade;
    const want = Math.max(-1, Math.min(1, (base * (1 - over) + hands) / max));
    const step = 3.4 * dt; this.steer += Math.max(-step, Math.min(step, want - this.steer));
    const tgtT = raw.analogue ? raw.throttle : raw.up, tgtB = raw.analogue ? raw.brake : raw.down;
    const ramp = (cur: number, t: number, up: number, dn: number) => cur + Math.max(-dn * dt, Math.min(up * dt, t - cur));
    this.throttle = raw.analogue ? tgtT : ramp(this.throttle, tgtT, 6, 12);
    this.brake = raw.analogue ? tgtB : ramp(this.brake, tgtB, 4.5, 12);
    // Brake foot: hold both axles near their best grip, lighter while cornering so the car still steers, and lighter again once it slides,
    // or the rear locks and comes round. Each wheel counts by the load it carries: in a corner the light inner one locks early and says
    // nothing about how hard the car can still brake.
    const axle = (a: number): number => { let q = 0, n = 1; for (let k = a; k < a + 2; k++) { const w = car.wheels[k]; q += (1 - Math.max(0, car.drive.w[k]) * car.tyre.radius / Math.max(1, Math.abs(car.speedForward))) * w.fz; n += w.fz; } return q / n; };
    const turn = Math.min(1, Math.abs(u)), slideNow = Math.min(1, Math.max(0, Math.abs(car.driftAngle) - 0.10) / 0.25), slip = Math.max(axle(0), axle(2)), best = (0.40 - 0.17 * turn) * (1 - 0.8 * slideNow);
    if (v > 3) this.foot = Math.max(0.40 - 0.35 * slideNow, Math.min(1, this.foot + Math.max(-12, Math.min(5, (best - slip) * 40)) * dt * assist)); else this.foot = Math.min(1, this.foot + 4 * dt);
    if (this.brake < 0.05) this.foot = 1;
    const i = car.input; i.steer = this.steer; i.handbrake = raw.handbrake;
    // Reverse: brake pedal at standstill selects reverse, as players expect with an automatic gearbox
    if (car.autoShift) {
      const f = car.speedForward;
      if (car.gear > 0 && f < 0.6 && this.brake > 0.5 && this.throttle < 0.1) { while (car.targetGear > -1 && car.shiftTimer <= 0) car.shift(-1); }
      else if (car.gear === -1 && this.throttle > 0.3 && f > -1.5) { car.shift(1); }
      else if (car.gear === 0) car.shift(this.brake > 0.5 ? -1 : 1);
      if (car.gear === -1) { i.throttle = this.brake; i.brake = this.throttle; return; }
    }
    i.throttle = this.throttle; i.brake = this.brake * this.foot;
  }
}
