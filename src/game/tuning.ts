import { PARTS, performanceCar, type Dyno, type Upgrades } from '../physics/performance.ts';
import streetSpecs from '../physics/street.json';
export const isStreet = (id: string) => Object.hasOwn(streetSpecs, id);
export const MAPS = ['ecuLow','ecuMid','ecuHigh','boostLow','boostMid','boostHigh','frontAero','rearAero','nitrous'] as const;
const extras = [...PARTS.map(k => 'part_' + k), ...MAPS.map(k => 'map_' + k)];
import type { EngineParams } from '../physics/engine.ts';
import type { CarPhysics } from '../physics/vehicle.ts';

/** Every setting in steps from -10 to 10, 0 is how the car leaves the factory. Settings that are 0 can be missing. */
export type Tune = Record<string, number>;
export const STEPS = 10;
export interface Slider { key: string; name: string; /** What the two ends mean. */ low: string; high: string; /** What it does and what it costs. */ say: string; /** Only for cars that have such a part. */ has?: (c: CarPhysics) => boolean; /** The figure it stands for in this car. */ show?: (c: CarPhysics) => string; /** Not a scale but one of these, the factory's first. */ pick?: string[] }
export interface Tab { id: string; name: string; list: Slider[] }
const turbo = (c: CarPhysics) => c.engine.press !== null, awd = (c: CarPhysics) => c.vehicle.frontShare > 0 && c.vehicle.frontShare < 1, front = (c: CarPhysics) => c.vehicle.frontShare > 0, rear = (c: CarPhysics) => c.vehicle.frontShare < 1;
const pct = (v: number): string => `${Math.round(v * 100)} %`, gearName = (i: number) => ['1st', '2nd', '3rd', '4th', '5th', '6th'][i];
/** km/h at the limiter in a gear. */
export const speedIn = (c: CarPhysics, g: number): number => c.engine.limiter * Math.PI / 30 / (c.drive.gears[g] * c.drive.final) * c.vehicle.tyreRadius * 3.6;

