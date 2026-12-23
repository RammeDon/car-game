/** Four sectors, their times, and the best run so far, kept in the browser. */
export const SECTORS = 4;
export interface Saved { best: { total: number; sectors: number[] | null } | null; /** Fastest time ever driven in each sector. */ fastest: (number | null)[] }
/** `gain`: seconds against the best run in this sector, `lead`: since the start. Negative is faster. Null without a best run. */
export interface Crossing { index: number; time: number; gain: number | null; lead: number | null; fastest: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const KEY = 'gravel-sectors-1';

/** Best time of a stage without opening it, 0 if there is none. */
export function bestTime(store: Store | null, id: string): number { try { return (JSON.parse(store?.getItem(KEY) ?? '{}')[id] as Saved | undefined)?.best?.total ?? 0; } catch { return 0; } }

export class Sectors {
  /** Distance along the stage where each sector ends. */
  readonly ends: number[]; done: number[] = []; saved: Saved = { best: null, fastest: Array(SECTORS).fill(null) }; /** The run to beat, as it was at the start. */ rival: number[] | null = null; private total = 0;
  constructor(startS: number, finishS: number, private id: string, private store: Store | null) {
    this.ends = Array.from({ length: SECTORS }, (_, i) => startS + (finishS - startS) * (i + 1) / SECTORS);
    try { const all = JSON.parse(store?.getItem(KEY) ?? '{}'); const old = Number(store?.getItem('gravel-best') ?? 0); if (all[id]) this.saved = all[id]; else if (old > 0) this.saved.best = { total: old, sectors: null }; /* from the version without sectors */ } catch { /* damaged or blocked storage: start afresh */ }
    this.rival = this.saved.best?.sectors ?? null;
  }
  private save(): void { try { const all = JSON.parse(this.store?.getItem(KEY) ?? '{}'); all[this.id] = this.saved; this.store?.setItem(KEY, JSON.stringify(all)); } catch { /* private window or full: the times last until the page is closed */ } }
  start(): void { this.done = []; this.total = 0; this.rival = this.saved.best?.sectors ?? null; }
  /** Call with the distance and the running time including penalties. Tells when a sector has just been completed. */
  update(s: number, time: number): Crossing | null {
    const i = this.done.length; if (i >= SECTORS || s < this.ends[i]) return null; const t = time - this.total, r = this.rival, f = this.saved.fastest[i]; this.done.push(t); this.total = time;
    const fastest = f !== null && t < f; if (f === null || t < f) { this.saved.fastest[i] = t; this.save(); }
    return { index: i, time: t, gain: r ? t - r[i] : null, lead: r ? time - r.slice(0, i + 1).reduce((a, b) => a + b, 0) : null, fastest };
  }
  /** The stage is over: keep it if it is the best. Returns the previous best total, or null. */
  finish(total: number): { record: boolean; before: number | null } {
    const before = this.saved.best?.total ?? null, record = before === null || total < before; if (record && this.done.length === SECTORS) { this.saved.best = { total, sectors: [...this.done] }; this.save(); } return { record, before };
  }
}
export const signed = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
