/** Street tyres: what they give on tarmac, what they cost everywhere else, that no car tips over on them, and that every car brings them to a tarmac road by itself. */
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/game/aids.ts';
import { Control } from '../../src/game/control.ts';
import { measure } from '../../src/game/measure.ts';
import { Setups, USUAL, usualCar } from '../../src/game/setups.ts';
import { roadOf, STAGES } from '../../src/game/stages.ts';
import { cardOf, goals, won } from '../../src/game/ui/cards.ts';
import { clean, isStreet, READY, type Tune, tuned } from '../../src/game/tuning.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { KIND, TestGround } from '../../src/physics/surface.ts';
import { CAR_PHYSICS, type CarPhysics } from '../../src/physics/vehicle.ts';
import { drive } from './stagedrive.ts';

const C = CAR_PHYSICS, street = (id: string) => tuned(C[id], { tyres: 1 }), raw = { left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: true, steer: 0, throttle: 0, brake: 0 };
/** A corner held through the player's hands: sideways pull in g and how far the front tyres are past their best angle, both on average, and the largest lean of the body in degrees. */
async function hold(car: CarPhysics, kind: number, stick: number, kmh: number, weave = false, help = 'full'): Promise<{ g: number; front: number; lean: number; slide: number }> {
  const sim = await Sim.create(new TestGround(kind, 1), { car }), c = sim.car, k = new Control(), V = kmh / 3.6; Object.assign(k.aids, PRESETS[help]); c.reset(0, 0, 0, V, kmh > 100 ? 4 : 3); let g = 0, front = 0, n = 0, lean = 0, slide = 0;
  for (let i = 0; i < 4 / DT; i++) { const t = i * DT; k.update(c, { ...raw, steer: t < 0.3 ? 0 : weave && Math.floor((t - 0.3) / 0.75) % 2 ? -stick : stick, throttle: Math.max(0, Math.min(1, 0.25 + (V - c.speed) * 0.4)) }, DT); sim.step(); lean = Math.max(lean, Math.abs(Math.asin(Math.max(-1, Math.min(1, c.L[1])))) * 57.3); slide = Math.max(slide, Math.abs(c.driftAngle) * 57.3); if (t > 1.6) { g += c.accelLat / 9.81; front += (c.wheels[0].force.slip + c.wheels[1].force.slip) / 2; n++; } }
  sim.world.free(); return { g: g / n, front: front / n, lean, slide };
}
describe('street tyres', () => {
  it('R1 hold and stop much better on tarmac, and worse on gravel and snow', async () => {
    for (const id of ['car17', 'car6', 'car8']) { const [a, b] = await Promise.all([measure(C[id], 'tarmac'), measure(usualCar(C[id], 'tarmac'), 'tarmac')]); expect(b.grip / a.grip, id).toBeGreaterThan(1.07); expect(b.stop / a.stop, id).toBeLessThan(0.90); }
    for (const on of ['gravel', 'snow']) { const [a, b] = await Promise.all([measure(C.car17, on), measure(street('car17'), on)]); expect(b.grip / a.grip, on).toBeLessThan(0.85); expect(b.stop / a.stop, on).toBeGreaterThan(1.08); }
  }, 60_000);
  it.each(Object.keys(C))('R1b %s reaches 100 km/h sooner with its tarmac setup', async id => {
    const tuned = await measure(usualCar(C[id], 'tarmac'), 'tarmac');
    expect(tuned.to100, id).toBeLessThan((await measure(C[id], 'tarmac')).to100);
  }, 90_000);
  it.each(Object.keys(C))('R2 %s stays upright at full lock and while weaving', async id => {
    for (const car of [street(id), usualCar(C[id], 'tarmac')]) for (const kmh of [60, 95, 130]) for (const weave of [false, true]) {
      const turn = await hold(car, KIND.asphalt, 1, kmh, weave);
      expect(turn.lean, `${id} ${kmh} ${weave}`).toBeLessThan(13);
    }
  }, 90_000);
  it('R2b nor when the workshop has lifted it as far as it goes, on soft springs and hard tyres', async () => {
    const T = READY.find(r => r.id === 'tarmac')!.tune, worst: Tune[] = [{ ...T, ride: 10 }, { tyres: 1, ride: 10 }, { tyres: 1, ride: 10, springF: -10, springR: -10, barF: -10, barR: -10, dampF: -10, dampR: -10 }, { tyres: 1, ride: 10, pressF: 10, pressR: 10, tiltF: 10, tiltR: 10, lock: 10, quick: 10 }];
    for (const id of ['car6', 'car8', 'car21', 'car38', 'car41', 'car52']) for (const [n, t] of worst.entries()) for (const kmh of [60, 100]) for (const weave of [false, true]) expect((await hold(tuned(C[id], t), KIND.asphalt, 1, kmh, weave)).lean, `${id} ${n} ${kmh} ${weave}`).toBeLessThan(25);
  }, 120_000);
  it('R3 the hands find the grip: full stick is close to the best angle and half a stick is half a corner, with either tyre', async () => {
    for (const id of ['car17', 'car30', 'car57']) for (const car of [C[id], usualCar(C[id], 'tarmac')]) { const full = await hold(car, KIND.asphalt, 1, 80), half = await hold(car, KIND.asphalt, 0.55, 80); expect(full.front, id).toBeLessThan(1.8); expect(full.g, id).toBeGreaterThan(1.0); expect(full.slide, id).toBeLessThan(6); expect(half.g / full.g, id).toBeGreaterThan(0.40); expect(half.g / full.g, id).toBeLessThan(0.80); }
  }, 60_000);
  it('R3b nor do the hands of the other driving helps plough on with the front wheels', async () => { for (const id of ['car17', 'car57', 'car6']) for (const car of [C[id], usualCar(C[id], 'tarmac')]) { const r = await hold(car, KIND.asphalt, 1, 80, false, 'slides'); expect(r.front, id).toBeLessThan(2.2); expect(r.g, id).toBeGreaterThan(0.95); } }, 60_000);
  it('R4 with rally tyres nothing has changed on loose ground: the hands ask for as much lock as ever', async () => { const r = await hold(C.car17, KIND.packed, 1, 80); expect(r.front).toBeGreaterThan(1.8); });
});
describe.each(['forward', 'back'] as const)('street tyres on the pass and the Col, %s', dir => {
  for (const stage of ['kazemori', 'givre']) for (const car of ['car17', 'car8', 'car6', 'car52']) it(`${stage} ${car}`, async () => {
    Object.assign(process.env, { STAGE: stage, DIR: dir, CAR: car, STREET: '1' }); try { const r = await drive('ideal', 0.93, 300); expect(r.finished).toBe(true); expect(r.resets + r.sent + r.spins).toBe(0); expect(r.maxDrift).toBeLessThan(12); expect(r.maxOff).toBeLessThan(0.8); } finally { delete process.env.STREET; }
  }, 60_000);
  it('a person with a controller', async () => { Object.assign(process.env, { STAGE: 'kazemori', DIR: dir, CAR: 'car17', STREET: '1' }); try { const r = await drive('pad', 0.80, 300); expect(r.finished).toBe(true); expect(r.resets + r.sent + r.spins).toBe(0); expect(r.maxDrift).toBeLessThan(15); } finally { delete process.env.STREET; } }, 60_000);
});
describe('a setup for every kind of road', () => {
  const store = (q: Record<string, string> = {}) => ({ getItem: (k: string) => q[k] ?? null, setItem: (k: string, v: string) => { q[k] = v; } });
  it('R5 tarmac roads get street tyres and the tarmac setup, all others the car as it was built', () => {
    expect(STAGES.filter(s => roadOf(s.id) === 'tarmac').map(s => s.id)).toEqual(['yonaki', 'takigawa', 'tengu', 'kazemori', 'lacets', 'gorges', 'combe', 'givre']); const S = new Setups(null); for (const id of Object.keys(C)) { expect(S.now(id, 'tarmac')).toMatchObject({ id: isStreet(id) ? 'factory' : 'tarmac', usual: true, open: false }); expect(S.now(id, 'tarmac').tune.tyres).toBe(1); expect(S.now(id)).toMatchObject({ id: 'factory', usual: true, tune: {} }); expect(usualCar(C[id], 'tarmac').vehicle.street).toBe(true); expect(usualCar(C[id], 'loose')).toBe(C[id]); } expect(READY.find(r => r.id === USUAL.tarmac)!.tune.tyres).toBe(1);
  });
  it('R6 what is changed for one kind of road leaves the other alone, and stays', () => {
    const q = store(), S = new Setups(q); S.set('car17', 'tyres', 0, 'tarmac'); expect(S.now('car17', 'tarmac')).toMatchObject({ name: 'Tarmac, rally tyres', stem: 'Tarmac', usual: false, open: true }); expect(S.now('car17').usual).toBe(true); S.set('car17', 'tyres', 1); expect(S.now('car17').name).toBe('Factory, street tyres'); const T = new Setups(q); expect(T.now('car17', 'tarmac').tune.tyres).toBeUndefined(); expect(T.now('car17').tune).toEqual({ tyres: 1 });
    const own = T.add('car17', 'Night', 'tarmac')!; expect(T.now('car17', 'tarmac')).toMatchObject({ id: own.id, own: true, usual: false }); expect(T.now('car17').name).toBe('Factory, street tyres'); T.choose('car17', own.id); T.remove('car17', own.id); expect(T.now('car17').usual && T.now('car17', 'tarmac').usual).toBe(true);
  });
  it('R7 a store from before: the tarmac setup moves to the tarmac roads instead of bringing street tyres onto gravel, own choices stay', () => {
    const q = { 'grus-setups-1': JSON.stringify({ version: 1, own: [{ id: 'q', car: 'car6', name: 'Mine', tune: { brake: 3 } }], now: { car17: { id: 'tarmac' }, car30: { id: 'tarmac', tune: { brake: 9 } }, car6: { id: 'q' } } }) }, S = new Setups(store(q)); expect(S.now('car17')).toMatchObject({ id: 'factory', usual: true }); expect(S.now('car17', 'tarmac').usual).toBe(true); expect(S.now('car30').usual).toBe(true); expect(S.now('car30', 'tarmac').tune).toEqual({ brake: 9, tyres: 1 }); expect(S.now('car6').name).toBe('Mine'); expect(S.now('car6', 'tarmac').usual).toBe(true);
    S.choose('car17', 'tarmac'); expect(new Setups(store(q)).now('car17').id).toBe('tarmac'); /* asked for on gravel after all: then it is wanted */ expect(clean({ tyres: 7 })).toEqual({ tyres: 1 }); expect(clean({ tyres: -4 })).toEqual({});
  });
  it('R8 a medal from before stays, a new one has to be won against the new times', () => {
    const c = cardOf('givre'), old = { total: 220 };
    expect(won(c, 'forward', 'car30', old)).toBe('gold');
    const [bronze] = goals(c, 'forward', 'car30');
    for (const tyres of ['street', 'rally']) {
      expect(won(c, 'forward', 'car30', { total: bronze, tyres })).toBe('bronze');
      expect(won(c, 'forward', 'car30', { total: bronze + 0.01, tyres })).toBeNull();
      expect(won(c, 'forward', 'car30', { ...old, tyres })).not.toBe('gold');
    }
    expect(won(cardOf('forest'), 'forward', 'car30', { total: goals(cardOf('forest'), 'forward', 'car30')[2] })).toBe('gold');
  });
});
