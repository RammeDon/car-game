import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARS } from '../../src/game/cars.ts';
import { unpack } from '../../src/render/carpack.ts';
import { MATERIALS } from '../../src/render/carparts.ts';
import { glassAt } from '../../src/render/mirrorglass.ts';

/** M: the picture for the mirrors is only drawn where some glass can show it. */
describe.each(CARS.map(c => c.id))('mirrors of %s', async id => {
  const b = readFileSync(`public/assets/car/${id}.car`), p = await unpack(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), glass = MATERIALS.indexOf('mirror');
  it('M1 every point of the glasses finds its place in the picture', () => { let n = 0; for (let i = 0; i < p.points; i++) if (p.info[i * 4 + 1] === glass) { const [x, y] = [0, 1].map(k => p.lo[k] + p.pos[i * 4 + k] / 65535 * (p.hi[k] - p.lo[k])), [u, v] = glassAt(x, y); n++; expect(u).toBeGreaterThan(0.01); expect(u).toBeLessThan(0.99); expect(v).toBeGreaterThan(0.01); expect(v).toBeLessThan(0.99); } expect(n).toBeGreaterThan(10); });
});
