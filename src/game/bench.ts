import type { Game } from './main.ts';

/** Drives the stage by itself and writes down how fast the machine drew it. */
export class Bench {
  private ms: number[] = []; private gpu: number[] = []; private cpu: number[] = []; private scales: number[] = []; private marks: { s: number; ms: number }[] = []; private t = 0; private busy = false; private done = false; private last = 0;
  constructor(private g: Game, private limit = 100) { g.hud.message('', ''); (window as unknown as { bench: Bench }).bench = this; }
  frame(raw: number): void {
    if (this.done) return; this.t += raw; const v = this.g.view; if (this.t > 2.5) { this.ms.push(raw * 1000); this.scales.push(v.scaleNow); if (this.t - this.last > 1) { this.last = this.t; const w = this.ms.slice(-60); this.marks.push({ s: Math.round(this.g.s), ms: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(2) }); } }
    const r = v.renderer as unknown as { resolveTimestampsAsync?: (t: string) => Promise<number | undefined> }; if (!this.busy && r.resolveTimestampsAsync) { this.busy = true; r.resolveTimestampsAsync('render').then(x => { if (x && x > 0 && this.t > 2.5) this.gpu.push(x); }).catch(() => undefined).finally(() => { this.busy = false; }); }
    const left = Math.max(0, this.limit - this.t); this.g.hud.fps(`Benchmark, ${left.toFixed(0)} s left\n${(1 / Math.max(raw, 1e-4)).toFixed(0)} fps  scale ${v.scaleNow.toFixed(2)}`); if (this.t > this.limit || this.g.s >= this.g.stage.data.finishS - 5) this.finish();
  }
  report(): Record<string, unknown> {
    const s = [...this.ms].sort((a, b) => a - b), q = (p: number) => s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0, avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), worst = s.slice(Math.floor(s.length * 0.99)), i = this.g.view.renderer.info, gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return { date: new Date().toISOString(), backend: this.g.view.backend, graphics: ext ? gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown', cores: navigator.hardwareConcurrency, canvas: `${this.g.view.renderer.domElement.width}x${this.g.view.renderer.domElement.height}`, frames: s.length, averageFps: +(1000 / avg(this.ms)).toFixed(1), onePercentLowFps: +(1000 / avg(worst)).toFixed(1), medianMs: +q(0.5).toFixed(2), p95Ms: +q(0.95).toFixed(2), p99Ms: +q(0.99).toFixed(2), framesOver17ms: +(this.ms.filter(x => x > 17.4).length / Math.max(1, s.length) * 100).toFixed(1) + ' %', gpuMsAverage: this.gpu.length ? +avg(this.gpu).toFixed(2) : 'not available', resolutionScaleAverage: +avg(this.scales).toFixed(3), resolutionScaleLowest: Math.min(...this.scales), drawCalls: i.render.drawCalls, trianglesMillion: +(i.render.triangles / 1e6).toFixed(2), textures: i.memory.textures, alongStage: this.marks };
  }
  private finish(): void {
    this.done = true; const r = this.report(), txt = JSON.stringify(r, null, 2); console.log(txt); (window as unknown as { benchReport: unknown }).benchReport = r; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = 'benchmark.json'; a.click();
    this.g.hud.fps(''); this.g.hud.message(`${r.averageFps} fps`, `1 % low ${r.onePercentLowFps} fps, resolution scale ${r.resolutionScaleAverage}. Saved as benchmark.json`);
  }
}
