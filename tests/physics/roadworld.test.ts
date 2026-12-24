import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { wayOf } from '../../src/game/course.ts';
import { onLane } from '../../src/game/lanes.ts';
import { places } from '../../src/game/places.ts';
import { crowdSpots } from '../../src/game/crowdspots.ts';
import { rallyBoards, type RoadWorld, roadWorld } from '../../src/game/roadworld.ts';
import { buildScatter, type Scatter, STRIDE } from '../../src/game/scatter.ts';
import { type RoadPoint, Stage } from '../../src/game/stage.ts';

const FACES = JSON.parse(readFileSync('public/assets/road/signs.json', 'utf8')) as { signs: Record<string, unknown>; prints: Record<string, unknown> };
const data = (f: string) => JSON.parse(readFileSync(`public/assets/stage/${f}.json`, 'utf8'));
for (const f of ['stage', 'fast', 'givre', 'neiges', 'kazemori', 'xerolithia', 'midvinter']) describe(`beside the closed road: ${f}`, () => {
  let stage: Stage, scatter: Scatter, W: RoadWorld; const p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; beforeAll(() => { stage = new Stage(data(f)); scatter = buildScatter(stage); W = roadWorld(stage, scatter); });
  const edge = (x: number, z: number): number => stage.project(x, z, p) ? p.dist - stage.at(stage.w, p.s) / 2 : 99;
  it('W1 nothing solid on or right beside the road, except where it is closed at both ends', () => {
    for (const o of W.solid) { const b = o.box!, c = Math.cos(b.yaw), s = Math.sin(b.yaw); for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const x = o.x + b.hx * u * c + b.hz * v * s, z = o.z - b.hx * u * s + b.hz * v * c, e = edge(x, z); if (p.s > 24 && p.s < stage.n - 25) expect(e).toBeGreaterThan(1.9); } }
  });
  it('W2 signs stand on the ground, off the road, and have a face that exists', () => {
    let n = 0; for (const t of [...W.things, ...rallyBoards(stage, stage.land === 'alps'), ...rallyBoards(wayOf(stage, 'back'), stage.land === 'alps')]) { if (t.face && t.face !== 'start' && t.face !== 'finish') expect(FACES.signs[t.face] ?? FACES.prints[t.face], t.face).toBeDefined(); if (t.name === 'sign_post') { n++; expect(edge(t.x, t.z)).toBeGreaterThan(0.7); expect(Math.abs(t.y - stage.shape(t.x, t.z))).toBeLessThan(0.1); } } expect(n).toBeGreaterThan(50);
  });
  it('W3 things do not stand in each other nor in trees', () => {
    const S = W.solid.filter(o => o.r > 0.5), T = scatter.trees; for (let i = 0; i < S.length; i++) for (let k = i + 1; k < S.length; k++) { const a = S[i], b = S[k], d = Math.hypot(a.x - b.x, a.z - b.z); if (d < a.r + b.r) expect(d, `${JSON.stringify(a.box)} ${JSON.stringify(b.box)}`).toBeGreaterThan(Math.min(a.box!.hx, a.box!.hz) + Math.min(b.box!.hx, b.box!.hz) - 0.12); }
    for (const o of S) { const b = o.box!, c = Math.cos(b.yaw), s = Math.sin(b.yaw); for (let i = 0; i < T.length; i += STRIDE) { const dx = T[i] - o.x, dz = T[i + 2] - o.z; if (dx * dx + dz * dz > 25) continue; const inside = Math.abs(dx * c - dz * s) < b.hx - 0.1 && Math.abs(dx * s + dz * c) < b.hz - 0.1; if (inside && o.h < 6) throw new Error(`a tree in ${JSON.stringify(b)} at ${o.x.toFixed(0)}, ${o.z.toFixed(0)}`); } }
  });
  it('W4 is the same every time', () => { const again = new Stage(data(f)); expect(roadWorld(again, buildScatter(again)).things).toEqual(W.things); });
  if (f === 'stage' || f === 'fast') {
    it('W5 has junctions, their ground is smooth enough to drive on, and the stage itself is as it was', () => {
      expect(stage.lanes.length).toBeGreaterThanOrEqual(8); const raw = new Stage(data(f)) as unknown as { side: null; shape(x: number, z: number): number }; raw.side = null;
      for (const l of stage.lanes) { for (let t = 3; t < l.n - 2; t += 0.5) { const a = onLane(l, t, 0.75), b = onLane(l, t + 0.5, 0.75); expect(Math.abs(stage.shape(a.x, a.z) - stage.shape(b.x, b.z))).toBeLessThan(0.16); } for (let s = l.s - 25; s < l.s + 25; s++) for (let d = -1; d <= 1; d += 0.1) { const q = stage.place(s, d * stage.at(stage.w, s) / 2); expect(stage.shape(q.x, q.z)).toBe(raw.shape(q.x, q.z)); } }
    });
    it('W7 nothing but what belongs there stands on a side road', () => { for (const t of W.things) if (/^(billboard|sign_post|pole|bus|gazebo|mast|kiosk|banner)/.test(t.name)) { const on = stage.laneRoom(t.x, t.z); if (t.name === 'sign_post') expect(on).toBeGreaterThan(-0.1); else expect(on).toBeGreaterThan(0.2); } });
    it('W6 keeps the side roads clear of trees', () => { for (let i = 0; i < scatter.trees.length; i += STRIDE) expect(stage.laneRoom(scatter.trees[i], scatter.trees[i + 2])).toBeGreaterThan(0.5); });
  }
});

