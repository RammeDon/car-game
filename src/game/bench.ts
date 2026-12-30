import type { GpuSample } from '../render/gpuclock.ts';
import type { Game } from './main.ts';

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), sorted = (a: number[]) => [...a].sort((x, y) => x - y), at = (s: number[], p: number) => s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0, r2 = (v: number) => +v.toFixed(2);
type AdapterInfo = { vendor?: string; architecture?: string; description?: string };
const three = (a: number[]) => { const s = sorted(a); return a.length ? { middle: r2(at(s, 0.5)), p95: r2(at(s, 0.95)), most: r2(s[s.length - 1]), of: a.length } : null; };
/** Passes under the names their pictures have in three.js, put into words. */
const PASS: [RegExp, string][] = [[/^TAAU/, 'smoothing and enlarging'], [/^Unreal Bloom/, 'glow'], [/^Shadow/, 'shadow'], [/^output/, 'the scene, with shadows drawn inside it'], [/^screen|^offscreen/, 'last pass to the screen']];
const nameOf = (n: string): string => { const p = PASS.find(([r]) => r.test(n)); return p ? p[0].test('Shadow') ? `${p[1]} ${n.split(' ').pop()}` : p[1] : n; };

/** One thing left out or changed at a time, with the car standing still: the difference is what it costs. */
interface Trial { name: string; on(g: Game): void; off(g: Game): void }
const hide = (name: string, pick: (v: any) => ({ visible: boolean } | null | undefined)[]): Trial => ({ name: `without ${name}`, on: g => { for (const o of pick(g.view)) if (o) o.visible = false; }, off: g => { for (const o of pick(g.view)) if (o) o.visible = true; } });
const scale = (s: number): Trial => { let was = 1; return { name: `resolution ${s}`, on: g => { was = g.view.scaleNow; g.view.setScale(s); }, off: g => g.view.setScale(was) }; };
const TRIALS: Trial[] = [{ name: 'as it is', on: () => undefined, off: () => undefined }, scale(1), scale(0.5), hide('trees and plants', v => [v.vegetation.group]), hide('far trees', v => [v.vegetation.far]), hide('the ground beside the road', v => [v.terrain.group]), hide('the road', v => [v.road.group]), hide('the car', v => [v.car.root]), hide('people', v => [v.crowd.group]), hide('signs, barriers, cars and houses', v => [v.things, v.wayside.group])];

/**
 * Drives the stage by itself and writes down how fast the machine drew it: real time of the graphics card, of the processor, and between two
 * pictures. Then the car stands at a few places and one part of the picture after the other is left out, to see what costs how much.
 */
