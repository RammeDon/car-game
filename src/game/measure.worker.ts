import { type Measured, measure } from './measure.ts';
import { clean, tuned } from './tuning.ts';
import { CAR_PHYSICS } from '../physics/vehicle.ts';
/** The test bench beside the game, so that no picture waits for it. */
self.onmessage = (e: MessageEvent<{ id: number; car: string; ground: string; tune: unknown }>) => {
  const { id, car, ground, tune } = e.data; void measure(tuned(CAR_PHYSICS[car], clean(tune)), ground).then((result: Measured) => postMessage({ id, result }), (err: unknown) => postMessage({ id, error: String(err) }));
};