// What only one land has: homesteads and cars under snow, shrines and a chapel, the tea house and the gate on the pass
const OWN: Record<string, Record<string, number>> = { midvinter: { cottage_a: 2, cottage_b: 1, barn: 3, shed: 1, woodstore: 3, stationed: 6 }, xerolithia: { chapel: 1, shrine_a: 2, shrine_b: 1, hives: 1 }, kazemori: { teahouse: 1, vending: 1, bench: 1, nobori: 3, torii: 1, hokora: 1, stonelamp: 2, stonestep: 12 } }, BUILT = /^(cottage|barn|shed|woodstore|chapel|teahouse|hokora)/, HALF: Record<string, [number, number]> = { cottage_a: [3.7, 2.6], cottage_b: [4.4, 2.8], barn: [5.6, 3.6], shed: [1.8, 1.3], woodstore: [1.6, 0.5], chapel: [2.1, 3.0], teahouse: [5.6, 3.1], hokora: [0.7, 0.6] };
for (const f of ['midvinter', 'xerolithia', 'kazemori']) describe(`places of this land only: ${f}`, () => {
  let stage: Stage, scatter: Scatter, W: RoadWorld; const p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; beforeAll(() => { stage = new Stage(data(f)); scatter = buildScatter(stage); W = roadWorld(stage, scatter); });
  const edge = (x: number, z: number): number => stage.project(x, z, p) ? p.dist - stage.at(stage.w, p.s) / 2 : 99, corners = (t: { x: number; z: number; yaw: number }, [hx, hz]: [number, number]): [number, number][] => [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]].map(([u, v]) => [t.x + Math.cos(t.yaw) * hx * u + Math.sin(t.yaw) * hz * v, t.z - Math.sin(t.yaw) * hx * u + Math.cos(t.yaw) * hz * v]);
  it('P1 they are there, and each has a model near and far', () => { const T = places(stage).things, models = JSON.parse(readFileSync('public/assets/road/places.json', 'utf8')) as Record<string, { far: number }>, all = { ...models, ...JSON.parse(readFileSync('public/assets/road/things.json', 'utf8')) }; for (const [name, n] of Object.entries(OWN[f])) expect(T.filter(t => name === 'stationed' ? t.wheels : t.name === name).length, name).toBeGreaterThanOrEqual(n); for (const t of W.things) expect(all[t.name]?.far, t.name).toBeGreaterThan(0); for (const t of T) if (t.over) expect(models[t.over]).toBeDefined(); });
  it('P2 houses are 12 m from every road and everything else is 6 m', () => { for (const t of places(stage).things) { if (t.name === 'stonestep') continue; for (const [x, z] of corners(t, HALF[t.name] ?? [0.3, 0.3])) expect(edge(x, z), t.name).toBeGreaterThan(t.name === 'hokora' ? 8 : BUILT.test(t.name) ? 12 : 6); } for (const w of places(stage).walls) expect(edge(w.x, w.z)).toBeGreaterThan(8); });
  it('P3 they stand on the ground: no floor above it that shows, no door below it', () => {
    for (const t of W.things) if (HALF[t.name]) { const g = corners(t, HALF[t.name]).map(([x, z]) => stage.shape(x, z) - t.y); expect(Math.min(...g), t.name).toBeGreaterThan(-1.45); expect(Math.max(...g), t.name).toBeLessThan(0.6); const front = stage.shape(t.x + Math.sin(t.yaw) * (HALF[t.name][1] + 1.2), t.z + Math.cos(t.yaw) * (HALF[t.name][1] + 1.2)) - t.y; expect(front, `door of ${t.name}`).toBeLessThan(0.3); }
    for (const t of places(stage).things) if (/^(shrine|stonelamp|stonestep|torii|nobori)/.test(t.name)) expect(Math.abs(t.y - stage.shape(t.x, t.z)), t.name).toBeLessThan(0.35); for (const w of places(stage).walls) expect(Math.abs(w.y - stage.shape(w.x, w.z))).toBeLessThan(0.45);
  });
  it('P4 no tree grows in or against them', () => { const T = scatter.trees; for (const t of places(stage).things) { const [hx, hz] = HALF[t.name] ?? (t.wheels ? [0.9, 2.4] : [0.3, 0.3]), c = Math.cos(t.yaw), s = Math.sin(t.yaw); for (let i = 0; i < T.length; i += STRIDE) { const dx = T[i] - t.x, dz = T[i + 2] - t.z; if (dx * dx + dz * dz > 200) continue; const d = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - hx), Math.max(0, Math.abs(dx * s + dz * c) - hz)); expect(d, `${t.name} ${T[i + 5]}`).toBeGreaterThan(1); } } });
  it('P5 what a car could reach stops it, and nobody watches from inside', () => {
    const solid = (x: number, z: number, y: number): boolean => W.solid.some(o => { const b = o.box!, c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - o.x, dz = z - o.z; return Math.abs(dx * c - dz * s) <= b.hx && Math.abs(dx * s + dz * c) <= b.hz && y > o.y && y < o.y + o.h; });
    for (const t of W.things) if (HALF[t.name] || t.name === 'vending' || t.name.startsWith('shrine')) expect(solid(t.x, t.z, t.y + 0.7), t.name).toBe(true); for (const t of places(stage).things) if (t.name === 'torii') for (const u of [-1.38, 1.38]) expect(solid(t.x + Math.cos(t.yaw) * u, t.z - Math.sin(t.yaw) * u, t.y + 0.7)).toBe(true); for (const w of places(stage).walls) expect(solid(w.x, w.z, w.y + 0.4)).toBe(true);
    for (const q of crowdSpots(stage, scatter).seats) expect(solid(q.x, q.z, q.y + 0.5), `${q.s.toFixed(0)} m, ${q.e.toFixed(1)} m out`).toBe(false);
  });
});
it('P6 the older stages have none of it', () => { for (const f of ['stage', 'fast', 'givre', 'neiges']) { const P = places(new Stage(data(f))); expect(P.things.length + P.walls.length + P.open.length + P.lots.length).toBe(0); } });
