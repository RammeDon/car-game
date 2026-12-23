import type * as THREE from 'three/webgpu';
import type { Snap } from '../physics/sim.ts';
import { W } from './shared.ts';
import type { Vegetation } from './vegetation.ts';

interface Falling { o: number; dx: number; dz: number; angle: number; turn: number; end: number; tall: number }
/** Small trees that have been run over: snap, tip over the way the car went, bounce once and stay down. */
export class Felled {
  private list: Falling[] = [];
  constructor(private forest: Vegetation, private ground: (x: number, z: number) => number) {}
  add(s: Snap): void {
    const o = this.forest.fell(s.id); if (o < 0) return; const v = Math.hypot(s.vx, s.vz), dx = v > 0.1 ? s.vx / v : 1, dz = v > 0.1 ? s.vz / v : 0;
    // It comes to rest on the ground in front of it, uphill earlier, downhill later. Branches keep the trunk a little off the ground
    const drop = this.ground(s.x, s.z) - this.ground(s.x + dx * s.h, s.z + dz * s.h), end = Math.PI / 2 - 0.09 + Math.atan(drop / s.h); this.list.push({ o, dx, dz, angle: 0.12, turn: Math.max(1.6, Math.min(8.5, v * 0.30 / Math.sqrt(s.h / 3))), end: Math.max(0.6, Math.min(2.2, end)), tall: s.h }); if (this.list.length > 260) this.list.shift();
  }
  clear(): void { this.list.length = 0; this.forest.regrow(); }
  get count(): number { return this.list.length; }
  update(dt: number, eye: THREE.Vector3): void {
    for (const p of this.forest.fallen) for (const c of p) c.begin(); const T = W.scatter.trees;
    for (const f of this.list) {
      if (f.angle < f.end || f.turn !== 0) { f.turn += 14.7 / f.tall * Math.sin(f.angle) * dt; f.angle += f.turn * dt; if (f.angle >= f.end) { f.angle = f.end; f.turn = f.turn > 1.2 ? -f.turn * 0.20 : 0; } }
      if (Math.hypot(T[f.o] - eye.x, T[f.o + 2] - eye.z) > 95) continue; const pair = this.forest.fallen[T[f.o + 5] - 3]; if (!pair) continue;
      for (const c of pair) { const k = c.count; if (k >= c.cap) continue; c.push(T, f.o); const t = c.tip!.array as Float32Array; t[k * 4] = f.dx; t[k * 4 + 1] = f.dz; t[k * 4 + 2] = f.angle; }
    }
    for (const p of this.forest.fallen) for (const c of p) c.end();
  }
}
