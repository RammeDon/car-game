/**
 * Packs the car files that come out of Blender (many named meshes) into one small file per car that needs next to no work in the browser:
 * all parts in one list of points and three lists of triangles, 20 bytes a point, compressed. The parts keep what the game has to know: which material,
 * and which moving thing they hang on.
 *
 *     npx tsx tools/car/pack.ts [car17 ...]      reads .cache/car/<id>.glb (or tools/car/glb), writes public/assets/car/<id>.car
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder as E } from 'meshoptimizer';
import { simpler } from './lod.ts';
import { BONE, DOUBLE, FLAG, GLASS, INSIDE, isArm, isGhost, isHead, isSteer, isWheel, MATERIALS, SHADOW, SPIN } from '../../src/render/carparts.ts';

export interface Part { name: string; material: string; pos: Float32Array; nor: Float32Array; uv: Float32Array; ao: Float32Array; index: Uint32Array }
export function readGlb(file: string): Part[] {
  const b = readFileSync(file), jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString('utf8')), bin = b.subarray(20 + jl + 8), out: Part[] = [];
  const get = (i: number): { a: Float32Array | Uint32Array; n: number } => { const A = J.accessors[i], V = J.bufferViews[A.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[A.type as 'VEC3'], [size, read, unit] = ({ 5126: [4, 'readFloatLE', 1], 5125: [4, 'readUInt32LE', 1], 5123: [2, 'readUInt16LE', 65535], 5121: [1, 'readUInt8', 255] } as const)[A.componentType as 5126], step = V.byteStride ?? size * n, o = (V.byteOffset ?? 0) + (A.byteOffset ?? 0), r = A.type === 'SCALAR' ? new Uint32Array(A.count) : new Float32Array(A.count * n); for (let k = 0; k < A.count; k++) for (let c = 0; c < n; c++) { const v = (bin as unknown as Record<string, (at: number) => number>)[read](o + k * step + c * size); r[k * n + c] = A.normalized ? v / unit : v; } return { a: r, n }; };
  for (const q of J.nodes) { if (q.mesh === undefined) continue; if (q.matrix || q.translation || q.rotation || q.scale) throw new Error(`${q.name}: moved by its node, that would be lost`); for (const p of J.meshes[q.mesh].primitives) { const pos = get(p.attributes.POSITION).a as Float32Array, n = pos.length / 3, col = p.attributes.COLOR_0 !== undefined ? get(p.attributes.COLOR_0) : null; out.push({ name: q.name, material: J.materials[p.material].name, pos, nor: get(p.attributes.NORMAL).a as Float32Array, uv: p.attributes.TEXCOORD_0 !== undefined ? get(p.attributes.TEXCOORD_0).a as Float32Array : new Float32Array(n * 2), ao: Float32Array.from({ length: n }, (_, i) => col ? col.a[i * col.n] : 1), index: get(p.indices).a as Uint32Array }); } }
  return out;
}

/** Which moving thing a part hangs on, and which list it goes to. A car's own material wins over the shared one of the same name. */
function place(p: Part, own: Set<string>): { bone: number; mat: number; list: 0 | 1 | 2; flags: number }[] {
  let m = p.name.startsWith('exhaust') ? 'pipe' : p.name === 'disc' ? 'disc' : p.material; const glass = GLASS.has(m), wheel = isWheel(p.name); if (wheel && (own.has(m) || m === 'rubber' || m === 'gold')) m = m === 'rubber' ? 'tyre' : `${m}_w`; const mine = own.has(m.replace(/_w$/, '')), mat = mine ? -1 : MATERIALS.indexOf(m); if (mat < 0 && !mine) throw new Error(`${p.name}: unknown material ${p.material}`);
  const slot = mat >= 0 ? mat : MATERIALS.length + 2 * [...own].sort().indexOf(m.replace(/_w$/, '')) + (m.endsWith('_w') ? 1 : 0), inside = INSIDE.has(p.name), flags = (inside ? FLAG.inside : 0) | (!glass && !m.startsWith('lens') && !isSteer(p.name) && !isArm(p.name) && (!inside || SHADOW.has(p.material)) ? FLAG.shadow : 0) | (isGhost(p.name, p.material) ? FLAG.ghost : 0), list = glass ? 2 : DOUBLE.has(m) || DOUBLE.has(p.material) ? 1 : 0;
  if (isArm(p.name)) { const k = ['arm_upper', 'arm_fore', 'glove'].indexOf(p.name); return [0, 1].map(s => ({ bone: BONE.arms + s * 3 + k, mat: slot, list, flags })); }
  return [{ bone: wheel ? (SPIN.has(p.name) ? BONE.spin : BONE.hub) : isSteer(p.name) ? BONE.steer : isHead(p.name) ? BONE.head : p.name.startsWith('popup_') ? BONE.popups : BONE.body, mat: slot, list, flags }];
}

