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

// The all-cars table asks for 15 lists at once. Parse the save once and still see edits from other tabs.
const cache = new WeakMap<Store, { raw: string; all: Record<string, Saved> }>();
function records(store: Store | null): Record<string, Saved> {
  if (!store) return {};
  try {
    const raw = store.getItem(KEY) ?? '{}', last = cache.get(store);
    if (last?.raw === raw) return last.all;
    const all = JSON.parse(raw);
    if (all && typeof all === 'object' && !Array.isArray(all)) {
      cache.set(store, { raw, all });
      return all;
    }
  } catch { /* unreadable or blocked */ }
  return {};
}
const time = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0;

/** Recover usable times even if part of an older save is missing or damaged. */
export function saved(store: Store | null, id: string): Saved | null {
  let old = 0;
  if (id === FIRST) {
    try { old = Number(store?.getItem('gravel-best')); } catch { /* blocked storage */ }
  }
  let s = structuredClone(records(store)[id]);
  if (!s || typeof s !== 'object') {
    if (!time(old)) return null;
    s = { best: null, fastest: [] };
  }
  let best = s.best && time(s.best.total) ? s.best : null;
  if (time(old) && (!best || old < best.total)) best = { total: old, sectors: null };
  if (best && !(Array.isArray(best.sectors) && best.sectors.length === SECTORS && best.sectors.every(time))) best.sectors = null;
  const fastest = Array.from({ length: SECTORS }, (_, i) => time(s.fastest?.[i]) ? s.fastest[i] : null);
  const runs = Array.isArray(s.runs) ? s.runs.filter(r => time(r?.total) && Number.isFinite(r.at) &&
    Number.isFinite(r.penalty) && (!r.setup || typeof r.setup === 'string')).sort((a, b) => a.total - b.total).slice(0, LISTED) : undefined;
  if (runs?.length && (!best || runs[0].total < best.total)) best = { total: runs[0].total, night: !!runs[0].night, sectors: null };
  if (best && runs?.length && best.total < runs[0].total) {
    runs.unshift({ total: best.total, night: !!best.night, at: 0, penalty: 0 });
    if (runs.length > LISTED) runs.pop();
  }
  return { best, fastest, ...(runs?.length ? { runs } : {}) };
}
/** Nobody has finished a stage here yet. */
export const beginner = (store: Store | null): boolean => !Object.values(records(store)).some(s => time(s?.best?.total));
/** Best time without opening it, 0 if there is none. */
export const bestTime = (store: Store | null, id: string): number => saved(store, id)?.best?.total ?? 0;
/** The best runs. Times from before the list was kept have at least their best. */
export const listed = (s: Saved | null): Entry[] => s?.runs?.length ? s.runs : s?.best ? [{ total: s.best.total, night: !!s.best.night, at: 0, penalty: 0 }] : [];

export class Sectors {
  /** Distance along the stage where each sector ends. */
  readonly ends: number[]; done: number[] = []; saved: Saved = { best: null, fastest: Array(SECTORS).fill(null) }; /** The run to beat, as it was at the start. */ rival: number[] | null = null; private total = 0;
  constructor(startS: number, finishS: number, private id: string, private store: Store | null) {
    this.ends = Array.from({ length: SECTORS }, (_, i) => startS + (finishS - startS) * (i + 1) / SECTORS);
    this.refresh();
    this.rival = this.saved.best?.sectors ?? null;
  }
  private save(): void { try { this.store?.setItem(KEY, JSON.stringify({ ...records(this.store), [this.id]: this.saved })); } catch { /* private window or full: the times last until the page is closed */ } }
  // A cached stage can outlive another tab's run. Only change the comparison splits at the start.
  private refresh(): void { this.saved = saved(this.store, this.id) ?? this.saved; }
  start(): void {
    // The stage can be reused after login or logout, including when the next driver has no times.
    if (this.store) this.saved = saved(this.store, this.id) ?? { best: null, fastest: Array(SECTORS).fill(null) };
    this.done = []; this.total = 0; this.rival = this.saved.best?.sectors ?? null;
  }
  /** Call with the distance and the running time including penalties. Tells when a sector has just been completed. */
  update(s: number, time: number): Crossing | null {
    const i = this.done.length; if (i >= SECTORS || s < this.ends[i]) return null;
    this.refresh();
    const t = time - this.total, r = this.rival, f = this.saved.fastest[i]; this.done.push(t); this.total = time;
    const fastest = f !== null && t < f; if (f === null || t < f) { this.saved.fastest[i] = t; this.save(); }
    return { index: i, time: t, gain: r ? t - r[i] : null, lead: r ? time - r.slice(0, i + 1).reduce((a, b) => a + b, 0) : null, fastest };
  }
  /** The stage is over: keep it if it is the best. Returns the previous best total, or null. */
  finish(total: number, how: Omit<Entry, 'total'> = { night: false, at: 0, penalty: 0 }): { record: boolean; before: number | null } {
    this.refresh();
    const before = this.saved.best?.total ?? null, record = before === null || total < before; if (this.done.length === SECTORS) { this.saved.runs = [...listed(this.saved), { total, ...how }].sort((a, b) => a.total - b.total).slice(0, LISTED); if (record) this.saved.best = { total, sectors: [...this.done], ...(how.night ? { night: true } : {}) }; this.save(); } return { record, before };
  }
}
export const signed = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
