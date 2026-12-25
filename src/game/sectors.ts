/** Four sectors, their times, and the best run so far, kept in the browser. */
export const SECTORS = 4;
/** One finished run in the list of a stage. `at`: when, in milliseconds. */
export interface Entry { total: number; night: boolean; at: number; penalty: number; /** Name of the player's own setup, if it was one. */ setup?: string; /** Missing in runs from before there was a choice: rally tyres. */ tyres?: 'rally' | 'street' }
/** How many runs a list holds. */
export const LISTED = 10;
export interface Saved { best: { total: number; sectors: number[] | null; night?: boolean } | null; /** The best runs, fastest first. */ runs?: Entry[]; /** Fastest time ever driven in each sector. */ fastest: (number | null)[] }
/** `gain`: seconds against the best run in this sector, `lead`: since the start. Negative is faster. Null without a best run. */
export interface Crossing { index: number; time: number; gain: number | null; lead: number | null; fastest: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const KEY = 'gravel-sectors-1', /** The only run there was in the version without sectors: the first stage, forward, with number 17. */ FIRST = '4647-5090';

/** What is kept for a run key without opening it, null if there is nothing. */
export function saved(store: Store | null, id: string): Saved | null { try { return (JSON.parse(store?.getItem(KEY) ?? '{}')[id] as Saved | undefined) ?? null; } catch { return null; } }
/** Best time without opening it, 0 if there is none. */
export const bestTime = (store: Store | null, id: string): number => saved(store, id)?.best?.total ?? 0;
/** The best runs. Times from before the list was kept have at least their best. */
export const listed = (s: Saved | null): Entry[] => s?.runs?.length ? s.runs : s?.best ? [{ total: s.best.total, night: !!s.best.night, at: 0, penalty: 0 }] : [];

export class Sectors {
  /** Distance along the stage where each sector ends. */
  readonly ends: number[]; done: number[] = []; saved: Saved = { best: null, fastest: Array(SECTORS).fill(null) }; /** The run to beat, as it was at the start. */ rival: number[] | null = null; private total = 0;
  constructor(startS: number, finishS: number, private id: string, private store: Store | null) {
    this.ends = Array.from({ length: SECTORS }, (_, i) => startS + (finishS - startS) * (i + 1) / SECTORS);
    try { const all = JSON.parse(store?.getItem(KEY) ?? '{}'); const old = Number(store?.getItem('gravel-best') ?? 0); if (all[id]) this.saved = all[id]; else if (old > 0 && id === FIRST) this.saved.best = { total: old, sectors: null }; /* from the version without sectors */ } catch { /* damaged or blocked storage: start afresh */ }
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
  finish(total: number, how: Omit<Entry, 'total'> = { night: false, at: 0, penalty: 0 }): { record: boolean; before: number | null } {
    const before = this.saved.best?.total ?? null, record = before === null || total < before; if (this.done.length === SECTORS) { this.saved.runs = [...listed(this.saved), { total, ...how }].sort((a, b) => a.total - b.total).slice(0, LISTED); if (record) this.saved.best = { total, sectors: [...this.done], ...(how.night ? { night: true } : {}) }; this.save(); } return { record, before };
  }
}
export const signed = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
