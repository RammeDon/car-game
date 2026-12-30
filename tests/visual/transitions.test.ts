import { expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { RoadThings } from '../../src/render/roadthings.ts';
import { Crowd } from '../../src/render/crowd.ts';
import { crownRadius, Vegetation } from '../../src/render/vegetation.ts';
import { setWorld, U } from '../../src/render/shared.ts';

/** Use real Three batches with a sign offset from its pivot. The far version is smaller. */
function sign() {
  const road = new RoadThings();
  const part = (size: number) => ({ geometry: new THREE.BoxGeometry(size, size, size).translate(0, 5, 0), material: 'things' });
  Object.assign(road, {
    faces: { prints: {}, signs: {} }, looks: { things: new THREE.MeshBasicMaterial() },
    models: new Map([['post', [part(1)]], ['post_far', [part(0.5)]]]),
  });
  road.build([{ name: 'post', x: 0, y: 0, z: 0, yaw: 0 }], []);
  return road;
}

it('keeps the top of an offset sign visible when its pivot is outside the camera view', () => {
  const road = sign(), camera = new THREE.PerspectiveCamera(12, 1, 0.1, 100);
  camera.position.set(0, 5, 10);
  camera.updateMatrixWorld(true);
  const view = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
  expect(view.containsPoint(new THREE.Vector3())).toBe(false);
  road.update(camera.position, view);
  expect(road.group.children[0].visible).toBe(true);
  camera.position.y = 12;
  camera.updateMatrixWorld(true);
  road.update(camera.position, view.setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)));
  expect(road.group.children[0].visible).toBe(false);
});

it('does not alternate roadside detail or visibility as the camera sways across a boundary', () => {
  const road = sign(), batch = road.group.children[0] as THREE.BatchedMesh;
  let x = 2;
  const level = (r: number) => {
    x *= -1; // travel over the three-metre cache threshold, with little radial movement
    road.update(new THREE.Vector3(x, 0, Math.sqrt(r * r - x * x)), null);
    return batch.getVisibleAt(0) ? batch.getGeometryIdAt(0) : -1;
  };
  const near = 26 + Math.sqrt(0.75) * 9, far = 110 + Math.sqrt(0.75) * 170;
  for (const [at, before, after] of [[far, 1, -1], [near, 0, 1]]) {
    expect(level(at + 1)).toBe(after);
    expect(level(at - 1)).toBe(before);
    for (let k = 0; k < 10; k++) expect(level(at + (k % 2 ? -1 : 1))).toBe(before);
    expect(level(at + 4)).toBe(after);
  }
});

/** Project a stationary group at a chosen pixel height. Use the actual selection and
 * packing logic with short buffers so both sides of the capacity limit are exercised. */
function audience(px: number, caps = [10, 10, 10], count = 1) {
  const crowd = new Crowd(), camera = new THREE.PerspectiveCamera(90, 1, 0.1, 1000);
  camera.position.set(0, 1, 900 / px);
  camera.updateMatrixWorld(true);
  const batch = (cap: number) => ({ cap, count: 0, data: new Float32Array(20 * cap), end() {} });
  const low = caps.map(batch), zero = new Float32Array(count);
  Object.assign(crowd, {
    low, shade: batch(1), seen: batch(1), first: [[0], [1], [2, 3]], who: zero, size: new Float32Array(2 * count),
    paint: new Float32Array(4 * count), glow: zero, lit: zero, from: zero, rows: [0, 1, 1],
    people: { people: [{ sex: 0 }], most: [100, 50, 25] },
    life: { n: count, seats: Array(count).fill({ x: 0, y: 0, z: 0, g: 0 }), ox: zero, oz: zero, yaw: zero,
      look: zero, now: zero, before: zero, pace: zero, began: zero, time: 0, role: [], rest: () => 0, step() {} },
    heldBy: () => 1, blobData: { array: new Float32Array(880) }, spots: { array: [] }, show() {},
  });
  crowd.update(1 / 60, camera, { px: 0, pz: 0, vx: 0, vz: 0 }, false, false, 1000);
  return { masks: low.map(b => Array.from({ length: b.count }, (_, i) => b.data[i * 20 + 16])), stats: crowd.stats };
}

