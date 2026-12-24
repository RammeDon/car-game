/** Twelve more cars as far as driving is concerned: engine, drive, weight and shape. Number 17, 30 and 6 are in vehicle.ts. All invented. */
import type { DrivetrainParams } from './drivetrain.ts';
import type { EngineParams } from './engine.ts';
import bodies from './bodies.json';
import type { BodyShape, CarPhysics, Points, VehicleParams } from './vehicle.ts';

const none = { preload: 0, power: 0, coast: 0 }, two = (gears: number[], final: number, clutchMax: number, lsd: DrivetrainParams['rearLsd'], front: boolean, more: Partial<DrivetrainParams> = {}): DrivetrainParams => ({ gears, reverse: gears[0], final, frontShare: front ? 1 : 0, frontLsd: front ? lsd : none, rearLsd: front ? none : lsd, centreMax: 0, centrePreload: 0, clutchMax, wheelInertia: 1.08, gearboxInertia: 0.010, efficiency: 0.93, ...more });
const four = (gears: number[], final: number, clutchMax: number, front: DrivetrainParams['frontLsd'], rear: DrivetrainParams['rearLsd'], more: Partial<DrivetrainParams> = {}): DrivetrainParams => ({ gears, reverse: gears[0], final, frontShare: 0.45, frontLsd: front, rearLsd: rear, centreMax: 1500, centrePreload: 80, clutchMax, wheelInertia: 1.2, gearboxInertia: 0.012, efficiency: 0.91, ...more });

/**
 * Where a car can touch the ground and other things. The real points come with the 3D model (tools/car/bodies.ts writes them to bodies.json);
 * until then a box with rounded ends and a cabin stands in for them.
 */
function body(id: string, l: number, w: number, h: number, wb: number, front: number, cab: [number, number]): BodyShape {
  const real = (bodies as unknown as Record<string, BodyShape>)[id]; if (real) return real;
  const x = w / 2, f = wb / 2 + front, r = f - l, both = (p: Points): Points => p.flatMap(([a, b, c]) => [[a, b, c], [-a, b, c]] as Points), [c0, c1] = cab, m = (c0 + c1) / 2;
  return {
    touch: [...both([[x * 0.81, 0.225, f - 0.36], [x * 0.81, 0.225, wb * 0.29], [x * 0.81, 0.225, -wb * 0.29], [x * 0.79, 0.24, r + 0.42], [x * 0.56, 0.28, f], [x * 0.92, 0.40, f - 0.18], [x * 0.60, 0.32, r], [x * 0.92, 0.42, r + 0.14], [x * 0.99, 0.55, wb * 0.27], [x * 0.99, 0.55, -wb * 0.27], [x * 0.80, 0.73, f - 0.20], [x * 0.82, 0.93, r + 0.14], [x * 0.64, h - 0.07, c0 - 0.30], [x * 0.63, h - 0.02, m], [x * 0.62, h - 0.06, c1 + 0.25]]), [0, 0.215, wb * 0.45], [0, 0.22, 0], [0, 0.23, -wb * 0.5]],
    lower: both([[x * 0.80, 0.22, f - 0.40], [x * 0.80, 0.22, r + 0.45], [x * 0.88, 0.42, f - 0.05], [x * 0.88, 0.42, r + 0.05], [x * 0.97, 0.74, f - 0.44], [x * 0.97, 0.85, r + 0.26], [x * 0.78, 0.71, f - 0.10]]),
    cabin: both([[x * 0.87, 0.82, c0 + 0.35], [x * 0.86, 0.88, c1 - 0.35], [x * 0.62, h - 0.03, c0 - 0.45], [x * 0.62, h - 0.03, c1 + 0.20]]),
  };
}
type Chassis = Omit<VehicleParams, 'ackermann' | 'centreLock'> & Partial<Pick<VehicleParams, 'ackermann' | 'centreLock'>>;
const open = { power: 0, coast: 0, brake: 0 }, chassis = (v: Chassis): VehicleParams => ({ ackermann: 0.45, centreLock: open, ...v });

