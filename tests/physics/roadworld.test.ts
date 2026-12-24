import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { wayOf } from '../../src/game/course.ts';
import { onLane } from '../../src/game/lanes.ts';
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
