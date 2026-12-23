import type { CarInfo } from '../cars.ts';
export interface Fact { name: string; value: string; /** Length of the line: against a round figure that a car at the top of every class would reach. */ share: number }
/** The figures of a car for its screen. They are what the simulation drives; tests/physics/facts.test.ts measures them again. */
export const factList = ({ facts: F }: CarInfo): Fact[] => [
  { name: 'Power', value: `${F.hp} hp`, share: F.hp / 400 }, { name: 'Torque', value: `${F.nm} Nm`, share: F.nm / 650 }, { name: '0 to 100 km/h', value: `${F.to100.toFixed(1)} s`, share: 3 / F.to100 }, { name: '100 to 0 km/h', value: `${F.stop} m`, share: 32 / F.stop },
  { name: 'Top speed', value: `${F.top} km/h`, share: F.top / 260 }, { name: 'Weight with crew', value: `${F.kg} kg`, share: 1050 / F.kg },
];
