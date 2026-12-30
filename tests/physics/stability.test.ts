import { TestBench } from '../../src/game/testbench.ts';
import { Control } from '../../src/game/control.ts';
import { gameStorage } from '../../src/game/storage.ts';
import { afterEach, expect, it, vi } from 'vitest';
import { Input } from '../../src/game/input.ts';
import { Sectors, listed, saved } from '../../src/game/sectors.ts';
import { Vault } from '../../src/game/vault.ts';

afterEach(() => vi.unstubAllGlobals());

function controls() {
  const events = new EventTarget();
  vi.stubGlobal('addEventListener', events.addEventListener.bind(events));
  const pad = {
    id: 'Xbox', connected: true, mapping: 'standard', axes: [-1, 0, 0, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ value: +(i === 7), pressed: i === 7 })),
  };
  vi.stubGlobal('navigator', { getGamepads: () => [pad] });
  const input = new Input(() => {});
  input.menu = false;
  return { pad, input, events };
}

it('releases the steering and pedals when a controller disappears, even with a key held', () => {
  const { pad, input, events } = controls();
  events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }));
  input.poll();
  expect(input.raw).toMatchObject({ analogue: true, steer: 1, throttle: 1 });
  pad.connected = false;
  input.poll();
  expect(input.raw).toMatchObject({ analogue: false, steer: 0, throttle: 0, brake: 0, up: 1 });
  expect(input.padName).toBe('');
});

it('keeps the keyboard and frame loop working when the browser denies gamepad access', () => {
  const { input, events } = controls();
  vi.stubGlobal('navigator', { getGamepads() { throw new DOMException('Blocked', 'SecurityError'); } });
  events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyS' }));
  input.poll();
  input.rumble(null);
  expect(input.raw.down).toBe(1);
});

it('does not stop startup if the indexedDB property itself is blocked', async () => {
  vi.stubGlobal('indexedDB', undefined);
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get() { throw new DOMException('Blocked', 'SecurityError'); } });
  expect(await new Vault().best(['run'])).toBeNull();
});

function storage(raw: string) {
  return { getItem: (key: string) => key === 'gravel-sectors-1' ? raw : null,
    setItem: (_: string, value: string) => { raw = value; } };
}

it('repairs incomplete sector data without discarding valid records', () => {
  const store = storage(JSON.stringify({
    a: { best: { total: 60, sectors: 'bad' }, runs: [null] },
    b: { best: { total: 41, sectors: [10, 10, 11, 10] }, fastest: [10, 10, 11, 10] },
  }));
  const sectors = new Sectors(0, 400, 'a', store);
  expect(sectors.rival).toBeNull();
  for (let i = 1; i <= 4; i++) sectors.update(i * 100, i * 10);
  expect(sectors.finish(40)).toEqual({ record: true, before: 60 });
  expect(listed(saved(store, 'a')).map(r => r.total)).toEqual([40, 60]);
  expect(saved(store, 'b')?.best?.total).toBe(41);
});

it.each(['{', 'null', '[]'])('can save new records after a broken times file (%s)', raw => {
  const store = storage(raw);
  const sectors = new Sectors(0, 400, 'a', store);
  for (let i = 1; i <= 4; i++) sectors.update(i * 100, i * 10);
  sectors.finish(40);
  expect(saved(store, 'a')?.best?.total).toBe(40);
});

it('accepts a handbrake press before any stick movement and ignores a held menu confirmation', () => {
  const { pad, input } = controls();
  pad.axes[0] = 0;
  pad.buttons[7] = { pressed: false, value: 0 };
  pad.buttons[0] = { pressed: true, value: 1 };
  input.menu = true; input.poll();
  input.menu = false; input.poll();
  expect(input.raw.handbrake).toBe(0);
  pad.buttons[0].value = 0; pad.buttons[0].pressed = false; input.poll();
  pad.buttons[0].value = 1; pad.buttons[0].pressed = true; input.poll();
  expect(input.raw.handbrake).toBe(1);
});

it('survives a controller losing its vibration actuator during the frame', () => {
  const { pad, input } = controls();
  Object.assign(pad, { vibrationActuator: { playEffect() { throw new Error('Disconnected'); } } });
  input.poll();
  input.rumble({ low: 1, high: 1, left: 0, right: 0 });
});

it('restores a missing personal best from the run list', () => {
  const store = storage(JSON.stringify({ a: { runs: [52, 38].map(total => ({ total, at: 0, penalty: 0 })) } }));
  const sectors = new Sectors(0, 400, 'a', store);
  for (let i = 1; i <= 4; i++) sectors.update(i * 100, i * 10);
  expect(sectors.finish(40)).toEqual({ record: false, before: 38 });
  expect(listed(saved(store, 'a')).map(r => r.total)).toEqual([38, 40, 52]);
});

