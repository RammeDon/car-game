/** The three roads after the winter mountain keep what they promise: a pass that goes down through 43 corners, dry hills full of small jumps, a narrow road of nothing but snow. */
import { beforeEach, describe, expect, it } from 'vitest';
import { Backward } from '../../src/game/course.ts';
import type { StageData } from '../../src/game/layout.ts';
import { buildScatter, STRIDE } from '../../src/game/scatter.ts';
import type { RoadPoint, Stage } from '../../src/game/stage.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { KIND, makeSample, SURFACES } from '../../src/physics/surface.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { loadStage, type StageName } from './stagedrive.ts';

const keep: Sim[] = [], NEW: StageName[] = ['kazemori', 'xerolithia', 'midvinter'];
/** What lies on the road: share of each kind, mean grip and mean rolling resistance. */
function lies(st: Stage): { share: (k: number) => number; mu: number; roll: number } { const g = makeSample(), c: Record<number, number> = {}, D = st.data; let n = 0, mu = 0, roll = 0; for (let s = D.startS; s < D.finishS; s += 3) { const w = st.at(st.w, s) / 2 - 0.1; for (let d = -w; d <= w; d += 0.4) { const q = st.place(s, d); st.sample(q.x, q.z, g); c[g.kind] = (c[g.kind] ?? 0) + 1; mu += g.mu; roll += g.roll; n++; } } return { share: k => (c[k] ?? 0) / n, mu: mu / n, roll: roll / n }; }
const height = (st: Stage): [up: number, down: number] => { let up = 0, down = 0; for (let i = st.data.startS; i < st.data.finishS; i++) { const d = st.py[i + 1] - st.py[i]; if (d > 0) up += d; else down -= d; } return [up, down]; };

