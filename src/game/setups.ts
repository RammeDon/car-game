import { clean, READY, same, type Tune } from './tuning.ts';

/**
 * One saved setup. Complete in itself, with an id that is unique everywhere, so that it can move into a database, onto another machine or to
 * another player as it is.
 */
export interface Setup { id: string; car: string; name: string; tune: Tune; made: number; changed: number; version: 1 }
/** What a car drives with: a ready one (`factory`, `tarmac` ...), an own one by its id, or changes that have not been saved yet. */
export interface Chosen { id: string; name: string; tune: Tune; own: boolean; /** Changed since it was saved. */ open: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem'>;
interface Kept { version: 1; own: Setup[]; /** Per car: what is chosen, and values that differ from it. */ now: Record<string, { id: string; tune?: Tune }> }
const KEY = 'grus-setups-1';
export const MOST = 20, LONGEST = 18;
/** A name as it may be shown: no control characters, no lengths that break a table. */
export const plain = (t: string): string => t.replace(/[\p{C}<>&"]/gu, '').replace(/\s+/g, ' ').trim().slice(0, LONGEST);

/** The setups in this browser. A later database only has to offer the same few calls. */
export class Setups {
  private all: Kept = { version: 1, own: [], now: {} }; onChange: (car: string) => void = () => undefined;
  constructor(private store: Store | null, private clock: () => number = Date.now) {
    try { const q = JSON.parse(store?.getItem(KEY) ?? 'null') as Kept | null; if (q && typeof q === 'object') { for (const s of Array.isArray(q.own) ? q.own : []) if (s && typeof s.id === 'string' && typeof s.car === 'string') this.all.own.push({ id: s.id, car: s.car, name: plain(String(s.name ?? '')) || 'Setup', tune: clean(s.tune), made: Number(s.made) || 0, changed: Number(s.changed) || 0, version: 1 }); for (const [car, n] of Object.entries(q.now ?? {})) if (n && typeof n.id === 'string') this.all.now[car] = { id: n.id, ...(n.tune ? { tune: clean(n.tune) } : {}) }; } } catch { /* damaged or blocked: start with the ready ones */ }
  }
  private keep(car: string): void { try { this.store?.setItem(KEY, JSON.stringify(this.all)); } catch { /* full or blocked: lasts until the page is closed */ } this.onChange(car); }
  /** The player's own, latest first. */ own(car: string): Setup[] { return this.all.own.filter(s => s.car === car).sort((a, b) => b.changed - a.changed); }
  private saved(car: string, id: string): { name: string; tune: Tune; own: boolean } { const s = this.all.own.find(q => q.id === id && q.car === car); if (s) return { ...s, own: true }; return { ...(READY.find(r => r.id === id) ?? READY[0]), own: false }; }
  /** What this car drives with now. */
  now(car: string): Chosen { const n = this.all.now[car] ?? { id: 'factory' }, s = this.saved(car, n.id), id = s.own || READY.some(r => r.id === n.id) ? n.id : 'factory', tune = n.tune ?? s.tune, open = !same(tune, s.tune); return { id, name: open ? `${s.name}, changed` : s.name, tune, own: s.own, open }; }
  /** All to choose from, ready ones first. */
  list(car: string): { id: string; name: string; own: boolean }[] { return [...READY.map(r => ({ id: r.id, name: r.name, own: false })), ...this.own(car).map(s => ({ id: s.id, name: s.name, own: true }))]; }
  choose(car: string, id: string): void { this.all.now[car] = { id }; this.keep(car); }
  /** One value changed, not saved yet, but it is driven and remembered. */
  set(car: string, key: string, value: number): void { const n = this.now(car), tune = clean({ ...n.tune, [key]: value }), s = this.saved(car, n.id); this.all.now[car] = same(tune, s.tune) ? { id: n.id } : { id: n.id, tune }; this.keep(car); }
  /** Back to how the chosen setup was saved. */ undo(car: string): void { this.all.now[car] = { id: this.now(car).id }; this.keep(car); }
  /** Write the changes into the player's own setup that is chosen. */
  update(car: string): boolean { const n = this.now(car), s = this.all.own.find(q => q.id === n.id && q.car === car); if (!s) return false; s.tune = n.tune; s.changed = this.clock(); this.all.now[car] = { id: s.id }; this.keep(car); return true; }
  /** Save what is driven now under a name. Null if there are too many already. */
  add(car: string, name: string): Setup | null {
    if (this.own(car).length >= MOST) return null; const t = this.clock(), s: Setup = { id: globalThis.crypto?.randomUUID?.() ?? `s${t.toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`, car, name: this.free(car, plain(name) || 'Setup'), tune: this.now(car).tune, made: t, changed: t, version: 1 }; this.all.own.push(s); this.all.now[car] = { id: s.id }; this.keep(car); return s;
  }
  rename(car: string, id: string, name: string): void { const s = this.all.own.find(q => q.id === id && q.car === car), n = plain(name); if (!s || !n || n === s.name) return; s.name = this.free(car, n); s.changed = this.clock(); this.keep(car); }
  remove(car: string, id: string): void { this.all.own = this.all.own.filter(s => s.id !== id || s.car !== car); if (this.all.now[car]?.id === id) this.all.now[car] = { id: 'factory' }; this.keep(car); }
  /** A name that is not taken yet: "Fast", "Fast 2", "Fast 3". */
  free(car: string, name: string): string { const taken = new Set(this.list(car).map(s => s.name.toLowerCase())); if (!taken.has(name.toLowerCase())) return name; const stem = name.replace(/ \d+$/, '').slice(0, LONGEST - 3); for (let i = 2; ; i++) if (!taken.has(`${stem} ${i}`.toLowerCase())) return `${stem} ${i}`; }
}
