import builds from './street.json';
import type { EngineParams } from './engine.ts';
import bodies from './streetbodies.json';
import type { BodyShape, CarPhysics } from './vehicle.ts';

type Stock = typeof builds[keyof typeof builds];

/** Interpolate between published torque and power peaks. The intermediate
 * sample keeps the shoulder below rated power even on broad turbo plateaus. */
function roadEngine(b: Stock): EngineParams {
  const { torqueAt: t, powerAt: p, limiter: l, nm, boost } = b;
  const mid = (t + p) / 2, atPower = b.ps * 735.5 * 30 / (Math.PI * p);
  const shoulder = Math.min(nm * 0.98, (nm + atPower) * 0.53, atPower * (2 - mid / p));
  const idle = l >= 7000 ? 900 : 780;
  const rpm = [0, idle, t * 0.55, t * 0.8, t, mid, p, l, l + 500];
  const torque = [0, nm * 0.36, nm * (boost ? 0.52 : 0.76), nm * (boost ? 0.85 : 0.91),
    nm, shoulder, atPower, atPower * Math.min(0.82, 1.94 - l / p), atPower * 0.47];
  const press = boost ? [0, 0, 0.16, 0.72, 1, 0.98, 0.88, 0.72, 0.60].map(f => 1 + f * boost) : null;
  const up = Math.min(l - 220, p + 720);
  return {
    rpm, torque, press, limiter: l, idle, peak: nm * 1.1, launch: b.launch,
    inertia: 0.065 + nm * 0.00038, friction: [8 + nm * 0.026, 0.0026 + nm * 0.000008],
    brake: 32 + nm * 0.16, fill: boost ? 0.04 : 0.028, lag: 0.64 + boost * 0.3,
    crackle: 0.05, afterfire: 0.09, clutch: [idle + 550, l * 0.36, l * 0.32, idle + 650],
    shift: { up: [Math.round(up * 0.56), up - Math.round(up * 0.56)], brake: [l - 300, l * 0.78],
      roll: [up * 0.88, up * 0.31, up * 0.28], hold: 1.2 },
  };
}

/** Keep the collision shell, wheelbase and axle locations aligned with the
 * rendered cars. Road specifications and reference trims are in street-specs.md. */
export function streetCars(platforms: Record<string, CarPhysics>): Record<string, CarPhysics> {
  const cars: Record<string, CarPhysics> = {};
  for (const [id, b] of Object.entries(builds)) {
    const { vehicle: v } = platforms['car' + b.shell];
    const { drive: d, vehicle: axle } = platforms['car' + b.engine];
    const long = b.wheelbase / v.wheelbase, mass = b.mass / v.mass, wide = b.width;
    const awd = b.share > 0 && b.share < 1;
    const diff = (l: typeof d.rearLsd) => ({ preload: l.preload * 0.38, power: l.power * 0.62, coast: l.coast * 0.45 });
    cars[id] = {
      id, body: bodies[id as keyof typeof bodies] as BodyShape, engine: roadEngine(b),
      drive: {
        ...d, gears: b.gears.slice(), final: b.final, frontShare: b.share, reverse: b.gears[0],
        clutchMax: b.nm * 1.65, efficiency: awd ? 0.86 : 0.91,
        frontLsd: diff(d.frontLsd), rearLsd: diff(d.rearLsd),
      },
      vehicle: {
        ...v, mass: b.mass, inertia: [v.inertia[0] * mass * long ** 2, v.inertia[1] * mass * long ** 2, v.inertia[2] * mass * wide ** 2],
        wheelbase: b.wheelbase, trackF: v.trackF * wide, trackR: v.trackR * wide, cgHeight: v.cgHeight - 0.012,
        frontWeight: b.front, frontShare: b.share, centreLock: axle.centreLock, shiftTime: 3.2,
        brakeTorque: b.mass * 3.35, brakeBias: b.front + 0.134, springs: [0.98 * mass, 0.94 * mass],
        dampers: [0.96 * mass, 0.93 * mass], arbF: v.arbF * 0.93, arbR: v.arbR * 0.85,
        grip: b.grip, rearGrip: 1 + (b.balance - 1) * 0.58, dragArea: b.drag,
        liftF: b.splitter * 0.10, liftR: b.wing * 0.12,
      },
    };
  }
  return cars;
}
