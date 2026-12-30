/**
 * Works out simpler versions of trees and plants, made of the points their models have already, so that they cost nothing but a short list of
 * triangles each. How far a surface may move is less than a pixel where the version is used, see src/render/vegetation.ts.
 *
 *     npx tsx tools/assets/levels.ts [grove]     writes public/assets/trees/levels.bin, or <grove>.levels.bin for the trees grown by groves.py. Again after every change to the .glb files of trees or props
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';
import type * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** For each kind of model: what is made of it, and by how much a surface may move, in metres. */
const TREES = { L2: 0.013, shade: 0.030 }, PLANTS = { mid: 0.005, far: 0.010 };
export async function read(file: string): Promise<Map<string, THREE.BufferGeometry>> { (globalThis as { self?: unknown }).self ??= globalThis; const b = readFileSync(file), out = new Map<string, THREE.BufferGeometry>(); const g = await new Promise<{ scene: THREE.Object3D }>((ok, no) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '', ok, no)); g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) out.set(m.name, m.geometry); }); return out; }
function simpler(g: THREE.BufferGeometry, off: number): Uint32Array {
  const n = g.attributes.position.count, P = new Float32Array(n * 3), M = new Float32Array(n * 6), has = (k: string) => g.attributes[k] as THREE.BufferAttribute | undefined; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = g.attributes.position.getComponent(i, k); M[i * 6 + k] = g.attributes.normal.getComponent(i, k); } for (let k = 0; k < 2; k++) M[i * 6 + 3 + k] = has('uv')?.getComponent(i, k) ?? 0; M[i * 6 + 5] = has('color')?.getComponent(i, 0) ?? 1; }
  const [l] = S.simplifyWithAttributes(Uint32Array.from(g.index!.array), P, 3, M, 6, [off * 2, off * 2, off * 2, 0.4, 0.4, off], null, 0, off, ['ErrorAbsolute', 'Prune']), [rm] = E.reorderMesh(l, true, true), back = new Uint32Array(n); rm.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; }); return l.map(v => back[v]);
}
/** Trees made of loose cards get simpler by losing some of them, spread evenly over the crown. */
function fewer(g: THREE.BufferGeometry, share: number): Uint32Array {
  const I = g.index!.array, up = new Int32Array(g.attributes.position.count).map((_, i) => i), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < I.length; i += 3) { up[root(I[i])] = root(I[i + 1]); up[root(I[i + 2])] = root(I[i + 1]); }
  const cards = new Map<number, number[]>(); for (let i = 0; i < I.length; i += 3) { const k = root(I[i]), l = cards.get(k) ?? []; l.push(I[i], I[i + 1], I[i + 2]); cards.set(k, l); } const out: number[] = []; let due = 0; for (const c of cards.values()) { due += share; if (due >= 1) { due -= 1; out.push(...c); } } return Uint32Array.from(out);
}
if (process.argv[1]?.endsWith('levels.ts')) {
  await Promise.all([E.ready, S.ready]); const dir = new URL('../../public/assets/', import.meta.url).pathname, list: { name: string; level: string; points: number; n: number; size: number }[] = [], data: Uint8Array[] = []; let before = 0, after = 0;
  const add = (name: string, g: THREE.BufferGeometry, levels: Record<string, number>): void => { for (const [level, off] of Object.entries(levels)) { const l = simpler(g, off), c = E.encodeIndexBuffer(new Uint8Array(l.buffer), l.length, 4); list.push({ name, level, points: g.attributes.position.count, n: l.length, size: c.length }); data.push(c); before += g.index!.count; after += l.length; } };
  const grove = process.argv[2]; if (grove) { for (const f of ['spruce', 'tall', 'larch']) { const file = `${dir}trees/${grove}_${f}.glb`; if (!existsSync(file)) continue; for (const [n, g] of await read(file)) if (n.includes('_L1_')) for (const [level, share] of [['L2', grove === 'midvinter' ? 0.85 : 0.62], ['shade', 0.46]] as const) { const l = n.endsWith('_leaf') ? fewer(g, share) : simpler(g, level === 'L2' ? 0.03 : 0.06), c = E.encodeIndexBuffer(new Uint8Array(l.buffer), l.length, 4); list.push({ name: n, level, points: g.attributes.position.count, n: l.length, size: c.length }); data.push(c); before += g.index!.count; after += l.length; } } }
  else { for (const f of ['fir', 'spruce', 'tall', 'larch']) for (const [n, g] of await read(`${dir}trees/${f}.glb`)) if (n.includes('_L1_')) add(n, g, TREES); for (const [n, g] of await read(`${dir}props/props.glb`)) add(n, g, PLANTS); }
  let head = Buffer.from(JSON.stringify(list)); head = Buffer.concat([head, Buffer.alloc(3 - (head.length + 3) % 4, ' ')]); const top = Buffer.alloc(4); top.writeUInt32LE(head.length); const out = Buffer.concat([top, head, ...data]); writeFileSync(`${dir}trees/${grove ? grove + '.' : ''}levels.bin`, out); console.log(`${list.length} lists, ${(after / before * 100).toFixed(0)} % of the triangles, ${(out.length / 1e3).toFixed(0)} kB`);
}
