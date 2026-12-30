/** A failed request, a retry, a manual start, a benchmark and lost WebGL context in one tab. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { rallyOf } from '../../src/game/stages.ts';

const lossOnly = process.argv.includes('--loss-only');
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
  page.setDefaultTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => { if (errors.length < 20) { errors.push(e.message); console.log(e.stack); } });
  page.on('console', (m: { type(): string; text(): string }) => {
    if (m.text().startsWith('Recovery:')) console.log(m.text());
    if (errors.length < 20 && m.type() === 'error' && !/Device Lost|context lost/i.test(m.text())) errors.push(m.text());
  });
  const state = (expr: string) => page.evaluate(`(() => { const g = window.game, u = g.ui; return ${expr}; })()`);
  await page.addInitScript("localStorage.setItem('gravel-settings', JSON.stringify({stage: 'fast'}))");
  await page.goto((process.argv.find(s => s.startsWith('http')) ?? 'http://localhost:4173/') + '?webgl&look=low&notaa&w=192&h=108&ground=256&shadow=256' + (lossOnly ? '&test&stage=forest' : ''));
  await page.waitForFunction('window.ready || window.failed');
  assert.equal(await page.evaluate('window.failed'), undefined);
  if (lossOnly) {
    await state('g.restart()');
  } else {
    // Advance the actual game manually for repeatable input timing, with the drawing pass enabled.
    await state('g.loop = () => {}');
    await page.keyboard.press('KeyX');
    await state("(u.shop.name = '123456789012345678', u.show('name', true))");
    await page.keyboard.press('Space');
    assert.equal(await page.textContent('.written'), '123456789012345678');
    await state("(u.settings.set('gPixels', 'full'), u.looks.tab = 'screen', u.show('graphics', true))");
    assert.equal(await page.textContent('[data-k=gPixels] u'), '192 x 108');
    await state("u.show('home', true)");
    console.log('Name limit and full display resolution passed');

    // A captive portal or static host can send HTML with a successful HTTP status.
    await page.route('**/stage/stage.json', (route: { fulfill(o: object): Promise<void> }) => route.fulfill({ contentType: 'text/html', body: '<html>Offline</html>' }));
    const enter = async () => {
      await page.click('[data-do="go stages"]');
      await page.click(`[data-do="rally ${rallyOf('forest').id}"]`);
      await page.click('[data-do="pick forest"]');
      await page.click('.go');
    };
    await enter();
    await page.waitForSelector('.loadNotice');
    assert.ok(await state("g.state === 'garage' && u.screen === 'home'"));
    await page.unroute('**/stage/stage.json');
    await enter();
    await page.waitForFunction("game.state === 'countdown'");
    console.log('Failed stage request returned to the menu and retried in the same tab');
    // As in play.ts, leave vegetation to the dedicated driving test.
    await state('g.view.vegetation.group.visible = false');
    await page.keyboard.press('KeyG');
    await page.keyboard.press('KeyE');
    await page.keyboard.down('ArrowUp');
    assert.ok(await state(`(() => {
      const c = g.sim.car, start = g.s;
      g.input.poll();
      for (let i = 0; i < 480; i++) g.step();
      return !c.autoShift && c.gear === 1 && g.state === 'driving' && Math.abs(start - g.s) < 0.1;
    })()`));
    await page.keyboard.up('ArrowUp');
    await page.keyboard.press('KeyE');
    assert.equal(await state('g.sim.car.targetGear'), 2);
    await state("g.tick(1/60)");
    assert.equal(await page.locator('.secs div').count(), 4);
    await page.keyboard.press('KeyP');
    await state("(g.gains.push({time:10, gain:null}), g.time = 10, g.penalty = 10, g.benchmark())");
    await state("g.tick(1/60)");
    assert.ok(await state("g.state === 'demo' && !g.time && !g.penalty && !g.gains.length"));
    assert.ok(await state("g.hud.dial.now.throttle === g.sim.car.input.throttle && g.hud.dial.now.brake === g.sim.car.input.brake"));
    assert.equal(await page.locator('.secs div').count(), 0);
    assert.equal(await page.textContent('.time .pen'), '');
    await page.keyboard.press('Escape');
    await state("g.drive('forest')");
    await state("g.tick(1/60)");
    assert.equal(await page.locator('.secs div').count(), 4);
    console.log('Shifting, benchmark isolation and restoring the stage HUD passed');
  }
  await page.evaluate(() => {
    const gl = (window as any).game.view.renderer.backend.gl as WebGL2RenderingContext;
    gl.canvas.addEventListener('webglcontextlost', () => console.log('Recovery: context-loss event received'), { capture: true });
    gl.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await page.waitForFunction('game.lost && !document.pointerLockElement');
  await page.waitForSelector('dialog.failure[open]');
  assert.equal(await page.textContent('dialog.failure button'), 'Reload game');
  assert.ok(await state("g.lost && g.input.menu && !document.pointerLockElement"));
  assert.deepEqual(errors, []);
  console.log('Graphics loss released input and offered a reload');
} finally { await browser.close(); }
