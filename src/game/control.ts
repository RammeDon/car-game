import type { Vehicle } from '../physics/vehicle.ts';
import { pedalFor } from '../physics/engine.ts';
import { type Aids, PRESETS } from './aids.ts';

export interface RawInput {
  /** Digital keys, 0/1. */
  left: number; right: number; up: number; down: number; handbrake: number; /** Clutch pedal, 0 or 1. */ clutch?: number;
  /** Analogue pad, used when `analogue` is true. steer: 1 = left. */
  analogue: boolean; steer: number; throttle: number; brake: number;
}

/** Slip a tyre needs for a share `q` of its grip, against its best angle: little for half of it. The last part goes to `most`. */
const slipFor = (q: number, most: number): number => Math.tan(Math.asin(0.96 * q) / 1.257) / 3.0 + (most - 0.55) * q ** 6;

/**
 * Turns keys or a pad into steering like a driver's hands do. The player asks for a corner
 * (how hard to turn), the hands find the wheel angle: the angle the corner needs at this speed, plus
 * opposite lock when the car slides more than the player is asking for. That is also what the car
 * itself does: caster and tyre trail pull the front wheels towards the direction of travel.
 * How much of this happens is up to the player, see `aids.ts`. With everything off the wheel simply follows the keys or the stick.
 */
