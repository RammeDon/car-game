import { expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { Cameras } from '../../src/render/cameras.ts';
import type { Way } from '../../src/game/stage.ts';
import type { Vehicle } from '../../src/physics/vehicle.ts';

function chase() {
  const view = new THREE.PerspectiveCamera();
  const cameras = new Cameras(view, { shape: () => 0 } as unknown as Way, () => 0);
  const position = new THREE.Vector3(), rotation = new THREE.Quaternion();
  return (vx: number, vz: number) => {
    const car = { vx, vy: 0, vz, accelLong: 0, accelLat: 0,
      p: { wheelbase: 2.5, frontWeight: 0.5 }, wheels: [] } as unknown as Vehicle;
    cameras.update(car, position, rotation, 0, 1 / 60);
    return view.position.clone();
  };
}

it('keeps the chase camera behind a reversing car even with tiny lateral drift', () => {
  const straight = chase(), drifting = chase();
  for (let frame = 0; frame < 240; frame++) {
    const speed = Math.max(-5, -frame / 12);
    const a = straight(0, speed), b = drifting(0.001, speed);
    expect(b.z).toBeLessThan(-5);
    expect(a.distanceTo(b)).toBeLessThan(0.01);
  }
});

it('eases into the travel direction near walking pace and keeps the side view in a drift', () => {
  expect(chase()(2.999, 0).distanceTo(chase()(3.001, 0))).toBeLessThan(0.02);
  expect(chase()(10, 0).x).toBeLessThan(-4);
});