export const TABS: Tab[] = [
  { id: 'tyres', name: 'Tyres', list: [
    { key: 'tyres', name: 'Tyres', low: 'Rally', high: 'Street', pick: ['Rally', 'Street'], say: 'Rally tyres have deep blocks that bite into gravel, snow and earth. On tarmac the blocks bend and slide. Street tyres lie flat and come with larger brakes: a quarter more grip on tarmac, and they answer at once. On anything loose they are lost.' },
    { key: 'pressF', name: 'Pressure front', low: 'Low', high: 'High', say: 'High pressure grips and answers better on tarmac and swept gravel. Low pressure holds better on loose gravel, snow and ice, but the car reacts later.', show: c => `${(1.9 + 0.05 * (c.vehicle.press?.[0] ?? 0)).toFixed(2)} bar` },
    { key: 'pressR', name: 'Pressure rear', low: 'Low', high: 'High', say: 'The same at the back. A rear axle that grips less than the front one makes the tail come round sooner.', show: c => `${(1.9 + 0.05 * (c.vehicle.press?.[1] ?? 0)).toFixed(2)} bar` },
  ] },
  { id: 'gears', name: 'Gearbox', list: [
    { key: 'final', name: 'All gears', low: 'Acceleration', high: 'Top speed', say: 'Short gears pull harder and run out of revs sooner. Long gears are faster on the straight and lazier out of corners.', show: c => `${Math.round(speedIn(c, c.drive.gears.length - 1))} km/h` },
    ...Array.from({ length: 6 }, (_, i): Slider => ({ key: `gear${i + 1}`, name: `${gearName(i)} gear`, low: 'Shorter', high: 'Longer', say: i === 0 ? 'For the start and hairpins. Too short and the wheels only spin.' : 'Close the gap to the gear below and the engine stays in its best range after shifting up.', has: c => c.drive.gears.length > i, show: c => `${Math.round(speedIn(c, i))} km/h` })),
  ] },
  { id: 'engine', name: 'Engine', list: [
    { key: 'boost', name: 'Boost', low: 'Early', high: 'Strong', say: 'More boost means more power, and a longer wait for it. Less boost comes sooner and is easier to dose.', has: turbo, show: c => `${(Math.max(...c.engine.press!) - 1).toFixed(2)} bar` },
    { key: 'band', name: 'Pull', low: 'Low revs', high: 'High revs', say: 'Moves the strength of the engine. Down low it pulls out of every corner, up high it rewards those who hold on to the gear.', show: c => { const E = c.engine; let best = 0, at = 0; for (let i = 0; i < E.rpm.length; i++) if (E.rpm[i] <= E.limiter && E.torque[i] * E.rpm[i] > best) { best = E.torque[i] * E.rpm[i]; at = E.rpm[i]; } return `${at} rpm`; } },
    { key: 'pedal', name: 'Throttle', low: 'Gentle', high: 'Sharp', say: 'Sharp gives most of the power in the first half of the pedal. Gentle is easier on ice and with rear-wheel drive.' },
    { key: 'braking', name: 'Engine braking', low: 'Little', high: 'Strong', say: 'Strong slows the car as soon as you lift and in every downshift. On ice it can drag the driven wheels loose.', show: c => pct(c.engine.braking ?? 1) },
  ] },
  { id: 'chassis', name: 'Suspension', list: [
    { key: 'ride', name: 'Ride height', low: 'Low', high: 'High', say: 'Low rolls less and turns in quicker. High keeps the floor off the ground on jumps and ruts.', show: c => `${Math.round((c.vehicle.ride ?? 0) * 1000) >= 0 ? '+' : '−'}${Math.abs(Math.round((c.vehicle.ride ?? 0) * 1000))} mm` },
    { key: 'springF', name: 'Springs front', low: 'Soft', high: 'Stiff', say: 'Soft springs keep the wheels on rough ground. Stiff ones answer faster and roll less, and skip over bumps.', show: c => pct(c.vehicle.springs[0]) },
    { key: 'springR', name: 'Springs rear', low: 'Soft', high: 'Stiff', say: 'Stiffer at the back than at the front helps the car to turn, and lets the tail go sooner.', show: c => pct(c.vehicle.springs[1]) },
    { key: 'dampF', name: 'Dampers front', low: 'Soft', high: 'Stiff', say: 'They calm the springs. Too soft and the car floats, too stiff and it hammers over every stone.', show: c => pct(c.vehicle.dampers[0]) },
    { key: 'dampR', name: 'Dampers rear', low: 'Soft', high: 'Stiff', say: 'Stiff makes quick changes of direction livelier. Soft puts the power down better on rough ground.', show: c => pct(c.vehicle.dampers[1]) },
    { key: 'barF', name: 'Anti-roll bar front', low: 'Soft', high: 'Stiff', say: 'Stiff at the front: the car stays flat and pushes wide sooner.', show: c => `${(c.vehicle.arbF / 1000).toFixed(1)} N/mm` },
    { key: 'barR', name: 'Anti-roll bar rear', low: 'Soft', high: 'Stiff', say: 'Stiff at the rear: the car turns in eagerly and the tail follows sooner.', show: c => `${(c.vehicle.arbR / 1000).toFixed(1)} N/mm` },
    { key: 'tiltF', name: 'Wheel tilt front', low: 'Upright', high: 'Leaning in', say: 'Leaning in gives more grip in corners and less for braking and pulling.', show: c => `${((-0.035 + (c.vehicle.tilt?.[0] ?? 0)) * 57.3).toFixed(1)}°` },
    { key: 'tiltR', name: 'Wheel tilt rear', low: 'Upright', high: 'Leaning in', say: 'Leaning in calms the tail in corners and costs a little traction.', show: c => `${((-0.022 + (c.vehicle.tilt?.[1] ?? 0)) * 57.3).toFixed(1)}°` },
  ] },
  { id: 'drive', name: 'Drive', list: [
    { key: 'lockF', name: 'Front lock', low: 'Open', high: 'Tight', say: 'Tight pulls the car out of the corner by both front wheels, and makes the steering heavier to turn in.', has: front, show: c => pct(c.drive.frontLsd.power) },
    { key: 'lockR', name: 'Rear lock on power', low: 'Open', high: 'Tight', say: 'Tight puts more power down and turns the car with the throttle. Open is tamer and spins the inner wheel.', has: rear, show: c => pct(c.drive.rearLsd.power) },
    { key: 'coastR', name: 'Rear lock off power', low: 'Open', high: 'Tight', say: 'Tight keeps the car straight when you lift. Open lets it turn in.', has: rear, show: c => pct(c.drive.rearLsd.coast) },
    { key: 'split', name: 'Power split', low: 'Rear', high: 'Front', say: 'More to the rear swings the tail with the throttle. More to the front pulls straight and pushes wide.', has: awd, show: c => `${Math.round(c.vehicle.frontShare * 100)} : ${Math.round((1 - c.vehicle.frontShare) * 100)}` },
    { key: 'centre', name: 'Centre lock', low: 'Open', high: 'Tight', say: 'Tight ties both axles together: best traction on loose ground, slow to turn on tarmac.', has: awd, show: c => pct(c.vehicle.centreLock.power) },
  ] },
  { id: 'brakes', name: 'Brakes and steering', list: [
    { key: 'brake', name: 'Brake force', low: 'Gentle', high: 'Hard', say: 'Hard stops sooner on tarmac and locks the wheels more easily on everything else.', show: c => `${(c.vehicle.brakeTorque / 1000).toFixed(1)} kNm` },
    { key: 'bias', name: 'Brake balance', low: 'Rear', high: 'Front', say: 'To the front it stops straight. To the rear the tail helps to turn in, and can overtake you.', show: c => `${Math.round(c.vehicle.brakeBias * 100)} : ${Math.round((1 - c.vehicle.brakeBias) * 100)}` },
    { key: 'hand', name: 'Handbrake', low: 'Gentle', high: 'Hard', say: 'How hard the lever grabs the rear wheels.', show: c => `${(c.vehicle.handbrakeTorque / 1000).toFixed(1)} kNm` },
    { key: 'lock', name: 'Steering angle', low: 'Small', high: 'Large', say: 'A large angle catches bigger slides and gets round hairpins. A small one is calmer at speed.', show: c => `${Math.round(c.vehicle.maxSteer * 57.3)}°` },
    { key: 'quick', name: 'Steering speed', low: 'Slow', high: 'Fast', say: 'How fast the wheels follow your hands.', show: c => `${Math.round(c.vehicle.steerRate * 57.3)}° per second` },
  ] },
];
export const SLIDERS = TABS.flatMap(t => t.list);
/** What can be set on this car. */
export const tabsFor = (c: CarPhysics): Tab[] => TABS.map(t => ({ ...t, list: t.list.filter(s => !s.has || s.has(c)) })).filter(t => t.list.length);
const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** How far a setting goes. */
export const ends = (s: Slider): [number, number] => s.pick ? [0, s.pick.length - 1] : [-STEPS, STEPS];
/** Only known settings, whole steps, within the limits, nothing that is 0. For everything that comes out of a store. */
export function clean(t: unknown): Tune {
  const o: Tune = {};
  if (!t || typeof t !== 'object') return o;
  for (const s of SLIDERS) {
    const v = Math.round(Number((t as Tune)[s.key])), k = lim(v, ...ends(s));
    if (Number.isFinite(v) && k !== 0) o[s.key] = k;
  }
  for (const key of extras) {
    const v = (t as Tune)[key], n = key.startsWith('map_') ? lim(Math.round(v), -5, 5) : lim(Math.round(v), 0, 3);
    if (Number.isFinite(v) && n) o[key] = n;
  }
  return o;
}
export const same = (a: Tune, b: Tune): boolean => extras.every(k => (a[k] ?? 0) === (b[k] ?? 0)) && SLIDERS.every(s => (a[s.key] ?? 0) === (b[s.key] ?? 0));