/** The only materials that look at a picture or at the way across the tyre. All others lose their coordinates, so equal points melt into one and the livery stays sharp. */
const PICTURED = new Set(['paint', 'helmet', 'gauge', 'trip', 'rubber']);

export async function pack(id: string, glb: string, out: string, json: string): Promise<string> {
  await E.ready; const shape = JSON.parse(readFileSync(json, 'utf8')), own = new Set<string>(Object.keys(shape.materials ?? {})), parts = readGlb(glb), all = parts.flatMap(p => place(p, own).map(q => ({ p, ...q }))); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], clamp = (v: number) => Math.max(0, Math.min(1, v));
  for (const p of parts) { for (let i = 0; i < p.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p.pos[i]); hi[i % 3] = Math.max(hi[i % 3], p.pos[i]); } if (!PICTURED.has(p.material)) p.uv.fill(0); else for (let i = 0; i < p.uv.length; i++) p.uv[i] = p.material === 'rubber' && i % 2 === 0 ? 0 : clamp(p.uv[i]); }
  // One list of points; equal ones only once
  const S = 20, bytes: number[] = [], seen = new Map<string, number>(), lists: number[][] = [[], [], []], v = new DataView(new ArrayBuffer(S)), b8 = new Uint8Array(v.buffer), q16 = (x: number, a: number, b: number) => Math.round(Math.max(0, Math.min(1, b > a ? (x - a) / (b - a) : 0)) * 65535); let n = 0;
  for (const { p, bone, mat, list, flags } of all) { const map = new Uint32Array(p.pos.length / 3); for (let i = 0; i < map.length; i++) {
    for (let k = 0; k < 3; k++) v.setUint16(k * 2, q16(p.pos[i * 3 + k], lo[k], hi[k]), true); v.setUint16(6, 0, true); let [x, y, z] = [p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]]; const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; z /= l; if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), c = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = c; }
    v.setInt16(8, Math.round(x * 32767), true); v.setInt16(10, Math.round(y * 32767), true); v.setUint16(12, q16(p.uv[i * 2], 0, 1), true); v.setUint16(14, q16(p.uv[i * 2 + 1], 0, 1), true); b8[16] = Math.round(clamp(p.ao[i]) * 255); b8[17] = mat; b8[18] = bone; b8[19] = flags;
    const key = String.fromCharCode(...b8); let at = seen.get(key); if (at === undefined) { at = n++; seen.set(key, at); for (const c of b8) bytes.push(c); } map[i] = at; }
    // The right arm is the left one mirrored: its triangles turn the other way
    const turn = bone >= BONE.arms && bone < BONE.arms + 3 && p.name === 'glove', L = lists[list]; for (let i = 0; i < p.index.length; i += 3) { const [a, c, d] = [map[p.index[i]], map[p.index[i + 1]], map[p.index[i + 2]]]; if (a === c || c === d || a === d) continue; if (turn) L.push(a, d, c); else L.push(a, c, d); } }
  let vert = new Uint8Array(bytes); const idx = Uint32Array.from(lists.flat()), counts = lists.map(l => l.length); // order for the graphics card, list by list, so that the borders stay
  const order = new Uint32Array(n).fill(0xffffffff), done: Uint32Array[] = []; let next = 0, at = 0; for (const c of counts) { const part = idx.slice(at, at + c); at += c; const [rm] = E.reorderMesh(part, true, true), back = new Uint32Array(n); rm.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; }); for (let i = 0; i < part.length; i++) { const old = back[part[i]]; if (order[old] === 0xffffffff) order[old] = next++; part[i] = order[old]; } done.push(part); }
  const sorted = new Uint8Array(next * S); for (let i = 0; i < n; i++) if (order[i] !== 0xffffffff) sorted.set(vert.subarray(i * S, i * S + S), order[i] * S); vert = sorted; const V = E.encodeVertexBuffer(vert, next, S), I = done.map(d => E.encodeIndexBuffer(new Uint8Array(d.buffer), d.length, 4));
  const head = Buffer.from(JSON.stringify({ v: 1, id, points: next, stride: S, lists: counts, lo, hi, own: [...own].sort(), sizes: [V.length, ...I.map(i => i.length)] })), top = Buffer.alloc(8); top.write('GCAR'); top.writeUInt32LE(head.length, 4); writeFileSync(out, Buffer.concat([top, head, V, ...I])); return `${id}: ${next} points, ${counts.map(c => c / 3).join(' + ')} triangles, ${(statSync(glb).size / 1e6).toFixed(1)} -> ${(statSync(out).size / 1e6).toFixed(2)} MB`;
}
if (process.argv[1]?.endsWith('pack.ts')) { const top = new URL('../../', import.meta.url).pathname, D = `${top}public/assets/car/`, src = (id: string) => [`${top}.cache/car/${id}.glb`, `${D}${id}.glb`].find(existsSync)!, ids = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(D).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)); for (const id of ids) { console.log(await pack(id, src(id), `${D}${id}.car`, `${D}${id}.json`)); console.log(await simpler(`${D}${id}.car`)); } }
