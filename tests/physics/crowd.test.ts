import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { wayOf } from '../../src/game/course.ts';
import { CrowdLife, Mood, MOVES, type Passer } from '../../src/game/crowdlife.ts';
import { BEHIND, type CrowdSpots, crowdSpots, drawn, HIGH, LOW, OPEN, piles, Room, type Seat, STEEP, TOTAL } from '../../src/game/crowdspots.ts';
import { boxRoom, solidEdges } from '../../src/game/edges.ts';
import { buildScatter, type Scatter, STRIDE } from '../../src/game/scatter.ts';
import { type RoadPoint, Stage } from '../../src/game/stage.ts';

const load = (f: string) => { const stage = new Stage(JSON.parse(readFileSync(`public/assets/stage/${f}.json`, 'utf8'))), scatter = buildScatter(stage); return { f, stage, scatter, many: crowdSpots(stage, scatter, 'many') }; };

for (const f of ['stage', 'fast', 'givre', 'neiges', 'kazemori', 'xerolithia', 'midvinter']) describe(`spectators on ${f}`, () => {
  let stage: Stage, scatter: Scatter, many: CrowdSpots, S: Seat[]; const p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; beforeAll(() => { ({ stage, scatter, many } = load(f)); S = many.seats; }); // one after the other: the hills belong to the stage made last
  it('come in the numbers that were asked for, and a small crowd is a part of the large one', () => {
    const few = crowdSpots(stage, scatter, 'few'), at = new Set(S.map(q => `${q.x},${q.z}`)); expect(S.length).toBeGreaterThan(280); expect(S.length).toBeLessThanOrEqual(TOTAL.many); expect(few.seats.length).toBe(TOTAL.few); expect(few.seats.every(q => at.has(`${q.x},${q.z}`))).toBe(true); expect(crowdSpots(stage, scatter, 'off').seats.length).toBe(0);
    for (const c of [many, few]) { let n = 0; c.gatherings.forEach((g, i) => { expect(g.first).toBe(n); n += g.count; for (let k = g.first; k < g.first + g.count; k++) expect(c.seats[k].g).toBe(i); }); expect(n).toBe(c.seats.length); }
  });
  it('never stand on or near the road', () => { for (const q of S) { expect(stage.project(q.x, q.z, p)).toBe(true); const e = p.dist - stage.at(stage.w, p.s) / 2; expect(e).toBeGreaterThanOrEqual(BEHIND); if (e < OPEN) { const side = p.d > 0 ? 1 : -1; expect(stage.alps!.edges.some(g => (g.kind === 'wall' || g.kind === 'rail') && g.side === side && g.from <= p.s && g.to >= p.s)).toBe(true); } } });
  it('have their feet on the ground, on slopes one can stand on, where they see the road', () => { for (const q of S) { expect(Math.abs(q.y - drawn(stage, q.x, q.z))).toBeLessThan(1e-9); expect(Math.abs(q.y - stage.shape(q.x, q.z))).toBeLessThan(0.09); const r = 0.3; expect(Math.hypot(stage.shape(q.x + r, q.z) - stage.shape(q.x - r, q.z), stage.shape(q.x, q.z + r) - stage.shape(q.x, q.z - r)) / (2 * r)).toBeLessThanOrEqual(STEEP + 1e-9); const up = q.y - stage.at(stage.py, q.s); expect(up).toBeGreaterThan(LOW - 0.1); expect(up).toBeLessThan(HIGH + 0.1); } });
  it('are not in trees, stones, timber, walls or houses, nor in each other', () => {
    const T = scatter.trees, boxes = solidEdges(stage); for (const q of S) { for (let i = 0; i < T.length; i += STRIDE) { const dx = T[i] - q.x, dz = T[i + 2] - q.z; if (dx * dx + dz * dz < 1) expect(Math.hypot(dx, dz)).toBeGreaterThan(0.3 * Math.min(1, T[i + 3] * 1.5) + 0.15); } for (const o of scatter.obstacles) if (!o.box && Math.abs(o.x - q.x) < 2 && Math.abs(o.z - q.z) < 2) expect(Math.hypot(o.x - q.x, o.z - q.z)).toBeGreaterThan(o.r + 0.15); if (boxes.length) expect(boxRoom(boxes, q.x, q.z, q.y)).toBeGreaterThan(0.3); for (const t of piles(stage)) expect(Math.hypot(t.x - q.x, t.z - q.z)).toBeGreaterThan(0.9); }
    for (let i = 0; i < S.length; i++) for (let k = i + 1; k < S.length; k++) expect(Math.hypot(S[i].x - S[k].x, S[i].z - S[k].z)).toBeGreaterThan(0.6);
  });
  it('are the same every time, and for both directions', () => { const again = new Stage(JSON.parse(readFileSync(`public/assets/stage/${f}.json`, 'utf8'))), c = crowdSpots(again, buildScatter(again), 'many'); expect(c.seats).toEqual(S); void wayOf(stage, 'back').data; expect(crowdSpots(stage, scatter, 'many')).toBe(many); });
  it('stand behind tape, and nobody lost in front of it', () => { const R = new Room(stage, scatter); for (const g of many.gatherings) for (const t of g.tape) { expect(stage.project(t.x, t.z, p)).toBe(true); const e = p.dist - stage.at(stage.w, p.s) / 2; expect(e).toBeGreaterThan(OPEN - 1.2); expect(R.gap(t.x, t.z)).toBeGreaterThan(0.1); } expect(many.gatherings.filter(g => g.tape.length > 2).length).toBeGreaterThan(12); });
});

