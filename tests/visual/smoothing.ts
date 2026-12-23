/**
 * Is the car as smooth at speed as when parked? Photographs the tail from a camera that travels with the car and compares how much
 * hard pixel-to-pixel contrast is left after 24 frames. Without the depth correction in post.ts the moving car keeps all of it.
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), url = process.argv[2] ?? 'http://localhost:4173/';
async function edges(kmh: number): Promise<{ first: number; last: number }> {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 480, height: 270 } }); await p.addInitScript('window.__name = f => f');
  await p.goto(url + '?test&webgl&w=480&h=270&blur=0&quality=0.2&ground=256&shadow=1024'); await p.waitForFunction('window.ready||window.failed', null, { timeout: 60_000 });
  const r = await p.evaluate(async (v0: number) => {
    const g = (window as any).game, v = g.view, out: number[] = []; g.place(1480, v0 / 3.6); g.state = v0 ? 'demo' : 'ready'; v.dynamic = false;
    v.cameras.update = (_c: unknown, P: any, Q: any) => { const cam = v.camera, w = (x: number, y: number, z: number) => P.clone().set(x, y, z).applyQuaternion(Q).add(P); cam.position.copy(w(0.4, 0.5, -4)); cam.up.set(0, 1, 0); cam.lookAt(w(0, 0.1, -2)); cam.fov = 34; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
    for (let i = 0; i < 24; i++) {
      await new Promise(q => requestAnimationFrame(q)); if (v0) { g.step(); g.step(); } v.frame(g.sim, g.prev, 1, 1 / 60, { distance: 0, time: 0, s: g.s });
      if (i === 0 || i === 23) { const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 120; c.height = 60; x.drawImage(v.renderer.domElement, 180, 100, 120, 60, 0, 0, 120, 60); const d = x.getImageData(0, 0, 120, 60).data; let e = 0; for (let k = 480; k < d.length - 484; k += 4) { const l = (o: number) => d[k + o] + d[k + o + 1] + d[k + o + 2]; e += Math.abs(2 * l(0) - l(-480) - l(480)); } out.push(e / 7200); }
    }
    return out;
  }, kmh); await b.close(); return { first: r[0], last: r[1] };
}
const [still, moving] = await Promise.all([edges(0), edges(90)]), ok = moving.last < still.last * 1.25;
console.log(`parked ${still.first.toFixed(1)} -> ${still.last.toFixed(1)}, moving ${moving.first.toFixed(1)} -> ${moving.last.toFixed(1)}  ${ok ? 'ok' : 'FAIL: the moving car is not smoothed'}`); process.exit(ok ? 0 : 1);
