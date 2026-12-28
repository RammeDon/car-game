import * as THREE from 'three/webgpu';

/**
 * Many copies of many shapes that share one material, as a single object: one set of buffers and a list of draw commands, each with its own
 * share of the copies. Every separate object costs the processor about as much as fifty such commands, and the processor is what sets the pace.
 *
 * Per copy the material reads `ia` = position + scale and `ib` = cos, sin, tint, kind (and `ic` = the lean of a fallen tree).
 */
interface Shape { start: number; count: number }
/** The merged points and triangles of several shapes. Herds for the picture and for the shadow share it. */
export class Flock {
  readonly attributes: Record<string, THREE.BufferAttribute> = {}; readonly index: THREE.BufferAttribute; readonly shapes: Shape[] = [];
  /** `less`: further shapes made of the points of one that is in the list, with fewer triangles. Their numbers follow those of the list. */
  constructor(list: THREE.BufferGeometry[], less: { of: number; index: Uint32Array }[] = []) {
    const names = Object.keys(list[0].attributes), points = list.reduce((a, g) => a + g.attributes.position.count, 0); let at = 0, from = 0;
    for (const n of names) { const a = list[0].attributes[n] as THREE.BufferAttribute, C = a.array.constructor as new (n: number) => Float32Array, out = new C(points * a.itemSize); let o = 0; for (const g of list) { const b = g.attributes[n] as THREE.BufferAttribute | undefined, m = g.attributes.position.count * a.itemSize; if (b) { if (b.itemSize !== a.itemSize || b.array.constructor !== C) throw new Error(`Shapes of one herd differ in ${n}`); out.set(b.array as Float32Array, o); } o += m; } this.attributes[n] = new THREE.BufferAttribute(out, a.itemSize, a.normalized); }
    // 0xffff is reserved for primitive restart on WebGL2.
    const Index = points <= 65535 ? Uint16Array : Uint32Array;
    const idx = new Index(list.reduce((a, g) => a + g.index!.count, 0) + less.reduce((a, l) => a + l.index.length, 0)), first: number[] = []; for (const g of list) { first.push(at); const s = g.index!.array; for (let i = 0; i < s.length; i++) idx[from + i] = s[i] + at; this.shapes.push({ start: from, count: s.length }); from += s.length; at += g.attributes.position.count; } for (const { of, index: s } of less) { for (let i = 0; i < s.length; i++) idx[from + i] = s[i] + first[of]; this.shapes.push({ start: from, count: s.length }); from += s.length; } this.index = new THREE.BufferAttribute(idx, 1);
  }
}

type Commands = { isBatchedMesh: boolean; _mergedDrawStarts: Int32Array; _mergedDrawCounts: Int32Array; _mergedDrawInstanceCounts: Int32Array; _mergedDrawCount: number; _multiDrawBytesPerElement: number; _matricesTexture: object; _indirectTexture: object; _colorsTexture: null };
/** three.js draws lists of commands only for its own BatchedMesh, whose shader reads every position from a texture. Herds bring their own positions, so that part is skipped for them. */
function useCommands(): void {
  const P = THREE.NodeMaterial.prototype as unknown as { setupPosition(b: { object: Partial<Commands> & { isHerd?: boolean } }): unknown; herds?: boolean }, own = P.setupPosition; if (P.herds) return; P.herds = true;
  P.setupPosition = function (b) { const o = b.object; if (!o.isHerd) return own.call(this, b); o.isBatchedMesh = false; try { return own.call(this, b); } finally { o.isBatchedMesh = true; } };
}
/** Set once the graphics card is known: WebGL2 cannot start a draw in the middle of the copies, there every shape stays an object of its own. */
let commands = false;
export function allowCommands(on: boolean): void { commands = on; useCommands(); if (on) skipping(); }
/** three.js counts copies on from one command to the next. A command without triangles therefore jumps over copies, see cells.ts; it need not reach the browser. */
function skipping(): void {
  const P = (globalThis as unknown as { GPURenderPassEncoder?: { prototype: { drawIndexed(...a: number[]): void; skips?: boolean } } }).GPURenderPassEncoder?.prototype; if (!P || P.skips) return; P.skips = true; const own = P.drawIndexed; P.drawIndexed = function (n, copies, first, base, from) { if (n > 0) own.call(this, n, copies, first, base, from); };
}
export const commandsAllowed = (): boolean => commands;
/** Turns a mesh into one that is drawn by a list of up to `room` commands. */
export function commandList(m: THREE.Mesh, room: number): Commands {
  const o = m as unknown as Commands & { isHerd: boolean }; o.isHerd = true; o.isBatchedMesh = true; o._mergedDrawStarts = new Int32Array(room); o._mergedDrawCounts = new Int32Array(room); o._mergedDrawInstanceCounts = new Int32Array(room); o._mergedDrawCount = 0; o._multiDrawBytesPerElement = 1; o._matricesTexture = { id: 0, version: 0 }; o._indirectTexture = { version: 0 }; o._colorsTexture = null; return o;
}

