/** How long a car change in the car park takes, and the longest time the picture stands still meanwhile. tsx tests/visual/carchange.ts [--url address] [--gpu] */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), opt = (k: string, d: string) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; }, url = opt('--url', 'http://localhost:4173/'), gpu = args.includes('--gpu');
const b = await chromium.launch({ args: gpu ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } }); let bad = 0; p.on('pageerror', (e: Error) => { bad++; console.log('ERR', e.message); }); await p.addInitScript('window.__name = f => f');
await p.goto(`${url}?w=64&h=36${gpu ? '&offscreen' : '&webgl'}`); await p.waitForFunction("window.game && window.game.state === 'garage'", null, { timeout: 100_000 }); await p.waitForTimeout(2500);
const r = await p.evaluate(async () => {
  const g = (window as any).game, out: any[] = [], id = () => g.view.car.shape.id, next = () => new Promise<number>(q => requestAnimationFrame(q)), wait = (ms: number) => new Promise(q => setTimeout(q, ms)); g.view.dynamic = false; g.ui.show('home'); g.ui.show('car'); await wait(3000);
  // Without a screen nothing holds pictures back, and a slow machine queues them up for seconds. A real one never has more than two or three on their way
  const queue = g.view.renderer.backend.device?.queue, raf = window.requestAnimationFrame.bind(window); if (queue) window.requestAnimationFrame = f => raf(() => { void queue.onSubmittedWorkDone().then(() => f(performance.now())); }); await wait(1500);
  const long: number[] = []; new PerformanceObserver(l => { for (const e of l.getEntries()) long.push(e.duration); }).observe({ entryTypes: ['longtask'] });
  const calm: number[] = []; let t = performance.now(); for (let i = 0; i < 25; i++) { await next(); const n = performance.now(); calm.push(n - t); t = n; } calm.sort((x, y) => x - y);
  for (const to of ['car30', 'car6', 'car17', 'car30']) { long.length = 0; const a = performance.now(), gaps: number[] = []; g.ui.settings.set('car', to); void g.showCar(); let last = a, there = 0; for (let after = 0; after < 6 && performance.now() - a < 40_000;) { await next(); const n = performance.now(); gaps.push(n - last); last = n; if (id() === to) { there ||= n - a; after++; } } await wait(50); out.push({ to, there: Math.round(there), standstill: Math.round(Math.max(...gaps)), longest: Math.round(Math.max(0, ...long)), pictures: gaps.length }); await wait(700); }
  return { calm: Math.round(calm[12]), out };
});
console.log(`one picture takes ${r.calm} ms here (no graphics card)`); for (const o of r.out) console.log(`to ${o.to}: there after ${o.there} ms, longest standstill ${o.standstill} ms, longest piece of work ${o.longest} ms, ${o.pictures} pictures meanwhile`); await b.close(); process.exit(bad ? 1 : 0);
