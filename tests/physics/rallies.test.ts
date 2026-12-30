/** The twenty-one roads that turned seven landscapes into seven weekends: sound ground, a road that can be driven, a character of its own each, and no more to draw than the ones that were there. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Direction, wayOf } from '../../src/game/course.ts';
import { solidEdges } from '../../src/game/edges.ts';
import { baseHeight, type StageData, WORLD } from '../../src/game/layout.ts';
import { Limits } from '../../src/game/limits.ts';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { buildScatter, STRIDE } from '../../src/game/scatter.ts';
import { usualCar } from '../../src/game/setups.ts';
import { type RoadPoint, Stage } from '../../src/game/stage.ts';
import { RALLIES, roadOf, STAGES, stageOf } from '../../src/game/stages.ts';
import { cardOf } from '../../src/game/ui/cards.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';

const data = (id: string): StageData => JSON.parse(readFileSync(`public/assets/stage/${stageOf(id).file}`, 'utf8')) as StageData, OLD = ['forest', 'fast', 'midvinter', 'givre', 'neiges', 'kazemori', 'xerolithia'], NEW = STAGES.map(s => s.id).filter(id => !OLD.includes(id)), point = (): RoadPoint => ({ s: 0, d: 0, i: 0, dist: 0 });
const bends = (D: StageData) => D.notes.filter(n => n.dir), hairpins = (D: StageData) => bends(D).filter(n => n.grade === 0).length, jumps = (D: StageData) => D.notes.filter(n => n.extra === 'jump' || n.extra === 'big').length, fall = (D: StageData) => D.y[D.startS] - D.y[D.finishS];

it('R1 there are twenty-one of them, four roads to every weekend, and no two are the same road', () => {
  expect(NEW.length).toBe(21); const all = STAGES.map(s => ({ id: s.id, d: data(s.id) })); expect(new Set(all.map(q => `${q.d.seed}-${q.d.length}`)).size).toBe(28);
  for (const a of all) for (const b of all) if (a.id < b.id) { let same = 0, bent = 0; for (let i = 100; i < Math.min(a.d.length, b.d.length); i += 5) if (Math.abs(a.d.curv[i]) > 0.004) { bent++; if (Math.abs(a.d.curv[i] - b.d.curv[i]) < 0.0005) same++; } expect(same / bent, `${a.id} and ${b.id}`).toBeLessThan(0.12); }
  for (const r of RALLIES) { const km = r.stages.map(s => cardOf(s.id).km), sum = km.reduce((a, b) => a + b, 0); expect(sum, r.id).toBeGreaterThan(17); expect(sum, r.id).toBeLessThan(26); expect(Math.min(...km), r.id).toBeGreaterThan(3.9); }
});
it('R2 each is what its line on the screen says', () => {
  const D = Object.fromEntries(NEW.map(id => [id, data(id)])) as Record<string, StageData>, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, run = (q: StageData) => { const l: number[] = []; let a = 0; for (let i = 0; i <= q.curv.length; i++) if (i === q.curv.length || Math.abs(q.curv[i]) > 0.0012) { l.push(i - a); a = i + 1; } return l.sort((x, y) => y - x); };
  expect(hairpins(D.kvarn)).toBe(4); expect(jumps(D.alg)).toBe(3); expect(D.mosse.mud.filter(m => m > 0.3).length / D.mosse.mud.length).toBeGreaterThan(0.2); expect(fall(D.lithari)).toBeGreaterThan(280); expect(fall(D.kakovouni)).toBeLessThan(-240); expect(hairpins(D.kakovouni)).toBe(8); expect(mean(D.meltemi.width)).toBeGreaterThan(mean(D.lithari.width) + 0.5);
  expect(run(D.flygrakan).filter(l => l > 540).length).toBeGreaterThanOrEqual(3); expect(jumps(D.sjubackar)).toBe(10); expect(bends(D.storsvangen).filter(n => n.radius > 95).length).toBeGreaterThanOrEqual(12); expect(fall(D.yonaki)).toBeLessThan(-270); expect(hairpins(D.yonaki)).toBeGreaterThanOrEqual(6); expect(fall(D.takigawa)).toBeGreaterThan(360); expect(hairpins(D.takigawa)).toBe(3); expect(bends(D.tengu).length).toBe(46);
  expect(hairpins(D.lacets)).toBe(11); expect(hairpins(D.gorges)).toBeLessThanOrEqual(3); expect(fall(D.combe)).toBeGreaterThan(340); expect(D.combe.alps!.houses.every(h => h.s > D.combe.finishS - 260)).toBe(true); const snow = (q: StageData, a: number, b: number) => { const L = q.finishS - q.startS; return mean(q.alps!.snow.slice(q.startS + L * a, q.startS + L * b)); }; expect(snow(D.glacier, 0, 0.3)).toBe(1); expect(snow(D.glacier, 0.5, 1)).toBe(0); expect(snow(D.colblanc, 0, 0.2)).toBe(0); expect(snow(D.colblanc, 0.4, 1)).toBe(1); expect(snow(D.refuge, 0, 1)).toBe(1); expect(D.refuge.alps!.lumps!.length).toBe(0);
  expect(hairpins(D.isalven)).toBe(0); expect(hairpins(D.vargsparet)).toBe(5); expect(bends(D.vargsparet).length).toBe(40); expect(mean(D.vargsparet.width)).toBeLessThan(mean(data('midvinter').width)); expect(D.norrsken.length).toBeGreaterThan(6000);
});
for (const id of NEW) describe(id, () => {
  it('R3 ground without steps or seams, and every place of the road is found where it is', () => {
    const st = new Stage(data(id)), p = point(); let steps = 0, along = 0, across = 0; for (let s = 12; s < st.n - 12; s += 3) for (let d = -44; d <= 44; d += 1.1) { const q = st.place(s, d), h = st.shape(q.x, q.z); if (Math.max(Math.abs(st.shape(q.x + 0.05, q.z) - h), Math.abs(st.shape(q.x, q.z + 0.05) - h)) > 0.20) steps++; } expect(steps).toBe(0);
    for (let s = 60; s < st.n - 60; s += 0.5) for (const d of [-2, 0, 2]) { const q = st.place(s, d); st.project(q.x, q.z, p); along = Math.max(along, Math.abs(p.s - s)); across = Math.max(across, Math.abs(p.d - d)); } expect(along).toBeLessThan(0.05); expect(across).toBeLessThan(0.05);
    if (st.alps) return; const drawn = (x: number, z: number) => st.project(x, z, p) ? st.shape(x, z) : baseHeight(x, z), at = (x: number, z: number) => st.project(x, z, p) ? p.s : -1e4, half = WORLD / 2 - 20; let worst = 0; for (let z = -half; z < half; z += 4) { let prev = at(-half, z); for (let x = -half + 2; x < half; x += 2) { const c = at(x, z); if (Math.abs(c - prev) > 8) { let lo = x - 2, hi = x, il = prev; for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2, im = at(m, z); if (Math.abs(im - il) > Math.abs(im - c)) hi = m; else { lo = m; il = im; } } worst = Math.max(worst, Math.abs(drawn(hi, z) - drawn(lo, z))); } prev = c; } } expect(worst).toBeLessThan(0.05);
  }, 60_000);
  it('R4 nothing stands on the road, and there is no more to draw than on the roads of old', () => {
    const st = new Stage(data(id)), sc = buildScatter(st), p = point(), most = { forest: [112_000, 275_000], hellas: [62_000, 175_000], touge: [62_000, 180_000], alps: [62_000, 48_000], midvinter: [64_000, 9_000] }[st.land]; expect(sc.trees.length / STRIDE).toBeLessThan(most[0]); expect(sc.plants.length / STRIDE).toBeLessThan(most[1]); expect(sc.trees.length / STRIDE).toBeGreaterThan(10_000);
    for (const o of sc.obstacles) if (!o.box && !o.id && st.project(o.x, o.z, p)) expect(p.dist - st.at(st.w, p.s) / 2 - o.r, `${o.kind} at ${p.s.toFixed(0)} m`).toBeGreaterThan(0.15);
  }, 60_000);
  // The strongest car with two driven wheels one way and the most ordinary one the other: whoever cannot drive a road here cannot drive it at all. All fifteen drive all of them in tools/stage/balance.ts
  for (const [dir, car] of [['forward', 'car17'], ['back', 'car52']] as [Direction, string][]) it(`R5 ${dir}, ${car}: home without being sent back`, async () => {
    const st = new Stage(data(id)), way = wayOf(st, dir), sim = await Sim.create(st, { car: usualCar(CAR_PHYSICS[car], roadOf(id)), obstacles: solidEdges(st) }), c = sim.car, W = way.data, q = way.place(W.startS, 0), bot = new AutoDriver(way, c, 0.85), limits = new Limits(way); c.reset(q.x, q.z, q.yaw, 0, 1); limits.reset(W.startS); let t = 0, sent = 0, tilt = 1; while (t < 420 && bot.s < W.finishS && !bot.stuck) { bot.update(DT); sim.step(); t += DT; tilt = Math.min(tilt, c.U[1]); const v = limits.update(c, DT); if (v !== 'ok' && v !== 'warn') sent++; }
    sim.world.free(); expect(bot.s).toBeGreaterThanOrEqual(W.finishS); expect(sent).toBe(0); expect(tilt).toBeGreaterThan(0.6);
  }, 90_000);
});
