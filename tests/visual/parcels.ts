/**
 * Does sending all passes of a picture together (src/render/parcel.ts) change the picture? The same few pictures from the moment a stage is loaded, once
 * together and once pass by pass, have to be equal to the last bit. WebGPU on the processor, one minute. Worth a run after every update of three.js.
 * tsx tests/visual/parcels.ts [url]
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), url = process.argv[2] ?? 'http://localhost:4173/';
async function run(extra: string, cam: string, together: boolean): Promise<{ sent: number; bytes: number[] }> {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } }); p.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error') console.log('  complaint:', m.text().slice(0, 200)); });
  await p.addInitScript('window.__name = f => f'); await p.goto(`${url}?test&offscreen&w=128&h=72&ground=256&shadow=512&${extra}`); await p.waitForFunction('window.ready||window.failed', null, { timeout: 90_000 });
  const r = await p.evaluate(async ([cam, together]: [string, boolean]) => {
    const g = (window as any).game, v = g.view, q = v.renderer.backend.device.queue, P = v.parcel; g.loop = () => undefined; g.state = 'demo'; v.dynamic = false; v.cameras.mode = cam; g.place(1400, 28); v.settling = 0; if (!together) P.begin = () => undefined;
    const from = P.sent; for (let i = 0; i < 4; i++) { await new Promise(n => requestAnimationFrame(n)); g.tick(1 / 60); await q.onSubmittedWorkDone(); } const t = v.target; return { sent: (P.sent - from) / 4, bytes: Array.from(await v.renderer.readRenderTargetPixelsAsync(t, 0, 0, t.width, t.height) as Uint8Array) };
  }, [cam, together]); await b.close(); return r;
}
let bad = 0; for (const [extra, cam] of [['stage=forest&car=car12&night=1', 'chase'], ['stage=givre&car=car21', 'cockpit']]) {
  const [one, many] = await Promise.all([run(extra, cam, true), run(extra, cam, false)]), other = one.bytes.filter((v, i) => v !== many.bytes[i]).length; bad += other; console.log(`${other ? 'FAIL' : 'ok'}  ${extra} ${cam}: ${other} of ${one.bytes.length} values differ, sent ${one.sent.toFixed(1)} instead of ${many.sent.toFixed(1)} times per picture (the first pictures also build textures)`);
}
process.exit(bad ? 1 : 0);
