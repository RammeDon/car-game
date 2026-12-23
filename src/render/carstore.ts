import * as THREE from 'three/webgpu';
import { BASE, tex } from './assets.ts';
import type { CarPack } from './carpack.ts';
import { type CarShape, loadShape } from './carshape.ts';

/** Everything of a car that lies on the graphics card. The player's car and the ghost share it when they are the same model. */
export interface CarSet { id: string; shape: CarShape; pack: Omit<CarPack, 'pos' | 'nor' | 'tex' | 'info' | 'lists'>; livery: THREE.Texture; front: THREE.BufferGeometry; both: THREE.BufferGeometry; glass: THREE.BufferGeometry; shadow: THREE.BufferGeometry; ghost: THREE.BufferGeometry }

let worker: Worker | null = null; const waiting = new Map<string, { ok: (p: CarPack) => void; no: (e: Error) => void }>();
function unpacked(id: string): Promise<CarPack> {
  if (!worker) { worker = new Worker(new URL('./carpack.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = (e: MessageEvent<{ id: string; pack?: CarPack; error?: string }>) => { const q = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.pack) q?.ok(e.data.pack); else q?.no(new Error(e.data.error)); }; worker.onerror = e => { for (const q of waiting.values()) q.no(new Error(e.message || 'The worker for cars stopped')); waiting.clear(); worker = null; }; }
  return new Promise((ok, no) => { waiting.set(id, { ok, no }); worker!.postMessage({ id, url: new URL(`${BASE}car/${id}.car`, document.baseURI).href }); });
}
function onCard(p: CarPack, shape: CarShape, livery: THREE.Texture): CarSet {
  const at: [string, THREE.BufferAttribute][] = [['position', new THREE.BufferAttribute(p.pos, 4, true)], [/* folded into two numbers, see carskin.ts */ 'normal', new THREE.BufferAttribute(p.nor, 2, true)], ['tex', new THREE.BufferAttribute(p.tex, 2, true)], ['info', new THREE.BufferAttribute(p.info, 4, true)]];
  const make = (index: Uint32Array): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); for (const [n, a] of at) g.setAttribute(n, a); g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4); return g; }, L = p.lists;
  livery.anisotropy = 16; return { id: p.id, shape, pack: { id: p.id, lo: p.lo, hi: p.hi, own: p.own, points: p.points, lamps: p.lamps }, livery, front: make(L.front), both: make(L.both), glass: make(L.glass), shadow: make(L.shadow), ghost: make(L.ghost) };
}
const GEO = ['front', 'both', 'glass', 'shadow', 'ghost'] as const, sets = new Map<string, { set: Promise<CarSet>; users: number }>(), warm = new Set<string>();
/** Take a car. Every `take` needs a `leave`. */
export function take(id: string): Promise<CarSet> {
  let s = sets.get(id); if (!s) { const set = Promise.all([unpacked(id), loadShape(id), tex(`car/${id}.webp`, true, false)]).then(([p, sh, l]) => onCard(p, sh, l)); s = { set, users: 0 }; sets.set(id, s); set.catch(() => sets.delete(id)); } s.users++; return s.set;
}
export function leave(id: string): void { const s = sets.get(id); if (!s || --s.users > 0) return; sets.delete(id); void s.set.then(c => { for (const k of GEO) c[k].dispose(); c.livery.dispose(); (c.livery.image as ImageBitmap).close?.(); }, () => undefined); }
/** Fetches the files of cars that may be chosen next into the browser's cache, quietly and one after the other. */
export async function foresee(ids: string[]): Promise<void> { for (const id of ids) { if (warm.has(id)) continue; warm.add(id); await Promise.all([`${id}.car`, `${id}.webp`, `${id}.json`].map(f => fetch(`${BASE}car/${f}`, { priority: 'low' } as RequestInit).then(r => r.arrayBuffer()))).catch(() => warm.delete(id)); } }
