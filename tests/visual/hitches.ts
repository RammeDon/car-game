/**
 * Single slow pictures while driving, as the player feels them: script time of every picture along a stage, the slowest ones and what took the time in them.
 * tsx tests/visual/hitches.ts [stage=givre&car=car30&night=1] [address] [pictures]. Tiny pictures on the software renderer: only the work of the scripts is measured.
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), extra = process.argv[2] ?? '', url = process.argv[3] ?? 'http://localhost:4173/', count = Number(process.argv[4] ?? 700);
const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] }), p = await b.newPage({ viewport: { width: 160, height: 90 } }); await p.addInitScript('window.__name = f => f'); p.on('pageerror', (e: Error) => console.log('ERROR', e.message));
await p.goto(`${url}?test&offscreen&w=64&h=36&ground=256&shadow=512&blur=0&notaa&${extra}`); await p.waitForFunction('window.ready||window.failed', null, { timeout: 240_000 });
const r = await p.evaluate(async (count: number) => {
  if ((window as any).failed) throw Error((window as any).failed);
  const g = (window as any).game, v = g.view, part: Record<string, number> = {}, log: { ms: number; s: number; part: Record<string, number>; prog: number }[] = []; let deep = 0; g.state = 'demo'; v.dynamic = false; g.loop = () => undefined;
  const wrap = (o: any, m: string, k: string) => { if (typeof o?.[m] !== 'function') return; const f = o[m]; o[m] = function (...a: unknown[]) { const t = performance.now(); deep++; try { return f.apply(this, a); } finally { deep--; part[k] = (part[k] ?? 0) + performance.now() - t; } }; };
  wrap(v.vegetation, 'update', 'plants'); wrap(v.wayside, 'update', 'roadside'); wrap(v.crowd, 'update', 'people'); wrap(v.effects, 'update', 'dust'); wrap(v.car, 'update', 'car'); wrap(v.shadows, 'follow', 'shadow place'); wrap(v.shadows, 'updateBefore', 'shadow maps'); wrap(v.mirror, 'render', 'mirror'); wrap(g, 'step', 'physics'); wrap(v.post, 'render', 'drawing'); wrap(v.night, 'update', 'night'); wrap(v.streaks, 'update', 'streaks');
  let made = 0; const D = v.renderer.backend.device; for (const m of ['createRenderPipeline', 'createRenderPipelineAsync', 'createShaderModule', 'createTexture']) { const f = D[m].bind(D); D[m] = (...a: unknown[]) => { made++; return f(...a); }; }
  for (let i = 0; i < 6; i++) { g.tick(1 / 60); await D.queue.onSubmittedWorkDone(); }
  // Parcel captured the original submit during setup. Suppress both routes only after warmup.
  v.clock.works = false;
  D.queue.submit = () => undefined;
  if (v.parcel) v.parcel.direct = D.queue.submit;
  const n = g.stage.n; for (let i = 0; i < count; i++) { if (i % 100 === 0) g.place(60 + (n - 500) * i / count, 26); if (i % 100 === 0) await new Promise(q => setTimeout(q, 0)); for (const k in part) delete part[k]; await new Promise(q => requestAnimationFrame(q)); /* three.js does part of its work once per browser picture */ made = 0; const t = performance.now(); g.tick(1 / 60); const ms = performance.now() - t; if (i % 100 > 4) log.push({ ms, s: Math.round(g.s), part: { ...part }, prog: made }); }
  const all = log.map(q => q.ms).sort((a, b) => a - b), at = (q: number) => all[Math.floor(all.length * q)]; const mean: Record<string, number> = {}; for (const q of log) for (const k in q.part) mean[k] = (mean[k] ?? 0) + q.part[k] / log.length;
  return { mid: at(0.5), p95: at(0.95), p99: at(0.99), max: all[all.length - 1], mean, made: log.filter(q => q.prog).length, worst: log.sort((a, b) => b.ms - a.ms).slice(0, 8) };
}, count);
const f = (x: number) => x.toFixed(1); console.log(`script time per picture: middle ${f(r.mid)} ms, 95 % under ${f(r.p95)}, 99 % under ${f(r.p99)}, slowest ${f(r.max)}; pictures that made new programs or textures: ${r.made}`); console.log('mean by part:', Object.entries(r.mean as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${x.toFixed(2)}`).join(', '));
for (const q of r.worst) console.log(`  ${f(q.ms).padStart(6)} ms at ${q.s} m  ${Object.entries(q.part as Record<string, number>).filter(e => e[1] > 0.4).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${f(x)}`).join(', ')}${q.prog ? `  (${q.prog} new programs or textures)` : ''}`); await b.close();
