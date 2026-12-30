/** The championship: rivals who drive their own race, points that add up, and a season that survives closing the page, damage and a change of heart. */
import { describe, expect, it } from 'vitest';
import { BRANDS } from '../../src/game/brands.ts';
import { Career, GIVEN_UP, lineUp, POINTS, POWER } from '../../src/game/career/career.ts';
import { DRIVERS, rivalsOf, seatOf, YOU } from '../../src/game/career/drivers.ts';
import { carFor, fieldOf, gradeOf, type Level, LEVELS, nth, rankOf, single } from '../../src/game/career/field.ts';
import { CARS, carOf } from '../../src/game/cars.ts';
import { RALLIES, STAGES } from '../../src/game/stages.ts';
import { cardOf } from '../../src/game/ui/cards.ts';

const shelf = (start: Record<string, string> = {}) => { const m = new Map(Object.entries(start)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, gold = (id: string, g = 'X') => cardOf(id).medals[`forward/${g}`][2];
/** Drives whole stages at a share of the gold time. */
const go = (C: Career, stages: number, share = 1) => { for (let i = 0; i < stages && C.next; i++) C.finish(gold(C.next.id, C.season!.group) * share); };
const fresh = (level: Level = 'medium', store: ReturnType<typeof shelf> | null = null, dice = 0.42) => { const C = new Career(store, () => 1000, () => dice); C.begin('oroshi', 'X', level); return C; };

describe('the calendar', () => {
  it('K1 has seven weekends of four stages, every stage of the game once, and each weekend in one landscape', () => {
    expect(RALLIES.length).toBe(7); const all = RALLIES.flatMap(r => r.stages.map(s => s.id)); expect(all.length).toBe(28); expect(new Set(all).size).toBe(28); expect(new Set(STAGES.map(s => s.id))).toEqual(new Set(all));
    for (const r of RALLIES) { expect(r.stages.length).toBe(4); expect(new Set(r.stages.map(s => STAGES.find(g => g.id === s.id)!.land)).size).toBe(1); }
  });
});
describe('the field', () => {
  it('K2 is nineteen others in five teams of four, all in cars of the same group, and the junior of the own team stays at home', () => {
    expect(DRIVERS.length).toBe(20); expect(new Set(DRIVERS.map(d => d.id)).size).toBe(20); for (const b of BRANDS) { expect(DRIVERS.filter(d => d.brand === b.id).length).toBe(4); for (const g of ['Z', 'X', 'S']) { const f = fieldOf({ stage: 'forest', dir: 'forward', night: false, group: g, level: 'medium', brand: b.id, seed: 1 }); expect(f.length).toBe(19); expect(f.some(d => d.driver === seatOf(b.id).id)).toBe(false); for (const d of f) { expect(carOf(d.car).group).toBe(g); expect(carOf(d.car).brand.id).toBe(DRIVERS.find(q => q.id === d.driver)!.brand); } } }
  });
  it('K3 drives the same times whenever one looks, others on another day, and every sector takes time', () => {
    const o = { stage: 'gorges', dir: 'back' as const, night: true, group: 'S', level: 'hard' as const, brand: 'harlan', seed: 77 }; expect(fieldOf(o)).toEqual(fieldOf(o)); expect(fieldOf({ ...o, seed: 78 })).not.toEqual(fieldOf(o)); expect(single('forest', 'forward', false, 'car17', 'easy')).toEqual(single('forest', 'forward', false, 'car17', 'easy'));
    for (const s of STAGES) for (const dir of ['forward', 'back'] as const) { const f = single(s.id, dir, false, 'car12', 'medium'); for (let i = 1; i < f.length; i++) expect(f[i].at[3]).toBeGreaterThanOrEqual(f[i - 1].at[3]); for (const d of f) { expect(d.at.length).toBe(4); d.at.forEach((t, i) => expect(t - (i ? d.at[i - 1] : 0), `${s.id} ${dir} ${d.driver} sector ${i + 1}`).toBeGreaterThan(d.at[3] * 0.12)); } }
  });
  it('K4 keeps four distinct fields at day and night, including a beatable Extreme', () => {
    expect(LEVELS.map(l => l.id)).toEqual(['easy', 'medium', 'hard', 'extreme']);
    const results = LEVELS.map(() => ({ first: [] as number[], tenth: [] as number[], last: [] as number[] }));
    for (const stage of STAGES) for (const group of ['Z', 'X', 'S']) for (const dir of ['forward', 'back'] as const) {
      const [bronze, silver, gold] = cardOf(stage.id).medals[`${dir}/${group}`];
      for (let k = 0; k < 8; k++) {
        const name = `${stage.id} ${dir} ${group} seed ${k}`;
        const winners = LEVELS.map(({ id: level }, i) => {
          const field = fieldOf({ stage: stage.id, dir, night: k % 2 === 1, group, level, brand: 'skarv', seed: k * 31 + 7 });
          const time = (rank: number) => field[rank - 1].at[3];
          results[i].first.push(time(1) / gold);
          results[i].tenth.push(time(10) / gold);
          results[i].last.push(time(19) / gold);
          return time(1);
        });
        const [easy, medium, hard, extreme] = winners;
        expect(bronze > easy && easy > silver && easy > medium && medium > hard && hard > gold, name).toBe(true);
        expect(extreme > gold / 1.004 && extreme < gold * 1.005 && extreme < hard, name).toBe(true);
      }
    }
    const [E, M, H, X] = results;
    expect(mean(E.first)).toBeCloseTo(1.09, 2);
    expect(mean(M.first)).toBeCloseTo(1.05, 2);
    expect(mean(H.first)).toBeCloseTo(1.014, 2);
    expect(mean(X.first)).toBeLessThan(1);
    expect(mean(X.tenth)).toBeGreaterThan(1.01);
    expect(mean(X.tenth)).toBeLessThan(1.04);
    for (const pos of ['tenth', 'last'] as const) {
      expect(mean(X[pos])).toBeLessThan(mean(H[pos]));
      expect(mean(H[pos])).toBeLessThan(mean(M[pos]));
      expect(mean(M[pos])).toBeLessThan(mean(E[pos]));
    }
  });
  it('K4b Extreme rewards near-perfect driving across a whole season', () => {
    for (const dice of [0.03, 0.41, 0.85]) {
      const precise = fresh('extreme', null, dice), late = fresh('extreme', null, dice);
      go(precise, 28, 1 / 1.004);
      go(late, 28, 1.01);
      expect(precise.past[0]).toMatchObject({ place: 1, wins: 7 });
      expect(late.past[0].place).toBeGreaterThan(3);
      expect(late.past[0].wins).toBe(0);
    }
  });
  it('K5 nobody wins everything: several champions and several winning makers over many years', () => {
    const who = new Map<string, number>(), teams = new Map<string, number>(), N = 60; for (let q = 0; q < N; q++) { const C = fresh('medium', null, q / N + 0.001); go(C, 28, 1.4); const t = C.table(); who.set(t[0].id, (who.get(t[0].id) ?? 0) + 1); teams.set(C.teams()[0].brand, (teams.get(C.teams()[0].brand) ?? 0) + 1); } expect(who.size).toBeGreaterThanOrEqual(4); expect(Math.max(...who.values()) / N).toBeLessThan(0.55); expect(teams.size).toBeGreaterThanOrEqual(3);
  });
});
describe('the season', () => {
  it('K6 adds up: stages to weekends, weekends to points, points to the table, and the last stage pays five more', () => {
    const C = fresh(); go(C, 8, 1.01); expect(C.done).toBe(2); for (const r of [0, 1]) {
      const L = C.rally(r), S = [0, 1, 2, 3].map(i => C.stage(r, i)), P = C.scores(r); expect(L.length).toBe(20); for (const l of L) expect(l.time).toBe(S.reduce((a, s) => a + s.find(q => q.id === l.id)!.time, 0)); for (let i = 1; i < 20; i++) expect(L[i].time).toBeGreaterThanOrEqual(L[i - 1].time);
      for (const p of P) { expect(p.power).toBe(POWER[S[3].find(q => q.id === p.id)!.place - 1] ?? 0); expect(p.points).toBe((POINTS[p.place - 1] ?? 0) + p.power); } expect(P.reduce((a, p) => a + p.points, 0)).toBe([...POINTS, ...POWER].reduce((a, b) => a + b, 0));
    }
    const T = C.table(); for (const t of T) { expect(t.points).toBe(t.each.reduce((a, b) => a + b, 0)); expect(t.each.length).toBe(2); } for (let i = 1; i < 20; i++) expect(T[i].points).toBeLessThanOrEqual(T[i - 1].points); const best = (r: number, b: string) => C.scores(r).filter(q => q.brand === b).map(q => q.points).sort((x, y) => y - x).slice(0, 2).reduce((x, y) => x + y, 0); for (const t of C.teams()) expect(t.points).toBe(best(0, t.brand) + best(1, t.brand));
  });
  it('K7 the player starts for the junior, always in the same car, and drives every stage of the calendar in its order', () => {
    const C = fresh(); expect(C.car).toBe(carFor('oroshi', 'X')); expect(carOf(C.car).id).toBe('car12'); const seen: string[] = []; while (C.next) { const n = C.next; expect(n.id).toBe(RALLIES[n.rally].stages[n.stage].id); expect(n.last).toBe(n.stage === 3); seen.push(n.id); C.finish(250); } expect(seen).toEqual(RALLIES.flatMap(r => r.stages.map(s => s.id))); expect(C.over).toBe(true); expect(C.past.length).toBe(1); expect(C.past[0].place).toBe(C.table().find(q => q.id === YOU)!.place); C.finish(1); expect(C.season!.runs.flat().length).toBe(28);
  });
  it('K8 the others do not care what the player does: a slow and a fast run meet the same times', () => { const A = fresh(), B = fresh(); go(A, 9, 0.9); go(B, 9, 1.5); expect(A.field()).toEqual(B.field()); for (const [i, id] of A.season!.crew.entries()) if (id !== YOU) for (let s = 0; s < 4; s++) expect(A.season!.runs[0][s][i]).toBe(B.season!.runs[0][s][i]); });
  it('K9 fresh starts: as many as one likes, three, or one, and all of them back on the next weekend', () => {
    for (const l of LEVELS) { const C = fresh(l.id); expect(C.left).toBe(l.again); const n = l.again ?? 9; for (let i = 0; i < n; i++) expect(C.again()).toBe(true); expect(C.again()).toBe(l.again === null); go(C, 3); expect(C.left).toBe(l.again === null ? null : 0); go(C, 1); expect(C.left).toBe(l.again); }
  });
  it('K10 who gives a stage up is last by a minute, but still in the rally', () => { const C = fresh(); go(C, 1); const slow = Math.max(...C.field().map(d => d.at[3])), t = C.giveUp(); expect(t).toBeCloseTo(slow + GIVEN_UP, 3); expect(C.stage(0, 1).at(-1)!.id).toBe(YOU); expect(C.next!.stage).toBe(2); const D = fresh(); expect(D.giveUp(900), 'never better than going on').toBe(900 + GIVEN_UP); });
  it('K11 level on points: more wins count, then more second places; level on time: the same place', () => {
    const C = fresh(); go(C, 28, 1.2); const s = C.season!, L = s.crew.length, order = (first: number[]): number[] => { const rest = Array.from({ length: L }, (_, i) => i).filter(i => !first.includes(i)); return [...first, ...rest]; }, times = (o: number[]) => { const t = new Array<number>(L); o.forEach((i, p) => { t[i] = 100_000 + p * 1000; }); return t; };
    // One wins and scores nothing after that, the other collects the same points without a win
    s.plan = s.plan.slice(0, 3); s.runs = [times(order([1, 2])), times(order([3, 4, 5, 6, 7, 2])), times(order([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))].map(t => [t, t, t, t.map(() => 100_000)]); const T = C.table(), a = T.find(q => q.id === s.crew[1])!, b = T.find(q => q.id === s.crew[2])!; expect(a.wins).toBe(1); expect(b.wins).toBe(0); expect(b.points - 15).toBeLessThan(a.points); expect(C.stage(0, 3).every(q => q.place === 1)).toBe(true);
    const U = lineUp([{ driver: 'vogt', car: 'car63', at: [1, 2, 3, 100] }], 'skarv', 100); expect(U.map(q => q.place)).toEqual([1, 1]);
  });
});
describe('keeping it', () => {
  it('K12 goes on exactly where it was after closing the page, in the middle of a weekend too', () => { const box = shelf(), A = fresh('hard', box); go(A, 6, 0.98); A.again(); const B = new Career(box, () => 1000); expect(B.season).toEqual(A.season); expect(B.next).toEqual(A.next); expect(B.left).toBe(0); expect(B.field()).toEqual(A.field()); go(A, 22); go(B, 22); expect(B.table()).toEqual(A.table()); expect(new Career(box).past).toEqual(A.past); });
  it('K13 leaving a team wipes the season and nothing else; the next one has the next number', () => { const box = shelf(), C = fresh('easy', box); go(C, 28); C.begin('causse', 'S', 'medium'); expect(C.season!.number).toBe(2); expect(C.season!.crew).not.toContain(seatOf('causse').id); go(C, 5); C.leave(); expect(C.season).toBe(null); expect(C.next).toBe(null); expect(C.field()).toEqual([]); const D = new Career(box); expect(D.season).toBe(null); expect(D.past.length).toBe(1); });
  it('K14 damage does not stop the game: what cannot be read is left out, what is complete stays', () => {
    const box = shelf(), C = fresh('medium', box); go(C, 7); const text = box.m.get('grus-career-1')!, load = (t: string) => new Career(shelf({ 'grus-career-1': t })), bent = (f: (q: { season: NonNullable<Career['season']>; past: unknown }) => void) => { const q = JSON.parse(text); f(q); return load(JSON.stringify(q)); };
    for (const t of ['', '{', 'null', '7', '[]', '"x"', '{"season":5,"past":7}', text.slice(0, 900)]) { const D = load(t); expect(D.season).toBe(null); expect(D.past).toEqual([]); } expect(bent(q => { q.season.brand = 'saab'; }).season).toBe(null); expect(bent(q => { q.season.plan[2].stages[1].id = 'moon'; }).season).toBe(null); expect(bent(q => { q.season.crew[4] = q.season.crew[5]; }).season).toBe(null);
    const D = bent(q => { q.season.runs[1][1] = [1, 2, 3]; }); expect(D.season!.runs.map(r => r.length)).toEqual([4, 1]); expect(D.next!.stage).toBe(1); const E = bent(q => { q.season.runs[0][2][3] = null as unknown as number; }); expect(E.season!.runs.map(r => r.length)).toEqual([2]); expect(bent(q => { q.past = [{ brand: 'skarv', group: 'X', level: 'easy', place: 3, points: 90, number: 1 }, { brand: '?' }, null]; }).past.length).toBe(1);
  });
  it('K14b a season keeps its people when a later version gives the seat of somebody else', () => { const box = shelf(), C = fresh('medium', box); go(C, 2); const q = JSON.parse(box.m.get('grus-career-1')!), i = q.season.crew.indexOf('arakawa'); q.season.crew[i] = seatOf('oroshi').id; const D = new Career(shelf({ 'grus-career-1': JSON.stringify(q) })); go(D, 26); expect(D.over).toBe(true); expect(D.table().some(t => t.id === seatOf('oroshi').id)).toBe(true); });
  it('K15 a browser that keeps nothing, or throws, does no harm', () => { const C = new Career({ getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } }); C.begin('skarv', 'Z', 'easy'); go(C, 28); expect(C.over).toBe(true); });
});
it('K16 places are counted like people do it', () => { expect([1, 2, 3, 4, 11, 12, 13, 20, 21].map(nth)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '20th', '21st']); expect(rankOf(5, [4, 5, 6])).toBe(2); expect(rivalsOf('skarv').length).toBe(19); expect(gradeOf('nonsense').id).toBe('medium'); expect(CARS.length).toBe(15); });
