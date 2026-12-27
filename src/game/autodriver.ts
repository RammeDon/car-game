import { SURFACES } from '../physics/surface.ts';
import type { Vehicle } from '../physics/vehicle.ts';
import type { RoadPoint, Way } from './stage.ts';

/** What a driver makes of patches of ice: counts on the worst within the next metres, and a little before. */
function smoothed(g: Float32Array): Float32Array { const n = g.length, o = new Float32Array(n); for (let i = 0; i < n; i++) { let a = 0, m = 9, k = 0; for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 14); j++) { a += g[j]; m = Math.min(m, g[j]); k++; } o[i] = 0.45 * a / k + 0.55 * m; } return o; }

/** Drives the stage: used by the benchmark, the replay demo and the tests. */
export class AutoDriver {
  readonly target: Float32Array;
  private rp: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 };
  s = 0; offRoad = 0;
  private slow = 0; private foot = 1;

  private trim = 0; constructor(private stage: Way, private car: Vehicle, public pace = 1) {
    const n = stage.n, v = this.target = new Float32Array(n);
    const hold = (car.p.grip ?? 1) * (car.p.street && !stage.grip ? 0.78 : 1) /* on loose stones with the wrong tyres */, /* softer, wider tyres: later on the brakes, faster round the bend */ aLat = 7.6 * pace * hold, aBrake = 6.2 * pace * hold, aAcc = 6.5, winter = stage.grip ? smoothed(stage.grip(car.p.street)) : null; // on the mountain: grip along the line against dry tarmac
    for (let i = 0; i < n; i++) {
      let k = 0; for (let j = -3; j <= 3; j++) k = Math.max(k, Math.abs(stage.kv[Math.max(0, Math.min(n - 1, i + j))]));
      // Line cutting opens the corner a little
      k *= 0.93;
      // Crests unload the tyres, compressions load them
      const a = Math.max(8, Math.min(n - 9, i)), kv = (stage.py[a + 8] - 2 * stage.py[a] + stage.py[a - 8]) / 64;
      let mud = 0; for (let j = -4; j <= 12; j += 4) mud = Math.max(mud, stage.mud[Math.max(0, Math.min(n - 1, i + j))]); const grip = winter ? aLat * 1.12 * winter[i] : aLat * (1 - 0.45 * Math.min(1, mud * 1.15));
      const jump = stage.data.origin ? stage.data.notes.find(q => (q.extra === 'big' || q.extra === 'jump') && i > q.s - 70 && i < q.s + 145) : undefined; // on the fast stage jumps are taken flat out
      let vm = Math.min(56 * pace * hold ** 2, Math.sqrt(grip / Math.max(k + (jump ? 0 : Math.max(0, -kv) * 0.35), 1e-4)));
      if (jump) vm = Math.min(vm, (jump.extra === 'big' ? 46 : 43) * Math.min(1.06, 0.5 + pace * 0.55)); else if (kv < 0) vm = Math.min(vm, Math.sqrt(9.81 * 1.5 / -kv));
      v[i] = vm;
    }
    for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * (winter ? Math.max(0.5, aBrake * winter[i] * 0.92 + 9.81 * (stage.py[i + 1] - stage.py[i])) : aBrake * (1 - 0.4 * stage.mud[i])))); // downhill the slope pushes
    for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * aAcc) + 3);
    // Rally stages end in a stop control. On a closed lap the line is on a straight.
    if (!stage.data.circuit) for (let i = n - 60; i < n; i++) v[i] = Math.min(v[i], Math.max(0, (n - 25 - i)) * 0.6);
  }

  update(dt: number): void {
    const c = this.car, st = this.stage, inp = c.input, p = this.rp;
    if (!st.project(c.px, c.pz, p)) return;
    this.s = p.s; this.offRoad = Math.max(0, p.dist - st.at(st.w, p.s) / 2);
    const speed = c.speed, L = c.p.wheelbase;
    // Path direction and curvature a little ahead, to allow for steering and tyre delay
    const soon = c.p.street ? 0.1 : 1 /* street tyres answer sooner */, sA = Math.min(st.n - 2, p.s + 1.5 + speed * 0.20 * soon), sK = Math.min(st.n - 2, p.s + 2 + speed * 0.24 * soon);
    const slope = (st.at(st.line, sA + 1) - st.at(st.line, sA - 1)) / 2;
    const path = st.at(st.hd, sA) + slope, kappa = st.at(st.kv, sK);
    const vel = speed > 2 ? Math.atan2(c.vx, c.vz) : c.yaw;
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const eHead = wrap(path - vel), eLat = st.at(st.line, p.s) - p.d;
    // Extra lock to generate slip at the front as cornering load rises
    const ff = Math.atan(L * kappa) + 0.013 * (this.stage.grip ? Math.min(1, (c.wheels[0].ground.latPeak + c.wheels[1].ground.latPeak) / 2 / SURFACES[0].latPeak) * (c.p.street ? 0.7 : 1) : 1) * kappa * speed * speed; // tarmac needs less of it
    // Between walls it learns from staying off the line: number 6 turns in more than it is asked to when it rolls into a bend
    const firm = this.stage.grip ? Math.max(0, Math.min(1, (Math.min(c.wheels[0].ground.mu, c.wheels[1].ground.mu, c.wheels[2].ground.mu, c.wheels[3].ground.mu) - 0.7) * 3)) : 0; // on ice every correction is one too many
    this.trim = Math.max(-0.14, Math.min(0.14, this.trim * (1 - dt * (0.8 + 5 * (1 - firm))) + eLat * dt * 0.08 * firm));
    const steer = ff + this.trim + eHead * 0.95 + Math.atan(eLat * 1.0 / (2.5 + speed * 0.55)) + c.driftAngle * 0.95 - (c.yawRate - kappa * speed) * 0.085;
    inp.steer = Math.max(-1, Math.min(1, steer / c.p.maxSteer));

    const v = st.at(this.target, Math.min(st.n - 2, p.s + speed * 0.12)), dv = v - speed;
    const slide = Math.abs(c.driftAngle);
    const wide = speed > v * 0.75 ? Math.max(0, Math.abs(eLat) - 1.1) : 0;
    inp.throttle = dv > -0.5 ? Math.min(1, (dv + 0.5) * 0.5) * (slide > 0.5 ? 0.6 : 1) / (1 + wide * 1.5) : 0;
    if (c.p.frontShare === 0 || c.p.frontShare === 1) { // two driven wheels: as much throttle as they can hold, less while the tail is out
      const a = c.p.frontShare === 1 ? 0 : 2; let spin = 0; for (const k of [a, a + 1]) spin = Math.max(spin, (c.drive.w[k] * c.tyre.radius - c.speedForward) / Math.max(5, speed)); const most = a ? 0.13 : 0.15; this.foot = Math.max(0.12, Math.min(1, this.foot + Math.max(-9, Math.min(3, (most - spin) * 30)) * dt)); inp.throttle *= this.foot * (a ? 1 / (1 + Math.max(0, slide - 0.10) * 5) : 1);
    }
    inp.brake = dv < -0.5 ? Math.min(0.85, -dv * 0.28) : 0; inp.handbrake = 0;
    // Self recovery if stuck
    this.slow = speed < 1.2 && v > 3 ? this.slow + dt : 0;
  }
  get stuck(): boolean { return this.slow > 3; }
  /** Seconds without getting anywhere. */ get waiting(): number { return this.slow; }
}

