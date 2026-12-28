import * as THREE from 'three/webgpu';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WORLD } from '../game/layout.ts';
import type { StageData } from '../game/layout.ts';
import type { RoadGrid } from '../game/stage.ts';
import { CHUNKS, STRIDE, type Scatter } from '../game/scatter.ts';
import type { Land } from './lands.ts';
import { Press } from './press.ts';
import type { SkyNumbers } from './skymath.ts';

export const BASE = `${import.meta.env.BASE_URL}assets/`;
export const MAP_N = 4096;

export interface StripData { pos: Float32Array; nor: Float32Array; road: Float32Array; nA: number; nS: number }
export interface World {
  stage: StageData; grid?: RoadGrid;
  heightTex: THREE.DataTexture; normalTex: THREE.DataTexture; surfTex: THREE.DataTexture; skyTex: THREE.DataTexture;
  scatter: Scatter; strip: StripData;
}
export type Progress = (part: string, done: number) => void;

/** Once a big picture is on the graphics card its copy in main memory goes. All of them together would be some 400 MB that nobody reads again. */
export function once<T extends THREE.Texture>(t: T): T { t.onUpdate = () => { (t.image as { data: unknown }).data = null; }; return t; }
/** The sky's numbers are needed until the cars' reflections are made from them. */
export function release(sky: SkyInfo): void { sky.light = null; }
/** The copy to write new contents into: the one that is still there, or a new one. */
const room = <A extends ArrayBufferView>(t: THREE.Texture, make: () => A): A => { const im = t.image as { data: A | null }; return im.data ??= make(); };

function dataTexture(data: ArrayBufferView, w: number, h: number, format: THREE.PixelFormat, type: THREE.TextureDataType, mips: boolean, name: string): THREE.DataTexture {
  const t = new THREE.DataTexture(data as never, w, h, format, type); t.name = name; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = mips ? THREE.LinearFilter : THREE.NearestFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter; t.generateMipmaps = mips; t.needsUpdate = true; return t;
}