it('keeps new times across stage changes when browser storage is full', () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() { throw new Error('Full'); } });
  const store = gameStorage();
  expect(store.temporary).toBe(false);
  const first = new Sectors(0, 400, 'a', store);
  for (let i = 1; i <= 4; i++) first.update(i * 100, i * 10);
  first.finish(40);
  expect(store.temporary).toBe(true);
  expect(listed(saved(store, 'a'))[0].total).toBe(40);
  expect(new Sectors(0, 400, 'a', store).rival).toEqual([10, 10, 10, 10]);
  vi.stubGlobal('localStorage', storage('{}'));
  store.setItem('another-key', 'ok');
  expect(store.temporary).toBe(true);
  store.setItem('gravel-sectors-1', store.getItem('gravel-sectors-1')!);
  expect(store.temporary).toBe(false);
});

it('resets steering, braking and surface history when the car is put back on the road', () => {
  const control = new Control();
  Object.assign(control, { steer: 1, intent: 1, aim: 1, throttle: 1, brake: 1, free: 1, foot: 0.2, ease: 0.1, mu: 0.6, slick: 0.3 });
  control.reset();
  expect(control).toEqual(new Control());
});

it('isolates active timing from cached records and notices another tab saving', () => {
  const times = (total: number) => JSON.stringify({ a: { best: { total, sectors: [1, 2, 3, 4] }, fastest: [1, 2, 3, 4] } });
  const store = storage(times(10)), first = saved(store, 'a')!;
  first.best!.sectors![0] = 50;
  expect(saved(store, 'a')?.best?.sectors?.[0]).toBe(1);
  store.setItem('gravel-sectors-1', times(12));
  expect(saved(store, 'a')?.best?.total).toBe(12);
});

it('can retry a workshop measurement after a blocked worker or failed message', async () => {
  const track = new TestBench();
  vi.stubGlobal('Worker', class { constructor() { throw new Error('Blocked'); } });
  await expect(track.run('car17', 'packed', {})).rejects.toThrow('Blocked');
  let first = true;
  vi.stubGlobal('Worker', class {
    postMessage() {
      if (first) { first = false; throw new Error('Message failed'); }
    }
    terminate() {}
  });
  await expect(track.run('car17', 'packed', {})).rejects.toThrow('Message failed');
  const pending = track.run('car17', 'packed', {});
  track.stop();
  await expect(pending).rejects.toThrow('stopped');
});

it('clears cached times and sector rivals when the same stage is driven by another player', () => {
  const values = new Map<string, string>();
  const store = gameStorage(() => ({
    getItem: k => values.get(k) ?? null, setItem: (k, v) => { values.set(k, v); }, removeItem: k => { values.delete(k); },
  }));
  const stage = new Sectors(0, 400, 'a', store);
  for (const [owner, split] of [['one', 10], ['two', 12], [null, 14]] as const) {
    store.owner = owner;
    stage.start();
    expect(stage.rival).toBeNull();
    for (let i = 1; i <= 4; i++) stage.update(i * 100, i * split);
    expect(stage.finish(4 * split)).toEqual({ record: true, before: null });
    expect(saved(store, 'a')?.fastest).toEqual(Array(4).fill(split));
    expect(listed(saved(store, 'a')).map(r => r.total)).toEqual([4 * split]);
  }
  store.owner = 'one';
  stage.start();
  expect(stage.rival).toEqual([10, 10, 10, 10]);
});

it('keeps new records from another tab without changing the rival mid-run', () => {
  const store = storage('{}');
  const first = new Sectors(0, 400, 'a', store), second = new Sectors(0, 400, 'a', store);
  const drive = (sectors: Sectors, split: number) => {
    for (let i = 1; i <= 4; i++) sectors.update(i * 100, i * split);
  };
  first.start(); second.start();
  drive(first, 20); first.finish(80);
  drive(second, 25);
  expect(second.rival).toBeNull();
  expect(saved(store, 'a')?.fastest).toEqual([20, 20, 20, 20]);
  first.start(); drive(first, 19); first.finish(76);
  expect(second.finish(100)).toEqual({ record: false, before: 76 });
  expect(listed(saved(store, 'a')).map(r => r.total)).toEqual([76, 80, 100]);
  second.start();
  expect(second.rival).toEqual([19, 19, 19, 19]);
  first.start();
  expect(listed(first.saved)).toHaveLength(3);
});

it('retains the original pre-sector record across partial saves, refreshes and finishes', () => {
  const id = '4647-5090', data = new Map([['gravel-best', '100']]);
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  expect(saved(store, id)?.best?.total).toBe(100);
  store.setItem('gravel-sectors-1', JSON.stringify({ [id]: { best: null, fastest: [26, null, null, null] } }));
  for (const [total, before] of [[120, 100], [96, 100], [110, 96]]) {
    const sectors = new Sectors(0, 400, id, store);
    sectors.start();
    for (let i = 1; i <= 4; i++) sectors.update(i * 100, i * total / 4);
    expect(sectors.finish(total)).toEqual({ record: total < before, before });
  }
  expect(listed(saved(store, id)).map(r => r.total)).toEqual([96, 100, 110, 120]);
});
