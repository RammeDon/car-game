import * as THREE from 'three/webgpu';

/** One finished measurement: the whole picture, and in detail mode every pass by its name, in milliseconds. */
export interface GpuSample { id: number; ms: number; passes: Record<string, number> | null }
interface Target { width: number; height: number; texture?: { name?: string }; textures?: { name?: string }[] }
interface Backend { beginTimer(): object | null; endTimer(t: object | null): Promise<{ delta: number } | null>; beginRender(c: { renderTarget?: Target | null }): void; finishRender(c: { renderTarget?: Target | null }): void; hasTimestamp?: boolean; isWebGPUBackend?: boolean }

/**
 * Asks the graphics card how long it worked on a picture. The answer comes a few pictures later and nobody waits for it. Browsers without
 * such a clock give nothing, then `ms` stays 0 and `works` turns false.
 */
export class GpuClock {
  /** Smoothed time per picture in ms, 0 while unknown. */ ms = 0; works = true; onSample: ((s: GpuSample) => void) | null = null;
  private timer: THREE.GPUTimer; private open = false; private waiting = 0; private id = 0; private misses = 0; private detail: { passes: Record<string, number>; jobs: Promise<unknown>[] } | null = null; private hooked = false;
  constructor(private renderer: THREE.WebGPURenderer) { this.timer = new THREE.GPUTimer(renderer); }
  private get backend(): Backend { return this.renderer.backend as unknown as Backend; }
  /** Before the first and after the last drawing of a picture. `detail`: also every pass by itself, which costs a little. Only WebGPU can do that. */
  begin(detail = false): void {
    if (!this.works || this.open || this.waiting > 6) return; if (detail && this.backend.isWebGPUBackend) { this.hook(); this.detail = { passes: {}, jobs: [] }; } this.timer.begin(); this.open = true;
  }
  end(): void {
    if (!this.open) return; this.open = false; const id = this.id++, d = this.detail; this.detail = null; this.waiting++;
    void Promise.all([this.timer.end(), ...(d?.jobs ?? [])]).then(([r]) => {
      const ms = (r as { delta: number } | null)?.delta ?? null; if (ms === null) { if (++this.misses > 20 && !this.ms) this.works = false; return; } if (ms <= 0 || ms > 1000) return;
      this.misses = 0; this.ms = this.ms ? this.ms + (ms - this.ms) * 0.08 : ms; this.onSample?.({ id, ms, passes: d?.passes ?? null });
    }).catch(() => { this.misses++; }).finally(() => { this.waiting--; });
  }
  /** Forget what was before a pause or a change of scene. */ clear(): void { this.ms = 0; }
  /** Puts a stopwatch on every pass. The name is that of the picture it draws into. A shadow map inside another pass counts for both. */
  private hook(): void {
    if (this.hooked) return; this.hooked = true; const B = this.backend, begin = B.beginRender.bind(B), finish = B.finishRender.bind(B), running = new Map<object, object | null>();
    B.beginRender = c => { if (this.detail) running.set(c, B.beginTimer()); begin(c); };
    B.finishRender = c => { finish(c); const t = running.get(c), d = this.detail; if (!t) return; running.delete(c); const r = c.renderTarget, name = r ? `${r.texture?.name || r.textures?.[0]?.name || 'unnamed'} ${r.width}x${r.height}` : 'screen', job = B.endTimer(t).then(x => { if (x && d) d.passes[name] = (d.passes[name] ?? 0) + x.delta; }); d?.jobs.push(job); };
  }
}
