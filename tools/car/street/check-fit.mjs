// From the project root: node --import tsx tools/car/street/check-fit.mjs
// Each packed model is tested independently of DOM, graphics API and garage.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { BufferAttribute, BufferGeometry } from 'three/webgpu';
import { unpack } from '../../../src/render/carpack.ts';
import { Fitting, outlets } from '../../../src/render/bodykit.ts';
import { FACTORY } from '../../../src/render/stock.ts';
import { BONE, MATERIALS } from '../../../src/render/carparts.ts';

const ids = Object.keys(JSON.parse(readFileSync('src/physics/street.json', 'utf8')));
assert.deepEqual(Object.keys(FACTORY).sort(), ids.sort());
for (const id of ids) {
  const base = 'public/assets/car/' + id;
  const shape = JSON.parse(readFileSync(base + '.json', 'utf8'));
  const pack = await unpack(id, Uint8Array.from(readFileSync(base + '.car')).buffer);
  const front = new BufferGeometry();
  front.setAttribute('position', new BufferAttribute(pack.pos, 4, true));
  front.setAttribute('info', new BufferAttribute(pack.info, 4, true));
  const [, start, end] = FACTORY[id];
  const coord = (i,k) => pack.lo[k] + (pack.hi[k]-pack.lo[k])*pack.pos[4*i+k]/65535;
  for (let i=start;i<end;i++) {
    assert.ok(coord(i,1)>.55 && coord(i,2)<-.92, id+' wing range no longer matches its shell');
  }
  for (const [name, list] of Object.entries(pack.lists)) {
    assert.ok(list.length && list.length % 3 === 0, id+' '+name);
    assert.ok(list.every(i => i<pack.points && (i<start || i>=end ||
      id==='car76' && ['emit_brake','lens_red'].includes(MATERIALS[pack.info[i*4+1]]))), id+' '+name+' indices');
  }
  assert.ok(pack.lamps.length>=2,id+' rear lamps');
  const fit = new Fitting({ shape, pack, front });
  const chrome = outlets(shape.tailpipes, false);
  const twins = outlets(shape.tailpipes, true);
  assert.equal(twins.length, 2 * chrome.length);
  for (const bank of [chrome, twins]) for (let i=1;i<bank.length;i++)
    assert.ok(bank[i].x-bank[i-1].x>bank[i].width+bank[i-1].width,id+' outlet separation');
  for (const rims of [0,1,2,3,4]) {
    const k = Math.min(rims,3);
    const kit = fit.make({rims, front:k, rear:k, hood:k, roof:k, spoiler:k, skirts:k, exhaust:k, arches:Math.min(k,2)});
    const {position, normal, info} = kit.attributes;
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), id+' finite vertices');
    assert.ok(kit.index.array.every(i=>i<position.count),id+' valid kit indices');
    const wheels = new Set();
    for(let i=0;i<position.count;i++) {
      const bone = info.array[4*i+2];
      if (bone) wheels.add(bone);
      else {
        const height = position.getY(i)*(pack.hi[1]-pack.lo[1])+pack.lo[1];
        assert.ok(height>.01 && height<shape.height+.5,id+' kit height '+height);
      }
    }
    assert.deepEqual([...wheels], [0,1,2,3].map(i=>i+BONE.spin));
    kit.dispose();
  }
  front.dispose();
  console.log(id, 'OK');
}
