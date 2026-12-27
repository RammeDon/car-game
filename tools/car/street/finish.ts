/** Remove the old lamp pod, wing and roof scoop shadows from the projected
 * shell AO. The cabin, wheels, intake wells and underside keep their full
 * contact shadows. Run after pack.ts so LOD preserves the small creases. */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { MATERIALS } from '../../../src/render/carparts.ts';
import builds from '../../../src/physics/street.json';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(builds)) {
  const path = 'public/assets/car/' + id + '.car';
  const file = readFileSync(path), base = file.readUInt32LE(4) + 8;
  const h = JSON.parse(file.subarray(8, base).toString('utf8'));
  const v = new Uint8Array(h.points * h.stride), view = new DataView(v.buffer);
  const end = base + h.sizes[0];
  MeshoptDecoder.decodeVertexBuffer(v, h.points, h.stride, file.subarray(base, end));
  for (let j = 0; j < v.length; j += h.stride) {
    if (v[j + 17] !== MATERIALS.indexOf('paint')) continue;
    const y = h.lo[1] + view.getUint16(j + 2, true) / 65535 * (h.hi[1] - h.lo[1]);
    v[j + 16] = Math.max(v[j + 16], Math.min(244, Math.round(132 + y * 152)));
  }
  const vertices = MeshoptEncoder.encodeVertexBuffer(v, h.points, h.stride);
  h.sizes[0] = vertices.length;
  const meta = Buffer.from(JSON.stringify(h)), top = file.subarray(0, 8);
  top.writeUInt32LE(meta.length, 4);
  writeFileSync(path, Buffer.concat([top, meta, vertices, file.subarray(end)]));
}
