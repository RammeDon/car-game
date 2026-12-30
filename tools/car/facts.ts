/** Measures the figures on the car screen in the simulation and writes src/game/carfacts.json. npx tsx tools/car/facts.ts [car17 ...] */
import { readFileSync, writeFileSync } from 'node:fs';
import { usualCar } from '../../src/game/setups.ts';
import { isStreet } from '../../src/game/tuning.ts';
import { KIND } from '../../src/physics/surface.ts';
import { fullTorque } from '../../src/physics/engine.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
import { accel, brake, flat } from '../../tests/physics/drives.ts';

const f = new URL('../../src/game/carfacts.json', import.meta.url), F = JSON.parse(readFileSync(f, 'utf8'));
for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(CAR_PHYSICS)) {
  const stock = CAR_PHYSICS[id], street = isStreet(stock.id);
  const ground = street ? KIND.asphalt : KIND.packed;
  const P = street ? usualCar(stock, 'tarmac') : stock, E = P.engine; let hp = 0, nm = 0, hpAt = 0, nmAt = 0; for (let r = 1000; r < E.limiter; r += 50) { const t = fullTorque(r, E), p = t * r * Math.PI / 30 / 735.5; if (t > nm) { nm = t; nmAt = r; } if (p > hp) { hp = p; hpAt = r; } }
  const to100 = (await accel(ground, P)).t100, stop = (await brake(ground, 1, P)).dist, s = await Sim.create(flat(ground, 0), { car: P }), v = s.car; v.reset(0, 0, 0, 45, Math.min(5, P.drive.gears.length)); v.input.throttle = 1; for (let i = 0; i < 35 / DT; i++) s.step();
  F[id] = { hp: Math.round(hp), hpAt: Math.round(hpAt / 100) * 100, nm: Math.round(nm), nmAt: Math.round(nmAt / 100) * 100, kg: P.vehicle.mass, to100: +to100.toFixed(1), stop: Math.round(stop), top: Math.round(v.speed * 3.6) }; console.log(id, JSON.stringify(F[id]));
}
writeFileSync(f, JSON.stringify(F, null, 1));
