import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_CARS, carOf } from '../../src/game/cars.ts';
import { usualCar } from '../../src/game/setups.ts';
import { unpack } from '../../src/render/carpack.ts';
import { BONE, FLAG, MATERIALS, OWN } from '../../src/render/carparts.ts';

/** C: the packed cars hold everything the game asks of them. */
describe.each(ALL_CARS.map(c => c.id))('packed car %s', async id => {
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
  if (carOf(id).street) it('C7 has alloy rims, a low splitter, two sill extensions, a diffuser and a full-span spoiler', () => {
    // Measure the delivered geometry, so a missing mesh cannot pass on the
    // strength of a material name or a downforce figure in the setup.
    const rim = MATERIALS.length + p.own.indexOf('street_alloy') * 2 + 1, carbon = MATERIALS.indexOf('carbon');
    let rims = 0, lip = 0, diffuser = 0;
    const skirts = [0, 0], wing = [0, 0];
    for (let i = 0; i < p.points; i++) {
      const m = p.info[i * 4 + 1], bone = p.info[i * 4 + 2];
      if (bone === BONE.spin && m === rim) rims++;
      if (bone !== BONE.body) continue;
      const [x, y, z] = at(i), side = x > 0 ? 1 : 0;
      if (m === carbon && y < 0.16) {
        if (z > shape.arches.front + 0.4) lip++;
        if (z < shape.arches.rear - 0.3) diffuser++;
        if (Math.abs(z) < shape.arches.front && Math.abs(x) > shape.width * 0.44) skirts[side]++;
      }
      if (z < shape.arches.rear - 0.16 && y > shape.heightWing - 0.06 && Math.abs(x) > 0.55) wing[side]++;
    }
    expect(rims).toBeGreaterThan(500);
    expect(lip).toBeGreaterThan(100);
    expect(diffuser).toBeGreaterThan(4);
    for (const n of [...skirts, ...wing]) expect(n).toBeGreaterThan(10);
  });
  if (carOf(id).street) it('C8 keeps the tyre lettering, rotor and fixed caliper on their own assemblies', () => {
    expect(shape.streetTread).toBe(true);
    expect(p.own).toContain('sidewall_ink');
    const ink = MATERIALS.length + p.own.indexOf('sidewall_ink') * 2 + 1;
    const wheel = new Set<number>(), upright = new Set<number>();
    let markings = 0, dark = 0, bright = 0;
    for (let i = 0; i < p.points; i++) {
      const shade = p.info[i * 4], material = p.info[i * 4 + 1], bone = p.info[i * 4 + 2];
      if (bone === BONE.spin) wheel.add(material);
      if (bone === BONE.hub) upright.add(material);
      if (material === ink && bone === BONE.spin) {
        const [x, y, z] = at(i);
        const radius = Math.hypot(y, z);
        if (Math.abs(x) > shape.tyreWidth * 0.44 && radius > shape.tyreRadius * 0.7 && radius < shape.tyreRadius) markings++;
      }
      if (bone === BONE.body && material === MATERIALS.indexOf('carbon') && at(i)[1] < 0.3) {
        if (shade < 95) dark++;
        if (shade > 185) bright++;
      }
    }
    expect(markings).toBeGreaterThan(100);
    for (const m of ['disc', 'tyre', 'chrome', 'steel']) expect(wheel.has(MATERIALS.indexOf(m)), m).toBe(true);
    expect(upright.has(MATERIALS.indexOf('disc'))).toBe(false);
    expect(upright.has(MATERIALS.indexOf('red')) || upright.has(MATERIALS.indexOf('yellow'))).toBe(true);
    // Both contact shadows and exposed edges must survive the kit bake.
    expect(Math.min(dark, bright)).toBeGreaterThan(10);
  });
  if (carOf(id).street) it('C9 ships a complete 4K paint atlas with a material mask', () => {
    const paint = readFileSync(`public/assets/car/${id}.webp`);
    // The WebP extended header stores the alpha flag and both dimensions minus one.
    expect(paint.toString('ascii', 8, 16)).toBe('WEBPVP8X');
    expect(paint.readUInt32LE(4) + 8).toBe(paint.length);
    expect(paint[20] & 0x10).toBeTruthy();
    expect([paint.readUIntLE(24, 3) + 1, paint.readUIntLE(27, 3) + 1]).toEqual([4096, 4096]);
  });
  if (carOf(id).street) it('C10 gives the helmet and suit patches separate, legible regions', () => {
    const material = MATERIALS.indexOf('helmet');
    const helmet = { left: 4096, right: 0, bottom: 0 }, suit = { left: 4096, right: 0, top: 4096 };
    for (let i = 0; i < p.points; i++) {
      if (p.info[i * 4 + 1] !== material) continue;
      const u = p.tex[i * 2] * 4096 / 65535, v = p.tex[i * 2 + 1] * 4096 / 65535;
      const part = p.info[i * 4 + 2] === BONE.head ? helmet : suit;
      part.left = Math.min(part.left, u);
      part.right = Math.max(part.right, u);
      if ('bottom' in part) part.bottom = Math.max(part.bottom, v);
      else part.top = Math.min(part.top, v);
    }
    expect(helmet.right - helmet.left).toBeGreaterThan(540);
    expect(suit.right - suit.left).toBeGreaterThan(540);
    expect(suit.top - helmet.bottom).toBeGreaterThan(8);
  });
  if (id === 'car86') it('C11 keeps both lamp buckets, glass and lids on the shaft at every detail level', () => {
    const { at: [, y0, z0], close } = shape.popups;
    const lamps = [0, 0], glass = [0, 0], lids = [0, 0];
    let span = 0;
    for (let i = 0; i < p.points; i++) {
      if (p.info[i * 4 + 2] !== BONE.popups) continue;
      const [x, y, z] = at(i), side = x < 0 ? 0 : 1;
      const material = MATERIALS[p.info[i * 4 + 1]];
      if (material === 'emit_head') lamps[side]++;
      if (material === 'lens') glass[side]++;
      if (material === 'paint') {
        lids[side]++;
        const low = y0 + Math.cos(close) * (y - y0) - Math.sin(close) * (z - z0);
        span = Math.max(span, y - low);
      }
    }
    expect(Math.min(...lamps, ...glass, ...lids)).toBeGreaterThan(3);
    expect(span).toBeGreaterThan(0.10);
    expect(span).toBeLessThan(0.25);
    for (const mesh of [p.lists.front, p.lists.front1, p.lists.front2, p.lists.shadow]) {
      expect(mesh.some(i => p.info[i * 4 + 2] === BONE.popups)).toBe(true);
    }
  });
  if (carOf(id).street) it('C12 fits all four tyres beneath the arches and keeps the side glass in proportion', () => {
    const drop = -(usualCar(carOf(id).physics, 'tarmac').vehicle.ride ?? 0);
    const roof = shape.height - drop;
    const arches = Array(4).fill(Infinity);
    let bottom = Infinity, top = -Infinity;
    for (let i = 0; i < p.points; i++) {
      if (p.info[i * 4 + 2] !== BONE.body) continue;
      const material = MATERIALS[p.info[i * 4 + 1]];
      if (material !== 'paint' && material !== 'glass') continue;
      const [x, y, z] = at(i);
      if (material === 'glass' && Math.abs(x) > 0.52) {
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
      }
      if (material !== 'paint' || Math.abs(x) < shape.width * 0.38 || y - drop < 0.48) continue;
      if (Math.abs(Math.abs(z) - shape.wheelbase / 2) > 0.10) continue;
      const corner = (z > 0 ? 0 : 2) + (x > 0 ? 0 : 1);
      arches[corner] = Math.min(arches[corner], y - drop);
    }
    for (const height of arches) {
      expect(height - 2 * shape.tyreRadius).toBeGreaterThan(0.008);
      expect(height - 2 * shape.tyreRadius).toBeLessThan(0.055);
    }
    expect((top - bottom) / roof).toBeGreaterThan(0.20);
    expect((top - bottom) / roof).toBeLessThan(0.32);
  });
});
