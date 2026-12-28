import type { Road } from './stages.ts';
import type { CarPhysics } from '../physics/vehicle.ts';
import { clean, isStreet, READY, same, type Tune, tuned } from './tuning.ts';

/**
 * One saved setup. Complete in itself, with an id that is unique everywhere, so that it can move into a database, onto another machine or to
 * another player as it is.
 */
export interface Setup { id: string; car: string; name: string; tune: Tune; made: number; changed: number; version: 1 }
/** What a car drives with: a ready one (`factory`, `tarmac` ...), an own one by its id, or changes that have not been saved yet. */
export interface Chosen { id: string; name: string; tune: Tune; own: boolean; /** Changed since it was saved. */ open: boolean; /** The name without what has changed. */ stem: string; /** What the car drives with on such a road if nobody has asked for anything else. */ usual: boolean }
/** Every car has two places for a setup, one for loose ground and one for tarmac, so that nobody has to think of it before a race: on tarmac it stands on street tyres, low and stiff, until the player wants it otherwise. */
export const USUAL: Record<Road, string> = { loose: 'factory', tarmac: 'tarmac' };
/** The car as it comes to such a road when nobody has touched it. Medal times are driven with this. */
export const usualCar = (car: CarPhysics, road: Road): CarPhysics => tuned(car, isStreet(car.id) && road === 'tarmac' ? { tyres: 1 } : READY.find(r => r.id === USUAL[road])!.tune);
const place = (car: string, road: Road): string => road === 'loose' ? car : `${car} ${road}`;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
interface Kept { looks?: Record<string, Tune>; version: 1; own: Setup[]; /** Per car: what is chosen, and values that differ from it. */ now: Record<string, { id: string; tune?: Tune }>; /** Written since there is a place for each kind of road. */ roads?: 1 }
const KEY = 'grus-setups-1';
export const MOST = 20, LONGEST = 18;
/** A name as it may be shown: no control characters, no lengths that break a table. */
export const plain = (t: string): string => t.replace(/[\p{C}<>&"]/gu, '').replace(/\s+/g, ' ').trim().slice(0, LONGEST);

/** The setups in this browser. A later database only has to offer the same few calls. */
export class Setups {
  private all: Kept = { version: 1, own: [], now: {}, roads: 1 }; onChange: (car: string) => void = () => undefined;
  constructor(private store: Store | null, private clock: () => number = Date.now) { this.load(); }
  /** Reads what is stored, also when it has just come from another device. */
  load(): void {
    this.all = { version: 1, own: [], now: {}, roads: 1 };
    try { const q = JSON.parse(this.store?.getItem(KEY) ?? 'null') as Kept | null; if (q && typeof q === 'object') { if (q.looks && typeof q.looks === 'object') this.all.looks = q.looks; for (const s of Array.isArray(q.own) ? q.own : []) if (s && typeof s.id === 'string' && typeof s.car === 'string') this.all.own.push({ id: s.id, car: s.car, name: plain(String(s.name ?? '')) || 'Setup', tune: clean(s.tune), made: Number(s.made) || 0, changed: Number(s.changed) || 0, version: 1 }); for (const [car, n] of Object.entries(q.now ?? {})) if (n && typeof n.id === 'string') this.all.now[!q.roads && n.id === 'tarmac' ? place(car, 'tarmac') /* chosen when one setup had to do for all roads: it would now bring street tyres onto gravel */ : car] = { id: n.id, ...(n.tune ? { tune: clean({ ...n.tune, ...(!q.roads && n.id === 'tarmac' ? { tyres: 1 } : {}) }) } : {}) }; } } catch { /* damaged or blocked: start with the ready ones */ }
  }
  look(car: string): Tune { return this.all.looks?.[car] ?? {}; }
  paint(car: string, look: Tune): void {
    (this.all.looks ??= {})[car] = look;
    this.keep(car);
  }
  private keep(car: string): void { try { this.store?.setItem(KEY, JSON.stringify(this.all)); } catch { /* full or blocked: lasts until the page is closed */ } this.onChange(car); }
  /** The player's own, latest first. */ own(car: string): Setup[] { return this.all.own.filter(s => s.car === car).sort((a, b) => b.changed - a.changed); }
  private saved(car: string, id: string, road: Road): { name: string; tune: Tune; own: boolean } { if (road === 'tarmac' && id === 'factory' && isStreet(car)) return { name: 'Stock', tune: { tyres: 1 }, own: false }; const s = this.all.own.find(q => q.id === id && q.car === car); if (s) return { ...s, own: true }; return { ...(READY.find(r => r.id === id) ?? READY[0]), own: false }; }
  /** What this car drives with now on such a road. */
  now(car: string, road: Road = 'loose'): Chosen {
    const n = this.all.now[place(car, road)], first = isStreet(car) && road === 'tarmac' ? 'factory' : USUAL[road], known = !!n && (READY.some(r => r.id === n.id) || this.all.own.some(q => q.id === n.id && q.car === car)), id = known ? n.id : first, s = this.saved(car, id, road), tune = n?.tune ?? s.tune, open = !same(tune, s.tune), rubber = open && same({ ...tune, tyres: 0 }, { ...s.tune, tyres: 0 });
    return { id, name: rubber ? `${s.name}, ${tune.tyres ? 'street' : 'rally'} tyres` : open ? `${s.name}, changed` : s.name, tune, own: s.own, open, stem: s.name, usual: id === first && !open };
  }
  /** All to choose from, ready ones first. */
  list(car: string): { id: string; name: string; own: boolean }[] { return [...READY.map(r => ({ id: r.id, name: isStreet(car) && r.id === 'factory' ? 'Stock' : r.name, own: false })), ...this.own(car).map(s => ({ id: s.id, name: s.name, own: true }))]; }
  choose(car: string, id: string, road: Road = 'loose'): void { this.all.now[place(car, road)] = { id }; this.keep(car); }
  /** One value changed, not saved yet, but it is driven and remembered. */
  set(car: string, key: string, value: number, road: Road = 'loose'): void { const n = this.now(car, road), tune = clean({ ...n.tune, [key]: value }), s = this.saved(car, n.id, road); this.all.now[place(car, road)] = same(tune, s.tune) ? { id: n.id } : { id: n.id, tune }; this.keep(car); }
  /** Back to how the chosen setup was saved. */ undo(car: string, road: Road = 'loose'): void { this.all.now[place(car, road)] = { id: this.now(car, road).id }; this.keep(car); }
  /** Write the changes into the player's own setup that is chosen. */
  update(car: string, road: Road = 'loose'): boolean { const n = this.now(car, road), s = this.all.own.find(q => q.id === n.id && q.car === car); if (!s) return false; s.tune = n.tune; s.changed = this.clock(); this.all.now[place(car, road)] = { id: s.id }; this.keep(car); return true; }
  /** Save what is driven now under a name. Null if there are too many already. */
  add(car: string, name: string, road: Road = 'loose'): Setup | null {
    if (this.own(car).length >= MOST) return null; const t = this.clock(), s: Setup = { id: globalThis.crypto?.randomUUID?.() ?? `s${t.toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`, car, name: this.free(car, plain(name) || 'Setup'), tune: this.now(car, road).tune, made: t, changed: t, version: 1 }; this.all.own.push(s); this.all.now[place(car, road)] = { id: s.id }; this.keep(car); return s;
  }
  rename(car: string, id: string, name: string): void { const s = this.all.own.find(q => q.id === id && q.car === car), n = plain(name); if (!s || !n || n === s.name) return; s.name = this.free(car, n); s.changed = this.clock(); this.keep(car); }
  remove(car: string, id: string): void { this.all.own = this.all.own.filter(s => s.id !== id || s.car !== car); for (const r of ['loose', 'tarmac'] as const) if (this.all.now[place(car, r)]?.id === id) delete this.all.now[place(car, r)]; this.keep(car); }
  /** A name that is not taken yet: "Fast", "Fast 2", "Fast 3". */
  free(car: string, name: string): string { const taken = new Set(this.list(car).map(s => s.name.toLowerCase())); if (!taken.has(name.toLowerCase())) return name; const stem = name.replace(/ \d+$/, '').slice(0, LONGEST - 3); for (let i = 2; ; i++) if (!taken.has(`${stem} ${i}`.toLowerCase())) return `${stem} ${i}`; }
}