/** Maps of the right size with nothing in them yet. Every stage is written into the same ones, so the materials that use them never change. */
export function blankWorld(): World {
  const N = MAP_N, half = WORLD / 2;
  return {
    stage: null as never, scatter: null as never, strip: null as never,
    heightTex: once(dataTexture(new Float32Array(N * N), N, N, THREE.RedFormat, THREE.FloatType, false, 'height')), normalTex: once(dataTexture(new Uint8Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.UnsignedByteType, true, 'normal')),
    surfTex: once(dataTexture(new Uint8Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.UnsignedByteType, true, 'surface')), skyTex: once(dataTexture(new Uint8Array(half * half), half, half, THREE.RedFormat, THREE.UnsignedByteType, true, 'sky')),
  };
}
/** Chunk boundaries must partition all rows, with a final one-past-the-end entry. */
function validChunks(rows: unknown, start: unknown): boolean {
  if (!(rows instanceof Float32Array) || !(start instanceof Uint32Array) ||
      start.length !== CHUNKS * CHUNKS + 1 || start[0] !== 0 || start[start.length - 1] * STRIDE !== rows.length) return false;
  for (let i = 1; i < start.length; i++) if (start[i] < start[i - 1]) return false;
  return true;
}
/** Builds a stage in parallel workers and writes it into `world`. Calling `stop` gives up half-way, for when the player picks another one. */
export async function loadWorld(world: World, progress: Progress, file = 'stage.json', stop?: AbortSignal): Promise<World> {
  const response = await fetch(BASE + 'stage/' + file, { signal: stop });
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  const stage = await response.json() as StageData;
  if (!stage || !Array.isArray(stage.y) || !stage.y.length) throw new Error('Missing stage data');
  stop?.throwIfAborted();
  const N = MAP_N, height = room(world.heightTex, () => new Float32Array(N * N)), surf = room(world.surfTex, () => new Uint8Array(N * N * 4)), nor = room(world.normalTex, () => new Uint8Array(N * N * 4));
  let scatter!: Scatter, strip!: StripData, grid: RoadGrid | undefined;
  type Job = { job: 'scatter' | 'strip' } | { job: 'raster'; r0: number; r1: number; last: boolean };
  const strips = 8, jobs: Job[] = [{ job: 'scatter' }, { job: 'strip' }];
  for (let i = 0; i < strips; i++) jobs.push({ job: 'raster', r0: i * N / strips, r1: (i + 1) * N / strips, last: i === strips - 1 });
  const total = jobs.length, workers = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
  let done = 0;
  await new Promise<void>((resolve, reject) => {
    // All workers write into the same reusable textures. Retire the entire pool on the
    // first failure or cancellation, before the next stage can reuse any of its buffers.
    const live = new Set<Worker>();
    const close = (w: Worker) => {
      live.delete(w); w.onmessage = w.onerror = w.onmessageerror = null; w.terminate();
      if (!live.size) stop?.removeEventListener('abort', halt);
    };
    const fail = (cause: unknown) => { for (const w of live) close(w); reject(cause); };
    const halt = () => fail(new DOMException('another stage was chosen', 'AbortError'));
    const next = (w: Worker, first = false) => {
      if (!live.has(w)) return;
      const j = jobs.shift();
      if (!j) { close(w); if (done === total) resolve(); return; }
      w.onmessage = e => {
        if (!live.has(w)) return;
        try {
          const m = e.data;
          if (m?.type !== j.job) throw new Error('Unexpected stage worker result');
          if (j.job === 'raster') {
            const size = (j.r1 - j.r0) * N;
            if (m.r0 !== j.r0 || !(m.height instanceof Float32Array) || m.height.length !== size ||
                !(m.surface instanceof Uint8Array) || m.surface.length !== size * 4 ||
                !(m.normal instanceof Uint8Array) || m.normal.length !== size * 4) throw new Error('Invalid terrain strip');
            if (m.grid !== undefined) {
              const cells = WORLD * WORLD / 4, g = m.grid;
              if (!j.last || !(g?.near instanceof Int16Array || g?.near instanceof Int32Array) || g.near.length !== cells ||
                  !(g.around instanceof Float32Array) || g.around.length !== cells) throw new Error('Invalid road grid');
              grid = g;
            }
            height.set(m.height, j.r0 * N); surf.set(m.surface, j.r0 * N * 4); nor.set(m.normal, j.r0 * N * 4);
          } else if (j.job === 'strip') {
            const size = m.nA * m.nS;
            if (!Number.isInteger(m.nA) || !Number.isInteger(m.nS) || m.nA < 2 || m.nS < 2 ||
                !(m.pos instanceof Float32Array) || m.pos.length !== size * 3 || !(m.nor instanceof Float32Array) ||
                m.nor.length !== size * 3 || !(m.road instanceof Float32Array) || m.road.length !== size * 4) throw new Error('Invalid road strip');
            strip = m;
          } else {
            if (!(m.sky instanceof Uint8Array) || m.sky.length !== WORLD * WORLD / 4 || !Array.isArray(m.obstacles) ||
                !validChunks(m.trees, m.treeStart) || !validChunks(m.plants, m.plantStart)) throw new Error('Invalid scenery');
            scatter = m;
          }
          progress('stage', ++done / total); next(w);
        } catch (cause) { fail(cause); }
      };
      w.postMessage(first ? { ...j, stage } : j);
    };
    try {
      for (let i = 0; i < workers; i++) {
        const w = new Worker(new URL('./world.worker.ts', import.meta.url), { type: 'module' });
        live.add(w);
        w.onerror = e => fail(new Error('world worker: ' + e.message));
        w.onmessageerror = () => fail(new Error('Could not read the stage worker result'));
        next(w, true);
      }
      stop?.addEventListener('abort', halt, { once: true });
    } catch (cause) { fail(cause); }
  });
  stop?.throwIfAborted();
  // A picture drawn meanwhile, of the city, may have sent the empty maps to the graphics card and let go of these
  for (const [t, a] of [[world.heightTex, height], [world.surfTex, surf], [world.normalTex, nor]] as const) (t.image as { data: unknown }).data = a;
  room(world.skyTex, () => new Uint8Array(WORLD * WORLD / 4)).set(scatter.sky); world.stage = stage; world.grid = grid; world.scatter = scatter; world.strip = strip; for (const t of [world.heightTex, world.normalTex, world.surfTex, world.skyTex]) t.needsUpdate = true; return world;
}

