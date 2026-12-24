import * as THREE from 'three/webgpu';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { WORLD } from '../game/layout.ts';
import type { StageData } from '../game/layout.ts';
import type { Scatter } from '../game/scatter.ts';
import type { Land } from './lands.ts';
import { Press } from './press.ts';

export const BASE = `${import.meta.env.BASE_URL}assets/`;
export const MAP_N = 4096;

export interface StripData { pos: Float32Array; nor: Float32Array; road: Float32Array; nA: number; nS: number }
export interface World {
  stage: StageData;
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
/** Builds a stage in parallel workers and writes it into `world`. Calling `stop` gives up half-way, for when the player picks another one. */
export async function loadWorld(world: World, progress: Progress, file = 'stage.json', stop?: AbortSignal): Promise<World> {
  const stage = await (await fetch(BASE + 'stage/' + file, { signal: stop })).json() as StageData;
  const N = MAP_N, height = room(world.heightTex, () => new Float32Array(N * N)), surf = room(world.surfTex, () => new Uint8Array(N * N * 4)), nor = room(world.normalTex, () => new Uint8Array(N * N * 4));
  let scatter!: Scatter, strip!: StripData;
  const strips = 8, jobs: object[] = [{ job: 'scatter' }, { job: 'strip' }]; for (let i = 0; i < strips; i++) jobs.push({ job: 'raster', r0: i * N / strips, r1: (i + 1) * N / strips });
  const total = jobs.length; let done = 0; const workers = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL('./world.worker.ts', import.meta.url), { type: 'module' }), halt = () => { w.terminate(); reject(new DOMException('another stage was chosen', 'AbortError')); }; if (stop?.aborted) { halt(); return; } stop?.addEventListener('abort', halt, { once: true });
    let told = false; const next = () => { const j = jobs.shift(); if (j) { w.postMessage(told ? j : { ...j, stage }); told = true; } else { stop?.removeEventListener('abort', halt); w.terminate(); resolve(); } };
    w.onerror = e => reject(new Error('world worker: ' + e.message));
    w.onmessage = e => {
      const m = e.data;
      if (m.type === 'raster') { height.set(m.height, m.r0 * N); surf.set(m.surface, m.r0 * N * 4); nor.set(m.normal, m.r0 * N * 4); } else if (m.type === 'strip') strip = m; else scatter = m;
      progress('stage', ++done / total); next();
    };
    next();
  })));
  room(world.skyTex, () => new Uint8Array(WORLD * WORLD / 4)).set(scatter.sky); world.stage = stage; world.scatter = scatter; world.strip = strip; for (const t of [world.heightTex, world.normalTex, world.surfTex, world.skyTex]) t.needsUpdate = true; return world;
}

/** Packs a picture right after it came onto the graphics card, where the card can do that. See press.ts. */
let packer: ((t: THREE.Texture) => Promise<void>) | null = null;
/** From now on pictures are packed on the graphics card of this renderer, if it can. */
export async function packOn(r: THREE.WebGPURenderer | null): Promise<Press | null> {
  packer = null;
  const B = r?.backend as unknown as { device: unknown; get(t: THREE.Texture): Record<string, unknown> & { texture?: { destroy(): void } } } | undefined; if (!r || !B?.device || !Press.fits(B.device)) return null; const press = new Press(B.device); if (!await press.works().catch(() => false)) { console.warn('This card does not pack pictures'); return null; }
  packer = async t => { r.initTexture(t); const d = B.get(t), old = d.texture; if (!old || !press.can(old)) return; const now = await press.pack(old); if (d.texture !== old) { now.destroy(); return; } d.texture = now; for (const k of Object.keys(d)) if (k.startsWith('view-')) delete d[k]; old.destroy(); t.userData.packed = true; }; return press;
}

