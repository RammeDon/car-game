/** Scripted drives. Each returns plain numbers so tests and the metrics report share them. */
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { CAR17, type CarPhysics, type Vehicle } from '../../src/physics/vehicle.ts';
import { Control } from '../../src/game/control.ts';
import { pedalFor } from '../../src/physics/engine.ts';
import { frictionCurve, GRAVEL_TYRE, tyreForce } from '../../src/physics/tyre.ts';
import { makeSample, setSurface } from '../../src/physics/surface.ts';

export const KMH = 3.6;
export const flat = (surface = 0, rough = 1) => new TestGround(surface, rough);

export async function settle(sim: Sim, t = 1): Promise<void> { for (let i = 0; i < t / DT; i++) sim.step(); }

export async function accel(surface = 0, car: CarPhysics = CAR17): Promise<{ t100: number; t60: number; dist: number; shifts: number; peakG: number; maxSpin: number }> {
  const sim = await Sim.create(flat(surface), { car }); const c = sim.car;
  c.reset(0, 0, 0); await settle(sim);
  c.input.handbrake = 1; c.input.throttle = pedalFor(car.engine.launch, car.engine); await settle(sim, 1.6);
  c.input.handbrake = 0; c.input.throttle = 1; const z0 = c.pz;
  let t = 0, t60 = 0, peakG = 0, maxSpin = 0;
  while (c.speedForward * KMH < 100 && t < 15) {
    if (car !== CAR17) c.input.steer = Math.max(-1, Math.min(1, (c.driftAngle * 1.4 - c.yawRate * 0.15 - c.yaw * 0.5) / c.p.maxSteer)); // two driven wheels want a hand on the wheel
    sim.step(); t += DT; peakG = Math.max(peakG, c.accelLong / 9.81);
    maxSpin = Math.max(maxSpin, c.drive.w[0] * c.tyre.radius / Math.max(2, c.speedForward));
    if (!t60 && c.speedForward * KMH >= 60) t60 = t;
  }
  return { t100: t, t60, dist: c.pz - z0, shifts: c.shiftCount, peakG, maxSpin };
}

export async function brake(surface = 0, pedal = 1, car: CarPhysics = CAR17): Promise<{ dist: number; time: number; yaw: number }> {
  const sim = await Sim.create(flat(surface), { car }); const c = sim.car;
  c.reset(0, 0, 0, 100 / KMH, 3); await settle(sim, 0.5);
  while (c.speedForward * KMH < 100) { c.input.throttle = 1; sim.step(); }
  c.input.throttle = 0; c.input.brake = pedal;
  const z0 = c.pz, x0 = c.px; let t = 0;
  while (c.speedForward > 0.3 && t < 12) { sim.step(); t += DT; }
  return { dist: Math.hypot(c.pz - z0, c.px - x0), time: t, yaw: Math.abs(c.yaw) * 57.3 };
}

/** Braking through the player's controls for one second at 90 km/h with a held steering request: deceleration (g), path change and slide (deg). */
export async function brakeTurn(steer: number, surface = 0): Promise<{ g: number; turned: number; slide: number }> {
  const sim = await Sim.create(new TestGround(surface, 1)), c = sim.car, ctl = new Control(); c.reset(0, 0, 0, 25, 4); c.input.throttle = 0.3; await settle(sim, 0.5);
  const v0 = c.speed, y0 = Math.atan2(c.vx, c.vz); let slide = 0;
  for (let t = 0; t < 1; t += DT) { ctl.update(c, { left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: true, steer, throttle: 0, brake: 1 }, DT); sim.step(); slide = Math.max(slide, Math.abs(c.driftAngle) * 57.3); }
  return { g: (v0 - c.speed) / 9.81, turned: (Math.atan2(c.vx, c.vz) - y0) * 57.3, slide };
}

/** Simple driver who steers towards the direction of travel. */
function countersteer(c: Vehicle, gain = 1.0, damp = 0.16): number {
  return Math.max(-1, Math.min(1, (gain * c.driftAngle - damp * c.yawRate) / c.p.maxSteer));
}

