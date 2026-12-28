/** The workshop: every setting changes the car the way its text says, and nothing breaks at the ends of the scale. */
import { describe, expect, it } from 'vitest';
import { measure } from '../../src/game/measure.ts';
import { MOST, plain, Setups } from '../../src/game/setups.ts';
import { clean, isStreet, READY, SLIDERS, speedIn, TABS, tabsFor, type Tune, tuned } from '../../src/game/tuning.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { KIND, TestGround } from '../../src/physics/surface.ts';
import { CAR_PHYSICS } from '../../src/physics/vehicle.ts';
const C = CAR_PHYSICS, m = (id: string, t: Tune, ground = 'gravel') => measure(tuned(C[id], t), ground), ends = async (id: string, key: string, ground = 'gravel') => [await m(id, { [key]: -10 }, ground), await m(id, { [key]: 10 }, ground)];
describe('tuning', () => {
  it('T1 nothing set is the car from the factory, and only parts the car has can be set', () => {
    expect(tuned(C.car17, {})).toBe(C.car17); const keys = (id: string) => tabsFor(C[id]).flatMap(t => t.list.map(s => s.key)); expect(keys('car17')).toContain('boost'); expect(keys('car17')).toContain('split'); for (const id of ['car30', 'car6']) { expect(keys(id)).not.toContain('boost'); expect(keys(id)).not.toContain('split'); } expect(keys('car30')).not.toContain('lockF'); expect(keys('car6')).not.toContain('lockR');
    expect(tuned(C.car30, { boost: 10, split: -10 }).vehicle.frontShare).toBe(0); expect(new Set(SLIDERS.map(s => s.key)).size).toBe(SLIDERS.length); for (const t of TABS) for (const s of t.list) for (const id of Object.keys(C)) if (!s.has || s.has(C[id])) for (const v of [-10, 0, 10]) expect(s.show?.(tuned(C[id], { [s.key]: v })) ?? 'x').not.toMatch(/NaN|undefined/);
  });
  it('T2 gears: short pulls, long runs', async () => { const [a, b] = await ends('car17', 'final'); expect(a.to100).toBeLessThan(b.to100 - 0.3); expect(b.top).toBeGreaterThan(a.top + 40); expect(speedIn(tuned(C.car17, { gear3: 10 }), 2)).toBeGreaterThan(speedIn(C.car17, 2) * 1.1); });
  it('T3 boost: more power, and a longer wait for it', async () => {
    const [a, b] = await ends('car17', 'boost', 'tarmac'); expect(b.to100).toBeLessThan(a.to100 - 0.15); const lag = async (v: number) => { const s = await Sim.create(new TestGround(6, 0), { car: tuned(C.car17, { boost: v }) }), c = s.car; c.autoShift = false; c.reset(0, 0, 0, 14, 3); for (let i = 0; i < 0.8 / DT; i++) s.step(); c.input.throttle = 1; let t = 0; while (c.engine.boost < 1 && t < 5) { s.step(); t += DT; } return t; }; expect(await lag(10)).toBeGreaterThan(await lag(-10) + 0.05);
  });
  it('T4 pressure: high for tarmac, low for loose ground', async () => { const both = (n: number) => ({ pressF: n, pressR: n }), hi = await m('car17', both(7), 'tarmac'), lo = await m('car17', both(-7), 'tarmac'); expect(hi.grip).toBeGreaterThan(lo.grip + 0.02); const hs = await m('car17', both(7), 'snow'), ls = await m('car17', both(-7), 'snow'); expect(ls.stop).toBeLessThan(hs.stop); });
  it('T5 balance: rear bar and power split turn the car round, front bar holds it', async () => { const bar = await ends('car17', 'barR'), front = await ends('car17', 'barF'), split = await ends('car17', 'split'); expect(bar[1].lift).toBeGreaterThan(bar[0].lift + 0.05); expect(front[1].power).toBeLessThan(front[0].power); expect(split[1].power).toBeLessThan(split[0].power - 0.1); });
  it('T6 engine braking and brake force shorten the way to a stop', async () => { const e = await ends('car30', 'braking'), b = await ends('car17', 'brake', 'tarmac'); expect(e[1].stop).toBeLessThan(e[0].stop); expect(b[1].stop).toBeLessThan(b[0].stop - 3); });
  it('T7 at both ends of every setting, and with all of them at once, the car stays on its wheels', async () => {
    for (const id of Object.keys(C)) for (const v of [-10, 10]) { const car = tuned(C[id], Object.fromEntries(SLIDERS.map(s => [s.key, v]))), s = await Sim.create(new TestGround(isStreet(id) ? KIND.asphalt : KIND.loose, 1.5, (_x, z) => z > 40 && z < 50 ? (z - 40) * 0.07 : 0), { car }), c = s.car; c.reset(0, 0, 0); let distance = 0; for (let i = 0; i < 9 / DT; i++) { const t = i * DT; c.input.throttle = t < 5 ? 1 : 0; c.input.steer = t > 2 ? 0.25 * Math.sin(t * 1.5) : 0; c.input.brake = t > 6.5 ? 0.8 : 0; s.step(); distance += c.speed * DT; } expect(Number.isFinite(c.px + c.vy), `${id} ${v}`).toBe(true); expect(c.U[1], `${id} ${v}`).toBeGreaterThan(0.8); expect(isStreet(id) ? distance : c.pz, `${id} ${v}`).toBeGreaterThan(v > 0 ? 17 /* on street tyres, and this is loose gravel */ : 20); }
  }, 30_000);
  it('T8 a car that is set higher really stands higher, and the wheels stay on the ground', async () => { const at = async (n: number) => { const s = await Sim.create(new TestGround(6, 0), { car: tuned(C.car17, { ride: n }) }), c = s.car; c.reset(0, 0, 0); for (let i = 0; i < 2 / DT; i++) s.step(); return { y: c.py - c.p.cgHeight + (c.p.ride ?? 0), wheel: c.wheels[0].fz }; }; const a = await at(-10), b = await at(10); expect(b.y - a.y).toBeCloseTo(0.06, 1); expect(a.wheel).toBeGreaterThan(2500); });
  it('T9 the ready setups are better where they belong', async () => {
    const r = (n: string) => READY.find(q => q.id === n)!.tune, t = await m('car17', r('tarmac'), 'tarmac'), f = await m('car17', {}, 'tarmac'); expect(t.grip).toBeGreaterThan(f.grip + 0.02); expect(t.stop).toBeLessThan(f.stop); const d = await m('car17', r('drift')), g = await m('car17', {}); expect(d.power).toBeGreaterThan(g.power + 0.1); for (const q of READY) { expect(clean(q.tune)).toEqual(q.tune); }
  });
});
describe('saved setups', () => {
  const store = () => { const q = new Map<string, string>(); return { getItem: (k: string) => q.get(k) ?? null, setItem: (k: string, v: string) => { q.set(k, v); }, q }; };
  it('T10 change, save, choose, rename, delete; all of it is there after reloading the page', () => {
    const st = store(), a = new Setups(st); expect(a.now('car17')).toMatchObject({ id: 'factory', open: false, tune: {} }); a.set('car17', 'final', -4); expect(a.now('car17')).toMatchObject({ id: 'factory', open: true, tune: { final: -4 } }); expect(a.now('car30').open).toBe(false);
    const s = a.add('car17', '  Night <b>shift</b> ')!; expect(s.name).toBe('Night bshift/b'); expect(new Setups(st).now('car17')).toMatchObject({ id: s.id, own: true, open: false, tune: { final: -4 } }); a.set('car17', 'boost', 3); expect(a.now('car17').open).toBe(true); a.undo('car17'); expect(a.now('car17').tune).toEqual({ final: -4 }); a.set('car17', 'boost', 3); expect(a.update('car17')).toBe(true); expect(new Setups(st).now('car17')).toMatchObject({ open: false, tune: { final: -4, boost: 3 } });
    a.rename('car17', s.id, 'Fast'); expect(a.add('car17', 'Fast')!.name).toBe('Fast 2'); a.remove('car17', s.id); expect(a.own('car17').map(q => q.name)).toEqual(['Fast 2']); a.choose('car17', 'drift'); expect(new Setups(st).now('car17').name).toBe('Drift'); expect(a.own('car30')).toEqual([]);
  });
  it('T11 at most twenty, unique ids, damaged or blocked storage does no harm, foreign values are cut to size', () => {
    const st = store(), a = new Setups(st); for (let i = 0; i < MOST + 3; i++) a.add('car6', 'X'); expect(a.own('car6').length).toBe(MOST); expect(new Set(a.own('car6').map(s => s.id)).size).toBe(MOST); st.setItem('grus-setups-1', '{oops'); expect(new Setups(st).now('car6').id).toBe('factory'); const no = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } }, b = new Setups(no); b.set('car6', 'brake', 5); expect(b.now('car6').tune).toEqual({ brake: 5 });
    st.setItem('grus-setups-1', JSON.stringify({ version: 1, own: [{ id: 'q', car: 'car6', name: 'A'.repeat(80), tune: { brake: 999, evil: 4, bias: 'x', final: 2.4 } }], now: { car6: { id: 'gone' } } })); const c = new Setups(st); expect(c.own('car6')[0].tune).toEqual({ brake: 10, final: 2 }); expect(c.own('car6')[0].name.length).toBeLessThan(20); expect(c.now('car6').id).toBe('factory'); expect(plain('a\u0000b')).toBe('ab');
  });
});