const imageLoader = new THREE.ImageBitmapLoader(); imageLoader.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
/** As soon as the graphics card has the unpacked picture it is let go. All of them together would be half a gigabyte. */
const letGo = (t: THREE.Texture, im: ImageBitmap): void => { t.onUpdate = () => { t.image = { width: im.width, height: im.height } as never; im.close(); }; };
/** `image`: `small` keeps a copy half as wide and high in `userData.small` for whoever reads it later; `raw` is not packed, for soft light and relief that would suffer. */
export async function tex(url: string, srgb: boolean, repeat = true, image: 'once' | 'small' | 'raw' = 'once'): Promise<THREE.Texture> {
  const im = await imageLoader.loadAsync(BASE + url), t = new THREE.Texture(im); t.name = url; t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 8; t.needsUpdate = true; if (image === 'small') t.userData.small = await createImageBitmap(im, 0, 0, im.width, im.height, { ...AS_IT_IS, resizeWidth: im.width / 2, resizeHeight: im.height / 2, resizeQuality: 'medium' });
  letGo(t, im); if (image !== 'raw') await packer?.(t); return t;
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
  wake(): Promise<void> { this.wanted = true; if (this.ready) return Promise.resolve(); return this.busy ??= Promise.all(this.list.map(q => this.fill(q))).then(() => { if (this.wanted) this.ready = true; else this.drop(); }).finally(() => { this.busy = null; }); }
}
/** Red, green and blue with one exponent between them: four bytes instead of sixteen, and as fine as the file the sky comes from. Last row first, as the graphics card wants it: this kind cannot be turned over there. */
function ninesAndFive(d: Float32Array, w: number, h: number, ch: number): Uint32Array {
  const out = new Uint32Array(w * h), f = new Float32Array(1), bits = new Int32Array(f.buffer); for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (h - 1 - y) * w + x;
    const r = Math.max(0, d[i * ch]), g = Math.max(0, d[i * ch + 1]), b = Math.max(0, d[i * ch + 2]); f[0] = Math.max(r, g, b); let e = Math.max(0, (bits[0] >> 23) - 127 + 16), k = 2 ** (24 - e); if (Math.floor(f[0] * k + 0.5) > 511) { e++; k /= 2; }
    out[o++] = Math.floor(r * k + 0.5) | Math.floor(g * k + 0.5) << 9 | Math.floor(b * k + 0.5) << 18 | e << 27;
  } return out;
}
/** Pictures unpacked and put together in a worker, see pictures.worker.ts. */
function unpacked(job: { size: number; ground?: string[]; stack?: string[] }, part: (done: number) => void = () => undefined): Promise<Uint8Array[]> {
  return new Promise((ok, no) => { const w = new Worker(new URL('./pictures.worker.ts', import.meta.url), { type: 'module' }), end = () => w.terminate(); w.onerror = e => { end(); no(new Error('pictures worker: ' + e.message)); }; w.onmessage = e => { const m = e.data as { part?: number; error?: string; done?: ArrayBuffer[] }; if (m.part) part(m.part); else { end(); if (m.done) ok(m.done.map(b => new Uint8Array(b))); else no(new Error(m.error)); } }; w.postMessage({ ...job, base: new URL(BASE, document.baseURI).href }); });
}

export interface GroundTextures { a: THREE.DataArrayTexture; b: THREE.DataArrayTexture }
/** Layer arrays. a = colour + height, b = normal.xy + roughness + occlusion. */
/** `into`: write another landscape into the textures that are already there. */
export async function loadGround(size: number, progress: Progress, layers: string[], into?: GroundTextures): Promise<GroundTextures> {
  const n = layers.length, [A, B] = await unpacked({ size, ground: layers }, v => progress('ground', v)); if (into) { (into.a.image as { data: unknown }).data = A; (into.b.image as { data: unknown }).data = B; }
  if (into) { if (into.a.userData.packed) into.a.dispose(); /* nothing can be written into a packed one: a new one takes its place */ into.a.needsUpdate = into.b.needsUpdate = true; await packer?.(into.a); return into; }
  const mk = (d: Uint8Array, srgb: boolean, name: string) => { const t = new THREE.DataArrayTexture(d as never, size, size, n); t.name = name; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return once(t); };
  const a = mk(A, true, 'ground-a'); await packer?.(a); return { a, /* relief, roughness and shade have nothing to do with each other and would lose too much */ b: Object.assign(mk(B, false, 'ground-b'), { anisotropy: 4 }) };
}

/** Several colour pictures as layers of one texture, all brought to the same size. */
export async function stack(files: string[], size: number, name: string): Promise<THREE.DataArrayTexture> {
  const [all] = await unpacked({ size, stack: files }), t = new THREE.DataArrayTexture(all as never, size, size, files.length); t.name = name; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; once(t); await packer?.(t); return t;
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
export async function loadLevels(): Promise<(name: string, level: string) => Uint32Array> {
  const [r] = await Promise.all([fetch(BASE + 'trees/levels.bin'), MeshoptDecoder.ready]); if (!r.ok) throw new Error(`levels.bin: ${r.status}`); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { name: string; level: string; n: number; size: number }[], all = new Map<string, Uint32Array>(); let at = 4 + n;
  for (const q of list) { const a = new Uint32Array(q.n); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(a.buffer), q.n, 4, new Uint8Array(b, at, q.size)); all.set(`${q.name}|${q.level}`, a); at += q.size; } return (name, level) => { const a = all.get(`${name}|${level}`); if (!a) throw new Error(`levels.bin has no ${level} of ${name}`); return a; };
}

