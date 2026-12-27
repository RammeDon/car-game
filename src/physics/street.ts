import builds from './street.json';
import type { EngineParams } from './engine.ts';
import type { CarPhysics, Points } from './vehicle.ts';

// The two straight sixes share a firing order. The smaller parallel pair
// builds charge together, the sequential pair brings one turbine in early,
// then opens the second circuit at 4,000. Pressure is absolute, in bar.
const sixes: Record<string, EngineParams> = {
  car87: {
    rpm: [0, 900, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500],
    torque: [0, 101, 146, 182, 232, 300, 410, 488, 530, 555, 558, 546, 532, 520, 497, 449, 385],
    press: [1, 1, 1.05, 1.1, 1.22, 1.46, 1.85, 2.13, 2.26, 2.3, 2.3, 2.3, 2.28, 2.26, 2.22, 2.14, 2.06],
    inertia: 0.173, idle: 960, limiter: 8250, peak: 612, lag: 0.78,
    friction: [16, 0.0045], brake: 104, fill: 0.025, crackle: 0, afterfire: 0.25,
    shift: { up: [4850, 3030], brake: [7900, 6610], roll: [6670, 3300, 2100], hold: 1.4 },
    launch: 6700, clutch: [1900, 2980, 2800, 2120],
  },
  car88: {
    rpm: [0, 850, 1500, 2000, 2500, 3000, 3500, 3800, 4100, 4500, 5000, 5500, 6000, 6500, 7000, 7500],
    torque: [0, 121, 205, 279, 361, 422, 457, 448, 518, 567, 590, 583, 559, 541, 490, 414],
    press: [1, 1, 1.12, 1.3, 1.58, 1.75, 1.79, 1.75, 1.95, 2.14, 2.21, 2.21, 2.18, 2.14, 2.08, 1.98],
    inertia: 0.205, idle: 880, limiter: 7300, peak: 649, lag: 0.89,
    friction: [17, 0.005], brake: 112, fill: 0.042, crackle: 0, afterfire: 0.18,
    shift: { up: [4300, 2660], brake: [6990, 5830], roll: [5940, 3090, 1760], hold: 1.3 },
    launch: 2750, clutch: [1700, 2690, 2400, 1840],
  },
};
const boxes: Record<string, number[]> = {
  car86: [2.92, 1.99, 1.42, 1.08, 0.86],
  car87: [3.827, 2.36, 1.685, 1.312, 1, 0.793],
  car88: [3.724, 2.246, 1.541, 1.205, 1, 0.818],
};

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
    const gears = boxes[id]?.slice() ?? d.gears.map((r, i) => r * [1, 0.99, 0.96, 0.94, 0.90, 0.86][i]);
    const limiter = id === 'car86' ? 7900 : sixes[id]?.limiter ?? e.limiter;
    const final = limiter * Math.PI / 30 * v.tyreRadius * 3.6 / (gears[gears.length - 1] * b.gearing);
    const rear = d.frontShare === 0;
    cars[id] = {
      id, body: { touch: points(body.touch), lower: points(body.lower), cabin: points(body.cabin) },
      engine: sixes[id] ?? {
        ...e, torque, limiter, launch: launch[id] ?? e.launch, peak: Math.round(Math.max(...torque) * 1.1), inertia: e.inertia * 0.95,
        lag: (e.lag ?? 1) * (1 + b.cam), brake: e.brake * Math.sqrt(b.torque),
      },
      drive: {
        ...d, gears, final, clutchMax: sixes[id] ? 1120 : d.clutchMax * Math.max(1, b.torque),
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
    if (id === 'car87') {
      // Rear-biased torque split on the road, still driving both axles.
      cars[id].vehicle.frontShare = cars[id].drive.frontShare = 0.32;
    }
    if (id === 'car86') {
      // 16-valve, naturally aspirated street tune. Light flywheel with
      // less pumping loss and clutch inertia than the larger rally four.
      const car = cars[id];
      car.engine = {
        ...car.engine, idle: 950, launch: 6500, inertia: 0.095, friction: [10, 0.0038],
        shift: { up: [4900, 2620], brake: [7500, 6500], roll: [6300, 3000, 1800], hold: 1.2 },
        clutch: [1600, 2800, 2350, 1800], fill: 0.026, crackle: 0.12,
      };
      car.drive = {
        ...car.drive, wheelInertia: 0.92, gearboxInertia: 0.008, clutchMax: 350,
        rearLsd: { preload: 48, power: 0.42, coast: 0.15 },
      };
    }
  }
  return cars;
}
