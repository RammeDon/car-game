/**
 * The shots after the finish line, two pictures each: early in the slow motion and shortly before the result.
 * tsx tests/visual/finale.ts [--out dir] [--size 640x360] [--kmh 130] [--stage fast] [--extra x=y] [--at 1.0,4.2] [shot...]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { SHOTS } from '../../src/game/finale.ts';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), opt = (k: string, d: string) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; }, out = opt('--out', '.shots'), [w, h] = opt('--size', '640x360').split('x').map(Number), kmh = Number(opt('--kmh', '130')), stage = opt('--stage', 'forest'), extra = opt('--extra', ''), at = opt('--at', '1.0,4.2').split(',').map(Number), frames = Number(opt('--frames', '7')), names = args.length ? args : Object.keys(SHOTS);
mkdirSync(out, { recursive: true }); const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: w, height: h } }); let bad = 0; p.on('pageerror', (e: Error) => { bad++; console.log('ERR', e.message); }); await p.addInitScript('window.__name = f => f');
await p.goto(`http://localhost:4173/?test&webgl&w=${w}&h=${h}&stage=${stage}${extra ? '&' + extra : ''}`); await p.waitForFunction('window.ready||window.failed', null, { timeout: 100_000 });
for (const n of names) {
  const r = await p.evaluate(async ([n, kmh, at, frames]: [string, number, number[], number]) => {
    const g = (window as any).game, F = g.stage.data.finishS, draw = g.picture; const u = new URLSearchParams(location.search); u.set('shot', n); history.replaceState(null, '', '?' + u); g.shotName = n; g.restart(); g.place(F - 0.4, kmh / 3.6); g.state = 'driving'; g.debug.U.dirt.value = 0.5; const pics: string[] = [], info: string[] = []; let t = 0; g.picture = () => undefined; g.view.dynamic = false;
    while (g.state === 'driving') { g.tick(1 / 60); } for (const stop of at) { while (g.finale.t < stop - frames / 60) g.tick(1 / 60); g.picture = draw; for (let i = 0; i < frames; i++) { await new Promise(q => requestAnimationFrame(q)); g.tick(1 / 60); } g.picture = () => undefined; pics.push(g.view.renderer.domElement.toDataURL('image/jpeg', 0.9).split(',')[1]); info.push(`${g.finale.t.toFixed(1)} s: ${(g.stage.n - 1 - g.auto.s).toFixed(0)} m of road left`); } t++;
    const name = g.finale.name; while (!g.finale.still) g.tick(1 / 60); info.push(`stands ${(g.stage.n - 1 - g.auto.s).toFixed(0)} m before the end`); g.picture = draw; return { pics, info, name };
  }, [n, kmh, at, frames] as [string, number, number[], number]);
  r.pics.forEach((x: string, i: number) => writeFileSync(`${out}/${n}_${i}.jpg`, Buffer.from(x, 'base64'))); console.log(n.padEnd(7), r.name === n ? '' : `showed ${r.name}`, r.info.join(', '));
}
await b.close(); process.exit(bad ? 1 : 0);