/**
 * Things of the stage before. three.js remembers everything it has ever drawn, with all lists of points, until the thing itself says that it is gone; letting go of the lists alone is not enough.
 * It must not say so before the next stage has been drawn once: shaders that nobody uses at that moment would be thrown away, and made again.
 */
const gone: THREE.Object3D[] = [];
export function drop(o: THREE.Object3D): void { o.removeFromParent(); o.traverse(q => { (q as THREE.Mesh).geometry?.dispose(); }); gone.push(o); }
export function forget(): void { for (const o of gone) o.traverse(q => { q.dispatchEvent({ type: 'dispose' } as never); }); gone.length = 0; }

const ROW = 8;
class Lot { // the copies of one drawable
  readonly mesh: THREE.Mesh; readonly data: Float32Array; private buffer: THREE.InstancedInterleavedBuffer; private lean: THREE.InstancedBufferAttribute | null; private geo = new THREE.InstancedBufferGeometry();
  constructor(f: Flock, material: THREE.Material, readonly cap: number, leaning: boolean, shape?: Shape) {
    const g = this.geo; for (const [n, a] of Object.entries(f.attributes)) g.setAttribute(n, a); g.setIndex(f.index); this.data = new Float32Array(cap * ROW); this.buffer = new THREE.InstancedInterleavedBuffer(this.data, ROW, 1); this.buffer; g.setAttribute('ia', new THREE.InterleavedBufferAttribute(this.buffer, 4, 0)); g.setAttribute('ib', new THREE.InterleavedBufferAttribute(this.buffer, 4, 4)); this.lean = leaning ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4) : null; if (this.lean) g.setAttribute('ic', this.lean);
    g.instanceCount = 0; if (shape) g.setDrawRange(shape.start, shape.count); this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
  }
  get leans(): Float32Array | null { return this.lean ? this.lean.array as Float32Array : null; }
  show(n: number): void { this.geo.instanceCount = n; this.mesh.visible = n > 0; if (!n) return; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * ROW); this.buffer.needsUpdate = true; if (this.lean) { this.lean.clearUpdateRanges(); this.lean.addUpdateRange(0, n * 4); this.lean.needsUpdate = true; } }
}

