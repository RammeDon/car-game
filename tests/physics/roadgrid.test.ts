import { expect, it, vi } from 'vitest';
import { type RoadGrid, Stage } from '../../src/game/stage.ts';
import { makeSample, TestGround } from '../../src/physics/surface.ts';
import { Vehicle } from '../../src/physics/vehicle.ts';
import { DT } from '../../src/physics/sim.ts';
import { loadStage } from './stagedrive.ts';

it('keeps the nearest metre and blended height at the edges of the clipped corridor', () => {
  const stage = loadStage('givre'), { near, around } = stage.roadGrid();
  expect(near.BYTES_PER_ELEMENT).toBe(2);
  // Brute force on selected cells, including the outer rows of both disks.
  for (let m = 0; m < stage.n; m += 199) for (const dz of [-74, -47, -1, 0, 46, 74]) {
    const x = Math.floor((stage.px[m] + stage.half) / 2);
    const z = Math.floor((stage.pz[m] + dz + stage.half) / 2);
    if (z < 0 || z >= stage.half) continue;
    const k = z * stage.half + x;
    let best = Infinity, at = -1, height = 0, sum = 0;
    for (let i = 0; i < stage.n; i += 2) {
      const dx = x * 2 + 1 - stage.half - stage.px[i], dy = z * 2 + 1 - stage.half - stage.pz[i];
      const q = dx * dx + dy * dy;
      if (q < best && q < stage.corridor ** 2) { best = Math.fround(q); at = i; }
      if (q < 47 * 47) {
        const u = Math.exp(-Math.sqrt(q) / 4);
        sum = Math.fround(sum + u);
        height = Math.fround(height + u * stage.py[i]);
      }
    }
    expect(near[k]).toBe(at);
    expect(around[k]).toBe(sum ? Math.fround(height / sum) : 0);
  }
}, 30_000);

it('transfers exactly the requested height rows and the final worker grid to the driving thread', async () => {
  const stage = loadStage(), N = 4096, row = Math.floor((stage.pz[1000] + stage.half) * 2);
  type Raster = { height: Float32Array; normal: Uint8Array; surface: Uint8Array; grid?: RoadGrid };
  let reply!: Raster;
  const worker = {
    onmessage: (_e: { data: unknown }) => {},
    postMessage: (m: Raster, transfer: ArrayBuffer[]) => { reply = structuredClone(m, { transfer }); },
  };
  vi.stubGlobal('self', worker);
  try {
    await import('../../src/render/world.worker.ts');
    const strip = (r0: number, r1: number) => {
      worker.onmessage({ data: { job: 'raster', r0, r1, stage: !r0 ? stage.data : undefined, last: r1 === N } });
      expect(reply.height.length).toBe((r1 - r0) * N);
      expect(reply.height.byteOffset).toBe(r0 ? N * 4 : 0);
      expect(!!reply.grid).toBe(r1 === N);
      return reply;
    };
    strip(0, 2);
    const full = strip(row, row + 4), a = strip(row, row + 2), b = strip(row + 2, row + 4);
    for (const key of ['height', 'surface', 'normal'] as const) {
      const data = full[key], n = data.length / 2;
      expect(data.every((v, i) => v === (i < n ? a[key][i] : b[key][i - n]))).toBe(true);
    }
    const grid = strip(N - 2, N).grid!;
    const drive = new Stage(stage.data, grid);
    for (const key of ['near', 'around'] as const) {
      expect(drive.roadGrid()[key]).toBe(grid[key]);
      const reference = stage.roadGrid()[key];
      expect(grid[key].every((v, i) => v === reference[i])).toBe(true);
    }
    const x = Math.floor((stage.px[1000] + stage.half) * 2);
    expect(full.height[x]).toBe(Math.fround(drive.shape(x / 2 + 0.25 - drive.half, row / 2 + 0.25 - drive.half)));
  } finally { vi.unstubAllGlobals(); }
}, 30_000);

it('reuses the exact tread height only when the sample point matches', () => {
  const ground = new TestGround(), car = new Vehicle(null, ground);
  car.reset(0, 0, 0);
  const original = ground.sample.bind(ground);
  let reused = 0, body = 0;
  ground.sample = (x, z, out, pressed, height) => {
    if (height !== undefined) { expect(height).toBe(ground.height(x, z)); if (pressed) reused++; else body++; }
    const reference = makeSample();
    original(x, z, reference, pressed);
    original(x, z, out, pressed, height);
    expect(out).toEqual(reference);
  };
  car.step(DT);
  expect(reused).toBe(12); // four tyres, three full samples each
  ground.shape = (_x, z) => z * 0.3;
  car.step(DT);
  expect(reused).toBe(12); // deepest point moves away from the centre
  expect(body).toBeGreaterThan(0); // the body now touches the slope
});
