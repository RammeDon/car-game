/**
 * How much every road gives the graphics card to draw: draw commands and triangles at twelve places along each, the mean and the most. The counts are exact on any machine, so this says at once whether a new road asks for
 * more than the old ones of its landscape. Also how long it takes to load. tsx tests/visual/load.ts [address] [stage ...]
 */
import { createRequire } from 'node:module';
import { STAGES } from '../../src/game/stages.ts';
const { chromium } = createRequire(import.meta.url)('playwright'), args = process.argv.slice(2), url = args[0]?.startsWith('http') ? args.shift()! : 'http://localhost:4173/', want = args.length ? args : STAGES.map(s => s.id);
for (const id of want) {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 160, height: 90 } }), t0 = Date.now(); p.on('pageerror', (e: Error) => console.log('ERROR', id, e.message)); await p.addInitScript('window.__name = f => f'); await p.goto(`${url}?test&webgl&w=160&h=90&blur=0&notaa&ground=256&shadow=256&stage=${id}`); await p.waitForFunction('window.ready||window.failed', null, { timeout: 150_000 }); const ready = Date.now() - t0;
  const r = await p.evaluate(async () => { const g = (window as any).game, v = g.view, D = g.way.data, out: number[][] = []; g.loop = () => undefined; v.dynamic = false; for (let i = 0; i < 12; i++) { g.place(D.startS + (D.finishS - D.startS) * (i + 0.5) / 12, 25); for (let k = 0; k < 3; k++) { v.frame(g.sim, g.prev, 1, 1 / 60, { distance: 0, time: 0, s: g.s }); await new Promise(n => setTimeout(n, 0)); } out.push([v.renderer.info.render.drawCalls, v.renderer.info.render.triangles]); } return { out, land: g.stage.land, tex: v.renderer.info.memory.textures, geo: v.renderer.info.memory.geometries }; });
  const mean = (k: number) => r.out.reduce((a: number, q: number[]) => a + q[k], 0) / 12, most = (k: number) => Math.max(...r.out.map((q: number[]) => q[k])); console.log(`${r.land.padEnd(10)} ${id.padEnd(12)} commands ${mean(0).toFixed(0).padStart(4)}, most ${String(most(0)).padStart(4)}   triangles ${(mean(1) / 1e6).toFixed(2)} M, most ${(most(1) / 1e6).toFixed(2)} M   ${r.tex} textures, ${r.geo} shapes, ready after ${(ready / 1000).toFixed(0)} s`); await b.close();
}
