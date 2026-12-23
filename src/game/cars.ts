import { CAR_PHYSICS, type CarPhysics } from '../physics/vehicle.ts';

/** Figures as the simulation drives them; tests/physics/facts.test.ts measures them again. */
export interface CarFacts { hp: number; hpAt: number; nm: number; nmAt: number; kg: number; /** Seconds, metres, km/h, g. */ to100: number; stop: number; top: number; grip: number }
export interface Gauge { top: number; red: number; shift: number; boost: number }
export interface CarInfo { id: string; number: number; name: string; /** Which wheels are driven. */ drive: string; engine: string; about: string; /** Its light in the menus, as a CSS colour. */ neon: string; /** Rev counter: end of the scale, start of the red, and when to shift; end of the boost scale in bar, 0 without a turbo. */ gauge: Gauge; facts: CarFacts; physics: CarPhysics }
export const CARS: CarInfo[] = [
  { id: 'car17', number: 17, name: 'Number 17', drive: 'Four-wheel drive', engine: '2.0 turbo boxer', neon: '#2f9bff', gauge: { top: 8000, red: 6800, shift: 6100, boost: 2 }, physics: CAR_PHYSICS.car17, about: 'Grip out of every corner and a turbo that hits at 3500 rpm. Slides on all four wheels.', facts: { hp: 352, hpAt: 5800, nm: 572, nmAt: 4000, kg: 1390, to100: 3.6, stop: 38, top: 210, grip: 1.0 } },
  { id: 'car30', number: 30, name: 'Number 30', drive: 'Rear-wheel drive', engine: '2.3 straight four', neon: '#ff2a4d', gauge: { top: 9000, red: 8000, shift: 7700, boost: 0 }, physics: CAR_PHYSICS.car30, about: 'No turbo, no front drive, no mercy. The throttle steers the tail, so wait until the car points straight.', facts: { hp: 303, hpAt: 7500, nm: 300, nmAt: 6500, kg: 1200, to100: 5.0, stop: 39, top: 198, grip: 1.0 } },
  { id: 'car6', number: 6, name: 'Number 6', drive: 'Front-wheel drive', engine: '1.6 straight four', neon: '#ff7a1a', gauge: { top: 10000, red: 9300, shift: 9050, boost: 0 }, physics: CAR_PHYSICS.car6, about: 'Small, light, nervous. Lives between 6500 and 9500 rpm, pulls wide on power and turns in the moment you lift.', facts: { hp: 219, hpAt: 9000, nm: 184, nmAt: 7800, kg: 1160, to100: 6.3, stop: 40, top: 183, grip: 1.0 } },
];
export const carOf = (id: string | null | undefined): CarInfo => CARS.find(c => c.id === id) ?? CARS[0];
