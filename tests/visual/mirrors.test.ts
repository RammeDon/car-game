import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_CARS } from '../../src/game/cars.ts';
import { unpack } from '../../src/render/carpack.ts';
import { FLAG, MATERIALS } from '../../src/render/carparts.ts';

/** Both side mirrors should still reflect the environment. */
describe.each(ALL_CARS.map(c => c.id))('mirrors of %s', async id => {
  const b = readFileSync(`public/assets/car/${id}.car`), p = await unpack(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), glass = MATERIALS.indexOf('mirror');
  it('keeps the exterior mirrors on both sides without an interior rearview mirror', () => {
    const sides = new Set<number>();
    for (let i = 0; i < p.points; i++) {
      if (p.info[i * 4 + 1] !== glass) continue;
      const x = p.lo[0] + p.pos[i * 4] / 65535 * (p.hi[0] - p.lo[0]);
      if ((p.info[i * 4 + 3] & FLAG.inside) || Math.abs(x) < 0.45) throw Error('Interior mirror on ' + id);
      sides.add(Math.sign(x));
    }
    expect(sides).toEqual(new Set([-1, 1]));
  });
});
