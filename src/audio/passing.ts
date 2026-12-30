import type { Vehicle } from '../physics/vehicle.ts';

/** `size`: 1 for a grown tree, less for posts and signs. */
export interface Roadside { x: number; z: number; size: number }
const CELL = 8, REACH = 7.5;
/** How closely trees, posts and signs go by on each side: the rush of air when something passes the open window. */
export class Passing {
  private grid = new Map<number, Roadside[]>(); left = 0; right = 0;
  constructor(items: Roadside[]) { for (const q of items) { const k = this.key(Math.floor(q.x / CELL), Math.floor(q.z / CELL)); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(q); } }
  private key(a: number, b: number): number { return (a + 4096) * 8192 + b + 4096; }
  update(car: Pick<Vehicle, 'px' | 'pz' | 'L'>): void {
    const cx = Math.floor(car.px / CELL), cz = Math.floor(car.pz / CELL); let l = 0, r = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const q of this.grid.get(this.key(cx + a, cz + b)) ?? []) { const dx = q.x - car.px, dz = q.z - car.pz, d = Math.hypot(dx, dz); if (d > REACH) continue; const s = Math.min(1, Math.max(0, 1 - (d - 1.5) / (REACH - 1.5))) ** 2 * q.size; if (dx * car.L[0] + dz * car.L[2] > 0) l += s; else r += s; }
    this.left = 1 - Math.exp(-1.6 * l); this.right = 1 - Math.exp(-1.6 * r);
  }
}