/** Packs a picture right after it came onto the graphics card, where the card can do that. See press.ts. */
let packer: ((t: THREE.Texture) => Promise<void>) | null = null; let press: Press | null = null;
/** The packer itself, for pictures that come onto the card by a way of their own. Null where the card cannot do it. */ export const pressed = (): Press | null => press;
/** From now on pictures are packed on the graphics card of this renderer, if it can. */
export async function packOn(r: THREE.WebGPURenderer | null): Promise<Press | null> {
  packer = press = null;
  const B = r?.backend as unknown as { device: unknown; get(t: THREE.Texture): Record<string, unknown> & { texture?: { destroy(): void } } } | undefined; if (!r || !B?.device || !Press.fits(B.device)) return null; const p = new Press(B.device); if (!await p.works().catch(() => false)) { console.warn('This card does not pack pictures'); return null; } press = p;
  packer = async t => { r.initTexture(t); const d = B.get(t), old = d.texture; if (!old || !p.can(old)) return; const now = await p.pack(old); if (d.texture !== old) { now.destroy(); return; } d.texture = now; for (const k of Object.keys(d)) if (k.startsWith('view-')) delete d[k]; old.destroy(); t.userData.packed = true; }; return p;
}

const imageLoader = new THREE.ImageBitmapLoader(); imageLoader.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
/** As soon as the graphics card has the unpacked picture it is let go. All of them together would be half a gigabyte. */
const letGo = (t: THREE.Texture, im: ImageBitmap): void => { t.onUpdate = () => { t.image = { width: im.width, height: im.height } as never; im.close(); }; };
/**
 * How fine the pictures are and how sharp they stay at a flat angle, from the graphics page. Every picture that was loaded here is remembered, as long as somebody still shows it, so that both can change
 * while the game runs: `finer` fetches them again from the browser's cache, one after the other, and writes them into the textures that are there.
 */