export class Control {
  steer = 0; throttle = 0; brake = 0;
  /** Smoothed cornering request, -1 to 1. */
  intent = 0;
  /** A fresh start must not inherit a slide, clutch slip or the previous surface. */
  reset(): void {
    this.steer = this.throttle = this.brake = this.intent = this.aim = this.free = 0;
    this.foot = this.ease = this.mu = this.slick = 1;
  }
  /** How far the driver's foot has eased off to keep the wheels turning. */
  foot = 1;
  aids: Aids = { ...PRESETS.full }; private ease = 1; private aim = 0; private mu = 1; private slick = 1; private free = 0;
  /** Extra lock per m/s2, how firmly a slide within the allowed angle is held, yaw damping, and the cornering the tyres can give. */
  tune = { lock: 0.024, /** The same on tarmac, at full stick, as a share of the tyre's best angle. */ crisp: 0.8, hold: 0.30, damp: 0.08, grip: 10.6, /** Without a steering limit: how far past the tyre's best angle the full stick goes. */ past: 1.5, /** Slides: share of the travel direction the wheels follow, how hard they turn the car, how quickly the angle is reached. */ follow: 0.60, turn: 0.42, reach: 3.6, /** Limits: rad/s of extra turning, rad/s of change in the wanted angle. */ quick: 1.0, swing: 1.2, /** How fast a held key winds the steering on, per second. */ keys: 2.7, /** How much slower that gets from 100 to 160 km/h. */ fast: 0.55, /** Keys in a hairpin on tarmac: how fast the steering winds on, off and back alike, and how much of the throttle the foot keeps out of the bend. */ even: 3.5, foot: 0.8 };
  /**
   * Wheel angle for the hands alone, no help: nothing asked, nothing turned. Half the stick gives half the cornering force at any speed, as
   * a tyre needs far less than half its angle for that; the last part goes just past the best grip. When the car slides, the side it slides
   * to opens up as far as the slide goes, so there is always enough opposite lock to catch it.
   */
  private range(car: Vehicle, u: number, v: number, kGrip: number, peak: number): number {
    const max = car.p.maxSteer, q = Math.abs(u), slide = v > 3 ? car.driftAngle : 0, slip = slipFor(q, this.tune.past), corner = Math.atan(car.p.wheelbase * kGrip * q) + Math.atan(peak * slip), open = Math.max(0, slide * Math.sign(u)) * 1.25;
    // Walking pace: simply full lock
    const slow = Math.max(0, Math.min(1, (7 - v) / 4)); return Math.sign(u) * Math.min(max, corner * (1 - slow) + q * max * slow + open * q);
  }
  /** How far to push the stick for a wheel angle in rad: what a practised hand knows. For the simulated drivers. */
  handsFor(car: Vehicle, angle: number): number {
    let mu = 0, peak = 0, n = 0; for (const w of car.wheels) if (w.contact) { mu += w.ground.mu / 0.96; peak += w.ground.latPeak; n++; } const v = Math.max(0.1, car.speed), k = this.tune.grip * (n ? mu / n : 1) / (v * v), sg = Math.sign(angle) || 1; let lo = 0, hi = 1; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (Math.abs(this.range(car, sg * m, v, k, n ? peak / n : 0.15)) < Math.abs(angle)) lo = m; else hi = m; } return sg * hi ** (1 / this.expo);
  }
  /** 1 on tarmac, 0 on loose ground. */
  private get paved(): number { return Math.max(0, Math.min(1, (this.mu - 1.02) / 0.15)); }
  /** Curve of the stick around the middle. Without a steering limit the force is already even, so it needs less of it. */
  private get expo(): number { return 1.12 + 0.23 * this.aids.limit; }
  update(car: Vehicle, raw: RawInput, dt: number, countdown = false): void {
    const v = Math.max(0.1, car.speed), max = car.p.maxSteer, L = car.p.wheelbase;
    const key = raw.left - raw.right; const T0 = this.tune;
    if (raw.analogue) {
      const u = Math.sign(raw.steer) * Math.abs(raw.steer) ** this.expo, st = 12 * dt;
      this.intent += Math.max(-st, Math.min(st, u - this.intent));
    } else {
      // A tap is a small correction, holding builds to full. Reversing is quicker than winding on.
      const reversing = key !== 0 && Math.sign(key) !== Math.sign(this.intent), rate = key === 0 ? 4.2 : reversing ? 6.5 : T0.keys, tight = this.paved * Math.max(0, Math.min(1, (26 - v) / 8)); // tarmac follows at once: in a hairpin a key let go would straighten the car before anyone can press it again
      const st = (rate + (T0.even - rate) * tight) * dt * (key === 0 ? 1 : 1 - T0.fast * Math.max(0, Math.min(1, (v - 27) / 17))) * (1 - 0.35 * (1 - this.aids.limit) * Math.min(1, v / 35)); // a key is all or nothing: gentler the faster the car goes, and with unlimited lock
      this.intent += Math.max(-st, Math.min(st, key - this.intent));
    }
    const u = this.intent, A = this.aids, T = this.tune;
    // What the ground under the wheels gives, compared with packed gravel
    let mu = 0, peak = 0, n = 0; for (const w of car.wheels) if (w.contact) { mu += w.ground.mu / 0.96; peak += w.ground.latPeak; n++; } mu = n ? mu / n : 1; peak = n ? peak / n : 0.15; this.mu += (mu - this.mu) * Math.min(1, dt / 0.12);
    const kMax = Math.tan(max) / L, kGrip = T.grip * this.mu / (v * v);
    const kappa = u * kMax * kGrip / Math.hypot(kMax, kGrip);
    const fade = Math.min(1, Math.max(0, (v - 3) / 6)) * (car.speedForward > 0 ? 1 : 0);
    // Caster pulls the front wheels towards the direction of travel in any car. Steering into the corner holds a slide against that pull, up to the allowed angle.
    const wary = car.p.frontShare === 0 ? A.brake * Math.min(1, Math.max(0, 0.55 - this.slick) * 6) : 0, /* on ice a driven tail cannot be fetched back from far out: catch it earlier */ allowed = -u * A.angle * (1 - 0.65 * wary), slide = car.driftAngle, into = slide * allowed > 0;
    const excess = into ? Math.sign(slide) * Math.max(0, Math.abs(slide) - Math.abs(allowed)) : slide;
    // Extra lock makes the front tyres slip as far as they need to hold. On loose ground much of it does no harm, on tarmac rubber gives most at a few degrees and then lets go: a full stick asks for just past that, half a stick for much less
    const paved = this.paved, loose = T.lock * kappa * v * v, extra = paved ? loose + (Math.sign(u) * peak * slipFor(Math.min(1, Math.abs(kappa / kGrip)), T.crisp) - loose) * paved : loose, grip = Math.atan(L * kappa) + extra, base = grip * A.limit + this.range(car, u, v, kGrip, peak) * (1 - A.limit); let want: number;
    if (A.angle > 0.4 && A.counter > 0) {
      // Slides: up to half the request is clean cornering, beyond that it asks for a slide angle, a little less at high speed. The hands turn
      // the car into the corner until the angle is there and hold it there; letting go of the wheel asks for zero and straightens the car.
      // The handbrake asks for more: the tail comes round until the car points where the road goes.
      const q = Math.abs(u), yank = raw.handbrake > 0.5 && q > 0.3 ? 1 : 0, big = yank || Math.max(0, Math.min(1, (q - 0.45) / 0.5)), wish = -Math.sign(u) * (0.15 * Math.min(1, q / 0.45) + (A.angle * (1 + 0.35 * yank) * Math.max(0.5, Math.min(1, 1 - (v - 24) / 45)) - 0.15) * big * big * (3 - 2 * big));
      // The angle builds up instead of jumping, and the car never turns faster than hands can catch, or it swings round on the way back
      const sure = raw.analogue ? 1.9 : 1, quick = T.quick * (sure + yank), swing = T.swing * (raw.analogue ? 3.2 : 1 + 1.5 * yank) * dt; /* a key is all or nothing, a full stick is meant */ this.aim += Math.max(-swing, Math.min(swing, wish - this.aim)); const spinUp = Math.max(-quick, Math.min(quick, T.reach * (slide - this.aim)));
      const path = (car.accelLat * Math.cos(slide) - car.accelLong * Math.sin(slide)) / Math.max(4, v), servo = T.follow * slide + T.turn * (path - car.yawRate + spinUp) + grip * (1 - Math.min(1, Math.abs(slide) / 0.3)) * (1 - big);
      want = (servo * fade + base * (1 - fade)) * A.counter / max + this.range(car, u, v, kGrip, peak) / max * (1 - A.counter);
      // The hands above only know the angle they want. On tarmac front wheels that are turned further than their grip reaches just plough on
      if (paved) { const way = Math.atan2(car.speedLeft + car.yawRate * L * (1 - car.p.frontWeight), Math.max(1, car.speedForward)), far = 1.5 * peak; want += (Math.max(way - far, Math.min(way + far, want * max)) / max - want) * paved * fade; }
    } else {
      // The corner request fades as the slide grows past the allowed angle, so holding the key never forces a spin
      const over = Math.min(1, Math.abs(excess) / 0.45) * A.counter, hands = (excess + (slide - excess) * T.hold - (car.yawRate - kappa * v) * T.damp) * fade * A.counter;
      want = (base * (1 - over) + hands) / max;
    }
    want = Math.max(-1, Math.min(1, want));
    const step = 5.2 * dt; this.steer += Math.max(-step, Math.min(step, want - this.steer));
    const tgtT = raw.analogue ? raw.throttle : raw.up, tgtB = raw.analogue ? raw.brake : raw.down;
    const ramp = (cur: number, t: number, up: number, dn: number) => cur + Math.max(-dn * dt, Math.min(up * dt, t - cur));
    // Full throttle in a hairpin on tarmac is 15 km/h more in half a second, too much for a key that knows only all or nothing: the foot gives as much as the bend leaves over. Whoever wants to slide or no help keeps all of it
    const bend = raw.analogue || A.angle > 0.4 ? 0 : A.limit * paved * Math.min(1, Math.abs(kappa) * v * v / 8) * Math.max(0, Math.min(1, (22 - v) / 8));
    this.throttle = raw.analogue ? tgtT : ramp(this.throttle, tgtT * (1 - T.foot * bend), 6, 12);
    this.brake = raw.analogue ? tgtB : ramp(this.brake, tgtB, 4.5, 12);
    // Brake foot: hold both axles near their best grip, lighter while cornering so the car still steers, and lighter again once it slides,
    // or the rear locks and comes round. Each wheel counts by the load it carries: in a corner the light inner one locks early and says
    // nothing about how hard the car can still brake.
    const axle = (a: number): number => { let q = 0, n = 1; for (let k = a; k < a + 2; k++) { const w = car.wheels[k]; q += (1 - Math.max(0, car.drive.w[k]) * car.tyre.radius / Math.max(1, Math.abs(car.speedForward))) * w.fz; n += w.fz; } return q / n; };
    const turn = Math.min(1, Math.abs(u)), slideNow = Math.min(1, Math.max(0, Math.abs(car.driftAngle) - 0.10) / 0.25), slip = Math.max(axle(0), axle(2)), best = (0.19 - 0.06 * paved /* tarmac holds best at less */ - 0.05 * turn) * (1 - 0.8 * slideNow);
    if (v > 3) this.foot = Math.max(0.40 - 0.35 * slideNow, Math.min(1, this.foot + Math.max(-12, Math.min(5, (best - slip) * 40)) * dt * A.brake)); else this.foot = Math.min(1, this.foot + 4 * dt);
    if (this.brake < 0.05 || A.brake === 0) this.foot = 1;
    // Throttle foot: a little wheelspin is quick on gravel, a lot only digs. On ice even a careful foot is too much for driven wheels: with
    // anti-lock brakes on, the same help feathers the throttle there, and only there
    const share = car.p.frontShare, first = share === 0 ? 2 : 0, last = share === 1 ? 2 : 4, two = share === 0 || share === 1; let worst = 1; for (let k = first; k < last; k++) if (car.wheels[k].contact) worst = Math.min(worst, car.wheels[k].ground.mu / 0.96); if (!two) worst = this.mu; this.slick += (worst - this.slick) * Math.min(1, dt / (worst < this.slick ? 0.03 : 0.25)); // with two driven wheels, one of them on ice is enough
    const icy = A.brake * Math.min(1, Math.max(0, 0.55 - this.slick) * 6), feather = Math.max(A.traction, 0.9 * icy);
    { let q = 0, n = 1; for (let k = first; k < last; k++) { const w = car.wheels[k]; q += (car.drive.w[k] * car.tyre.radius - car.speedForward) / Math.max(4, Math.abs(car.speedForward)) * w.fz; n += w.fz; } const spin = q / n; /* off the throttle the engine drags the driven wheels, on ice until they nearly stand: the clutch lets them roll */ this.free += ((this.throttle < 0.05 && v > 4 && two ? icy * Math.max(0, Math.min(1, (-spin - 0.035) * 16)) : 0) - this.free) * Math.min(1, dt * 14); const swing = two ? icy * Math.max(0, Math.min(1, (Math.abs(car.driftAngle) - 0.10) / 0.14)) : 0; /* on ice and already sideways: hardly any wheelspin, and quickly */ this.ease = Math.max(0.25 - 0.22 * swing, Math.min(1, this.ease + Math.max(-9 - 16 * swing, Math.min(3.5 - (two ? 2 * icy : 0), (0.13 - 0.09 * swing - spin) * (45 + 60 * swing))) * dt)); if (feather === 0) this.ease = 1; else if (this.throttle < 0.05) this.ease = two ? 1 - 0.5 * icy : 1; /* on ice the foot comes down with care */ }
    const i = car.input; i.steer = this.steer; i.handbrake = raw.handbrake; i.clutch = this.free; car.clutchPedal = raw.clutch ?? 0;
    // Hold first gear even if the brake is pressed before the throttle.
    // Otherwise an automatic can drive backwards against the handbrake before Go.
    if (countdown) {
      i.handbrake = 1;
      i.brake = 0;
      i.throttle = !raw.analogue && raw.up && raw.down ? pedalFor(car.engine.p.launch, car.engine.p) : this.throttle;
      return;
    }
    // A key is all or nothing: on the start line both pedals together hold the revs of the quickest start
    if (car.launchArmed && !raw.analogue && raw.up && raw.down) { i.throttle = pedalFor(car.engine.p.launch, car.engine.p); i.brake = 0; return; }
    // Reverse: brake pedal at standstill selects reverse, as players expect with an automatic gearbox
    if (car.autoShift) {
      const f = car.speedForward;
      if (car.gear > 0 && f < 0.6 && this.brake > 0.5 && this.throttle < 0.1) car.shift(-1); // one step at a time: with wheels that spin the gearbox refuses, and is asked again when they have slowed down
      else if (car.gear === -1 && this.throttle > 0.3 && f > -1.5) { car.shift(1); }
      else if (car.gear === 0) car.shift(this.brake > 0.5 ? -1 : 1);
      if (car.gear === -1) { i.throttle = this.brake; i.brake = this.throttle; return; }
    }
    i.throttle = this.throttle * (1 - (1 - this.ease) * feather); i.brake = this.brake * this.foot;
  }
}
