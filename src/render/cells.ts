import * as THREE from 'three/webgpu';
import { commandList, commandsAllowed } from './herd.ts';

/** How many hidden copies are rather drawn along than skipped with a command of their own. */
const BRIDGE = 40;
/** Numbers per copy: position + scale, then what the material needs. */
const ROW = 8;

/**
 * A long list of copies that never move, all of one small shape, cut into square cells and sorted front to back for one compass direction. What is in
 * view is a handful of commands into the same list, so nothing is sent to the graphics card and nothing behind the camera is worked on.
 *
 * Cells are laid out in bands across the direction: from nearly every angle the visible part of a band is one unbroken run.
 */
export class Cells {
  readonly mesh: THREE.Mesh; /** Which row of the list each copy came from. */ readonly order: Uint32Array; private a: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); private first: number[] = []; private box: Float32Array; private list: ReturnType<typeof commandList> | null = null; private corners: number; private n: number; /** Copies drawn right now, and commands that only skip. */ shown = 0; gaps = 0;
  /** `rows`: eight numbers per copy. `dx`, `dz`: the direction. `tall`: height of the shape at scale 1. `cell`: side of a cell in metres. `reach`: how far away a copy can be seen. */
  constructor(base: THREE.BufferGeometry, material: THREE.Material, rows: Float32Array, dx: number, dz: number, tall: (row: number) => number, cell = 64, private reach = Infinity, /** Two shapes in one list of corners: how many the first and the second have, and from which distance the second does. */ private two: { near: number; far: number; from: number } | null = null) {
    const n = this.n = rows.length / ROW, key = new Float64Array(n), order = this.order = new Uint32Array(n), data = new Float32Array(rows.length), H = 4096; this.corners = two ? two.near : base.index!.count;
    for (let i = 0; i < n; i++) { const x = rows[i * ROW], z = rows[i * ROW + 2], u = x * dx + z * dz + H, v = x * dz - z * dx + H; order[i] = i; key[i] = (Math.floor(u / cell) * 512 + Math.floor(v / cell)) * cell + u % cell; } order.sort((a, b) => key[a] - key[b]);
    const box: number[] = []; let last = -1; for (let s = 0; s < n; s++) {
      const i = order[s], r = i * ROW, c = Math.floor(key[i] / cell); for (let q = 0; q < ROW; q++) data[s * ROW + q] = rows[r + q]; const x = rows[r], y = rows[r + 1], z = rows[r + 2], h = tall(r) * rows[r + 3], w = h * 0.45;
      if (c !== last) { last = c; this.first.push(s); box.push(x - w, y - 1, z - w, x + w, y + h, z + w); } else { const b = box.length - 6; box[b] = Math.min(box[b], x - w); box[b + 1] = Math.min(box[b + 1], y - 1); box[b + 2] = Math.min(box[b + 2], z - w); box[b + 3] = Math.max(box[b + 3], x + w); box[b + 4] = Math.max(box[b + 4], y + h); box[b + 5] = Math.max(box[b + 5], z + w); } }
    this.first.push(n); this.box = Float32Array.from(box);
    const g = this.geo; g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]); this.a = new THREE.InstancedInterleavedBuffer(data, ROW, 1); g.setAttribute('ia', new THREE.InterleavedBufferAttribute(this.a, 4, 0)); g.setAttribute('ib', new THREE.InterleavedBufferAttribute(this.a, 4, 4)); g.instanceCount = n; if (two) g.setDrawRange(0, two.near);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; if (commandsAllowed()) { this.list = commandList(this.mesh, this.first.length * 2 + 4); this.list._mergedDrawCount = 1; this.list._mergedDrawCounts[0] = this.corners; this.list._mergedDrawInstanceCounts[0] = n; }
  }
  /** Take a copy out of the picture, or put it back. */
  hide(i: number, scale: number): void { (this.a.array as Float32Array)[i * ROW + 3] = scale; this.a.addUpdateRange(i * ROW + 3, 1); this.a.needsUpdate = true; }
  /** Which cells are in view. Without lists of commands (WebGL2) all of them are drawn. */
  look(view: THREE.Frustum, eye?: THREE.Vector3): void {
    const L = this.list; if (!L) { this.shown = this.n; return; } const P = view.planes, B = this.box, F = this.first, starts = L._mergedDrawStarts, counts = L._mergedDrawCounts, copies = L._mergedDrawInstanceCounts, r2 = this.reach ** 2, near = eye && r2 < Infinity ? eye : null; let k = 0, gaps = 0, at = 0, from = -1, to = 0, shown = 0, plain = false; const two = this.two, q2 = two && eye ? two.from ** 2 : Infinity;
    // A command counts on from where the one before ended, so a gap is a command that draws nothing
    const run = (): void => { if (from < 0) return; if (from > at) { starts[k] = 0; counts[k] = 0; copies[k++] = from - at; gaps++; } starts[k] = plain ? two!.near : 0; counts[k] = plain ? two!.far : this.corners; copies[k++] = to - from; shown += to - from; at = to; from = -1; };
    for (let c = 0, b = 0; c < F.length - 1; c++, b += 6) {
      if (near) { const x = Math.max(B[b] - near.x, 0, near.x - B[b + 3]), z = Math.max(B[b + 2] - near.z, 0, near.z - B[b + 5]); if (x * x + z * z > r2) continue; }
      let out = false; for (let p = 0; p < 6 && !out; p++) { const q = P[p], N = q.normal; out = N.x * (N.x > 0 ? B[b + 3] : B[b]) + N.y * (N.y > 0 ? B[b + 4] : B[b + 1]) + N.z * (N.z > 0 ? B[b + 5] : B[b + 2]) + q.constant < 0; } if (out) continue;
      let simple = false; if (q2 < Infinity) { const x = Math.max(B[b] - eye!.x, 0, eye!.x - B[b + 3]), z = Math.max(B[b + 2] - eye!.z, 0, eye!.z - B[b + 5]); simple = x * x + z * z > q2; }
      if (from >= 0 && (F[c] - to > BRIDGE || simple !== plain)) run(); plain = simple; if (from < 0) from = F[c]; to = F[c + 1];
    }
    run(); L._mergedDrawCount = k; this.shown = shown; this.gaps = gaps;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