let size = 1, filter = 8, owner: THREE.WebGPURenderer | null = null; const shown = new Set<WeakRef<THREE.Texture>>();
const remember = <T extends THREE.Texture>(t: T, share = 1): T => { shown.add(new WeakRef(t)); t.userData.filter = share; t.anisotropy = Math.max(1, filter * share); return t; };
const alive = (): THREE.Texture[] => { const out: THREE.Texture[] = []; for (const r of shown) { const t = r.deref(); if (t) out.push(t); else shown.delete(r); } return out; };
/** A picture at the size that is wanted now. Small ones stay as they are. */
const sized = async (im: ImageBitmap, k = size): Promise<ImageBitmap> => { const w = Math.round(im.width * k), h = Math.round(im.height * k); if (k >= 1 || Math.min(w, h) < 128) return im; const less = await createImageBitmap(im, 0, 0, im.width, im.height, { ...AS_IT_IS, resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); im.close(); return less; };
/** For pictures that are loaded from now on: size against the files, and anisotropy. */
export function pictures(r: THREE.WebGPURenderer, k: number, aniso: number): void { owner = r; size = k; filter = aniso; }
/** Another anisotropy for everything on show. three.js looks at that only when a picture is new, so the renderer is told directly: nothing is sent to the card again. */
export function sharpen(aniso: number): void {
  if (aniso === filter) return; filter = aniso; const R = owner as unknown as { _textures?: { get(t: THREE.Texture): { version?: number } }; backend: { gl?: WebGL2RenderingContext; state?: { bindTexture(type: number, t: WebGLTexture): void; unbindTexture(): void }; capabilities?: { getMaxAnisotropy(): number }; get(t: THREE.Texture): { textureGPU?: WebGLTexture; glTextureType?: number } } } | null, gl = R?.backend.gl, ext = gl?.getExtension('EXT_texture_filter_anisotropic');
  for (const t of alive()) { t.anisotropy = Math.max(1, aniso * (t.userData.filter as number ?? 1)); const d = R?._textures?.get(t); if (!d || d.version !== t.version || !t.version) continue; /* it is on its way to the card and takes the new value along */ if (gl) { const q = R!.backend.get(t); if (ext && q.textureGPU && q.glTextureType) { R!.backend.state!.bindTexture(q.glTextureType, q.textureGPU); gl.texParameterf(q.glTextureType, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(t.anisotropy, R!.backend.capabilities!.getMaxAnisotropy())); R!.backend.state!.unbindTexture(); } } else { (t as unknown as { version: number }).version++; d.version = t.version; } }
}
/** Another size for everything on show. Takes a moment, and the game goes on meanwhile. A later wish ends an earlier one. */
export async function finer(k: number, next: () => Promise<unknown>): Promise<void> {
  if (k === size) return; size = k; for (const t of alive()) { if (size !== k) return; const url = t.userData.url as string | undefined; if (!url || t.userData.size === k) continue; try { const im = await sized(await imageLoader.loadAsync(BASE + url), k); if (size !== k || t.userData.url !== url) { im.close(); continue; } await swap(t, im); t.userData.size = k; } catch (e) { console.warn('A picture could not be loaded at another size', url, e); } await next(); }
}
/** Another image into a texture, of any size. */
async function swap(t: THREE.Texture, im: ImageBitmap): Promise<void> { const packed = !!t.userData.packed; t.dispose(); /* nothing can be written into one that is packed or of another size: a new one takes its place */ t.userData.packed = false; t.image = im; t.needsUpdate = true; letGo(t, im); if (packed) await packer?.(t); }
/** `image`: `small` keeps a copy half as wide and high in `userData.small` for whoever reads it later; `raw` is not packed, for soft light and relief that would suffer. */
export async function tex(url: string, srgb: boolean, repeat = true, image: 'once' | 'small' | 'raw' = 'once'): Promise<THREE.Texture> {
  const at = size, whole = await imageLoader.loadAsync(BASE + url), half = image === 'small' ? await createImageBitmap(whole, 0, 0, whole.width, whole.height, { ...AS_IT_IS, resizeWidth: whole.width / 2, resizeHeight: whole.height / 2, resizeQuality: 'medium' }) : null, im = await sized(whole, at), t = new THREE.Texture(im); t.name = url; if (half) t.userData.small = half; t.userData.url = url; t.userData.size = at; t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; remember(t); t.needsUpdate = true;
  letGo(t, im); if (image !== 'raw') await packer?.(t); return t;
}
/** Another picture of the same size into a texture that is there already, so that everything that shows it stays as it is. */
export async function retex(t: THREE.Texture, url: string, small = false): Promise<void> {
  const at = size; let im = await imageLoader.loadAsync(BASE + url); if (small) { (t.userData.small as ImageBitmap | undefined)?.close(); t.userData.small = await createImageBitmap(im, 0, 0, im.width, im.height, { ...AS_IT_IS, resizeWidth: im.width / 2, resizeHeight: im.height / 2, resizeQuality: 'medium' }); }
  im = await sized(im, at); t.name = url; t.userData.url = url; if (t.userData.packed || t.userData.size !== at || at < 1) { t.userData.size = at; await swap(t, im); return; } t.image = im; t.needsUpdate = true; letGo(t, im);
}
const AS_IT_IS: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
/** Pictures that are not needed for a while. `sleep` gives all their memory back and keeps only the small files as they were downloaded; `wake` unpacks them again, beside the game. */
export class Album {
  private list: { t: THREE.Texture; file: Blob; raw: boolean }[] = []; /** All pictures are there. */ ready = true; private wanted = true; private busy: Promise<void> | null = null;
  async add(url: string, srgb: boolean, repeat = true, raw = true): Promise<THREE.Texture> {
    const r = await fetch(BASE + url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const file = await r.blob(), t = new THREE.Texture(); t.name = url; t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 8; const q = { t, file, raw }; this.list.push(q); await this.fill(q); return t;
  }
  private async fill(q: { t: THREE.Texture; file: Blob; raw: boolean }): Promise<void> { const im = await createImageBitmap(q.file, AS_IT_IS); q.t.image = im as never; letGo(q.t, im); q.t.needsUpdate = true; if (!q.raw) await packer?.(q.t); }
  private drop(): void { for (const { t } of this.list) { t.dispose(); (t.image as Partial<ImageBitmap> | null)?.close?.(); } }
  sleep(): void { this.wanted = this.ready = false; if (!this.busy) this.drop(); }
  wake(): Promise<void> { this.wanted = true; if (this.ready) return Promise.resolve(); return this.busy ??= Promise.allSettled(this.list.map(q => this.fill(q))).then(l => { for (const r of l) if (r.status === 'rejected') console.error('A picture of the car park is missing', r.reason); /* better without one of them than not at all */ if (this.wanted) this.ready = true; else this.drop(); }).finally(() => { this.busy = null; }); }
}
/** Work on pictures that would hold up the loading screen, done beside it. See pictures.worker.ts. */
function inWorker<T>(job: object, part: (done: number) => void = () => undefined): Promise<T[]> {
  return new Promise((ok, no) => { const w = new Worker(new URL('./pictures.worker.ts', import.meta.url), { type: 'module' }), end = () => w.terminate(); w.onerror = e => { end(); no(new Error('pictures worker: ' + e.message)); }; w.onmessage = e => { const m = e.data as { part?: number; error?: string; done?: T[] }; if (m.part) part(m.part); else { end(); if (m.done) ok(m.done); else no(new Error(m.error)); } }; w.postMessage({ ...job, base: new URL(BASE, document.baseURI).href }); });
}
const unpacked = (job: { size: number; ground?: string[]; stack?: string[] }, part?: (done: number) => void): Promise<Uint8Array[]> => inWorker<ArrayBuffer>(job, part).then(l => l.map(b => new Uint8Array(b)));

export interface GroundTextures { a: THREE.DataArrayTexture; b: THREE.DataArrayTexture }
/** Layer arrays. a = colour + height, b = normal.xy + roughness + occlusion. */
/** `into`: write another landscape into the textures that are already there. */
export async function loadGround(size: number, progress: Progress, layers: string[], into?: GroundTextures): Promise<GroundTextures> {
  const n = layers.length, [A, B] = await unpacked({ size, ground: layers }, v => progress('ground', v)); if (into) { (into.a.image as { data: unknown }).data = A; (into.b.image as { data: unknown }).data = B; }
  if (into) { const other = (into.a.image as { width: number }).width !== size; if (other) { for (const t of [into.a, into.b]) { t.dispose(); const im = t.image as { width: number; height: number }; im.width = im.height = size; } } if (into.a.userData.packed) into.a.dispose(); /* nothing can be written into a packed one: a new one takes its place */ into.a.needsUpdate = into.b.needsUpdate = true; await packer?.(into.a); return into; }
  const mk = (d: Uint8Array, srgb: boolean, name: string) => { const t = new THREE.DataArrayTexture(d as never, size, size, n); t.name = name; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; remember(t, name === 'ground-b' ? 0.5 : 1); t.needsUpdate = true; return once(t); };
  const a = mk(A, true, 'ground-a'); await packer?.(a); return { a, /* relief, roughness and shade have nothing to do with each other and would lose too much */ b: mk(B, false, 'ground-b') };
}

/** Several colour pictures as layers of one texture, all brought to the same size. */
export async function stack(files: string[], size: number, name: string): Promise<THREE.DataArrayTexture> {
  const [all] = await unpacked({ size, stack: files }), t = new THREE.DataArrayTexture(all as never, size, size, files.length); t.name = name; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; remember(t); t.needsUpdate = true; once(t); await packer?.(t); return t;
}

/** Tiling noise: four independent octave mixes. */
export function noiseTexture(size = 256): THREE.DataTexture {
  const d = new Uint8Array(size * size * 4); let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 65535; };
  for (let ch = 0; ch < 4; ch++) {
    const f = new Float32Array(size * size);
    for (let o = 0, cells = [4, 8, 5, 16][ch], amp = 1; o < 5 && cells <= size / 2; o++, cells *= 2, amp *= 0.55) {
      const g = new Float32Array(cells * cells).map(rnd);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x / size * cells, v = y / size * cells, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (p: number, r: number) => g[((r + cells) % cells) * cells + ((p + cells) % cells)]; f[y * size + x] += amp * ((q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t); }
    }
    let lo = 1e9, hi = -1e9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < f.length; i++) d[i * 4 + ch] = 255 * (f[i] - lo) / (hi - lo);
  }
  const t = dataTexture(d, size, size, THREE.RGBAFormat, THREE.UnsignedByteType, true, 'noise'); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export const loadGLB = async (url: string): Promise<Map<string, THREE.Mesh>> => {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(BASE + url), m = new Map<string, THREE.Mesh>(); g.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) m.set(o.name, o as THREE.Mesh); }); return m;
};

