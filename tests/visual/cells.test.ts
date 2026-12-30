import { afterEach, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { Cells } from '../../src/render/cells.ts';
import { allowCommands } from '../../src/render/herd.ts';
import { Vegetation } from '../../src/render/vegetation.ts';
import { setWorld } from '../../src/render/shared.ts';

afterEach(() => allowCommands(false));

const frustum = (camera: THREE.PerspectiveCamera) => {
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  return new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
};

function grove() {
  const rows = new Float32Array([
    0, 0, 90, 1, 1, 0, 0.1, 0, // behind
    0, 0, -160, 1.5, 1, 0, 0.2, 1, // far ahead
    0, 0, -50, 1, 1, 0, 0.3, 2, // near
    150, 0, -80, 1, 1, 0, 0.4, 3, // visible after a turn
    51, 0, -50, 1, 1, 0, 0.5, 4, // pivot outside, crown in frame
  ]);
  const slots: number[] = [];
  const cells = new Cells(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), rows, 0, -1,
    () => 10, 16, Infinity, { near: 18, far: 6, from: 100 }, (_, slot, row) => { slots[row] = slot; });
  const geo = cells.mesh.geometry as THREE.InstancedBufferGeometry;
  const data = (geo.getAttribute('ia') as THREE.InterleavedBufferAttribute).data;
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 500);
  const look = () => {
    cells.look(frustum(camera), camera.position);
    return Array.from({ length: geo.instanceCount }, (_, i) => data.array[i * 8 + 7]);
  };
  return { cells, rows, slots, geo, data, camera, look };
}

it('packs WebGL2 rows in the original order, keeps edge crowns and refreshes after turns and zooms', () => {
  const { cells, slots, geo, data, camera, look } = grove();
  expect(look()).toEqual([2, 4, 1].sort((a, b) => slots[a] - slots[b]));
  expect(geo.drawRange).toEqual({ start: 0, count: 18 });
  expect(cells.shown).toBe(3);
  data.clearUpdateRanges();
  const version = data.version;
  camera.position.x += 0.05; look();
  expect(data.version).toBe(version);
  camera.lookAt(0, 0, 100);
  expect(look()).toEqual([0]);
  camera.lookAt(150, 0, -80);
  expect(look()).toContain(3);
  camera.lookAt(0, 0, -100); camera.fov = 10;
  expect(look()).toEqual([2, 1]);
  // No draws in between, so previous edits must still get uploaded.
  expect(data.updateRanges).toHaveLength(1);
  camera.position.set(0, 0, -300);
  expect(look()).toEqual([]);
  camera.position.set(0, 0, 0);
  expect(look()).toEqual([2, 1]);
});

it('tracks felling and regrowth across repacks without modifying the source of the falling model', () => {
  const { rows, cells, slots, data, camera, look } = grove();
  const scale = (id: number) => data.array[look().indexOf(id) * 8 + 3];
  expect(scale(1)).toBe(1.5);
  data.clearUpdateRanges();
  cells.hide(slots[1], 0);
  expect(scale(1)).toBe(0);
  expect(data.updateRanges).toEqual([{ start: 19, count: 1 }]);
  expect(rows[11]).toBe(1.5);
  camera.fov = 10;
  expect(scale(1)).toBe(0);
  camera.lookAt(0, 0, 100);
  expect(look()).toEqual([0]);
  cells.hide(slots[1], 1.5);
  camera.lookAt(0, 0, -100);
  expect(scale(1)).toBe(1.5);
});

it('keeps WebGPU instance buffers static through culling and includes both index ranges', () => {
  allowCommands(true);
  const { cells, data, camera } = grove();
  cells.look(frustum(camera), camera.position);
  const draw = cells.mesh as unknown as { _mergedDrawCounts: Int32Array; _mergedDrawCount: number };
  const counts = [...draw._mergedDrawCounts.slice(0, draw._mergedDrawCount)];
  expect(counts).toContain(18);
  expect(counts).toContain(6);
  expect(data.version).toBe(0);
});

it('keeps the same meadow variants on both backends and releases the WebGPU staging copy', () => {
  const plants = new Float32Array([0, 3, 0, 4, 12, 1].flatMap((kind, i) => [i, 1, 0, 1, 0, kind, 0.5, 0]));
  const zero = new THREE.Vector3();
  setWorld({ scatter: { plants, plantStart: [0, 6], trees: new Float32Array(), sky: new Uint8Array(1) } } as unknown as Parameters<typeof setWorld>[0], {
    sun: zero, haze: new THREE.Color(), zenith: new THREE.Color(), glow: new THREE.Color(), matt: Array(9).fill(zero),
  } as unknown as Parameters<typeof setWorld>[1]);
  const plant = (webgpu: boolean) => {
    allowCommands(webgpu);
    const v = new Vegetation();
    v.plant();
    return v as unknown as { meadow: Cells; cardRows: Float32Array };
  };
  const old = plant(false), gpu = plant(true);
  expect(old.cardRows.length).toBe(plants.length);
  expect(gpu.cardRows.length).toBe(8);
  const field = gpu.meadow.mesh.geometry;
  const a = field.getAttribute('ia') as THREE.InterleavedBufferAttribute;
  expect(a.count).toBe(4);
  for (const i of [0, 1, 3, 5]) {
    const row = Array.from({ length: a.count }, (_, k) => a.getX(k)).indexOf(i);
    expect(a.data.array.slice(row * 8, row * 8 + 8)).toEqual(old.cardRows.slice(i * 8, i * 8 + 8));
  }
});

it('alternates cropped rear and forward views without stale rows after a camera cut', () => {
  const { cells, slots, camera, look } = grove();
  camera.fov = 58;
  for (let frame = 0; frame < 5; frame++) {
    camera.lookAt(0, 0, 90);
    camera.setViewOffset(640, 360, 40, 100, 560, 160);
    expect(look()).toEqual([0]);
    if (frame === 2) cells.hide(slots[2], 0);
    camera.clearViewOffset();
    camera.fov = 30;
    camera.lookAt(0, 0, -100);
    expect(look()).toEqual([2, 1]);
    expect(cells.mesh.geometry.getAttribute('ia').getW(0)).toEqual(frame >= 2 ? 0 : 1);
  }
});
