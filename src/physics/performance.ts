import type { CarPhysics } from './vehicle.ts';

export const PARTS = ['engine', 'ecu', 'turbo', 'transmission', 'suspension', 'tyres', 'brakes', 'weight', 'nitrous', 'aero'] as const;
export type Part = typeof PARTS[number];
export type Upgrades = Partial<Record<Part, number>>;
export type Dyno = Partial<Record<'ecuLow' | 'ecuMid' | 'ecuHigh' | 'boostLow' | 'boostMid' | 'boostHigh' | 'nitrous' | 'frontAero' | 'rearAero', number>>;

function step(n = 0, lo = -5, hi = 5): number {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : 0;
}

// A map redistributes a fixed fuel or boost budget between overlapping RPM bands.
// Adding the same trim everywhere leaves the factory map in place.
function map(low = 0, mid = 0, high = 0) {
  const a = step(low), b = step(mid), c = step(high), mean = (a + b + c) / 3;
  return (rev: number) => {
    const x = Math.max(-1, Math.min(1, (rev - 0.6) / 0.3));
    return b + (x < 0 ? b - a : c - b) * x - mean;
  };
}

/** Apply installed packages to a fresh chassis setup. Each stage replaces the last. */
export function performanceCar(car: CarPhysics, upgrades: Upgrades, dyno: Dyno = {}): CarPhysics {
  const stage = (key: Part) => step(upgrades[key], 0, 3);
  if (!PARTS.some(stage)) return car;
  const { engine: e, drive: d, vehicle: v } = car;
  const motor = stage('engine'), ecu = stage('ecu'), turbo = stage('turbo'), box = stage('transmission');
  const suspension = stage('suspension'), brakes = stage('brakes'), aero = stage('aero'), nitrous = stage('nitrous');
  const fuel = map(dyno.ecuLow, dyno.ecuMid, dyno.ecuHigh);
  const boost = map(dyno.boostLow, dyno.boostMid, dyno.boostHigh);
  // A conversion adds a complete pressure curve even to a naturally aspirated engine.
  const pressure = e.rpm.map(r => {
    const rev = r / e.limiter;
    const spool = Math.min(1, Math.max(0, (rev - 0.18) / (0.32 + turbo * 0.035)));
    return spool * turbo * (e.press ? 0.32 : 0.22) * (1 + boost(rev) * 0.055);
  });
  const torque = e.torque.map((t, i) => {
    const rev = e.rpm[i] / e.limiter;
    const breathing = 1 + motor * (0.035 + 0.05 * rev);
    const mapping = 1 + ecu * (0.03 + 0.0045 * fuel(rev));
    return t * breathing * mapping * (1 + 0.86 * pressure[i] / (e.press?.[i] ?? 1));
  });
  const mass = 1 - [0, 0.04, 0.085, 0.14][stage('weight')];
  const pair = ([a, b]: [number, number], rate: number): [number, number] =>
    [a * mass * (1 + suspension * rate), b * mass * (1 + suspension * rate)];
  const front = 0.10 * aero * (1 + step(dyno.frontAero) * 0.15);
  const rear = 0.15 * aero * (1 + step(dyno.rearAero) * 0.15);
  const flow = 1 + step(dyno.nitrous) * 0.10;
  const gain = [0, 0.17, 0.24, 0.32][nitrous] * flow;
  const drop = 0.008 * suspension;
  return {
    ...car,
    engine: motor || ecu || turbo ? {
      ...e, torque, peak: Math.max(...torque) * 1.1, inertia: e.inertia * (1 - 0.055 * motor),
      press: turbo ? pressure.map((extra, i) => extra + (e.press?.[i] ?? 1)) : e.press,
      lag: (e.lag ?? 1) * (1 + 0.085 * turbo), fill: e.fill * (1 - 0.07 * ecu),
    } : e,
    drive: {
      ...d, gearboxInertia: d.gearboxInertia * (1 - 0.13 * box),
      clutchMax: Math.max(d.clutchMax, Math.max(...torque) * (1 + gain) * 1.25) * (1 + 0.06 * box),
      efficiency: d.efficiency + (1 - d.efficiency) * 0.18 * box,
    },
    vehicle: {
      ...v, mass: Math.round(v.mass * mass), inertia: [v.inertia[0] * mass, v.inertia[1] * mass, v.inertia[2] * mass],
      shiftTime: (v.shiftTime ?? 1) * (1 - 0.18 * box),
      grip: (v.grip ?? 1) * (1 + 0.095 * stage('tyres')), brakeTorque: v.brakeTorque * (1 + 0.085 * brakes),
      springs: pair(v.springs, 0.16), dampers: pair(v.dampers, 0.095),
      arbF: v.arbF * (1 + 0.10 * suspension), arbR: v.arbR * (1 + 0.13 * suspension),
      ride: (v.ride ?? 0) - drop, cgHeight: v.cgHeight - drop,
      liftF: v.liftF + front, liftR: v.liftR + rear, dragArea: v.dragArea + 0.09 * (front + rear),
      nitrous: nitrous ? { seconds: (2 + 2 * nitrous) / flow, gain } : undefined,
    },
  };
}
