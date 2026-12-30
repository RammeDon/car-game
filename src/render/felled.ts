import type * as THREE from 'three/webgpu';
import { STRIDE } from '../game/scatter.ts';
import type { Snap } from '../physics/sim.ts';
import { W } from './shared.ts';
import type { Vegetation } from './vegetation.ts';

interface Falling { o: number; dx: number; dz: number; angle: number; turn: number; end: number; tall: number }
/** Small trees that have been run over: snap, tip over the way the car went, bounce once and stay down. */
export class Felled {
  private list: Falling[] = []; private shown = true;
  constructor(private forest: Vegetation, private ground: (x: number, z: number) => number) {}
  add(s: Snap): void {
    const o = this.forest.fell(s.id); if (o < 0) return; const v = Math.hypot(s.vx, s.vz), dx = v > 0.1 ? s.vx / v : 1, dz = v > 0.1 ? s.vz / v : 0;
    // It comes to rest on the ground in front of it, uphill earlier, downhill later. Branches keep the trunk a little off the ground
    const drop = this.ground(s.x, s.z) - this.ground(s.x + dx * s.h, s.z + dz * s.h), end = Math.PI / 2 - 0.09 + Math.atan(drop / s.h); this.list.push({ o, dx, dz, angle: 0.12, turn: Math.max(1.6, Math.min(8.5, v * 0.30 / Math.sqrt(s.h / 3))), end: Math.max(0.6, Math.min(2.2, end)), tall: s.h }); if (this.list.length > 260) this.list.shift();
  }
  clear(): void { this.list.length = 0; this.forest.regrow(); }
  get count(): number { return this.list.length; }
  update(dt: number, eye: THREE.Vector3): void {
    const [wood, leaf] = this.forest.fallen, T = W.scatter.trees; if (!this.list.length && !this.shown) return; this.shown = this.list.length > 0; wood.begin(this.forest.rowsOfTrees); leaf.begin(this.forest.rowsOfTrees);
    for (const f of this.list) {
      if (f.angle < f.end || f.turn !== 0) { f.turn += 14.7 / f.tall * Math.sin(f.angle) * dt; f.angle += f.turn * dt; if (f.angle >= f.end) { f.angle = f.end; f.turn = f.turn > 1.2 ? -f.turn * 0.20 : 0; } }
      const o = f.o * STRIDE, k = T[o + 5] - 3; if (k < 0 || k > 2 || Math.hypot(T[o] - eye.x, T[o + 2] - eye.z) > 95) continue; wood.tip(k, f.o, f.dx, f.dz, f.angle); leaf.tip(k, f.o, f.dx, f.dz, f.angle);
    }
    wood.end(); leaf.end();
  }
}
