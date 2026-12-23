/** The car's figures as the simulation drives them; tests/physics/facts.test.ts measures them again. */
export { fullTorque } from '../../physics/engine.ts';
export const BOOST_NOTE = 'The turbo wakes up at 3000 rpm.';
export interface Fact { name: string; value: string; /** Length of the bar: against the round figure in brackets, which a car at the top of every class would reach. */ share: number }
export const FACTS = { hp: 352, nm: 572, kg: 1390, to100: 3.6, stop: 38, top: 210, grip: 1.0 };
const F = FACTS;
export const LIST: Fact[] = [
  { name: 'Power', value: `${F.hp} hp`, share: F.hp / 400 }, { name: 'Torque', value: `${F.nm} Nm`, share: F.nm / 650 }, { name: '0 to 100 km/h', value: `${F.to100.toFixed(1)} s`, share: 3 / F.to100 }, { name: '100 to 0 km/h', value: `${F.stop} m`, share: 32 / F.stop },
  { name: 'Grip on gravel', value: `${F.grip.toFixed(1)} g`, share: F.grip / 1.15 }, { name: 'Top speed', value: `${F.top} km/h`, share: F.top / 260 }, { name: 'Weight with crew', value: `${F.kg} kg`, share: 1050 / F.kg },
];
