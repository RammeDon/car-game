import { fullTorque } from '../../physics/engine.ts';
import type { CarPhysics } from '../../physics/vehicle.ts';
import type { CarInfo } from '../cars.ts';
export interface Fact { name: string; value: string; /** Length of the line: against a round figure that a car at the top of every class would reach. */ share: number }
/** The figures of a car for its screen. They are what the simulation drives; tests/physics/facts.test.ts measures them again. */
export const factList = ({ facts: F, street }: CarInfo): Fact[] => [
  { name: 'Power', value: `${F.hp} hp`, share: F.hp / 400 }, { name: 'Torque', value: `${F.nm} Nm`, share: F.nm / 650 }, { name: '0 to 100 km/h', value: `${F.to100.toFixed(1)} s`, share: 3 / F.to100 }, { name: '100 to 0 km/h', value: `${F.stop} m`, share: 32 / F.stop },
  { name: 'Top speed', value: `${F.top} km/h`, share: F.top / 260 }, { name: street ? 'Kerb weight' : 'Weight with crew', value: `${F.kg} kg`, share: 1050 / F.kg },
];

export function fittedFacts(car: CarPhysics): Fact[] {
  const e = car.engine, v = car.vehicle;
  let hp = 0, nm = 0;
  for (let r = 1000; r < e.limiter; r += 50) {
    const t = fullTorque(r, e);
    hp = Math.max(hp, t * r * Math.PI / 30 / 735.5);
    nm = Math.max(nm, t);
  }
  return [
    { name: 'Power', value: Math.round(hp) + ' hp', share: hp / 800 },
    { name: 'Torque', value: Math.round(nm) + ' Nm', share: nm / 950 },
    { name: 'Weight', value: v.mass + ' kg', share: 850 / v.mass },
    { name: 'Power per tonne', value: Math.round(1000 * hp / v.mass) + ' hp/t', share: hp / v.mass / 0.65 },
    { name: 'Ride height change', value: Math.round((v.ride ?? 0) * 1000) + ' mm', share: 0.5 + (v.ride ?? 0) * 8 },
    { name: 'Nitrous', value: v.nitrous ? v.nitrous.seconds.toFixed(1) + ' s' : 'None', share: (v.nitrous?.seconds ?? 0) / 16 },
  ];
}