describe('what spectators do', () => {
  const { stage, many } = load('stage'), g = many.gatherings.reduce((a, q) => q.kind === 'corner' && q.count > a.count ? q : a, many.gatherings.find(q => q.kind === 'corner')!), set = { night: false, winter: false, snow: false };
  const own = [...many.seats.slice(g.first, g.first + g.count).keys()].map(k => k + g.first), HAPPY = new Set(['clap', 'clap2', 'cheer', 'cheer2', 'wave', 'wave2', 'jump', 'fists', 'film', 'film2', 'photo', 'flag', 'swing', 'bell', 'horn', 'point']);
  const car: Passer = { x: 0, z: 0, vx: 0, vz: 0 }, drive = (L: CrowdLife, from: number, to: number, v: number, d = 0, each: (s: number) => void = () => undefined) => { for (let s = from, w = v; s < to; s += w / 60) { w += Math.max(-9 / 60, Math.min(4 / 60, Math.min(v, ...[0, 6, 12, 20].map(a => Math.sqrt(9 / Math.max(0.004, Math.abs(stage.at(stage.kv, s + a)))) + a * 0.35)) - w)); const p = stage.place(s, d); car.x = p.x; car.z = p.z; car.vx = Math.sin(p.yaw) * w; car.vz = Math.cos(p.yaw) * w; L.step(1 / 60, car); each(s); } }, wait = (L: CrowdLife, t: number) => { car.x = car.z = 5000; car.vx = car.vz = 0; for (let i = 0; i < t * 60; i++) L.step(1 / 60, car); };
  const happy = (L: CrowdLife) => own.filter(i => HAPPY.has(MOVES[L.now[i]])).length / own.length;
  it('wait, cheer when the car comes, and calm down again', () => { const L = new CrowdLife(many.seats, many.gatherings, set); wait(L, 20); expect(happy(L)).toBeLessThan(0.2); let best = 0, loud = 0; drive(L, g.s - 260, g.s + 60, 22, 0, s => { if (Math.abs(s - g.s) < 12) { best = Math.max(best, happy(L)); loud = Math.max(loud, L.joy[many.seats[own[0]].g]); } }); expect(best).toBeGreaterThan(0.55); expect(loud).toBeGreaterThan(g.count * 0.2); wait(L, 40); expect(happy(L)).toBeLessThan(0.2); });
  it('look after the car', () => { const L = new CrowdLife(many.seats, many.gatherings, set); wait(L, 5); let off = 0, n = 0; drive(L, g.s - 60, g.s + 25, 18, 0, s => { if (Math.abs(s - g.s) > 15) return; for (const i of own) { if (L.mood[i] === Mood.back || L.mood[i] === Mood.home || L.now[i] === MOVES.indexOf('sit')) continue; const q = many.seats[i], a = Math.atan2(car.x - q.x, car.z - q.z), e = a - L.yaw[i] - L.look[i]; off += Math.abs(Math.atan2(Math.sin(e), Math.cos(e))); n++; } }); expect(off / n).toBeLessThan(0.45); });
  it('do not move in step', () => { const L = new CrowdLife(many.seats, many.gatherings, set); wait(L, 9); const t = own.map(i => ((L.time - L.began[i]) * L.pace[i]).toFixed(2)); expect(new Set(t).size).toBeGreaterThan(own.length * 0.8); });
  it('get out of the way of a sliding car, are never touched, and come back', () => {
    const L = new CrowdLife(many.seats, many.gatherings, set); wait(L, 5); const m = many.seats.slice(g.first, g.first + g.count).find(q => q.job === 'fan' && q.room > 1.5)!, c = { x: m.x - m.ax * 26, z: m.z - m.az * 26 }; let near = 99, moved = 0; car.vx = m.ax * 14; car.vz = m.az * 14; for (let i = 0; i < 60 * 1.75; i++) { car.x = c.x + car.vx * i / 60; car.z = c.z + car.vz * i / 60; L.step(1 / 60, car); for (const k of own) { const q = many.seats[k]; near = Math.min(near, Math.hypot(q.x + L.ox[k] - car.x, q.z + L.oz[k] - car.z)); moved = Math.max(moved, Math.hypot(L.ox[k], L.oz[k])); } } expect(near).toBeGreaterThan(1.9); expect(moved).toBeGreaterThan(1);
    wait(L, 30); for (const k of own) expect(Math.hypot(L.ox[k], L.oz[k])).toBeLessThan(0.05);
  });
  it('take little time', () => { const L = new CrowdLife(many.seats, many.gatherings, set), t = performance.now(); drive(L, g.s - 200, g.s + 100, 25); const steps = 300 / 25 * 60; expect((performance.now() - t) / steps).toBeLessThan(0.3); });
});
