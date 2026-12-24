import * as THREE from 'three/webgpu';
import { BASE, pressed, tex } from './assets.ts';
import type { CarPack } from './carpack.ts';
import type { Parcel } from './carpack.worker.ts';
import { type CarShape, loadShape } from './carshape.ts';
import { SlowTexture } from './paint.ts';

/** Everything of a car that lies on the graphics card. The player's car and the ghost share it when they are the same model. */
export interface CarSet { id: string; shape: CarShape; pack: Omit<CarPack, 'pos' | 'nor' | 'tex' | 'info' | 'lists'>; livery: THREE.Texture; front: THREE.BufferGeometry; both: THREE.BufferGeometry; glass: THREE.BufferGeometry; shadow: THREE.BufferGeometry; ghost: THREE.BufferGeometry; /** From close by to far away: what is seen from the front only, and from both sides. */ levels: [THREE.BufferGeometry, THREE.BufferGeometry][] }

let worker: Worker | null = null, slow: THREE.WebGPURenderer | null = null; const waiting = new Map<string, { ok: (p: Parcel) => void; no: (e: Error) => void }>();
/** With WebGPU the paint is handed over in slices. Elsewhere the browser does it in one go. */
export function giveSlowly(r: THREE.WebGPURenderer | null): void { slow = r; }
function unpacked(id: string): Promise<Parcel> {
  if (!worker) { worker = new Worker(new URL('./carpack.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = (e: MessageEvent<Parcel>) => { const q = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.pack) q?.ok(e.data); else q?.no(new Error(e.data.error)); }; worker.onerror = e => { for (const q of waiting.values()) q.no(new Error(e.message || 'The worker for cars stopped')); waiting.clear(); worker = null; }; }
  const url = (f: string) => new URL(`${BASE}car/${f}`, document.baseURI).href; return new Promise((ok, no) => { waiting.set(id, { ok, no }); worker!.postMessage({ id, car: url(`${id}.car`), paint: slow ? url(`${id}.webp`) : null }); });
}
function onCard(p: CarPack, shape: CarShape, livery: THREE.Texture): CarSet {
  const at: [string, THREE.BufferAttribute][] = [['position', new THREE.BufferAttribute(p.pos, 4, true)], [/* folded into two numbers, see carskin.ts */ 'normal', new THREE.BufferAttribute(p.nor, 2, true)], ['tex', new THREE.BufferAttribute(p.tex, 2, true)], ['info', new THREE.BufferAttribute(p.info, 4, true)]];
  const make = (index: Uint32Array): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); for (const [n, a] of at) g.setAttribute(n, a); g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4); return g; }, L = p.lists;
  livery.anisotropy = 16; const front = make(L.front), both = make(L.both); return { id: p.id, shape, levels: [[front, both], [make(L.front1), make(L.both1)], [make(L.front2), make(L.both2)]], pack: { id: p.id, lo: p.lo, hi: p.hi, own: p.own, points: p.points, lamps: p.lamps }, livery, front, both, glass: make(L.glass), shadow: make(L.shadow), ghost: make(L.ghost) };
}
const GEO = ['front', 'both', 'glass', 'shadow', 'ghost'] as const, sets = new Map<string, { set: Promise<CarSet>; users: number }>(), warm = new Set<string>();
/** Take a car. Every `take` needs a `leave`. */
export function take(id: string): Promise<CarSet> {
  let s = sets.get(id); if (!s) { const set = (async () => { const [p, shape, plain] = await Promise.all([unpacked(id), loadShape(id), slow ? null : tex(`car/${id}.webp`, true, false, 'raw')]); if (plain) return onCard(p.pack!, shape, plain); const t = new SlowTexture(slow!, p.paint!, `paint of ${id}`); t.texture.anisotropy = 16; await t.send(); const press = pressed(); if (press) await t.pack(press); return onCard(p.pack!, shape, t.texture); })(); s = { set, users: 0 }; sets.set(id, s); set.catch(() => sets.delete(id)); } s.users++; return s.set;
}
export function leave(id: string): void { const s = sets.get(id); if (!s || --s.users > 0) return; sets.delete(id); void s.set.then(c => { for (const k of GEO) c[k].dispose(); for (const l of c.levels.slice(1)) for (const g of l) g.dispose(); c.livery.dispose(); (c.livery.image as Partial<ImageBitmap> | undefined)?.close?.(); }, () => undefined); }
/** Fetches the files of cars that may be chosen next into the browser's cache, quietly and one after the other. */
export async function foresee(ids: string[]): Promise<void> { for (const id of ids) { if (warm.has(id)) continue; warm.add(id); await Promise.all([`${id}.car`, `${id}.webp`, `${id}.json`].map(f => fetch(`${BASE}car/${f}`, { priority: 'low' } as RequestInit).then(r => r.arrayBuffer()))).catch(() => warm.delete(id)); } }
