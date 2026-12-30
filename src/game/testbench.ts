import type { Measured } from './measure.ts';
import type { Tune } from './tuning.ts';

/** Asks the test bench worker and remembers what it said. The worker only starts when somebody wants to know something. */
export class TestBench {
  private worker: Worker | null = null; private id = 0; private open = new Map<number, { ok(m: Measured): void; no(e: Error): void }>(); private known = new Map<string, Promise<Measured>>();
  async run(car: string, ground: string, tune: Tune): Promise<Measured> {
    const key = `${car} ${ground} ${JSON.stringify(Object.entries(tune).filter(q => q[1]).sort())}`, old = this.known.get(key); if (old) return old;
    if (!this.worker) { const w = this.worker = new Worker(new URL('./measure.worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e: MessageEvent<{ id: number; result?: Measured; error?: string }>) => { const q = this.open.get(e.data.id); this.open.delete(e.data.id); if (e.data.result) q?.ok(e.data.result); else q?.no(new Error(e.data.error)); }; w.onerror = e => { for (const q of this.open.values()) q.no(new Error(e.message)); this.open.clear(); this.worker = null; }; }
    const id = ++this.id, p = new Promise<Measured>((ok, no) => { this.open.set(id, { ok, no }); }); this.known.set(key, p);
    p.catch(() => { if (this.known.get(key) === p) this.known.delete(key); });
    if (this.known.size > 60) this.known.delete(this.known.keys().next().value!);
    try { this.worker.postMessage({ id, car, ground, tune }); }
    catch (e) { this.open.get(id)?.no(e as Error); this.open.delete(id); }
    return p;
  }
  /** Gone while driving: the processor belongs to the race. */
  stop(): void { this.worker?.terminate(); this.worker = null; for (const q of this.open.values()) q.no(new Error('stopped')); this.open.clear(); }
}
