/** The streets of the city: every one can be reached, courses hold together, the way on the map leads there, and the traffic keeps to its lane. */
import { expect, it } from 'vitest';
import { bodyOf } from '../../src/city/bump.ts';
import { closures, drawCourse } from '../../src/city/course.ts';
import { CityGround, Land } from '../../src/city/land.ts';
import { settle } from '../../src/city/blocks.ts';
import { along, weave } from '../../src/city/net.ts';
import { closest, route } from '../../src/city/route.ts';
import { SORTS, Traffic } from '../../src/city/traffic.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { DENS } from '../../src/city/book.ts';

const net = weave(), land = new Land(net), town = settle(land);

it('N1 every street hangs together with every other, and none is broken', () => {
  const seen = new Set([0]), open = [0]; while (open.length) for (const e of net.nodes[open.pop()!].ends) { const r = net.roads[e.road], to = e.end ? r.a : r.b; if (!seen.has(to)) { seen.add(to); open.push(to); } } expect(seen.size).toBe(net.nodes.length);
  for (const r of net.roads) { expect(r.len).toBeGreaterThan(8); for (let i = 0; i < r.n; i++) expect(Number.isFinite(r.x[i] + r.y[i] + r.z[i] + r.hd[i])).toBe(true); for (let i = 1; i < r.n; i++) expect(Math.abs(r.y[i] - r.y[i - 1]) / r.step).toBeLessThan(0.16); }
});
it('N2 no house, post or tree stands on the tarmac, and every garage has its door at a street', () => {
  const on = town.obstacles.filter(o => { const q = closest(net, (o as { x: number }).x, (o as { z: number }).z, null, r => !r.up); return Math.abs(q.d) < net.roads[q.road].half - 0.3 && (o as { y?: number }).y !== undefined && (o as { y: number }).y < 3; }); expect(on.length).toBe(0);
  expect(town.dens).toHaveLength(DENS.length); expect(DENS.length).toBeGreaterThanOrEqual(4); for (const d of town.dens) { const r = net.roads[d.road], p = along(r, d.s, 0); expect(Math.hypot(p.x - d.x, p.z - d.z)).toBeLessThan(r.half + r.walk + 1); expect(r.up).toBe(false); }
});
it('N3 a course has its length, goes on without a jump, comes round if it is a circuit, and is the same every time', () => {
  for (let k = 0; k < 10; k++) {
    const loop = k % 3 === 0, want = loop ? { length: [1150, 2100] as [number, number], loop, laps: 2 } : { length: [1900, 3300] as [number, number], loop, taste: 'any' as const }, c = drawCourse(net, 100 + k * 7919, want), again = drawCourse(net, 100 + k * 7919, want), m = (c.finish - c.start) / (c.laps || 1); expect(again.finish).toBe(c.finish); expect(m).toBeGreaterThan(want.length[0] * 0.85); expect(m).toBeLessThan(want.length[1] * 1.15);
    let last = c.middle(c.start, 0), far = 0; for (let s = c.start + 2; s <= c.finish; s += 2) { const p = c.middle(s, 0); far = Math.max(far, Math.hypot(p.x - last.x, p.z - last.z)); last = p; } expect(far).toBeLessThan(4.5); if (loop) { const a = c.middle(c.start, 0), b = c.middle(c.finish, 0); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(6); }
  }
});
it('N3b no barrier stands on the course it belongs to, not even where ramps run beside it, and few streets stay open', () => {
  for (const [k, taste] of (['any', 'express', 'street', 'express', 'any', 'express', 'express'] as const).entries()) {
    const c = drawCourse(net, 100 + k * 7919, { length: [1900, 3300], loop: false, taste }), shut = closures(net, c), on = new Set(c.legs.map(g => g.road)), side = new Set(c.legs.slice(0, -1).flatMap(g => { const r = net.roads[g.road]; return net.nodes[g.back ? r.a : r.b].ends.filter(e => !on.has(e.road)).map(e => `${e.road}/${e.end}`); })); expect(shut.length).toBeGreaterThan(side.size * 0.85);
    for (const q of shut) for (let s = c.start - 20; s < c.finish + 60 && s < c.n - 1; s++) { const p = c.place(s, 0), dx = p.x - q.x, dz = p.z - q.z; if (Math.abs(p.y - q.y) > 3) continue; const u = dx * Math.cos(q.yaw) - dz * Math.sin(q.yaw), v = dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw); expect(Math.hypot(Math.max(0, Math.abs(u) - q.half), v)).toBeGreaterThan(1.8); }
  }
});
it('N4 the way on the map starts at the car and ends at the sign', () => {
  const a = net.roads[3], p = along(a, a.len / 2, 0); for (const d of DENS) { const w = route(net, { ...p, yaw: p.yaw }, d)!; expect(w).not.toBeNull(); const n = w.length; expect(Math.hypot(w[0] - p.x, w[1] - p.z)).toBeLessThan(30); expect(Math.hypot(w[n - 2] - d.x, w[n - 1] - d.z)).toBeLessThan(40); }
});
it('N5 traffic stays on the streets and out of each other, brakes for a car that stands in its way, and is pushed aside by one that does not', async () => {
  const T = new Traffic(net, 22, 9), at = along(net.roads.filter(r => r.kind === 'avenue' && r.len > 150)[2], 60, 0), me = { px: at.x, py: at.y + 0.5, pz: at.z, vx: 0, vz: 0, wy: 0, yaw: at.yaw, mass: 1200, turn: 2000, hull: SORTS[0].hull }; let on = 0, off = 0, worst = 0, rolled = 0, crash = 0; T.update(DT, at.x, at.z, [me], true);
  for (let i = 0; i < 90 / DT; i++) { T.update(DT, at.x, at.z, [me]); if (i % 60) continue; const l = T.cars.filter(c => c.alive); on = Math.max(on, l.length); for (const c of l) { const q = closest(net, c.x, c.z, c.y), r = net.roads[q.road]; if (Math.abs(q.d) > r.half) { off++; worst = Math.max(worst, Math.abs(q.d) - r.half); } expect(Number.isFinite(c.x + c.y + c.z + c.yaw)).toBe(true); rolled = Math.max(rolled, c.rolled); if (Math.hypot(c.x - me.px, c.z - me.pz) < 1.6) crash++; } }
  expect(on).toBeGreaterThan(12); expect(rolled).toBeGreaterThan(250); expect(worst).toBeLessThan(3.5); expect(off).toBeLessThan(120); expect(crash).toBeLessThan(6);
  const i = T.cars.findIndex(c => c.alive), c = T.cars[i]; T.bodies[i].vx = 9; T.struck(i, { speed: 6, x: c.x, y: c.y, z: c.z, nx: 1, nz: 0, side: 0 }); const x = c.x; for (let k = 0; k < 120; k++) T.update(DT, at.x, at.z, []); expect(c.loose).toBeGreaterThan(0.9); expect(Math.abs(c.x - x)).toBeGreaterThan(2); for (let k = 0; k < 400; k++) T.update(DT, at.x, at.z, []); expect(Math.hypot(c.vx, c.vz)).toBeLessThan(0.2);
});
it('N6 a car stands still on the street, on the deck above it and does not fall through between', async () => {
  const deck = net.roads.find(r => r.kind === 'express' && r.len > 200)!, street = net.roads.find(r => r.kind === 'avenue' && r.len > 200)!; for (const r of [deck, street]) { const p = along(r, r.len / 2, 1.5), g = new CityGround(land); g.level = p.y + 0.4; const s = await Sim.create(g, { obstacles: town.obstacles }); s.car.reset(p.x, p.z, p.yaw, 0, 1); s.car.input.handbrake = 1; for (let i = 0; i < 2 / DT; i++) { g.follow(s.car); s.step(); } expect(Math.abs(s.car.py - p.y)).toBeLessThan(1.1); expect(Math.hypot(s.car.px - p.x, s.car.pz - p.z)).toBeLessThan(0.6); expect(bodyOf(s.car).hull.z).toBeGreaterThan(1.5); s.world.free(); }
});
