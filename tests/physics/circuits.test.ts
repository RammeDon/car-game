import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { wayOf } from '../../src/game/course.ts';
import { WORLD, type StageData } from '../../src/game/layout.ts';
import { Limits } from '../../src/game/limits.ts';
import { barriers } from '../../src/game/paddock.ts';
import { Stage } from '../../src/game/stage.ts';
import { CIRCUITS, ROADS, roadOf, stageOf } from '../../src/game/stages.ts';
import { cardOf, goals, medal, ROAD_CARDS } from '../../src/game/ui/cards.ts';
import { KIND, makeSample } from '../../src/physics/surface.ts';
import { DT } from '../../src/physics/sim.ts';
import { buildCircuit } from '../../tools/stage/circuits.ts';
import laps from '../../tools/stage/circuitQualifying.json';
import { loadRoad, qualify, type Recipe } from '../../tools/stage/qualify.ts';

const data = (id: string): StageData => JSON.parse(readFileSync('public/assets/stage/' + stageOf(id).file, 'utf8'));
const runs: Record<string, Recipe & { ticks: number }> = laps;

it('registers ten original circuits with separate records and qualified times for both directions', () => {
  expect(CIRCUITS).toHaveLength(10);
  expect(ROAD_CARDS.map(c => c.id)).toEqual(ROADS.map(s => s.id));
  expect(new Set(ROAD_CARDS.map(c => c.key)).size).toBe(ROADS.length);
  expect(new Set(CIRCUITS.map(c => JSON.stringify(cardOf(c.id).route))).size).toBe(10);
  expect(Object.keys(runs)).toHaveLength(60);
  for (const { id } of CIRCUITS) {
    const d = data(id), card = cardOf(id);
    expect(d.circuit).toBe(id);
    expect(roadOf(id)).toBe('tarmac');
    expect(card.key).toBe(d.seed + '-' + d.length);
    expect(card.km).toBeCloseTo(d.length / 1000, 1);
    expect(card.corners).toBe(d.notes.length);
    expect(card.route.at(-1)).toEqual(card.route[0]);
    expect(card.heights.at(-1)).toBe(card.heights[0]);
    expect(card.climb).toBe(card.fall);
    for (const dir of ['forward', 'back']) {
      let last = Infinity;
      for (const group of ['Z', 'X', 'S']) {
        const run = runs[id + '/' + dir + '/' + group], times = goals(card, dir, run.car);
        expect(times[2]).toBeLessThan(last);
        expect(medal(times, run.ticks * DT)).toBe('gold');
        expect(medal(times, run.ticks * DT * 1.005)).toBe('silver');
        last = times[2];
      }
    }
  }
});

for (const { id } of CIRCUITS) it(id + ' has a continuous, reversible lap, a level pit apron and a single timing line', () => {
  const d = data(id), st = new Stage(d), end = d.length;
  expect(JSON.stringify(buildCircuit(id)) === JSON.stringify(d), 'Rebuild ' + id + ' with tools/stage/circuits.ts').toBe(true);
  expect([d.startS, d.finishS, st.n]).toEqual([0, end, end + 1]);
  expect([d.x[end], d.y[end], d.z[end]]).toEqual([d.x[0], d.y[0], d.z[0]]);
  expect(Math.cos(d.heading[end] - d.heading[0])).toBeCloseTo(1, 6);
  expect(Math.max(...d.x.map(Math.abs), ...d.z.map(Math.abs))).toBeLessThan(WORLD / 2 - st.corridor);
  expect(Math.max(...d.curv.map(Math.abs))).toBeLessThan(1 / 28);
  expect(Math.min(...d.width)).toBeGreaterThan(10);
  expect(d.bank?.length).toBe(st.n);
  const p = { s: 0, d: 0, i: 0, dist: 0 }, wheel = makeSample();
  let grade = 0, spacing = 0, error = 0, closest = Infinity;
  for (let i = 1; i <= end; i++) {
    grade = Math.max(grade, Math.abs(d.y[i] - d.y[i - 1]));
    spacing = Math.max(spacing, Math.abs(Math.hypot(d.x[i] - d.x[i - 1], d.z[i] - d.z[i - 1]) - 1));
  }
  expect(grade).toBeLessThan(0.14);
  expect(spacing).toBeLessThan(0.001);
  // A different leg of the circuit must never take a wheel or the clock.
  for (let s = -1; s < end; s += 1.25) for (const o of [0, st.w[0] / 2 - 0.1, 0.1 - st.w[0] / 2]) {
    const q = st.place(s, o);
    if (!st.project(q.x, q.z, p)) throw new Error('Unmapped point at ' + s);
    const delta = Math.abs(p.s - s);
    error = Math.max(error, Math.min(delta, Math.abs(end - delta)), Math.abs(p.d - o));
    if ((s + 1) % 20 === 0) {
      st.sample(q.x, q.z, wheel);
      if (wheel.kind !== KIND.asphalt || wheel.ny < 0.95) throw new Error('Bad surface at ' + s);
    }
  }
  expect(error).toBeLessThan(0.01);
  for (const barrier of barriers(st)) {
    const { hx, hz, yaw } = barrier.box!;
    for (const z of [-hz, 0, hz]) {
      if (!st.project(barrier.x + z * Math.sin(yaw), barrier.z + z * Math.cos(yaw), p)) throw new Error('Misplaced barrier');
      closest = Math.min(closest, p.dist - st.w[p.i] / 2 - hx);
    }
  }
  expect(closest).toBeGreaterThan(3.8);
  for (const s of [-75, -0.5, 0, 0.5, 90]) for (const offset of [-25, 0, 25])
    expect(st.place(s, offset).y).toBeCloseTo(d.y[0], 4);
  for (const dir of ['forward', 'back'] as const) {
    const way = wayOf(st, dir), limits = new Limits(way);
    const drive = (s: number, offset = 0) => {
      const q = way.place(s, offset);
      return limits.update({ px: q.x, pz: q.z, vx: 30, vz: 0, U: [0, 1, 0] }, DT);
    };
    expect(way.data.finishS).toBe(end);
    expect(drive(-0.2)).toBe('ok');
    expect(limits.here).toBe(0);
    expect(drive(-20)).toBe('shortcut');
    expect(drive(end * 0.37)).toBe('shortcut');
    limits.reset(end - 1);
    expect(drive(end - 0.2)).toBe('ok');
    expect(limits.here).toBeLessThan(end);
    expect(drive(end + 0.1, st.w[0] / 2 + 1)).toBe('shortcut');
    expect(drive(end + 0.1)).toBe('ok');
    expect(limits.here).toBe(end);
  }
}, 30_000);

it('replays a street car to the timing stripe in the game physics', async () => {
  const { ground, scenery } = loadRoad(stageOf('locks').file);
  const run = runs['locks/back/S'];
  const lap = await qualify('locks', 'back', run, ground, scenery);
  expect(lap).toMatchObject({ reason: '', ticks: run.ticks, s: ground.data.finishS });
}, 90_000);
