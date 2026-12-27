/**
 * WebGL2 far-tree workload on the forest stage, without a renderer.
 * Run with node --import tsx tests/visual/foliage.ts from the repository root.
 * The previous path sent every six-triangle outline every frame. This counts
 * actual instances, dirty bytes after allocation, and CPU list-selection time.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { buildScatter, STRIDE, TREE_KINDS } from '../../src/game/scatter.ts';
import { Stage } from '../../src/game/stage.ts';
import { Cells } from '../../src/render/cells.ts';
import { allowCommands } from '../../src/render/herd.ts';

allowCommands(false);
const stage = new Stage(JSON.parse(readFileSync('public/assets/stage/stage.json', 'utf8')));
const scatter = buildScatter(stage), rows = scatter.trees.slice(), n = rows.length / STRIDE;
const meta = JSON.parse(readFileSync('public/assets/trees/imp.json', 'utf8'));
const dimensions = TREE_KINDS.map(k => meta[k] as { w: number; h: number; H: number });
for (let i = 0; i < n; i++) {
  rows[i * STRIDE + 7] = scatter.trees[i * STRIDE + 5];
  rows[i * STRIDE + 6] = i; // use the tint field to identify a row after culling
}
const lists = Array.from({ length: 8 }, (_, k) => {
  const slots = new Uint32Array(n);
  const cells = new Cells(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), rows,
    Math.sin(k * Math.PI / 4), Math.cos(k * Math.PI / 4),
    r => dimensions[rows[r + 7]].h, 64, Infinity, { near: 18, far: 6, from: 330 },
    (_, slot, row) => { slots[row] = slot; });
  const geo = cells.mesh.geometry as THREE.InstancedBufferGeometry;
  const data = (geo.getAttribute('ia') as THREE.InterleavedBufferAttribute).data;
  return { cells, slots, geo, data };
});
const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 4000), view = new THREE.Frustum(), vp = new THREE.Matrix4();
const box = new THREE.Box3(), present = new Uint8Array(n);
// Independent check against every tree's full, freely rotating rectangular card.
function verify({ geo, data, slots }: typeof lists[number]) {
  present.fill(0);
  let last = -1;
  for (let i = 0; i < geo.instanceCount; i++) {
    const row = data.array[i * STRIDE + 6];
    assert.ok(slots[row] > last, 'order changed');
    last = slots[row]; present[row] = 1;
    for (let j = 0; j < STRIDE; j++) assert.equal(data.array[i * STRIDE + j], rows[row * STRIDE + j]);
  }
  for (let i = 0; i < n; i++) {
    if (present[i]) continue;
    const r = i * STRIDE, x = rows[r], z = rows[r + 2], scale = rows[r + 3], d = dimensions[rows[r + 7]];
    const w = d.w * scale / 2, base = rows[r + 1] - d.H * scale * 0.02;
    box.min.set(x - w, base, z - w); box.max.set(x + w, base + d.h * scale, z + w);
    assert.ok(!view.intersectsBox(box), 'visible tree omitted');
  }
}
const triangles: number[] = [], bytes: number[] = [], micros: number[] = [];
for (let s = 40; s < stage.n - 50; s += 100 / 3.6 / 60) {
  const origin = stage.place(s, 0), aim = stage.place(s + 16, 0);
  camera.position.set(origin.x, origin.y + 2, origin.z); camera.lookAt(aim.x, aim.y + 1, aim.z);
  camera.updateMatrixWorld(true);
  view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const m = camera.matrixWorld.elements, selected = lists[Math.round(Math.atan2(-m[8], -m[10]) / (Math.PI / 4)) & 7];
  const { cells, data, geo } = selected;
  data.clearUpdateRanges();
  const t = performance.now();
  cells.look(view, camera.position);
  micros.push((performance.now() - t) * 1000);
  triangles.push(geo.instanceCount * geo.drawRange.count / 3);
  bytes.push(data.updateRanges.reduce((sum, r) => sum + r.count * 4, 0));
  if (triangles.length % 401 === 1) verify(selected);
}
function report(values: number[]) {
  values.sort((a, b) => a - b);
  const pct = (p: number) => values[Math.floor(values.length * p)];
  return { mean: values.reduce((a, b) => a + b) / values.length, median: pct(0.5), p95: pct(0.95), p99: pct(0.99) };
}
console.log({ samples: triangles.length, beforeTriangles: n * 6, triangles: report(triangles), dirtyBytes: report(bytes), cpuMicroseconds: report(micros) });