export async function slideRecovery(deg = 30, kmh = 80, surface = 0): Promise<{ time: number; maxAngle: number; spun: boolean }> {
  const sim = await Sim.create(flat(surface)); const c = sim.car;
  c.reset(0, 0, 0, kmh / KMH, 3); await settle(sim, 0.4);
  // Rotate the car under its velocity, with the yaw rate of a developing slide.
  const v = c.speed, a = deg / 57.3;
  c.reset(0, 0, a, 0, 3); c.vx = 0; c.vy = 0; c.vz = v; c.wy = 0.5;
  for (let i = 0; i < 4; i++) c.drive.w[i] = v * Math.cos(a) / c.tyre.radius;
  c.engine.omega = c.drive.inputSpeed(); c.clutchEngage = 1;
  c.body!.setLinvel({ x: c.vx, y: c.vy, z: c.vz }, true); c.body!.setAngvel({ x: 0, y: c.wy, z: 0 }, true);
  let t = 0, maxAngle = 0, calm = 0;
  while (t < 6) {
    const reacting = t > 0.18;
    c.input.steer = reacting ? countersteer(c) : 0; c.input.throttle = reacting ? 0.35 : 0;
    sim.step(); t += DT; const d = Math.abs(c.driftAngle) * 57.3; maxAngle = Math.max(maxAngle, d);
    calm = d < 5 && Math.abs(c.yawRate) < 0.25 ? calm + DT : 0;
    if (calm > 0.25) return { time: t - calm, maxAngle, spun: false };
    if (d > 100) return { time: t, maxAngle, spun: true };
  }
  return { time: t, maxAngle, spun: maxAngle > 100 };
}

export async function skidpad(surface = 0, radius = 45): Promise<{ g: number; drift: number; kmh: number }> {
  const sim = await Sim.create(flat(surface)); const c = sim.car;
  c.reset(radius, 0, 0, 12, 2); // circle around the origin, turning right is negative; car left is +x so centre is to the right
  let best = 0, drift = 0, kmh = 0; const n = 26 / DT;
  let gAvg = 0, m = 0;
  for (let i = 0; i < n; i++) {
    const r = Math.hypot(c.px, c.pz), err = r - radius;
    const target = 12 + i * DT * 0.75;
    // Heading to follow the circle clockwise seen from +y with +x to the left: position angle grows with z.
    const ang = Math.atan2(c.pz, c.px), want = -ang - Math.atan(err * 0.12);
    const velYaw = Math.atan2(c.vx, c.vz); let e = want - velYaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    c.input.steer = Math.max(-1, Math.min(1, (e * 1.6 + c.driftAngle * 0.9 - Math.atan(2.54 / radius)) / c.p.maxSteer));
    c.input.throttle = Math.max(0, Math.min(1, (target - c.speed) * 0.5 + 0.25));
    const ux = c.vx, uz = c.vz; sim.step();
    const g = -((c.vx - ux) * c.px + (c.vz - uz) * c.pz) / r / DT / 9.81; // acceleration towards the centre
    if (Math.abs(err) < 4) { gAvg += (g - gAvg) * 0.006; m++; if (m > 500 && gAvg > best) { best = gAvg; drift = c.driftAngle * 57.3; kmh = c.speed * KMH; } }
  }
  return { g: best, drift, kmh };
}

