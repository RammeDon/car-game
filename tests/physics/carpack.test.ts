import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARS } from '../../src/game/cars.ts';
import { unpack } from '../../src/render/carpack.ts';
import { BONE, FLAG, MATERIALS, OWN } from '../../src/render/carparts.ts';

/** C: the packed cars hold everything the game asks of them. */
describe.each(CARS.map(c => c.id))('packed car %s', async id => {
  const file = `public/assets/car/${id}.car`, b = readFileSync(file), p = await unpack(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), shape = JSON.parse(readFileSync(`public/assets/car/${id}.json`, 'utf8')), at = (i: number) => [0, 1, 2].map(k => p.lo[k] + p.pos[i * 4 + k] / 65535 * (p.hi[k] - p.lo[k]));
  it('C1 is at most 4 MB to download', () => expect(statSync(file).size).toBeLessThan(4e6));
  it('C2 has four equal wheels, and every point hangs on something that exists', () => {
    const n = new Array(BONE.count).fill(0); for (let i = 0; i < p.points; i++) n[p.info[i * 4 + 2]]++; for (let w = 0; w < 4; w++) { expect(n[BONE.spin + w]).toBe(n[BONE.spin]); expect(n[BONE.hub + w]).toBe(n[BONE.hub]); } expect(n[BONE.spin]).toBeGreaterThan(5000); for (const k of ['body', 'head', 'steer'] as const) expect(n[BONE[k]]).toBeGreaterThan(100); for (let a = 0; a < 6; a++) expect(n[BONE.arms + a]).toBeGreaterThan(50); expect(n.reduce((x, y) => x + y)).toBe(p.points);
  });
  it('C3 knows all its materials', () => { expect(p.own.length).toBeLessThanOrEqual(OWN); for (const m of p.own) expect(shape.materials[m]).toBeDefined(); let top = 0; for (let i = 0; i < p.points; i++) top = Math.max(top, p.info[i * 4 + 1]); expect(top).toBeLessThan(MATERIALS.length + p.own.length * 2); });
  it('C4 has whole triangles that only use points of their own list', () => { for (const l of Object.values(p.lists)) { expect(l.length % 3).toBe(0); expect(l.length).toBeGreaterThan(1000); let top = 0; for (const i of l) top = Math.max(top, i); expect(top).toBeLessThan(p.points); } for (const i of p.lists.shadow) if (!(p.info[i * 4 + 3] & FLAG.shadow)) throw new Error('a point without shadow in the shadow'); });
  it('C5 is as large as its data say, and its brake lamps sit at the tail on both sides', () => {
    let hi = -9, lo = 9, wide = 0; for (let i = 0; i < p.points; i++) if (p.info[i * 4 + 1] === 0) { const [x, , z] = at(i); hi = Math.max(hi, z); lo = Math.min(lo, z); wide = Math.max(wide, Math.abs(x)); } expect(hi - lo).toBeGreaterThan(shape.length - 0.35); expect(hi - lo).toBeLessThan(shape.length + 0.25); expect(wide * 2).toBeGreaterThan(shape.width - 0.3);
    expect(p.lamps.length).toBeGreaterThanOrEqual(2); expect(p.lamps.length % 2).toBe(0); for (const l of p.lamps) expect(l[2]).toBeLessThan(shape.arches.rear); expect(p.lamps.reduce((a, l) => a + l[0], 0)).toBeCloseTo(0, 1);
  });
  it('C6 the livery keeps its sharpness: paint uses the whole range of its coordinates', () => { let a = 65535, b2 = 0; for (let i = 0; i < p.points; i++) if (p.info[i * 4 + 1] === 0) { a = Math.min(a, p.tex[i * 2]); b2 = Math.max(b2, p.tex[i * 2]); } expect(b2 - a).toBeGreaterThan(65535 * 0.7); });
});