export class Herd {
  readonly meshes: THREE.Mesh[] = []; /** Copies per shape, now. */ readonly counts: Int32Array; /** Triangles of all copies. */ triangles = 0; private lots: Lot[] = []; private lists: Int32Array[]; private src: Float32Array = new Float32Array(0); private leanOf: Float32Array[] | null; private one: Commands | null = null; private room: number;
  /** While set, every shape is drawn at least once so that all shaders are ready before the drive. */ static warm = false;
  /** Added to the kind of every copy of a shape, for a material that has to tell the shapes of one thing apart. */ marks: Float32Array | null = null; /** The order in which shapes are drawn: what is near first, so that it hides the rest before the rest is shaded. */ private order: number[];
  /** `caps`: at most so many copies of each shape. `order`: shapes from near to far, as they come if not given. */
  constructor(private flock: Flock, material: THREE.Material, caps: number[], leaning = false, order?: number[]) {
    const S = flock.shapes; this.order = order ?? S.map((_, i) => i); this.counts = new Int32Array(S.length); this.lists = caps.map(c => new Int32Array(c)); this.leanOf = leaning ? caps.map(c => new Float32Array(c * 4)) : null; this.room = caps.reduce((a, b) => a + b, 0);
    if (commands) { const l = new Lot(flock, material, this.room, leaning); this.one = commandList(l.mesh, S.length); this.lots.push(l); }
    else S.forEach((s, i) => this.lots.push(new Lot(flock, material, caps[i], leaning, s))); for (const l of this.lots) this.meshes.push(l.mesh);
  }
  each(f: (m: THREE.Mesh) => void): this { this.meshes.forEach(f); return this; }
  addTo(g: THREE.Object3D): this { for (const m of this.meshes) g.add(m); return this; }
  /** Start a new selection. `rows`: eight numbers per copy, as described above; push() takes the number of a row. */
  begin(rows: Float32Array): void { this.src = rows; this.counts.fill(0); }
  push(shape: number, row: number): void { const n = this.counts[shape], l = this.lists[shape]; if (n >= l.length) return; l[n] = row; this.counts[shape] = n + 1; }
  /** The same with a lean: direction (x, z) and angle. */
  tip(shape: number, row: number, dx: number, dz: number, angle: number): void { const n = this.counts[shape]; this.push(shape, row); if (this.counts[shape] === n) return; const a = this.leanOf![shape]; a[n * 4] = dx; a[n * 4 + 1] = dz; a[n * 4 + 2] = angle; }
  end(): void {
    const S = this.flock.shapes, src = this.src, copy = (d: Float32Array, at: number, list: Int32Array, n: number, mark: number): void => { for (let i = 0, o = at * ROW; i < n; i++) { const r = list[i] * ROW; for (let k = 0; k < ROW; k++) d[o++] = src[r + k]; d[o - 1] += mark; } }; let total = 0, k = 0, tri = 0; const o = this.one, floor = Herd.warm ? 1 : 0;
    for (const i of this.order) { let n = this.counts[i]; if (!n && floor && src.length >= ROW) { this.lists[i][0] = 0; n = 1; if (this.leanOf) this.leanOf[i].fill(0, 0, 4); } if (o) { if (n) { copy(this.lots[0].data, total, this.lists[i], n, this.marks?.[i] ?? 0); if (this.leanOf) this.lots[0].leans!.set(this.leanOf[i].subarray(0, n * 4), total * 4); o._mergedDrawStarts[k] = S[i].start; o._mergedDrawCounts[k] = S[i].count; o._mergedDrawInstanceCounts[k++] = n; total += n; } } else { const l = this.lots[i]; if (n) { copy(l.data, 0, this.lists[i], n, this.marks?.[i] ?? 0); if (this.leanOf) l.leans!.set(this.leanOf[i].subarray(0, n * 4)); } l.show(n); } tri += n * S[i].count / 3; }
    if (o) { o._mergedDrawCount = k; this.lots[0].show(total); } this.triangles = tri;
  }
}

/**
 * Pieces that never move, cut from one long list of triangles: the road, walls, fences. What is in view is a list of commands again, and nothing is
 * sent to the graphics card while driving.
 */
interface DrawRange { start: number; count: number }
export interface Piece extends DrawRange { ball: THREE.Sphere; distant?: DrawRange }

