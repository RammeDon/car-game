import { expect, test, vi } from 'vitest';
import * as THREE from 'three/webgpu';
import { Flames } from '../../src/render/flames.ts';

test('NOS keeps a blue jet attached to each fitted outlet without building up bursts or smoke', () => {
  const smoke = vi.fn(), flames = new Flames(() => 0, smoke);
  const body = new THREE.Matrix4().makeTranslation(3, 0, 10), velocity = new THREE.Vector3(0, 0, 40);
  const [light, fire] = flames.group.children as THREE.Mesh<THREE.InstancedBufferGeometry>[];
  const pipes: [number, number, number][] = [[-.6, .2, -2], [.6, .2, -2]];
  flames.fit(pipes, 3);
  const positions = fire.geometry.getAttribute('ia'), style = fire.geometry.getAttribute('ib');
  for (let frame = 0; frame < 180; frame++) {
    if (frame % 25 === 0) flames.bang(1);
    flames.update(1 / 60, body, velocity, true);
    expect(flames.count).toBe(0);
    expect(fire.geometry.instanceCount).toBe(64);
    expect(light.geometry.instanceCount).toBe(8);
    expect(style.getW(0)).toBe(1);
    expect(style.getW(63)).toBe(1);
    expect(positions.getZ(0)).toBeCloseTo(7.907);
    expect(positions.getZ(15)).toBeLessThan(7.3);
  }
  expect(smoke).not.toHaveBeenCalled();
  flames.update(1 / 60, body, velocity, false);
  expect(fire.visible || light.visible).toBe(false);
  flames.fit([pipes[0]]);
  flames.update(1 / 60, body, velocity, true);
  expect(fire.geometry.instanceCount).toBe(16);
  expect(positions.getZ(0)).toBeCloseTo(8);
  flames.bang(.8);
  flames.update(1 / 60, body, velocity);
  expect(style.getW(0)).toBe(0);
  expect(smoke).toHaveBeenCalled();
});
