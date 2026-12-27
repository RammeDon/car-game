/** Preserve the production shells' carefully baked occlusion when reworking the body.
 * The Blender script looks up these coordinates before it stretches the panels. */
import { readFileSync, writeFileSync } from 'node:fs';
import { unpack } from '../../../src/render/carpack.ts';
import builds from '../../../src/physics/street.json';
for (const { shell } of Object.values(builds)) {
  const id = 'car' + shell, data = readFileSync('public/assets/car/' + id + '.car');
  const p = await unpack(id, Uint8Array.from(data).buffer);
  const a = new Float32Array(p.points * 4);
  for (let i = 0; i < p.points; i++) {
    for (let j = 0; j < 3; j++) a[4*i+j] = p.lo[j] + p.pos[4*i+j] / 65535 * (p.hi[j] - p.lo[j]);
    a[4*i+3] = p.info[4*i] / 255;
  }
  writeFileSync('.cache/street/' + shell + '.ao', a);
}
