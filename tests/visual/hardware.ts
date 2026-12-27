/**
 * With both production previews running, keep the headed browser in front and run
 * node --import tsx tests/visual/hardware.ts WebGPU forest day [pairs=4] [seconds=90]
 * Use WebGL2 for the fallback path. CHROME_PATH optionally selects a local Chrome binary.
 */
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { LOOKS, pictureOf, PRESETS, type Picture } from '../../src/game/graphics.ts';
import { STAGES } from '../../src/game/stages.ts';

type Build = 'baseline' | 'candidate';
type Sample = { middle: number; of: number };
interface Report {
  stage: string; backend: string; canvas: string; frames: number;
  resolutionScaleAverage: number; resolutionScaleLowest: number;
  medianMs: number; p95Ms: number; p99Ms: number; onePercentLowFps: number;
  graphicsCardMs: Sample | 'not available'; processorMs: Sample; trianglesMillion: Sample; memoryMB: number;
}
export interface Capture {
  report: Report; entry: string; adapter: string; compatibility: boolean; fallback: boolean; hidden: boolean; elapsed: number;
  picture: Picture; night: boolean; camera: string; dynamic: boolean; eased: number; metres: number;
  choice: { night: boolean; stage: string; car: string; dir: string };
}
export function config([backend = 'WebGPU', stage = 'forest', light = 'day', pairs = '4', seconds = '90', ...extra]: string[]) {
  assert(backend === 'WebGPU' || backend === 'WebGL2', 'Use WebGPU or WebGL2');
  assert(STAGES.some(s => s.id === stage), 'Unknown stage');
  assert(light === 'day' || light === 'night', 'Use day or night');
  assert(!extra.length && Number.isInteger(+pairs) && +pairs >= 2 && +pairs <= 20 && Number.isInteger(+seconds) && +seconds >= 20 && +seconds <= 120, 'Use 2–20 pairs of 20–120 seconds');
  const night = light === 'night';
  const query = `?bench=${seconds}&short&fixed&look=high&scale=1&w=1920&h=1080&stage=${stage}&night=${+night}&car=car17&dir=forward${backend === 'WebGL2' ? '&webgl' : ''}`;
  return { backend, stage, night, pairs: +pairs, seconds: +seconds, query };
}
export const order = (i: number): Build[] => i % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate'];
const defaults = Object.fromEntries([...LOOKS].map(([key, setting]) => [key, setting.start]));
export const high = pictureOf({ ...defaults, ...PRESETS.high, gPixels: 'full' }); // explicit w overrides the width cap

