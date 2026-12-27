import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadWorld, MAP_N, type World } from '../../src/render/assets.ts';
import { WORLD } from '../../src/game/layout.ts';
import { CHUNKS } from '../../src/game/scatter.ts';

type Job = { job: string; r0?: number; last?: boolean; stage?: unknown };
const workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminate = vi.fn();
  job!: Job;
  constructor() { workers.push(this); }
  postMessage = vi.fn((j: Job) => { this.job = j; });
  send(data: unknown) { this.onmessage!({ data }); }
}

// Real typed views at the worker boundary. Spy on destination writes to avoid allocating a
// second 192 MiB world alongside other tests.
const cells = WORLD * WORLD / 4, size = MAP_N * MAP_N / 8;
const grid = { near: new Int16Array(cells), around: new Float32Array(cells) };
const height = new Float32Array(size + MAP_N).subarray(MAP_N), surface = new Uint8Array(size * 4);
const raster = (r0 = 0, last = false) => ({ type: 'raster', r0, height, surface, normal: surface, grid: last ? grid : undefined });
const scatter = { type: 'scatter', sky: new Uint8Array(cells), trees: new Float32Array(), plants: new Float32Array(),
  treeStart: new Uint32Array(CHUNKS ** 2 + 1), plantStart: new Uint32Array(CHUNKS ** 2 + 1), obstacles: [] };
const strip = { type: 'strip', pos: new Float32Array(12), nor: new Float32Array(12), road: new Float32Array(16), nA: 2, nS: 2 };
const texture = () => ({ image: { data: { set: vi.fn() } }, needsUpdate: false });
const makeWorld = () => ({ heightTex: texture(), normalTex: texture(), surfTex: texture(), skyTex: texture() });
function begin(world = makeWorld()) {
  const stop = new AbortController(), added = vi.spyOn(stop.signal, 'addEventListener'), removed = vi.spyOn(stop.signal, 'removeEventListener');
  const progress = vi.fn(), start = workers.length;
  const task = loadWorld(world as unknown as World, progress, 'stage.json', stop.signal);
  const closed = () => {
    for (const w of workers.slice(start, start + 2)) {
      expect(w.terminate).toHaveBeenCalledTimes(1);
      expect([w.onmessage, w.onerror, w.onmessageerror]).toEqual([null, null, null]);
    }
    expect(added).toHaveBeenCalledTimes(1);
    expect(removed).toHaveBeenCalledWith('abort', added.mock.calls[0][1]);
  };
  return { task, stop, progress, world, closed };
}
const ready = () => new Promise<void>(resolve => setImmediate(resolve));
beforeEach(() => {
  workers.length = 0;
  vi.stubGlobal('navigator', { hardwareConcurrency: 3 });
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ y: [1] }) }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('waits for other workers when the last raster returns first and keeps its grid', async () => {
  const { task, world, closed, progress } = begin();
  await ready();
  const [a, b] = workers;
  expect(a.job.stage).toBe(b.job.stage);
  a.send(scatter); b.send(strip);
  expect(a.job.r0).toBe(0);
  for (let i = 1; i < 8; i++) {
    expect(b.job.stage).toBeUndefined();
    expect(b.job.r0).toBe(i * MAP_N / 8);
    b.send(raster(b.job.r0, b.job.last));
  }
  expect(b.terminate).toHaveBeenCalledOnce();
  expect(world.heightTex.needsUpdate).toBe(false);
  expect(world.skyTex.image.data.set).not.toHaveBeenCalled();
  a.send(raster());
  const loaded = await task;
  expect(loaded.grid).toBe(grid);
  expect(loaded.scatter).toBe(scatter);
  expect(world.heightTex.image.data.set).toHaveBeenCalledTimes(8);
  expect(world.heightTex.image.data.set.mock.calls[6][0]).toBe(height);
  expect(world.heightTex.image.data.set.mock.calls[6][1]).toBe(7 * size);
  expect(world.heightTex.needsUpdate).toBe(true);
  expect(progress).toHaveBeenLastCalledWith('stage', 1);
  closed();
});

it('cancels the whole pool, ignores a queued stale raster and allows retry on the same buffers', async () => {
  const first = begin();
  await ready();
  workers[0].send(scatter);
  const queued = workers[0].onmessage!;
  first.stop.abort();
  await expect(first.task).rejects.toMatchObject({ name: 'AbortError' });
  first.closed();
  const retry = begin(first.world);
  await ready();
  queued({ data: raster() });
  expect(first.world.heightTex.image.data.set).not.toHaveBeenCalled();
  expect(first.progress).toHaveBeenCalledTimes(1);
  workers[2].send(scatter);
  for (let i = 0; i < 8; i++) workers[2].send(raster(workers[2].job.r0, workers[2].job.last));
  workers[3].send(strip);
  expect((await retry.task).grid).toBe(grid);
  retry.closed();
});

it.each(['postMessage', 'wrong result', 'truncated raster', 'error', 'messageerror'])('retires all workers on %s', async fault => {
  const { task, closed, world } = begin();
  await ready();
  const [a] = workers;
  if (fault === 'postMessage') a.postMessage.mockImplementationOnce(() => { throw Error('clone failed'); });
  a.send(scatter);
  if (fault === 'wrong result') a.send(strip);
  if (fault === 'truncated raster') a.send({ ...raster(), height: height.subarray(1) });
  if (fault === 'error') a.onerror!({ message: 'worker failure' });
  if (fault === 'messageerror') a.onmessageerror!();
  await expect(task).rejects.toThrow();
  closed();
  expect(world.heightTex.image.data.set).not.toHaveBeenCalled();
});

it('stops before allocating workers if the stage was cancelled during fetch', async () => {
  const { task, stop } = begin();
  stop.abort();
  await expect(task).rejects.toMatchObject({ name: 'AbortError' });
  expect(workers).toHaveLength(0);
});

it.each([
  { treeStart: new Uint32Array() },
  { plants: new Float32Array(8) },
  { treeStart: scatter.treeStart.slice().fill(1, 2, 3) },
])('rejects invalid scenery chunk boundaries', async invalid => {
  const { task, closed } = begin();
  await ready();
  workers[0].send({ ...scatter, ...invalid });
  await expect(task).rejects.toThrow('Invalid scenery');
  closed();
});

it('rejects a truncated road grid on the last job', async () => {
  const { task, closed } = begin();
  await ready();
  const [a] = workers;
  a.send(scatter);
  while (!a.job.last) a.send(raster(a.job.r0));
  a.send({ ...raster(a.job.r0), grid: { ...grid, near: grid.near.subarray(1) } });
  await expect(task).rejects.toThrow('Invalid road grid');
  closed();
});
