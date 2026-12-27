import type { Points } from '../physics/vehicle.ts';
import { BASE } from './assets.ts';

type P3 = [number, number, number];
/** Where things are on a car's model, in metres: x to its left, y up from the road, z forward from midway between the axles. From public/assets/car/<id>.json. */
export interface CarShape {
  id: string; wheelbase: number; trackF: number; trackR: number; tyreRadius: number; tyreWidth: number; length: number; width: number; height: number;
  /** Grooved road tread is already present in the mesh. */ streetTread?: boolean;
  steering: { at: P3; tilt: number }; /** Half the distance between the driver's shoulders, their height and place. */ shoulder: P3; eye: P3; bonnetCam: P3;
  /** Shared X axis of the raised headlamps, and travel to the closed position in radians. */
  popups?: { at: P3; close: number };
  tailpipes: P3[]; headlamps: P3[]; pods: P3[]; arches: { front: number; rear: number }; /** The fans the wipers keep clean: x, y of the pivot and reach. */ wipers: P3[];
  materials: Record<string, { color: P3; roughness: number; metalness: number }>; touch?: Points; lower?: Points; cabin?: Points;
}
export const loadShape = async (id: string): Promise<CarShape> => { const r = await fetch(`${BASE}car/${id}.json`); if (!r.ok) throw new Error(`${id}.json: ${r.status}`); return await r.json() as CarShape; };