export async function weightTransfer(): Promise<{ measured: number; expected: number; longErr: number; latErr: number; loads: number[] }> {
  const sim = await Sim.create(new TestGround(5, 0)); const c = sim.car;
  c.p.dragArea = 0; c.p.liftF = 0; c.p.liftR = 0; // isolate tyre forces: drag acts at the centre of gravity and lifts change the axle loads
  c.reset(0, 0, 0, 30, 4); await settle(sim, 1.5);
  const p = c.p, sum = (i: number, j: number) => c.wheels[i].fz + c.wheels[j].fz;
  // World-frame acceleration: a body accelerometer would also read gravity through the dive and roll angles.
  const avg = async (secs: number) => { let f = 0, r = 0, l = 0, rt = 0, al = 0, at = 0, n = secs / DT; for (let i = 0; i < n; i++) { const ux = c.vx, uz = c.vz; sim.step(); f += sum(0, 1); r += sum(2, 3); l += sum(0, 2); rt += sum(1, 3); const h = Math.hypot(c.F[0], c.F[2]), fx = c.F[0] / h, fz = c.F[2] / h, ax = (c.vx - ux) / DT, az = (c.vz - uz) / DT; al += ax * fx + az * fz; at += ax * fz - az * fx; } return { f: f / n, r: r / n, l: l / n, rt: rt / n, al: al / n, at: at / n, pitch: Math.asin(-c.F[1]), roll: Math.asin(c.L[1]) }; };
  c.input.throttle = 0.3; const base = await avg(0.5);
  c.input.throttle = 0; c.input.brake = 0.3; await settle(sim, 0.9); const b = await avg(0.4);
  // Inertia term plus the centre of gravity moving with dive and roll.
  const ms = p.mass - 4 * c.corners[0].unsprung;
  const expLong = (-(b.al - base.al) * p.mass + (b.pitch - base.pitch) * ms * 9.81) * p.cgHeight / p.wheelbase;
  const gotLong = ((b.f - base.f) - (b.r - base.r)) / 2;
  c.input.brake = 0; c.reset(0, 0, 0, 22, 4); await settle(sim, 0.5); c.input.throttle = 0.3; c.input.steer = 0.09; await settle(sim, 1.6); const k = await avg(0.4);
  const expLat = (k.at * p.mass + k.roll * ms * 9.81) * p.cgHeight / ((p.trackF + p.trackR) / 2), gotLat = (k.rt - k.l) / 2;
  return { measured: gotLong, expected: expLong, longErr: Math.abs(gotLong / expLong - 1), latErr: Math.abs(gotLat / expLat - 1), loads: c.wheels.map(w => Math.round(w.fz)) };
}

export function tyreCurve(kind: number): { peakDeg: number; at40: number; peakMu: number } {
  const g = makeSample(); setSurface(g, kind);
  let peak = 0, peakDeg = 0, at40 = 0; const o = { fx: 0, fy: 0, mz: 0, slip: 0, slipSpeed: 0 };
  for (let d = 0.5; d <= 60; d += 0.5) {
    const st = { sx: 0, sy: 0 }, a = d / 57.3, v = 18;
    for (let i = 0; i < 3000; i++) tyreForce(GRAVEL_TYRE, g, st, v * Math.cos(a), -v * Math.sin(a), v * Math.cos(a), 3400, 0, 1 / 960, o);
    if (o.fy > peak) { peak = o.fy; peakDeg = d; } if (d === 40) at40 = o.fy;
  }
  return { peakDeg, at40: at40 / peak, peakMu: peak / 3400 };
}
export { frictionCurve };

export async function turboLag(antiLag: boolean): Promise<{ t90: number; boost: number; held: number }> {
  const sim = await Sim.create(flat(5, 0)); const c = sim.car; c.autoShift = false; c.engine.antiLag = antiLag;
  c.p.dragArea; c.reset(0, 0, 0, 3000 * Math.PI / 30 / c.drive.p.gears[3] / c.drive.p.final * c.tyre.radius, 4);
  while (c.engine.rpm > 2500) sim.step();
  const held = c.engine.boost; c.input.throttle = 1; let t = 0, max = 0; const log: number[] = [];
  while (t < 3) { sim.step(); t += DT; log.push(c.engine.boost); max = Math.max(max, c.engine.boost); }
  const steady = 1.45; // boost the map asks for near 2500-2700 rpm
  return { t90: (log.findIndex(b => b >= steady * 0.9) + 1) * DT, boost: max, held };
}