function engine(E: EngineParams, v: (k: string) => number): EngineParams {
  const boost = E.press ? v('boost') : 0, band = v('band'), mid = E.limiter * 0.62; let { torque, press } = E;
  if (boost) { const on = (r: number) => lim((r - 2200) / 1800, 0, 1); torque = torque.map((t, i) => t * (1 + 0.014 * boost * on(E.rpm[i]))); press = press!.map((p, i) => 1 + (p - 1) * (1 + 0.022 * boost * on(E.rpm[i]))); }
  if (band) torque = torque.map((t, i) => t * (1 + 0.0145 * band * lim((E.rpm[i] - mid) / mid, -0.8, 0.6) * (E.rpm[i] > mid ? 1 : 1.25)));
  return { ...E, launch: E.launch * (v('tyres') ? 1.2 : 1) /* more grip wants more revs, or the engine drowns */, torque, press, peak: E.peak * (1 + 0.010 * boost), spool: 1 + 0.045 * boost, pedal: v('pedal') ? 2 ** (-0.075 * v('pedal')) : undefined, braking: 1 + 0.075 * v('braking') };
}
/** The car with everything set as asked. From the factory if nothing is. */
export function tuned(car: CarPhysics, tune: Tune): CarPhysics {
  if (!isStreet(car.id)) return adjusted(car, tune);

  const stages: Upgrades = {}, maps: Dyno = {};
  for (const k of PARTS) stages[k] = tune['part_' + k] ?? 0;
  for (const k of MAPS) maps[k] = tune['map_' + k] ?? 0;
  return adjusted(performanceCar(car, stages, maps), tune);
}
function adjusted(car: CarPhysics, tune: Tune): CarPhysics {
  if (!SLIDERS.some(s => tune[s.key])) return car; const v = (k: string): number => { const s = SLIDERS.find(q => q.key === k)!; return s.has && !s.has(car) ? 0 : lim(tune[k] ?? 0, ...ends(s)); }, P = car.vehicle, D = car.drive;
  const share = awd(car) ? lim(P.frontShare + 0.022 * v('split'), 0.25, 0.75) : P.frontShare, lsd = (l: typeof D.frontLsd, a: number, b = a) => ({ preload: l.preload * (1 + 0.06 * a), power: Math.min(0.95, l.power * (1 + 0.075 * a)), coast: Math.min(0.9, l.coast * (1 + 0.085 * b)) }), ride = 0.003 * v('ride');
  return {
    ...car, engine: engine(car.engine, k => k === 'tyres' && isStreet(car.id) ? 0 : v(k)),
    drive: { ...D, final: D.final * (1 - 0.022 * v('final')), gears: D.gears.map((g, i) => g * (1 - 0.013 * v(`gear${i + 1}`))), frontShare: share, frontLsd: lsd(D.frontLsd, v('lockF')), rearLsd: lsd(D.rearLsd, v('lockR'), v('coastR')) },
    vehicle: {
      ...P, frontShare: share, ...(v('tyres') ? { street: true } : {}), ride: (P.ride ?? 0) + ride, cgHeight: P.cgHeight + ride, press: [v('pressF'), v('pressR')], tilt: [-0.004 * v('tiltF'), -0.004 * v('tiltR')], springs: [P.springs[0] * 2 ** (0.07 * v('springF')), P.springs[1] * 2 ** (0.07 * v('springR'))], dampers: [P.dampers[0] * 2 ** (0.075 * v('dampF')), P.dampers[1] * 2 ** (0.075 * v('dampR'))],
      arbF: P.arbF * 2 ** (0.12 * v('barF')), arbR: P.arbR * 2 ** (0.12 * v('barR')), brakeTorque: P.brakeTorque * (1 + 0.03 * v('brake')) * (v('tyres') && !isStreet(car.id) ? 1.16 : 1) /* the larger brakes that go with them, or the grip could not be used */, brakeBias: lim(P.brakeBias + 0.012 * v('bias'), 0.45, 0.88), handbrakeTorque: P.handbrakeTorque * (1 + 0.05 * v('hand')), maxSteer: P.maxSteer + 0.018 * v('lock'), steerRate: P.steerRate * (1 + 0.05 * v('quick')),
      centreLock: { ...P.centreLock, power: lim(P.centreLock.power * (1 + 0.1 * v('centre')), 0, 1), coast: lim(P.centreLock.coast * (1 + 0.1 * v('centre')), 0, 1) },
    },
  };
}