// ---- Group Z: two driven wheels, 220 to 300 hp ----
/** Number 41. 2.3 litres and one turbo in a long nose: patient below 2800, then it leans on the rear tyres and does not let go. */
const FYR: CarPhysics = {
  id: 'car41', body: body('car41', 4.62, 1.78, 1.40, 2.64, 0.90, [0.75, -1.45]),
  engine: {
    rpm: [0, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500], torque: [0, 118, 150, 188, 268, 372, 432, 438, 420, 396, 364, 324, 264, 188, 110], press: [1, 1.03, 1.08, 1.18, 1.45, 1.82, 2.08, 2.12, 2.10, 2.06, 2.0, 1.92, 1.8, 1.65, 1.5],
    inertia: 0.19, limiter: 6800, idle: 950, friction: [16, 0.0060], brake: 96, fill: 0.045, peak: 485, crackle: 0, lag: 1.15,
    shift: { up: [4400, 1500], brake: [6300, 5400], roll: [5300, 2700, 1200], hold: 1.3 }, launch: 3500, clutch: [1400, 2400, 1950, 1500],
  },
  drive: two([3.20, 2.27, 1.74, 1.39, 1.15, 0.98], 4.30, 760, { preload: 90, power: 0.46, coast: 0.22 }, false, { wheelInertia: 1.15 }),
  vehicle: chassis({
    mass: 1290, inertia: [1720, 1840, 430], cgHeight: 0.455, wheelbase: 2.64, frontWeight: 0.525, trackF: 1.48, trackR: 1.47, maxSteer: 0.70, steerRate: 3.0,
    brakeTorque: 3950, brakeBias: 0.66, handbrakeTorque: 2400, arbF: 11_000, arbR: 5_500, rearGrip: 1.12, frontShare: 0, springs: [0.90, 0.88], dampers: [0.90, 0.89], tyreRadius: 0.315, unsprung: 36, antiRoll: 23_000, dragArea: 0.80, liftF: 0.10, liftR: 0.28,
  }),
};
/** Number 33. Two litres, no turbo, 9000 rpm and wide shoulders over the front wheels that do all the work. */
const NAGI: CarPhysics = {
  id: 'car33', body: body('car33', 4.33, 1.84, 1.28, 2.60, 0.86, [0.75, -1.45]),
  engine: {
    rpm: [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 7500, 8000, 8500, 9000, 9500], torque: [0, 74, 108, 140, 166, 192, 220, 236, 237, 232, 221, 200, 164], press: null, inertia: 0.092, limiter: 9000, idle: 1500, friction: [12, 0.0040], brake: 70, fill: 0.016, peak: 262, crackle: 0.65,
    shift: { up: [5600, 3050], brake: [8600, 7500], roll: [7400, 3500, 2750], hold: 1.3 }, launch: 3400, clutch: [2200, 3300, 3000, 2300],
  },
  drive: two([3.35, 2.46, 1.92, 1.55, 1.29, 1.09], 4.95, 520, { preload: 110, power: 0.38, coast: 0.12 }, true, { wheelInertia: 1.05, gearboxInertia: 0.008 }),
  vehicle: chassis({
    mass: 1130, inertia: [1400, 1420, 400], cgHeight: 0.44, wheelbase: 2.60, frontWeight: 0.63, trackF: 1.60, trackR: 1.57, maxSteer: 0.62, steerRate: 3.2, ackermann: 0.40, grip: 1.045,
    brakeTorque: 3500, brakeBias: 0.735, handbrakeTorque: 2500, arbF: 6_500, arbR: 19_500, rearGrip: 0.915, frontShare: 1, springs: [0.92, 0.80], dampers: [0.91, 0.81], tyreRadius: 0.312, unsprung: 33, antiRoll: 20_000, dragArea: 0.70, liftF: 0.10, liftR: 0.16,
  }),
};

