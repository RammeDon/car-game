/** Run against Vite with Playwright available. Keep one renderer alive across
 * changes, and count pipelines created after the loading screen has left. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const root = process.env.GAME_URL || 'http://localhost:5173/';
  await page.goto(root + '?test&stage=locks&car=car70&look=high&fixed&w=1920&h=1080');
  await page.waitForFunction('window.ready || window.failed', null, { timeout: 180000 });
  assert.equal(await page.evaluate(() => window.failed || ''), '');
  const results = await page.evaluate(async () => {
    const view = game.view, device = view.renderer.backend.device, results = [];
    let pipelines = 0;
    if (device) for (const key of ['createRenderPipeline', 'createRenderPipelineAsync']) {
      const create = device[key].bind(device);
      device[key] = (...args) => { pipelines++; return create(...args); };
    }
    for (const [track, car, night] of [
      ['locks', 'car70', false], ['locks', 'car70', true], ['locks', 'car73', true],
      ['locks', 'car73', false], ['locks', 'car86', false], ['sunbank', 'car86', true],
      ['locks', 'car70', false],
    ]) {
      let retired = false;
      const previous = view.things;
      previous.addEventListener('dispose', () => { retired = true; });
      Object.assign(game.ui.settings.v, { track, streetCar: car, night: String(+night) });
      game.ui.stage = track;
      await game.drive(track);
      if (game.state !== 'countdown' || view.night.on !== night || view.car.id !== car) throw Error('Wrong race');
      const released = previous === view.things || retired;
      for (let i = 0; i < 500; i++) game.step();
      game.state = 'demo';
      pipelines = 0;
      let worst = 0;
      for (let i = 0; i < 145; i++) {
        if (i === 28) view.flames.bang(1);
        if (i === 50) game.place(1020, 28);
        if (i === 80) game.place(2100, 30);
        if (i === 115) game.place(game.way.data.finishS - 80, 38);
        const t = performance.now();
        game.tick(1 / 60);
        if (device) await device.queue.onSubmittedWorkDone();
        else await new Promise(requestAnimationFrame);
        worst = Math.max(worst, performance.now() - t);
      }
      results.push({ track, car, night, released, backend: view.backend, pipelines, worst: Math.round(worst) });
    }
    return results;
  });
  console.table(results);
  assert.deepEqual(errors, []);
  for (const run of results) {
    assert(run.released, 'Previous scenery retained after loading');
    if (run.backend === 'WebGPU') assert.equal(run.pipelines, 0, 'Late pipeline on ' + JSON.stringify(run));
  }
} finally { await browser.close(); }
