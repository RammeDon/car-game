/** Browser restrictions and the automatic benchmark with a manual gearbox. Run against vite preview. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DT } from '../../src/physics/sim.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  page.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(`{
    const deny = () => { throw new DOMException('Unavailable', 'SecurityError'); };
    for (const key of ['indexedDB', 'localStorage']) Object.defineProperty(window, key, { get: deny });
    navigator.getGamepads = deny;
    Object.defineProperty(AudioContext.prototype, 'audioWorklet', { get: deny });
  }`);
  await page.goto((process.argv[2] ?? 'http://localhost:4173/') + '?test&stage=fast&webgl&look=low&notaa&w=160&h=90&ground=256&shadow=256');
  await page.waitForFunction('window.ready || window.failed', null, { timeout: 150_000 });
  assert.equal(await page.evaluate('window.failed'), undefined);
  assert.ok(await page.evaluate(`(async () => {
    const g = window.game, model = g.view.car, p = g.sim.car.p;
    model.fit({ ...p, street: !p.street, ride: 0.3 });
    await g.lay();
    return !!model.values.shod.value.x === !!p.street && model.body.position.y === (p.ride ?? 0) - p.cgHeight;
  })()`), 'Cached stage restores its tyres and ride height after another preview');
  const state = await page.evaluate(`(() => {
    const g = window.game, car = g.sim.car;
    g.input.poll(); g.input.rumble(null);
    g.ui.settings.set('gearbox', 'manual');
    car.input.clutch = car.clutchPedal = 1;
    g.startBench();
    for (let i = 0; i < ${Math.round(20 / DT)}; i++) g.step();
    const result = { distance: g.s, gear: car.gear, clutch: car.clutchPedal, automatic: car.autoShift };
    g.restart();
    return { ...result, manualRestored: !car.autoShift && g.ui.settings.v.gearbox === 'manual' };
  })()`);
  assert.ok(state.automatic && state.distance > 650 && state.gear > 1 && state.clutch === 0 && state.manualRestored, JSON.stringify(state));
  console.log('Benchmark with manual controls', state);
  await page.waitForFunction('window.game.sound.mixer', null, { timeout: 60_000 });
  assert.ok(await page.evaluate('window.game.sound.mixer.clips.size > 0'));
  await page.keyboard.down('ArrowUp');
  assert.equal(await page.evaluate('window.game.input.poll(), window.game.input.raw.up'), 1);
  await page.keyboard.up('ArrowUp');
  await page.evaluate('window.game.tick(1/60)');
  await page.evaluate('window.game.home()');
  assert.match(await page.innerText('.next [role=status]'), /only until you reload or close this tab/);
  await page.evaluate(`window.game.ui.verdict({
    fps: 0.26, low: 0.18, card: 3800, processor: 40, refresh: 1 / 60,
    machine: { kind: 'software', card: 'Software' }, glass: { w: 960, h: 540 },
    now: 'Low', level: 'Lowest', expect: 0.4, table: [{ name: 'Low', fps: 0.26, busy: 2 }]
  })`);
  assert.match(await page.textContent('.page .big'), /^<1/);
  assert.match(await page.innerText('.page'), /Enable hardware acceleration/);
  assert.doesNotMatch(await page.innerText('.page'), /graphics card sets the pace/i);
  assert.deepEqual(errors, []);
  console.log('Keyboard, recorded sounds and stage startup work with browser features denied');
} finally { await browser.close(); }