// ---- Group X: 350 to 400 hp ----
/** Number 63. A flat six hanging behind the rear axle: endless traction out of a bend, a light nose into it, and a pendulum for those who lift. */
const FANG: CarPhysics = {
  id: 'car63', body: body('car63', 4.36, 1.83, 1.33, 2.36, 0.94, [0.72, -1.25]),
  engine: {
    rpm: [0, 1000, 2000, 3000, 4000, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500, 9000], torque: [0, 172, 242, 298, 344, 380, 392, 395, 390, 380, 363, 334, 284, 205], press: null, inertia: 0.150, limiter: 8300, idle: 1050, friction: [17, 0.0056], brake: 112, fill: 0.018, peak: 440, crackle: 0.60,
    shift: { up: [4900, 2850], brake: [7900, 6900], roll: [6700, 3000, 2400], hold: 1.3 }, launch: 4300, clutch: [1700, 2900, 2400, 1850],
  },
  drive: two([3.15, 2.24, 1.72, 1.39, 1.15, 0.97], 4.30, 780, { preload: 110, power: 0.40, coast: 0.36 }, false, { wheelInertia: 1.2 }),
  vehicle: chassis({
    mass: 1230, inertia: [1540, 1660, 420], cgHeight: 0.425, wheelbase: 2.36, frontWeight: 0.405, trackF: 1.51, trackR: 1.56, maxSteer: 0.68, steerRate: 3.2, grip: 1.025,
    brakeTorque: 4100, brakeBias: 0.575, handbrakeTorque: 2500, arbF: 15_500, arbR: 4_500, rearGrip: 1.21, frontShare: 0, springs: [0.82, 1.02], dampers: [0.84, 1.02], tyreRadius: 0.322, unsprung: 35, antiRoll: 21_000, dragArea: 0.72, liftF: 0.13, liftR: 0.10,
  }),
};
/** Number 8. A small engine under huge pressure where the back seat used to be. Nothing, nothing, then all of it at once. */
const RAGOT: CarPhysics = {
  id: 'car8', body: body('car8', 3.68, 1.80, 1.32, 2.43, 0.66, [0.80, -1.30]),
  engine: {
    rpm: [0, 1000, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000], torque: [0, 66, 104, 134, 192, 292, 384, 422, 426, 418, 406, 384, 340, 266, 176], press: [1, 1.02, 1.08, 1.2, 1.5, 2.05, 2.6, 2.9, 2.95, 2.95, 2.9, 2.8, 2.6, 2.3, 2.0],
    inertia: 0.115, limiter: 7600, idle: 1150, friction: [12, 0.0048], brake: 66, fill: 0.034, peak: 462, crackle: 0, lag: 1.12,
    shift: { up: [5250, 1450], brake: [7000, 6000], roll: [5900, 3300, 1200], hold: 1.3 }, launch: 4700, clutch: [1700, 2700, 2300, 1800],
  },
  drive: two([3.35, 2.40, 1.85, 1.49, 1.23, 1.04], 4.35, 760, { preload: 90, power: 0.40, coast: 0.30 }, false, { gearboxInertia: 0.009 }),
  vehicle: chassis({
    mass: 1010, inertia: [1120, 1130, 340], cgHeight: 0.44, wheelbase: 2.43, frontWeight: 0.425, trackF: 1.38, trackR: 1.50, maxSteer: 0.70, steerRate: 3.4, grip: 1.015,
    brakeTorque: 3300, brakeBias: 0.595, handbrakeTorque: 2200, arbF: 12_500, arbR: 4_500, rearGrip: 1.17, frontShare: 0, springs: [0.74, 0.86], dampers: [0.76, 0.86], tyreRadius: 0.308, unsprung: 31, antiRoll: 18_000, dragArea: 0.71, liftF: 0.13, liftR: 0.20,
  }),
};
/** Number 12. Four doors, two litres, one turbo, and electronics between the axles that pull it round a bend. */
const NOWAKI: CarPhysics = {
  id: 'car12', body: body('car12', 4.37, 1.79, 1.40, 2.63, 0.87, [0.80, -1.45]),
  engine: {
    rpm: [0, 800, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000], torque: [0, 86, 126, 168, 244, 376, 512, 548, 530, 500, 462, 424, 370, 288, 186, 100], press: [1, 1.04, 1.12, 1.27, 1.6, 2.1, 2.62, 2.85, 2.82, 2.72, 2.6, 2.45, 2.3, 2.1, 1.85, 1.6],
    inertia: 0.155, limiter: 7500, idle: 1150, friction: [15, 0.0058], brake: 92, fill: 0.038, peak: 600, crackle: 0, lag: 0.96,
    shift: { up: [5100, 1350], brake: [6900, 5900], roll: [5800, 3100, 1150], hold: 1.3 }, launch: 4600, clutch: [1500, 2400, 1950, 1550],
  },
  drive: four([3.15, 2.18, 1.67, 1.34, 1.11, 0.95], 4.50, 930, { preload: 70, power: 0.26, coast: 0.10 }, { preload: 80, power: 0.38, coast: 0.26 }),
  vehicle: chassis({
    mass: 1370, inertia: [1720, 1820, 460], cgHeight: 0.455, wheelbase: 2.63, frontWeight: 0.575, trackF: 1.55, trackR: 1.55, maxSteer: 0.62, steerRate: 3.1,
    brakeTorque: 4400, brakeBias: 0.68, handbrakeTorque: 2600, arbF: 8_500, arbR: 15_500, rearGrip: 1.06, frontShare: 0.47, springs: [1.0, 0.97], dampers: [1.0, 0.97], tyreRadius: 0.322, unsprung: 37, antiRoll: 24_000, dragArea: 0.82, liftF: 0.10, liftR: 0.18, centreLock: { power: 0.40, coast: 0.06, brake: 0.03 },
  }),
};