/** Where a person looks: how hard to turn, -1 to 1, to reach a point ahead on the line, allowing for their own reaction time. */
function aim(st: Way, c: Vehicle, s: number, lead: number): number {
  const v = Math.max(4, c.speed), look = 5 + v * (0.72 + 0.028 * Math.max(0, v - 28)), /* the faster, the farther ahead */ sT = Math.min(st.n - 2, s + look + v * lead), yaw = st.at(st.hd, sT), off = st.at(st.line, sT);
  const tx = st.at(st.px, sT) + Math.cos(yaw) * off - c.px - c.vx * lead, tz = st.at(st.pz, sT) - Math.sin(yaw) * off - c.pz - c.vz * lead;
  const turning = c.speed > 4 ? (c.accelLat * Math.cos(c.driftAngle) - c.accelLong * Math.sin(c.driftAngle)) / c.speed : 0, vel = (c.speed > 2 ? Math.atan2(c.vx, c.vz) : c.yaw) + Math.max(-0.12, Math.min(0.12, turning * lead)), e = Math.atan2(tx, tz) - vel;
  // On the winter mountain a person asks for more when the tyres give less
  let hold = 1; if (st.grip) { let m = 0, k = 0; for (const w of c.wheels) if (w.contact) { m += w.ground.mu; k++; } if (k) hold = Math.min(c.p.street ? 1.35 : 1.1, m / k / 0.96); }
  return 2 * Math.sin(Math.atan2(Math.sin(e), Math.cos(e))) / Math.hypot(tx, tz) * v * v / (9.4 * hold);
}

