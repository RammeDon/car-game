import { expect, test } from 'vitest';
import * as THREE from 'three/webgpu';
import { terrainQuarter } from '../../src/render/ground.ts';
import { allowCommands, Flock, Pieces } from '../../src/render/herd.ts';

// Compare ordered triangles, not just areas. Even a different diagonal could
// change heights on uneven ground. Leave the transition vertices unmodified.
test.each([32, 63, 64])('terrain at half-width %i preserves every noncollapsed triangle', h => {
  for (const qx of [0, 1]) for (const qz of [0, 1]) for (const hole of [0, h / 2 - 3]) {
    const g = terrainQuarter(h, hole, qx, qz), p = g.attributes.position;
    const before: number[] = [];
    function id(x: number, z: number) {
      if (Math.max(Math.abs(x), Math.abs(z)) / h >= 0.94) {
        x = Math.trunc(x / 2) * 2;
        z = Math.trunc(z / 2) * 2;
      }
      return (x + h) * (2 * h + 1) + z + h;
    }
    for (let j = qz * h; j < (qz + 1) * h; j++) for (let i = qx * h; i < (qx + 1) * h; i++) {
      const x = i - h, z = j - h;
      if (Math.abs(x + 0.5) < hole && Math.abs(z + 0.5) < hole) continue;
      const a = id(x, z), b = id(x, z + 1), c = id(x + 1, z), d = id(x + 1, z + 1);
      const old = (i + j) & 1 ? [[a, b, c], [c, b, d]] : [[a, b, d], [a, d, c]];
      for (const tri of old) if (new Set(tri).size === 3) before.push(...tri);
    }
    expect(Array.from(g.index!.array, i => id(p.getX(i), p.getZ(i)))).toEqual(before);
    if (h === 64) expect(before.length / 3).toBe(hole ? 5826 : 7508);
  }
});

test.each([65535, 65536])('merged indices fit %i points without using the restart marker', n => {
  const part = new THREE.BufferGeometry();
  part.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
  part.setIndex([0, 1, n - 1]);
  const merged = new Flock([part]);
  expect(merged.index.array.BYTES_PER_ELEMENT).toBe(n === 65535 ? 2 : 4);
  expect(merged.index.getX(2)).toBe(n - 1);
});

for (const gpu of [false, true]) for (const Index of [Uint16Array, Uint32Array]) {
  test(`visible road ranges use ${gpu ? 'element' : 'byte'} offsets with ${Index.name}`, () => {
    allowCommands(gpu);
    try {
      const g = new THREE.BufferGeometry();
      g.setIndex(new THREE.BufferAttribute(new Index(15), 1));
      const parts = [0, 2, 20, 3, 4].map((x, i) => ({
        ball: new THREE.Sphere(new THREE.Vector3(x, 0, 0), 1), start: i * 3, count: 3,
      }));
      const road = new Pieces(g, new THREE.MeshBasicMaterial(), parts, 5);
      const mesh = road.mesh as any, prefix = gpu ? '_mergedDraw' : '_multiDraw';
      road.update(new THREE.Vector3(), null);
      expect(road.triangles).toBe(gpu ? 4 : 5);
      const view = new THREE.Frustum(new THREE.Plane(new THREE.Vector3(-1, 0, 0), 8));
      road.update(new THREE.Vector3(), view);
      expect(mesh[prefix + 'Count']).toBe(2);
      expect([...mesh[prefix + 'Starts'].slice(0, 2)]).toEqual([0, 9 * (gpu ? 1 : Index.BYTES_PER_ELEMENT)]);
      expect([...mesh[prefix + 'Counts'].slice(0, 2)]).toEqual([6, 6]);
      expect(road.triangles).toBe(4);
      road.update(new THREE.Vector3(-15, 0, 0), null);
      expect(mesh.visible).toBe(false);
      expect(mesh[prefix + 'Count']).toBe(0);
      road.update(new THREE.Vector3(20, 0, 0), null);
      expect(mesh.visible).toBe(true);
      expect(mesh[prefix + 'Count']).toBe(1);
      expect(mesh[prefix + 'Counts'][0]).toBe(3);
    } finally { allowCommands(false); }
  });
}
