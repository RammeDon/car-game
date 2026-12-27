/** Recording, storing and replaying a run, and which times belong to which car and direction. */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { AutoDriver } from '../../src/game/autodriver.ts';
import { type Choice, runKey } from '../../src/game/run.ts';
import { LISTED, listed, saved, Sectors } from '../../src/game/sectors.ts';
import { pack, Recorder, Replay, type Run, type RunInfo, unpack } from '../../src/game/telemetry.ts';
import { LATEST, Vault } from '../../src/game/vault.ts';
import { DT, Sim } from '../../src/physics/sim.ts';
import { TestGround } from '../../src/physics/surface.ts';
import { loadStage } from './stagedrive.ts';
const info = (o: Partial<RunInfo> = {}): RunInfo => ({ stage: 'forest', dir: 'forward', car: 'car17', night: false, key: 'k', total: 40, penalty: 0, sectors: [10, 10, 10, 10], at: 1, version: 1, ...o });
/** Forty seconds on the stage with one return to the road in between, and where the car really was. */
async function recorded() {
  const st = loadStage(), sim = await Sim.create(st), c = sim.car, bot = new AutoDriver(st, c, 0.92), p = st.place(45, 0), rec = new Recorder(), way: { t: number; x: number; y: number; z: number; q: number[]; s: number }[] = []; c.reset(p.x, p.z, p.yaw); let pen = 0;
  for (let i = 0; i < 40 / DT; i++) { const t = i * DT; bot.update(DT); if (i === Math.round(18 / DT)) { const q = st.place(bot.s - 30, 0); c.reset(q.x, q.z, q.yaw, 0, 1); pen = 10; } sim.step(); bot.s; rec.step(sim, t, bot.s, pen); way.push({ t, x: c.px, y: c.py, z: c.pz, q: [c.qx, c.qy, c.qz, c.qw], s: bot.s }); } return { run: rec.finish(info()), way, rec };
}
const R = recorded();
describe('ghost', () => {
  it('G1 drives within 10 cm of the real run, also after packing and unpacking', async () => {
    const { run, way } = await R, bytes = await pack(run), back = await unpack(bytes), r = new Replay(back); expect(bytes.length).toBeLessThan(30_000); let far = 0, tilt = 0; for (const w of way) { if (Math.abs(w.t - 18) < 0.12 || w.t > r.length) continue; const p = r.at(w.t); far = Math.max(far, Math.hypot(p.x - w.x, p.y - w.y, p.z - w.z)); tilt = Math.max(tilt, 2 * Math.acos(Math.min(1, Math.abs(p.qx * w.q[0] + p.qy * w.q[1] + p.qz * w.q[2] + p.qw * w.q[3]))) * 57.3); } expect(far).toBeLessThan(0.10); expect(tilt).toBeLessThan(2.5);
  }, 40_000);
  it('G2 the gap: time at a distance, penalties included, places driven twice counted once', async () => { const { run, way } = await R, r = new Replay(run); for (const w of [way[600], way[1500]]) expect(Math.abs(r.timeAt(w.s)! - w.t)).toBeLessThan(0.06); const late = way[way.length - 200]; expect(Math.abs(r.timeAt(late.s)! - late.t - 10)).toBeLessThan(0.06); expect(r.timeAt(-5)).toBeNull(); expect(r.timeAt(1e5)).toBeNull(); let last = -1; for (let s = 60; s < late.s; s += 3) { const t = r.timeAt(s)!; expect(t).toBeGreaterThanOrEqual(last); last = t; } });
  it('G3 a damaged recording is refused, not driven', async () => { const { run } = await R, b = await pack(run); await expect(unpack(b.slice(0, 200))).rejects.toThrow(); await expect(unpack(new Uint8Array([255, 255, 255, 255, 1, 2]))).rejects.toThrow(); });
  it('G4 the fastest of every kind stays, of the rest the latest twenty, and all of it survives a reload', async () => {
    const small = (key: string, total: number, at: number): Run => ({ info: info({ key, total, at }), n: 3, data: Object.fromEntries(Object.keys((run0 as Run).data).map(k => [k, new Float32Array(3)])) as Run['data'] }), run0 = (await R).run, f = new IDBFactory(), v = new Vault(f); await v.keep(small('a', 50, 1)); await v.keep(small('b', 70, 2)); for (let i = 0; i < LATEST + 6; i++) expect(await v.keep(small('a', 60 + i, 10 + i))).toBe(true);
    const w = new Vault(f); expect((await w.best(['a']))!.info.total).toBe(50); expect((await w.best(['b']))!.info.total).toBe(70); expect((await w.best(['a', 'b']))!.info.total).toBe(50); expect(await w.best(['c'])).toBeNull(); const n = await new Promise<number>(d => { const q = f.open('grus', 1); q.onsuccess = () => { const c = q.result.transaction('runs').objectStore('runs').count(); c.onsuccess = () => d(c.result); }; }); expect(n).toBe(LATEST + 2);
  });
  it('G5 without storage the ghost lasts for this visit and nothing breaks', async () => { const run = (await R).run; for (const f of [null, { open: () => { throw new Error('denied'); } } as unknown as IDBFactory]) { const v = new Vault(f); expect(await v.keep(run)).toBe(false); expect((await v.best(['k']))!.info.total).toBe(40); } });
});
describe('times', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; }, go = (s: Sectors, total: number, night = false) => { s.start(); [100, 200, 300, 400].forEach((d, i) => s.update(d, total * (i + 1) / 4)); return s.finish(total, { night, at: total, penalty: 0 }); };
  it('G6 every car and direction has its own, and times from before stay with number 17 forwards', () => {
    const st = store(); st.setItem('gravel-sectors-1', JSON.stringify({ '7-5000': { best: { total: 200, sectors: [50, 50, 50, 50] }, fastest: [50, 50, 50, 50] } })); const key = (c: Partial<Choice>) => runKey('7-5000', c.dir ?? 'forward', c.car ?? 'car17'), at = (c: Partial<Choice>) => new Sectors(0, 400, key(c), st); expect(at({}).saved.best!.total).toBe(200); expect(listed(saved(st, key({})))).toHaveLength(1);
    expect(go(at({ car: 'car6' }), 230)).toEqual({ record: true, before: null }); expect(go(at({ dir: 'back' }), 210)).toEqual({ record: true, before: null }); expect(go(at({}), 198, true)).toEqual({ record: true, before: 200 }); expect(at({}).saved.best).toMatchObject({ total: 198, night: true }); expect(at({ car: 'car6' }).saved.best!.total).toBe(230); expect(at({ car: 'car6' }).saved.best!.night).toBeUndefined(); expect(at({ dir: 'back', car: 'car6' }).saved.best).toBeNull(); expect(listed(saved(st, key({}))).map(e => [e.total, e.night])).toEqual([[198, true], [200, false]]);
  });
  it('G7 the list keeps the ten best, fastest first', () => { const st = store(), s = new Sectors(0, 400, 'x', st); for (let i = 0; i < 14; i++) go(s, 100 + (i * 7) % 14); const l = listed(saved(st, 'x')); expect(l).toHaveLength(LISTED); for (let i = 1; i < l.length; i++) expect(l[i].total).toBeGreaterThanOrEqual(l[i - 1].total); expect(l[0].total).toBe(100); });
});

