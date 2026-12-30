import * as THREE from 'three/webgpu';
import { commandList, commandsAllowed, drop } from './herd.ts';

/** How many hidden copies are rather drawn along than skipped with a command of their own. */
const BRIDGE = 40;
/** Numbers per copy: position + scale, then what the material needs. */
const ROW = 8;

function visible(B: Float32Array, b: number, planes: THREE.Plane[], eye: THREE.Vector3 | undefined, r2: number, margin = 0): boolean {
  if (eye && r2 < Infinity) {
    const x = Math.max(B[b] - eye.x, 0, eye.x - B[b + 3]), z = Math.max(B[b + 2] - eye.z, 0, eye.z - B[b + 5]);
    if (x * x + z * z > r2) return false;
  }
  for (let p = 0; p < 6; p++) {
    const q = planes[p], N = q.normal;
    if (N.x * (N.x > 0 ? B[b + 3] : B[b]) + N.y * (N.y > 0 ? B[b + 4] : B[b + 1]) + N.z * (N.z > 0 ? B[b + 5] : B[b + 2]) + q.constant < -margin) return false;
  }
  return true;
}

/**
 * A long list of copies that never move, all of one small shape, cut into square cells and sorted front to back for one compass direction. What is in
 * view on WebGPU is a handful of commands into the same list, so nothing is sent to the graphics card and nothing behind the camera is worked on.
 *
 * Cells are laid out in bands across the direction: from nearly every angle the visible part of a band is one unbroken run.
 */
