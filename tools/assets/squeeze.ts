/**
 * Packs the model files (.glb) for the way to the player: triangles in an order the graphics card likes, numbers rounded to what one can see, everything
 * compressed (EXT_meshopt_compression, unpacked by three.js). Names, materials and the kinds of numbers stay as they are. Files that are packed already are left alone.
 *
 *     npx tsx tools/assets/squeeze.ts [--drop name] file.glb ...
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder as E } from 'meshoptimizer';

/* eslint-disable @typescript-eslint/no-explicit-any */
await E.ready; const args = process.argv.slice(2), d = args.indexOf('--drop'), drop = d < 0 ? '' : args.splice(d, 2)[1], N: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, A: Record<number, any> = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5122: Int16Array, 5121: Uint8Array, 5120: Int8Array };
/** Bits kept of each number: positions to about a millimetre on a tree of 20 m, less for what only shades or places a picture. */
const BITS: Record<string, number> = { POSITION: 15, NORMAL: 10, TEXCOORD_0: 16 };
for (const f of args) {
  const b = readFileSync(f), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()) as any, bin = b.subarray(28 + n); if (j.extensionsUsed?.includes('EXT_meshopt_compression')) { console.log(f, 'is packed'); continue; } if (j.images?.length || j.animations?.length || j.skins?.length) throw new Error(`${f}: only plain models`);
  const read = (i: number): any => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = A[a.componentType], c = N[a.type], z = T.BYTES_PER_ELEMENT, st = v.byteStride ?? c * z, o = new T(a.count * c), at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), q = new DataView(bin.buffer, bin.byteOffset + at), g = ({ 5126: 'getFloat32', 5125: 'getUint32', 5123: 'getUint16', 5122: 'getInt16', 5121: 'getUint8', 5120: 'getInt8' } as any)[a.componentType]; for (let k = 0; k < a.count; k++) for (let e = 0; e < c; e++) o[k * c + e] = (q as any)[g](k * st + e * z, true); return o; };
  if (drop) { const out = new Set(j.nodes.flatMap((q: any, i: number) => q.name?.startsWith(drop) ? [i] : [])); console.log('left out:', [...out].map(i => j.nodes[i as number].name).join(', ')); const map = new Map<number, number>(); let k = 0; j.nodes.forEach((_: any, i: number) => { if (!out.has(i)) map.set(i, k++); }); j.nodes = j.nodes.filter((_: any, i: number) => !out.has(i)); for (const s of [...j.scenes, ...j.nodes]) { const key = s.nodes ? 'nodes' : 'children'; if (s[key]) s[key] = s[key].filter((i: number) => !out.has(i)).map((i: number) => map.get(i)); } }
  const chunks: Buffer[] = [], views: any[] = [], accs: any[] = []; let size = 0, plain = 0, seen = 0, used = 0;
  const put = (code: Uint8Array, count: number, stride: number, mode: string, filter: string | null, target: number): number => { const pad = (4 - code.length % 4) % 4; views.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: size, byteLength: code.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } }); chunks.push(Buffer.from(code), Buffer.alloc(pad)); size += code.length + pad; plain += count * stride + (4 - count * stride % 4) % 4; return views.length - 1; };
  const kept = new Set<number>(); for (const q of j.nodes) if (q.mesh !== undefined) kept.add(q.mesh); const meshMap = new Map([...kept].sort((a, b2) => a - b2).map((m, i) => [m, i])); for (const q of j.nodes) if (q.mesh !== undefined) q.mesh = meshMap.get(q.mesh); j.meshes = j.meshes.filter((_: any, i: number) => kept.has(i));
  for (const m of j.meshes) for (const p of m.primitives) {
    const index = Uint32Array.from(read(p.indices)), names = Object.keys(p.attributes), count = j.accessors[p.attributes.POSITION].count; seen += count; const [remap, unique] = E.reorderMesh(index, true, false); used += unique; // also puts the new numbers into `index`
    for (const k of names) {
      const a = j.accessors[p.attributes[k]], src = read(p.attributes[k]), c = N[a.type], T = A[a.componentType], z = T.BYTES_PER_ELEMENT, stride = Math.ceil(c * z / 4) * 4, wide = stride / z, o = new T(unique * wide); for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) for (let e = 0; e < c; e++) o[remap[i] * wide + e] = src[i * c + e];
      const raw = new Uint8Array(o.buffer), exp = a.componentType === 5126, coded = E.encodeVertexBuffer(exp ? E.encodeFilterExp(o as Float32Array, unique, stride, BITS[k] ?? 14, 'SharedComponent') : raw, unique, stride);
      accs.push({ bufferView: put(coded, unique, stride, 'ATTRIBUTES', exp ? 'EXPONENTIAL' : null, 34962), componentType: a.componentType, count: unique, type: a.type, ...(a.normalized ? { normalized: true } : {}), ...(a.min ? { min: a.min, max: a.max } : {}) }); p.attributes[k] = accs.length - 1;
    }
    const wide = unique > 65535 ? 4 : 2, coded = E.encodeIndexBuffer(new Uint8Array((wide === 4 ? index : Uint16Array.from(index)).buffer), index.length, wide); accs.push({ bufferView: put(coded, index.length, wide, 'TRIANGLES', null, 34963), componentType: wide === 4 ? 5125 : 5123, count: index.length, type: 'SCALAR' }); p.indices = accs.length - 1;
  }
  j.accessors = accs; j.bufferViews = views; j.buffers = [{ byteLength: size }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }]; j.extensionsUsed = [...new Set([...(j.extensionsUsed ?? []), 'EXT_meshopt_compression'])]; j.extensionsRequired = [...new Set([...(j.extensionsRequired ?? []), 'EXT_meshopt_compression'])];
  let text = JSON.stringify(j); while (Buffer.byteLength(text) % 4) text += ' '; const J = Buffer.from(text), body = Buffer.concat(chunks), head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + J.length + body.length, 8); head.writeUInt32LE(J.length, 12); head.write('JSON', 16); mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4);
  writeFileSync(f, Buffer.concat([head, J, mid, body])); console.log(`${f}: ${(b.length / 1e6).toFixed(2)} -> ${((28 + J.length + body.length) / 1e6).toFixed(2)} MB, points ${seen} -> ${used}`);
}