/** A person with a gamepad: smooth input, 0.15 s late, slightly imprecise. */
export class PadBot {
  steer = 0; throttle = 0; brake = 0; private ideal: AutoDriver; private queue: [number, number, number][] = []; private t = 0;
  constructor(private stage: Way, private car: Vehicle, pace: number) { this.ideal = new AutoDriver(stage, car, pace); }
  get s(): number { return this.ideal.s; } get offRoad(): number { return this.ideal.offRoad; } get stuck(): boolean { return this.ideal.stuck; }
  update(dt: number): void {
    const c = this.car, keep = { ...c.input }; this.ideal.update(dt); const w = { ...c.input }; Object.assign(c.input, keep); this.t += dt;
    const u = Math.max(-1, Math.min(1, aim(this.stage, c, this.s, 0.18) * 1.05 + 0.05 * Math.sin(this.t * 7.3) * Math.sin(this.t * 2.1))); this.queue.push([Math.sign(u) * Math.abs(u) ** (1 / 1.35), w.throttle, w.brake]);
    if (this.queue.length > 0.15 / dt) { const q = this.queue.shift()!, k = Math.min(1, dt / 0.05); this.steer += (q[0] - this.steer) * k; this.throttle += (q[1] - this.throttle) * k; this.brake += (q[2] - this.brake) * k; }
  }
}

/** A practised driver with every aid off: finds the opposite lock alone, 0.15 s late, through a stick that moves the wheel directly. */
export class SkilledBot {
  steer = 0; throttle = 0; brake = 0; private ideal: AutoDriver; private queue: [number, number, number][] = [];
  constructor(stage: Way, private car: Vehicle, pace: number, private hands: (angle: number) => number, private delay = 0.15) { this.ideal = new AutoDriver(stage, car, pace); }
  get s(): number { return this.ideal.s; } get offRoad(): number { return this.ideal.offRoad; } get stuck(): boolean { return this.ideal.stuck; }
  update(dt: number): void {
    const c = this.car, keep = { ...c.input }; this.ideal.update(dt); const w = { ...c.input }; Object.assign(c.input, keep);
    this.queue.push([this.hands(w.steer * c.p.maxSteer), w.throttle * 0.9, w.brake * 0.8]);
    if (this.queue.length > this.delay / dt) { const q = this.queue.shift()!, k = Math.min(1, dt / 0.04); this.steer += (q[0] - this.steer) * k; this.throttle += (q[1] - this.throttle) * k; this.brake += (q[2] - this.brake) * k; }
  }
}

/**
 * A person on a keyboard: on/off keys, about 0.2 s reaction, nine decisions per second.
 * Tests that the car is drivable without analogue control.
 */
export class KeyboardBot {
  left = false; right = false; up = false; down = false;
  private clock = 0; private delay = 0; private pending = [false, false, false, false];
  private ideal: AutoDriver; lead = 0.22; /** Seconds of backing out left, after running nose first into a wall. */ private out = 0;
  constructor(private stage: Way, private car: Vehicle, pace: number, private intent: () => number) { this.ideal = new AutoDriver(stage, car, pace); }
  get s(): number { return this.ideal.s; } get offRoad(): number { return this.ideal.offRoad; } get stuck(): boolean { return this.ideal.stuck; }
  update(dt: number): void {
    const c = this.car, keep = { ...c.input }; this.ideal.update(dt); const w = { ...c.input }; Object.assign(c.input, keep);
    this.clock -= dt; this.delay -= dt;
    if (this.clock <= 0) {
      this.clock = 0.11; this.delay = 0.10;
      const need = aim(this.stage, c, this.s, this.lead), now = this.intent();
      this.pending = [need - now > 0.10, need - now < -0.10, w.throttle > 0.25, w.brake > 0.12];
    }
    if (this.delay <= 0) [this.left, this.right, this.up, this.down] = this.pending;
    if (this.stage.grip && this.ideal.waiting > 0.8 && this.out <= 0) this.out = 2.2; if (this.out > 0) { this.out -= dt; const need = aim(this.stage, c, this.s, 0); [this.left, this.right, this.up, this.down] = [need < 0, need > 0, false, true]; }
  }
}