export async function handbrakeTurn(surface = 0): Promise<{ yaw3s: number; endSpeed: number; maxDrift: number }> {
  const sim = await Sim.create(flat(surface)); const c = sim.car;
  c.reset(0, 0, 0, 60 / KMH, 2); await settle(sim, 0.3);
  let yaw = 0, maxDrift = 0;
  for (let t = 0; t < 3; t += DT) {
    c.input.steer = t < 1.3 ? 0.9 : countersteer(c, 0.9, 0.1) + 0.25;
    c.input.handbrake = t > 0.15 && t < 0.85 ? 1 : 0; c.input.throttle = t > 0.95 ? 0.75 : 0;
    sim.step(); yaw += c.yawRate * DT; maxDrift = Math.max(maxDrift, Math.abs(c.driftAngle) * 57.3);
  }
  return { yaw3s: yaw * 57.3, endSpeed: c.speed * KMH, maxDrift };
}

export async function liftOff(): Promise<{ g: number; before: number; after: number; gain: number; driftGain: number }> {
  const run = async (lift: boolean) => {
    const sim = await Sim.create(flat(0, 0)); const c = sim.car;
    c.reset(0, 0, 0, 100 / KMH, 4); await settle(sim, 0.4); c.input.steer = 0.115;
    for (let t = 0; t < 2.2; t += DT) { c.input.throttle = Math.max(0, Math.min(1, 0.4 + (27.8 - c.speed) * 0.6)); sim.step(); }
    const g = Math.abs(c.accelLat) / 9.81, before = c.yawRate, d0 = Math.abs(c.driftAngle);
    if (lift) { c.input.throttle = 0; c.input.brake = 0.15; } let peak = 0, d1 = 0;
    for (let t = 0; t < 1.1; t += DT) { if (!lift) c.input.throttle = Math.max(0, Math.min(1, 0.4 + (27.8 - c.speed) * 0.6)); sim.step(); peak = Math.max(peak, c.yawRate); d1 = Math.max(d1, Math.abs(c.driftAngle)); }
    return { g, before, peak, drift: (d1 - d0) * 57.3 };
  };
  const a = await run(false), b = await run(true);
  return { g: a.g, before: a.peak, after: b.peak, gain: b.peak / a.peak - 1, driftGain: b.drift - a.drift };
}

export async function jump(): Promise<{ air: number; settle: number; maxG: number; roll: number; bottomed: number }> {
  const ramp = (_x: number, z: number) => { const s = z - 60; return s < 0 ? 0 : s < 14 ? 1.1 * (s / 14) ** 2 : Math.max(0, 1.1 - (s - 14) * 0.22); };
  const sim = await Sim.create(new TestGround(0, 0.5, ramp)); const c = sim.car;
  c.reset(0, 0, 0, 100 / KMH, 3); c.input.throttle = 0.5;
  let air = 0, landed = 0, t = 0, settleT = 9, calm = 0, maxG = 0, roll = 0, bottomed = 0;
  while (t < 6.5) {
    sim.step(); t += DT; const all = c.wheels.every(w => !w.contact); if (all) { air += DT; landed = t; }
    if (landed) {
      maxG = Math.max(maxG, c.accelVert / 9.81); roll = Math.max(roll, Math.abs(Math.asin(c.L[1])) * 57.3); bottomed = Math.max(bottomed, sim.lastImpact?.speed ?? 0);
      const quiet = Math.abs(c.vy) < 0.25 && c.wheels.every(w => w.contact); calm = quiet ? calm + DT : 0;
      if (calm > 0.3 && settleT === 9) settleT = t - calm - landed;
    }
  }
  return { air, settle: settleT, maxG, roll, bottomed };
}

export async function cost(): Promise<{ msPerFrame: number }> {
  const sim = await Sim.create(flat(0)); sim.car.reset(0, 0, 0, 20, 3); sim.car.input.throttle = 0.5; sim.car.input.steer = 0.1;
  for (let i = 0; i < 600; i++) sim.step();
  const t0 = performance.now(); for (let i = 0; i < 1200; i++) sim.step(); return { msPerFrame: (performance.now() - t0) / 600 };
}
