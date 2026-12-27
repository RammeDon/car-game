import builds from './street.json';
import type { CarPhysics, Points } from './vehicle.ts';

/** Each shop starts with a bare shell and a separate powertrain. The same dimensions
 * go into the Blender body buck, collision points, axle placement and sprung mass.
 * Roof factors apply to the greenhouse above the belt line, never to wheel radius. */
export function streetCars(platforms: Record<string, CarPhysics>): Record<string, CarPhysics> {
  const cars: Record<string, CarPhysics> = {};
  // Revs for the standing start, measured on street tyres with the taller final drives.
  const launch: Record<string, number> = { car72: 7600, car73: 5900, car81: 6400 };
  for (const [id, b] of Object.entries(builds)) {
    const { vehicle: v, body } = platforms['car' + b.shell];
    const { engine: e, drive: d, vehicle: axle } = platforms['car' + b.engine];
    const long = b.wheelbase / v.wheelbase, mass = b.mass / v.mass, wide = b.width;
    const points = (list: Points): Points => list.map(([x, y, z]) => [x * wide, Math.min(0.78, y) + Math.max(0, y - 0.78) * b.roof, z * long]);
    // Shift the torque band with cam timing. A longer sixth gear leaves the
    // lower ratios close together for the short runs between braking zones.
    const torque = e.torque.map((t, i) => Math.round(t * b.torque * (1 + b.cam * (e.rpm[i] / e.limiter - 0.75))));
    const gears = d.gears.map((r, i) => r * [1, 0.99, 0.96, 0.94, 0.90, 0.86][i]);
    const final = e.limiter * Math.PI / 30 * v.tyreRadius * 3.6 / (gears[5] * b.gearing);
    const rear = d.frontShare === 0;
    cars[id] = {
      id, body: { touch: points(body.touch), lower: points(body.lower), cabin: points(body.cabin) },
      engine: {
        ...e, torque, launch: launch[id] ?? e.launch, peak: Math.round(Math.max(...torque) * 1.1), inertia: e.inertia * 0.95,
        lag: (e.lag ?? 1) * (1 + b.cam), brake: e.brake * Math.sqrt(b.torque),
      },
      drive: {
        ...d, gears, final, clutchMax: d.clutchMax * Math.max(1, b.torque),
        rearLsd: { ...d.rearLsd, power: d.rearLsd.power * (rear ? 1.09 : 0.97) },
      },
      vehicle: {
        ...v, mass: b.mass, inertia: [v.inertia[0] * mass * long ** 2, v.inertia[1] * mass * long ** 2, v.inertia[2] * mass * wide ** 2],
        wheelbase: b.wheelbase, trackF: v.trackF * wide, trackR: v.trackR * wide, cgHeight: v.cgHeight - 0.022,
        frontWeight: b.front, frontShare: d.frontShare, centreLock: axle.centreLock,
        brakeTorque: b.mass * 3.48, brakeBias: b.front + 0.134, springs: [1.05 * mass, 1.03 * mass],
        dampers: [1.04 * mass, mass], arbF: v.arbF * 1.10, arbR: v.arbR * 1.08,
        grip: 1.045, rearGrip: b.balance, dragArea: b.drag, liftF: b.splitter, liftR: b.wing,
      },
    };
  }
  return cars;
}