export function validate(c: Capture, cfg: ReturnType<typeof config>, previous?: Pick<Capture, 'adapter' | 'compatibility'>) {
  const r = c.report;
  const identified = /intel|nvidia|geforce|amd|radeon|apple|adreno|qualcomm|\barm\b|mali|powervr|xclipse|broadcom/i.test(c.adapter);
  assert(identified && !c.fallback && !/unknown|swiftshader|llvmpipe|lavapipe|software|basic render|warp\b|virtualbox|vmware|virgl|softpipe|swrast|\bcpu\b/i.test(c.adapter), `Unverified or software adapter ${c.adapter}`);
  if (previous) {
    assert.equal(c.adapter, previous.adapter, 'GPU changed between visits');
    assert.equal(c.compatibility, previous.compatibility, 'WebGPU feature level changed between visits');
  }
  assert.equal(r.backend, cfg.backend);
  assert.equal(r.stage, cfg.stage);
  assert.deepEqual(c.choice, { stage: cfg.stage, night: cfg.night, car: 'car17', dir: 'forward' });
  assert.equal(c.night, cfg.night);
  assert.equal(c.camera, 'chase');
  assert.deepEqual(c.picture, high, 'Active graphics differ from High');
  assert(!c.hidden && !c.dynamic && c.eased === 0, 'Hidden or adaptive run');
  assert(r.canvas === '1920x1080' && r.resolutionScaleAverage === 1 && r.resolutionScaleLowest === 1, 'Rendering resolution changed');
  assert(c.elapsed >= cfg.seconds && Number.isInteger(r.frames) && r.frames >= 300, 'Incomplete drive or fewer than 300 timed frames');
  assert(Number.isFinite(c.metres) && c.metres > 100, 'The car did not cover a meaningful stretch of the stage');
  assert(r.processorMs.of === r.frames && r.trianglesMillion.of === r.frames, 'Missing frame samples');
  assert(r.medianMs <= r.p95Ms && r.p95Ms <= r.p99Ms, 'Invalid frame percentiles');
  if (r.graphicsCardMs !== 'not available') assert(r.graphicsCardMs.of > 0, 'Missing GPU samples');
  for (const [k, v] of Object.entries(metrics(r))) assert(k === 'gpuMs' && r.graphicsCardMs === 'not available' || (v !== null && Number.isFinite(v) && v > 0), `Invalid ${k}`);
}
// A stalled browser can drop simulation steps even with a fixed graphics preset.
// Timings from substantially different road sections cannot be compared directly.
export function checkDistance(a: number, b: number) {
  assert(Math.abs(b - a) <= a * 0.05, `Travel differed by over 5% (${a} m versus ${b} m)`);
}
export function trackBuild(entries: Partial<Record<Build, string>>, build: Build, entry: string) {
  assert(/^\/assets\/index-[\w-]+\.js$/.test(entry), 'Expected a production preview');
  if (entries[build]) assert.equal(entry, entries[build], 'Preview changed during the benchmark');
  assert.notEqual(entry, entries[build === 'baseline' ? 'candidate' : 'baseline'], 'Both ports serve the same build');
  entries[build] = entry;
}
const metrics = (r: Report) => ({
  medianMs: r.medianMs, p95Ms: r.p95Ms, p99Ms: r.p99Ms, onePercentLowFps: r.onePercentLowFps,
  cpuMs: r.processorMs.middle, gpuMs: r.graphicsCardMs === 'not available' ? null : r.graphicsCardMs.middle,
  trianglesMillion: r.trianglesMillion.middle, memoryMB: r.memoryMB,
});
const median = (a: number[]) => {
  a.sort((x, y) => x - y);
  return +((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2).toFixed(3);
};
type Pair = Record<Build, Report>;
export function summarize(pairs: Pair[]) {
  const runs = pairs.map(p => ({ a: metrics(p.baseline), b: metrics(p.candidate) }));
  const keys = Object.keys(runs[0].a) as (keyof ReturnType<typeof metrics>)[];
  return Object.fromEntries(keys.map(k => {
    const matched = runs.filter(r => r.a[k] !== null && r.b[k] !== null);
    return [k, !matched.length ? null : {
      pairs: matched.length,
      baseline: median(matched.map(r => r.a[k]!)), candidate: median(matched.map(r => r.b[k]!)),
      pairedDelta: median(matched.map(r => r.b[k]! - r.a[k]!)),
      pairedPercent: median(matched.map(r => 100 * (r.b[k]! / r.a[k]! - 1))),
    }];
  }));
}

async function main() {
  const cfg = config(process.argv.slice(2)), pairs: Pair[] = [];
  const { chromium } = createRequire(import.meta.url)('playwright');
  const out = '.cache/hardware-' + Date.now();
  mkdirSync(out, { recursive: true });
  const save = (name: string, value: unknown) => writeFileSync(`${out}/${name}.json`, JSON.stringify(value, (_k, v) => v === Infinity ? 'Infinity' : v, 2), { flag: 'wx' });
  console.log(out, cfg);
  const browser = await chromium.launch({ headless: false, executablePath: process.env.CHROME_PATH, args: ['--disable-software-rasterizer'] });
  const entries: Partial<Record<Build, string>> = {};
  let device: Pick<Capture, 'adapter' | 'compatibility'> | undefined;
  try {
    for (let i = 0; i < cfg.pairs; i++) {
      const pair = {} as Pair, metres = {} as Record<Build, number>;
      for (const build of order(i)) {
        const url = `http://localhost:${build === 'baseline' ? 4173 : 4180}/${cfg.query}`;
        console.log(`Pair ${i + 1} of ${cfg.pairs}, ${build}`, url);
        const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
        try {
          const page = await context.newPage(), errors: string[] = [];
          page.on('pageerror', (e: Error) => errors.push(e.message));
          page.on('console', (m: { type(): string; text(): string }) => {
            if (m.type() === 'error') errors.push(m.text().slice(0, 500));
          });
          await page.addInitScript("document.addEventListener('visibilitychange', () => { if (document.hidden) window.wasHidden = true })");
          await page.goto(url);
          await page.waitForFunction('window.ready || window.failed', null, { timeout: 240_000 });
          await page.evaluate(`(() => {
            if (window.failed) throw Error(window.failed);
            const b = window.game.view.renderer.backend;
            b.device?.addEventListener('uncapturederror', e => console.error(e.error.message));
            b.device?.lost.then(e => console.error('Device lost', e.message));
            b.gl?.canvas.addEventListener('webglcontextlost', () => console.error('WebGL context lost'));
          })()`);
          await page.waitForFunction('window.benchReport || window.failed', null, { timeout: 240_000 + 1000 * cfg.seconds, polling: 500 });
          // Report.graphics uses an auxiliary WebGL context. Read the actual backend instead.
          const c: Capture = await page.evaluate(`(() => {
            if (window.failed) throw Error(window.failed);
            const g = window.game, v = g.view, b = v.renderer.backend, gl = b.gl;
            const ext = gl?.getExtension('WEBGL_debug_renderer_info'), a = b.device?.adapterInfo ?? b.adapter?.info;
            return { report: window.benchReport, elapsed: window.bench.t, hidden: !!window.wasHidden || document.hidden,
              entry: new URL(document.querySelector('script[type=module][src]').src).pathname,
              compatibility: v.backend === 'WebGPU' && !!b.compatibilityMode,
              metres: window.benchReport.alongStage.at(-1)?.s - g.way.data.startS,
              choice: g.choice, camera: v.cameras.mode, picture: v.now, night: v.night.on, dynamic: v.dynamic, eased: v.eased,
              adapter: v.backend === 'WebGPU'
                ? a ? [a.vendor, a.architecture, a.device, a.description].filter(Boolean).join(' ') : window.benchReport.adapter
                : ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '',
              fallback: !!(a?.isFallbackAdapter || b.adapter?.isFallbackAdapter) };
          })()`);
          save(`${i + 1}-${build}`, { url, browser: browser.version(), errors, ...c });
          assert.deepEqual(errors, []);
          validate(c, cfg, device);
          trackBuild(entries, build, c.entry);
          device = { adapter: c.adapter, compatibility: c.compatibility };
          pair[build] = c.report;
          metres[build] = c.metres;
        } finally { await context.close(); }
      }
      checkDistance(metres.baseline, metres.candidate);
      pairs.push(pair);
    }
    const summary = summarize(pairs);
    save('summary', { cfg, entries, ...device, browser: browser.version(), summary });
    console.table(summary);
  } finally { await browser.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
