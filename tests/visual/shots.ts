/**
 * Fixed camera spots, rendered in a real browser.
 * tsx tests/visual/shots.ts [--gpu | --no-multi] [--out dir] [--size 960x540] [--taa] [name...]
 * --gpu uses WebGPU and reads the picture back from an off-screen target, because presenting a WebGPU canvas crashes on machines without a GPU.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

export interface Spot { s: number; cam: string; kmh?: number; steer?: number; drift?: number; run?: number; dirt?: number; eye?: number[]; at?: number[]; fov?: number; /** Fire a shot from the exhaust three frames before the picture. */ bang?: number; /** Brakes and exhaust heated up, 0-1. */ heat?: number; /** Metres beside the road edge, straight ahead without a driver. */ side?: number; note: string }
export const SPOTS: Record<string, Spot> = {
  start: { s: 48, cam: 'chase', kmh: 0, dirt: 0.12, note: 'Start line, car at rest' },
  sweeper: { s: 1480, cam: 'chase', kmh: 100, run: 2.2, dirt: 0.45, note: 'Fast corner with dust' },
  hairpin: { s: 846, cam: 'chase', kmh: 45, run: 2.4, dirt: 0.4, note: 'Hairpin' },
  mud: { s: 0, cam: 'chase', kmh: 70, run: 1.4, dirt: 0.8, note: 'Muddy hollow' },
  cockpit: { s: 620, cam: 'cockpit', kmh: 85, run: 1.2, dirt: 0.3, note: 'Driver view' },
  bonnet: { s: 2420, cam: 'bonnet', kmh: 100, run: 1.0, dirt: 0.3, note: 'Low view of the road surface' },
  side: { s: 3300, cam: 'trackside', kmh: 95, run: 1.6, dirt: 0.6, note: 'Television view' },
  jump: { s: 2085, cam: 'trackside', kmh: 105, run: 1.5, dirt: 0.5, note: 'Jump' },
  closeup: { s: 60, cam: 'closeup', kmh: 0, dirt: 0.25, note: 'Car at three-quarter view' },
  wheel: { s: 60, cam: 'free', kmh: 0, dirt: 0.25, eye: [1.9, 0.75, 2.5], at: [0.75, 0.35, 1.2], fov: 32, note: 'Front wheel' },
  plume: { s: 1500, cam: 'free', kmh: 95, run: 1.6, dirt: 0.5, eye: [5.5, 1.5, -9], at: [0, 0.9, -2], fov: 50, note: 'Dust behind the car' },
  rear: { s: 1500, cam: 'free', kmh: 80, run: 1.0, dirt: 0.35, eye: [2.6, 1.5, -4.6], at: [0, 0.7, -0.4], fov: 38, note: 'Rear three-quarter' },
  flame: { s: 3548, cam: 'chase', kmh: 100, run: 0.35, dirt: 0.3, bang: 1, note: 'A hard bang from the tailpipe' },
  flameSide: { s: 3548, cam: 'free', kmh: 60, run: 0.35, dirt: 0.3, bang: 0.8, eye: [-3.4, 1.0, -4.6], at: [-0.3, 0.45, -1.9], fov: 38, note: 'A bang from the side' },
  flameSmall: { s: 3548, cam: 'chase', kmh: 100, run: 0.35, dirt: 0.3, bang: 0.35, note: 'A small one' },
  mow: { s: 1300, cam: 'free', kmh: 70, run: 0.9, dirt: 0.3, side: 5.0, eye: [-4.2, 2.0, -5.6], at: [0.2, 0.6, 1.2], fov: 52, note: 'Running wide through the small trees' },
  // On the fast stage: --extra stage=fast
  flight: { s: 4600, cam: 'chase', kmh: 160, run: 2.55, dirt: 0.3, note: 'In the air over the biggest jump' },
  flightTv: { s: 4600, cam: 'free', kmh: 160, run: 2.55, dirt: 0.3, eye: [7.5, -0.4, 9], at: [0, 0.4, 0], fov: 46, note: 'The same from the roadside' },
  walls: { s: 3611, cam: 'chase', kmh: 0, dirt: 0.9, note: 'Where the earth walls stood in the second feedback round' },
  fast: { s: 3548, cam: 'chase', kmh: 145, run: 0.35, dirt: 0.35, note: 'High speed' },
  quick: { s: 4712, cam: 'chase', kmh: 100, run: 0.35, dirt: 0.35, note: 'Medium speed' },
  slow: { s: 3548, cam: 'chase', kmh: 30, run: 0.35, dirt: 0.35, note: 'Walking the car: must look calm' },
  inside: { s: 3548, cam: 'cockpit', kmh: 140, run: 0.35, dirt: 0.35, note: 'High speed from the driver seat' },
  // On the mountain: --extra stage=givre or stage=neiges, with &car=car30, &dir=back, &night=1 as wanted
  village: { s: 70, cam: 'chase', kmh: 40, run: 0.8, dirt: 0.05, note: 'Houses and lamps at the start' },
  ice: { s: 1500, cam: 'chase', kmh: 70, run: 1.0, dirt: 0.15, note: 'Tarmac and ice' },
  col: { s: 950, cam: 'chase', kmh: 45, run: 1.4, dirt: 0.15, note: 'Before a mountain hairpin' },
  glow: { s: 700, cam: 'free', kmh: 0, dirt: 0.05, heat: 0.75, eye: [-2.2, 0.62, -3.9], at: [-0.35, 0.42, -1.4], fov: 40, note: 'Hot brakes and exhaust, best with &night=1' },
  glowFront: { s: 700, cam: 'free', kmh: 0, dirt: 0.05, heat: 0.75, eye: [2.5, 0.6, 3.6], at: [0.6, 0.45, 1.2], fov: 38, note: 'The same from the front' },
  top: { s: 4300, cam: 'chase', kmh: 80, run: 1.2, dirt: 0.2, note: 'Near the top' },
  mountain: { s: 2600, cam: 'free', kmh: 70, run: 1.0, dirt: 0.2, eye: [5.5, 2.2, 8], at: [0, 0.6, 0], fov: 46, note: 'The car with the valley behind it' },
  junction: { s: 197, cam: 'free', kmh: 0, dirt: 0.2, eye: [-0.6, 2.0, -3.2], at: [8.0, 0.6, 12], fov: 62, note: 'A side road, blocked for the rally' },
  junctionTop: { s: 196, cam: 'free', kmh: 0, dirt: 0.2, eye: [-7, 17, -9], at: [13, 0, 16], fov: 62, note: 'The same from above' },
  gate: { s: -1, cam: 'chase', kmh: 0, dirt: 0.12, note: 'At the start line, under the arch in a moment' },
  gateSide: { s: -1, cam: 'free', kmh: 0, dirt: 0.12, eye: [-3.4, 1.9, -8.5], at: [1.2, 1.7, 6], fov: 62, note: 'Clock, arch, flags and tent' },
  goal: { s: -2, cam: 'chase', kmh: 0, dirt: 0.12, note: 'Before the finish' },
  goalNear: { s: -3, cam: 'free', kmh: 0, dirt: 0.12, eye: [-2.4, 2.2, -4], at: [1.4, 1.4, 14], fov: 62, note: 'What waits behind the finish' },
  forest: { s: 3900, cam: 'chase', kmh: 90, run: 1.2, dirt: 0.5, note: 'Dense forest' },
};
const args = process.argv.slice(2), opt = (k: string, d: string) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; }, flag = (k: string) => { const i = args.indexOf(k); if (i >= 0) args.splice(i, 1); return i >= 0; };
const noMulti = flag('--no-multi'), gpu = flag('--gpu'), taa = flag('--taa'), move = flag('--move') || taa, frames = Number(opt('--frames', taa ? '10' : '2')), out = opt('--out', '.shots'), [w, h] = opt('--size', '960x540').split('x').map(Number), url = opt('--url', 'http://localhost:4173/'), extra = opt('--extra', ''), own = opt('--spot', ''), names = args.length ? args : Object.keys(SPOTS), t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
if (own) { Object.assign(SPOTS, JSON.parse(own)); if (!args.length) names.splice(0, names.length, ...Object.keys(JSON.parse(own))); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: gpu ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w, height: h } }); const bad: string[] = [], seen = new Set<string>();
page.on('console', (m: { type(): string; text(): string }) => { const t = m.text(); if (/GPU stall|GL Driver Message|\[vite\]|deprecat/i.test(t)) return; if (m.type() === 'error' || m.type() === 'warning') { const k = t.slice(0, 160); if (!seen.has(k)) { seen.add(k); bad.push(`${m.type()}: ${t.slice(0, 700)}`); } } }); page.on('pageerror', (e: Error) => bad.push('page: ' + (e.stack ?? e.message).slice(0, 700)));
await page.addInitScript('window.__name = f => f');
if (noMulti) await page.addInitScript(`{
  const P = WebGL2RenderingContext.prototype, get = P.getExtension, list = P.getSupportedExtensions;
  P.getExtension = function (k) { return k === 'WEBGL_multi_draw' ? null : get.call(this, k); };
  P.getSupportedExtensions = function () { return list.call(this)?.filter(k => k !== 'WEBGL_multi_draw') ?? null; };
}`);
await page.goto(`${url}?test&w=${w}&h=${h}${gpu ? '' : '&webgl'}${taa ? '' : '&notaa'}${extra ? '&' + extra : ''}`); let code = 0;
try {
  await page.waitForFunction('window.ready||window.failed', null, { timeout: 240_000 }); const failed = await page.evaluate('window.failed'); if (failed) throw new Error(failed as string); console.log('loaded', sec());
  // Engine vibration uses wall time. Advance it by one simulated frame per picture
  // so slow renderers don't capture different positions of the body and pillars.
  await page.evaluate(() => {
    const model = (window as any).game.view.car, update = model.update;
    let frame = 0;
    model.update = function (...args: unknown[]) {
      const now = performance.now, time = ++frame * 1000 / 60;
      performance.now = () => time;
      try { return update.apply(this, args); } finally { performance.now = now; }
    };
  });
  for (const n of names) {
    const r = await page.evaluate(async ([spot, frames, off, moving]: [Spot, number, boolean, boolean]) => {
      const g = (window as any).game, st = g.stage, car = g.sim.car, v = g.view, W2 = window as any; let s = spot.s; { const D = g.way.data; if (s === -1) s = D.startS; if (s === -2) s = D.finishS - 26; if (s === -3) s = D.finishS - 6; }
      if (!s) { let b = 0; for (let i = 200; i < st.n - 300; i++) if (st.mud[i] > b) { b = st.mud[i]; s = i - 26; } }
      document.querySelector<HTMLElement>('.ui')!.hidden = true; document.querySelector<HTMLElement>('.hud')!.hidden = true; v.effects.clear(); g.place(s, (spot.kmh ?? 0) / 3.6, spot.side ? st.at(st.w, s) / 2 + spot.side : 0); g.state = spot.side ? 'wild' : spot.kmh ? 'demo' : 'ready'; const { U, THREE: T } = g.debug; v.dynamic = false; U.dirt.value = spot.dirt ?? 0.2;
      for (let i = 0; i < Math.round((spot.run ?? 0.6) * 120); i++) g.step(); if (spot.dirt !== undefined) U.dirt.value = spot.dirt; if (spot.heat) v.car.setHeat([1, 1, 0.8, 0.8].map(k => k * spot.heat!), spot.heat); for (let i = 0; i < (spot.run ?? 0) * 60; i++) v.effects.update(1 / 60, v.camera.position);
      W2.restore?.(); W2.restore = null;
      if (spot.cam === 'closeup' || spot.cam === 'free') { v.cameras.set('chase'); const c = v.camera; const orig = v.cameras.update; v.cameras.update = (cc: any, p: any, q: any) => { const E = spot.eye ?? [2.6, 1.05, 4.0], A = spot.at ?? [0, 0.62, -0.1], w3 = (a: number[]) => p.clone().set(a[0], a[1] - 0.5, a[2] - 0.1).applyQuaternion(q).add(p); c.position.copy(w3(E)); c.up.set(0, 1, 0); c.lookAt(w3(A)); c.fov = spot.fov ?? 38; c.near = 0.1; c.updateProjectionMatrix(); c.updateMatrixWorld(true); }; W2.restore = () => { v.cameras.update = orig; }; } else { v.cameras.set(spot.cam); for (let i = 0; i < 40; i++) v.cameras.update(car, v.car.root.position.clone().set(car.px, car.py, car.pz), v.car.root.quaternion.clone().set(car.qx, car.qy, car.qz, car.qw), g.s, 1 / 60); }
      if (off && !v.target) { v.target = new T.RenderTarget(v.renderer.domElement.width, v.renderer.domElement.height, { type: T.UnsignedByteType, format: T.RGBAFormat, depthBuffer: false }); v.renderer.setOutputRenderTarget(v.target); }
      const t = performance.now(); for (let i = 0; i < frames; i++) { await new Promise(q => requestAnimationFrame(q)); /* three.js counts browser frames: without this pause, upscaling would see a single one */ if (spot.bang && i === frames - 3) v.flames.bang(spot.bang); if (moving && spot.kmh) { g.step(); g.step(); } v.frame(g.sim, g.prev, 1, 1 / 60, { distance: g.s - 45, time: 83.4, s: g.s }); if (off) await v.renderer.backend.device.queue.onSubmittedWorkDone(); else { const gl = v.renderer.backend.gl; gl.finish(); if (i === frames - 1) { const c = W2.grab = document.createElement('canvas'); c.width = v.renderer.domElement.width; c.height = v.renderer.domElement.height; c.getContext('2d')!.drawImage(v.renderer.domElement, 0, 0); } } await new Promise(r => setTimeout(r, i === 0 && !W2.warm ? 3000 : 60)); W2.warm = true; }
      const I = v.renderer.info.render, res: any = { ms: (performance.now() - t) / frames, draws: I.drawCalls, tris: I.triangles, veg: v.vegetation.stats, fx: v.effects.counts, s: Math.round(g.s), kmh: Math.round(car.speed * 3.6), exp: v.post.exposure.value, backend: v.backend };
      if (off) { const d = await v.renderer.readRenderTargetPixelsAsync(v.target, 0, 0, v.target.width, v.target.height); res.px = btoa(Array.from(d as Uint8Array, (x: number) => String.fromCharCode(x)).join('')); res.size = [v.target.width, v.target.height]; } else { res.png = W2.grab.toDataURL('image/png').split(',')[1]; }
      return res;
    }, [SPOTS[n], frames, gpu, move] as [Spot, number, boolean, boolean]);
    if (r.backend !== (gpu ? 'WebGPU' : 'WebGL2')) throw new Error('Unexpected backend ' + r.backend);
    if (r.png) writeFileSync(`${out}/${n}.png`, Buffer.from(r.png, 'base64')); else { const { width, height, raw } = { width: r.size[0], height: r.size[1], raw: Buffer.from(r.px, 'base64') }; writeFileSync(`${out}/${n}.rgba`, raw); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', `${out}/${n}.rgba`, `${out}/${n}.png`]); rmSync(`${out}/${n}.rgba`); }
    delete r.png; delete r.px; console.log(n.padEnd(8), sec(), JSON.stringify(r, (_k, x) => typeof x === 'number' ? Math.round(x * 100) / 100 : x));
  }
} catch (e) { console.log('FAILED', sec(), String((e as Error).message).slice(0, 1500)); code = 1; }
for (const b of bad.slice(0, 12)) console.log(b); if (bad.some(b => !b.startsWith('warning'))) code = 1; await browser.close(); process.exit(code);
