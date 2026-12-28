import { BufferAttribute, BufferGeometry } from 'three/webgpu';
import { Fitting, outlets } from '../../src/render/bodykit.ts';
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_CARS, carOf } from '../../src/game/cars.ts';
import { usualCar } from '../../src/game/setups.ts';
import { unpack } from '../../src/render/carpack.ts';
import { BONE, FLAG, MATERIALS, OWN, TITANIUM } from '../../src/render/carparts.ts';

/** C: the packed cars hold everything the game asks of them. */
describe.each(ALL_CARS.map(c => c.id))('packed car %s', async id => {
  const file = `public/assets/car/${id}.car`, b = readFileSync(file), p = await unpack(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), shape = JSON.parse(readFileSync(`public/assets/car/${id}.json`, 'utf8')), at = (i: number) => [0, 1, 2].map(k => p.lo[k] + p.pos[i * 4 + k] / 65535 * (p.hi[k] - p.lo[k]));
  it('C1 is at most 4 MB to download', () => expect(statSync(file).size).toBeLessThan(4e6));
  it('C2 has four equal wheels, and every point hangs on something that exists', () => {
    const n = new Array(BONE.count).fill(0); for (let i = 0; i < p.points; i++) n[p.info[i * 4 + 2]]++; for (let w = 0; w < 4; w++) { expect(n[BONE.spin + w]).toBe(n[BONE.spin]); expect(n[BONE.hub + w]).toBe(n[BONE.hub]); } expect(n[BONE.spin]).toBeGreaterThan(5000); for (const k of ['body', 'head'] as const) expect(n[BONE[k]]).toBeGreaterThan(100); for (let bone = BONE.steer; bone < BONE.spin; bone++) expect(n[bone]).toBe(0); expect(n.reduce((x, y) => x + y)).toBe(p.points);
  });
  it('uses a static window silhouette without cockpit instrumentation at every distance', () => {
    const screens = [MATERIALS.indexOf('gauge'), MATERIALS.indexOf('trip'), MATERIALS.indexOf('mirror')];
    let detail = 0;
    for (let i = 0; i < p.points; i++) {
      if (!(p.info[4 * i + 3] & FLAG.inside)) continue;
      if (screens.includes(p.info[4 * i + 1])) throw Error('Interior display or rearview mirror in ' + id);
      detail++;
    }
    expect(detail).toBeLessThan(20000);
    const count = (list: Uint32Array) => {
      let n = 0;
      for (let i = 0; i < list.length; i += 3) if (p.info[list[i] * 4 + 3] & FLAG.inside) n++;
      return n;
    };
    expect(count(p.lists.front)).toBe(count(p.lists.front2));
    expect(count(p.lists.both)).toBe(count(p.lists.both2));
    expect(count(p.lists.shadow)).toBe(0);
  });
  it('C3 knows all its materials', () => { expect(p.own.length).toBeLessThanOrEqual(OWN); for (const m of p.own) expect(shape.materials[m]).toBeDefined(); let top = 0; for (let i = 0; i < p.points; i++) top = Math.max(top, p.info[i * 4 + 1]); expect(top).toBeLessThan(MATERIALS.length + p.own.length * 2); });
  it('C4 has whole triangles that only use points of their own list', () => { for (const l of Object.values(p.lists)) { expect(l.length % 3).toBe(0); expect(l.length).toBeGreaterThan(1000); let top = 0; for (const i of l) top = Math.max(top, i); expect(top).toBeLessThan(p.points); } for (const i of p.lists.shadow) if (!(p.info[i * 4 + 3] & FLAG.shadow)) throw new Error('a point without shadow in the shadow'); });
  it('C5 is as large as its data say, and its brake lamps sit at the tail on both sides', () => {
    let hi = -9, lo = 9, wide = 0; for (let i = 0; i < p.points; i++) if (p.info[i * 4 + 1] === 0) { const [x, , z] = at(i); hi = Math.max(hi, z); lo = Math.min(lo, z); wide = Math.max(wide, Math.abs(x)); } expect(hi - lo).toBeGreaterThan(shape.length - 0.35); expect(hi - lo).toBeLessThan(shape.length + 0.25); expect(wide * 2).toBeGreaterThan(shape.width - 0.3);
    expect(p.lamps.length).toBeGreaterThanOrEqual(2); expect(p.lamps.length % 2).toBe(0); for (const l of p.lamps) expect(l[2]).toBeLessThan(shape.arches.rear); expect(p.lamps.reduce((a, l) => a + l[0], 0)).toBeCloseTo(0, 1);
  });
  it('C6 the livery keeps its sharpness: paint uses the whole range of its coordinates', () => { let a = 65535, b2 = 0; for (let i = 0; i < p.points; i++) if (p.info[i * 4 + 1] === 0) { a = Math.min(a, p.tex[i * 2]); b2 = Math.max(b2, p.tex[i * 2]); } expect(b2 - a).toBeGreaterThan(65535 * 0.7); });
  if (carOf(id).street) it('C7 fits factory wheels and keeps track parts optional', () => {
    const front = new BufferGeometry();
    front.setAttribute('position', new BufferAttribute(p.pos, 4, true));
    front.setAttribute('info', new BufferAttribute(p.info, 4, true));
    const fit = new Fitting({ shape, pack: p, front });
    const stock = fit.make({});
    const kit = fit.make({ front: 2, rear: 2, skirts: 2, spoiler: 2, rims: 2, exhaust: 2 });
    const stockBones = new Set<number>();
    for (const i of stock.index!.array) stockBones.add(stock.attributes.info.array[4*i+2]);
    expect(stockBones).toEqual(new Set([0,1,2,3].map(i=>BONE.spin+i)));
    expect(stock.attributes.info.count).toBeGreaterThan(2000);
    const carbon = MATERIALS.indexOf('carbon');
    let lip = 0, diffuser = 0, titanium = 0;
    const skirts = [0, 0], wing = [0, 0];
    for (const i of kit.index!.array) {
      const m = kit.attributes.info.array[i*4+1];
      if (m === TITANIUM) titanium++;
      if (m !== carbon || kit.attributes.info.array[i*4+2] !== BONE.body) continue;
      const [x,y,z] = [0,1,2].map(k => p.lo[k]+kit.attributes.position.array[i*4+k]*(p.hi[k]-p.lo[k]));
      const side = x > 0 ? 1 : 0;
      if (y < .25) {
        if (z > shape.arches.front + .4) lip++;
        if (z < shape.arches.rear - .3) diffuser++;
        if (Math.abs(z) < shape.arches.front && Math.abs(x) > shape.width*.4) skirts[side]++;
      }
      if (z < -.95 && y > .93 && Math.abs(x) > .55) wing[side]++;
    }
    expect(lip).toBeGreaterThan(100);
    expect(diffuser).toBeGreaterThan(100);
    for (const n of [...skirts, ...wing, titanium]) expect(n).toBeGreaterThan(10);
    const twins = outlets(shape.tailpipes, true);
    expect(twins.length).toBe(outlets(shape.tailpipes, false).length*2);
    for (let i=1;i<twins.length;i++) expect(twins[i].x-twins[i-1].x).toBeGreaterThan(twins[i].width+twins[i-1].width);
    stock.dispose(); kit.dispose(); front.dispose();
  });
  if (carOf(id).street) it('C8 uses plain sidewalls and separates the turning rotor from its fixed caliper', () => {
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
      if (bone === BONE.body && material === MATERIALS.indexOf('black_plastic') && at(i)[1] < 0.3) {
        if (shade < 95) dark++;
        if (shade > 185) bright++;
      }
    }
    expect(markings).toBe(0);
    for (const m of ['disc', 'tyre']) expect(wheel.has(MATERIALS.indexOf(m)), m).toBe(true);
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
  if (id === 'car70') it('keeps the Hibiki’s four separate projectors lit through both distance changes', () => {
    const light = MATERIALS.indexOf('emit_head');
    for (const list of [p.lists.both, p.lists.both1, p.lists.both2]) {
      const row = Array.from(new Set(list)).filter(i => p.info[i * 4 + 1] === light)
        .map(i => at(i)[0]).sort((a, b) => a - b);
      const gaps = row.filter((x, i) => i > 0 && x - row[i - 1] > 0.075);
      expect(gaps).toHaveLength(3);
      expect(row[0]).toBeLessThan(-0.55);
      expect(row.at(-1)).toBeGreaterThan(0.55);
    }
  });

  if (['car75', 'car76', 'car84', 'car87', 'car88'].includes(id)) it('keeps both halves of the high brake lamp active on the stock tail', () => {
    const stop = MATERIALS.indexOf('emit_brake');
    for (const list of [p.lists.both, p.lists.both1, p.lists.both2]) {
      const halves = new Set<number>();
      for (const i of list) {
        if (p.info[i * 4 + 1] !== stop) continue;
        const [x, y, z] = at(i);
        if (Math.abs(x) < 0.2 && y > 0.9 && z < shape.arches.rear) halves.add(Math.sign(x));
      }
      expect(halves).toEqual(new Set([-1, 1]));
    }
  });

  if (['car73', 'car76', 'car86'].includes(id)) it('C11 keeps both lamp buckets, glass and lids on the shaft at every detail level', () => {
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
  if (carOf(id).street) it.each(['emit_head', 'emit_tail', 'emit_brake'] as const)('leaves both %s assemblies visible through the lenses', lamp => {
    // Orthographic depth at 2 mm per pixel. A lamp can have the correct
    // position but still be hidden behind its bezel. Include the raised
    // pop-up buckets and both opaque lists, omitting only transparent glass.
    const direction = lamp === 'emit_head' ? 1 : -1;
    const source = MATERIALS.indexOf(lamp);
    const width = 1000, height = 650;
    const lit = new Float32Array(width * height), solid = new Float32Array(width * height);
    for (const list of [p.lists.front, p.lists.both]) {
      for (let j = 0; j < list.length; j += 3) {
        const i = list[j];
        const bone = p.info[i * 4 + 2];
        if (bone !== BONE.body && bone !== BONE.popups) continue;
        const [ax, ay, az] = at(i);
        if (direction * az < 1.15) continue;
        const [bx, by, bz] = at(list[j + 1]), [cx, cy, cz] = at(list[j + 2]);
        const bottom = Math.max(0, Math.ceil(Math.min(ay, by, cy) * 500) - 50);
        const top = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) * 500) - 50);
        if (bottom > top) continue;
        const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(det) < 1e-10) continue;
        const target = p.info[i * 4 + 1] === source ? lit : solid;
        const start = Math.max(0, Math.ceil(Math.min(ax, bx, cx) * 500) + 500);
        const end = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) * 500) + 500);
        for (let y = bottom; y <= top; y++) for (let x = start; x <= end; x++) {
          const dx = (x - 500) / 500 - ax, dy = (y + 50) / 500 - ay;
          const u = (dx * (cy - ay) - dy * (cx - ax)) / det;
          const v = (dy * (bx - ax) - dx * (by - ay)) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const depth = direction * (az + u * (bz - az) + v * (cz - az)), pixel = y * width + x;
          target[pixel] = Math.max(target[pixel], depth);
        }
      }
    }
    const total = [0, 0], visible = [0, 0];
    for (let i = 0; i < lit.length; i++) if (lit[i]) {
      const side = i % width < width / 2 ? 0 : 1;
      total[side]++;
      if (lit[i] > solid[i]) visible[side]++;
    }
    for (let i = 0; i < 2; i++) {
      expect(total[i]).toBeGreaterThan(100);
      expect(visible[i] / total[i]).toBeGreaterThan(0.85);
    }
  });

  if (carOf(id).street) it('keeps the struts inside the wheelhouses at full compression', () => {
    const radius = shape.tyreRadius;
    let top = -Infinity;
    for (let i = 0; i < p.points; i++) {
      if (p.info[i * 4 + 2] !== BONE.hub) continue;
      top = Math.max(top, at(i)[1]);
    }
    // Both the tyre and upright travel with the hub. A strut shorter
    // than the tyre crown cannot emerge above it as the wheel travels.
    expect(top).toBeLessThan(radius);
  });

  if (carOf(id).street) it('has no collapsed full-detail body triangles after quantisation', () => {
    const pos = p.pos;
    for (const list of [p.lists.front, p.lists.both, p.lists.glass]) {
      for (let j = 0; j < list.length; j += 3) {
        const a = list[j] * 4, b = list[j + 1] * 4, c = list[j + 2] * 4;
        if (p.info[a + 2] !== BONE.body) continue;
        const x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2];
        const u = pos[c] - pos[a], v = pos[c + 1] - pos[a + 1], w = pos[c + 2] - pos[a + 2];
        if (y * w === z * v && z * u === x * w && x * v === y * u) {
          throw new Error(`${id} has a zero-area triangle at vertex ${list[j]}`);
        }
      }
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