/** Simpler versions of trees and plants: lists of triangles over the points of their models, by name and level. See tools/assets/levels.ts. */
export async function loadLevels(file = 'levels.bin'): Promise<(name: string, level: string) => Uint32Array> {
  const [r] = await Promise.all([fetch(`${BASE}trees/${file}`), MeshoptDecoder.ready]); if (!r.ok) throw new Error(`levels.bin: ${r.status}`); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { name: string; level: string; n: number; size: number }[], all = new Map<string, Uint32Array>(); let at = 4 + n;
  for (const q of list) { const a = new Uint32Array(q.n); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(a.buffer), q.n, 4, new Uint8Array(b, at, q.size)); all.set(`${q.name}|${q.level}`, a); at += q.size; } return (name, level) => { const a = all.get(`${name}|${level}`); if (!a) throw new Error(`levels.bin has no ${level} of ${name}`); return a; };
}

/** The sun of a photograph, brought up to at least so many degrees above the horizon. */
const lifted = (v: THREE.Vector3, least: number): THREE.Vector3 => { const a = Math.max(Math.asin(v.y), least * Math.PI / 180), f = Math.hypot(v.x, v.z) || 1; return v.set(v.x / f * Math.cos(a), Math.sin(a), v.z / f * Math.cos(a)); };
export interface SkyInfo { texture: THREE.DataTexture; /** The sky in numbers, half as wide and high, until everything has been worked out from it. */ light: Float32Array | null; sun: THREE.Vector3; sunColor: THREE.Color; haze: THREE.Color; glow: THREE.Color; zenith: THREE.Color; /** Light on a matt surface, see `skyLight`. */ matt: THREE.Vector3[] }
/** Loads a sky and everything the game wants to know about it. Unpacked and measured in a worker: some eight million numbers. */
export async function loadSky(land: Pick<Land, 'sky' | 'bounce' | 'gain' | 'sunColor' | 'sunAbove'>): Promise<SkyInfo> {
  const [q] = await inWorker<SkyNumbers>({ sky: land.sky, land: { bounce: land.bounce, gain: land.gain } }), V = (a: number[]): THREE.Vector3 => new THREE.Vector3(...a), C = (a: number[]): THREE.Color => new THREE.Color(...a as [number, number, number]);
  const t = new THREE.DataTexture(q.packed as never, q.w, q.h, THREE.RGBFormat, THREE.UnsignedInt5999Type); t.name = land.sky; once(t); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.flipY = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return { texture: t, light: q.light, sun: lifted(V(q.sun), land.sunAbove ?? 0), sunColor: C(land.sunColor), haze: C(q.haze), glow: C(q.glow), zenith: C(q.zenith), matt: q.matt.map(V) };
}
