/** Sense of speed: nothing at all up to 50 km/h, more and more above it, and all of it can be switched off. */
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { SoundFeed } from '../../src/audio/feed.ts';
import { Passing } from '../../src/audio/passing.ts';
import { rush } from '../../src/game/speedfeel.ts';
import { type CameraMode, Cameras } from '../../src/render/cameras.ts';
import { loadStage } from '../physics/stagedrive.ts';
const st = loadStage();
it('cycles through all three exterior cameras and falls back safely for old requests', () => {
  const cameras = new Cameras(new THREE.PerspectiveCamera(), st, () => 9);
  for (const mode of ['bonnet', 'trackside', 'chase']) {
    cameras.next();
    expect(cameras.mode).toBe(mode);
  }
  cameras.set('cockpit' as CameraMode);
  expect(cameras.mode).toBe('chase');
});
/** A car gliding along the stage at a fixed speed, seen by the camera for 1.5 s. Returns where the camera ended up. */
export function film(kmh: number, level: number, mode: CameraMode = 'chase', acc = 0, C: typeof Cameras = Cameras, from = 1300): { cam: THREE.PerspectiveCamera; behind: number; above: number; hidden: number } {
  const cam = new THREE.PerspectiveCamera(58, 16 / 9), cs = new C(cam, st, () => 9), v = kmh / 3.6; cs.set(mode); cs.level = level; const p = new THREE.Vector3(), q = new THREE.Quaternion(); let s = from;
  const car = { p: { wheelbase: 2.54, frontWeight: 0.55, cgHeight: 0.5 }, vx: 0, vy: 0, vz: 0, accelLong: acc, accelLat: 0, accelVert: 9.81, driftAngle: 0, steerAngle: 0, wheels: Array.from({ length: 4 }, () => ({ contact: true, compVel: 0.2 })) };
  // Metres of road in front of the car that its roof hides: where the line from the eye over the roof meets the road
  let hidden = 0; const blind = (p: THREE.Vector3, q: THREE.Quaternion) => { const roof = new THREE.Vector3(0, 0.95, -0.35).applyQuaternion(q).add(p), ray = roof.clone().sub(cam.position).normalize(); for (let t = 1; t < 90; t += 0.5) { const w = roof.clone().addScaledVector(ray, t); if (w.y < st.shape(w.x, w.z)) return t; } return 90; };
  for (let i = 0; i < 90; i++) { s += v / 60; const g = st.place(s, 0); p.set(g.x, g.y + 0.5, g.z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), g.yaw); car.vx = Math.sin(g.yaw) * v; car.vz = Math.cos(g.yaw) * v; cs.update(car as never, p, q, s, 1 / 60); hidden = Math.max(hidden, i > 40 ? blind(p, q) : 0); }
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q), d = p.clone().sub(cam.position); return { cam, behind: d.dot(f), above: cam.position.y - p.y, hidden };
}
/** How fast the picture moves past, in picture heights per second, averaged over road, ground and a row of trees 5.5 m to each side. */
export function flow(cam: THREE.PerspectiveCamera, ground: number, kmh: number): number {
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize(), side = new THREE.Vector3(fwd.z, 0, -fwd.x), ray = new THREE.Vector3(), eye = cam.position, dt = 0.001, moved = cam.clone(); moved.position.addScaledVector(fwd, kmh / 3.6 * dt); moved.updateMatrixWorld(true); let sum = 0, n = 0;
  for (let y = -0.95; y < 1; y += 0.1) for (let x = -0.95; x < 1; x += 0.1) { ray.set(x, y, 0.5).unproject(cam).sub(eye).normalize(); const a = ray.dot(side), g = ray.y < -1e-3 ? (ground - eye.y) / ray.y : 1e9, w = Math.abs(a) > 1e-3 ? 5.5 / Math.abs(a) : 1e9, t = Math.min(g, w); n++; if (t > 400 || (w < g && eye.y + ray.y * w > ground + 12)) continue; const q = eye.clone().addScaledVector(ray, t).project(moved); sum += Math.hypot((q.x - x) * 0.5 * cam.aspect, (q.y - y) * 0.5) / dt; }
  return sum / n;
}
describe('sense of speed', () => {
  it('V1 starts above 50 km/h and is complete at 140', () => { for (const v of [0, 10, 30, 50]) expect(rush(v / 3.6)).toBe(0); let last = 0; for (let v = 55; v <= 140; v += 5) { const r = rush(v / 3.6); expect(r).toBeGreaterThan(last); last = r; } expect(last).toBeCloseTo(1, 6); expect(rush(60)).toBe(1); expect(rush(60, 0)).toBe(0); expect(rush(60, 0.5)).toBe(0.5); });
  it('V2 changes nothing at 30 and 50 km/h, in any camera', () => { for (const m of ['chase', 'bonnet', 'trackside'] as const) for (const v of [30, 50]) { const a = film(v, 0, m, 3).cam, b = film(v, 1, m, 3).cam; expect(b.position.distanceTo(a.position)).toBe(0); expect(b.fov).toBe(a.fov); expect(b.quaternion.angleTo(a.quaternion)).toBeLessThan(1e-7); } });
  it('V3 makes the picture rush past faster at speed, the television camera stays calm', () => {
    for (const v of [100, 140]) { const f = [0, 0.5, 1].map(l => { const r = film(v, l); return flow(r.cam, r.cam.position.y - r.above - 0.5, v); }); expect(f[1]).toBeGreaterThan(f[0]); expect(f[2]).toBeGreaterThan(f[1]); expect(f[2] / f[0]).toBeGreaterThan(v === 100 ? 1.05 : 1.1) /* a lower camera would rush more, but hides the road */; }
    expect(film(140, 1, 'trackside').cam.position.distanceTo(film(140, 0, 'trackside').cam.position)).toBe(0);
  });
  it('V7 the road ahead stays in view over the roof, faster or slower, uphill or down', () => { const at = [400, 1300, 2300, 3600, 4300].map(s => [60, 100, 140].map(v => film(v, 1, 'chase', 0, Cameras, s).hidden)); for (const r of at) { expect(r[0], JSON.stringify(at)).toBeLessThan(28); /* a crest hides more at walking pace as well */ expect(r[1]).toBeLessThan(18); expect(r[2]).toBeLessThan(16); } });
  it('V4 falls back when accelerating, closes in when braking, but never far', () => { const n = film(120, 1).behind, a = film(120, 1, 'chase', 6).behind, b = film(120, 1, 'chase', -9).behind; expect(a - n).toBeGreaterThan(0.2); expect(n - b).toBeGreaterThan(0.3); expect(a).toBeLessThan(6.6); expect(b).toBeGreaterThan(4); });
  it('V5 trees are heard on their own side, only when close', () => { const P = new Passing([{ x: 3, z: 0, size: 1 }, { x: -6.5, z: 40, size: 1 }]), L = [1, 0, 0], at = (z: number) => { P.update({ px: 0, pz: z, L } as never); return [P.left, P.right]; }; expect(at(0)[0]).toBeGreaterThan(0.4); expect(at(0)[1]).toBe(0); expect(at(40)[1]).toBeGreaterThan(0.01); expect(at(40)[1]).toBeLessThan(0.15); expect(at(20)).toEqual([0, 0]); });
  it('V6 sends no extra wind at 30 km/h or when switched off', () => { const f = new SoundFeed(); const car = (v: number) => ({ car: { speed: v / 3.6, px: 0, pz: 0, L: [1, 0, 0], wheels: Array.from({ length: 4 }, () => ({ contact: true, compVel: 0, ground: { loose: 0, kind: 0 }, force: { slipSpeed: 0 } })), engine: { rpm: 1, load: 0, boost: 0, turbo: 0, cut: false, p: { peak: 640 } }, input: { throttle: 0 }, drive: { inputSpeed: () => 0, ratio: () => 1, clutchTorque: 0 } } }) as never; f.passing = new Passing([{ x: 2.5, z: 0, size: 1 }]); let s = f.state(car(30), false); expect([s.gale, s.passL, s.passR]).toEqual([0, 0, 0]); s = f.state(car(120), false); expect(s.gale).toBeGreaterThan(0.1); expect(s.gale).toBeLessThan(0.6); expect(s.passL).toBeGreaterThan(0.3); f.level = 0; s = f.state(car(120), false); expect([s.gale, s.passL, s.passR]).toEqual([0, 0, 0]); });
});