/** Setups that come with every car: a sound start for each kind of road. */
export const READY: { id: string; name: string; about: string; tune: Tune }[] = [
  { id: 'factory', name: 'Factory', about: 'As it was built. Good everywhere, best nowhere.', tune: {} },
  { id: 'tarmac', name: 'Tarmac', about: 'Street tyres, low, stiff, high pressure. For dry mountain roads.', tune: { pressF: 7, pressR: 6, ride: -7, springF: 5, springR: 5, dampF: 4, dampR: 4, barF: 3, barR: 4, tiltF: 5, tiltR: 3, brake: 2, final: -2, centre: -4, lockR: -1, quick: 2, tyres: 1 } },
  { id: 'gravel', name: 'Gravel', about: 'Higher and softer, soaks up ruts and jumps.', tune: { pressF: -4, pressR: -4, ride: 5, springF: -3, springR: -3, dampF: -1, dampR: -2, barF: -2, barR: -1, centre: 3, lockR: 3, final: -2 } },
  { id: 'ice', name: 'Ice', about: 'Soft and gentle, nothing that surprises.', tune: { pressF: -7, pressR: -8, springF: -4, springR: -5, dampF: -3, dampR: -4, barF: -2, barR: -5, pedal: -7, braking: -6, brake: -4, bias: -1, boost: -5, band: -4, centre: 5, lockF: 2, lockR: -2, tiltF: -3, tiltR: -3 } },
  { id: 'drift', name: 'Drift', about: 'The tail leads. Slower, and much more fun.', tune: { pressF: 2, pressR: 7, springR: 5, barF: -4, barR: 6, dampR: 3, lockR: 8, coastR: -5, split: -8, bias: -5, hand: 7, lock: 9, quick: 6, pedal: 4, final: -5, boost: 4, tiltR: -5 } },
];
