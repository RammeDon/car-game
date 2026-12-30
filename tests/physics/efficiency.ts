/**
 * node --import tsx tests/physics/efficiency.ts [checkout] [stage ... | --verify-all]
 * Run once per revision, using the same assets from this working tree. A second checkout
 * only needs src, package.json and installed dependencies. Compare hashes before timings.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { RoadGrid } from '../../src/game/stage.ts';
import type { RunInfo } from '../../src/game/telemetry.ts';

const root = pathToFileURL(resolve(process.argv[2] ?? '.') + '/');
const source = (file: string) => new URL('src/' + file + '.ts', root).href;
const { Stage }: typeof import('../../src/game/stage.ts') = await import(source('game/stage'));
const { AutoDriver }: typeof import('../../src/game/autodriver.ts') = await import(source('game/autodriver'));
const { DT, Sim }: typeof import('../../src/physics/sim.ts') = await import(source('physics/sim'));
const { Recorder, pack }: typeof import('../../src/game/telemetry.ts') = await import(source('game/telemetry'));
const verifyAll = process.argv[3] === '--verify-all';
const stages = verifyAll
  ? readdirSync('public/assets/stage').filter(f => f.endsWith('.json')).sort().map(f => f.slice(0, -5))
  : process.argv.slice(3);
const time = () => process.threadCpuUsage().user / 1000;
const elapsed = (start: number) => +(time() - start).toFixed(3);
const worker = {
  onmessage: (_e: { data: unknown }) => {},
  postMessage: (m: { height: Float32Array; normal: Uint8Array; surface: Uint8Array }, transfer: ArrayBuffer[]) => {
    const { height, normal, surface } = structuredClone(m, { transfer });
    raster.push(height, normal, surface);
  },
};
const raster: NodeJS.ArrayBufferView[] = [];
// Rapier also uses the global scope for its platform APIs.
Object.assign(globalThis, { self: globalThis, postMessage: worker.postMessage });
await import(source('render/world.worker'));
worker.onmessage = globalThis.onmessage as unknown as typeof worker.onmessage;
const digest = (...arrays: NodeJS.ArrayBufferView[]) => {
  const h = createHash('sha256');
  for (const a of arrays) h.update(a);
  return h.digest('hex').slice(0, 16);
};

for (const name of stages.length ? stages : ['stage', 'givre', 'kazemori', 'midvinter', 'xerolithia']) {
  const data = JSON.parse(readFileSync('public/assets/stage/' + name + '.json', 'utf8'));
  const builds: number[] = [], handoffs: number[] = [];
  let stage = new Stage(data);
  for (let i = 0; i < (verifyAll ? 1 : 4); i++) {
    let start = time();
    if (!verifyAll) {
      stage = new Stage(data);
      builds.push(elapsed(start));
    }
    const grid = stage.roadGrid?.();
    if (grid) {
      const transfer = structuredClone(grid, { transfer: [grid.near.buffer, grid.around.buffer] });
      start = time();
      stage = new Stage(data, transfer);
      handoffs.push(elapsed(start));
    }
  }
  // Instrument calls outside any timed section. Keep an exact trace of six fields at 120 Hz.
  const sim = await Sim.create(stage), car = sim.car, p = stage.place(45, 0), bot = new AutoDriver(stage, car, 0.92);
  car.reset(p.x, p.z, p.yaw);
  const height = stage.height.bind(stage);
  let calls = 0;
  stage.height = (x, z, pressed) => { calls++; return height(x, z, pressed); };
  const trace = new Float64Array(4800 * 6);
  for (let i = 0; i < 4800; i++) {
    bot.update(DT); sim.step();
    trace.set([car.px, car.py, car.pz, car.engine.rpm, car.wy, car.vz], i * 6);
  }
  sim.world.free();
  // Earlier checkouts expose these tables as ordinary TypeScript-private fields.
  const grid = stage.roadGrid?.() ?? (stage as unknown as RoadGrid);
  const tables = digest(Int32Array.from(grid.near), grid.around);
  const row = Math.floor((stage.pz[1000] + stage.half) * 2);
  raster.length = 0;
  for (const r0 of [0, row, 4092]) {
    worker.onmessage({ data: { job: 'raster', stage: r0 ? undefined : data, r0, r1: r0 + 4, last: r0 === 4092 } });
  }
  const result = { name, trace: digest(trace), tables, raster: digest(...raster) };
  if (verifyAll) console.log(JSON.stringify(result));
  else console.log({ ...result, buildUserMs: builds, handoffUserMs: handoffs, heightCalls: calls });
}

// Synthetic long runs with repeatable data. Batch finishes to make sub-millisecond costs measurable.
const { TestGround }: typeof import('../../src/physics/surface.ts') = await import(source('physics/surface'));
const sim = await Sim.create(new TestGround()), car = sim.car;
for (const n of [4800, 36_001]) {
  const rec = new Recorder();
  const info: RunInfo = { stage: 'forest', dir: 'forward', car: 'car17', night: false, key: 'k', total: n / 20, penalty: 0, sectors: [], at: 1, version: 1 };
  car.reset(0, 0, 0);
  for (let i = 0; i < n; i++) {
    car.px = 231 * Math.cos(0.001 * i); car.pz = 111 * Math.sin(0.003 * i); car.py = -10.3 * i / n;
    car.qx = Math.cos(i); car.qy = Math.sin(i); car.steerAngle = 0.4 * Math.cos(i / 25);
    car.input.throttle = i % 20 / 20; car.vz = i % 60; car.gear = i % 4;
    rec.step(sim, i / 20, i * 1.12, 10);
  }
  let run = rec.finish(info);
  const count = n === 4800 ? 50 : 10, start = time();
  for (let i = 0; i < count; i++) run = rec.finish(info);
  const finishUserMs = (time() - start) / count;
  const result = { n, recording: digest(...Object.values(run.data), await pack(run)) };
  if (verifyAll) console.log(JSON.stringify(result));
  else console.log({ ...result, finishUserMs });
}
sim.world.free();