export class Pieces {
  readonly mesh: THREE.Mesh;
  private list: Commands & { _multiDrawStarts?: Int32Array; _multiDrawCounts?: Int32Array; _multiDrawCount?: number };
  private stride: number;
  private readonly continuous: boolean;
  triangles = 0;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private parts: Piece[], readonly far = 1e9, loop = false) {
    // On a circuit the first and last sections can both be next to the camera.
    this.continuous = !commands && !loop;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    const list = this.list = commandList(this.mesh, parts.length);
    list._mergedDrawInstanceCounts.fill(1);
    // Unlike instanced herds these ranges all start at instance zero. Three can
    // use WEBGL_multi_draw (or its drawElements fallback), which takes byte offsets.
    this.stride = commands ? 1 : geometry.index?.array.BYTES_PER_ELEMENT ?? 1;
    if (!commands) {
      this.list._multiDrawStarts = list._mergedDrawStarts;
      this.list._multiDrawCounts = list._mergedDrawCounts;
    }
  }
  /** Which pieces are in view and near enough. Neighbours in the list become one command. */
  update(eye: THREE.Vector3, view: THREE.Frustum | null): void {
    const { _mergedDrawStarts: starts, _mergedDrawCounts: counts } = this.list;
    let k = 0, total = 0, end = -1;
    // WebGL used one continuous range. Keep its exact endpoints, including
    // distant switchbacks between them that are still inside the frustum.
    let first = 0, last = this.parts.length - 1;
    if (this.continuous) {
      while (first <= last && !this.selected(first, eye, view)) first++;
      while (last > first && !this.selected(last, eye, view)) last--;
    }
    for (let i = first; i <= last; i++) {
      const part = this.parts[i];
      if (this.continuous ? view && !view.intersectsSphere(part.ball) : !this.selected(i, eye, view)) continue;
      const p = part.distant && part.ball.distanceToPoint(eye) > 160 ? part.distant : part;
      if (p.start === end) counts[k - 1] += p.count;
      else {
        starts[k] = p.start * this.stride;
        counts[k++] = p.count;
      }
      end = p.start + p.count;
      total += p.count;
    }
    this.list._mergedDrawCount = this.list._multiDrawCount = k;
    this.mesh.visible = k > 0;
    this.triangles = total / 3;
  }
  private selected(i: number, eye: THREE.Vector3, view: THREE.Frustum | null): boolean {
    const { ball } = this.parts[i];
    return ball.center.distanceTo(eye) - ball.radius <= this.far && (!view || view.intersectsSphere(ball));
  }
  dispose(): void { drop(this.mesh); }
}
/** Something that stands still and throws a shadow. The shadow map is only drawn now and then, for all sides of the car, so it has a list of its own. */
export class Still {
  readonly group = new THREE.Group(); private seen: Pieces; private cast: Pieces;
  constructor(list: { geometry: THREE.BufferGeometry; group: string }[], material: THREE.Material, layer: number, far = 900, loop = false) { const p = pieces(list); this.seen = new Pieces(p.geometry, material, p.parts, far, loop); this.seen.mesh.receiveShadow = true; const twin = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(p.geometry.attributes)) twin.setAttribute(n, a); twin.setIndex(p.geometry.index); this.cast = new Pieces(twin, material, p.parts, 85, loop); this.cast.mesh.layers.set(layer); this.cast.mesh.castShadow = true; this.group.add(this.seen.mesh, this.cast.mesh); }
  update(eye: THREE.Vector3, view: THREE.Frustum, shadowAt: THREE.Vector3 | null): void { this.seen.update(eye, view); if (shadowAt) this.cast.update(shadowAt, null); }
  dispose(): void { this.seen.dispose(); this.cast.dispose(); this.group.removeFromParent(); }
}
/** Joins geometries and remembers where each one lies. `groups`: which of them belong to one piece. */
export function pieces(list: { geometry: THREE.BufferGeometry; group: string }[]): { geometry: THREE.BufferGeometry; parts: { start: number; count: number; ball: THREE.Sphere }[] } {
  const by = new Map<string, THREE.BufferGeometry[]>(); for (const { geometry: g, group } of list) { let l = by.get(group); if (!l) by.set(group, l = []); if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); l.push(g); } const all = [...by.values()].flat(), f = new Flock(all), geometry = new THREE.BufferGeometry(), parts: { start: number; count: number; ball: THREE.Sphere }[] = []; for (const [n, a] of Object.entries(f.attributes)) geometry.setAttribute(n, a); geometry.setIndex(f.index); let i = 0;
  for (const l of by.values()) { const box = new THREE.Box3(), start = f.shapes[i].start; let count = 0; for (const g of l) { g.computeBoundingBox(); box.union(g.boundingBox!); count += f.shapes[i++].count; } parts.push({ start, count, ball: box.getBoundingSphere(new THREE.Sphere()) }); } return { geometry, parts };
}