it('rejects damaged ghost metadata before replay', async () => {
  const { run } = await R;
  for (const bad of [{ ...run, info: null }, { ...run, n: run.n - 0.5 }]) {
    const bytes = await pack(bad as Run);
    await expect(unpack(bytes)).rejects.toThrow('not a recording');
  }
});

it('rejects invalid replay identity, time and version', async () => {
  const { run } = await R;
  for (const invalid of [{ total: -5 }, { penalty: null }, { car: 'unknown' }, { version: 91 }, { dir: 'sideways' }]) {
    const bytes = await pack({ ...run, info: { ...run.info, ...invalid } } as Run);
    await expect(unpack(bytes)).rejects.toThrow('not a recording');
  }
});

it('skips a recording stored under the wrong key and finds the next valid ghost', async () => {
  const factory = new IDBFactory(), vault = new Vault(factory), { run } = await R;
  expect(await vault.keep(run)).toBe(true);
  const bytes = await pack({ ...run, info: info({ key: 'other', total: 30 }) });
  await new Promise<void>((resolve, reject) => {
    const open = factory.open('grus');
    open.onsuccess = () => {
      const tx = open.result.transaction('runs', 'readwrite');
      tx.objectStore('runs').add({ key: 'k', car: 'car17', total: 30, at: 2, info: info({total: 30}), bytes });
      tx.objectStore('runs').add({ key: 'k', car: 'car17', total: 20, at: 3, info: info({total: 20}), bytes: bytes.slice(0, 100) });
      tx.oncomplete = () => { open.result.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
    };
  });
  for (let i = 0; i < LATEST; i++) {
    expect(await vault.keep({ ...run, n: 3, info: info({key: 'different', at: 4 + i}) })).toBe(true);
  }
  expect((await new Vault(factory).best(['k']))?.info).toEqual(run.info);
});

it('keeps replay channels and quaternion signs across recording blocks, finish and restart', async () => {
  const recorder = new Recorder(), sim = await Sim.create(new TestGround()), car = sim.car;
  for (let i = 0; i < 2049; i++) {
    // Large alternating deltas exercise multi-byte output and the byte buffer growth path.
    const sign = i % 2 ? 1 : -1;
    car.qw = sign; car.px = i * sign; car.py = 0.125 * i * sign; car.pz = i * 0.75 * sign;
    car.vz = 77 * sign; car.steerAngle = sign * 0.41;
    car.input.throttle = sign > 0 ? 1 : 0; car.input.brake = sign < 0 ? 1 : 0;
    recorder.step(sim, i / 20, i * 0.6, 0);
  }
  const recorded = recorder.finish(info());
  expect(recorded.n).toBe(2049);
  expect(recorded.data.qw.every(w => w === -1)).toBe(true);
  expect(recorded.data.x.every((x, i) => x === i * (i % 2 ? 1 : -1))).toBe(true);
  const loaded = await unpack(await pack(recorded));
  expect(loaded.data.x.every((x, i) => x === recorded.data.x[i])).toBe(true);
  recorder.clear();
  car.qw = 1;
  recorder.step(sim, 0, 0, 0);
  const next = recorder.finish(info());
  expect(next.n).toBe(1);
  expect(next.data.qw[0]).toBe(1);
  expect(recorded.data.qw[0]).toBe(-1);
  sim.world.free();
});