export class Cells {
  readonly mesh: THREE.Mesh; private a: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); private first: number[] = []; private box: Float32Array; private list: ReturnType<typeof commandList> | null = null; private corners: number; /** Copies drawn right now, and commands that only skip. */ shown = 0; gaps = 0;
  private packed?: { rows: Float32Array; order: Uint32Array; offsets: Int32Array; scales: Map<number, number> };
  /** `rows`: eight numbers per copy. `dx`, `dz`: the direction. `tall`: height of the shape at scale 1. `cell`: side of a cell in metres. `reach`: how far away a copy can be seen. */
  constructor(base: THREE.BufferGeometry, material: THREE.Material, rows: Float32Array, dx: number, dz: number, tall: (row: number) => number, cell = 64, public reach = Infinity, /** Two shapes in one list of corners: how many the first and the second have, and from which distance the second does. */ private two: { near: number; far: number; from: number } | null = null, register?: (cells: Cells, slot: number, row: number) => void) {
    const n = rows.length / ROW, key = new Float64Array(n), order = new Uint32Array(n), data = new Float32Array(rows.length), H = 4096; this.corners = two ? two.near : base.index!.count;
    for (let i = 0; i < n; i++) { const x = rows[i * ROW], z = rows[i * ROW + 2], u = x * dx + z * dz + H, v = x * dz - z * dx + H; order[i] = i; key[i] = (Math.floor(u / cell) * 512 + Math.floor(v / cell)) * cell + u % cell; } order.sort((a, b) => key[a] - key[b]);
    const box: number[] = []; let last = -1; for (let s = 0; s < n; s++) {
      const i = order[s], r = i * ROW, c = Math.floor(key[i] / cell); for (let q = 0; q < ROW; q++) data[s * ROW + q] = rows[r + q]; const x = rows[r], y = rows[r + 1], z = rows[r + 2], h = tall(r) * rows[r + 3], w = h * 0.45;
      if (c !== last) { last = c; this.first.push(s); box.push(x - w, y - 1, z - w, x + w, y + h, z + w); } else { const b = box.length - 6; box[b] = Math.min(box[b], x - w); box[b + 1] = Math.min(box[b + 1], y - 1); box[b + 2] = Math.min(box[b + 2], z - w); box[b + 3] = Math.max(box[b + 3], x + w); box[b + 4] = Math.max(box[b + 4], y + h); box[b + 5] = Math.max(box[b + 5], z + w); } }
    this.first.push(n); this.box = Float32Array.from(box);
    const g = this.geo; g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]); this.a = new THREE.InstancedInterleavedBuffer(data, ROW, 1); g.setAttribute('ia', new THREE.InterleavedBufferAttribute(this.a, 4, 0)); g.setAttribute('ib', new THREE.InterleavedBufferAttribute(this.a, 4, 4)); g.instanceCount = n; if (two) g.setDrawRange(0, two.near);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; if (commandsAllowed()) { this.list = commandList(this.mesh, this.first.length * 2 + 4); this.list._mergedDrawCount = 1; this.list._mergedDrawCounts[0] = this.corners; this.list._mergedDrawInstanceCounts[0] = n; }
    else this.packed = { rows, order, offsets: Int32Array.from(this.first.slice(0, -1)), scales: new Map() };
    // Only the breakable trees need their slots remembered after sorting on WebGPU.
    if (register) for (let slot = 0; slot < n; slot++) register(this, slot, order[slot]);
  }
  /** Take a copy out of the picture, or put it back. */
  hide(i: number, scale: number): void {
    if (this.packed) {
      // The sorted slot never changes, but the corresponding slot in this frame can move.
      // Keep any override local. The fallen tree still reads the original scale from rows.
      const { scales, rows, offsets, order } = this.packed;
      if (scale === rows[order[i] * ROW + 3]) scales.delete(i);
      else scales.set(i, scale);
      let lo = 0, hi = offsets.length;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >>> 1;
        if (this.first[mid] > i) hi = mid;
        else lo = mid;
      }
      if (offsets[lo] >= 0) {
        const at = (offsets[lo] + i - this.first[lo]) * ROW + 3;
        (this.a.array as Float32Array)[at] = scale;
        this.upload(at, at + 1);
      }
      return;
    }
    (this.a.array as Float32Array)[i * ROW + 3] = scale;
    this.a.addUpdateRange(i * ROW + 3, 1);
    this.a.needsUpdate = true;
  }
  /** WebGL2 can't start a draw in the middle of an instance buffer. Compact visible cells
   * into the front in their original order, updating only where the packing changed.
   * Keep the full outline even at a distance, as before. */
  private pack(view: THREE.Frustum, eye?: THREE.Vector3): void {
    const { rows, offsets, scales, order } = this.packed!, F = this.first;
    const dest = this.a.array as Float32Array, r2 = this.reach ** 2;
    // A small guard band saves repacking tens of thousands of rows on every turn or
    // jitter. Reuse requires every cell intersecting the actual frustum to be present.
    // Repack on a large reduction too, e.g. switching to a long lens while stationary.
    if (eye && this.shown > 0) {
      let needed = 0;
      for (let c = 0; c < offsets.length; c++) {
        if (!visible(this.box, c * 6, view.planes, eye, r2)) continue;
        if (offsets[c] < 0) { needed = -1; break; }
        needed += F[c + 1] - F[c];
      }
      if (needed >= this.shown * 0.7) return;
    }
    let count = 0, start = Infinity, end = 0;
    for (let c = 0; c < offsets.length; c++) {
      const b = c * 6, pad = eye ? 3 + 0.06 * Math.max(Math.abs(this.box[b] - eye.x), Math.abs(this.box[b + 2] - eye.z)) : 0;
      if (!visible(this.box, b, view.planes, eye, r2, pad)) { offsets[c] = -1; continue; }
      const from = F[c], to = F[c + 1];
      if (offsets[c] !== count) {
        offsets[c] = count;
        let out = count * ROW;
        start = Math.min(start, out);
        for (let i = from; i < to; i++) {
          const src = order[i] * ROW;
          dest[out] = rows[src]; dest[out + 1] = rows[src + 1]; dest[out + 2] = rows[src + 2];
          dest[out + 3] = scales.size ? scales.get(i) ?? rows[src + 3] : rows[src + 3];
          dest[out + 4] = rows[src + 4]; dest[out + 5] = rows[src + 5]; dest[out + 6] = rows[src + 6]; dest[out + 7] = rows[src + 7];
          out += ROW;
        }
        end = out;
      }
      count += to - from;
    }
    this.geo.instanceCount = this.shown = count;
    if (end > start) this.upload(start, end);
  }
  /** A prepared view can be skipped. Merge with its still-pending upload. */
  private upload(start: number, end: number): void {
    const pending = this.a.updateRanges[0];
    if (pending) {
      start = Math.min(start, pending.start);
      end = Math.max(end, pending.start + pending.count);
      this.a.clearUpdateRanges();
    }
    this.a.addUpdateRange(start, end - start);
    this.a.needsUpdate = true;
  }
  look(view: THREE.Frustum, eye?: THREE.Vector3): void {
    const L = this.list; if (!L) return this.pack(view, eye); const P = view.planes, B = this.box, F = this.first, starts = L._mergedDrawStarts, counts = L._mergedDrawCounts, copies = L._mergedDrawInstanceCounts, r2 = this.reach ** 2; let k = 0, gaps = 0, at = 0, from = -1, to = 0, shown = 0, plain = false; const two = this.two, q2 = two && eye ? two.from ** 2 : Infinity;
    // A command counts on from where the one before ended, so a gap is a command that draws nothing
    const run = (): void => { if (from < 0) return; if (from > at) { starts[k] = 0; counts[k] = 0; copies[k++] = from - at; gaps++; } starts[k] = plain ? two!.near : 0; counts[k] = plain ? two!.far : this.corners; copies[k++] = to - from; shown += to - from; at = to; from = -1; };
    for (let c = 0, b = 0; c < F.length - 1; c++, b += 6) {
      if (!visible(B, b, P, eye, r2)) continue;
      let simple = false; if (q2 < Infinity) { const x = Math.max(B[b] - eye!.x, 0, eye!.x - B[b + 3]), z = Math.max(B[b + 2] - eye!.z, 0, eye!.z - B[b + 5]); simple = x * x + z * z > q2; }
      if (from >= 0 && (F[c] - to > BRIDGE || simple !== plain)) run(); plain = simple; if (from < 0) from = F[c]; to = F[c + 1];
    }
    run(); L._mergedDrawCount = k; this.shown = shown; this.gaps = gaps;
  }
  dispose(): void { drop(this.mesh); }
}