export class Bench {
  private ms: number[] = []; private gpu: number[] = []; private cpu: number[] = []; private scales: number[] = []; private draws: number[] = []; private tris: number[] = []; private marks: Record<string, number>[] = []; private passes: Record<string, number[]> = {}; private t = 0; private last = 0; private phase: 'drive' | 'lab' | 'done' = 'drive'; private count = 0;
  private lab: { place: string; trial: Trial; ms: number[] }[] = []; private job = -1; private wait = 0; private night = false; private seen: number[] = [];
  constructor(private g: Game, private limit = 100, private trials = true) { g.hud.message('', ''); (window as unknown as { bench: Bench }).bench = this; g.view.clock.onSample = s => this.sample(s); g.view.clock.every = 1; }
  /** Every eighth picture is taken apart. */ get detail(): boolean { return this.phase === 'drive' && this.count % 8 === 0; }
  private sample(s: GpuSample): void {
    if (this.phase === 'lab') { if (this.wait <= 0 && this.lab[this.job]) this.lab[this.job].ms.push(s.ms); return; } if (this.phase !== 'drive' || this.t < 2.5) return; if (!s.passes) this.gpu.push(s.ms);
    else { const by: Record<string, number> = {}; for (const [k, v] of Object.entries(s.passes)) by[nameOf(k)] = (by[nameOf(k)] ?? 0) + v; for (const [k, v] of Object.entries(by)) (this.passes[k] ??= []).push(v); }
  }
  /** After every picture: seconds since the one before, and how long the processor was busy with it. */
  frame(raw: number, busy: number): void {
    this.count++; const v = this.g.view, i = v.renderer.info; if (this.phase === 'done') return; if (this.phase === 'lab') { this.labFrame(); return; }
    this.t += Math.min(raw, 1); if (this.t > 2.5) {
      this.ms.push(raw * 1000); this.cpu.push(busy); this.scales.push(v.scaleNow); this.draws.push(i.render.drawCalls); this.tris.push(i.render.triangles / 1e6);
      if (this.t - this.last > 1) { this.last = this.t; const n = 60; this.marks.push({ s: Math.round(this.g.s), ms: r2(avg(this.ms.slice(-n))), gpu: r2(avg(this.gpu.slice(-n))), cpu: r2(avg(this.cpu.slice(-n))), triangles: r2(avg(this.tris.slice(-n))) }); }
    }
    this.g.hud.fps(`Benchmark, ${Math.max(0, this.limit - this.t).toFixed(0)} s left on the road\n${(1 / Math.max(raw, 1e-4)).toFixed(0)} fps  scale ${v.scaleNow.toFixed(2)}\ngraphics card ${v.clock.ms ? v.clock.ms.toFixed(1) + ' ms' : 'no answer'}, processor ${busy.toFixed(1)} ms`);
    if (this.t > this.limit || this.g.s >= this.g.way.data.finishS - 5) { if (this.trials) this.startLab(); else this.finish(); }
  }
  private startLab(): void {
    this.phase = 'lab'; this.g.view.dynamic = false; this.g.state = 'ready'; const n = this.g.way.data.finishS; for (const s of [300, Math.round(n * 0.45), Math.round(n * 0.8)]) for (const t of TRIALS) this.lab.push({ place: `${s} m`, trial: t, ms: [] }); for (const t of TRIALS.slice(0, 2)) this.lab.push({ place: '300 m at night', trial: t, ms: [] }); this.nextJob();
  }
  private nextJob(): void {
    this.lab[this.job]?.trial.off(this.g); const was = this.lab[this.job]?.place, q = this.lab[++this.job]; if (!q) { this.finish(); return; } this.wait = 24; this.seen.length = 0;
    if (q.place !== was) { this.wait = 60; const dark = q.place.includes('night'); this.g.place(parseInt(q.place), 0); if (dark !== this.night) { this.night = dark; this.wait = 1e9; void this.g.view.daylight(dark).then(() => { this.wait = 60; }); } } q.trial.on(this.g);
  }
  private labFrame(): void {
    const q = this.lab[this.job]; this.g.hud.fps(`Benchmark, part ${this.job + 1} of ${this.lab.length}\n${q.place}, ${q.trial.name}`); if (this.wait > 0) { this.wait--; return; } this.seen.push(1); if (q.ms.length >= 40 || this.seen.length > 90) this.nextJob();
  }
  report(): Record<string, unknown> {
    const s = sorted(this.ms), worst = s.slice(Math.floor(s.length * 0.99)), v = this.g.view, i = v.renderer.info, M = i.memory as unknown as Record<string, number>, backend = v.renderer.backend as unknown as { device?: { adapterInfo?: AdapterInfo }; adapter?: { info?: AdapterInfo }; gl?: WebGL2RenderingContext };
    // Three keeps the WebGPU device after setup. The adapter itself can be local to init().
    const info = backend.device?.adapterInfo ?? backend.adapter?.info, gl = backend.gl ?? document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return { version: 2, date: new Date().toISOString(), stage: this.g.on, backend: v.backend, graphics: ext ? gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown', adapter: info ? [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') : 'unknown', cores: navigator.hardwareConcurrency, canvas: `${v.renderer.domElement.width}x${v.renderer.domElement.height}`, screen: `${screen.width}x${screen.height} at ${devicePixelRatio}`, fastestMs: r2(at(s, 0.02)),
      frames: s.length, averageFps: +(1000 / avg(this.ms)).toFixed(1), onePercentLowFps: +(1000 / avg(worst)).toFixed(1), medianMs: r2(at(s, 0.5)), p95Ms: r2(at(s, 0.95)), p99Ms: r2(at(s, 0.99)), framesOver17ms: +(this.ms.filter(x => x > 17.4).length / Math.max(1, s.length) * 100).toFixed(1) + ' %',
      graphicsCardMs: three(this.gpu) ?? 'not available', processorMs: three(this.cpu), passesMs: Object.fromEntries(Object.entries(this.passes).map(([k, a]) => [k, three(a)])), resolutionScaleAverage: +avg(this.scales).toFixed(3), resolutionScaleLowest: Math.min(...this.scales), drawCalls: three(this.draws), trianglesMillion: three(this.tris), memoryMB: Math.round((M.total ?? 0) / 1e6), textures: M.textures,
      trials: this.lab.map(q => ({ place: q.place, what: q.trial.name, gpuMs: q.ms.length ? r2(at(sorted(q.ms), 0.5)) : null })), alongStage: this.marks };
  }
  private finish(): void {
    this.phase = 'done'; this.g.view.clock.onSample = null; this.g.view.clock.every = 3; const r = this.report(), txt = JSON.stringify(r, null, 1); console.log(txt); (window as unknown as { benchReport: unknown }).benchReport = r; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = 'benchmark.json'; a.click();
    const g = r.graphicsCardMs as { middle: number } | string; this.g.hud.fps(''); this.g.hud.message(`${r.averageFps} fps`, `Graphics card ${typeof g === 'string' ? g : g.middle + ' ms per picture'}. Saved as benchmark.json, please send me that file`);
  }
}