/** Loading a stage puts its hills under the map, so every test takes the one it needs afresh. */
describe('Kazemori Pass', () => {
  let st = loadStage('kazemori'); const D = st.data; beforeEach(() => { st = loadStage('kazemori'); });
  it('L1 goes down all the way through 43 corners, with five hairpins in a row', () => {
    const [up, down] = height(st), bends = D.notes.filter(n => n.dir), hair = bends.map((n, i) => n.grade === 0 ? i : -1).filter(i => i >= 0); expect(up).toBeLessThan(1); expect(down).toBeGreaterThan(300); expect(bends.length).toBe(43); let row = 1, most = 1; for (let i = 1; i < hair.length; i++) { row = hair[i] === hair[i - 1] + 1 ? row + 1 : 1; most = Math.max(most, row); } expect(most).toBe(5); expect(new Backward(st).data.notes.filter(n => n.dir).length).toBeGreaterThanOrEqual(42);
  });
  it('L2 is dry tarmac from edge to edge', () => { const l = lies(st); expect(l.share(KIND.asphalt)).toBe(1); expect(l.mu).toBeCloseTo(SURFACES[KIND.asphalt].mu, 2); });
  it('L3 has a rail wherever a car could fall, and a gutter on the inside of every hairpin', () => {
    const rail = (s: number, side: number) => st.alps!.edges.some(e => e.kind !== 'bank' && (e.side > 0) === side > 0 && s >= e.from - 1 && s <= e.to + 1); let open = 0, all = 0; for (let s = D.startS; s < D.finishS; s += 4) for (const side of [1, -1]) { const w = st.at(st.w, s) / 2, y = st.at(st.py, s), q = st.place(s, side * (w + 7)); if (y - q.y < 2.5 || st.kv[s] * side > 1 / 40) continue; all++; if (!rail(s, side)) open++; } expect(all).toBeGreaterThan(300); expect(open / all).toBeLessThan(0.04);
    for (const n of D.notes) if (n.grade === 0 && n.dir) { const mid = Math.round(n.s + 14 + n.radius * n.angle / 57.3 / 2), w = st.at(st.w, mid) / 2, k = n.dir > 0 ? 0 : 1; expect(st.gutter[k][mid], `hairpin at ${n.s}`).toBe(1); const a = st.place(mid, n.dir * (w + 0.06)), b = st.place(mid, n.dir * (w + 0.34)); expect(a.y - b.y).toBeGreaterThan(0.06); }
  });
});
describe('Xerolithia', () => {
  let st = loadStage('xerolithia'); const D = st.data; beforeEach(() => { st = loadStage('xerolithia'); });
  it('L4 goes up and down, and has a small jump or crest behind nearly every bend', () => { const [up, down] = height(st); expect(up).toBeGreaterThan(90); expect(down).toBeGreaterThan(90); expect(D.notes.filter(n => n.extra === 'jump').length).toBeGreaterThanOrEqual(15); expect(D.notes.filter(n => n.extra).length).toBeGreaterThanOrEqual(25); });
  it('L5 is gravel that holds less and brakes more than that of the forest, and shakes the car harder', () => {
    const a = lies(st), b = lies(loadStage('stage')); expect(a.share(KIND.packed) + a.share(KIND.loose)).toBe(1); expect(a.mu).toBeLessThan(b.mu * 0.97); expect(a.roll).toBeGreaterThan(b.roll * 1.3); const rough = (q: Stage) => { let v = 0, n = 0; for (let s = 400; s < 1400; s += 1.7) { const p = q.place(s, 0.9); v += (q.height(p.x, p.z) - q.shape(p.x, p.z)) ** 2; n++; } return Math.sqrt(v / n); }; loadStage('stage'); const forest = rough(loadStage('stage')); expect(rough(loadStage('xerolithia'))).toBeGreaterThan(forest * 1.25);
  });
  it('L6 lifts a car off the ground more than ten times on the way, but never far', async () => {
    const S = loadStage('xerolithia'), sim = await Sim.create(S), c = sim.car, bot = new AutoDriver(S, c, 0.9), p = S.place(45, 0); keep.push(sim); c.reset(p.x, p.z, p.yaw); let air = 0, hops = 0, far = 0; for (let t = 0; t < 300 && bot.s < S.data.finishS; t += DT) { bot.update(DT); sim.step(); if (c.wheels.every(w => !w.contact)) air += c.speed * DT; else { if (air > 2) hops++; far = Math.max(far, air); air = 0; } } expect(hops).toBeGreaterThan(10); expect(far).toBeLessThan(34); expect(bot.offRoad).toBeLessThan(1);
  }, 60_000);
  it('L7 is strewn with rocks, none of them on the road', () => { const S = loadStage('xerolithia'), sc = buildScatter(S), p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; const rocks = sc.obstacles.filter(o => o.kind === 'rock' && !o.box); expect(rocks.length).toBeGreaterThan(700); for (const o of rocks) if (S.project(o.x, o.z, p)) expect(p.dist - S.at(S.w, p.s) / 2 - o.r).toBeGreaterThan(0.15); });
});
describe('Midvinter', () => {
  let st = loadStage('midvinter'); const D = st.data; beforeEach(() => { st = loadStage('midvinter'); });
  it('L8 is snow and nothing else, on a road narrower than all others, between two unbroken banks', () => { const l = lies(st); expect(l.share(KIND.snow)).toBe(1); expect(l.share(KIND.ice)).toBe(0); const mean = (q: Stage) => q.w.reduce((a, v) => a + v, 0) / q.n; expect(mean(st)).toBeLessThan(5); for (const o of ['stage', 'fast', 'givre', 'neiges', 'kazemori', 'xerolithia'] as const) expect(mean(st)).toBeLessThan(mean(loadStage(o)) - 0.6); for (const k of [0, 1] as const) for (let s = D.startS; s < D.finishS; s++) expect(st.banks[k][s]).toBeGreaterThan(0.4); });
  it('L9 on studs it holds about a fifth better than the snow of the mountain', () => { const g = makeSample(), q = st.place(900, 0.5); loadStage('midvinter').sample(q.x, q.z, g); expect(g.mu / SURFACES[KIND.snow].mu).toBeCloseTo(1.2, 2); });
  it('L10 a bank gives the car back to the road', async () => { const S = loadStage('midvinter'), sim = await Sim.create(S, { car: CAR_PHYSICS.car57 }), c = sim.car, p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; keep.push(sim); let at = 300; for (let s = 300; s < 4500; s++) { let k = 0; for (let i = s; i < s + 50; i++) k = Math.max(k, Math.abs(S.kv[i])); if (k < 0.003) { at = s; break; } } const q = S.place(at, S.at(S.w, at) / 2 - 1); c.reset(q.x, q.z, q.yaw + 6 / 57.3, 60 / 3.6, 2); let far = 0, tilt = 1; for (let i = 0; i < 2 / DT; i++) { sim.step(); S.project(c.px, c.pz, p); far = Math.max(far, p.dist - S.at(S.w, p.s) / 2); tilt = Math.min(tilt, c.U[1]); } expect(far).toBeLessThan(2); expect(tilt).toBeGreaterThan(0.75); });
});
it('L11 no steps in the ground beside any of them, also where two parts of the road meet', () => { for (const n of NEW) { const st = loadStage(n); let bad = 0; for (let s = 12; s < st.n - 12; s += 3) for (let d = -44; d <= 44; d += 1.1) { const q = st.place(s, d), h = st.shape(q.x, q.z); if (Math.max(Math.abs(st.shape(q.x + 0.05, q.z) - h), Math.abs(st.shape(q.x, q.z + 0.05) - h)) > 0.20) bad++; } expect(bad, n).toBe(0); } }, 30_000);
it('L12 they ask less of the graphics card than the first forest: fewer trees and plants, and no trunk near the road that one could not see coming', () => {
  const count = (n: StageName) => { const st = loadStage(n), s = buildScatter(st); return { st, s, trees: s.trees.length / STRIDE, plants: s.plants.length / STRIDE }; }, F = count('stage'); for (const n of NEW) { const q = count(n), p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; expect(q.trees, n).toBeLessThan(F.trees * 0.7); expect(q.plants, n).toBeLessThan(F.plants * 0.7); expect(q.trees).toBeGreaterThan(20_000); for (let i = 0; i < q.s.trees.length; i += STRIDE) if (q.st.project(q.s.trees[i], q.s.trees[i + 2], p)) expect(p.dist - q.st.at(q.st.w, p.s) / 2).toBeGreaterThan(2.2); }
}, 60_000);
it('L13 finds every place of a road where it is, also half way between two metres, so that no wheel and no line of paint jumps', () => {
  const p: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; for (const n of ['stage', 'fast', 'givre', 'neiges', ...NEW] as StageName[]) { const st = loadStage(n); let worst = 0, wide = 0; for (let s = 60; s < st.n - 60; s += 0.25) for (const d of [-2, 0, 2]) { const q = st.place(s, d); st.project(q.x, q.z, p); worst = Math.max(worst, Math.abs(p.s - s)); wide = Math.max(wide, Math.abs(p.d - d)); } expect(worst, n).toBeLessThan(0.05); expect(wide, n).toBeLessThan(0.05); }
}, 60_000);
it('L14 no two stages share a road', () => {
  const R = (['stage', 'fast', 'givre', 'neiges', ...NEW] as StageName[]).map(n => ({ n, d: loadStage(n).data as StageData })), turn = (d: StageData, i: number) => d.curv[i]; expect(new Set(R.map(q => `${q.d.seed}-${q.d.length}`)).size).toBe(R.length);
  for (const a of R) for (const b of R) if (a.n < b.n) { let same = 0, bent = 0; for (let i = 100; i < 4700; i += 5) if (Math.abs(turn(a.d, i)) > 0.004) { bent++; if (Math.abs(turn(a.d, i) - turn(b.d, i)) < 0.0005) same++; } expect(same / bent, `${a.n} and ${b.n}`).toBeLessThan(0.1); }
});
it('L15 the gutter of the pass comes and goes without a step, or a wheel in it would jump', () => {
  const st = loadStage('kazemori'); for (const [k, sd] of [[0, 1], [1, -1]] as const) { let last = NaN; for (let s = 60; s < st.n - 60; s += 0.25) { const q = st.place(s, sd * (st.at(st.w, s) / 2 + 0.34)), h = st.shape(q.x, q.z) - st.at(st.py, s); if (!Number.isNaN(last)) expect(Math.abs(h - last), `side ${k} at ${s} m`).toBeLessThan(0.035); last = h; } }
});
