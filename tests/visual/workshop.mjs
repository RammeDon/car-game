/** With Vite running and Playwright installed, run node tests/visual/workshop.mjs.
 * Uses the same manual physics clock as shots.ts so slow software GPUs work too. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const root = process.env.GAME_URL || 'http://localhost:5173/';
  await page.goto(root + '?test&stage=sunbank&car=car86&webgl&notaa&fixed&w=800&h=450');
  await page.waitForFunction('window.ready || window.failed', null, { timeout: 180000 });
  assert.equal(await page.evaluate(() => window.failed || ''), '');
  const click = action => page.locator('[data-do="' + action + '"]').click();
  const fit = key => page.locator('[data-k="fit ' + key + '"] i:last-child').click();
  const boost = () => page.locator('[data-k="tune boost"]').count();
  await page.evaluate(() => game.ui.show('plan'));
  await click('modify');
  await click('section Performance');
  await fit('part_turbo');
  await click('fine');
  await click('tab engine');
  assert.equal(await boost(), 1);
  await click('undo');
  assert.equal(await boost(), 0);
  await page.evaluate(() => game.ui.back());
  await fit('part_turbo');
  await fit('part_engine');
  await fit('part_nitrous');
  await click('section Paint');
  await fit('neon');
  await fit('paint');
  await click('section Body');
  await fit('spoiler');
  await fit('exhaust');
  await click('fitted');
  // Reload the persisted build into a fresh simulator and renderer.
  await page.reload();
  await page.waitForFunction('window.ready || window.failed', null, { timeout: 180000 });
  assert.deepEqual(await page.evaluate(() => {
    // Manual test mode skips the five warm-up frames used by Game.drive.
    // During warm-up even inactive effects submit a dummy instance.
    for (let i = 0; i < 5; i++) game.tick(1 / 60);
    game.restart();
    for (let i = 0; i < 800 && game.state === 'countdown'; i++) game.step();
    return [game.state, game.sim.car.nitrous, game.sim.car.spec.id, game.setups.look('car86').spoiler];
  }), ['driving', 1, 'car86', 1]);
  await page.keyboard.down('w');
  await page.keyboard.down('z');
  const [used, jets] = await page.evaluate(() => {
    game.input.poll();
    for (let i = 0; i < 335; i++) game.step();
    game.tick(0.03);
    return [game.sim.car.nitrous, game.view.flames.balls.geo.instanceCount];
  });
  assert(used > 0 && used < 1);
  assert(jets > 0);
  mkdirSync('.cache', { recursive: true });
  await page.screenshot({ path: '.cache/workshop-lap.jpg' });
  await page.keyboard.up('z');
  assert.equal(await page.evaluate(() => {
    game.tick(1 / 60);
    return game.view.flames.balls.geo.instanceCount;
  }), 0);
  assert.deepEqual(await page.evaluate(() => {
    game.input.release();
    game.comeBack('Recovery');
    for (let i = 0; i < 240; i++) game.step();
    const remaining = game.sim.car.nitrous;
    game.restart();
    return [remaining, game.sim.car.nitrous];
  }), [used, 1]);
  assert.deepEqual(errors, []);
  console.log('Workshop, turbo undo, reload, nitrous, recovery and restart passed.');
} finally {
  await browser.close();
}