export interface SkyInfo { texture: THREE.DataTexture; /** The sky in numbers, until everything has been worked out from it. */ light: Float32Array | null; sun: THREE.Vector3; sunColor: THREE.Color; haze: THREE.Color; glow: THREE.Color; zenith: THREE.Color; /** Light on a matt surface, see `skyLight`. */ matt: THREE.Vector3[] }
/** Loads the sky, measures the sun and haze, and swaps the mirrored lower half for ground light. */
export async function loadSky(land: Pick<Land, 'sky' | 'gain' | 'sunColor'>): Promise<SkyInfo> {
  const t = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(BASE + land.sky) as THREE.DataTexture, d = t.image.data as Float32Array, w = t.image.width, h = t.image.height, ch = d.length / (w * h); if (land.gain !== 1) for (let i = 0; i < d.length; i++) if (ch < 4 || i % 4 < 3) d[i] *= land.gain;
  let best = 0, bx = 0, by = 0; for (let y = 0; y < h / 2; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * ch, l = d[i] + d[i + 1] + d[i + 2]; if (l > best) { best = l; bx = x; by = y; } }
  const dir = (x: number, y: number) => { const u = (x + 0.5) / w, v = 1 - (y + 0.5) / h, th = (u - 0.5) * 2 * Math.PI, ph = (v - 0.5) * Math.PI; return new THREE.Vector3(Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th)); };
  const sun = dir(bx, by).normalize(), haze = [0, 0, 0], glow = [0, 0, 0], zen = [0, 0, 0]; let nh = 0, ng = 0, nz = 0;
  for (let y = 0; y < h / 2; y += 4) for (let x = 0; x < w; x += 4) { const v = dir(x, y), i = (y * w + x) * ch, c = v.dot(sun); if (v.y < 0.12) { if (c > 0.72) { for (let k = 0; k < 3; k++) glow[k] += d[i + k]; ng++; } else if (c < 0.3) { for (let k = 0; k < 3; k++) haze[k] += d[i + k]; nh++; } } else if (v.y > 0.7) { for (let k = 0; k < 3; k++) zen[k] += d[i + k]; nz++; } }
  const C = (a: number[], n: number) => new THREE.Color(a[0] / n, a[1] / n, a[2] / n), H = C(haze, nh);
  // Tame the sun disc (the directional light supplies it) and fill the ground half with dim bounced light
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * ch; if (y < h * 0.5) { const m = Math.max(d[i], d[i + 1], d[i + 2]), lim = 14; if (m > lim) for (let k = 0; k < 3; k++) d[i + k] *= lim / m; } else { const f = Math.min(1, (y / h - 0.5) / 0.06), g = [0.20 * H.r, 0.19 * H.g, 0.13 * H.b], src = (Math.floor(h * 0.5) - 1) * w + x; for (let k = 0; k < 3; k++) d[i + k] = d[src * ch + k] * (1 - f) + g[k] * f; } }
  // The finished sky gathered into nine colours: every part counts by its size, then each of the nine is weakened as a matt surface blurs it (pi, 2/3 pi, 1/4 pi)
  const matt = Array.from({ length: 9 }, () => new THREE.Vector3()), step = 8; let full = 0; for (let y = step >> 1; y < h; y += step) for (let x = step >> 1; x < w; x += step) { const q = dir(x, y), k = Math.sqrt(Math.max(0, 1 - q.y * q.y)), i = (y * w + x) * ch; full += k; [0.282095, 0.488603 * q.y, 0.488603 * q.z, 0.488603 * q.x, 1.092548 * q.x * q.y, 1.092548 * q.y * q.z, 0.315392 * (3 * q.z * q.z - 1), 1.092548 * q.x * q.z, 0.546274 * (q.x * q.x - q.y * q.y)].forEach((Y, l) => { matt[l].x += d[i] * k * Y; matt[l].y += d[i + 1] * k * Y; matt[l].z += d[i + 2] * k * Y; }); }
  [0.282095 * Math.PI, ...Array(3).fill(0.488603 * Math.PI * 2 / 3), ...[1.092548, 1.092548, 0.315392, 1.092548, 0.546274].map(v => v * Math.PI / 4)].forEach((v, l) => matt[l].multiplyScalar(v * 4 * Math.PI / full));
  t.image.data = ninesAndFive(d, w, h, ch) as never; t.flipY = false; t.format = THREE.RGBFormat; t.type = THREE.UnsignedInt5999Type; once(t); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return { texture: t, light: d, sun, sunColor: new THREE.Color(...land.sunColor), haze: H, glow: C(glow, ng), zenith: C(zen, nz), matt };
}