it('fades silhouettes and props inside their existing draw distances', () => {
  expect(audience(3.1).masks[2]).toEqual([]);
  expect(audience(3.488).masks[2][0]).toBeCloseTo(0.5);
  expect(audience(16.9).masks[2]).toEqual([1]);
  expect(audience(18.53).masks[2][1]).toBeCloseTo(0.5);
  expect(audience(21).masks[2]).toEqual([1, 1]);
});

it('draws a complete spectator when a detail batch is full and counts only submitted props', () => {
  const { masks, stats } = audience(100, [1, 3, 1], 3);
  expect(masks[0][0]).toBeCloseTo(0.5);
  expect(masks[1]).toEqual([-0.5, 1, 1]);
  expect(stats.things).toBe(1);
  expect(stats.small).toBe(0);
  const overflow = audience(100, [0, 0, 1]);
  expect(overflow.masks[2]).toEqual([1]);
  expect(overflow.stats).toMatchObject({ small: 1, things: 0 });
  expect(audience(34, [1, 2, 0]).masks[1]).toEqual([1]);
});

it('selects both plant representations on banks and keeps visible uphill trees through a cached camera move', () => {
  // At 18 m along the ground and 15 m up, the plant is already 23.4 m away.
  // The second plant and tree are outside their fade even after one more camera step.
  const entries = (points: number[][]) => new Float32Array(points.flatMap(([y, z]) => [0, y, -z, 1, 0, 0, 0.6, 0]));
  const scatter = {
    plants: entries([[15, 18], [0, 29]]), plantStart: [0, 2],
    trees: entries([[36, 29], [0, 48]]), treeStart: [0, 2],
  };
  const zero = new THREE.Vector3();
  setWorld({ scatter } as unknown as Parameters<typeof setWorld>[0], {
    sun: zero, haze: new THREE.Color(), zenith: new THREE.Color(), glow: new THREE.Color(), matt: Array(9).fill(zero),
  } as unknown as Parameters<typeof setWorld>[1]);
  const vegetation = new Vegetation(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  function batch() {
    return { selected: [] as number[], triangles: 0, begin() { this.selected.length = 0; },
      push(_shape: number, i: number) { this.selected.push(i); }, end() {} };
  }
  const cards = batch(), wood = batch(), grass = batch();
  Object.assign(vegetation, {
    cards, wood, leaves: [batch()], kinds: [{ wood: [0, 1, 2], leaf: [0, 1, 2], leaves: 0, radius: 7.69 }],
    plants: [{ herd: grass, shape: 0, kinds: 1 }], plantHerds: [grass],
    chunks: (_eye: THREE.Vector3, _radius: number, _cull: boolean, visit: (chunk: number) => void) => visit(0),
  });
  const aim = new THREE.Vector3(0, 36, -29);
  camera.lookAt(aim);
  for (const step of [0, 1.49]) {
    camera.position.copy(aim).setLength(step);
    camera.updateMatrixWorld(true);
    U.judge.value.copy(camera.position);
    vegetation.update(camera, null);
    expect(cards.selected).toEqual([0, 1]);
    expect(grass.selected).toEqual([0]);
    expect(wood.selected).toEqual([0]);
  }

  // Japan's broad larch: the root is outside the right edge, branches are on screen.
  scatter.trees.set([13.4, -6, -4.25, 1.15, 2.45, 0, 0.6, 0]);
  camera.aspect = 16 / 9;
  camera.position.set(0, 0, 0); camera.lookAt(0, 0, -1); camera.updateMatrixWorld(true);
  U.judge.value.copy(camera.position);
  vegetation.update(camera, null);
  expect(wood.selected).toContain(0);

  // The driver can resize the window or change the lens while the car is stopped.
  scatter.trees.set([23, 0, -24, 1, 0, 0, 0.6, 0]);
  camera.aspect = 9 / 16; vegetation.again();
  vegetation.update(camera, null);
  expect(wood.selected).not.toContain(0);
  camera.aspect = 16 / 9;
  vegetation.update(camera, null);
  expect(wood.selected).toContain(0);
});

it('bounds a rotating crown from the trunk, including offset branches', () => {
  const crown = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(3, 10, 4), new THREE.Vector3(-6, 1, 0)]);
  expect(crownRadius(crown)).toBe(6);
});
