/**
 * What the browser does around the scripts while driving: laying out and painting the instruments, handing over canvases. The game runs by itself at the pace of the
 * browser, in a large window, but the picture is tiny and the graphics card does nothing.
 * tsx tests/visual/page.ts [stage=forest&car=car12] [address] [seconds]
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), [extra = '', url = 'http://localhost:4173/', sec = '8'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.addInitScript('window.__name = f => f'); await p.goto(`${url}?test&offscreen&w=64&h=36&ground=256&shadow=512&${extra}`); await p.waitForFunction('window.ready||window.failed', null, { timeout: 200_000 }); const c = await p.context().newCDPSession(p); await c.send('Performance.enable');
const run = async (what: string, hud: boolean): Promise<void> => {
  await p.evaluate(async (hud: boolean) => {
    const W = window as any, g = W.game, v = g.view, D = v.renderer.backend.device; if (!W.going) { W.going = true; g.state = 'driving'; g.ui.hide(); v.dynamic = false; g.setCamera('chase'); g.place(1000, 26); const own = g.control.update.bind(g.control); g.control.update = (car: unknown, r: unknown, dt: number) => { own(car, r, dt); g.auto.update(dt); }; for (let i = 0; i < 20; i++) { await new Promise(n => requestAnimationFrame(n)); g.tick(1 / 60); if (i < 8) await D.queue.onSubmittedWorkDone(); }
    // End the warmup before measuring CPU work. Parcel bound its own submit at startup.
    await D.queue.onSubmittedWorkDone();
    v.clock.works = false;
    D.queue.submit = () => undefined;
    if (v.parcel) v.parcel.direct = D.queue.submit;
    W.n = 0; const loop = () => { g.tick(1 / 60); W.n++; requestAnimationFrame(loop); }; loop(); }
    g.hud.show(hud); if (!hud) g.hud.update = g.hud.sectors = () => undefined; await new Promise(r => setTimeout(r, 2500));
  }, hud);
  const read = async () => ({ n: await p.evaluate('window.n') as number, m: Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((q: { name: string; value: number }) => [q.name, q.value])) as Record<string, number> }), a = await read(); await p.waitForTimeout(Number(sec) * 1000); const z = await read(), n = z.n - a.n, d = (k: string) => (z.m[k] - a.m[k]) * 1000 / n; console.log(`${what.padEnd(20)} ${n} pictures; ms of the processor per picture: ${d('TaskDuration').toFixed(2)}, of it scripts ${d('ScriptDuration').toFixed(2)}, layout and style ${(d('LayoutDuration') + d('RecalcStyleDuration')).toFixed(2)}, painting and the rest ${(d('TaskDuration') - d('ScriptDuration') - d('LayoutDuration') - d('RecalcStyleDuration')).toFixed(2)}`);
};
await run('with instruments', true); await run('without', false); await b.close();
