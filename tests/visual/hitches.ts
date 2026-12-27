/**
 * Measure script time while driving. Only warmup submits GPU work.
 * tsx tests/visual/hitches.ts [stage=givre&car=car30&night=1] [address] [pictures] [second address]
 * A second address alternates the order of the two builds at each 100-frame stretch.
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const extra = process.argv[2] ?? '', url = process.argv[3] ?? 'http://localhost:4173/', count = Number(process.argv[4] ?? 700);
const urls = process.argv[5] ? [url, process.argv[5]] : [url];
assert(Number.isInteger(count) && count > 5);
type Tick = { ms: number; s: number; part: Record<string, number>; prog: number };
const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] });
const errors: string[] = [];

async function prepare(address: string) {
  const page = await b.newPage({ viewport: { width: 160, height: 90 } });
  await page.addInitScript('window.__name = f => f');
  page.on('pageerror', (e: Error) => errors.push(e.message));
  await page.goto(`${address}?test&offscreen&w=64&h=36&ground=256&shadow=512&blur=0&notaa&${extra}`);
  await page.waitForFunction('window.ready||window.failed', null, { timeout: 240_000 });
  await page.evaluate(async () => {
    const W = window as any;
    if (W.failed) throw Error(W.failed);
    const g = W.game, v = g.view, part: Record<string, number> = {};
    if (v.backend !== 'WebGPU') throw Error('Expected WebGPU');
    g.state = 'demo'; v.dynamic = false;
    const wrap = (o: any, m: string, k: string) => {
      if (typeof o?.[m] !== 'function') return;
      const f = o[m];
      o[m] = function (...a: unknown[]) {
        const t = performance.now();
        try { return f.apply(this, a); } finally { part[k] = (part[k] ?? 0) + performance.now() - t; }
      };
    };
    wrap(v.vegetation, 'update', 'plants'); wrap(v.wayside, 'update', 'roadside'); wrap(v.crowd, 'update', 'people');
    wrap(v.effects, 'update', 'dust'); wrap(v.car, 'update', 'car'); wrap(v.shadows, 'follow', 'shadow place');
    wrap(v.shadows, 'updateBefore', 'shadow maps'); wrap(v.mirror, 'render', 'mirror');
    wrap(g, 'step', 'game step'); wrap(g.sim, 'step', 'physics'); // nested, not additive
    wrap(v.post, 'render', 'drawing'); wrap(v.night, 'update', 'night'); wrap(v.streaks, 'update', 'streaks');
    let made = 0;
    const D = v.renderer.backend.device;
    for (const m of ['createRenderPipeline', 'createRenderPipelineAsync', 'createShaderModule', 'createTexture']) {
      const f = D[m].bind(D);
      D[m] = (...a: unknown[]) => { made++; return f(...a); };
    }
    for (let i = 0; i < 6; i++) { g.tick(1 / 60); await D.queue.onSubmittedWorkDone(); }
    // Parcel captured the original submit during setup. Suppress both routes only after warmup.
    v.clock.works = false;
    D.queue.submit = () => undefined;
    if (v.parcel) v.parcel.direct = D.queue.submit;
    W.interval = async (start: number, total: number) => {
      const log: Tick[] = [];
      g.place(60 + (g.stage.n - 500) * start / total, 26);
      await new Promise(q => setTimeout(q, 0));
      for (let i = 0; i < Math.min(100, total - start); i++) {
        for (const k in part) delete part[k];
        await new Promise(requestAnimationFrame); // Three updates some things once per browser frame.
        made = 0;
        const t = performance.now();
        g.tick(1 / 60);
        const ms = performance.now() - t;
        if (i >= 5) log.push({ ms, s: Math.round(g.s), part: { ...part }, prog: made });
      }
      return log;
    };
  });
  return { page, log: [] as Tick[] };
}

const f = (x: number) => x.toFixed(1);
function report(log: Tick[]) {
  const all = log.map(q => q.ms).sort((a, b) => a - b);
  const at = (q: number) => f(all[Math.floor(all.length * q)]);
  const mean: Record<string, number> = {};
  for (const q of log) for (const k in q.part) mean[k] = (mean[k] ?? 0) + q.part[k] / log.length;
  console.log(`script time per picture: middle ${at(0.5)} ms, 95 % under ${at(0.95)}, 99 % under ${at(0.99)}, slowest ${f(all[all.length - 1])}; pictures that made new programs or textures: ${log.filter(q => q.prog).length}`);
  console.log('mean by part (physics is inside game step):', Object.entries(mean).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${x.toFixed(2)}`).join(', '));
  console.log(`${all.length} measured, ${all.filter(x => x > 16.67).length} over 16.67 ms, ${all.filter(x => x > 33.33).length} over 33.33 ms`);
  for (const q of [...log].sort((a, b) => b.ms - a.ms).slice(0, 8)) console.log(`  ${f(q.ms).padStart(6)} ms at ${q.s} m  ${Object.entries(q.part).filter(e => e[1] > 0.4).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${f(x)}`).join(', ')}${q.prog ? `  (${q.prog} new programs or textures)` : ''}`);
}

try {
  const runs = [];
  for (const address of urls) {
    runs.push(await prepare(address));
    if (urls.length > 1) console.log('Warmed up', address);
  }
  for (let start = 0; start < count; start += 100) {
    for (const { page, log } of start % 200 ? [...runs].reverse() : runs) {
      if (runs.length > 1) await page.bringToFront();
      log.push(...await page.evaluate(([i, n]: number[]) => (window as any).interval(i, n), [start, count]));
    }
    assert.deepEqual(errors, []);
  }
  if (runs.length > 1) {
    const positions = runs.map(run => run.log.map(t => t.s));
    assert.deepEqual(positions[0], positions[1], 'The drives covered different sections');
  }
  runs.forEach((run, i) => { if (runs.length > 1) console.log(urls[i]); report(run.log); });
} finally { await b.close(); }