// ---- Group S: 450 to 500 hp, four driven wheels, hardly any weight ----
/** Number 2. Built as a rally car from the first line: engine in the middle, gearbox in the nose, weight where it belongs. The calmest of the four wild ones. */
const REV: CarPhysics = {
  id: 'car2', body: body('car2', 4.00, 1.80, 1.32, 2.53, 0.74, [0.85, -1.05]),
  engine: {
    rpm: [0, 1000, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500], torque: [0, 90, 134, 164, 222, 312, 412, 478, 500, 504, 498, 484, 455, 402, 318, 208], press: [1, 1.03, 1.1, 1.22, 1.5, 1.95, 2.5, 2.85, 3.0, 3.05, 3.05, 3.0, 2.9, 2.7, 2.4, 2.1],
    inertia: 0.140, limiter: 7900, idle: 1200, friction: [15, 0.0056], brake: 88, fill: 0.036, peak: 545, crackle: 0, lag: 1.10,
    shift: { up: [5500, 1550], brake: [7300, 6300], roll: [6200, 3400, 1250], hold: 1.3 }, launch: 5000, clutch: [1700, 2700, 2250, 1750],
  },
  drive: four([3.05, 2.18, 1.69, 1.37, 1.14, 0.97], 4.75, 900, { preload: 60, power: 0.22, coast: 0.10 }, { preload: 90, power: 0.42, coast: 0.30 }),
  vehicle: chassis({
    mass: 1180, inertia: [1360, 1420, 400], cgHeight: 0.425, wheelbase: 2.53, frontWeight: 0.485, trackF: 1.54, trackR: 1.54, maxSteer: 0.64, steerRate: 3.2, grip: 1.055,
    brakeTorque: 4050, brakeBias: 0.625, handbrakeTorque: 2500, arbF: 11_000, arbR: 9_500, rearGrip: 1.11, frontShare: 0.40, springs: [0.86, 0.94], dampers: [0.88, 0.94], tyreRadius: 0.320, unsprung: 35, antiRoll: 21_000, dragArea: 0.80, liftF: 0.08, liftR: 0.05, centreLock: { power: 0.34, coast: 0.10, brake: 0.05 },
  }),
};
/** Number 10. Five cylinders ahead of the front axle and a chassis cut short to make it turn at all. It wants to go straight on and has to be thrown. */
const HEULER: CarPhysics = {
  id: 'car10', body: body('car10', 4.24, 1.86, 1.35, 2.24, 0.98, [0.70, -1.30]),
  engine: {
    rpm: [0, 1000, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500], torque: [0, 98, 152, 196, 276, 380, 476, 534, 552, 554, 542, 516, 480, 426, 344, 232], press: [1, 1.04, 1.13, 1.3, 1.65, 2.15, 2.65, 2.95, 3.05, 3.1, 3.05, 3.0, 2.9, 2.7, 2.4, 2.1],
    inertia: 0.165, limiter: 8000, idle: 1100, friction: [17, 0.0060], brake: 102, fill: 0.040, peak: 600, crackle: 0, lag: 1.06,
    shift: { up: [5400, 1650], brake: [7300, 6300], roll: [6200, 3300, 1300], hold: 1.3 }, launch: 4900, clutch: [1600, 2600, 2150, 1700],
  },
  drive: four([3.05, 2.17, 1.67, 1.34, 1.11, 0.94], 4.70, 980, { preload: 60, power: 0.20, coast: 0.10 }, { preload: 100, power: 0.44, coast: 0.30 }),
  vehicle: chassis({
    mass: 1230, inertia: [1520, 1500, 410], cgHeight: 0.44, wheelbase: 2.24, frontWeight: 0.575, trackF: 1.52, trackR: 1.50, maxSteer: 0.66, steerRate: 3.2, grip: 1.055,
    brakeTorque: 4200, brakeBias: 0.68, handbrakeTorque: 2700, arbF: 7_000, arbR: 16_500, rearGrip: 1.10, frontShare: 0.45, springs: [1.0, 0.86], dampers: [1.0, 0.88], tyreRadius: 0.322, unsprung: 36, antiRoll: 22_000, dragArea: 0.86, liftF: 0.04, liftR: 0.00, centreLock: { power: 0.42, coast: 0.10, brake: 0.05 },
  }),
};
/** Number 21. Short, broad and light, the engine across behind the seats. Changes its mind faster than its driver. */
const SOLITAIRE: CarPhysics = {
  id: 'car21', body: body('car21', 3.84, 1.78, 1.36, 2.54, 0.64, [0.85, -1.35]),
  engine: {
    rpm: [0, 1000, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500], torque: [0, 84, 130, 166, 236, 344, 440, 478, 484, 482, 476, 466, 446, 402, 312, 200], press: [1, 1.03, 1.1, 1.24, 1.55, 2.1, 2.65, 2.95, 3.0, 3.05, 3.05, 3.0, 2.9, 2.7, 2.4, 2.1],
    inertia: 0.125, limiter: 7900, idle: 1200, friction: [14, 0.0052], brake: 80, fill: 0.034, peak: 524, crackle: 0, lag: 1.00,
    shift: { up: [5500, 1550], brake: [7300, 6300], roll: [6200, 3400, 1250], hold: 1.3 }, launch: 4900, clutch: [1700, 2700, 2250, 1750],
  },
  drive: four([3.10, 2.22, 1.72, 1.39, 1.15, 0.97], 4.70, 870, { preload: 50, power: 0.20, coast: 0.08 }, { preload: 80, power: 0.40, coast: 0.28 }),
  vehicle: chassis({
    mass: 1070, inertia: [1200, 1210, 365], cgHeight: 0.435, wheelbase: 2.54, frontWeight: 0.455, trackF: 1.48, trackR: 1.48, maxSteer: 0.64, steerRate: 3.4, grip: 1.055,
    brakeTorque: 3700, brakeBias: 0.605, handbrakeTorque: 2300, arbF: 10_500, arbR: 8_500, rearGrip: 1.12, frontShare: 0.34, springs: [0.80, 0.90], dampers: [0.82, 0.91], tyreRadius: 0.318, unsprung: 33, antiRoll: 19_000, dragArea: 0.82, liftF: 0.06, liftR: 0.02, centreLock: { power: 0.30, coast: 0.08, brake: 0.04 },
  }),
};
/** Number 3. Compressor for below, turbo for above, so there is no gap and no warning. The lightest and the angriest. */
const KOGARASHI: CarPhysics = {
  id: 'car3', body: body('car3', 4.00, 1.80, 1.38, 2.44, 0.78, [0.78, -1.05]),
  engine: {
    rpm: [0, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 6500, 7000, 7500, 8000, 8500, 9000], torque: [0, 116, 184, 252, 310, 348, 392, 428, 456, 464, 466, 456, 430, 368, 262], press: [1, 1.15, 1.4, 1.7, 1.95, 2.1, 2.3, 2.5, 2.7, 2.8, 2.85, 2.8, 2.7, 2.5, 2.2],
    inertia: 0.130, limiter: 8500, idle: 1250, friction: [18, 0.0062], brake: 96, fill: 0.030, peak: 520, crackle: 0, lag: 1.15, blower: 1.95,
    shift: { up: [5600, 2050], brake: [7800, 6700], roll: [6600, 3300, 1500], hold: 1.3 }, launch: 4800, clutch: [1600, 2700, 2200, 1700],
  },
  drive: four([3.05, 2.20, 1.72, 1.40, 1.17, 1.00], 4.95, 880, { preload: 50, power: 0.20, coast: 0.08 }, { preload: 90, power: 0.42, coast: 0.30 }),
  vehicle: chassis({
    mass: 1060, inertia: [1180, 1160, 360], cgHeight: 0.43, wheelbase: 2.44, frontWeight: 0.455, trackF: 1.50, trackR: 1.52, maxSteer: 0.66, steerRate: 3.4, grip: 1.05,
    brakeTorque: 3700, brakeBias: 0.60, handbrakeTorque: 2300, arbF: 11_500, arbR: 8_000, rearGrip: 1.14, frontShare: 0.32, springs: [0.80, 0.91], dampers: [0.82, 0.92], tyreRadius: 0.320, unsprung: 33, antiRoll: 19_000, dragArea: 0.84, liftF: 0.06, liftR: 0.00, centreLock: { power: 0.30, coast: 0.10, brake: 0.05 },
  }),
};
// ---- Harlan: big engines in front, everything to the rear wheels, half a tonne more than the others, and soft enough to feel all of it. They leave the line best just off idle: more only burns rubber ----
/** Number 38. Four litres in a V of six: pulls from idle like a tractor and is out of breath at six. The lightest Harlan, which means little. */
const COPPERHEAD: CarPhysics = {
  id: 'car38', body: body('car38', 4.65, 1.86, 1.35, 2.57, 0.96, [0.62, -1.40]),
  engine: {
    rpm: [0, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000], torque: [0, 262, 318, 366, 398, 420, 432, 434, 428, 412, 384, 344, 282, 200], press: null, inertia: 0.215, limiter: 6300, idle: 780, friction: [19, 0.0064], brake: 112, fill: 0.034, peak: 480, crackle: 0.45,
    shift: { up: [3900, 1850], brake: [5900, 5000], roll: [4700, 2250, 1400], hold: 1.3 }, launch: 1550, clutch: [1150, 2100, 1650, 1250],
  },
  drive: two([3.05, 2.10, 1.58, 1.27, 1.05, 0.89], 4.05, 800, { preload: 100, power: 0.44, coast: 0.18 }, false, { wheelInertia: 1.35, gearboxInertia: 0.014 }),
  vehicle: chassis({
    mass: 1430, inertia: [2020, 2140, 500], cgHeight: 0.475, wheelbase: 2.57, frontWeight: 0.545, trackF: 1.53, trackR: 1.55, maxSteer: 0.72, steerRate: 2.8, grip: 1.03,
    brakeTorque: 4450, brakeBias: 0.665, handbrakeTorque: 2700, arbF: 11_500, arbR: 4_200, rearGrip: 1.10, frontShare: 0, springs: [0.90, 0.80], dampers: [0.84, 0.76], tyreRadius: 0.320, unsprung: 40, antiRoll: 27_000, dragArea: 0.82, liftF: 0.10, liftR: 0.26,
  }),
};
/** Number 57. Eight cylinders, two valves each, and more torque at walking pace than most cars ever make. Turns in when it is ready, leaves sideways. */
const SIDEWINDER: CarPhysics = {
  id: 'car57', body: body('car57', 4.90, 1.90, 1.31, 2.57, 1.12, [0.72, -1.35]),
  engine: {
    rpm: [0, 800, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500], torque: [0, 385, 462, 508, 544, 572, 590, 600, 594, 574, 538, 486, 410, 304, 190], press: null, inertia: 0.265, limiter: 6500, idle: 760, friction: [24, 0.0076], brake: 146, fill: 0.036, peak: 650, crackle: 0.72,
    shift: { up: [4000, 1950], brake: [6100, 5200], roll: [4800, 2300, 1400], hold: 1.3 }, launch: 1500, clutch: [1150, 2150, 1650, 1250],
  },
  drive: two([2.85, 1.96, 1.48, 1.19, 0.99, 0.84], 3.95, 1080, { preload: 120, power: 0.46, coast: 0.20 }, false, { wheelInertia: 1.45, gearboxInertia: 0.016 }),
  vehicle: chassis({
    mass: 1560, inertia: [2300, 2440, 540], cgHeight: 0.455, wheelbase: 2.57, frontWeight: 0.55, trackF: 1.55, trackR: 1.57, maxSteer: 0.72, steerRate: 2.8, grip: 1.05,
    brakeTorque: 4950, brakeBias: 0.665, handbrakeTorque: 3000, arbF: 12_500, arbR: 4_200, rearGrip: 1.14, frontShare: 0, springs: [0.98, 0.86], dampers: [0.90, 0.81], tyreRadius: 0.325, unsprung: 43, antiRoll: 29_000, dragArea: 0.76, liftF: 0.08, liftR: 0.16,
  }),
};
/** Number 52. The same eight cylinders on a flat crank: less weight to spin, 8200 rpm, and a tone that belongs to another continent. Two wheels against the four of everyone else in its group. */
const DIAMONDBACK: CarPhysics = {
  id: 'car52', body: body('car52', 4.82, 1.98, 1.37, 2.72, 0.98, [0.70, -1.45]),
  engine: {
    rpm: [0, 1000, 2000, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500, 9000], torque: [0, 318, 418, 500, 534, 562, 582, 592, 594, 590, 580, 564, 536, 490, 402, 280], press: null, inertia: 0.180, limiter: 8250, idle: 950, friction: [22, 0.0066], brake: 138, fill: 0.020, peak: 650, crackle: 0.85,
    shift: { up: [4900, 2800], brake: [7800, 6800], roll: [6500, 2950, 2300], hold: 1.3 }, launch: 1700, clutch: [1500, 2600, 2150, 1650],
  },
  drive: two([3.10, 2.18, 1.68, 1.37, 1.14, 0.96], 4.25, 1120, { preload: 130, power: 0.48, coast: 0.24 }, false, { wheelInertia: 1.5, gearboxInertia: 0.014 }),
  vehicle: chassis({
    mass: 1480, inertia: [2140, 2280, 540], cgHeight: 0.445, wheelbase: 2.72, frontWeight: 0.525, trackF: 1.63, trackR: 1.66, maxSteer: 0.72, steerRate: 3.0, grip: 1.11,
    brakeTorque: 5250, brakeBias: 0.645, handbrakeTorque: 3100, arbF: 14_000, arbR: 4_600, rearGrip: 1.24, frontShare: 0, springs: [1.02, 0.94], dampers: [0.96, 0.89], tyreRadius: 0.335, unsprung: 42, antiRoll: 28_000, dragArea: 0.86, liftF: 0.03, liftR: -0.04,
  }),
};
export const FLEET: Record<string, CarPhysics> = { car41: FYR, car33: NAGI, car63: FANG, car8: RAGOT, car12: NOWAKI, car2: REV, car10: HEULER, car21: SOLITAIRE, car3: KOGARASHI, car38: COPPERHEAD, car57: SIDEWINDER, car52: DIAMONDBACK };
export type { EngineParams };
