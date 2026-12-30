/** The show after the finish, without a picture: never into the end of the road, never into a tree, never the same twice. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { Finale, SHOTS, TAKE } from '../../src/game/finale.ts';
import { alpScatter } from '../../src/game/alpscatter.ts';
import { type Direction, wayOf } from '../../src/game/course.ts';
import { boxRoom } from '../../src/game/edges.ts';
import type { StageData } from '../../src/game/layout.ts';
import { buildScatter } from '../../src/game/scatter.ts';
import { Stage } from '../../src/game/stage.ts';
/** Every stage, both ways. The mountains hold on to the hills that were loaded last, so each is made when its turn comes. */
const NAMES = ['stage.json', 'fast.json', 'givre.json', 'neiges.json'].flatMap(f => (['forward', 'back'] as const).map(d => [f, d] as const));
const load = ([f, d]: readonly [string, Direction]) => { const ground = new Stage(JSON.parse(readFileSync(`public/assets/stage/${f}`, 'utf8')) as StageData), st = wayOf(ground, d), F = st.data.finishS, g = st.place(F, 0), near = (ground.alps ? alpScatter(ground) : buildScatter(ground)).obstacles.filter(o => !o.id && Math.hypot(o.x - g.x, o.z - g.z) < 90), round = near.filter(o => !o.box); return { name: `${f} ${d}`, st, F, clear: (x: number, z: number, y: number) => Math.min(99, boxRoom(near, x, z, y), ...round.map(o => Math.hypot(o.x - x, o.z - z) - o.r)) }; };
type Place = ReturnType<typeof load>;
/** Runs one show with the car rolling on at constant speed. */
function show(q: Place, kmh: number, name = '', each: (f: ReturnType<Finale['frame']>, P: THREE.Vector3, t: number) => void = () => undefined): { name: string; way: number; pace: number[] } {
  const { st, F, clear } = q, e = new Finale(st, F, kmh / 3.6, st.n - 1 - F, clear, name), dt = 1 / 60, pace: number[] = []; let way = 0; while (!e.still) { e.update(dt); pace.push(e.pace); way += e.pace * dt * kmh / 3.6; const g = st.place(F + way, 0), P = new THREE.Vector3(g.x, g.y + 0.44, g.z); each(e.frame(P, Math.sin(g.yaw) * kmh / 3.6, Math.cos(g.yaw) * kmh / 3.6, dt), P, e.t); } return { name: e.name, way, pace };
}
it('Z1 the car stops well before the road does, at any speed', () => { for (const q of NAMES.map(load)) for (const kmh of [20, 90, 150, 210]) { const r = show(q, kmh); expect(q.st.n - 1 - q.F - r.way, `${q.name} ${kmh} km/h`).toBeGreaterThan(10); expect(r.pace[r.pace.length - 1]).toBeLessThan(0.001); expect(Math.min(...r.pace.slice(20, TAKE.hold * 60))).toBeGreaterThan(0.04); expect(Math.max(...r.pace.slice(20, TAKE.hold * 60))).toBeLessThanOrEqual(0.2001); } });
it('Z2 every shot shows the car: in front of the lens, not too small, not cut, above ground and smooth', () => {
  for (const n of NAMES) { const q = load(n); for (const name of Object.keys(SHOTS)) { let last: THREE.Vector3 | null = null; show(q, 120, name, (f, P, t) => {
    const d = f.eye.distanceTo(P), look = f.at.clone().sub(f.eye).normalize(), off = look.angleTo(P.clone().sub(f.eye).normalize()) * 57.3, tall = 2 * Math.atan(0.7 / d) * 57.3 / f.fov; expect(d, name).toBeGreaterThan(1.7); expect(off, `${name} at ${t.toFixed(1)} s`).toBeLessThan(f.fov * 0.85); expect(tall, `${name} at ${t.toFixed(1)} s`).toBeGreaterThan(0.10); expect(f.eye.y - q.st.shape(f.eye.x, f.eye.z), name).toBeGreaterThan(0.14);
    if (last && t > TAKE.slow + 0.05) expect(f.eye.distanceTo(last), `${name} jumps at ${t.toFixed(2)} s`).toBeLessThan(0.45); last = f.eye.clone(); }); } }
});
it('Z3 another shot every time, and all of them turn up', () => { const two = [load(NAMES[0]), load(NAMES[2])]; Finale.forget(); const seen: string[] = []; for (let i = 0; i < 60; i++) seen.push(show(two[i % 2], 110).name); for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]); expect(new Set(seen).size).toBeGreaterThanOrEqual(9); });
it('Z4 a button leads straight to the result, but not in the first moment', () => { const { st, F, clear } = load(NAMES[0]), e = new Finale(st, F, 30, 74, clear); e.update(0.3); e.skip(); expect(e.done).toBe(false); expect(e.t).toBeLessThan(1); e.update(1); e.skip(); e.update(TAKE.result - TAKE.hold); expect(e.done).toBe(true); });
it('Z5 at every finish, both ways, enough shots have a free view, and none of those chosen looks through a tree, wall or house', () => {
  for (const n of NAMES) { const q = load(n); Finale.forget(); const seen = new Set<string>(); for (let i = 0; i < 24; i++) { let worst = 99; const name = show(q, 110, '', (f, P) => { for (let k = 0; k <= 4; k++) { const e = f.eye.clone().lerp(P, k / 6); if (e.y - q.st.shape(e.x, e.z) < 5) worst = Math.min(worst, q.clear(e.x, e.z, e.y)); } }).name; seen.add(name); expect(worst, `${q.name}: ${name}`).toBeGreaterThan(-0.35); } expect(seen.size, q.name).toBeGreaterThanOrEqual(4); }
}, 60_000);

it('uses a normal finish camera for an unknown shot in the URL', () => {
  const { st, F, clear } = load(NAMES[0]);
  for (const name of ['unknown', 'constructor']) {
    const finale = new Finale(st, F, 30, 74, clear, name);
    expect(Object.hasOwn(SHOTS, finale.name)).toBe(true);
  }
});
