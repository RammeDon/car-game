import * as THREE from 'three/webgpu';

/** One finished measurement: the whole picture, and in detail mode every pass by its name, in milliseconds. */
export interface GpuSample { id: number; ms: number; passes: Record<string, number> | null }
interface Target { width: number; height: number; texture?: { name?: string }; textures?: { name?: string }[] }
interface Backend { beginTimer(): object | null; endTimer(t: object | null): Promise<{ delta: number } | null>; beginRender(c: { renderTarget?: Target | null }): void; finishRender(c: { renderTarget?: Target | null }): void; hasTimestamp?: boolean; isWebGPUBackend?: boolean }

/** three.js reports the time from the first pass's start to the last one's end. In between the card often waits for the processor, so that is no measure of its work. This makes a timer add up the passes themselves. */
function addUp(timer: object | null): { ms(): number } | null {
  if (!timer || !('finish' in timer)) return null; let sum = 0n, from = 0n; Object.defineProperty(timer, 'begin', { get: () => null, set: (v: bigint) => { from = v; } }); Object.defineProperty(timer, 'finish', { get: () => null, set: (v: bigint) => { if (v > from) sum += v - from; } }); return { ms: () => Number(sum) / 1e6 };
}

/**
 * Asks the graphics card how long it worked on a picture. The answer comes a few pictures later and nobody waits for it. Browsers without
 * such a clock give nothing, then `ms` stays 0 and `works` turns false.
 */
export class GpuClock {
  /** Smoothed time per picture in ms, 0 while unknown. */ ms = 0; works = true; onSample: ((s: GpuSample) => void) | null = null;
  /** Only every so many pictures are timed: asking costs a little too. */ every = 3; private turn = 0;
  private timer: THREE.GPUTimer; private open = false; private waiting = 0; private id = 0; private misses = 0; private detail: { passes: Record<string, number>; jobs: Promise<unknown>[] } | null = null; private hooked = false;
  constructor(private renderer: THREE.WebGPURenderer) { this.timer = new THREE.GPUTimer(renderer); }
  private get backend(): Backend { return this.renderer.backend as unknown as Backend; }
  private sum: { ms(): number } | null = null;
  /** Before the first and after the last drawing of a picture. `detail`: also every pass by itself, which costs a little. Only WebGPU can do that. */
  begin(detail = false): void {
    if (!this.works || this.open || this.waiting > 6 || !detail && this.turn++ % this.every !== 0) return; if (detail && this.backend.isWebGPUBackend) { this.hook(); this.detail = { passes: {}, jobs: [] }; } this.timer.begin(); this.sum = this.backend.isWebGPUBackend ? addUp((this.timer as unknown as { _measurement: object | null })._measurement) : null; this.open = true;
  }
  end(): void {
    if (!this.open) return; this.open = false; const id = this.id++, d = this.detail, sum = this.sum; this.detail = null; this.waiting++;
    void Promise.all([this.timer.end(), ...(d?.jobs ?? [])]).then(([r]) => {
      const ms = r === null ? null : sum ? sum.ms() : (r as { delta: number }).delta ?? null; if (ms === null) { if (++this.misses > 20 && !this.ms) this.works = false; return; } if (ms <= 0 || ms > 1000) return;
      this.misses = 0; this.ms = this.ms ? this.ms + (ms - this.ms) * (1 - 0.92 ** this.every) : ms; this.onSample?.({ id, ms, passes: d?.passes ?? null });
    }).catch(() => { this.misses++; }).finally(() => { this.waiting--; });
  }
  /** Forget what was before a pause or a change of scene. */ clear(): void { this.ms = 0; }
  /** Puts a stopwatch on every pass. The name is that of the picture it draws into. What runs inside another pass, a shadow map for instance, is taken off that one. */
  private hook(): void {
    if (this.hooked) return; this.hooked = true; interface Watch { t: object | null; sum: { ms(): number } | null; inner: Promise<number>[] } const B = this.backend, begin = B.beginRender.bind(B), finish = B.finishRender.bind(B), running = new Map<object, Watch>(), stack: Watch[] = [];
    B.beginRender = c => { if (this.detail) { const t = B.beginTimer(), w = { t, sum: addUp(t), inner: [] }; running.set(c, w); stack.push(w); } begin(c); };
    B.finishRender = c => { finish(c); const w = running.get(c), d = this.detail; if (!w) return; running.delete(c); stack.splice(stack.indexOf(w), 1); const r = c.renderTarget, name = r ? `${r.texture?.name || r.textures?.[0]?.name || 'unnamed'} ${r.width}x${r.height}` : 'screen', all = B.endTimer(w.t).then(x => x ? w.sum?.ms() ?? x.delta : 0); stack[stack.length - 1]?.inner.push(all); d?.jobs.push(Promise.all([all, ...w.inner]).then(([a, ...b]) => { const own = a - b.reduce((x, y) => x + y, 0); if (d) d.passes[name] = (d.passes[name] ?? 0) + Math.max(0, own); })); };
  }
}
